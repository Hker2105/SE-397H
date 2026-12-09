const API = 'http://127.0.0.1:3000/api';

/**
 * CẤU HÌNH ƯỚC TÍNH (sửa theo số liệu thật của cửa hàng)
 * Giá thu lại = (giá khung + giá linh kiện) x hệ số tình trạng.
 */
const CONFIG = {
    baseValue: 2000000,
    conditions: [
        { key: 'new99',   label: 'Mới 99%',       factor: 0.8 },
        { key: 'scratch', label: 'Trầy xước nhẹ', factor: 0.65 },
        { key: 'broken',  label: 'Cần móp',       factor: 0.45 },
    ],
    cpu: [
        { label: 'Intel Core i3', value: 1000000 }, { label: 'Intel Core i5', value: 2500000 },
        { label: 'Intel Core i7', value: 4500000 }, { label: 'Intel Core i9', value: 7000000 },
        { label: 'AMD Ryzen 5',   value: 2500000 }, { label: 'AMD Ryzen 7',   value: 4500000 },
    ],
    ram: [
        { label: '4GB', value: 300000 },  { label: '8GB', value: 700000 },
        { label: '16GB', value: 1400000 }, { label: '32GB', value: 2800000 },
    ],
    ssd: [
        { label: '128GB', value: 300000 }, { label: '256GB', value: 600000 },
        { label: '512GB', value: 1100000 }, { label: '1TB', value: 2000000 },
    ],
    vga: [
        { label: 'Onboard', value: 0 },     { label: 'GTX 1650', value: 2500000 },
        { label: 'RTX 3050', value: 4000000 }, { label: 'RTX 4060', value: 7000000 },
    ],
};

let products = [];
let selectedProduct = null;
let uploadedFile = null;

const $ = (id) => document.getElementById(id);
const fmtVnd = (n) => Number(n || 0).toLocaleString('vi-VN') + ' VNĐ';
const normalize = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();

function getUser() {
    try { return JSON.parse(localStorage.getItem('khachHang') || 'null'); } catch { return null; }
}

// ---------- Dựng form ----------
function fillSelect(id, placeholder, items) {
    $(id).innerHTML = `<option value="">${placeholder}</option>` +
        items.map((it, i) => `<option value="${i}">${it.label}</option>`).join('');
}

function buildForm() {
    fillSelect('selCpu', 'CPU', CONFIG.cpu);
    fillSelect('selRam', 'RAM', CONFIG.ram);
    fillSelect('selSsd', 'SSD', CONFIG.ssd);
    fillSelect('selVga', 'VGA', CONFIG.vga);

    $('conditionBox').innerHTML = CONFIG.conditions.map((c, i) => `
        <label><input type="radio" name="condition" value="${i}" ${i === 0 ? 'checked' : ''}> ${c.label}</label>
    `).join('');
}

// ---------- Ước tính ----------
function currentCondition() {
    const r = document.querySelector('input[name="condition"]:checked');
    return r ? CONFIG.conditions[Number(r.value)] : null;
}

function pickValue(id, list) {
    const v = $(id).value;
    return v === '' ? null : list[Number(v)];
}

function estimate() {
    const cpu = pickValue('selCpu', CONFIG.cpu);
    const ram = pickValue('selRam', CONFIG.ram);
    const ssd = pickValue('selSsd', CONFIG.ssd);
    const vga = pickValue('selVga', CONFIG.vga);
    const cond = currentCondition();

    const ready = cpu && ram && ssd && vga && cond;
    const oldPrice = ready
        ? Math.round((CONFIG.baseValue + cpu.value + ram.value + ssd.value + vga.value) * cond.factor / 10000) * 10000
        : null;
    const newPrice = selectedProduct ? Number(selectedProduct.Gia || 0) : null;

    $('estOld').textContent = oldPrice !== null ? fmtVnd(oldPrice) : '--';
    $('estNew').textContent = newPrice !== null ? fmtVnd(newPrice) : '--';
    $('estPay').textContent = (oldPrice !== null && newPrice !== null)
        ? fmtVnd(Math.max(0, newPrice - oldPrice)) : '--';

    return { oldPrice, newPrice };
}

// ---------- Máy muốn đổi ----------
function findProduct(text) {
    const t = normalize(text);
    if (!t) return null;
    return products.find((p) => normalize(p.TenSP) === t)
        || products.find((p) => normalize(p.MaSP) === t)
        || null;
}

function onProductInput() {
    const text = $('newProduct').value;
    selectedProduct = findProduct(text);
    const hint = $('newProductHint');

    if (selectedProduct) {
        hint.className = 'tc-hint';
        hint.textContent = `${selectedProduct.TenSP} - ${fmtVnd(selectedProduct.Gia)}`;
    } else {
        hint.className = text.trim() ? 'tc-hint error' : 'tc-hint';
        hint.textContent = text.trim() ? 'Không tìm thấy máy này, hãy chọn từ gợi ý.' : '';
    }
    estimate();
}

