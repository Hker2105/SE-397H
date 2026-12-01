const API = 'http://127.0.0.1:3000/api';
const SOON_DAYS = 7; // còn ≤ 7 ngày là "Sắp hết hạn"

const FIELDS = {
    id:    ['MaVC'],
    code:  ['MaVoucher'],
    type:  ['LoaiGiam', 'LoaiGiamGia', 'LoaiVC'],
    value: ['GiaTriGiam', 'GiaTri', 'SoTienGiam', 'PhanTramGiam', 'MucGiam'],
    start: ['NgayBatDau', 'NgayBD', 'NgayBatDauApDung'],
    end:   ['NgayKetThuc', 'NgayHetHan', 'HanSuDung', 'NgayKT'],
    qty:   ['SoLuong', 'SoLuongPhatHanh'],
};

let vouchers = [];
let orders = [];
let editingId = null; // null = tạo mới, có giá trị = đang sửa voucher đó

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

// Tên cột thật của một trường, dựa trên các voucher đang có (null nếu bảng không có cột đó)
function realKey(field) {
    const sample = vouchers[0];
    if (!sample) return null;
    return FIELDS[field].find((k) => k in sample) || null;
}

const toDateInput = (v) => (v ? String(v).slice(0, 10) : '');
const fmtDate = (v) => {
    const d = toDateInput(v);
    if (!d) return '--';
    const [y, m, day] = d.split('-');
    return `${day}/${m}/${y}`;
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
function isPercentType(v) {
    const type = String(get(v, 'type'));
    const value = Number(get(v, 'value'));
    if (type) return /percent|%|phan\s?tram/i.test(type);
    return value > 0 && value <= 100; // không có cột loại: ≤ 100 coi là %
}

function describeDiscount(v) {
    const value = Number(get(v, 'value'));
    if (!value) return '--';
    return isPercentType(v) ? ` ${value}%` : ` ${value.toLocaleString('vi-VN')} VNĐ`;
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
        !keyword || normalize(get(v, 'code')).includes(keyword) || normalize(get(v, 'id')).includes(keyword));

    const tbody = $('voucher-body');
    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center">Không có dữ liệu</td></tr>';
        return;
    }

    tbody.innerHTML = rows.map((v, i) => {
        const st = getStatus(v);
        const id = esc(get(v, 'id'));
        const qty = get(v, 'qty');
        return `
        <tr>
            <td>${i + 1}</td>
            <td>${esc(get(v, 'code'))}</td>
            <td>${fmtDate(get(v, 'start'))}</td>
            <td>${fmtDate(get(v, 'end'))}</td>
            <td>${esc(describeDiscount(v))}</td>
            <td>${esc(qty !== '' ? qty : '--')}</td>
            <td><span class="vc-badge ${st.key}">${st.text}</span></td>
            <td>
                <a class="vc-edit" onclick="editVoucher('${id}')">Edit <i class="fa-regular fa-pen-to-square"></i></a>
                <a class="vc-del" onclick="deleteVoucher('${id}')">Xoá <i class="fa-regular fa-trash-can"></i></a>
            </td>
        </tr>`;
    }).join('');
}

// ---------- Xoá ----------
async function deleteVoucher(id) {
    const v = vouchers.find((x) => String(get(x, 'id')) === String(id));
    const label = v ? get(v, 'code') || id : id;

    const usedCount = orders.filter((o) => String(o.MaVC) === String(id)).length;
    if (usedCount > 0) {
        alert(`Không thể xoá "${label}" vì đã có ${usedCount} đơn hàng sử dụng voucher này.`);
        return;
    }

    if (!confirm(`Bạn có chắc muốn xoá voucher ${label}?`)) return;
    try {
        const res = await fetch(`${API}/vouchers/${encodeURIComponent(id)}`, { method: 'DELETE' });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
            alert('Xoá thất bại: ' + [json.message, json.error].filter(Boolean).join(': '));
            return;
        }
        alert(json.message || 'Đã xoá');
        loadData();
    } catch (err) {
        alert('Xoá thất bại!');
    }
}

