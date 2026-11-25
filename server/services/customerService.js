const fs = require('fs/promises');
const path = require('path');
const { createRequire } = require('module');
const bcrypt = require('bcryptjs');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const CUSTOMERS_FILE = path.join(DATA_DIR, 'khachhangs.json');
const SQL_PATH = path.join(__dirname, '..', '..', 'backend', 'database', 'shop_laptop.sql');
const backendRequire = createRequire(path.join(__dirname, '..', '..', 'backend', 'package.json'));
const argon2 = backendRequire('argon2');

const PUBLIC_FIELDS = ['MaKhachHang', 'HoTen', 'Email', 'SoDienThoai', 'DiaChi', 'GioiTinh', 'LoaiTaiKhoan', 'NgayTao'];

function toPublic(customer) {
  return PUBLIC_FIELDS.reduce((safe, field) => {
    safe[field] = customer[field];
    return safe;
  }, {});
}

async function ensureDataFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(CUSTOMERS_FILE);
  } catch {
    await fs.writeFile(CUSTOMERS_FILE, '[]', 'utf8');
  }
}

function extractTuples(valuesBlock) {
  const tuples = [];
  let depth = 0;
  let current = '';
  let inString = false;

  for (let i = 0; i < valuesBlock.length; i += 1) {
    const ch = valuesBlock[i];
    const prev = valuesBlock[i - 1];

    if (inString) {
      current += ch;
      if (ch === "'" && prev !== '\\') inString = false;
      continue;
    }
    if (ch === ';') break;
    if (ch === "'") {
      inString = true;
      current += ch;
      continue;
    }
    if (ch === '(') {
      depth += 1;
      if (depth === 1) current = '';
      continue;
    }
    if (ch === ')') {
      depth -= 1;
      if (depth === 0) tuples.push(current);
      continue;
    }
    if (depth > 0) current += ch;
  }
  return tuples;
}

function splitSqlTuple(tuple) {
  const values = [];
  let current = '';
  let inString = false;
  for (let i = 0; i < tuple.length; i += 1) {
    const ch = tuple[i];
    if (ch === "'" && tuple[i - 1] !== '\\') inString = !inString;
    if (ch === ',' && !inString) {
      values.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  values.push(current.trim());
  return values.map((value) => value.startsWith("'") && value.endsWith("'")
    ? value.slice(1, -1).replace(/\\'/g, "'")
    : value === 'NULL' ? null : value);
}

async function getSeedCustomers() {
  const sql = await fs.readFile(SQL_PATH, 'utf8');
  const insert = sql.match(/INSERT INTO `khachhangs`[^]*?VALUES\s*/i);
  if (!insert) return [];
  const tuples = extractTuples(sql.slice(insert.index + insert[0].length));
  const columns = ['MaKhachHang', 'HoTen', 'Email', 'MatKhau', 'SoDienThoai', 'DiaChi', 'GioiTinh', 'LoaiTaiKhoan', 'NgayTao'];
  return tuples.map((tuple) => {
    const values = splitSqlTuple(tuple);
    return columns.reduce((customer, column, index) => {
      customer[column] = values[index];
      return customer;
    }, {});
  });
}

async function getCustomers() {
  await ensureDataFile();
  const savedCustomers = JSON.parse(await fs.readFile(CUSTOMERS_FILE, 'utf8'));
  const seedCustomers = await getSeedCustomers();
  const savedByEmail = new Map(savedCustomers.map((customer) => [customer.Email.toLowerCase(), customer]));
  const merged = seedCustomers.map((customer) => savedByEmail.get(customer.Email.toLowerCase()) || customer);
  const seedEmails = new Set(seedCustomers.map((customer) => customer.Email.toLowerCase()));
  return merged.concat(savedCustomers.filter((customer) => !seedEmails.has(customer.Email.toLowerCase())));
}

async function saveCustomers(customers) {
  await ensureDataFile();
  await fs.writeFile(CUSTOMERS_FILE, JSON.stringify(customers, null, 2), 'utf8');
}

async function findByEmail(email) {
  const customers = await getCustomers();
  return customers.find((item) => item.Email.toLowerCase() === String(email).toLowerCase()) || null;
}

async function createCustomer(body) {
  const customers = await getCustomers();
  if (await findByEmail(body.Email)) {
    const error = new Error('Email đã tồn tại.');
    error.statusCode = 409;
    throw error;
  }

  const newCustomer = {
    MaKhachHang: body.MaKhachHang,
    HoTen: body.HoTen,
    Email: body.Email,
    MatKhau: await bcrypt.hash(String(body.MatKhau), 10),
    SoDienThoai: body.SoDienThoai || '',
    DiaChi: body.DiaChi || '',
    GioiTinh: body.GioiTinh || '',
    LoaiTaiKhoan: body.LoaiTaiKhoan || 'KhachHang',
    NgayTao: body.NgayTao || new Date().toISOString().slice(0, 10),
  };

  customers.push(newCustomer);
  await saveCustomers(customers);
  return toPublic(newCustomer);
}

async function findByCredentials(email, password) {
  const customer = await findByEmail(email);
  if (!customer) return null;

  // Tài khoản cũ lưu mật khẩu plaintext, giữ khả năng đăng nhập rồi tự nâng cấp
  const storedPassword = String(customer.MatKhau);
  let matched;
  if (storedPassword.startsWith('$argon2')) {
    matched = await argon2.verify(storedPassword, String(password));
  } else if (storedPassword.startsWith('$2')) {
    matched = await bcrypt.compare(String(password), storedPassword);
  } else {
    matched = storedPassword === String(password);
  }

  if (!matched) return null;

  if (!storedPassword.startsWith('$2')) {
    await upgradePasswordHash(customer, password);
  }
  return toPublic(customer);
}

async function upgradePasswordHash(customer, password) {
  const customers = await getCustomers();
  const target = customers.find((item) => item.MaKhachHang === customer.MaKhachHang);
  if (target) {
    target.MatKhau = await bcrypt.hash(String(password), 10);
    await saveCustomers(customers);
  }
}

async function updateCustomer(id, payload) {
  const customers = await getCustomers();
  const idx = customers.findIndex((item) => item.MaKhachHang === id);
  if (idx < 0) {
    const error = new Error('Không tìm thấy khách hàng.');
    error.statusCode = 404;
    throw error;
  }

  const changes = { ...payload };
  delete changes.MaKhachHang;
  delete changes.Email;
  if (changes.MatKhau) {
    changes.MatKhau = await bcrypt.hash(String(changes.MatKhau), 10);
  }

  customers[idx] = { ...customers[idx], ...changes };
  await saveCustomers(customers);
  return toPublic(customers[idx]);
}

module.exports = { getCustomers, createCustomer, findByCredentials, updateCustomer };
