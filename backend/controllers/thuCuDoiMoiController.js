import db from "../models";

export async function getThuCuDoiMois(req, res) {
    try {
        const { page = 1, limit, maKhachHang, MaKhachHang } = req.query;
        const pageSize = limit ? parseInt(limit) : 10;
        const currentPage = parseInt(page, 10);
        const offset = (currentPage - 1) * pageSize;
        const customerId = maKhachHang || MaKhachHang;
        const where = customerId ? { MaKhachHang: customerId } : {};

        const [rows, total] = await Promise.all([
            db.THUCUDOIMOI.findAll({ where, limit: pageSize, offset, order: [['createdAt', 'DESC']] }),
            db.THUCUDOIMOI.count({ where })
        ]);

        res.status(200).json({
            message: 'Lấy danh sách thu cũ đổi mới thành công',
            data: rows,
            currentPage,
            totalPages: Math.ceil(total / pageSize),
            total
        });
    } catch (error) {
        res.status(500).json({ message: 'Xảy ra lỗi', error: error.message });
    }
}

export async function getThuCuDoiMoiById(req, res) {
    try {
        const item = await db.THUCUDOIMOI.findByPk(req.params.id);
        if (!item) return res.status(404).json({ message: 'Không tìm thấy yêu cầu này' });
        res.status(200).json({ message: 'Lấy thông tin thành công', data: item });
    } catch (error) {
        res.status(500).json({ message: 'Xảy ra lỗi', error: error.message });
    }
}

export async function insertThuCuDoiMoi(req, res) {
    try {
        const { MaThu, MaKhachHang, TenSPCu, MoTaTinhTrang, GiaDinhGia, MaSP, NgayGui, TrangThai } = req.body;

        if (!MaThu || !MaKhachHang || !TenSPCu) {
            return res.status(400).json({ message: 'Thiếu MaThu, MaKhachHang hoặc TenSPCu' });
        }

        const ngay = NgayGui ? new Date(NgayGui).toISOString().split('T')[0] : new Date().toISOString().split('T')[0];

        await db.sequelize.query(
            `INSERT INTO thucudoimois (MaThu, MaKhachHang, TenSPCu, MoTaTinhTrang, GiaDinhGia, MaSP, NgayGui, TrangThai, createdAt, updatedAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
            {
                replacements: [
                    MaThu, MaKhachHang, TenSPCu, MoTaTinhTrang || '',
                    Number(GiaDinhGia) || 0, MaSP || null, ngay, TrangThai || 'Chờ định giá'
                ],
                type: db.Sequelize.QueryTypes.INSERT
            }
        );

        res.status(201).json({ message: 'Gửi yêu cầu thu cũ đổi mới thành công' });
    } catch (error) {
        res.status(500).json({ message: 'Xảy ra lỗi khi gửi yêu cầu', error: error.message });
    }
}

export async function updateThuCuDoiMoi(req, res) {
    try {
        const { TrangThai, GiaDinhGia, MoTaTinhTrang } = req.body;
        const changes = {};
        if (TrangThai !== undefined) changes.TrangThai = TrangThai;
        if (GiaDinhGia !== undefined) changes.GiaDinhGia = GiaDinhGia;
        if (MoTaTinhTrang !== undefined) changes.MoTaTinhTrang = MoTaTinhTrang;

        const [updated] = await db.THUCUDOIMOI.update(changes, { where: { MaThu: req.params.id } });
        if (updated > 0) return res.status(200).json({ message: 'Cập nhật thành công' });
        res.status(404).json({ message: 'Yêu cầu không tìm thấy' });
    } catch (error) {
        res.status(500).json({ message: 'Xảy ra lỗi', error: error.message });
    }
}

export async function deleteThuCuDoiMoi(req, res) {
    try {
        const deleted = await db.THUCUDOIMOI.destroy({ where: { MaThu: req.params.id } });
        if (deleted) return res.status(200).json({ message: 'Xoá yêu cầu thành công' });
        res.status(404).json({ message: 'Yêu cầu không tìm thấy' });
    } catch (error) {
        res.status(500).json({ message: 'Xảy ra lỗi', error: error.message });
    }
}