async function loadProducts() {
    try {
        const res = await fetch(`${API}/sanphams?limit=1000`);
        const json = await res.json();
        products = json.data || [];
        const names = [...new Set(products.map((p) => String(p.TenSP)))];
        $('productList').innerHTML = names
       .map((n) => `<option value="${n.replace(/"/g, '&quot;')}"></option>`)
       .join('');
    } catch (err) {
        console.error('Không tải được sản phẩm:', err);
        $('newProductHint').className = 'tc-hint error';
        $('newProductHint').textContent = 'Không tải được danh sách máy từ server.';
    }
}

// ---------- Upload ảnh ----------
function onFileChange(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { alert('Vui lòng chọn file ảnh.'); return; }
    if (file.size > 5 * 1024 * 1024) { alert('Ảnh tối đa 5MB.'); return; }

    uploadedFile = file;
    const reader = new FileReader();
    reader.onload = () => {
        $('uploadPreview').src = reader.result;
        $('uploadPreview').style.display = 'block';
        $('uploadText').style.display = 'none';
        $('uploadBox').classList.add('has-image');
    };
    reader.readAsDataURL(file);
}

async function uploadImage() {
    if (!uploadedFile) return '';
    const fd = new FormData();
    fd.append('file', uploadedFile);
    const res = await fetch(`${API}/images/uploads`, { method: 'POST', body: fd });
    if (!res.ok) throw new Error('Tải ảnh lên thất bại');
    const json = await res.json().catch(() => ({}));
    const first = Array.isArray(json.data) ? json.data[0] : json.data;
    return json.fileName || json.filename
        || (first && (first.filename || first.fileName)) || (typeof first === 'string' ? first : '')
        || uploadedFile.name;
}

// ---------- Sinh mã yêu cầu ----------
async function nextMaThu() {
    try {
        const res = await fetch(`${API}/thucudoimois?limit=10000`);
        const json = await res.json();
        const nums = (json.data || [])
            .map((r) => parseInt(String(r.MaThu).replace(/\D/g, ''), 10))
            .filter((n) => !Number.isNaN(n));
        return 'TC' + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(7, '0');
    } catch {
        return 'TC' + String(Date.now()).slice(-7);
    }
}

// ---------- Gửi yêu cầu ----------
async function submitRequest() {
    const user = getUser();
    if (!user || !user.MaKhachHang) {
        alert('Bạn cần đăng nhập để gửi yêu cầu định giá.');
        window.location.href = '/Owner/login.html';
        return;
    }

    const name = $('oldName').value.trim();
    const cpu = pickValue('selCpu', CONFIG.cpu);
    const ram = pickValue('selRam', CONFIG.ram);
    const ssd = pickValue('selSsd', CONFIG.ssd);
    const vga = pickValue('selVga', CONFIG.vga);
    const cond = currentCondition();

    if (!name) return alert('Vui lòng nhập tên dòng máy.');
    if (!cpu || !ram || !ssd || !vga) return alert('Vui lòng chọn đầy đủ CPU, RAM, SSD, VGA.');
    if (!uploadedFile) return alert('Vui lòng upload ảnh thực tế của máy.');
    if (!selectedProduct) return alert('Vui lòng chọn máy bạn muốn đổi.');

    const { oldPrice, newPrice } = estimate();
    const btn = $('btnSubmit');
    btn.disabled = true;

    try {
        const imageName = await uploadImage();

        const payload = {
            MaThu: await nextMaThu(),
            MaKhachHang: user.MaKhachHang,
            TenSPCu: name,
            MoTaTinhTrang:
                `Tình trạng: ${cond.label}. ` +
                `Cấu hình: ${cpu.label}, RAM ${ram.label}, SSD ${ssd.label}, VGA ${vga.label}. ` +
                `Ảnh: ${imageName}. ` +
                `Giá máy mới: ${fmtVnd(newPrice)}. Cần trả thêm: ${fmtVnd(Math.max(0, newPrice - oldPrice))}.`,
            GiaDinhGia: oldPrice,
            MaSP: selectedProduct.MaSP,
            NgayGui: new Date().toISOString().slice(0, 10),
            TrangThai: 'Chờ định giá',
        };

        const res = await fetch(`${API}/thucudoimois`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error([json.message, json.error].filter(Boolean).join(': ') || 'Server từ chối yêu cầu');

        alert('Đã gửi yêu cầu định giá! Cửa hàng sẽ liên hệ với bạn sớm.');
        window.location.reload();
    } catch (err) {
        console.error(err);
        alert('Gửi yêu cầu thất bại: ' + err.message);
        btn.disabled = false;
    }
}

// ---------- Khởi tạo ----------
document.addEventListener('DOMContentLoaded', () => {
    buildForm();
    ['selCpu', 'selRam', 'selSsd', 'selVga'].forEach((id) => $(id).addEventListener('change', estimate));
    $('conditionBox').addEventListener('change', estimate);
    $('newProduct').addEventListener('input', onProductInput);
    $('newProduct').addEventListener('change', onProductInput);
    $('fileInput').addEventListener('change', onFileChange);
    $('btnSubmit').addEventListener('click', submitRequest);
    loadProducts();
});