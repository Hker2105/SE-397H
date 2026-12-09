/**
 * G5 LAPTOP - Chatbot AI widget.
 * Tự gắn nút chat nổi góc phải màn hình. Gọi API POST /api/chatbot
 * (backend hỗ trợ AI thật nếu cấu hình AI_API_KEY, ngược lại dùng bộ trả lời mẫu).
 *
 * Được footer.js tự động nhúng vào mọi trang khách hàng.
 */
(function () {
  'use strict';

  if (window.G5Chatbot) return;

  // Thử lần lượt các địa chỉ API, nhớ lại địa chỉ chạy được
  const API_CANDIDATES = ['http://127.0.0.1:3000/api', '/api'];
  let workingApi = sessionStorage.getItem('g5ChatbotApi') || null;

  const QUICK_REPLIES = [
    'Gợi ý laptop gaming dưới 25 triệu',
    'Laptop cho sinh viên giá rẻ',
    'Cửa hàng ở đâu?',
    'Cách đặt hàng?',
  ];

  const WELCOME =
    'Xin chào 👋 Mình là G5 Bot — trợ lý ảo của G5 LAPTOP.\n' +
    'Mình có thể giúp bạn tìm laptop, kiểm tra giá, tra cứu thông tin cửa hàng và hướng dẫn đặt hàng.';

  const history = [];

  let root = null;

  const state = {
    open: false,
    sending: false,
  };

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function renderText(text) {
    return escapeHtml(text).replace(/\n/g, '<br>');
  }

  function el(html) {
    const template = document.createElement('template');
    template.innerHTML = html.trim();
    return template.content.firstElementChild;
  }

  async function callApi(message) {
    const candidates = workingApi ? [workingApi] : [];
    API_CANDIDATES.forEach((base) => {
      if (!candidates.includes(base)) candidates.push(base);
    });

    let lastError = null;
    for (const base of candidates) {
      try {
        const res = await fetch(`${base}/chatbot`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message, history: history.slice(-8) }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = await res.json();
        workingApi = base;
        sessionStorage.setItem('g5ChatbotApi', base);
        return {
          text: payload.reply || 'Xin lỗi, mình chưa hiểu ý bạn. Bạn thử hỏi lại nhé!',
          source: payload.source === 'ai' ? 'ai' : 'rule',
        };
      } catch (error) {
        lastError = error;
      }
    }
    console.error('[G5Bot] Không gọi được API chatbot:', lastError);
    return {
      text: 'Mình đang không kết nối được tới máy chủ 😥. Bạn vui lòng thử lại sau hoặc liên hệ hotline +84-35338478 nhé!',
      source: 'offline',
    };
  }

  function addMessage(role, text, source) {
    const box = root.querySelector('.chatbot-messages');
    if (!box) return;

    const bubble = el(
      `<div class="chatbot-msg ${role === 'user' ? 'chatbot-msg--user' : 'chatbot-msg--bot'}">` +
        `<div class="chatbot-bubble">${renderText(text)}</div>` +
      `</div>`,
    );
    if (role === 'bot' && source) {
      const label = source === 'ai' ? 'AI' : source === 'rule' ? 'Gợi ý tự động' : 'Ngoại tuyến';
      bubble.querySelector('.chatbot-bubble').insertAdjacentHTML(
        'beforeend',
        `<span class="chatbot-source chatbot-source--${source}">${label}</span>`,
      );
    }
    box.appendChild(bubble);
    box.scrollTop = box.scrollHeight;
  }

  function showTyping() {
    const box = root.querySelector('.chatbot-messages');
    if (!box) return;
    const typing = el(
      '<div class="chatbot-msg chatbot-msg--bot chatbot-typing">' +
        '<div class="chatbot-bubble"><span></span><span></span><span></span></div>' +
      '</div>',
    );
    box.appendChild(typing);
    box.scrollTop = box.scrollHeight;
  }

  function hideTyping() {
    root.querySelector('.chatbot-typing')?.remove();
  }

  async function sendMessage(rawText) {
    const message = String(rawText || '').trim();
    if (!message || state.sending) return;

    const input = root.querySelector('.chatbot-input input');
    input.value = '';
    state.sending = true;

    addMessage('user', message);
    history.push({ role: 'user', content: message });
    showTyping();

    const result = await callApi(message);
    hideTyping();
    addMessage('bot', result.text, result.source);
    history.push({ role: 'assistant', content: result.text });

    state.sending = false;
    input.focus();
  }

  function setOpen(next) {
    state.open = next;
    root.classList.toggle('chatbot--open', next);
    if (next) {
      root.querySelector('.chatbot-input input')?.focus();
    }
  }

  function buildWidget() {
    root = el(
      '<div class="chatbot" aria-label="Trợ lý ảo G5 LAPTOP">' +
        '<button type="button" class="chatbot-toggle" aria-label="Mở trợ lý ảo">' +
          '<svg class="chatbot-toggle-icon" viewBox="0 0 24 24" width="26" height="26" fill="currentColor">' +
            '<path d="M12 3C6.9 3 2.8 6.4 2.8 10.6c0 2.4 1.3 4.5 3.4 5.9-.1 1-.6 2.4-1.7 3.5 0 0 2.6-.2 4.7-1.7.9.2 1.8.3 2.8.3 5.1 0 9.2-3.4 9.2-7.9S17.1 3 12 3z"/>' +
          '</svg>' +
          '<span class="chatbot-pulse"></span>' +
        '</button>' +
        '<section class="chatbot-panel" role="dialog" aria-label="Chat với trợ lý ảo">' +
          '<header class="chatbot-header">' +
            '<div class="chatbot-avatar">🤖</div>' +
            '<div class="chatbot-header-info">' +
              '<strong>G5 Bot</strong>' +
              '<span><i class="chatbot-online-dot"></i> Trợ lý ảo đang hoạt động</span>' +
            '</div>' +
            '<button type="button" class="chatbot-close" aria-label="Đóng chat">&times;</button>' +
          '</header>' +
          '<div class="chatbot-messages"></div>' +
          '<div class="chatbot-quick">' +
            QUICK_REPLIES.map((text) => `<button type="button" class="chatbot-chip">${escapeHtml(text)}</button>`).join('') +
          '</div>' +
          '<form class="chatbot-input">' +
            '<input type="text" placeholder="Nhập câu hỏi của bạn..." autocomplete="off" maxlength="500" />' +
            '<button type="submit" aria-label="Gửi tin nhắn">' +
              '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">' +
                '<path d="M2.5 21.5 22 12 2.5 2.5 2.5 10l14 2-14 2z"/>' +
              '</svg>' +
            '</button>' +
          '</form>' +
        '</section>' +
      '</div>',
    );

    document.body.appendChild(root);

    const quickReplies = root.querySelector('.chatbot-quick');
    let pointerStartX = 0;
    let scrollStartX = 0;
    let pointerDown = false;
    let activePointerId = null;
    let dragged = false;
    let suppressChipClick = false;

    // Allow mouse users to drag the quick-reply strip; touch keeps native swipe scrolling.
    quickReplies.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      pointerDown = true;
      activePointerId = event.pointerId;
      dragged = false;
      pointerStartX = event.clientX;
      scrollStartX = quickReplies.scrollLeft;
    });

    document.addEventListener('pointermove', (event) => {
      if (!pointerDown || event.pointerId !== activePointerId) return;
      const distance = event.clientX - pointerStartX;
      if (Math.abs(distance) > 4) {
        dragged = true;
        quickReplies.classList.add('is-dragging');
        event.preventDefault();
      }
      if (dragged) quickReplies.scrollLeft = scrollStartX - distance;
    });

    const finishQuickReplyDrag = (event) => {
      if (!pointerDown || (event && event.pointerId !== activePointerId)) return;
      pointerDown = false;
      activePointerId = null;
      quickReplies.classList.remove('is-dragging');
      if (dragged) {
        suppressChipClick = true;
        setTimeout(() => { suppressChipClick = false; }, 0);
      }
    };
    document.addEventListener('pointerup', finishQuickReplyDrag);
    document.addEventListener('pointercancel', finishQuickReplyDrag);
    quickReplies.addEventListener('click', (event) => {
      if (!suppressChipClick) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      suppressChipClick = false;
    }, true);

    root.querySelector('.chatbot-toggle').addEventListener('click', () => setOpen(!state.open));
    root.querySelector('.chatbot-close').addEventListener('click', () => setOpen(false));
    root.querySelector('.chatbot-input').addEventListener('submit', (event) => {
      event.preventDefault();
      sendMessage(root.querySelector('.chatbot-input input').value);
    });
    root.querySelectorAll('.chatbot-chip').forEach((chip) => {
      chip.addEventListener('click', () => sendMessage(chip.textContent));
    });

    addMessage('bot', WELCOME);
  }

  function init() {
    if (root || document.querySelector('.chatbot')) return;
    buildWidget();
  }

  window.G5Chatbot = { init };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