// ---------- Form tạo / sửa ----------
function openModal() {
    // Bảng không có cột loại giảm -> ẩn ô chọn loại, tự suy ra theo giá trị
    const typeBox = $('fType').closest('div');
    if (typeBox) typeBox.style.display = realKey('type') ? '' : 'none';
    $('voucherModal').classList.add('open');
}
const closeModal = () => {
    $('voucherModal').classList.remove('open');
    editingId = null;
};

function openCreate() {
    editingId = null;
    $('vcModalTitle').textContent = 'Tạo voucher mới';
    ['fCode', 'fValue', 'fStart', 'fEnd'].forEach((id) => { $(id).value = ''; });
    $('fType').value = 'VND';
    $('fQty').value = 100;
    openModal();
}

function editVoucher(id) {
    const v = vouchers.find((x) => String(get(x, 'id')) === String(id));
    if (!v) return;

    editingId = get(v, 'id');
    $('vcModalTitle').textContent = `Chỉnh sửa ${get(v, 'code') || editingId}`;
    $('fCode').value = get(v, 'code');
    $('fType').value = isPercentType(v) ? 'PERCENT' : 'VND';
    $('fValue').value = get(v, 'value');
    $('fStart').value = toDateInput(get(v, 'start'));
    $('fEnd').value = toDateInput(get(v, 'end'));
    $('fQty').value = get(v, 'qty') || 1;
    openModal();
}

// Mã khóa chính kế tiếp: VC0000011, VC0000012, ...
function nextVoucherId() {
    const nums = vouchers
        .map((v) => parseInt(String(get(v, 'id')).replace(/\D/g, ''), 10))
        .filter((n) => !Number.isNaN(n));
    return 'VC' + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(7, '0');
}

async function saveVoucher() {
    const code = $('fCode').value.trim();
    const value = Number($('fValue').value);
    const end = $('fEnd').value;
    const start = $('fStart').value;
    const qty = Number($('fQty').value) || 1;

    if (!code || !value || !end) {
        alert('Vui lòng nhập Tên chiến dịch, Giá trị giảm và Ngày hết hạn.');
        return;
    }
    if (start && start > end) {
        alert('Ngày bắt đầu không được sau ngày hết hạn.');
        return;
    }
    const duplicated = vouchers.some((v) =>
        normalize(get(v, 'code')) === normalize(code) && String(get(v, 'id')) !== String(editingId));
    if (duplicated) {
        alert('Tên chiến dịch này đã tồn tại.');
        return;
    }

    const hasTypeColumn = Boolean(realKey('type'));
    if (!hasTypeColumn && $('fType').value === 'PERCENT' && value > 100) {
        alert('Giảm theo % phải ≤ 100.');
        return;
    }

    // Chỉ gửi các cột thật sự có trong bảng (tránh lỗi "is not allowed")
    const body = {};
    const put = (field, val) => {
        const k = realKey(field) || (vouchers.length ? null : FIELDS[field][0]);
        if (k && val !== '' && val !== undefined) body[k] = val;
    };
    put('code', code);
    put('type', $('fType').value);
    put('value', value);
    put('start', start);
    put('end', end);
    put('qty', qty);

    const isEdit = editingId !== null;
    if (!isEdit) body[realKey('id') || FIELDS.id[0]] = nextVoucherId();

    try {
        const res = await fetch(
            isEdit ? `${API}/vouchers/${encodeURIComponent(editingId)}` : `${API}/vouchers`,
            {
                method: isEdit ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            }
        );
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
            alert((isEdit ? 'Cập nhật' : 'Tạo') + ' voucher thất bại: ' +
                [json.message, json.error].filter(Boolean).join(': '));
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
        $('voucher-body').innerHTML = '<tr><td colspan="8" style="text-align:center">Không tải được dữ liệu</td></tr>';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    $('searchInput').addEventListener('input', renderTable);
    $('btnCreate').addEventListener('click', openCreate);
    $('btnCancel').addEventListener('click', closeModal);
    $('btnSave').addEventListener('click', saveVoucher);
    $('voucherModal').addEventListener('click', (e) => { if (e.target.id === 'voucherModal') closeModal(); });
    loadData();
});