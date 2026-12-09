/**
 * G5 LAPTOP - lightweight server (không cần MySQL).
 *
 * Cấu trúc:
 *   server/routes.js              - định nghĩa API
 *   server/services/              - truy xuất dữ liệu (SQL file, JSON store, chatbot)
 *   server/middlewares/           - xử lý lỗi tập trung
 *
 * Chạy: node server.js  ->  http://localhost:3000
 */
const express = require('express');
const path = require('path');
const dotenv = require('dotenv');

// Read backend/.env as documented, then allow root .env to provide any missing values.
dotenv.config({ path: path.join(__dirname, 'backend', '.env'), quiet: true });
dotenv.config({ path: path.join(__dirname, '.env'), quiet: true });

const apiRoutes = require('./server/routes');
const { notFound, errorHandler } = require('./server/middlewares/errorHandler');

const app = express();
const PORT = process.env.PORT || 3000;

// Frontend pages are often opened through VS Code Live Server (port 5500).
// Allow those local pages to call this API on port 3000.
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');

  if (req.method === 'OPTIONS') return res.sendStatus(204);
  return next();
});

app.use(express.json());
app.use(express.static(__dirname));
app.use('/uploads', express.static(path.join(__dirname, 'backend', 'uploads')));

app.use('/api', apiRoutes);

// Trang chủ trỏ tới trang bán hàng của khách
app.get('/', (_req, res) => {
  res.redirect('/Owner/index.html');
});

app.use(notFound);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`G5 LAPTOP (light) server running on http://localhost:${PORT}`);
});
