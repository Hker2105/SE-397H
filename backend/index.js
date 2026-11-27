import express from 'express'
import dotenv from 'dotenv'
import os from 'os'
import path from 'path'
import cors from 'cors'
import db from './models'
import { AppRoute } from './AppRoute'

dotenv.config()

const app = express()
const port = process?.env?.PORT ?? 3000

// Thư mục gốc dự án (chứa Owner, Admin, Asset, backend...)
const ROOT_DIR = path.join(__dirname, '..')

// ---------------------------------------------------------------------------
// Middleware chung
// ---------------------------------------------------------------------------
app.use(cors({ origin: '*' }))
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

// ---------------------------------------------------------------------------
// Chặn truy cập file nhạy cảm khi phục vụ thư mục gốc
// ---------------------------------------------------------------------------
const BLOCKED_PATTERNS = [
    /^\/\.env/i,
    /^\/\.git/i,
    /^\/node_modules/i,
    /^\/backend\/(?!uploads)/i,   // chặn mã nguồn backend, chỉ cho phép backend/uploads
    /^\/server(\/|\.js)/i,
    /^\/data(\/|$)/i,
    /package(-lock)?\.json$/i,
    /yarn\.lock$/i,
]

app.use((req, res, next) => {
    let pathname = req.path
    try {
        pathname = decodeURIComponent(req.path)
    } catch (_) {}

    if (BLOCKED_PATTERNS.some((pattern) => pattern.test(pathname))) {
        return res.status(404).json({ message: 'Không tìm thấy đường dẫn.' })
    }
    next()
})

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------
app.get('/api/healthcheck', async (req, res) => {
    try {
        await db.sequelize.authenticate()

        const cpuLoad = os.loadavg()
        const memoryUsage = process.memoryUsage()
        const cpuPercentage = (cpuLoad[0] / os.cpus().length) * 100

        const toMB = (bytes) => (bytes / 1024 / 1024).toFixed(2) + ' MB'
        const toGB = (bytes) => (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB'

        res.status(200).json({
            status: 'OK',
            database: 'Connected',
            cpuLoad: {
                '1 Minute Average Load': cpuLoad[0].toFixed(2),
                '5 Minute Average Load': cpuLoad[1].toFixed(2),
                '15 Minute Average Load': cpuLoad[2].toFixed(2),
                'CPU Usage Percentage': cpuPercentage.toFixed(2) + '%',
            },
            memoryUsage: {
                rss: toMB(memoryUsage.rss),
                heapTotal: toMB(memoryUsage.heapTotal),
                heapUsed: toMB(memoryUsage.heapUsed),
                external: toMB(memoryUsage.external),
                totalRAM: toGB(os.totalmem()),
                freeRAM: toGB(os.freemem()),
            },
        })
    } catch (error) {
        res.status(500).json({
            status: 'Failed',
            message: 'Health check failed',
            error: error.message,
        })
    }
})

// Các route /api/... (khachhangs, sanphams, donhangs, danhgias, ...)
AppRoute(app)

// API không tồn tại -> trả JSON thay vì HTML
app.use('/api', (req, res) => {
    res.status(404).json({ message: 'Không tìm thấy đường dẫn.' })
})

// ---------------------------------------------------------------------------
// Ảnh và giao diện
// ---------------------------------------------------------------------------
// Ảnh sản phẩm: /uploads/<file>
app.use('/uploads', express.static(path.join(__dirname, 'uploads')))

// Giao diện: /Owner/..., /Admin/..., /Asset/..., (và /backend/uploads/<file>)
app.use(express.static(ROOT_DIR))

// Trang chủ -> trang bán hàng của khách
app.get('/', (req, res) => {
    res.redirect('/Owner/index.html')
})

// ---------------------------------------------------------------------------
// Xử lý lỗi tập trung
// ---------------------------------------------------------------------------
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    console.error(err)
    res.status(err.status || 500).json({
        message: err.message || 'Lỗi máy chủ.',
    })
})

// ---------------------------------------------------------------------------
// Khởi động
// ---------------------------------------------------------------------------
async function start() {
    try {
        await db.sequelize.authenticate()
        console.log('Kết nối MySQL thành công.')
    } catch (error) {
        console.error('Không kết nối được MySQL:', error.message)
        console.error('Server vẫn chạy nhưng các API cần database sẽ lỗi. Kiểm tra MySQL và file backend/.env.')
    }

    app.listen(port, () => {
        console.log(`G5 LAPTOP server running on http://127.0.0.1:${port}`)
        console.log(`Giao diện: http://127.0.0.1:${port}/Owner/index.html`)
        console.log(`Admin:     http://127.0.0.1:${port}/Admin/order_management.html`)
    })
}

start()

/**
 * Lệnh hay dùng:
 *
 * Tạo model:        npx sequelize-cli model:generate --name GIOHANG --attributes "" --force
 * Chạy migration:   npx sequelize-cli db:migrate
 * Hoàn tác:         npx sequelize-cli db:migrate:undo
 *
 * SELECT * FROM information_schema.table_constraints
 *   WHERE table_schema = 'shop_laptop' AND table_name = 'giohangs';
 */