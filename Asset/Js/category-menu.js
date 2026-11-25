/**
 * G5 LAPTOP - Menu danh mục sản phẩm dùng chung cho header.
 *
 * Chỉ hiển thị ở các trang mua sắm (trang chủ, trang sản phẩm).
 * Ở các trang khác (giỏ hàng, tài khoản, lịch sử đơn hàng...) sẽ tự gỡ nút dropdown.
 *
 * Chọn danh mục sẽ phát sự kiện 'g5-category-change' (kèm keywords)
 * để trang sản phẩm lọc theo state, đồng thời tự ẩn/hiện thẻ sản phẩm
 * trên các trang hiển thị lưới tĩnh (trang chủ).
 */
(function () {
  'use strict';

  if (window.G5CategoryMenu) return;

  const CATEGORY_RULES = {
    'Tất cả sản phẩm': [],
    'Gaming': ['gaming', 'tuf', 'rog', 'msi'],
    'Macbook': ['macbook'],
    'Học tập/văn phòng': ['aspire', 'vivobook', 'swift', 'inspiron', 'idea'],
    'Đồ họa, Kỹ thuật': ['xps', 'thinkpad', 'legion', 'predator'],
    'Cao cấp/Sang trọng': ['xps', 'spectre', 'zenbook', 'prestige', 'expertbook', 'macbook pro'],
    'Cũ': ['cũ', 'used'],
  };

  const MENU_ICONS = {
    'Tất cả sản phẩm': 'fa-solid fa-grip',
    'Gaming': 'fa-solid fa-gamepad',
    'Macbook': 'fa-brands fa-apple',
    'Học tập/văn phòng': 'fa-solid fa-graduation-cap',
    'Đồ họa, Kỹ thuật': 'fa-solid fa-palette',
    'Cao cấp/Sang trọng': 'fa-solid fa-gem',
    'Cũ': 'fa-solid fa-recycle',
  };

  // Menu chỉ có ý nghĩa lọc sản phẩm nên chỉ hiện ở các trang bán hàng
  const ALLOWED_PAGES = ['index.html', 'sanphamcuahang.html'];

  let menu = null;

  const pageName = () => (location.pathname.split('/').pop() || '').toLowerCase();

  function buildMenu() {
    const dropdown = document.querySelector('.navbar .dropdown');
    if (!dropdown) return;

    menu = document.createElement('ul');
    menu.className = 'g5-cat-menu';
    menu.id = 'g5-category-menu';

    menu.innerHTML = Object.keys(CATEGORY_RULES)
      .map((name) => `
        <li>
          <a href="#" data-category="${name}">
            <i class="${MENU_ICONS[name] || 'fa-solid fa-tag'}"></i>${name}
          </a>
        </li>
      `)
      .join('');

    dropdown.appendChild(menu);

    const btn = dropdown.querySelector('.dropbtn');
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      placeMenu();
      menu.classList.toggle('is-open');
    });

    window.addEventListener('resize', () => {
      if (menu.classList.contains('is-open')) placeMenu();
    });

    document.addEventListener('click', (e) => {
      if (!menu.contains(e.target) && !btn.contains(e.target)) {
        menu.classList.remove('is-open');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') menu.classList.remove('is-open');
    });

    menu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        selectCategory(link);
      });
    });
  }

  function placeMenu() {
    const btn = document.querySelector('.navbar .dropbtn');
    if (!btn || !menu) return;
    const rect = btn.getBoundingClientRect();
    menu.style.position = 'fixed';
    menu.style.left = `${rect.left}px`;
    menu.style.top = `${rect.bottom + 6}px`;
    menu.style.width = `${Math.max(rect.width, 240)}px`;
    menu.style.zIndex = '9999';
  }

  function selectCategory(link) {
    menu.querySelectorAll('a').forEach((item) => item.classList.remove('active'));
    link.classList.add('active');
    menu.classList.remove('is-open');

    const name = link.dataset.category;
    const keywords = CATEGORY_RULES[name] || [];

    // Trang sản phẩm (owner_products.js) lọc theo state để phân trang đúng
    document.dispatchEvent(new CustomEvent('g5-category-change', { detail: { name, keywords } }));

    // Trang chủ và các lưới tĩnh: ẩn/hiện thẻ theo tên sản phẩm
    const cards = document.querySelectorAll('.product-grid .product-card');
    cards.forEach((card) => {
      const text = card.querySelector('.product-name')?.textContent?.toLowerCase() || '';
      const show = !keywords.length || keywords.some((kw) => text.includes(kw));
      card.style.display = show ? '' : 'none';
    });

    document.querySelector('.new-products')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function init() {
    if (!ALLOWED_PAGES.includes(pageName())) {
      // Giỏ hàng / tài khoản / lịch sử đơn hàng...: gỡ nút dropdown
      document.querySelector('.navbar .dropdown')?.remove();
      return;
    }
    buildMenu();
  }

  window.G5CategoryMenu = { init };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
