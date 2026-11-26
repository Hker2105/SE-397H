const express = require('express');

const productService = require('./services/productService');
const customerService = require('./services/customerService');
const chatbotService = require('./services/chatbotService');

const router = express.Router();

/** Bọc hàm async để lỗi tự động chuyển xuống errorHandler */
const asyncRoute = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

// ---------------------------------------------------------------------------
// Sản phẩm
// ---------------------------------------------------------------------------
router.get('/sanphams', asyncRoute(async (req, res) => {
  const limit = Number(req.query.limit) || 50;
  const search = String(req.query.search || '').trim().toLowerCase();

  const products = await productService.getAllProducts();
  const filtered = search
    ? products.filter((p) =>
        String(p.TenSP || '').toLowerCase().includes(search) ||
        String(p.MoTa || '').toLowerCase().includes(search))
    : products;

  return res.json({ data: filtered.slice(0, limit) });
}));

router.get('/sanphams/:id', asyncRoute(async (req, res) => {
  const product = await productService.getProductById(req.params.id);
  if (!product) {
    return res.status(404).json({ message: 'Không tìm thấy sản phẩm.' });
  }
  return res.json({ data: product });
}));

// ---------------------------------------------------------------------------
// Khách hàng
// ---------------------------------------------------------------------------
router.get('/khachhangs', asyncRoute(async (req, res) => {
  const limit = Number(req.query.limit) || 50;
  const customers = await customerService.getCustomers();
  return res.json({ data: customers.slice(0, limit) });
}));

router.post('/khachhangs', asyncRoute(async (req, res) => {
  const body = req.body || {};
  const missing = ['MaKhachHang', 'Email', 'MatKhau', 'HoTen']
    .filter((field) => !body[field]);

  if (missing.length > 0) {
    return res.status(400).json({ message: `Thiếu thông tin bắt buộc: ${missing.join(', ')}.` });
  }

  const created = await customerService.createCustomer(body);
  return res.status(201).json({ message: 'Tạo tài khoản thành công.', data: created });
}));

router.post('/khachhangs/login', asyncRoute(async (req, res) => {
  const { Email, MatKhau } = req.body || {};
  if (!Email || !MatKhau) {
    return res.status(400).json({ message: 'Thiếu email hoặc mật khẩu.' });
  }

  const customer = await customerService.findByCredentials(Email, MatKhau);
  if (!customer) {
    return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng.' });
  }
  return res.json({ message: 'Đăng nhập thành công.', data: customer });
}));

router.put('/khachhangs/:id', asyncRoute(async (req, res) => {
  try {
    const updated = await customerService.updateCustomer(req.params.id, req.body || {});
    return res.json({ message: 'Cập nhật thành công.', data: updated });
  } catch (error) {
    if (error.statusCode === 404) {
      return res.status(404).json({ message: error.message });
    }
    throw error;
  }
}));

// ---------------------------------------------------------------------------
// Chatbot
// ---------------------------------------------------------------------------
router.post('/chatbot', asyncRoute(async (req, res) => {
  const { message = '', history = [] } = req.body || {};
  if (!String(message).trim()) {
    return res.status(400).json({ message: 'Thiếu nội dung tin nhắn.' });
  }

  const products = await productService.getAllProducts();
  const reply = await chatbotService.reply(message, history, products);
  return res.json(reply);
}));

const store = require('./services/jsonStore');

/** Tạo CRUD đơn giản cho một bảng lưu trong data/<name>.json */
function addCrud(path, name, idField, prefix, extra = {}) {
  router.get(`/${path}`, asyncRoute(async (req, res) => {
    const limit = Number(req.query.limit) || 100;
    const rows = store.readAll(name);
    return res.json({ message: 'Thành công', data: rows.slice(0, limit) });
  }));

  router.get(`/${path}/:id`, asyncRoute(async (req, res) => {
    const row = store.readAll(name).find((r) => String(r[idField]) === req.params.id);
    if (!row) return res.status(404).json({ message: 'Không tìm thấy dữ liệu.' });
    return res.json({ data: row });
  }));

  router.post(`/${path}`, asyncRoute(async (req, res) => {
    const rows = store.readAll(name);
    const row = {
      ...(extra.defaults || {}),
      ...req.body,
      [idField]: req.body[idField] || `${prefix}${Date.now()}${Math.floor(Math.random() * 100)}`,
      createdAt: new Date().toISOString(),
    };
    rows.push(row);
    store.writeAll(name, rows);
    return res.status(201).json({ message: 'Tạo thành công.', data: row });
  }));

  router.put(`/${path}/:id`, asyncRoute(async (req, res) => {
    const rows = store.readAll(name);
    const idx = rows.findIndex((r) => String(r[idField]) === req.params.id);
    if (idx === -1) return res.status(404).json({ message: 'Không tìm thấy dữ liệu.' });
    rows[idx] = { ...rows[idx], ...req.body, [idField]: rows[idx][idField], updatedAt: new Date().toISOString() };
    store.writeAll(name, rows);
    return res.json({ message: 'Cập nhật thành công.', data: rows[idx] });
  }));

  router.delete(`/${path}/:id`, asyncRoute(async (req, res) => {
    const rows = store.readAll(name);
    const next = rows.filter((r) => String(r[idField]) !== req.params.id);
    if (next.length === rows.length) return res.status(404).json({ message: 'Không tìm thấy dữ liệu.' });
    store.writeAll(name, next);
    return res.json({ message: 'Xoá thành công.' });
  }));
}

addCrud('donhangs', 'donhangs', 'MaDH', 'DH', { defaults: { TinhTrang: 'Chờ xác nhận' } });
addCrud('danhgias', 'danhgias', 'MaDG', 'DG');
addCrud('lienhehotros', 'lienhehotros', 'MaLH', 'LH', { defaults: { TrangThai: 'Chưa trả lời' } });
addCrud('danhmucs', 'danhmucs', 'MaDM', 'DM');

// Thông tin một khách hàng (trang "Thông tin tài khoản" cần route này)
router.get('/khachhangs/:id', asyncRoute(async (req, res) => {
  const customers = await customerService.getCustomers();
  const c = customers.find((x) => String(x.MaKhachHang) === req.params.id);
  if (!c) return res.status(404).json({ message: 'Không tìm thấy khách hàng.' });
  return res.json({ data: c });
}));

module.exports = router;
