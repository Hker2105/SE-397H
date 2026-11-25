function notFound(req, res) {
  res.status(404).json({ message: 'Không tìm thấy đường dẫn.' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(error, _req, res, _next) {
  const status = error.statusCode || 500;
  if (status >= 500) {
    console.error('[server]', error);
  }
  res.status(status).json({ message: error.message || 'Lỗi máy chủ.' });
}

module.exports = { notFound, errorHandler };
