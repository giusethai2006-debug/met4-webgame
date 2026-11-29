/* MET-4 · Màn hình Bộ bài (Deck Builder): lắp/tháo thẻ đã sở hữu thành bộ ra trận 15–30 lá. */
(function () {
  'use strict';
  const D = window.MET4_DATA, S = window.MET4Store;
  const { esc, icon, BY, COLOR_KEY, cardImg, toast, openScreen, openCard } = window.MET4UI;

  const FILTERS = [
    ['all', 'Tất cả'], ['green', 'Xanh lá'], ['yellow', 'Vàng · Enzyme'], ['hormone', 'Hormone'], ['red', 'Đỏ · Độc tố'], ['purple', 'Tím · Thảm họa'],
  ];
  const ORDER = { green: 0, yellow: 1, hormone: 2, red: 3, purple: 4 };
  const byOrder = (a, b) => ORDER[COLOR_KEY(a)] - ORDER[COLOR_KEY(b)] || a.ap - b.ap || a.code.localeCompare(b.code);

  function open() {
    let filter = 'all', ownedOnly = false;
    const body = openScreen({ id: 'deck', eyebrow: 'Kho thẻ & Bộ ra trận', eyebrowIcon: 'i-deck', title: 'Bộ bài', accent: '#3de6ff' });
    body.innerHTML = `
      <div class="deck-screen">
        <section class="db-collection" aria-label="Kho thẻ">
          <div class="db-tools">
            <div class="chips" role="group" aria-label="Lọc theo màu">${FILTERS.map(([k, l]) => `<button class="chip" data-f="${k}" aria-pressed="${k === filter}">${l}</button>`).join('')}</div>
            <label class="switch"><input type="checkbox" id="db-owned"><span>Chỉ thẻ đã sở hữu</span></label>
          </div>
          <p class="db-hint">${icon('i-info')} Bấm vào thẻ để <b>lắp thêm 1 lá</b> vào bộ. Nút ${icon('i-info')} trên thẻ để xem chi tiết. Thẻ Tím thuộc phe Boss nên không lắp được.</p>
          <div class="db-grid" id="db-grid"></div>
        </section>
        <aside class="db-deck glass" aria-label="Bộ bài ra trận">
          <div class="db-slots" id="db-slots" role="tablist" aria-label="3 ô Bộ bài"></div>
          <div class="db-deck-head">
            <h3 id="db-name-wrap"><button class="db-name" id="db-name" type="button" title="Bấm để đổi tên bộ bài"><span id="db-name-text"></span>${icon('i-edit')}</button>
              <input class="db-name-input" id="db-name-input" type="text" maxlength="${S.DECK_NAME_MAX}" aria-label="Tên bộ bài mới" hidden></h3>
            <span class="db-count mono" id="db-count"></span>
          </div>
          <div class="db-meter" aria-hidden="true"><div class="db-meter-fill" id="db-meter"></div><span class="db-meter-min"></span></div>
          <p class="db-status" id="db-status" role="status"></p>
          <div class="db-ratio" id="db-ratio" role="img"></div>
          <ul class="db-notes" id="db-notes" aria-label="Phân tích chiến thuật"></ul>
          <div class="db-mix" id="db-mix"></div>
          <ol class="db-list" id="db-list"></ol>
          <div class="db-actions">
            <button class="btn btn-ghost" id="db-auto">${icon('i-wand')} Tự động lắp</button>
            <button class="btn btn-ghost" id="db-clear">${icon('i-trash')} Tháo hết</button>
          </div>
          <p class="db-saved">${icon('i-check')} Tự động lưu vào máy sau mỗi thay đổi</p>
        </aside>
      </div>`;

    const grid = body.querySelector('#db-grid');

    function drawGrid() {
      const list = D.cards.filter(c => (filter === 'all' || COLOR_KEY(c) === filter) && (!ownedOnly || S.ownedCount(c.code))).sort(byOrder);
      grid.innerHTML = list.map(c => {
        const own = S.ownedCount(c.code), inDeck = S.deckCount(c.code);
        const locked = !own, banned = !S.deckable(c);
        const full = own && inDeck >= own;
        return `<div class="db-card ${locked ? 'locked' : ''} ${banned ? 'banned' : ''}" data-c="${COLOR_KEY(c)}">
          <button class="db-add" data-add="${c.code}" aria-label="${esc(c.name)}: ${locked ? 'chưa sở hữu' : banned ? 'thẻ Thảm họa, không lắp được' : `sở hữu ${own}, trong bộ ${inDeck}. Bấm để lắp thêm`}" ${full && !locked ? 'aria-disabled="true"' : ''}>
            ${cardImg(c)}
            ${locked ? `<span class="db-lock">${icon('i-lock')}</span>` : ''}
            ${own ? `<span class="db-own mono">×${own}</span>` : ''}
            ${inDeck ? `<span class="db-in mono">${inDeck} trong bộ</span>` : ''}
          </button>
          <button class="db-info" data-info="${c.code}" aria-label="Xem chi tiết ${esc(c.name)}">${icon('i-info')}</button>
        </div>`;
      }).join('') || '<p class="empty">Không có thẻ phù hợp bộ lọc.</p>';
    }

    function drawSlots() {
      body.querySelector('#db-slots').innerHTML = S.deckSlots().map(d => `<button class="db-slot ${d.valid ? 'ok' : 'warn'}" role="tab" data-slot="${d.i}" aria-selected="${d.active}">
          <small>Ô ${d.i + 1}</small><b>${esc(d.name)}</b><span class="mono">${d.total} lá${d.valid ? '' : ' · chưa đủ'}</span></button>`).join('');
      const name = S.deckSlots()[S.deckSlot()].name;
      body.querySelector('#db-name-text').textContent = name;
      body.querySelector('#db-name').setAttribute('aria-label', `Đổi tên bộ bài: ${name}`);
    }

    function drawDeck() {
      drawSlots();
      const rep = S.deckReport();
      body.querySelector('#db-ratio').innerHTML = rep.total
        ? [['green', 'Xanh'], ['yellow', 'Vàng'], ['red', 'Đỏ']].filter(([k]) => rep.mix[k]).map(([k, l]) => `<i data-c="${k}" style="flex:${rep.mix[k]}" title="${l}: ${rep.mix[k]} lá (${rep.pct[k]}%)"><span>${l} ${rep.pct[k]}%</span></i>`).join('')
        : '<i class="empty-bar"><span>Chưa có thẻ</span></i>';
      body.querySelector('#db-ratio').setAttribute('aria-label', `Tỷ lệ màu: Xanh ${rep.pct.green}%, Vàng ${rep.pct.yellow}%, Đỏ ${rep.pct.red}%`);
      body.querySelector('#db-notes').innerHTML = rep.notes.map(n => `<li class="${n.lvl}">${icon(n.lvl === 'ok' ? 'i-check' : 'i-info')}<span>${esc(n.text)}</span></li>`).join('');
      const total = S.deckTotal(), valid = S.deckValid();
      body.querySelector('#db-count').textContent = `${total} / ${S.DECK_MAX}`;
      const meter = body.querySelector('#db-meter');
      meter.style.width = `${Math.min(100, total / S.DECK_MAX * 100)}%`;
      meter.classList.toggle('ok', valid);
      body.querySelector('.db-meter-min').style.left = `${S.DECK_MIN / S.DECK_MAX * 100}%`;
      const st = body.querySelector('#db-status');
      st.className = 'db-status ' + (valid ? 'ok' : 'warn');
      st.innerHTML = valid
        ? `${icon('i-check')} Bộ bài hợp lệ — sẵn sàng ra trận.`
        : `${icon('i-info')} Cần thêm <b>${S.DECK_MIN - total}</b> lá nữa (tối thiểu ${S.DECK_MIN} lá).`;

      const codes = Object.keys(S.get().deck).map(k => BY[k]).filter(Boolean).sort(byOrder);
      const mix = { green: 0, yellow: 0, hormone: 0, red: 0 };
      codes.forEach(c => { mix[COLOR_KEY(c)] = (mix[COLOR_KEY(c)] || 0) + S.deckCount(c.code); });
      body.querySelector('#db-mix').innerHTML = [['green', 'Xanh'], ['yellow', 'Vàng'], ['hormone', 'Hormone'], ['red', 'Đỏ']]
        .map(([k, l]) => `<span class="mix" data-c="${k}"><i></i>${l} <b class="mono">${mix[k]}</b></span>`).join('');

      body.querySelector('#db-list').innerHTML = codes.map(c => {
        const n = S.deckCount(c.code), own = S.ownedCount(c.code);
        return `<li class="db-row" data-c="${COLOR_KEY(c)}">
          <button class="db-row-main" data-info="${c.code}" aria-label="Xem ${esc(c.name)}">
            <span class="db-thumb">${cardImg(c)}</span>
            <span class="db-row-name">${esc(c.name)}<small>${c.ap} AP · ${esc(c.system)}</small></span>
          </button>
          <span class="db-stepper">
            <button class="step" data-dec="${c.code}" aria-label="Tháo 1 lá ${esc(c.name)}">${icon('i-minus')}</button>
            <b class="mono" aria-label="${n} lá">${n}</b>
            <button class="step" data-inc="${c.code}" aria-label="Lắp thêm 1 lá ${esc(c.name)}" ${n >= own || total >= S.DECK_MAX ? 'disabled' : ''}>${icon('i-plus')}</button>
          </span>
        </li>`;
      }).join('') || `<li class="empty">Bộ bài trống. Bấm thẻ bên trái hoặc dùng “Tự động lắp”.</li>`;
    }

    function redraw() { drawGrid(); drawDeck(); }
    function change(code, delta) {
      const err = S.changeDeck(code, delta);
      if (err) { toast(err); return false; }
      redraw();
      return true;
    }

    function info(code) {
      const c = BY[code], own = S.ownedCount(code);
      const canAdd = own && S.deckable(c);
      const box = openCard(code, {
        locked: !own,
        extra: `<p class="zoom-own">${own ? `Sở hữu <b>${own}</b> lá · Trong bộ <b>${S.deckCount(code)}</b> lá` : `${icon('i-lock')} Chưa sở hữu — mua ở Tiệm bài, nhận từ Điểm danh, Phòng Lab hoặc Phiêu lưu.`}</p>`,
        actions: `${canAdd ? `<button class="btn btn-ghost" id="z-dec">${icon('i-minus')} Tháo 1</button><button class="btn btn-primary" id="z-inc" data-autofocus>${icon('i-plus')} Lắp 1</button>` : ''}<button class="btn btn-ghost" data-close>Đóng</button>`,
      });
      if (!canAdd) return;
      const refresh = () => { const p = box.querySelector('.zoom-own'); if (p) p.innerHTML = `Sở hữu <b>${own}</b> lá · Trong bộ <b>${S.deckCount(code)}</b> lá`; };
      box.querySelector('#z-inc').addEventListener('click', () => { if (change(code, 1)) refresh(); });
      box.querySelector('#z-dec').addEventListener('click', () => { change(code, -1); refresh(); });
    }

    body.addEventListener('click', e => {
      const t = e.target.closest('button');
      if (!t || !body.contains(t)) return;
      if (t.dataset.slot !== undefined) {
        if (S.setDeckSlot(+t.dataset.slot)) { redraw(); toast(`Đang sửa: ${S.deckSlots()[S.deckSlot()].name} — bộ này sẽ ra trận`); }
      } else if (t.id === 'db-name') {
        const inp = body.querySelector('#db-name-input');
        inp.value = S.deckSlots()[S.deckSlot()].name;
        t.hidden = true; inp.hidden = false; inp.focus(); inp.select();
      } else if (t.dataset.f) {
        filter = t.dataset.f;
        body.querySelectorAll('[data-f]').forEach(x => x.setAttribute('aria-pressed', x === t));
        drawGrid();
      } else if (t.dataset.add) {
        const c = BY[t.dataset.add];
        if (!S.ownedCount(c.code) || !S.deckable(c)) { info(c.code); return; }
        if (change(c.code, 1)) toast(`+1 ${c.name} (${S.deckTotal()}/${S.DECK_MAX})`);
      } else if (t.dataset.info) info(t.dataset.info);
      else if (t.dataset.inc) change(t.dataset.inc, 1);
      else if (t.dataset.dec) change(t.dataset.dec, -1);
      else if (t.id === 'db-auto') { const n = S.autoDeck(24); redraw(); toast(`Đã tự động lắp ${n} lá cân bằng Xanh · Vàng · Đỏ`); }
      else if (t.id === 'db-clear') {
        if (t.dataset.armed) { S.clearDeck(); redraw(); toast('Đã tháo toàn bộ thẻ khỏi bộ bài'); delete t.dataset.armed; t.innerHTML = `${icon('i-trash')} Tháo hết`; }
        else { t.dataset.armed = '1'; t.textContent = 'Bấm lần nữa để xác nhận'; }
      }
    });
    body.querySelector('#db-owned').addEventListener('change', e => { ownedOnly = e.target.checked; drawGrid(); });
    /* Đổi tên bộ bài tại chỗ: Enter/rời ô = lưu, Esc = hủy. */
    const nameInp = body.querySelector('#db-name-input');
    function endRename(commit) {
      if (nameInp.hidden) return;
      if (commit) { const n = S.renameDeck(S.deckSlot(), nameInp.value); toast(`Đã đặt tên: ${n}`); }
      nameInp.hidden = true; body.querySelector('#db-name').hidden = false;
      drawSlots(); body.querySelector('#db-name').focus();
    }
    nameInp.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); endRename(true); }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endRename(false); }
    });
    nameInp.addEventListener('blur', () => endRename(true));

    redraw();
  }

  window.MET4Screens.deck = open;
})();
