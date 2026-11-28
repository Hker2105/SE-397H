document.addEventListener('DOMContentLoaded', () => {
  const addButtons = Array.from(document.querySelectorAll('.product-card .action-link'))
    .filter((link) => link.textContent.includes('Thêm vào giỏ hàng'));

  addButtons.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();

      const card = btn.closest('.product-card');
      if (!card) return;

      const name = card.querySelector('.product-name')?.textContent?.trim() || 'Sản phẩm';
      const priceText = card.querySelector('.product-price')?.textContent?.trim() || '0';
      const price = Number((priceText.match(/\d+/g) || []).join('')) || 0;

      const cartItems = JSON.parse(localStorage.getItem('cartItems') || '[]');
      const existing = cartItems.find((item) => item.name === name);

      if (existing) {
        existing.quantity += 1;
      } else {
        cartItems.push({ name, price, quantity: 1 });
      }

      localStorage.setItem('cartItems', JSON.stringify(cartItems));

      if (typeof window.updateCartBadge === 'function') {
        window.updateCartBadge();
      }

      alert('Đã thêm vào giỏ hàng!');
    });
  });

  const filterProducts = () => {
    const input = document.querySelector('.search-box input');
    const keyword = (input?.value || '').trim().toLowerCase();
    const cards = document.querySelectorAll('.product-grid .product-card');

    let visible = 0;
    cards.forEach((card) => {
      const name = card.querySelector('.product-name')?.textContent?.toLowerCase() || '';
      const show = !keyword || name.includes(keyword);
      card.style.display = show ? '' : 'none';
      if (show) visible += 1;
    });

    if (keyword && visible === 0) {
      window.location.href = `/Owner/sanphamcuahang.html?q=${encodeURIComponent(keyword)}`;
      return;
    }

    document.querySelector('.new-products')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const bindSearch = () => {
    const input = document.querySelector('.search-box input');
    const button = document.querySelector('.search-box button');
    if (!input || !button || button.dataset.searchBound === '1') return false;

    button.dataset.searchBound = '1';
    button.addEventListener('click', filterProducts);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        filterProducts();
      }
    });
    return true;
  };


  if (!bindSearch()) {
    const timer = setInterval(() => {
      if (bindSearch()) clearInterval(timer);
    }, 200);
    setTimeout(() => clearInterval(timer), 5000);
  }
});

  const API = 'http://127.0.0.1:3000/api';
  let allProducts = [];
  function escapeHtml(text) {
      return String(text || '')
          .replaceAll('&', '&amp;')
          .replaceAll('"', '&quot;')
          .replaceAll("'", '&#39;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;');
  }

  function getImageCandidates(fileName) {
      const raw = String(fileName || '').trim();
      if (!raw) return [];
      if (/^https?:\/\//i.test(raw)) return [raw];
      const name = raw.split('/').pop().split('\\').pop();
      if (!name) return [];
      return [
          `${API}/images/${encodeURIComponent(name)}`,
          `/backend/Assets/${encodeURIComponent(name)}`,
          `../backend/Assets/${encodeURIComponent(name)}`
      ];
  }

  function imageTag(fileName, alt) {
      const candidates = getImageCandidates(fileName);
      const fallback = 'https://via.placeholder.com/320x220?text=No+Image';
      const firstSrc = candidates[0] || fallback;
      const encodedCandidates = encodeURIComponent(JSON.stringify(candidates));
      return `<img src="${firstSrc}" alt="${escapeHtml(alt)}" data-img-idx="0" data-fallback="${fallback}" data-candidates="${encodedCandidates}" class="product-image">`;
  }

  function bindProductImageFallbacks(scope = document) {
      scope.querySelectorAll('img.product-image').forEach((img) => {
          if (img.dataset.fallbackBound === '1') return;
          img.dataset.fallbackBound = '1';
          img.addEventListener('error', () => {
              const candidates = JSON.parse(decodeURIComponent(img.dataset.candidates || '%5B%5D'));
              const next = Number(img.dataset.imgIdx || 0) + 1;
              img.dataset.imgIdx = String(next);
              if (candidates[next]) {
                  img.src = candidates[next];
                  return;
              }
              img.onerror = null;
              img.src = img.dataset.fallback || 'https://via.placeholder.com/320x220?text=No+Image';
          });
      });
  }

  let currentPage = 1;
  const pageSize = 15;

  async function loadSanPham() {
      try {
          const res = await fetch(`${API}/sanphams?limit=100`);
          const json = await res.json();
          allProducts = json.data || [];
          renderProducts();
          renderPagination();
      } catch (err) {
          console.error('Lỗi load sản phẩm:', err);
      }
  }

  function renderProducts() {
      const grid = document.getElementById('product-grid');
      if (!grid) return;

      const start = (currentPage - 1) * pageSize;
      const end = start + pageSize;
      const data = allProducts.slice(start, end);

      if (data.length === 0) {
          grid.innerHTML = '<p>Không có sản phẩm nào</p>';
          return;
      }

      grid.innerHTML = data.map(item => `
          <div class="product-card">
              <div class="product-img-box">
                  ${imageTag(item.HinhAnh, item.TenSP)}
              </div>
              <h3 class="product-name">${item.TenSP}</h3>
              <p class="product-price">${item.Gia.toLocaleString('vi-VN')} VND</p>
              <div class="product-actions">
                  <a href="/Owner/Product_details.html?id=${item.MaSP}" class="action-link">👁 Xem chi tiết</a>
                  <a href="#" class="action-link"
                    data-id="${item.MaSP}"
                    data-name="${item.TenSP}"
                    data-price="${item.Gia}"
                    data-img="${item.HinhAnh}">🛒 Thêm vào giỏ hàng</a>
              </div>
          </div>
      `).join('');

      bindProductImageFallbacks(grid);

      // Gắn sự kiện thêm giỏ hàng
      grid.querySelectorAll('.action-link[data-id]').forEach(btn => {
          btn.addEventListener('click', function(e) {
              e.preventDefault();
              const cartItems = JSON.parse(localStorage.getItem('cartItems') || '[]');
              const existing = cartItems.find(item => item.id === this.dataset.id);
              if (existing) {
                  existing.quantity += 1;
              } else {
                  cartItems.push({
                      id: this.dataset.id,
                      name: this.dataset.name,
                      price: parseInt(this.dataset.price),
                      img: this.dataset.img,
                      quantity: 1
                  });
              }
              localStorage.setItem('cartItems', JSON.stringify(cartItems));
              alert('Đã thêm vào giỏ hàng!');
          });
      });
  }

  function renderPagination() {
      const totalPages = Math.ceil(allProducts.length / pageSize);
      
      // Xoá pagination cũ nếu có
      let pagination = document.getElementById('pagination');
      if (!pagination) {
          pagination = document.createElement('div');
          pagination.id = 'pagination';
          pagination.style.cssText = 'display:flex; justify-content:center; gap:8px; margin:30px 0;';
          document.getElementById('product-grid').after(pagination);
      }

      let html = '';

      // Nút Prev
      html += `<button onclick="changePage(${currentPage - 1})" 
          ${currentPage === 1 ? 'disabled' : ''}
          style="padding:8px 16px; cursor:pointer; border:1px solid #ccc; background:${currentPage === 1 ? '#eee' : '#fff'}">
          ← Trước
      </button>`;

      // Số trang
      for (let i = 1; i <= totalPages; i++) {
          html += `<button onclick="changePage(${i})"
              style="padding:8px 14px; cursor:pointer; border:1px solid #ccc; 
              background:${i === currentPage ? '#00e5ff' : '#fff'};
              font-weight:${i === currentPage ? 'bold' : 'normal'}">
              ${i}
          </button>`;
      }

      // Nút Next
      html += `<button onclick="changePage(${currentPage + 1})"
          ${currentPage === totalPages ? 'disabled' : ''}
          style="padding:8px 16px; cursor:pointer; border:1px solid #ccc; background:${currentPage === totalPages ? '#eee' : '#fff'}">
          Tiếp →
      </button>`;

      pagination.innerHTML = html;
  }

  function changePage(page) {
      const totalPages = Math.ceil(allProducts.length / pageSize);
      if (page < 1 || page > totalPages) return;
      currentPage = page;
      renderProducts();
      renderPagination();
      document.querySelector('.new-products').scrollIntoView({ behavior: 'smooth' });
  }

  loadSanPham();

  // ---------- Banner slider ----------
  (function initBannerSlider() {
      const SLIDE_INTERVAL = 1500; // 1.5 giây

      const slider = document.getElementById('bannerSlider');
      if (!slider) return;

      const slides = Array.from(slider.querySelectorAll('.banner-slide'));
      const dotsBox = document.getElementById('bannerDots');
      if (slides.length < 2) return;

      let current = 0;
      let timer = null;

      const dots = slides.map((_, i) => {
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.setAttribute('aria-label', `Banner ${i + 1}`);
          dot.addEventListener('click', () => { goTo(i); restart(); });
          dotsBox.appendChild(dot);
          return dot;
      });

      function goTo(index) {
          slides[current].classList.remove('active');
          dots[current].classList.remove('active');
          current = (index + slides.length) % slides.length;
          slides[current].classList.add('active');
          dots[current].classList.add('active');
      }

      function start() { timer = setInterval(() => goTo(current + 1), SLIDE_INTERVAL); }
      function stop() { clearInterval(timer); }
      function restart() { stop(); start(); }

      slider.addEventListener('mouseenter', stop);
      slider.addEventListener('mouseleave', start);

      goTo(0);
      start();
  })();
