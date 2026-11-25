document.addEventListener('DOMContentLoaded', async () => {
  const footerHost = document.getElementById('footer');
  if (footerHost) {
    try {
      const res = await fetch('/Frontend/footer.html');
      const html = await res.text();
      footerHost.innerHTML = html;
    } catch (error) {
      console.error('Không thể tải footer:', error);
    }
  }

  loadChatbotWidget();
});

/** Nhúng chatbot AI vào mọi trang có footer (chỉ tải một lần) */
function loadChatbotWidget() {
  if (window.G5Chatbot) return;

  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = '/Asset/Css/chatbot.css';
  document.head.appendChild(css);

  const script = document.createElement('script');
  script.src = '/Asset/Js/chatbot.js';
  document.body.appendChild(script);
}
