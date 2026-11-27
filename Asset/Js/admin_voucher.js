const API = 'http://127.0.0.1:3000/api';
const SOON_DAYS = 7; // còn ≤ 7 ngày là "Sắp hết hạn"

/**
 * Tên cột trong bảng vouchers. Mỗi trường có nhiều tên dự phòng,
 * phần tử ĐẦU TIÊN cũng là tên dùng khi gửi lên server lúc tạo voucher.
 * Nếu cột thật của bạn khác, chỉ cần sửa ở đây.
 */
const FIELDS = {
    id:    ['MaVC'],
    name:  ['TenVoucher', 'TenVC', 'TenChienDich', 'MoTa'],
    type:  ['LoaiGiam', 'LoaiGiamGia', 'LoaiVC'],
    value: ['GiaTriGiam', 'GiaTri', 'SoTienGiam', 'PhanTramGiam', 'MucGiam'],
    start: ['NgayBatDau', 'NgayBD', 'NgayBatDauApDung'],
    end:   ['NgayKetThuc', 'NgayHetHan', 'HanSuDung', 'NgayKT'],
    qty:   ['SoLuong', 'SoLuongPhatHanh'],
};

let vouchers = [];
let orders = [];

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtVnd = (n) => Number(n || 0).toLocaleString('vi-VN') + ' VNĐ';
const normalize = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();

const get = (obj, key) => {
    for (const k of FIELDS[key]) {
        if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
    }
    return '';
};

async function fetchAll(path) {
    const res = await fetch(`${API}/${path}?limit=10000`);
    const json = await res.json();
    return json.data || [];
}

// ---------- Trạng thái ----------
function getStatus(v) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const end = get(v, 'end') ? new Date(get(v, 'end')) : null;
    const start = get(v, 'start') ? new Date(get(v, 'start')) : null;
    if (end) end.setHours(23, 59, 59, 999);

    if (end && end < today) return { key: 'expired', text: 'Hết hạn' };
    if (start && start > today) return { key: 'upcoming', text: 'Chưa bắt đầu' };
    if (end && (end - today) / 86400000 <= SOON_DAYS) return { key: 'soon', text: 'Sắp hết hạn' };
    return { key: 'active', text: 'Đang hoạt động' };
}

// ---------- Loại giảm giá ----------
function describeDiscount(v) {
    const type = String(get(v, 'type'));
    const value = Number(get(v, 'value'));
    if (!value) return type || '--';
    const isPercent = /percent|%|phan\s?tram/i.test(type) || (value <= 100 && !/vnd|tien/i.test(type));
    return isPercent ? `Giảm ${value}%` : `Giảm ${value.toLocaleString('vi-VN')} VNĐ`;
}

// ---------- Thống kê ----------
function renderStats() {
    const statuses = vouchers.map(getStatus);
    const active = statuses.filter((s) => s.key === 'active' || s.key === 'soon').length;
    const soon = statuses.filter((s) => s.key === 'soon').length;

    const usedOrders = orders.filter((o) => o.MaVC);
    const now = new Date();
    const monthOrders = usedOrders.filter((o) => {
        const d = new Date(o.NgayDat);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    });
    // Tiền giảm = giá gốc x số lượng - tổng tiền thực trả
    const discountOf = (o) => Math.max(0, Number(o.DonGia || 0) * Number(o.SoLuong || 1) - Number(o.TongTien || 0));

    $('statActive').textContent = `${active}/${vouchers.length}`;
    $('statSoon').textContent = soon;
    $('statAmount').textContent = fmtVnd(monthOrders.reduce((s, o) => s + discountOf(o), 0));
    $('statUsed').textContent = `${usedOrders.length} lần`;
}

// ---------- Bảng ----------
function renderTable() {
    const keyword = normalize($('searchInput').value);
    const rows = vouchers.filter((v) =>
        !keyword || normalize(get(v, 'id')).includes(keyword) || normalize(get(v, 'name')).includes(keyword));

    const tbody = $('voucher-body');
    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center">Không có dữ liệu</td></tr>';
        return;
    }

    tbody.innerHTML = rows.map((v, i) => {
        const st = getStatus(v);
        const id = get(v, 'id');
        return `
        <tr>
            <td>${i + 1}</td>
            <td>${esc(id)}</td>
            <td>${esc(get(v, 'name'))}</td>
            <td>${esc(describeDiscount(v))}</td>
            <td><span class="vc-badge ${st.key}">${st.text}</span></td>
            <td><a class="vc-del" onclick="deleteVoucher('${esc(id)}')">Xoá <i class="fa-regular fa-trash-can"></i></a></td>
        </tr>`;
    }).join('');
}

// ---------- Xoá ----------
async function deleteVoucher(id) {
    if (!confirm(`Bạn có chắc muốn xoá voucher ${id}?`)) return;
    try {
        const res = await fetch(`${API}/vouchers/${encodeURIComponent(id)}`, { method: 'DELETE' });
        const json = await res.json().catch(() => ({}));
        alert(json.message || (res.ok ? 'Đã xoá' : 'Xoá thất bại'));
        if (res.ok) loadData();
    } catch (err) {
        alert('Xoá thất bại!');
    }
}

// ---------- Tạo mới ----------
function openModal() {
    ['fId', 'fName', 'fValue', 'fStart', 'fEnd'].forEach((id) => { $(id).value = ''; });
    $('fQty').value = 100;
    $('voucherModal').classList.add('open');
}
const closeModal = () => $('voucherModal').classList.remove('open');

async function saveVoucher() {
    const id = $('fId').value.trim();
    const name = $('fName').value.trim();
    const value = Number($('fValue').value);
    const end = $('fEnd').value;

    if (!id || !name || !value || !end) {
        alert('Vui lòng nhập Mã, Tên, Giá trị giảm và Ngày hết hạn.');
        return;
    }

    const type = $('fType').value; // VND | PERCENT
    const body = {
        [FIELDS.id[0]]: id,
        [FIELDS.name[0]]: name,
        [FIELDS.type[0]]: type,
        [FIELDS.value[0]]: value,
        [FIELDS.end[0]]: end,
        [FIELDS.qty[0]]: Number($('fQty').value) || 1,
    };
    if ($('fStart').value) body[FIELDS.start[0]] = $('fStart').value;

    try {
        const res = await fetch(`${API}/vouchers`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
            alert('Tạo voucher thất bại: ' + [json.message, json.error].filter(Boolean).join(': '));
            return;
        }
        closeModal();
        loadData();
    } catch (err) {
        alert('Lỗi kết nối server!');
    }
}

// ---------- Khởi tạo ----------
async function loadData() {
    try {
        [vouchers, orders] = await Promise.all([fetchAll('vouchers'), fetchAll('donhangs')]);
        renderStats();
        renderTable();
    } catch (err) {
        console.error('Lỗi tải voucher:', err);
        $('voucher-body').innerHTML = '<tr><td colspan="6" style="text-align:center">Không tải được dữ liệu</td></tr>';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    $('searchInput').addEventListener('input', renderTable);
    $('btnCreate').addEventListener('click', openModal);
    $('btnCancel').addEventListener('click', closeModal);
    $('btnSave').addEventListener('click', saveVoucher);
    $('voucherModal').addEventListener('click', (e) => { if (e.target.id === 'voucherModal') closeModal(); });
    loadData();
});