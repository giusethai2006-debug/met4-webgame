/* MET-4 · Helper giao diện dùng chung cho Sảnh và các màn hình chức năng.
 * window.MET4UI: $, esc, fmt, icon, toast, openModal/closeModal, openScreen/closeScreen, cardImg, cell helpers. */
(function () {
  'use strict';
  const D = window.MET4_DATA;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const fmt = n => Number(n).toLocaleString('vi-VN');
  const icon = (id, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
  const BY = Object.fromEntries(D.cards.map(c => [c.code, c]));

  /* ---------- Thẻ ---------- */
  const COLOR_KEY = c => c.color === 'Xanh lá' ? 'green' : c.color === 'Vàng (Hormone)' ? 'hormone' : c.color === 'Vàng' ? 'yellow' : c.color === 'Đỏ' ? 'red' : c.color === 'Tím' ? 'purple' : '';
  const COLOR_LABEL = { green: 'Xanh lá · Cơ chất', yellow: 'Vàng · Enzyme', hormone: 'Vàng · Hormone', red: 'Đỏ · Độc tố', purple: 'Tím · Thảm họa' };
  /* Ảnh thẻ có fallback mặt lưng + tên (xử lý bởi listener 'error' toàn cục bên dưới). */
  const cardImg = (c, extra = '') => `<img class="card-img" src="images/${esc(c.image)}" alt="${esc(c.name)}" data-name="${esc(c.name)}" loading="lazy" draggable="false" ${extra}>`;
  document.addEventListener('error', e => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.classList.contains('card-img') || img.dataset.fb) return;
    img.dataset.fb = '1';
    img.src = 'images/card_back.jpg';
    const s = document.createElement('span');
    s.className = 'fallback-name';
    s.textContent = img.dataset.name || '';
    img.after(s);
  }, true);

  /* ---------- Chủng Tế Bào ---------- */
  const CELL_COLOR = { 'M4-TB01': '#3dffb0', 'M4-TB02': '#ffb03d', 'M4-TB03': '#3de0ff', 'M4-TB04': '#c06bff' };
  const cellSlug = c => c.image.replace(/^cell_/, '').replace(/\.(jpe?g|png)$/i, '');
  const cellBy = code => D.cells.find(c => c.code === code) || D.cells[0];
  const avatarStatus = {};
  /* Thử images/avatar_<slug>.png; không có → fallback ảnh thẻ cell_<slug>.jpg. */
  function resolveAvatar(cell) {
    const slug = cellSlug(cell);
    if (avatarStatus[slug]) return Promise.resolve(avatarStatus[slug]);
    return new Promise(res => {
      const probe = new Image();
      probe.onload = () => res(avatarStatus[slug] = { src: probe.src, card: false });
      probe.onerror = () => res(avatarStatus[slug] = { src: `images/${cell.image}`, card: true });
      probe.src = `images/avatar_${slug}.png`;
    });
  }

  /* ---------- Toast ---------- */
  let toastTimer;
  function toast(msg, cls = '') {
    const t = $('#toast');
    t.className = 'toast ' + cls;
    t.textContent = msg;
    requestAnimationFrame(() => t.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  /* ---------- Modal ---------- */
  const modal = $('#modal'), modalBox = $('#modal-box'), modalContent = $('#modal-content');
  let lastFocus = null, onModalClose = null;
  function openModal(html, { size = '', onClose = null } = {}) {
    if (modal.hidden) lastFocus = document.activeElement;
    onModalClose = onClose;
    modalBox.className = 'modal-box glass ' + size;
    // Bọc nội dung trong phần tử MỚI mỗi lần mở → listener gắn ở lần trước không bắt nhầm click.
    modalContent.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.innerHTML = html;
    modalContent.append(wrap);
    modal.hidden = false;
    const first = wrap.querySelector('[data-autofocus]') || wrap.querySelector('button:not([disabled]), [href], input');
    (first || modalBox.querySelector('.modal-close')).focus();
    return wrap;
  }
  function closeModal() {
    if (modal.hidden) return;
    modal.hidden = true;
    modalContent.innerHTML = '';
    const cb = onModalClose; onModalClose = null;
    if (cb) cb();
    if (lastFocus && lastFocus.isConnected && lastFocus.focus) lastFocus.focus();
  }
  modal.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal(); });

  function trapTab(e, root) {
    const f = [...root.querySelectorAll('button:not([disabled]), [href], input, [tabindex]:not([tabindex="-1"])')].filter(el => el.offsetParent);
    if (!f.length) return;
    const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }

  /* ---------- Màn hình toàn trang ---------- */
  const screen = $('#screen');
  let screenFocus = null, screenCleanup = null, currentScreen = null;
  /* opts: { id, eyebrow, eyebrowIcon, title, accent } → trả về phần thân để module tự vẽ. */
  function openScreen({ id, eyebrow, eyebrowIcon = 'i-star', title, accent = '#3de6ff', onClose = null }) {
    if (screen.hidden) screenFocus = document.activeElement;
    if (screenCleanup) screenCleanup();
    screenCleanup = onClose;
    currentScreen = id;
    screen.dataset.screen = id;
    screen.style.setProperty('--accent', accent);
    $('#scr-eyebrow').innerHTML = `${icon(eyebrowIcon)} ${esc(eyebrow)}`;
    $('#scr-title').textContent = title;
    const body = $('#scr-body');
    body.innerHTML = '';
    body.scrollTop = 0;
    screen.hidden = false;
    document.body.classList.add('has-screen');
    $('#scr-back').focus();
    return body;
  }
  function closeScreen() {
    if (screen.hidden) return;
    closeModal();
    screen.hidden = true;
    document.body.classList.remove('has-screen');
    $('#scr-body').innerHTML = '';
    const cb = screenCleanup; screenCleanup = null; currentScreen = null;
    if (cb) cb();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    if (screenFocus && screenFocus.isConnected && screenFocus.focus) screenFocus.focus();
  }
  $('#scr-back').addEventListener('click', closeScreen);

  document.addEventListener('keydown', e => {
    if (!modal.hidden) {
      if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
      if (e.key === 'Tab') trapTab(e, modalBox);
      return;
    }
    if (!screen.hidden && e.key === 'Escape' && !e.target.matches('input')) { e.preventDefault(); closeScreen(); }
  });

  /* ---------- Ví trên đầu màn hình chức năng ---------- */
  function renderScreenWallet() {
    const p = window.MET4Store.get();
    $('#scr-atp').textContent = fmt(p.atp);
    $('#scr-nad').textContent = fmt(p.nad);
  }
  window.addEventListener('met4:change', renderScreenWallet);
  renderScreenWallet();

  /* ---------- Modal xem thẻ phóng to ---------- */
  function cardDetailHTML(c, { extra = '', locked = false } = {}) {
    const k = COLOR_KEY(c);
    const med = window.MET4Content && window.MET4Content.MED[c.code];
    return `
      <div class="zoom" data-c="${k}">
        <div class="zoom-img ${locked ? 'is-locked' : ''}">${cardImg(c)}</div>
        <div class="zoom-body">
          <span class="m-eyebrow">${esc(c.code)} · ${esc(COLOR_LABEL[k] || c.color)} · ${esc(c.system)}</span>
          <h2 class="m-title" id="modal-title">${esc(c.name)}</h2>
          <div class="zoom-tags"><span class="tag">${c.ap} AP</span>${c.fee ? `<span class="tag">Phí gỡ ${c.fee} AP</span>` : ''}<span class="tag">${esc(c.ribbon)}</span></div>
          <section><h3>${icon('i-dna')} Lore sinh học</h3><p>${esc(c.lore)}</p></section>
          ${med ? `<section><h3>${icon('i-flask')} Cơ chế y khoa</h3><p>${esc(med)}</p></section>` : ''}
          <section><h3>${icon('i-bolt')} Chức năng trong game</h3><p>${esc(c.effect)}</p><p class="stats mono">${esc(c.stats)}</p></section>
          ${extra}
        </div>
      </div>`;
  }
  function openCard(code, opts = {}) {
    const c = BY[code]; if (!c) return;
    return openModal(cardDetailHTML(c, opts) + (opts.actions ? `<div class="m-actions">${opts.actions}</div>` : ''), { size: 'wide' });
  }

  /* ---------- Chọn nhanh 1 trong 3 Bộ bài (màn chuẩn bị Phiêu lưu / Đấu trường) ----------
     bosses: danh sách Boss sẽ gặp (để cảnh báo thiếu lá khắc chế). Bấm ô → đổi Bộ ra trận rồi gọi onChange(). */
  function deckPickerHTML(bosses = null, { title = 'Bộ bài ra trận' } = {}) {
    const S = window.MET4Store, slots = S.deckSlots(), rep = S.deckReport(S.deckSlot(), bosses);
    const warn = rep.notes.filter(n => n.lvl === 'warn' || n.lvl === 'bad');
    return `<div class="deck-pick">
      <div class="dp-head"><small>${icon('i-deck')} ${esc(title)}</small><button class="link" type="button" data-dp-edit>Sửa bộ bài</button></div>
      <div class="dp-slots" role="radiogroup" aria-label="Chọn bộ bài">${slots.map(d => `<button type="button" class="dp-slot ${d.valid ? '' : 'bad'}" role="radio" aria-checked="${d.active}" data-dp="${d.i}">
        <b>Bộ ${d.i + 1}</b><span>${esc(d.name.replace(/^Bộ \d+\s*-\s*/, ''))}</span><em class="mono">${d.total}/${S.DECK_MAX}</em></button>`).join('')}</div>
      <div class="dp-ratio" aria-label="Tỷ lệ màu: Xanh ${rep.pct.green}%, Vàng ${rep.pct.yellow}%, Đỏ ${rep.pct.red}%">${rep.total ? ['green', 'yellow', 'red'].filter(k => rep.mix[k]).map(k => `<i data-c="${k}" style="flex:${rep.mix[k]}"></i>`).join('') : '<i class="empty-bar"></i>'}</div>
      <p class="dp-note ${!rep.valid ? 'bad' : warn.length ? 'warn' : 'ok'}">${icon(rep.valid && !warn.length ? 'i-check' : 'i-info')}<span>${esc(!rep.valid ? rep.notes[0].text : warn.length ? warn.map(n => n.text).join(' ') : 'Đủ tiêu chuẩn ra trận.')}</span></p>
    </div>`;
  }
  function bindDeckPicker(root, onChange) {
    root.querySelectorAll('[data-dp]').forEach(b => b.addEventListener('click', () => {
      const S = window.MET4Store;
      const i = b.dataset.dp;
      if (S.setDeckSlot(+i)) toast(`Ra trận với ${S.deckSlots()[S.deckSlot()].name}`);
      onChange();
      const nb = document.querySelector(`[data-dp="${i}"]`); if (nb) nb.focus(); // giữ tiêu điểm sau khi vẽ lại
    }));
    root.querySelectorAll('[data-dp-edit]').forEach(b => b.addEventListener('click', () => window.MET4Screens.deck()));
  }

  window.MET4UI = { $, esc, fmt, icon, BY, COLOR_KEY, COLOR_LABEL, cardImg, CELL_COLOR, cellSlug, cellBy, resolveAvatar,
    toast, openModal, closeModal, openScreen, closeScreen, currentScreen: () => currentScreen, openCard, cardDetailHTML, deckPickerHTML, bindDeckPicker };
  window.MET4Screens = window.MET4Screens || {};
})();
