document.addEventListener('DOMContentLoaded', () => {
  const SHIPPING_FEE = 200000;
  const VOUCHER_KEY = 'g5CartVoucher';

  const bodyEl = document.getElementById('cartItemsBody');
  const emptyEl = document.getElementById('cartEmpty');
  const subtotalEl = document.getElementById('cartSubtotal');
  const shippingEl = document.getElementById('cartShipping');
  const discountEl = document.getElementById('cartDiscount');
  const discountRowEl = document.getElementById('cartDiscountRow');
  const totalEl = document.getElementById('cartTotal');
  const checkoutBtn = document.getElementById('checkoutBtn');
  const voucherInput = document.getElementById('voucherInput');
  const voucherApplyBtn = document.getElementById('voucherApply');
  const voucherRemoveBtn = document.getElementById('voucherRemove');
  const voucherMsgEl = document.getElementById('voucherMsg');

  if (!bodyEl || !totalEl) return;

  let appliedVoucher = null;
  let applyingVoucher = false;

  const getCartItems = () => JSON.parse(localStorage.getItem('cartItems') || '[]');
  const saveCartItems = (items) => localStorage.setItem('cartItems', JSON.stringify(items));

  function formatVnd(value) {
    return `${Math.max(0, Math.round(Number(value) || 0)).toLocaleString('vi-VN')} VNĐ`;
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ---------------------------------------------------------------------------
  // Voucher: kiểm tra qua API (nếu có), nhưng trang vẫn dùng được khi API lỗi
  // ---------------------------------------------------------------------------
  const API_CANDIDATES = ['/api', 'http://127.0.0.1:3000/api'];

  async function fetchVouchers() {
    const remembered = sessionStorage.getItem('g5CartApi');
    const candidates = remembered ? [remembered, ...API_CANDIDATES] : API_CANDIDATES;

    for (const base of candidates) {
      try {
        const res = await fetch(`${base}/vouchers`, { signal: AbortSignal.timeout(4000) });
        if (!res.ok) continue;
        const payload = await res.json();
        sessionStorage.setItem('g5CartApi', base);
        return Array.isArray(payload) ? payload : payload.data || [];
      } catch {
        // thử địa chỉ kế tiếp
      }
    }
    return null;
  }

  function isVoucherUsable(voucher) {
    const now = new Date();
    if (voucher.NgayBD && now < new Date(voucher.NgayBD)) return false;
    if (voucher.NgayKT && now > new Date(voucher.NgayKT)) return false;
    if (Number(voucher.SoLuong) <= 0) return false;
    return true;
  }

  function voucherDiscount(voucher, subtotal) {
    const value = Number(voucher.GiaTri || 0);
    return value > 0 && value <= 100
      ? Math.min(subtotal * value / 100, subtotal)
      : Math.min(value, subtotal);
  }

  function showVoucherMsg(text, isError) {
    voucherMsgEl.hidden = false;
    voucherMsgEl.textContent = text;
    voucherMsgEl.classList.toggle('cart_voucher-msg--error', Boolean(isError));
  }

  async function checkVoucher(code, { silent = false } = {}) {
    const vouchers = await fetchVouchers();
    if (vouchers === null) {
      if (!silent) showVoucherMsg('Không kiểm tra được mã lúc này, bạn thử lại sau nhé.', true);
      return null;
    }

    const voucher = vouchers.find(
      (item) => String(item.MaVoucher || '').toLowerCase() === code.toLowerCase(),
    );

    if (!voucher) {
      if (!silent) showVoucherMsg('Mã giảm giá không tồn tại.', true);
      return null;
    }
    if (!isVoucherUsable(voucher)) {
      if (!silent) showVoucherMsg('Mã đã hết hạn hoặc hết lượt sử dụng.', true);
      return null;
    }
    return voucher;
  }

  async function applyVoucher() {
    const code = voucherInput.value.trim();
    if (!code) {
      showVoucherMsg('Bạn chưa nhập mã giảm giá.', true);
      return;
    }
    if (applyingVoucher) return;

    applyingVoucher = true;
    voucherApplyBtn.disabled = true;
    try {
      const voucher = await checkVoucher(code);
      if (voucher) {
        appliedVoucher = voucher;
        sessionStorage.setItem(VOUCHER_KEY, code);
        const value = Number(voucher.GiaTri || 0);
        showVoucherMsg(
          value > 0 && value <= 100
            ? `Áp dụng thành công: giảm ${value}% tổng tiền hàng.`
            : `Áp dụng thành công: giảm ${formatVnd(value)}.`,
          false,
        );
      } else {
        appliedVoucher = null;
        sessionStorage.removeItem(VOUCHER_KEY);
      }
    } finally {
      applyingVoucher = false;
      voucherApplyBtn.disabled = false;
    }
    updateTotals();
  }

  function removeVoucher() {
    appliedVoucher = null;
    sessionStorage.removeItem(VOUCHER_KEY);
    voucherInput.value = '';
    voucherMsgEl.hidden = true;
    updateTotals();
  }

  // ---------------------------------------------------------------------------
  // Ảnh sản phẩm: thử lần lượt các đường dẫn (giống index.js), lỗi thì hiện icon
  // ---------------------------------------------------------------------------
  const CART_API = 'http://127.0.0.1:3000/api';

  function getImageCandidates(fileName) {
    const raw = String(fileName || '').trim();
    if (!raw) return [];
    if (/^https?:\/\//i.test(raw)) return [raw];
    const name = raw.split('/').pop().split('\\').pop();
    if (!name) return [];
    return [
      `${CART_API}/images/${encodeURIComponent(name)}`,
      `/backend/Assets/${encodeURIComponent(name)}`,
    ];
  }

  window.__cartImgFallback = (img) => {
    const candidates = JSON.parse(decodeURIComponent(img.dataset.candidates || '[]'));
    const next = Number(img.dataset.imgIdx || 0) + 1;
    img.dataset.imgIdx = String(next);
    if (candidates[next]) {
      img.src = candidates[next];
    } else {
      img.remove();
    }
  };

  // ---------------------------------------------------------------------------
  // Giỏ hàng
  // ---------------------------------------------------------------------------
  function updateTotals() {
    const items = getCartItems();
    const subtotal = items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0);
    const shipping = items.length > 0 ? SHIPPING_FEE : 0;
    const discount = appliedVoucher ? voucherDiscount(appliedVoucher, subtotal) : 0;

    subtotalEl.textContent = formatVnd(subtotal);
    shippingEl.textContent = formatVnd(shipping);
    discountEl.textContent = `-${formatVnd(discount)}`;
    discountRowEl.hidden = !appliedVoucher || discount <= 0;
    totalEl.textContent = formatVnd(subtotal - discount + shipping);
    checkoutBtn.disabled = items.length === 0;

    if (typeof window.updateCartBadge === 'function') window.updateCartBadge();
  }

  function itemRowHtml(item, index) {
    const lineTotal = Number(item.price || 0) * Number(item.quantity || 0);
    const candidates = getImageCandidates(item.img);
    const thumb = `
      <i class="fa-solid fa-laptop"></i>
      ${candidates.length > 0
        ? `<img src="${escapeHtml(candidates[0])}" alt="${escapeHtml(item.name)}"
             data-img-idx="0" data-candidates="${encodeURIComponent(JSON.stringify(candidates))}"
             onerror="window.__cartImgFallback(this)">`
        : ''}
    `;

    return `
      <div class="cart_item" data-index="${index}">
        <div class="cart_product">
          <div class="cart_thumb">${thumb}</div>
          <div class="cart_product-info">
            <strong>${escapeHtml(item.name)}</strong>
            <span class="cart_unit">${formatVnd(item.price)}</span>
          </div>
        </div>
        <div class="cart_cell cart_price">${formatVnd(item.price)}</div>
        <div class="cart_qty">
          <button type="button" class="qty-step" data-action="dec" aria-label="Giảm số lượng">−</button>
          <input type="number" min="1" value="${Number(item.quantity) || 1}" class="qty-input" data-index="${index}">
          <button type="button" class="qty-step" data-action="inc" aria-label="Tăng số lượng">+</button>
        </div>
        <div class="cart_cell cart_line">${formatVnd(lineTotal)}</div>
        <button type="button" class="cart_remove" title="Xoá sản phẩm" data-index="${index}">
          <i class="fa-solid fa-trash-can"></i>
        </button>
      </div>
    `;
  }

  function renderCart() {
    const cartItems = getCartItems();
    emptyEl.hidden = cartItems.length > 0;
    bodyEl.innerHTML = cartItems.map(itemRowHtml).join('');

    bodyEl.querySelectorAll('.qty-input').forEach((input) => {
      input.addEventListener('change', (e) => {
        const items = getCartItems();
        const idx = Number(e.target.dataset.index);
        let val = parseInt(e.target.value, 10);
        if (!Number.isFinite(val) || val < 1) val = 1;
        if (items[idx]) {
          items[idx].quantity = val;
          saveCartItems(items);
        }
        renderCart();
      });
    });

    bodyEl.querySelectorAll('.qty-step').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = btn.closest('.cart_item');
        const input = row.querySelector('.qty-input');
        const idx = Number(input.dataset.index);
        const delta = btn.dataset.action === 'inc' ? 1 : -1;
        const items = getCartItems();
        if (!items[idx]) return;
        items[idx].quantity = Math.max(1, (Number(items[idx].quantity) || 1) + delta);
        saveCartItems(items);
        renderCart();
      });
    });

    bodyEl.querySelectorAll('.cart_remove').forEach((btn) => {
      btn.addEventListener('click', () => {
        const items = getCartItems();
        items.splice(Number(btn.dataset.index), 1);
        saveCartItems(items);
        renderCart();
      });
    });

    updateTotals();
  }

  checkoutBtn?.addEventListener('click', () => {
    if (getCartItems().length === 0) {
      alert('Giỏ hàng đang trống!');
      return;
    }
    window.location.href = '/Owner/pay.html';
  });

  voucherApplyBtn?.addEventListener('click', applyVoucher);
  voucherInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyVoucher();
    }
  });
  voucherRemoveBtn?.addEventListener('click', removeVoucher);

  // Khôi phục mã đã áp dụng ở phiên trước (nếu vẫn còn hiệu lực)
  (async () => {
    const savedCode = sessionStorage.getItem(VOUCHER_KEY);
    if (savedCode) {
      const voucher = await checkVoucher(savedCode, { silent: true });
      if (voucher) {
        appliedVoucher = voucher;
        voucherInput.value = savedCode;
        updateTotals();
      } else {
        sessionStorage.removeItem(VOUCHER_KEY);
      }
    }
  })();

  renderCart();
});
