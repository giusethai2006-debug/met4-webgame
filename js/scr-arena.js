/* MET-4 · Sảnh Đấu trường Leo Rank: huy hiệu & thanh tiến độ 5 bậc Rank, chuỗi thắng, 3 đối thủ AI (Dễ/Trung bình/Khó)
 * + nút Làm mới, Bảng xếp hạng Top 10 giả lập. "Thách đấu" mở battle.html?mode=arena&diff=… (đối thủ đọc lại từ hồ sơ).
 * Logic điểm/thưởng ở MET4Store (arenaOpps, refreshOpps, arenaResult); cấu hình ở MET4Content.ARENA. */
(function () {
  'use strict';
  const S = window.MET4Store, C = window.MET4Content;
  const { esc, fmt, icon, cellBy, resolveAvatar, toast, openScreen, openModal } = window.MET4UI;
  const RESULT_KEY = 'met4.battle.last';
  const SFX = n => window.MET4Audio && window.MET4Audio.sfx(n);

  const hash = str => { let h = 2166136261; for (const ch of str) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rankOf = pts => C.ARENA.RANKS[S.rankIndex(pts)];
  const badge = (r, cls = '') => `<span class="ar-badge ${cls}" style="--rc:${r.color}"><b>${r.glyph}</b></span>`;

  /* Bảng xếp hạng: 12 đặc vụ giả lập (điểm dao động nhẹ theo ngày) + người chơi. */
  function board() {
    const p = S.get(), day = S.today();
    const list = C.ARENA.BOARD.map(b => ({ ...b, pts: Math.max(0, b.pts + (hash(b.name + day) % 31) - 10) }));
    list.push({ name: p.name, pts: p.arena.pts, cell: p.cell, me: true });
    // Hòa điểm: người chơi đứng trên (vừa đạt mốc)
    list.sort((a, b) => b.pts - a.pts || (b.me ? 1 : 0) - (a.me ? 1 : 0));
    list.forEach((e, i) => { e.pos = i + 1; });
    return list;
  }

  /* ================= Đấu 2 Người cùng máy (Pass & Play) =================
     Cấu hình lưu ở met4.battle.pvp: { p1:{name, cell, slot}, p2:{name, cell, deck:'std'|0|1|2} } → battle.html?mode=pvp2p.
     battle-ui tự dựng bộ bài từ cấu hình (bộ mẫu chuẩn = bộ AI_DECKS theo Chủng Tế Bào). */
  const PVP_KEY = 'met4.battle.pvp';
  function pvpPanel(root) {
    const D = window.MET4_DATA, p = S.get();
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(PVP_KEY) || 'null'); } catch { saved = null; }
    const firstValid = () => { const s = S.deckSlots(); return (s.find(d => d.active && d.valid) || s.find(d => d.valid) || s[S.deckSlot()]).i; };
    const st = {
      p1: { name: p.name, cell: p.cell, slot: firstValid() },
      p2: { name: (saved && saved.p2 && saved.p2.name) || 'Người chơi 2', cell: (saved && saved.p2 && saved.p2.cell) || 'M4-TB02', deck: 'std' },
    };
    if (saved && saved.p1 && D.cells.some(c => c.code === saved.p1.cell)) st.p1.cell = saved.p1.cell;
    if (saved && saved.p2 && (saved.p2.deck === 'std' || S.deckSlots()[saved.p2.deck])) st.p2.deck = saved.p2.deck;
    if (!D.cells.some(c => c.code === st.p2.cell)) st.p2.cell = 'M4-TB02';

    function cellsHTML(k) {
      return `<div class="pv-cells" role="radiogroup" aria-label="Chủng Tế Bào của Người chơi ${k === 'p1' ? 1 : 2}">${D.cells.map(c => `
        <button type="button" class="pv-cell" role="radio" aria-checked="${st[k].cell === c.code}" data-pv="${k}" data-cell="${c.code}" style="--c:${window.MET4UI.CELL_COLOR[c.code]}">
          <span class="pv-pic" data-av="${c.code}"><img alt=""></span>
          <b>${esc(c.name.replace(/^Tế bào\s*/i, ''))}</b><small>${c.hp} HP · ${c.apStart} AP</small></button>`).join('')}</div>`;
    }
    function deckOpt(k, val, label, sub, ok) {
      const on = String(st[k][k === 'p1' ? 'slot' : 'deck']) === String(val);
      return `<button type="button" class="pv-deck ${ok ? '' : 'bad'}" role="radio" aria-checked="${on}" data-pvdeck="${k}" data-val="${val}" ${ok ? '' : 'aria-disabled="true"'}><b>${esc(label)}</b><small>${esc(sub)}</small></button>`;
    }
    function draw() {
      const slots = S.deckSlots(), cellName = code => cellBy(code).name;
      const s1 = slots[st.p1.slot], okP1 = s1 && s1.valid;
      const p2Slot = st.p2.deck === 'std' ? null : slots[st.p2.deck], okP2 = st.p2.deck === 'std' || (p2Slot && p2Slot.valid);
      root.innerHTML = `
        <div class="pv-intro glass">
          ${icon('i-vs')}<div><b>Đấu 2 Người · Cùng máy (Pass &amp; Play)</b>
          <p>Hai người dùng chung 1 thiết bị, đánh luân phiên. Hết lượt, màn che hiện ra để <b>chuyền máy</b> mà không lộ tay bài. Boss Môi trường vẫn giáng đòn lên cả hai bên mỗi 4 lượt. Trận giao hữu — không tính điểm Rank, không nhận thưởng.</p></div>
        </div>
        <div class="pv-grid">
          ${['p1', 'p2'].map((k, idx) => `
          <section class="pv-player glass" data-side="${k}" aria-labelledby="pv-h-${k}">
            <header class="pv-head"><span class="pv-num">${idx + 1}</span>
              <div><small>NGƯỜI CHƠI ${idx + 1}${idx ? ' · cầm máy thứ hai' : ' · đi trước'}</small>
              <input class="pv-name" id="pv-h-${k}" data-pvname="${k}" maxlength="16" value="${esc(st[k].name)}" aria-label="Tên Người chơi ${idx + 1}"></div></header>
            <h4 class="pv-step">${icon('i-swap')} Bước 1 · Chọn Chủng Tế Bào <em>${esc(cellName(st[k].cell))}</em></h4>
            ${cellsHTML(k)}
            <h4 class="pv-step">${icon('i-deck')} Bước 2 · Chọn Bộ bài</h4>
            <div class="pv-decks" role="radiogroup" aria-label="Bộ bài Người chơi ${idx + 1}">
              ${k === 'p2' ? deckOpt(k, 'std', 'Bộ mẫu chuẩn', `Theo ${cellName(st.p2.cell)}`, true) : ''}
              ${slots.map(d => deckOpt(k, d.i, d.name, `${d.total} lá${d.valid ? '' : ` · cần ${S.DECK_MIN}`}`, d.valid)).join('')}
            </div>
            ${k === 'p1' ? `<p class="pv-hint">Bộ bài của bạn (Người chơi 1). Sửa ở màn <button class="link" type="button" data-dp-edit>Bộ bài</button>.</p>` : `<p class="pv-hint">Bộ mẫu chuẩn là bộ cân bằng sẵn theo Chủng Tế Bào — hoặc dùng chung 1 trong 3 bộ đã lưu.</p>`}
          </section>`).join('')}
        </div>
        <div class="pv-go">
          <p class="${okP1 && okP2 ? 'ok' : 'bad'}">${icon(okP1 && okP2 ? 'i-check' : 'i-info')}<span>${okP1 && okP2
            ? `${esc(st.p1.name || 'Người chơi 1')} (${esc(cellName(st.p1.cell))}) <b>VS</b> ${esc(st.p2.name || 'Người chơi 2')} (${esc(cellName(st.p2.cell))})`
            : `Bộ bài đã chọn cần tối thiểu ${S.DECK_MIN} lá.`}</span></p>
          <button class="btn btn-primary btn-lg" type="button" id="pv-start" ${okP1 && okP2 ? '' : 'aria-disabled="true"'}>${icon('i-vs')} Vào trận 2 Người</button>
        </div>`;
      root.querySelectorAll('[data-av]').forEach(el => resolveAvatar(cellBy(el.dataset.av)).then(av => {
        el.classList.toggle('is-card', av.card); el.querySelector('img').src = av.src;
      }));
    }
    root.addEventListener('click', e => {
      const c = e.target.closest('[data-cell]');
      if (c) { st[c.dataset.pv].cell = c.dataset.cell; draw(); root.querySelector(`[data-pv="${c.dataset.pv}"][data-cell="${c.dataset.cell}"]`).focus(); return; }
      const d = e.target.closest('[data-pvdeck]');
      if (d) {
        if (d.getAttribute('aria-disabled') === 'true') { toast(`Bộ bài này chưa đủ ${S.DECK_MIN} lá.`); return; }
        const k = d.dataset.pvdeck, v = d.dataset.val === 'std' ? 'std' : +d.dataset.val;
        if (k === 'p1') st.p1.slot = v; else st.p2.deck = v;
        draw(); root.querySelector(`[data-pvdeck="${k}"][data-val="${d.dataset.val}"]`).focus(); return;
      }
      if (e.target.closest('[data-dp-edit]')) { window.MET4Screens.deck(); return; }
      if (e.target.closest('#pv-start')) {
        const slots = S.deckSlots();
        if (!slots[st.p1.slot] || !slots[st.p1.slot].valid || (st.p2.deck !== 'std' && !slots[st.p2.deck].valid)) { toast(`Bộ bài cần tối thiểu ${S.DECK_MIN} lá trước khi vào trận.`); return; }
        const nm = (v, def) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 16) || def;
        const cfg = { p1: { ...st.p1, name: nm(st.p1.name, 'Người chơi 1') }, p2: { ...st.p2, name: nm(st.p2.name, 'Người chơi 2') }, at: Date.now() };
        if (cfg.p1.name === cfg.p2.name) cfg.p2.name += ' (2)';
        try { localStorage.setItem(PVP_KEY, JSON.stringify(cfg)); } catch { toast('Không lưu được cấu hình trận đấu'); return; }
        location.href = 'battle.html?mode=pvp2p';
      }
    });
    root.addEventListener('input', e => { const n = e.target.closest('[data-pvname]'); if (n) st[n.dataset.pvname].name = n.value; });
    root.addEventListener('change', e => { if (e.target.closest('[data-pvname]')) draw(); });
    draw();
  }

  /* ================= Solo 1v1 Online (PvP theo Mã phòng 4 số) =================
     Phòng + đồng bộ ở js/pvp.js (MET4PvP). Chủ phòng: Tạo phòng → khung chờ (mã lớn, Sao chép, Hủy) → khách vào thì tự
     chuyển battle.html?mode=pvp&room=MÃ&role=host. Khách: nhập mã → battle.html?mode=pvp&room=MÃ&role=guest. */
  const ICON_COPY = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>';
  function onlinePanel(root) {
    const P = window.MET4PvP, CL = window.MET4Cloud, PO = C.PVP_ONLINE;
    let busy = false;
    const intro = () => `<div class="pv-intro glass">${icon('i-vs')}<div><b>Solo 1v1 Online · Đấu theo Mã phòng</b>
      <p>Một người <b>Tạo phòng</b> để lấy mã 4 số rồi gửi cho bạn bè; người kia <b>Vào phòng</b> bằng mã đó. Hai máy đấu thời gian thực — chủ phòng đi trước, mỗi lượt <b>${PO.turnSec} giây</b>.
      Thắng <b>+${PO.win.atp} Xu ATP · +${PO.win.exp} EXP</b>, thua +${PO.lose.atp} ATP · +${PO.lose.exp} EXP (tối đa ${PO.dailyCap} trận có thưởng mỗi ngày).</p></div></div>`;

    async function draw() {
      root.innerHTML = intro() + '<div class="ol-loading">Đang kiểm tra kết nối máy chủ…</div>';
      const why = P ? await P.readiness() : 'offline';
      if (!root.isConnected) return;
      if (why === 'guest') {
        root.innerHTML = intro() + `<div class="ol-guest glass">${icon('i-lock')}<div><b>Cần tài khoản để đấu Online</b>
          <p>Bạn đang chơi chế độ <b>Khách</b>. Đấu Online ghi kết quả và trao thưởng theo tài khoản — hãy đăng nhập hoặc tạo tài khoản miễn phí (không cần email). Chọn <b>Đăng ký</b> để giữ nguyên tiến trình Khách hiện tại.</p></div>
          <button class="btn btn-primary" type="button" id="ol-login">${icon('i-check')} Đăng nhập / Tạo tài khoản</button></div>`;
        root.querySelector('#ol-login').addEventListener('click', async () => {
          if (!CL || !CL.openAuth) return;
          if (await CL.openAuth({ mode: 'upgrade' })) { toast('Đã đăng nhập — sẵn sàng đấu Online!'); draw(); }
        });
        return;
      }
      if (why) {
        root.innerHTML = intro() + `<div class="ol-guest glass">${icon('i-info')}<div><b>Chưa kết nối được máy chủ</b>
          <p>Chế độ Online cần Internet và máy chủ đám mây. Kiểm tra mạng rồi thử lại — các chế độ khác vẫn chơi bình thường.</p></div>
          <button class="btn btn-ghost" type="button" id="ol-retry">${icon('i-swap')} Thử lại</button></div>`;
        root.querySelector('#ol-retry').addEventListener('click', () => location.reload());
        return;
      }
      const p = S.get(), cell = cellBy(S.cellUnlocked(p.cell) ? p.cell : 'M4-TB01'), po = p.pvpOnline;
      const left = po.day === S.today() ? Math.max(0, PO.dailyCap - po.rewarded) : PO.dailyCap;
      root.innerHTML = intro() + `
        <div class="ol-grid">
          <section class="ol-me glass" aria-label="Đội hình ra trận Online">
            <header class="ol-me-head">
              <span class="ol-pic" data-av="${cell.code}"><img alt=""></span>
              <div><small>TÀI KHOẢN</small><b>${esc(CL.username())}</b><span>${esc(cell.name)} · Cấp ${p.level}</span></div>
            </header>
            <div class="ol-deck" id="ol-deck">${window.MET4UI.deckPickerHTML('random', { title: 'Bộ bài ra trận Online' })}</div>
            <p class="ol-rec mono">Thắng <b>${po.wins}</b> · Thua <b>${po.losses}</b> · Hòa <b>${po.draws}</b> · Còn <b>${left}</b> trận có thưởng hôm nay</p>
          </section>
          <section class="ol-card ol-create glass" aria-labelledby="ol-create-h">
            <span class="ol-ic">${icon('i-plus')}</span>
            <h3 id="ol-create-h">Tạo phòng</h3>
            <p>Nhận mã 4 số và gửi cho đối thủ. Bạn là <b>chủ phòng</b> — đi trước ở Lượt 1.</p>
            <button class="btn btn-primary btn-lg" type="button" id="ol-create">${icon('i-plus')} Tạo phòng (Lấy mã 4 số)</button>
          </section>
          <section class="ol-card ol-join glass" aria-labelledby="ol-join-h">
            <span class="ol-ic">${icon('i-target')}</span>
            <h3 id="ol-join-h">Vào phòng</h3>
            <p>Nhập mã 4 số mà chủ phòng gửi cho bạn.</p>
            <form class="ol-form" id="ol-form" novalidate>
              <input class="ol-input mono" id="ol-code" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="••••" aria-label="Mã phòng 4 chữ số" aria-describedby="ol-err">
              <button class="btn btn-gold btn-lg" type="submit" id="ol-join">${icon('i-target')} Vào phòng (Nhập mã 4 số)</button>
            </form>
            <p class="ol-err" id="ol-err" role="alert" aria-live="assertive"></p>
          </section>
        </div>`;
      root.querySelectorAll('[data-av]').forEach(el => resolveAvatar(cellBy(el.dataset.av)).then(av => { el.classList.toggle('is-card', av.card); el.querySelector('img').src = av.src; }));
      window.MET4UI.bindDeckPicker(root.querySelector('#ol-deck'), draw);
      const input = root.querySelector('#ol-code'), err = root.querySelector('#ol-err');
      input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 4); err.textContent = ''; });
      root.querySelector('#ol-create').addEventListener('click', create);
      root.querySelector('#ol-form').addEventListener('submit', e => { e.preventDefault(); join(input.value); });
    }

    const deckOk = () => { if (S.deckValid()) return true; toast(`Bộ bài cần ${S.DECK_MIN}–${S.DECK_MAX} lá trước khi ra trận`); return false; };
    async function create() {
      if (busy || !deckOk()) return;
      const btn = root.querySelector('#ol-create');
      busy = true; btn.disabled = true; btn.textContent = 'Đang tạo phòng…';
      const r = await P.createRoom(P.myMeta());
      busy = false;
      if (btn.isConnected) { btn.disabled = false; btn.innerHTML = `${icon('i-plus')} Tạo phòng (Lấy mã 4 số)`; }
      if (r.error) { toast(r.error); return; }
      SFX('summon');
      waitRoom(r.room);
    }
    async function join(raw) {
      const err = root.querySelector('#ol-err'), btn = root.querySelector('#ol-join');
      const code = String(raw || '').replace(/\D/g, '');
      if (!/^\d{4}$/.test(code)) { err.textContent = 'Mã phòng gồm đúng 4 chữ số (VD: 4829).'; root.querySelector('#ol-code').focus(); return; }
      if (busy || !deckOk()) return;
      busy = true; btn.disabled = true; btn.textContent = 'Đang vào phòng…'; err.textContent = '';
      const r = await P.joinRoom(code, P.myMeta());
      if (r.error) {
        busy = false; btn.disabled = false; btn.innerHTML = `${icon('i-target')} Vào phòng (Nhập mã 4 số)`;
        err.textContent = r.error; SFX('warn');
        return;
      }
      btn.textContent = `Đã vào phòng của ${r.room.host_name} — đang vào trận…`;
      SFX('celebrate');
      location.href = P.battleURL(r.room.room_code, 'guest');
    }

    /* Khung chờ Sci-Fi của chủ phòng: mã 4 số cỡ lớn + Sao chép + Hủy phòng. Đóng khung (Esc/×) = hủy phòng. */
    function waitRoom(room) {
      let stop = null, leaving = false;
      const code = room.room_code;
      const box = openModal(`
        <div class="ol-wait">
          <div class="ol-wait-fx" aria-hidden="true"></div>
          <span class="m-eyebrow">${icon('i-vs')} SOLO 1V1 ONLINE · PHÒNG CHỜ</span>
          <h2 class="m-title" id="modal-title">Mã phòng của bạn</h2>
          <div class="ol-code" role="text" aria-label="Mã phòng ${code.split('').join(' ')}">${code.split('').map((d, i) => `<span style="--i:${i}">${d}</span>`).join('')}</div>
          <button class="btn btn-ghost" type="button" id="ol-copy">${ICON_COPY} Sao chép mã</button>
          <p class="ol-status" aria-live="polite"><span class="ol-radar" aria-hidden="true"></span><span id="ol-st">Đang chờ đối thủ nhập mã...</span></p>
          <p class="ol-tip">Gửi mã <b>${code}</b> cho bạn bè: Đấu trường → <b>Solo 1v1 Online</b> → <b>Vào phòng</b>. Khi đối thủ vào, trận tự bắt đầu. Phòng hết hạn sau 30 phút.</p>
          <div class="m-actions"><button class="btn btn-danger" type="button" id="ol-cancel">${icon('i-close')} Hủy phòng</button></div>
        </div>`, { size: 'mid', onClose: () => { if (!leaving) { leaving = true; if (stop) stop(); P.cancelRoom(room.id); toast(`Đã hủy phòng ${code}`); } } });
      box.querySelector('#ol-cancel').addEventListener('click', () => window.MET4UI.closeModal());
      box.querySelector('#ol-copy').addEventListener('click', () => {
        const done = () => { toast(`Đã sao chép mã phòng ${code}`); SFX('click'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, () => toast(`Mã phòng: ${code}`));
        else toast(`Mã phòng: ${code}`);
      });
      stop = P.watchRoom(room, {
        onJoined: r => {
          leaving = true;
          const st = box.querySelector('#ol-st'); if (st) st.textContent = `${r.guest_name} đã vào phòng! Đang vào trận…`;
          box.querySelector('.ol-wait').classList.add('found');
          SFX('celebrate');
          setTimeout(() => { location.href = P.battleURL(r.room_code, 'host'); }, 900);
        },
        onGone: () => { if (leaving) return; leaving = true; window.MET4UI.closeModal(); toast('Phòng đã bị hủy.'); },
      });
    }
    draw();
  }

  /* Bảng tab dùng chung (Đấu trường + màn PvP độc lập). tabs: [{id, label, icon, init(pane)}] */
  function bindTabs(body, tabs, first) {
    const ready = new Set();
    function show(id) {
      tabs.forEach(t => {
        const on = t.id === id;
        body.querySelector(`#ar-tab-${t.id}`).setAttribute('aria-selected', on);
        const pane = body.querySelector(`#ar-pane-${t.id}`);
        pane.hidden = !on;
        if (on && t.init && !ready.has(t.id)) { ready.add(t.id); t.init(pane); }
      });
    }
    tabs.forEach(t => body.querySelector(`#ar-tab-${t.id}`).addEventListener('click', () => show(t.id)));
    body.querySelector('.ar-tabs').addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const i = tabs.findIndex(t => `ar-tab-${t.id}` === e.target.id); if (i < 0) return;
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length].id;
      show(next); body.querySelector(`#ar-tab-${next}`).focus();
    });
    show(first || tabs[0].id);
    return show;
  }
  const tabsHTML = tabs => `<div class="ar-tabs" role="tablist" aria-label="Chế độ Đấu trường">${tabs.map(t =>
    `<button class="ar-tab" role="tab" type="button" id="ar-tab-${t.id}" aria-controls="ar-pane-${t.id}" aria-selected="false">${icon(t.icon)} ${esc(t.label)}</button>`).join('')}</div>`;
  const TAB_RANK = { id: 'rank', label: 'Leo Rank (vs AI)', icon: 'i-trophy' };
  const TAB_ONLINE = { id: 'online', label: 'Solo 1v1 Online', icon: 'i-target', init: onlinePanel };
  const TAB_PVP = { id: 'pvp', label: 'Đấu 2 Người (Cùng máy)', icon: 'i-vs', init: pvpPanel };

  /* Màn PvP độc lập (khi Đấu trường Leo Rank còn khóa): Solo 1v1 Online + Đấu 2 Người cùng máy. */
  function openPvp(opts = {}) {
    const body = openScreen({ id: 'pvp', eyebrow: 'Đấu trường · Người với Người', eyebrowIcon: 'i-vs', title: 'Đấu với Người chơi', accent: '#ff4fa3' });
    body.innerHTML = `<div class="ar-screen">${tabsHTML([TAB_ONLINE, TAB_PVP])}
      <div class="pv-panel" id="ar-pane-online" role="tabpanel" aria-labelledby="ar-tab-online" hidden></div>
      <div class="pv-panel" id="ar-pane-pvp" role="tabpanel" aria-labelledby="ar-tab-pvp" hidden></div></div>`;
    bindTabs(body, [TAB_ONLINE, TAB_PVP], opts.tab === 'pvp' ? 'pvp' : 'online');
  }

  function open(opts = {}) {
    const body = openScreen({ id: 'arena', eyebrow: 'Lò phản ứng đối kháng · ARENA.ONLINE', eyebrowIcon: 'i-vs', title: 'Đấu trường Leo Rank', accent: '#ff4fa3' });
    body.innerHTML = `
      <div class="ar-screen">
        ${tabsHTML([TAB_RANK, TAB_ONLINE, TAB_PVP])}
        <div class="pv-panel" id="ar-pane-online" role="tabpanel" aria-labelledby="ar-tab-online" hidden></div>
        <div class="pv-panel" id="ar-pane-pvp" role="tabpanel" aria-labelledby="ar-tab-pvp" hidden></div>
        <div id="ar-pane-rank" role="tabpanel" aria-labelledby="ar-tab-rank">
        <div id="ar-result" aria-live="polite"></div>
        <div class="ar-layout">
          <div class="ar-main">
            <div class="ar-top">
              <section class="ar-rank glass" id="ar-rank" aria-label="Rank hiện tại"></section>
              <section class="ar-streak glass" id="ar-streak" aria-label="Chuỗi thắng"></section>
            </div>
            <section class="ar-opps glass" aria-labelledby="ar-opps-h">
              <header class="ar-sec-head">
                <h3 id="ar-opps-h">${icon('i-vs')} Chọn đối thủ</h3>
                <button class="btn btn-ghost btn-sm" id="ar-refresh" type="button"></button>
              </header>
              <div class="ar-opp-row" id="ar-opps"></div>
              <div class="ar-deck" id="ar-deck"></div>
            </section>
          </div>
          <aside class="ar-board glass" aria-labelledby="ar-board-h">
            <header class="ar-sec-head"><h3 id="ar-board-h">${icon('i-trophy')} Bảng xếp hạng · Top 10</h3></header>
            <ol class="ar-list" id="ar-board"></ol>
          </aside>
        </div>
        </div>
      </div>`;

    /* Tab Leo Rank (vs AI) · Solo 1v1 Online · Đấu 2 Người cùng máy */
    const showTab = bindTabs(body, [TAB_RANK, TAB_ONLINE, TAB_PVP], 'rank');

    function drawRank() {
      const p = S.get(), A = C.ARENA, R = A.RANKS, ri = S.rankIndex(p.arena.pts), r = R[ri], next = R[ri + 1];
      const pct = next ? Math.min(100, (p.arena.pts - r.min) / (next.min - r.min) * 100) : 100;
      body.querySelector('#ar-rank').style.setProperty('--rc', r.color);
      body.querySelector('#ar-rank').innerHTML = `
        <div class="ar-rank-head">
          ${badge(r, 'big')}
          <div class="ar-rank-id">
            <small>BẬC ${ri + 1} / ${R.length}</small>
            <b>${esc(r.name)}</b>
            <span class="mono">${fmt(p.arena.pts)} điểm Rank</span>
          </div>
        </div>
        <div class="ar-prog" role="progressbar" aria-label="Tiến độ lên bậc tiếp theo" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><i style="width:${pct}%"></i></div>
        <p class="ar-prog-text">${next ? `Còn <b>${next.min - p.arena.pts}</b> điểm lên <b style="color:${next.color}">${esc(next.name)}</b> · thưởng nóng +${next.nad} NAD+` : 'Bạn đã chạm bậc Rank tối thượng!'}</p>
        <ol class="ar-ladder">${R.map((x, i) => {
          const got = p.arena.ranks.includes(i) && i > 0;
          return `<li class="${i <= ri ? 'on' : ''} ${i === ri ? 'cur' : ''}" style="--rc:${x.color}" title="${esc(x.name)} — từ ${x.min} điểm">
            ${badge(x)}<span class="ar-l-name">${esc(x.name)}</span><span class="ar-l-min mono">${x.min}${i === R.length - 1 ? '+' : ''}đ</span>
            <span class="ar-l-rw">${i === 0 ? 'Khởi điểm' : got ? `${icon('i-check')}Đã nhận` : `${icon('i-nad', 'ic nad')}+${x.nad}`}</span></li>`;
        }).join('')}</ol>`;
    }

    function drawStreak() {
      const p = S.get(), A = C.ARENA, st = p.arena.streak, hot = st >= A.streakAt;
      const el = body.querySelector('#ar-streak');
      el.classList.toggle('hot', hot);
      el.innerHTML = `
        <small class="ar-eyebrow">CHUỖI THẮNG</small>
        <div class="ar-flame" aria-hidden="true">🔥</div>
        <b class="ar-streak-num mono">${st}</b>
        <div class="ar-pips" aria-label="${st} trận thắng liên tiếp">${Array.from({ length: A.streakAt }, (_, i) => `<i class="${i < st ? 'on' : ''}"></i>`).join('')}</div>
        <p>${hot ? `<b>THƯỞNG CHUỖI ĐANG KÍCH HOẠT</b><br>+${Math.round(A.streakAtp * 100)}% Xu ATP · +${A.streakPts} điểm Rank mỗi trận thắng` : `Thắng ${A.streakAt} trận liên tiếp để nhận <b>+${Math.round(A.streakAtp * 100)}% Xu ATP</b> và <b>+${A.streakPts} điểm</b> thưởng chuỗi`}</p>
        <div class="ar-wl mono"><span>Thắng <b>${p.arena.wins}</b></span><span>Thua <b>${p.arena.losses}</b></span><span>Kỷ lục <b>${p.arena.best}</b></span></div>`;
    }

    function drawOpps() {
      const p = S.get(), A = C.ARENA, opps = S.arenaOpps(), streakNext = p.arena.streak + 1 >= A.streakAt;
      body.querySelector('#ar-opps').innerHTML = opps.map(o => {
        const d = A.DIFF[o.diff], cell = cellBy(o.cell);
        const atp = d.atp + (streakNext ? Math.round(d.atp * A.streakAtp) : 0);
        return `<article class="ar-opp" style="--dc:${d.color}" data-diff="${o.diff}">
          <span class="ar-diff">${esc(d.label)}</span>
          <span class="ar-pic" data-av="${cell.code}"><img alt=""></span>
          <h4>${esc(o.name)}</h4>
          <span class="ar-cell">${esc(cell.name)}</span>
          <div class="ar-stats"><span class="stat hp">${icon('i-heart')}<b>${o.hp}</b> HP</span><span class="stat ap">${icon('i-bolt')}<b>${o.ap}</b> AP</span></div>
          <ul class="ar-traits">
            <li>AI ${d.skill >= 1 ? 'tính toán tối ưu' : d.skill >= 0.8 ? 'khá sắc bén' : 'hay lóng ngóng'}${d.drawEven ? ' · rút +1 lá lượt chẵn' : ''}</li>
          </ul>
          <div class="ar-rw">
            <span class="pts">+${d.pts}${streakNext ? `<small>+${A.streakPts}</small>` : ''} điểm</span>
            <span>${icon('i-atp', 'ic cur')}${atp}${streakNext ? ' 🔥' : ''}</span>
            <span>${icon('i-star')}${d.exp} EXP</span>
            ${d.nad ? `<span>${icon('i-nad', 'ic cur')}${d.nad}</span>` : ''}
          </div>
          <button class="btn btn-primary ar-go" data-go="${o.diff}" type="button">${icon('i-vs')} Thách đấu</button>
        </article>`;
      }).join('');
      body.querySelectorAll('#ar-opps [data-av]').forEach(el => resolveAvatar(cellBy(el.dataset.av)).then(av => {
        el.classList.toggle('is-card', av.card);
        el.querySelector('img').src = av.src;
      }));
      const left = S.refreshLeft();
      body.querySelector('#ar-refresh').innerHTML = left > 0 ? `${icon('i-swap')} Làm mới · miễn phí ${left}/${A.freeRefresh}` : `${icon('i-swap')} Làm mới · ${icon('i-atp', 'ic cur')}${A.refreshCost}`;
      body.querySelector('#ar-deck').innerHTML = `${window.MET4UI.deckPickerHTML('random')}
        <p class="ar-note">Thắng <b>+${A.DIFF.easy.pts} → +${A.DIFF.hard.pts}</b> điểm tùy độ khó · Thua <b>−${A.lossPts}</b> điểm (không xuống dưới 0) và mất chuỗi thắng.</p>`;
      window.MET4UI.bindDeckPicker(body.querySelector('#ar-deck'), drawOpps);
    }

    function drawBoard() {
      const list = board(), me = list.find(e => e.me);
      const row = e => {
        const r = rankOf(e.pts);
        return `<li class="${e.me ? 'me' : ''} ${e.pos <= 3 ? 'top' + e.pos : ''}">
          <span class="ar-pos mono">${e.pos}</span>
          <img class="ar-av" src="images/${esc(cellBy(e.cell).image)}" alt="">
          <span class="ar-who"><b>${esc(e.name)}${e.me ? ' <em>(Bạn)</em>' : ''}</b><small style="color:${r.color}">${esc(r.name)}</small></span>
          <span class="ar-pts mono">${fmt(e.pts)}</span></li>`;
      };
      body.querySelector('#ar-board').innerHTML = list.slice(0, 10).map(row).join('') +
        (me.pos > 10 ? `<li class="ar-gap" aria-hidden="true">⋯</li>${row(me)}` : '');
    }

    function drawAll() { drawRank(); drawStreak(); drawOpps(); drawBoard(); }

    /* Kết quả trận Đấu trường vừa đánh (quay về từ battle.html#arena). */
    function drawResult() {
      let r = null;
      try { r = JSON.parse(localStorage.getItem(RESULT_KEY) || 'null'); } catch { r = null; }
      if (!r || !r.arena || Date.now() - r.at > 10 * 60 * 1000) return;
      try { localStorage.removeItem(RESULT_KEY); } catch { /* bỏ qua */ }
      const sign = r.delta > 0 ? '+' : '';
      body.querySelector('#ar-result').innerHTML = `
        <div class="adv-banner ${r.win ? 'win' : 'lose'} glass">
          ${icon(r.win ? 'i-trophy' : 'i-skull')}
          <div><b>${r.win ? 'Chiến thắng Đấu trường!' : 'Thất bại ở Đấu trường'}</b><p>${esc(r.text || '')}</p></div>
          <div class="reward-row">
            <span class="reward-chip">${icon('i-trophy')}${sign}${r.delta} điểm Rank</span>
            ${r.win && r.atp ? `<span class="reward-chip">${icon('i-atp', '')}+${fmt(r.atp)} ATP</span>` : ''}
            ${r.win && r.exp ? `<span class="reward-chip">${icon('i-star')}+${r.exp} EXP</span>` : ''}
            ${r.nad ? `<span class="reward-chip">${icon('i-nad', '')}+${r.nad} NAD+</span>` : ''}
          </div>
        </div>`;
    }

    /* Thông báo chúc mừng thăng hạng (lần đầu đạt bậc). */
    function celebrate() {
      const pend = S.takeArenaPending();
      if (!pend || !pend.rankUps || !pend.rankUps.length) return;
      const top = pend.rankUps[pend.rankUps.length - 1], R = C.ARENA.RANKS[top.idx];
      SFX('celebrate');
      openModal(`
        <div class="ar-celebrate" style="--rc:${R.color}">
          <div class="ar-cel-rays" aria-hidden="true"></div>
          ${badge(R, 'huge')}
          <span class="m-eyebrow">${icon('i-trophy')} Thăng hạng Đấu trường</span>
          <h2 class="m-title" id="modal-title">${esc(R.name)}</h2>
          <p class="m-desc">Chúc mừng Đặc vụ! Phòng Lab MET-4 ghi nhận bạn đã chạm bậc Rank mới. Thưởng nóng đã được cộng vào kho:</p>
          <div class="reward-row">${pend.rankUps.map(u => `<span class="reward-chip">${icon('i-nad', '')}+${u.nad} NAD+ · ${esc(u.name)}</span>`).join('')}</div>
          <div class="m-actions"><button class="btn btn-gold" data-close data-autofocus>Tuyệt vời!</button></div>
        </div>`, { size: 'mid' });
    }

    body.addEventListener('click', e => {
      const go = e.target.closest('[data-go]');
      if (go) {
        if (!S.deckValid()) { toast(`Bộ bài cần ${S.DECK_MIN}–${S.DECK_MAX} lá trước khi ra trận`); return; }
        location.href = `battle.html?mode=arena&diff=${encodeURIComponent(go.dataset.go)}`;
        return;
      }
      if (e.target.closest('#ar-refresh')) {
        const res = S.refreshOpps();
        if (res.error) { toast(res.error); return; }
        SFX('flip');
        toast(res.cost ? `Đã làm mới đối thủ (−${res.cost} Xu ATP)` : 'Đã làm mới 3 đối thủ');
        drawOpps();
        body.querySelectorAll('.ar-opp').forEach((el, i) => { el.style.setProperty('--i', i); el.classList.add('enter'); });
        return;
      }
    });

    drawResult();
    drawAll();
    if (opts.tab === 'pvp' || opts.tab === 'online') showTab(opts.tab);
    body.scrollTop = 0;
    setTimeout(celebrate, 350);
  }

  window.MET4Screens.arena = open;
  window.MET4Screens.pvp = openPvp;
})();
