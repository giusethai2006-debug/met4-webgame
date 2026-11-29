/* MET-4 · Nạp tiền (THANH TOÁN GIẢ LẬP — không kết nối cổng thanh toán, không trừ tiền thật),
 * Quà Nạp Lần Đầu, bảng Đặc quyền VIP và trang trí hồ sơ (khung avatar, danh hiệu).
 * Logic cộng vật phẩm ở MET4Store.purchase / claimFirstGift. */
(function () {
  'use strict';
  const S = window.MET4Store, C = window.MET4Content;
  const { esc, fmt, icon, toast, openModal, closeModal } = window.MET4UI;
  const vnd = n => `${fmt(n)}đ`;
  const METHODS = [
    { id: 'momo', name: 'Ví MoMo', hint: 'Quét mã bằng ứng dụng ví điện tử' },
    { id: 'vietqr', name: 'VietQR', hint: 'Quét bằng ứng dụng ngân hàng bất kỳ' },
    { id: 'card', name: 'Thẻ ATM / Visa', hint: 'Nhập thông tin thẻ (mô phỏng)' },
  ];

  /* QR minh họa (KHÔNG phải mã thanh toán thật): lưới ngẫu nhiên có hạt giống + 3 ô định vị. */
  function fakeQR(seed) {
    const N = 25; let x = 0;
    for (const ch of seed) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
    const finder = (r, c) => [[0, 0], [0, N - 7], [N - 7, 0]].some(([fr, fc]) => r >= fr && r < fr + 7 && c >= fc && c < fc + 7);
    let rects = '';
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!finder(r, c) && rnd() < 0.48) rects += `<rect x="${c}" y="${r}" width="1" height="1"/>`;
    const eye = (r, c) => `<rect x="${c}" y="${r}" width="7" height="7"/><rect x="${c + 1}" y="${r + 1}" width="5" height="5" fill="#fff"/><rect x="${c + 2}" y="${r + 2}" width="3" height="3"/>`;
    return `<svg viewBox="-2 -2 ${N + 4} ${N + 4}" class="qr" role="img" aria-label="Mã QR minh họa (không dùng để thanh toán)"><rect x="-2" y="-2" width="${N + 4}" height="${N + 4}" fill="#fff"/><g fill="#0b1626">${rects}${eye(0, 0)}${eye(0, N - 7)}${eye(N - 7, 0)}</g></svg>`;
  }

  /* ---------- Popup Thanh toán Giả lập ---------- */
  function checkout(item, after) {
    let method = 'momo';
    const box = openModal(`
      <span class="m-eyebrow">${icon('i-shop')} Thanh toán · Chế độ Demo</span>
      <h2 class="m-title" id="modal-title">${esc(item.name)}</h2>
      <div class="pay-grid">
        <div class="pay-left">
          <div class="pay-methods" role="radiogroup" aria-label="Phương thức thanh toán">${METHODS.map(m => `<button class="pay-m" role="radio" data-m="${m.id}" aria-checked="${m.id === method}"><b>${m.name}</b><small>${m.hint}</small></button>`).join('')}</div>
          <div class="pay-summary">
            <div><span>Gói</span><b>${esc(item.name)}</b></div>
            ${item.lines.map(l => `<div><span>Nhận</span><b>${esc(l)}</b></div>`).join('')}
            <div><span>Điểm VIP</span><b>+${Math.floor(item.vnd / 1000)}</b></div>
            <div class="total"><span>Tổng thanh toán</span><b>${vnd(item.vnd)}</b></div>
          </div>
        </div>
        <div class="pay-right" id="pay-panel"></div>
      </div>
      <p class="pay-note" role="note">${icon('i-info')} Mô phỏng thanh toán Demo — Không trừ tiền thật</p>
      <div class="m-actions"><button class="btn btn-ghost" data-close>Hủy</button><button class="btn btn-gold" id="pay-ok" data-autofocus>Xác nhận thanh toán ${vnd(item.vnd)}</button></div>`, { size: 'mid' });
    const panel = box.querySelector('#pay-panel');
    function drawPanel() {
      box.querySelectorAll('.pay-m').forEach(b => b.setAttribute('aria-checked', b.dataset.m === method));
      panel.innerHTML = method === 'card'
        ? `<div class="pay-card"><span class="chip-ic"></span><b class="mono">**** **** **** 2026</b><span class="mono">MET4 DEMO · 12/30</span></div>
           <p class="pay-hint">Thẻ minh họa — không cần nhập thông tin thật.</p>`
        : `${fakeQR(item.id + method)}<p class="pay-hint">${method === 'momo' ? 'MoMo' : 'VietQR'} · Mã QR minh họa<br><b>${vnd(item.vnd)}</b> · Nội dung: MET4 ${esc(item.id.toUpperCase())}</p>`;
    }
    box.querySelector('.pay-methods').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { method = b.dataset.m; drawPanel(); } });
    drawPanel();
    box.querySelector('#pay-ok').addEventListener('click', e => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Đang xử lý (mô phỏng)…';
      setTimeout(() => {
        const got = S.purchase(item.id);
        if (!got) { closeModal(); toast('Gói này đã mua hoặc không còn khả dụng.'); return; }
        success(item, got, after);
      }, 700);
    });
  }
  function success(item, got, after) {
    const box = openModal(`
      <div class="pay-ok-view">
        <div class="pay-ok-ic">${icon('i-check')}</div>
        <span class="m-eyebrow">Giao dịch mô phỏng thành công</span>
        <h2 class="m-title" id="modal-title">${esc(item.name)}</h2>
        <ul class="pay-got">${got.lines.map(l => `<li>${icon('i-check')}${esc(l)}</li>`).join('')}<li>${icon('i-star')}+${got.vipPoints} điểm VIP</li></ul>
        ${got.vipUp ? `<p class="pay-vip-up">${icon('i-star')} Thăng hạng VIP ${got.vipUp}!</p>` : ''}
        ${got.firstUnlocked ? `<p class="pay-vip-up">${icon('i-gift')} Quà Nạp Lần Đầu đã mở — nhận ở biểu tượng hộp quà dưới Avatar!</p>` : ''}
      </div>
      <div class="m-actions" style="justify-content:center"><button class="btn btn-primary" id="pay-next" data-autofocus>Tiếp tục</button></div>`, { size: 'mid' });
    toast(`Đã nhận: ${got.lines.join(' · ')}`);
    if (window.MET4Audio) {
      window.MET4Audio.sfx('celebrate');
      if (got.vipUp) setTimeout(() => window.MET4Audio.sfx('vipup'), 1100); // thăng hạng VIP: thêm kèn fanfare
    }
    box.querySelector('#pay-next').addEventListener('click', () => (after ? after() : closeModal()));
  }

  /* ---------- Cửa hàng Nạp ---------- */
  function openTopup(tab = 'nad') {
    const p = S.get(), now = Date.now();
    const vip = S.vipLevel(), pts = S.vipPoints(), next = C.VIP.find(v => v.lv === vip + 1);
    const tiers = C.TOPUP.map(t => {
      const first = !p.pay.tiers.includes(t.id);
      return `<button class="tp-tier" data-buy="${t.id}">
        ${first ? '<span class="x2">x2 lần đầu</span>' : '<span class="x2 used">Đã dùng x2</span>'}
        ${icon('i-nad', 'tp-gem')}
        <b class="mono">${fmt(first ? t.nad * 2 : t.nad)}</b><small>${first ? `<s>${t.nad}</s> ` : ''}Tinh thể NAD+</small>
        <span class="tp-price">${vnd(t.vnd)}</span></button>`;
    }).join('');
    const packs = C.PACKS.map(k => {
      const owned = !k.repeat && p.pay.packs.includes(k.id);
      const monthLeft = k.id === 'month' && p.pay.monthUntil > now ? Math.ceil((p.pay.monthUntil - now) / 864e5) : 0;
      return `<article class="tp-pack" style="--c:${k.color}">
        <div class="tp-pack-ic">${icon(k.icon)}</div>
        <h3>${esc(k.name)}</h3>
        <ul>${k.desc.map(d => `<li>${icon('i-check')}${esc(d)}</li>`).join('')}</ul>
        ${monthLeft ? `<p class="tp-status">Đang hiệu lực · còn ${monthLeft} ngày</p>` : ''}
        <button class="btn ${owned ? 'btn-ghost' : 'btn-gold'}" data-buy="${k.id}" ${owned ? 'disabled' : ''}>${owned ? 'Đã mua' : `${monthLeft ? 'Gia hạn · ' : ''}${vnd(k.vnd)}`}</button>
      </article>`;
    }).join('');
    const box = openModal(`
      <span class="m-eyebrow">${icon('i-nad', 'cur-ic')} Trạm nạp năng lượng</span>
      <h2 class="m-title" id="modal-title">Cửa hàng Nạp</h2>
      <div class="tp-vip"><span class="vip-chip">VIP ${vip}</span><div class="tp-bar"><i style="width:${next ? Math.min(100, pts / next.pts * 100) : 100}%"></i></div>
        <span>${next ? `${pts}/${next.pts} điểm lên VIP ${next.lv}` : `${pts} điểm · VIP tối đa`}</span></div>
      <div class="tabs" role="tablist"><button class="tab" role="tab" data-t="nad" aria-selected="${tab === 'nad'}">${icon('i-nad', 'cur-ic')} Nạp Tinh Thể NAD+</button><button class="tab" role="tab" data-t="packs" aria-selected="${tab === 'packs'}">${icon('i-gift')} Gói Ưu Đãi</button></div>
      <div class="tp-panel">${tab === 'nad' ? `<div class="tp-tiers">${tiers}</div>` : `<div class="tp-packs">${packs}</div>`}</div>
      <p class="pay-note">${icon('i-info')} Mô phỏng thanh toán Demo — Không trừ tiền thật · 1.000đ = 1 điểm VIP</p>`, { size: 'wide' });
    box.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) openTopup(b.dataset.t); });
    box.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.buy, t = C.TOPUP.find(x => x.id === id), k = C.PACKS.find(x => x.id === id);
      const item = t
        ? { id, vnd: t.vnd, name: `${fmt(t.nad)} Tinh thể NAD+`, lines: [`${fmt(p.pay.tiers.includes(id) ? t.nad : t.nad * 2)} Tinh thể NAD+${p.pay.tiers.includes(id) ? '' : ' (x2 lần đầu)'}`] }
        : { id, vnd: k.vnd, name: k.name, lines: k.desc.slice(0, k.id === 'month' ? 3 : 1) };
      checkout(item, () => openTopup(tab));
    }));
  }

  /* ---------- Quà Nạp Lần Đầu ---------- */
  function openFirstGift() {
    const p = S.get(), g = C.FIRST_GIFT;
    const ready = p.pay.firstPaid && !p.pay.firstClaimed;
    const box = openModal(`
      <div class="fg-view">
        <div class="fg-box ${ready ? 'ready' : ''}" aria-hidden="true">${icon('i-gift')}</div>
        <span class="m-eyebrow">Ưu đãi một lần duy nhất</span>
        <h2 class="m-title" id="modal-title">Quà Nạp Lần Đầu</h2>
        <p class="m-desc">${ready ? 'Bạn đã hoàn tất lần nạp đầu tiên — nhận quà ngay!' : 'Nạp mốc bất kỳ (từ 20.000đ) để mở khóa toàn bộ phần quà:'}</p>
        <ul class="pay-got">${g.text.map(t => `<li>${icon('i-check')}${esc(t)}</li>`).join('')}</ul>
      </div>
      <div class="m-actions" style="justify-content:center">
        <button class="btn btn-ghost" data-close>Để sau</button>
        ${ready ? `<button class="btn btn-gold" id="fg-claim" data-autofocus>${icon('i-gift')} Nhận Quà</button>` : `<button class="btn btn-gold" id="fg-go" data-autofocus>${icon('i-nad', 'cur-ic')} Nạp ngay</button>`}
      </div>`, { size: 'mid' });
    const go = box.querySelector('#fg-go');
    if (go) go.addEventListener('click', () => openTopup('nad'));
    const cl = box.querySelector('#fg-claim');
    if (cl) cl.addEventListener('click', () => {
      const got = S.claimFirstGift();
      if (!got) return;
      closeModal();
      toast('Đã nhận Quà Nạp Lần Đầu: Insulin, Vé Hộp Đột Biến, 500 ATP, 100 NAD+ và Khung Bio-Gold!');
      if (window.MET4Audio) window.MET4Audio.sfx('celebrate');
    });
  }

  /* ---------- Bảng Đặc quyền VIP + Trang trí hồ sơ ---------- */
  function openVip() {
    const p = S.get(), vip = S.vipLevel(), pts = S.vipPoints(), next = C.VIP.find(v => v.lv === vip + 1);
    const frameReq = { default: '', gold: 'Quà Nạp Lần Đầu', neon: 'VIP 5' };
    const box = openModal(`
      <span class="m-eyebrow">${icon('i-star')} Đặc quyền Nhà Tài Trợ</span>
      <h2 class="m-title" id="modal-title">VIP ${vip}${vip ? '' : ' · Chưa kích hoạt'}</h2>
      <div class="tp-vip"><span class="vip-chip big">VIP ${vip}</span><div class="tp-bar"><i style="width:${next ? Math.min(100, pts / next.pts * 100) : 100}%"></i></div>
        <span>${next ? `${pts}/${next.pts} điểm — còn ${next.pts - pts} điểm (${fmt((next.pts - pts) * 1000)}đ) lên VIP ${next.lv}` : `${pts} điểm · Đã đạt VIP tối đa`}</span></div>
      <ol class="vip-table">${C.VIP.map(v => `<li class="${vip >= v.lv ? 'on' : ''}"><span class="vip-chip">VIP ${v.lv}</span><small class="mono">${v.pts} điểm</small><span>${v.perks.map(esc).join(' · ')}</span>${vip >= v.lv ? icon('i-check') : icon('i-lock')}</li>`).join('')}</ol>
      <h3 class="vip-h">Khung Avatar</h3>
      <div class="frame-row">${Object.entries(C.FRAMES).map(([id, name]) => {
        const own = p.frames.includes(id);
        return `<button class="frame-opt fr-${id}" data-frame="${id}" ${own ? '' : 'disabled'} aria-pressed="${p.frame === id}"><span class="fr-prev"></span><b>${esc(name)}</b><small>${own ? (p.frame === id ? 'Đang dùng' : 'Bấm để dùng') : `Mở: ${frameReq[id]}`}</small></button>`;
      }).join('')}</div>
      <h3 class="vip-h">Danh hiệu</h3>
      <div class="frame-row">${['', ...p.titles].map(t => `<button class="title-opt" data-title="${esc(t)}" aria-pressed="${p.title === t}">${t ? esc(t) : 'Không hiển thị'}</button>`).join('')}
        ${p.titles.length ? '' : '<span class="muted">Chưa có danh hiệu — đạt VIP 5 hoặc chinh phục Trạm 9.</span>'}</div>
      <p class="pay-note">${icon('i-info')} 1.000đ nạp (mô phỏng) = 1 điểm VIP · Bấm 5 lần vào huy hiệu Cấp vẫn bật Chế độ Demo Giám khảo.</p>
      <div class="m-actions"><button class="btn btn-ghost" data-close>Đóng</button><button class="btn btn-gold" id="vip-top">${icon('i-nad', 'cur-ic')} Mở Cửa hàng Nạp</button></div>`, { size: 'mid' });
    box.querySelector('#vip-top').addEventListener('click', () => openTopup('nad'));
    box.querySelectorAll('[data-frame]').forEach(b => b.addEventListener('click', () => { S.setFrame(b.dataset.frame); openVip(); }));
    box.querySelectorAll('[data-title]').forEach(b => b.addEventListener('click', () => { S.setTitle(b.dataset.title); openVip(); }));
  }

  window.MET4Pay = { openTopup, openFirstGift, openVip, checkout };
})();
