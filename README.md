# G5 LAPTOP - Website bán laptop

Repo này gồm:
- **Frontend tĩnh**: HTML/CSS/JS ở root (`index.html`, `Owner/`, `Admin/`, `Asset/`, ...).
- **Backend API**: Node.js/Express, dùng dữ liệu từ `data/` và SQL dump trong `backend/database/`.

Server ở thư mục gốc phục vụ frontend và API tại **http://localhost:3000** để không đụng cổng 3000 của bản web kia. Chạy lệnh từ `backend/` như hướng dẫn dưới đây.

---

## 1) Yêu cầu môi trường
- Node.js >= 18

---
codex/fix-bugs-in-repository-d2y4lo

## 2) Cài đặt nhanh

```bash
# tại thư mục repo
cd backend
npm install
```

Server mặc định không cần MySQL hoặc cấu hình `.env` để khởi động.

---

## 3) Database tùy chọn (backend cũ)

Schema đầy đủ nằm tại `backend/database/schema.sql`.

Web tạo database: **https://dbdiagram.io/d/Shop_Laptop-69e3a0130aa78f6bc106ea8d**

Cách import:

**macOS/Linux (bash):**
```bash
mysql -u root -p < backend/database/schema.sql
```

**Windows PowerShell:**
```powershell
Get-Content backend/database/schema.sql | mysql -u root -p g5_laptop
```

> PowerShell không hỗ trợ toán tử `<` như bash nên phải dùng `Get-Content ... | mysql ...`.

---

## 4) Chạy backend + frontend cùng lúc

```bash
cd backend
npm start
```

Mở trình duyệt:
- Home: `http://localhost:3000/`
- Login owner: `http://localhost:3000/Owner/login.html`
- Admin products: `http://localhost:3000/Admin/product_management.html`

API ở namespace `/api/*`, ví dụ `GET /api/sanphams` và `POST /api/chatbot`.

---

## 5) Chatbot AI (G5 Bot)

Web có sẵn chatbot hỗ trợ khách hàng ở góc phải mọi trang (tự gắn qua `Asset/Js/footer.js`).

- **Không cần cấu hình gì**: bot dùng bộ trả lời theo mẫu kết hợp tìm sản phẩm thật từ database (gợi ý laptop, kiểm tra giá, thông tin cửa hàng, hướng dẫn đặt hàng).
- **Muốn bot trả lời tự nhiên bằng AI thật**: thêm API key (bất kỳ API tương thích OpenAI) vào `backend/.env`:

```env
AI_API_KEY=your_api_key
AI_API_URL=https://api.z.ai/api/paas/v4/chat/completions
AI_MODEL=glm-4-flash
```

API: `POST /api/chatbot` với body `{ "message": "...", "history": [...] }` → `{ reply, source }` (`source` = `ai` hoặc `rule`).

---

## 6) Scripts

Trong `backend/package.json`:
- `npm start`: chạy server ở thư mục gốc (`node ../server.js`)
- `npm run dev`: chạy server ở thư mục gốc với nodemon
- `npm run doctor`: kiểm tra cú pháp server

## 7) Ghi chú
- File `.env` và `node_modules` đã được ignore bằng `.gitignore`.
- Upload ảnh sản phẩm sẽ nằm trong thư mục `uploads/`.


---

## 8) Troubleshooting nhanh

Nếu lệnh báo cổng 3000 đang được sử dụng, dừng tiến trình đang dùng cổng đó hoặc đặt biến `PORT` sang một cổng khác. Có thể kiểm tra cú pháp server bằng `npm run doctor` trong thư mục `backend/`.

## 9) Lưu ý cho Windows PowerShell
- Không chạy lệnh `bash` nếu máy bạn không cài Git Bash/WSL.
