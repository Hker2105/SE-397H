const API = 'http://127.0.0.1:3000/api';
// Gốc của server (dùng cho ảnh) - khớp với API ở trên, hoạt động cả khi mở bằng Live Server (cổng 5500)
const SERVER = API.replace(/\/api\/?$/, '');
const NO_IMAGE = 'https://via.placeholder.com/320x220?text=No+Image';
const PRODUCTS_PER_PAGE = 15;

let allProducts = [];
let filteredProducts = [];
let currentPage = 1;
let categoryKeywords = [];

// ---------- Tiện ích ----------
function formatPrice(price) {
  return `${Number(price || 0).toLocaleString('vi-VN')} vnđ`;
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// ---------- Ảnh sản phẩm ----------
function getImageCandidates(fileName) {
  const raw = String(fileName || '').trim();
  if (!raw) return [];
  if (/^https?:\/\//i.test(raw)) return [raw];
  const name = raw.split('/').pop().split('\\').pop();
  if (!name) return [];
  const enc = encodeURIComponent(name);
  return [
    `${SERVER}/uploads/${enc}`,
    `${SERVER}/backend/uploads/${enc}`,
    `${SERVER}/backend/Assets/${enc}`,
    `${API}/images/${enc}`,
  ];
}

// Ảnh lỗi thì thử đường dẫn kế tiếp, hết thì dùng ảnh No Image
function bindImageFallbacks(scope) {
  scope.querySelectorAll('img[data-candidates]').forEach((img) => {
    let list = [];
    try {
      list = JSON.parse(decodeURIComponent(img.dataset.candidates || '%5B%5D'));
    } catch (_) {}

    let idx = 0;
    img.addEventListener('error', () => {
      idx += 1;
      if (list[idx]) {
        img.src = list[idx];
      } else {
        img.onerror = null;
        img.src = NO_IMAGE;
      }
    });
  });
}

// ---------- Lọc ----------
function getPriceRangeValue() {
  const selected = document.querySelector('input[name="price-filter"]:checked');
  return selected?.value || 'all';
}

function inRange(price, range) {
  switch (range) {
    case 'under-5': return price < 5000000;
    case '5-10': return price >= 5000000 && price < 10000000;
    case '10-20': return price >= 10000000 && price < 20000000;
    case '20-30': return price >= 20000000 && price < 30000000;
    case 'over-30': return price >= 30000000;
    default: return true;
  }
}

function applyFilters() {
  const range = getPriceRangeValue();
  const keyword = (document.querySelector('.search-box input')?.value || '').trim().toLowerCase();

  filteredProducts = allProducts.filter((item) => {
    const name = String(item.TenSP || '').toLowerCase();
    const okPrice = inRange(Number(item.Gia || 0), range);
    const okName = !keyword || name.includes(keyword);
    const okCategory = !categoryKeywords.length
      || categoryKeywords.some((kw) => name.includes(kw));
    return okPrice && okName && okCategory;
  });

  currentPage = 1;
  renderCurrentPage();
}

// ---------- Hiển thị ----------
function renderCurrentPage() {
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE));
  if (currentPage > totalPages) currentPage = totalPages;

  const start = (currentPage - 1) * PRODUCTS_PER_PAGE;
  const products = filteredProducts.slice(start, start + PRODUCTS_PER_PAGE);

  renderProducts(products);
  renderPagination(totalPages);
}

