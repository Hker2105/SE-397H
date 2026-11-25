import db from '../models'

const STORE_INFO = {
  address: '01 Nguyễn Văn Linh, Đà Nẵng',
  email: 'g5shoplaptop@gmail.com',
  phone: '+84-35338478',
}

const formatPrice = (value) => `${Number(value || 0).toLocaleString('vi-VN')}đ`

const removeDiacritics = (text) => String(text || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/g, 'd')

const INTENTS = [
  { key: 'greeting', pattern: /\b(xin chao|chao|hello|hi|hay|alo)\b/ },
  { key: 'thanks', pattern: /\b(cam on|thanks|thank you)\b/ },
  { key: 'store', pattern: /\b(dia chi|cua hang|o dau|lien he|hotline|email|so dien thoai|gio mo|gio lam)\b/ },
  { key: 'order', pattern: /\b(dat hang|gio hang|thanh toan|mua|ship|giao hang|voucher|giam gia|doi tra|bao hanh)\b/ },
]

function detectIntent(message) {
  const normalized = removeDiacritics(message.toLowerCase())
  return INTENTS.find((intent) => intent.pattern.test(normalized)) || null
}

function searchProducts(products, message, max = 3) {
  const keywords = removeDiacritics(message.toLowerCase())
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3)

  if (keywords.length === 0) return []

  return products
    .map((product) => {
      const haystack = removeDiacritics(`${product.TenSP || ''} ${product.MoTa || ''}`.toLowerCase())
      const score = keywords.reduce((total, keyword) => total + (haystack.includes(keyword) ? 1 : 0), 0)
      return { product, score }
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((item) => item.product)
}

function describeProduct(product) {
  const stock = Number(product.SoLuongTon) > 0 ? `còn ${product.SoLuongTon} chiếc` : 'tạm hết hàng'
  return `• ${product.TenSP} — ${formatPrice(product.Gia)} (${stock})`
}

function ruleReply(message, products) {
  const intent = detectIntent(message)
  const matched = ['store', 'greeting', 'thanks'].includes(intent?.key)
    ? null
    : searchProducts(products, message)

  if (matched && matched.length > 0) {
    return [
      'Mình tìm thấy một số sản phẩm phù hợp cho bạn:',
      ...matched.map(describeProduct),
      '',
      'Bạn xem chi tiết tại trang Sản phẩm của shop nhé!',
    ].join('\n')
  }

  switch (intent?.key) {
    case 'greeting':
      return 'Xin chào! Mình là trợ lý ảo của G5 LAPTOP. Bạn đang tìm laptop như thế nào? Gõ nhu cầu (ví dụ: "laptop gaming dưới 25 triệu") để mình tư vấn nhé!'
    case 'thanks':
      return 'Không có gì ạ! Nếu cần tư vấn thêm về laptop, đơn hàng hay bảo hành, bạn cứ nhắn mình nhé. 🥰'
    case 'store':
      return `Cửa hàng G5 LAPTOP tại ${STORE_INFO.address}.\nEmail: ${STORE_INFO.email} — Hotline: ${STORE_INFO.phone}. Rất mong được đón tiếp bạn!`
    case 'order':
      return 'Bạn thêm sản phẩm vào giỏ hàng rồi vào trang "Giỏ hàng" để đặt hàng nhé. Shop hỗ trợ thanh toán khi nhận hàng và chuyển khoản, giao hàng toàn quốc. Có voucher giảm giá tại trang chủ!'
    default:
      return 'Mình có thể giúp bạn: tìm laptop theo nhu cầu, kiểm tra giá, thông tin cửa hàng và hướng dẫn đặt hàng. Bạn thử hỏi "gợi ý laptop gaming dưới 25 triệu" xem nhé!'
  }
}

async function getCatalog() {
  try {
    const products = await db.SANPHAM.findAll({
      attributes: ['MaSP', 'TenSP', 'Gia', 'SoLuongTon', 'MoTa'],
      limit: 30,
    })
    return products.map((p) => p.toJSON())
  } catch (error) {
    console.error('[chatbot] Không đọc được sản phẩm:', error.message)
    return []
  }
}

async function aiReply(message, history, products) {
  const apiKey = process.env.AI_API_KEY
  if (!apiKey) return null

  const apiUrl = process.env.AI_API_URL || 'https://api.z.ai/api/paas/v4/chat/completions'
  const model = process.env.AI_MODEL || 'glm-4-flash'

  const catalog = products
    .map((p) => `- ${p.TenSP} | ${formatPrice(p.Gia)} | tồn ${p.SoLuongTon}`)
    .join('\n')

  const chatMessages = [
    {
      role: 'system',
      content: [
        'Bạn là trợ lý ảo của cửa hàng laptop G5 LAPTOP tại Đà Nẵng. Trả lời TIẾNG VIỆT, ngắn gọn, thân thiện.',
        'Chỉ tư vấn dựa trên danh sách sản phẩm bên dưới, không bịa sản phẩm hay giá.',
        `Cửa hàng: ${STORE_INFO.address} — ${STORE_INFO.email} — ${STORE_INFO.phone}.`,
        'Danh sách sản phẩm hiện có:',
        catalog || '(chưa có dữ liệu)',
      ].join('\n'),
    },
    ...history.slice(-8).map((item) => ({
      role: item.role === 'assistant' ? 'assistant' : 'user',
      content: String(item.content || ''),
    })),
    { role: 'user', content: String(message) },
  ]

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, messages: chatMessages, temperature: 0.5, max_tokens: 500 }),
      signal: AbortSignal.timeout(15000),
    })

    if (!response.ok) return null
    const payload = await response.json()
    return payload?.choices?.[0]?.message?.content?.trim() || null
  } catch (error) {
    console.error('[chatbot] Lỗi gọi AI:', error.message)
    return null
  }
}

export async function chat(req, res) {
  const { message = '', history = [] } = req.body || {}
  if (!String(message).trim()) {
    return res.status(400).json({ message: 'Thiếu nội dung tin nhắn.' })
  }

  const products = await getCatalog()
  const ai = await aiReply(message, history, products)
  if (ai) {
    return res.status(200).json({ message: 'Trả lời thành công', reply: ai, source: 'ai' })
  }

  return res.status(200).json({
    message: 'Trả lời thành công',
    reply: ruleReply(String(message), products),
    source: 'rule',
  })
}
