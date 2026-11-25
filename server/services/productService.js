const fs = require('fs/promises');
const path = require('path');

const SQL_PATH = path.join(__dirname, '..', '..', 'backend', 'database', 'shop_laptop.sql');

/** Tách một tuple SQL "(a, 'b, c', NULL)" thành mảng giá trị, tôn trọng dấu nháy */
function splitSqlTuple(row) {
  const result = [];
  let current = '';
  let inString = false;

  for (let i = 0; i < row.length; i += 1) {
    const ch = row[i];
    const prev = row[i - 1];

    if (ch === "'" && prev !== '\\') inString = !inString;
    if (ch === ',' && !inString) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) result.push(current.trim());
  return result;
}

function cleanSqlValue(value) {
  if (value === 'NULL') return null;
  if (value.startsWith("'") && value.endsWith("'")) {
    return value.slice(1, -1).replace(/\\'/g, "'");
  }
  const asNumber = Number(value);
  return Number.isNaN(asNumber) ? value : asNumber;
}

const COLUMN_NAMES = [
  'MaSP', 'TenSP', 'MaDM', 'MaHang', 'MaNCC', 'MoTa',
  'Gia', 'SoLuongTon', 'HinhAnh', 'UuDaiSV', 'NgayThem',
];

let cache = null;

/**
 * Tách các tuple "(...)" trong khối VALUES bằng cách quét ký tự.
 * Dừng ở dấu ';' nằm ngoài chuỗi (kết thúc câu lệnh INSERT).
 * (regex kiểu /\((?:[^)(]+|'...')*\)/g bị backtracking hồng hệ với dữ liệu lớn)
 */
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
      if (depth === 0) {
        tuples.push(current);
        current = '';
      }
      continue;
    }
    if (depth > 0) current += ch;
  }
  return tuples;
}

async function getAllProducts() {
  if (cache) return cache;

  const sql = await fs.readFile(SQL_PATH, 'utf8');
  // Không khớp tới ';' vì mô tả sản phẩm chứa HTML entity (&agrave;...) có dấu ';'
  const anchor = sql.match(/INSERT INTO `sanphams`[^]*?VALUES\s*/);
  if (!anchor) {
    cache = [];
    return cache;
  }

  const valuesBlock = sql.slice(anchor.index + anchor[0].length);
  cache = extractTuples(valuesBlock).map((tuple) => {
    const values = splitSqlTuple(tuple).map(cleanSqlValue);
    return COLUMN_NAMES.reduce((product, column, index) => {
      product[column] = values[index];
      return product;
    }, {});
  });
  return cache;
}

async function getProductById(id) {
  const products = await getAllProducts();
  return products.find((product) => String(product.MaSP) === String(id)) || null;
}

module.exports = { getAllProducts, getProductById };