function renderProducts(products) {
  const grid = document.querySelector('.product-grid');
  if (!grid) return;

  if (!products.length) {
    grid.innerHTML = '<p>Không có sản phẩm phù hợp bộ lọc</p>';
    return;
  }

  grid.innerHTML = products.map((item) => {
    const safeName = escapeHtml(item.TenSP || 'Sản phẩm');
    const candidates = getImageCandidates(item.HinhAnh);
    return `
      <div class="product-card">
        <div class="product-img-box">
          <img src="${candidates[0] || NO_IMAGE}" alt="${safeName}"
               data-candidates="${encodeURIComponent(JSON.stringify(candidates))}">
        </div>
        <h3 class="product-name">${safeName}</h3>
        <p class="product-price">${formatPrice(item.Gia)}</p>
        <div class="product-actions">
          <a href="/Owner/Product_details.html?id=${encodeURIComponent(item.MaSP)}" class="action-link">👁 Xem chi tiết</a>
          <a href="#" class="action-link add-to-cart"
             data-id="${escapeHtml(item.MaSP)}"
             data-name="${safeName}"
             data-price="${Number(item.Gia || 0)}"
             data-img="${escapeHtml(item.HinhAnh || '')}">🛒 Thêm vào giỏ hàng</a>
        </div>
      </div>
    `;
  }).join('');

  bindImageFallbacks(grid);

  grid.querySelectorAll('.add-to-cart').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const id = btn.dataset.id;
      // dataset đã tự giải mã &quot; nên lấy lại tên gốc từ danh sách sản phẩm
      const product = allProducts.find((p) => String(p.MaSP) === String(id));
      const name = product?.TenSP || btn.dataset.name;
      const price = Number(btn.dataset.price || 0);

      let cartItems = [];
      try {
        cartItems = JSON.parse(localStorage.getItem('cartItems') || '[]');
      } catch (_) {}

      const existing = cartItems.find((item) => String(item.id) === String(id));
      if (existing) {
        existing.quantity += 1;
      } else {
        cartItems.push({ id, name, price, img: btn.dataset.img, quantity: 1 });
      }

      localStorage.setItem('cartItems', JSON.stringify(cartItems));
      if (typeof window.updateCartBadge === 'function') window.updateCartBadge();
      alert('Đã thêm vào giỏ hàng!');
    });
  });
}

function renderPagination(totalPages) {
  const pagination = document.querySelector('.product-pagination');
  if (!pagination) return;

  if (!filteredProducts.length || totalPages <= 1) {
    pagination.innerHTML = '';
    return;
  }

  const createPageButton = (page, label = page, disabled = false, active = false) => `
    <button class="pagination-btn${active ? ' active' : ''}" data-page="${page}" ${disabled ? 'disabled' : ''}>
      ${label}
    </button>
  `;

  let html = createPageButton(currentPage - 1, '‹ Trước', currentPage === 1);
  for (let page = 1; page <= totalPages; page += 1) {
    html += createPageButton(page, page, false, page === currentPage);
  }
  html += createPageButton(currentPage + 1, 'Sau ›', currentPage === totalPages);

  pagination.innerHTML = html;
  pagination.querySelectorAll('.pagination-btn').forEach((button) => {
    button.addEventListener('click', () => {
      const page = Number(button.dataset.page);
      if (!Number.isFinite(page) || page < 1 || page > totalPages || page === currentPage) return;
      currentPage = page;
      renderCurrentPage();
      document.querySelector('.new-products')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

// ---------- Tải dữ liệu ----------
async function loadProducts() {
  try {
    const res = await fetch(`${API}/sanphams?limit=200`);
    const json = await res.json();
    allProducts = json.data || [];
    applyFilters();
  } catch (error) {
    console.error(error);
    alert('Không tải được danh sách sản phẩm từ backend.');
  }
}

// ---------- Khởi tạo ----------
document.addEventListener('DOMContentLoaded', () => {
  const query = new URLSearchParams(window.location.search).get('q');
  const input = document.querySelector('.search-box input');
  if (query && input) input.value = query;

  // Menu danh mục ở header gửi sự kiện kèm từ khoá cần lọc
  document.addEventListener('g5-category-change', (e) => {
    categoryKeywords = Array.isArray(e.detail?.keywords) ? e.detail.keywords : [];
    applyFilters();
  });

  document.querySelector('.btn-filter')?.addEventListener('click', applyFilters);
  document.querySelectorAll('input[name="price-filter"]').forEach((el) => el.addEventListener('change', applyFilters));
  document.querySelector('.search-box button')?.addEventListener('click', applyFilters);

  loadProducts();
});
