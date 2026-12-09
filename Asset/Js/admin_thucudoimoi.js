const API = 'http://127.0.0.1:3000/api';

let requests = [];
let customers = {};
let products = {};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtVnd = (n) => Number(n || 0).toLocaleString('vi-VN') + ' VNĐ';
const normalize = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
const fmtDate = (v) => {
    if (!v) return '--';
    const [y, m, d] = String(v).slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
};

async function fetchAll(path) {
    const res = await fetch(`${API}/${path}?limit=10000`);
    const json = await res.json();
    return json.data || [];
}

const badgeClass = (st) => (st === 'Đã duyệt' ? 'ok' : st === 'Từ chối' ? 'no' : 'wait');

function render() {
    const status = $('filterStatus').value;
    const kw = normalize($('searchInput').value);

    const rows = requests.filter((r) => {
        if (status && r.TrangThai !== status) return false;
        if (!kw) return true;
        const kh = customers[r.MaKhachHang] || {};
        return normalize(kh.HoTen).includes(kw) || normalize(r.TenSPCu).includes(kw)
            || normalize(r.MaThu).includes(kw);
    });

    const tbody = $('tcm-body');
    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align:center">Không có dữ liệu</td></tr>';
        return;
    }

    tbody.innerHTML = rows.map((r, i) => {
        const kh = customers[r.MaKhachHang] || {};
        const sp = products[r.MaSP] || {};
        const id = esc(r.MaThu);
        const pending = r.TrangThai === 'Chờ định giá' || !r.TrangThai;
        const actions = pending
            ? `<a class="tcm-link" style="color:green" onclick="approve('${id}')">Duyệt</a>
               <a class="tcm-link" style="color:#d93025" onclick="reject('${id}')">Từ chối</a>`
            : '';
        return `
        <tr>
            <td>${i + 1}</td>
            <td>${esc(kh.HoTen || r.MaKhachHang)}<br><small>${esc(kh.SoDienThoai || '')}</small></td>
            <td>${esc(r.TenSPCu)}</td>
            <td class="tcm-desc">${esc(r.MoTaTinhTrang)}</td>
            <td>${fmtVnd(r.GiaDinhGia)}</td>
            <td>${esc(sp.TenSP || r.MaSP || '--')}</td>
            <td>${fmtDate(r.NgayGui)}</td>
            <td><span class="tcm-badge ${badgeClass(r.TrangThai)}">${esc(r.TrangThai || 'Chờ định giá')}</span></td>
            <td>${actions}</td>
        </tr>`;
    }).join('');
}

async function callApi(url, options, okMsg) {
    try {
        const res = await fetch(url, options);
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
            alert('Thất bại: ' + [json.message, json.error].filter(Boolean).join(': '));
            return;
        }
        alert(json.message || okMsg);
        loadData();
    } catch (err) {
        alert('Lỗi kết nối server!');
    }
}

function approve(id) {
    const r = requests.find((x) => x.MaThu === id);
    if (!r) return;
    const input = prompt('Giá thu lại cuối cùng (VNĐ):', r.GiaDinhGia || 0);
    if (input === null) return;
    const price = Number(String(input).replace(/[^\d]/g, ''));
    if (!price) return alert('Giá không hợp lệ.');

    callApi(`${API}/thucudoimois/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ TrangThai: 'Đã duyệt', GiaDinhGia: price }),
    }, 'Đã duyệt yêu cầu');
}

function reject(id) {
    if (!confirm('Từ chối yêu cầu này?')) return;
    callApi(`${API}/thucudoimois/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ TrangThai: 'Từ chối' }),
    }, 'Đã từ chối yêu cầu');
}

async function loadData() {
    try {
        const [reqs, khs, sps] = await Promise.all([
            fetchAll('thucudoimois'), fetchAll('khachhangs'), fetchAll('sanphams'),
        ]);
        requests = reqs;
        customers = {}; khs.forEach((k) => { customers[k.MaKhachHang] = k; });
        products = {}; sps.forEach((p) => { products[p.MaSP] = p; });
        render();
    } catch (err) {
        console.error(err);
        $('tcm-body').innerHTML = '<tr><td colspan="9" style="text-align:center">Không tải được dữ liệu</td></tr>';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    $('filterStatus').addEventListener('change', render);
    $('searchInput').addEventListener('input', render);
    loadData();
});