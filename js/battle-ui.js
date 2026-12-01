/* MET-4 · Giao diện bàn đấu PvPvE. Gắn hooks cho battle-engine.js, xử lý input, soi bài, hoạt ảnh, trả thưởng. */
(function () {
  'use strict';
  const B = window.MET4Battle, S = window.MET4Store, C = window.MET4Content;
  const { BY, CELL_BY, BOSS_BY, BOSS_RULE } = B;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const icon = (id, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sleep = ms => new Promise(r => setTimeout(r, REDUCED ? Math.min(ms, 120) : ms));
  const RESULT_KEY = 'met4.battle.last', CONFIG_KEY = 'met4.battle.config', SPEED_KEY = 'met4.battle.speed';
  const G = () => B.G;
  let uiBusy = false, mode = null, station = null, arena = null; // arena = đối thủ Đấu trường {diff, name, cell, hp, ap}
  let pvp = null; // Đấu 2 Người cùng máy: cấu hình met4.battle.pvp
  let online = null; // Solo 1v1 Online: { room, role, code, me:{id,name}, opp:{id,name}, link }
  const PVP_KEY = 'met4.battle.pvp';
  const backURL = () => (online ? 'index.html#arena-online' : station ? 'index.html#adventure' : arena ? 'index.html#arena' : pvp ? (S.arenaUnlocked() ? 'index.html#arena-pvp' : 'index.html#pvp') : 'index.html');
  const aiLabel = s => (station && station.aiName) || (arena && arena.name) || s.cell.name;
  const foe = () => (online ? online.opp.name : pvp ? 'đối thủ' : 'AI'); // cách gọi bên nửa trên
  const SND = n => window.MET4Audio && window.MET4Audio.sfx(n);
  /* Cloud Save: ép lưu ngay (kết thúc trận) / chờ lưu xong rồi mới rời trang (tối đa 4 giây, không chặn khi mất mạng). */
  const cloudSave = ms => (window.MET4Cloud ? window.MET4Cloud.flush(ms) : Promise.resolve(true));
  const leave = url => cloudSave(4000).then(() => { if (url) location.href = url; else location.reload(); });

  /* ---------- Sân khấu ---------- */
  const stage = $('#stage');
  // Đang pinch-zoom (iOS Safari đổi innerWidth theo mức zoom) → giữ nguyên tỷ lệ, không co sân khấu lại
  const fit = () => (window.visualViewport && visualViewport.scale > 1.01) || stage.style.setProperty('--s', Math.min(innerWidth / 1600, innerHeight / 900).toFixed(4));
  addEventListener('resize', fit);
  addEventListener('orientationchange', () => setTimeout(fit, 250)); // iPad/iOS cập nhật kích thước trễ sau khi xoay
  fit();

  /* ---------- Tốc độ hoạt ảnh 1x / 2x (lưu localStorage) ---------- */
  let speed = 1;
  try { speed = localStorage.getItem(SPEED_KEY) === '2' ? 2 : 1; } catch { /* mặc định 1x */ }
  const sleepFx = ms => sleep(ms / speed);
  /* Tăng tốc mọi hoạt ảnh CSS bên trong 1 phần tử (chiếu Hologram, lật bài AI). */
  const speedUp = el => { if (speed !== 1 && el && el.getAnimations) el.getAnimations({ subtree: true }).forEach(a => { a.playbackRate = speed; }); };
  const speedBtn = $('#btn-speed');
  function drawSpeed() {
    speedBtn.innerHTML = `${icon('i-fast')}<b>${speed}x</b>`;
    speedBtn.setAttribute('aria-pressed', speed === 2);
    speedBtn.setAttribute('aria-label', `Tốc độ hoạt ảnh: ${speed}x — bấm để chuyển sang ${speed === 2 ? 1 : 2}x`);
    speedBtn.title = speedBtn.getAttribute('aria-label');
  }
  speedBtn.addEventListener('click', () => {
    speed = speed === 2 ? 1 : 2;
    try { localStorage.setItem(SPEED_KEY, String(speed)); } catch { /* bỏ qua */ }
    drawSpeed(); toast(`Tốc độ hoạt ảnh: ${speed}x`);
  });
  drawSpeed();

  /* ---------- Rung màn hình + chớp màu ---------- */
  const flashLayer = $('#hit-flash');
  function restartClass(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  B.H.shake = level => {
    if (REDUCED) return;
    if (level === 'tiny') { restartClass($('#side-a'), 'shake-tiny'); return; }
    if (level === 'boss') {
      restartClass(stage, 'shake-boss'); restartClass($('#boss-fx'), 'shake-boss');
      restartClass(flashLayer, 'flash-boss');
      return;
    }
    restartClass(stage, 'shake-light');
    restartClass(flashLayer, 'flash-hit');
  };
  [stage, $('#boss-fx'), $('#side-a'), flashLayer].forEach(el => el && el.addEventListener('animationend', e => {
    if (e.target === el) el.classList.remove('shake-light', 'shake-boss', 'shake-tiny', 'flash-hit', 'flash-boss');
  }));

  /* ---------- Toast ---------- */
  let tt;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2400); }

  /* ---------- Modal ---------- */
  const modal = $('#modal'), mbox = $('#modal-box');
  let lastFocus = null, pending = null;
  /* Mỗi lần mở, nội dung nằm trong 1 phần tử bọc MỚI → listener của modal trước chết theo, không bắt nhầm click.
     onDismiss: hàm resolve Promise đang chờ; được gọi nếu modal bị đóng/thay thế mà chưa trả lời (tránh treo). */
  function openModal(html, cls = '', onDismiss = null) {
    if (pending) { const p = pending; pending = null; p(); }
    if (modal.hidden) lastFocus = document.activeElement;
    mbox.className = 'modal-box ' + cls;
    mbox.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.innerHTML = html;
    mbox.append(wrap);
    modal.hidden = false;
    pending = onDismiss;
    const f = wrap.querySelector('[data-autofocus]') || wrap.querySelector('button:not([disabled]), a');
    if (f) f.focus();
    return wrap;
  }
  function closeModal() {
    pending = null;
    modal.hidden = true; mbox.innerHTML = '';
    if (lastFocus && lastFocus.isConnected) lastFocus.focus();
  }
  /* Đóng modal đang chờ trả lời và báo "không chọn" (null) cho engine — dùng khi hết giờ lượt / kết thúc trận Online. */
  function dismissModal() {
    if (pending) { const p = pending; pending = null; p(); }
    if (!modal.hidden) closeModal();
  }

  B.H.choose = (title, opts) => new Promise(res => {
    const box = openModal(`<h3 id="m-title">${esc(title)}</h3><div class="opts">${opts.map((o, i) =>
      `<button class="opt" data-i="${i}" ${o.disabled ? 'disabled' : ''}>${esc(o.label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</button>`).join('')}</div>
      <div class="m-actions"><button class="btn btn-ghost" data-x>Hủy</button></div>`, '', () => res(null));
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-i],[data-x]'); if (!b) return;
      closeModal(); res(b.dataset.x !== undefined ? null : opts[+b.dataset.i].value);
    });
  });
  /* Bỏ bài khi đầy tay: chỉ đóng khi chọn đủ n lá. Nếu bị đóng bất thường → trả null, engine tự bỏ lá kém giá trị nhất. */
  B.H.chooseCards = (title, list, n) => new Promise(res => {
    if (online && online.timedOut) { res(null); return; } // hết giờ lượt Online → engine tự bỏ lá kém giá trị nhất
    const sel = new Set();
    const box = openModal(`<h3 id="m-title">${esc(title)}</h3><p>Chọn đúng ${n} lá rồi bấm nút bên dưới — lượt sẽ tự kết thúc.</p>
      <div class="pick-grid">${list.map((c, i) => `<button class="pick" data-i="${i}" aria-pressed="false" aria-label="${esc(c.def.name)}"><img src="images/${esc(c.def.image)}" alt=""></button>`).join('')}</div>
      <div class="m-actions"><button class="btn btn-primary" id="pk-ok" disabled>Bỏ ${n} lá (0/${n})</button></div>`, '', () => res(null));
    const ok = box.querySelector('#pk-ok');
    box.addEventListener('click', e => {
      const b = e.target.closest('.pick');
      if (b) {
        const i = +b.dataset.i;
        if (sel.has(i)) sel.delete(i); else if (sel.size < n) sel.add(i);
        b.setAttribute('aria-pressed', sel.has(i));
        ok.disabled = sel.size !== n;
        ok.textContent = `Bỏ ${n} lá (${sel.size}/${n})`;
      } else if (e.target.closest('#pk-ok') && sel.size === n) { closeModal(); res([...sel].map(i => list[i])); }
    });
  });

  /* ---------- Nhật ký ---------- */
  B.H.log = (html, cls) => {
    const ol = $('#log'), li = document.createElement('li');
    li.className = cls || ''; li.innerHTML = html; ol.append(li);
    while (ol.children.length > 220) ol.firstChild.remove();
    ol.scrollTop = ol.scrollHeight;
  };
  B.H.toast = toast;

  /* ---------- Số bay nổi (lớp riêng trong sân khấu → không bị render() xóa giữa chừng) ----------
     zone 'cell' = vùng HP của Tế bào, 'sh' = hàng Khiên. kind: dmg | heal | ap | block | counter | pierce | break */
  const fxLayer = $('#fx-layer');
  const FX_SND = { dmg: 'hit', block: 'shield', break: 'shatter', counter: 'counter' };
  const fxStack = {};
  B.H.fx = (key, text, kind, zone = 'cell') => {
    const target = zone === 'sh' ? $(`#sh-${key} .row-cards`) || $(`#sh-${key}`) : $(`#cell-${key} .hpbar`) || $(`#cell-${key}`);
    if (!target || !fxLayer) return;
    const r = target.getBoundingClientRect(), sr = stage.getBoundingClientRect(), k = sr.width / 1600 || 1;
    // Nhiều số cùng lúc ở 1 vùng → xếp tầng lệch nhau, không chồng chữ
    const id = key + zone, t = performance.now();
    const st = fxStack[id] && t - fxStack[id].t < 700 ? fxStack[id] : { n: 0 };
    st.n += 1; st.t = t; fxStack[id] = st;
    const lane = (st.n - 1) % 4;
    const s = document.createElement('span');
    s.className = `fx ${kind} ${key === 'p' ? 'me' : 'ai'}`;
    s.textContent = text;
    s.style.left = ((r.left + r.width / 2 - sr.left) / k + (lane % 2 ? 26 : -26) * Math.min(lane, 1)) + 'px';
    s.style.top = ((r.top + r.height * (zone === 'sh' ? 0.45 : 0.5) - sr.top) / k - lane * 34) + 'px';
    fxLayer.append(s);
    setTimeout(() => s.remove(), 1400);
    if (FX_SND[kind]) SND(FX_SND[kind]);
    if (kind === 'dmg') { const p = $(`#cell-${key} .cb-portrait`); if (p) restartClass(p, 'hit'); restartClass($(`#cell-${key}`), 'hurt'); }
    if (kind === 'break') { const row = $(`#sh-${key} .row-cards`); if (row) restartClass(row, 'shatter'); }
  };

  /* ---------- Cảnh báo Boss sớm (Đồng hồ Sinh học = 1) ---------- */
  let warnTimer = null;
  B.H.bossWarn = (boss, rule) => {
    const g = G(), el = $('#boss-warn'); if (!g || !el) return;
    const names = rule.counters.map(c => BY[c] && BY[c].name).filter(Boolean);
    if (rule.antiox) names.unshift('Khiên chống oxy hóa');
    const held = g.p.hand.find(c => rule.counters.includes(c.code));
    const dmg = B.bossDmg();
    el.innerHTML = `${icon('i-trap', 'ic bw-ic')}<div><small>BOSS GIÁNG LÂM CUỐI LƯỢT NÀY · ${dmg} SÁT THƯƠNG</small>
      <b>${esc(boss.name)}</b>
      <span>${held ? `Bạn đang giữ <em>${esc(held.def.name)}</em> — sẽ tự hóa giải đòn Boss và dội ngược ${Math.ceil(dmg * B.BOSS_REFLECT.dmg)} sát thương sang ${foe()}!` : `Dựng Khiên hoặc giữ Enzyme khắc chế: <em>${names.map(esc).join(' · ')}</em>`}</span></div>`;
    el.hidden = false;
    restartClass(el, 'show');
    SND('warn');
    clearTimeout(warnTimer);
    warnTimer = setTimeout(() => { el.classList.remove('show'); el.hidden = true; }, REDUCED ? 3000 : 4200);
  };

  /* ---------- Triệu hồi 3D Hologram (~1 s: chiếu 0,65 s → áp hiệu ứng → giữ 0,3 s → tan; 2x = một nửa) ---------- */
  const holoKey = d => (d.color === 'Xanh lá' ? 'green' : d.color === 'Đỏ' ? 'red' : d.color === 'Tím' ? 'purple' : 'yellow');
  const rnd = (a, b) => (a + Math.random() * (b - a)).toFixed(2);
  let holoTimer = null;
  function clearHolo() { clearTimeout(holoTimer); const f = $('#flash'); f.innerHTML = ''; f.className = 'flash'; }
  B.H.flash = async (card, side, caption, opts = {}) => {
    const f = $('#flash'), k = holoKey(card.def);
    clearHolo();
    // Lớp dưới = mặt lưng: thẻ chưa có ảnh (vd. 5 thẻ hạng nặng mới) vẫn hiện hình thay vì khung trống
    const art = `background-image:url('images/${esc(card.def.image)}'),url('images/card_back.jpg')`;
    const parts = Array.from({ length: 16 }, () => `<i style="--x:${rnd(-130, 130)}px;--y:${rnd(-260, -150)}px;--d:${rnd(0, 0.45)}s;--s:${rnd(0.6, 1.4)};--r:${rnd(-200, 200)}deg"></i>`).join('');
    f.className = `flash holo h-${k} ${side.key === 'a' ? 'ai' : 'me'}${opts.over ? ' overcharge' : ''}`;
    f.innerHTML = `<div class="holo-scene" aria-hidden="true">
        <div class="holo-pad"><span></span><span></span><span></span></div>
        <div class="holo-rings"><b></b><b></b><b></b></div>
        <div class="holo-beam"></div>
        <div class="holo-parts">${parts}</div>
        <div class="holo-art"><div class="ha-depth" style="${art}"></div><div class="ha-front" style="${art}"></div><div class="ha-scan"></div></div>
      </div><div class="flash-cap"><span class="sr-only">${esc(card.def.name)}: </span>${esc(caption)}</div>`;
    speedUp(f);
    SND('summon');
    if (opts.over) { SND('rare'); B.H.shake('tiny'); }
    render();
    holoTimer = setTimeout(clearHolo, 3000); // lưới an toàn: không bao giờ kẹt lại trên bàn
    await sleepFx(650);
  };
  B.H.flashEnd = async () => {
    const f = $('#flash'); if (!f.innerHTML) return;
    render();
    await sleepFx(300);
    f.classList.add('out');
    speedUp(f);
    await sleepFx(170);
    clearHolo();
  };

  /* ---------- Boss Môi trường ---------- */
  let bossNow = false;
  B.H.bossIntro = async (boss, dmg, hint) => {
    bossNow = true; render();
    clearTimeout(warnTimer); $('#boss-warn').hidden = true;
    SND('boss');
    const fx = $('#boss-fx');
    fx.className = 'boss-fx'; fx.hidden = false;
    fx.innerHTML = `<img class="bfx-card" src="images/${esc(boss.image)}" alt="${esc(boss.name)}">
      <div class="bfx-text"><small>CẢNH BÁO · BOSS MÔI TRƯỜNG</small><h2>${esc(boss.name)}</h2>
      <div class="dmg">${dmg} sát thương lên CẢ HAI BÊN</div><p>${esc(hint)}</p></div>`;
    speedUp(fx);
    await sleep(speed === 2 ? 1400 : 2200);
  };
  B.H.bossResult = async (boss, report) => {
    const fx = $('#boss-fx');
    fx.className = 'boss-fx result'; fx.hidden = false;
    fx.innerHTML = `<img class="bfx-card" style="animation:none;width:min(24vh,220px)" src="images/${esc(boss.image)}" alt="">
      <div class="bfx-text"><small>KẾT QUẢ ĐÒN BOSS</small><h2 style="font-size:34px">${esc(boss.name)}</h2>
      <div class="bfx-res">${report.map(r => `<div class="${r.side === 'a' ? 'ai' : ''}"><b>${esc(r.name)}</b>${
        r.counter ? `Hóa giải hoàn toàn bằng ${esc(r.counter)}.${r.reflect ? ` <b class="bfx-reflect">Dội ngược −${r.reflect} HP sang ${esc(r.reflectTo)}!</b>` : r.reflectTo ? ` Đòn dội ngược sang ${esc(r.reflectTo)} bị chặn.` : ''}` :`${r.absorbed ? `Khiên đỡ ${r.absorbed}. ` : ''}${r.hp ? `Mất ${r.hp} HP.` : 'Không mất HP.'}${r.status ? ` Bị gắn ${esc(r.status)}.` : ''}`
      }</div>`).join('')}</div><p style="margin-top:12px;color:var(--text-3)">Bấm để tiếp tục</p></div>`;
    await new Promise(res => { const t = setTimeout(done, REDUCED ? 300 : speed === 2 ? 2200 : 3200); function done() { clearTimeout(t); fx.removeEventListener('click', done); res(); } fx.addEventListener('click', done); });
    fx.hidden = true; fx.innerHTML = '';
    bossNow = false;
  };

  /* ---------- Đấu 2 Người: màn che chuyền máy (Sci-Fi) ----------
     Phủ kín bàn đấu (nền đặc) để tay bài không lộ; engine chờ tới khi người kế tiếp bấm "Sẵn sàng". */
  const cover = $('#pass-cover');
  function showCover() { if (cover) { cover.hidden = false; document.body.classList.add('passing'); } }
  B.H.passDevice = (s, o) => new Promise(res => {
    const g = G();
    hidePop(); hideZoom(); clearHolo();
    if (!modal.hidden) closeModal();
    clearTimeout(warnTimer); $('#boss-warn').hidden = true;
    document.body.classList.remove('critical');
    if (window.MET4Audio) window.MET4Audio.setCritical(false);
    const boss = BOSS_BY[g.boss()];
    const seat = s.seat || 1;
    cover.style.setProperty('--pc', seat === 1 ? '#3de6ff' : '#ff4fa3');
    cover.innerHTML = `<div class="pc-grid" aria-hidden="true"></div><div class="pc-scan" aria-hidden="true"></div>
      <div class="pc-card" role="dialog" aria-modal="true" aria-labelledby="pc-title">
        <span class="pc-corner tl"></span><span class="pc-corner tr"></span><span class="pc-corner bl"></span><span class="pc-corner br"></span>
        <small class="pc-eyebrow">SECURE HANDOFF · LƯỢT ${g.round} · CHỜ XÁC THỰC</small>
        <div class="pc-portrait"><span class="pc-seat">${seat}</span><img src="images/avatar_${esc(s.cell.image.replace(/^cell_/, '').replace(/\.(jpe?g|png)$/i, ''))}.png" alt="${esc(s.cell.name)}" onerror="this.onerror=null;this.src='images/${esc(s.cell.image)}'"></div>
        <h2 id="pc-title">Chuyển thiết bị cho <b>${esc(s.label)}</b></h2>
        <p class="pc-cell">${esc(s.cell.name)} · ${Math.max(0, s.hp)}/${s.hpMax} HP · Đối thủ ${esc(o.label)}: ${Math.max(0, o.hp)}/${o.hpMax} HP</p>
        <p class="pc-boss">${icon('i-skull')}<span>${g.clock === 1 ? `<b>${esc(boss.name)}</b> giáng đòn CUỐI VÒNG NÀY` : `${esc(boss.name)} giáng đòn sau <b>${g.clock}</b> vòng`}</span></p>
        <p class="pc-hint">${esc(o.label)} vui lòng quay mặt đi. Bấm <b>Sẵn sàng</b> để mở tay bài.</p>
        <button class="btn btn-primary pc-ready" type="button" id="pc-ready">${icon('i-check')} Sẵn sàng — mở tay bài</button>
      </div>`;
    showCover();
    SND('warn');
    const btn = cover.querySelector('#pc-ready');
    setTimeout(() => btn.focus(), 60);
    btn.addEventListener('click', () => {
      SND('flip');
      cover.hidden = true; cover.innerHTML = '';
      document.body.classList.remove('passing');
      res();
    }, { once: true });
  });

  /* ---------- Render ---------- */
  const cardImg = (d, extra = '') => `<img src="images/${esc(d.image)}" alt="${esc(d.name)}" loading="lazy" draggable="false" ${extra}>`;
  function cellHTML(s) {
    const g = G(), me = s === g.p, pct = Math.max(0, s.hp / s.hpMax * 100);
    const on = B.passivesOn(s);
    return `<div class="cb-top">
        <div class="cb-portrait" data-zoom="cell:${s.key}">${cardImg(s.cell)}</div>
        <div class="cb-id"><span class="cb-who">${online ? (me ? `Bạn · ${esc(s.label)}` : `Đối thủ · ${esc(s.label)}`) : pvp ? `${esc(s.label)}${me ? ' · đang đi' : ''}` : me ? 'Bạn' : 'AI đối thủ'}</span><span class="cb-name">${esc(me || pvp || online ? s.cell.name : aiLabel(s))}</span>
          <span class="cb-hpnum" aria-label="HP ${s.hp} trên ${s.hpMax}">${Math.max(0, s.hp)}<small>/${s.hpMax} HP</small></span></div>
      </div>
      <div class="hpbar ${pct <= 30 ? 'low' : pct <= 60 ? 'mid' : ''}" role="meter" aria-label="HP" aria-valuemin="0" aria-valuemax="${s.hpMax}" aria-valuenow="${Math.max(0, s.hp)}"><i style="width:${pct}%"></i></div>
      <div class="ap-row" aria-label="${s.ap} AP">${Array.from({ length: Math.min(s.ap, 12) }, () => `<span class="orb">${icon('i-bolt')}</span>`).join('')}<b>${s.ap} AP</b></div>
      <div class="chip-line ${on ? '' : 'off'}"><b>${esc(s.cell.passiveName)}:</b> ${esc(s.cell.passiveDesc)}</div>
      <div class="chip-line weak"><b>${esc(s.cell.weakName)}:</b> ${esc(s.cell.weakDesc)}</div>`;
  }
  function shieldsHTML(s) {
    const me = s === G().p;
    const sh = s.shields.map(x => `<button class="mini shield ${x.guard ? 'guard' : ''}" data-zoom="sh:${s.key}:${x.uid}" aria-label="${esc(x.label)}, độ bền ${x.dur}">
        ${cardImg(x.card.def)}<span class="zone">${B.ZONE_NAME[x.zone]}</span><span class="mini-name" aria-hidden="true">${esc(x.card.def.name)}</span>
        <span class="tags">${x.antiox ? '<i class="ax">AOX</i>' : ''}${x.guard ? '<i>BẢO</i>' : ''}</span>
        <span class="badge">${icon('i-shield')}${x.dur}</span></button>`).join('');
    const tr = s.traps.map((t, i) => `<button class="mini trap" data-zoom="${me ? `card:${t.card.code}` : 'trap'}" aria-label="${me ? `Bẫy ${esc(t.card.def.name)}` : `Bẫy úp của ${foe()}`}">
        <img src="images/card_back.jpg" alt=""><span class="badge">${icon('i-trap')}Bẫy</span></button>`).join('');
    return `<span class="row-label">${icon('i-shield')} Khiên (${s.shields.length})${s.traps.length ? ` · Bẫy úp (${s.traps.length})` : ''}</span>
      <div class="row-cards">${sh + tr || '<span class="empty">Chưa có Khiên</span>'}</div>`;
  }
  function toxHTML(s) {
    const g = G(), me = s === g.p;
    return `<span class="row-label">${icon('i-skull')} Độc đang bám (${s.toxins.length})</span>
      <div class="row-cards">${s.toxins.map(t => {
        const pay = me && t.fee && g.turn === g.p && !uiBusy && s.ap >= t.fee;
        return `<button class="mini tox ${pay ? 'payable' : ''}" data-zoom="tox:${s.key}:${t.uid}" ${me ? `data-tox="${t.uid}"` : ''} aria-label="${esc(t.card.def.name)}: ${esc(B.toxRule(t))} ${esc(B.toxLife(t))}">
          ${cardImg(t.card.def)}<span class="mini-name" aria-hidden="true">${esc(t.card.def.name)}</span><span class="badge">${t.fee ? `Gỡ ${t.fee} AP` : t.ttl != null ? `${t.ttl} lượt` : '∞'}</span></button>`;
      }).join('') || '<span class="empty">Sạch độc</span>'}</div>`;
  }
  function pilesHTML(s) {
    return `<div class="pile" data-zoom="none"><img src="images/card_back.jpg" alt=""><div><b>${s.deck.length}</b><small>Cọc bài</small></div></div>
      <button class="pile" data-grave="${s.key}" aria-label="Xem Mộ bài">${icon('i-grave')}<div><b>${s.grave.length}</b><small>Mộ bài</small></div></button>`;
  }
  function clockHTML(g) {
    const n = g.clock, r = 60, len = 2 * Math.PI * r, prog = (g.bossEvery + 1 - n) / g.bossEvery;
    const label = bossNow ? 'Boss giáng lâm!' : n === 1 ? 'Boss cuối lượt này' : `lượt nữa tới Boss`;
    return `<svg viewBox="0 0 140 140" aria-hidden="true"><circle class="trk" cx="70" cy="70" r="${r}"/><circle class="prg" cx="70" cy="70" r="${r}" stroke-dasharray="${len}" stroke-dashoffset="${bossNow ? 0 : len * (1 - prog)}"/></svg>
      <div><span class="num">${bossNow ? 'BOSS!' : n}</span><small>${label}</small></div>`;
  }

  function render() {
    const g = G(); if (!g) return;
    const myTurn = g.turn === g.p && !g.over && !uiBusy;
    $('#cell-a').innerHTML = cellHTML(g.a);
    $('#cell-p').innerHTML = cellHTML(g.p);
    $('#sh-a').innerHTML = shieldsHTML(g.a); $('#sh-p').innerHTML = shieldsHTML(g.p);
    $('#tox-a').innerHTML = toxHTML(g.a); $('#tox-p').innerHTML = toxHTML(g.p);
    $('#piles-a').innerHTML = pilesHTML(g.a); $('#piles-p').innerHTML = pilesHTML(g.p);
    const n = g.a.hand.length;
    $('#hand-a').innerHTML = g.a.hand.map((_, i) => `<img src="images/card_back.jpg" alt="" style="--r:${(i - (n - 1) / 2) * 4}deg">`).join('') + `<span class="count">${n} lá</span>`;

    // Huy hiệu KHẮC CHẾ BOSS: lá trên tay hóa giải đúng Boss SẮP RA (theo vòng xoay Boss của Trạm)
    const nextBoss = g.boss(), counters = new Set(BOSS_RULE[nextBoss].counters), nextName = BOSS_BY[nextBoss].name;
    const hn = g.p.hand.length, mid = (hn - 1) / 2;
    $('#hand-p').innerHTML = g.p.hand.map((c, i) => {
      const cost = B.costOf(g.p, c), why = B.playBlock(g.p, c), ok = myTurn && !why, kc = counters.has(c.code);
      const red = B.isAttack(c.def);
      // Quá tải: lá đủ điều kiện được viền điện nhẹ; lá đang "nạp" Quá tải (bật trong popover) phát sáng mạnh
      const ocOk = ok && red && !B.overBlock(g.p, c), armed = ocOk && ocArm === c.uid;
      const cls = ['hc', ok ? 'ok' : 'no', red ? 'red' : '', c.fresh ? 'enter' : '', kc ? 'kc' : '', ocOk ? 'oc-ready' : '', armed ? 'oc' : ''].join(' ');
      c.fresh = false;
      // Chỉ số tấn công đọc nhanh cho thẻ Đỏ (cùng công thức với khung soi bài)
      const atk = red ? (armed ? '⚡' : '') + B.atkText(c.code, g.a, armed) : '';
      return `<button class="${cls}" data-hand="${c.uid}" data-zoom="hand:${c.uid}" style="--r:${(i - mid) * 3}deg;margin-top:${Math.abs(i - mid) * 7}px"
        aria-label="${esc(c.def.name)}, ${cost} AP${atk ? ', ' + esc(atk) : ''}${kc ? `, khắc chế Boss ${esc(nextName)}` : ''}${why && myTurn ? ', ' + esc(why) : ''}. Bấm giữ hoặc phím I để xem chi tiết">
        <span class="cost ${cost > c.def.ap ? 'up' : cost < c.def.ap ? 'down' : ''}">${cost}</span>${cardImg(c.def)}
        <span class="hc-name" aria-hidden="true">${esc(c.def.name)}</span>${atk ? `<span class="hc-atk" aria-hidden="true">${icon('i-skull')}${esc(atk)}</span>` : ''}
        <span class="hc-zoom" data-detail="hand:${c.uid}" aria-hidden="true" title="Xem chi tiết lá bài"><svg class="ic" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21M10.5 7.5v6M7.5 10.5h6"/></svg></span>${kc ? `<span class="kc-badge" title="Giữ trên tay khi Boss giáng đòn để hóa giải ${esc(nextName)}">${icon('i-shield')}KHẮC CHẾ BOSS</span>` : ''}</button>`;
    }).join('');

    // Nguy kịch: HP người chơi ≤ 30% → viền đỏ đập theo nhịp tim + nhịp tim trong nhạc
    const crit = !g.over && g.p.hp > 0 && g.p.hp <= g.p.hpMax * 0.3;
    document.body.classList.toggle('critical', crit);
    if (window.MET4Audio) window.MET4Audio.setCritical(crit);

    const tb = $('#turn-banner');
    tb.className = 'turn-banner ' + (g.over ? '' : g.turn === g.a ? 'ai' : 'me');
    if (online) {
      tb.innerHTML = `<small>LƯỢT ${g.round} · SOLO 1V1 ONLINE · PHÒNG ${esc(online.code)}</small>
        <b>${g.over ? 'Trận đấu kết thúc' : g.turn === g.a ? `Đang chờ lượt của ${esc(g.a.label)}…` : g.turn === g.p ? 'Lượt của bạn' : 'Đang chuyển lượt…'}</b>
        ${!g.over && g.turn ? `<span class="tt" aria-hidden="true"><span class="tt-bar"><i></i></span><em class="tt-sec"></em></span>` : ''}`;
      const wl = $('#wait-lock');
      if (wl) {
        wl.hidden = g.over || g.turn !== g.a;
        if (!wl.hidden) wl.innerHTML = `<span class="wl-dots" aria-hidden="true"><i></i><i></i><i></i></span><b>Đang chờ lượt của ${esc(g.a.label)}…</b><small>Tay bài tạm khóa · đối thủ có ${C.PVP_ONLINE.turnSec} giây mỗi lượt</small>`;
      }
      onlineTick();
    } else
    tb.innerHTML = `<small>LƯỢT ${g.round}${station ? ` · TRẠM ${station.n}` : arena ? ` · ĐẤU TRƯỜNG · ${esc(C.ARENA.DIFF[arena.diff].label.toUpperCase())}` : pvp ? ' · ĐẤU 2 NGƯỜI' : ' · ĐẤU TỰ DO'}</small>${g.rules && station && station.ruleText ? `<span class="rule-tags">${station.ruleText.map(x => `<span>${esc(x)}</span>`).join('')}</span>` : ''}<b>${g.over ? 'Trận đấu kết thúc' : g.turn === g.a ? `AI ${esc(g.a.cell.name)} đang hành động…` : g.turn === g.p ? (pvp ? `Lượt của ${esc(g.p.label)}` : 'Lượt của bạn') : pvp ? 'Chuyền máy…' : 'Đang chuyển lượt…'}</b>`;

    const clock = $('#bio-clock');
    clock.className = 'bio-clock' + (g.clock === 1 || bossNow ? ' warn' : '');
    if (window.MET4Audio && !g.over) window.MET4Audio.setTension(g.clock === 1 || bossNow || crit);
    clock.innerHTML = clockHTML(g);
    clock.setAttribute('aria-label', `Đồng hồ Sinh học: ${bossNow ? 'Boss đang giáng lâm' : `còn ${g.clock} lượt tới Boss Môi trường`}`);

    const bc = g.boss(), boss = BOSS_BY[bc], rule = BOSS_RULE[bc];
    const rotating = g.cfg.bosses === 'random' || g.cfg.bosses.length > 1;
    $('#boss-mini').innerHTML = `<img src="images/${esc(boss.image)}" alt=""><span><small>Boss Môi trường${rotating ? ' · xoay vòng' : ''} · mỗi ${g.bossEvery} lượt</small><b>${esc(boss.name)}</b><span>Đòn kế: ${B.bossDmg()} sát thương lên cả 2 bên</span></span>`;
    $('#boss-mini').dataset.zoom = 'boss';

    $('#btn-end').disabled = !myTurn;
    const act = $('#btn-active');
    act.hidden = g.p.cell.code !== 'M4-TB02';
    if (!act.hidden) { act.textContent = `${g.p.cell.passiveName}: hủy 1 Khiên → +2 AP`; act.disabled = !myTurn || !B.canActive(g.p); }
  }
  B.H.render = render;

  /* ---------- Soi bài (rê chuột / bấm giữ) ---------- */
  const zoom = $('#zoom');
  function zoomHTML(key) {
    const g = G(); if (!g || !key || key === 'none') return '';
    const [k, a, b] = key.split(':');
    const cardBlock = (d, live = '') => `${cardImg(d)}<h4>${esc(d.name)}</h4>
      <div class="z-meta">${esc(d.code)} · ${esc(d.color)} · ${esc(d.system)}</div>
      <div class="z-grid"><span>AP<b>${d.ap}</b></span><span>Phí gỡ<b>${d.fee}</b></span><span>Số lượng<b>${d.qty}</b></span></div>
      ${live ? `<div class="z-live">${live}</div>` : ''}
      <p>${esc(d.effect)}</p><p class="mono" style="color:var(--text-3)">${esc(d.stats)}</p>`;
    if (k === 'card') return cardBlock(BY[a]);
    if (k === 'trap') return `<img src="images/card_back.jpg" alt=""><h4>Bẫy úp của ${foe()}</h4><p>Một thẻ phản đòn đang chờ kích hoạt (HGPRT, Chu trình Ure, DNA Ligase, AST/ALT hoặc Allopurinol).</p>`;
    if (k === 'hand') {
      const c = g.p.hand.find(x => x.uid === +a); if (!c) return '';
      const cost = B.costOf(g.p, c), why = g.turn === g.p ? B.playBlock(g.p, c) : null;
      const nb = g.boss(), kc = BOSS_RULE[nb].counters.includes(c.code);
      return cardBlock(c.def, `${kc ? `<span class="z-kc">${icon('i-shield')} KHẮC CHẾ BOSS: giữ trên tay khi ${esc(BOSS_BY[nb].name)} giáng đòn → hóa giải hoàn toàn.</span><br>` : ''}Chi phí hiện tại: <b>${cost} AP</b>${why ? `<br><span style="color:#ffb0b8">${esc(why)}</span>` : ''}${B.isAttack(c.def) ? `<br>Ném sang ${foe()}: ${esc(B.atkText(c.code, g.a))}${B.RED[c.code].attach ? ' + bám bàn' : ''}${B.overable(c.def) ? `<br><span class="z-oc">⚡ Quá tải (+${B.OVER.cost} AP, 1 lần/lượt): ${esc(B.atkText(c.code, g.a, true))}</span>` : ''}` : ''}`);
    }
    if (k === 'sh') {
      const s = g[a], x = s.shields.find(z => z.uid === +b); if (!x) return '';
      return cardBlock(x.card.def, `${esc(x.label)} · ô ${B.ZONE_NAME[x.zone]} · độ bền ${x.dur}/${x.max}${x.guard ? ' · miễn nhiễm phá hủy' : ''}${x.antiox ? ' · hóa giải ROS' : ''}`);
    }
    if (k === 'tox') {
      const s = g[a], t = s.toxins.find(z => z.uid === +b); if (!t) return '';
      return cardBlock(t.card.def, `${esc(B.toxRule(t))}<br>${esc(B.toxLife(t))}${a === 'p' && t.fee ? ' — bấm để trả phí' : ''}`);
    }
    if (k === 'cell') {
      const s = g[a], d = s.cell;
      return `${cardImg(d)}<h4>${esc(d.fullName)}</h4><div class="z-meta">${esc(d.code)} · Chủng Tế Bào</div>
        <div class="z-grid"><span>HP<b>${s.hp}/${s.hpMax}</b></span><span>AP đầu<b>${d.apStart}</b></span><span>AP tối đa<b>${d.apMax}</b></span></div>
        <p><b>${esc(d.passiveName)}:</b> ${esc(d.passiveDesc)}</p><p><b>${esc(d.weakName)}:</b> ${esc(d.weakDesc)}</p>
        <p class="mono" style="color:var(--text-3)">${esc(d.logic)}</p>`;
    }
    if (k === 'boss') {
      const bc = g.boss(), d = BOSS_BY[bc], r = BOSS_RULE[bc];
      return `${cardImg(d)}<h4>${esc(d.name)}</h4><div class="z-meta">${esc(d.code)} · Boss Môi trường</div>
        <div class="z-live">Giáng đòn cuối mỗi ${g.bossEvery} lượt · Đòn kế: ${B.bossDmg()} sát thương lên cả hai bên.<br>Hóa giải bằng lá khắc chế → dội ngược ${Math.round(B.BOSS_REFLECT.dmg * 100)}% sát thương sang đối thủ. Trả phí / dùng thẻ gỡ trạng thái Boss gắn → trạng thái đó dội sang đối thủ ${B.BOSS_REFLECT.statusTtl} lượt.</div>
        <p>${esc(r.hint)}</p><p style="color:var(--text-3)"><b>Áp bức (in trên thẻ):</b> ${esc(d.oppression)}</p>`;
    }
    return '';
  }
  let zoomKey = null, zoomTimer = null, longPressed = false;
  function showZoom(el) {
    const key = el && el.dataset.zoom; if (!key || key === 'none') return hideZoom();
    const html = zoomHTML(key); if (!html) return hideZoom();
    if (key !== zoomKey) { zoom.innerHTML = html; zoomKey = key; }
    const r = el.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    const cx = (r.left + r.width / 2 - sr.left) / (sr.width / 1600);
    zoom.classList.toggle('left', cx > 800); zoom.classList.toggle('right', cx <= 800);
    zoom.classList.add('show');
  }
  function hideZoom() { zoom.classList.remove('show'); zoomKey = null; }

  /* Khung xem chi tiết cỡ lớn (modal, chữ to, ở lại tới khi bấm Đóng) — mở bằng: bấm giữ, nút kính lúp trên lá,
     nút "Chi tiết" trong popover, chuột phải, hoặc phím I khi đang chọn lá. Chỉ XEM, không đánh bài nếu không bấm nút đánh. */
  let detailOpen = false;
  function openDetail(key) {
    const html = zoomHTML(key); if (!html) return false;
    // Đang có hộp thoại của engine (bỏ bài, chọn mục tiêu…) → không thay nó (sẽ làm mất câu trả lời), chỉ soi nhanh
    if (!modal.hidden && !detailOpen) return false;
    hideZoom(); hidePop();
    const g = G(), [k, a] = key.split(':');
    const c = k === 'hand' ? g.p.hand.find(x => x.uid === +a) : null;
    const canPlay = c && g.turn === g.p && !uiBusy && !g.over && !B.playBlock(g.p, c);
    const red = c && B.isAttack(c.def);
    const canOver = canPlay && red && !B.overBlock(g.p, c);
    const box = openModal(`<div class="cd"><div class="cd-body">${html.replace('<h4>', '<h4 id="m-title">')}</div></div>
      <div class="m-actions"><button class="btn btn-ghost" data-close ${canPlay ? '' : 'data-autofocus'}>Đóng</button>
      ${canOver ? `<button class="btn btn-oc" data-cd-over>⚡ Quá tải · ${B.costOf(g.p, c) + B.OVER.cost} AP</button>` : ''}
      ${canPlay ? `<button class="btn ${red ? 'btn-danger' : 'btn-primary'}" data-cd-play data-autofocus>${red ? `Ném vào ${foe()}` : 'Đánh ra'} · ${B.costOf(g.p, c)} AP</button>` : ''}</div>`, 'card-detail');
    detailOpen = true;
    const img = box.querySelector('.cd-body > img'); if (img) { img.loading = 'eager'; box.querySelector('.cd').prepend(img); } // ảnh cột trái, chữ cột phải
    const close =() => { detailOpen = false; closeModal(); };
    box.querySelector('[data-close]').addEventListener('click', close);
    const playFrom = over => () => {
      close();
      const gg = G(), cc = gg.p.hand.find(x => x.uid === +a);
      if (cc && gg.turn === gg.p && !gg.over) doPlay(cc, over);
    };
    const pb = box.querySelector('[data-cd-play]');
    if (pb) pb.addEventListener('click', playFrom(false));
    const ob = box.querySelector('[data-cd-over]');
    if (ob) ob.addEventListener('click', playFrom(true));
    // Engine thay modal (vd. phản đòn giữa lượt AI) → khung chi tiết coi như đã đóng
    new MutationObserver((_, ob) => { if (!box.isConnected) { detailOpen = false; ob.disconnect(); } }).observe(mbox, { childList: true });
    return true;
  }
  modal.addEventListener('click', e => { if (detailOpen && e.target.classList.contains('modal-backdrop')) { detailOpen = false; closeModal(); } });

  stage.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') { const el = e.target.closest('[data-zoom]'); if (el) showZoom(el); else hideZoom(); } });
  stage.addEventListener('pointerleave', hideZoom);
  stage.addEventListener('focusin', e => { const el = e.target.closest('[data-zoom]'); if (el) showZoom(el); });
  let pressAt = null;
  stage.addEventListener('pointerdown', e => {
    longPressed = false;
    clearTimeout(zoomTimer);
    if (e.pointerType === 'mouse' || !e.isPrimary) return; // ngón thứ 2 (pinch-zoom) → hủy bấm giữ
    const el = e.target.closest('[data-zoom]'); if (!el) return;
    pressAt = [e.clientX, e.clientY];
    zoomTimer = setTimeout(() => {
      longPressed = true; // nuốt cú click ngay sau → không đánh nhầm lá ra sân
      if (!openDetail(el.dataset.zoom)) showZoom(el);
      if (navigator.vibrate) navigator.vibrate(12);
    }, 450);
  });
  stage.addEventListener('pointermove', e => {
    if (pressAt && Math.hypot(e.clientX - pressAt[0], e.clientY - pressAt[1]) > 12) { clearTimeout(zoomTimer); pressAt = null; }
  });
  const endPress = () => { clearTimeout(zoomTimer); pressAt = null; if (longPressed && !detailOpen) setTimeout(hideZoom, 50); };
  stage.addEventListener('pointerup', endPress);
  stage.addEventListener('pointercancel', endPress);
  stage.addEventListener('contextmenu', e => {
    const el = e.target.closest('[data-zoom]'); if (!el) return;
    e.preventDefault();
    clearTimeout(zoomTimer);
    // Chuột phải (máy tính) hoặc menu bấm giữ của Android đến trước bộ hẹn giờ. pointerdown luôn reset cờ nên không nuốt nhầm click sau.
    if (!detailOpen) { longPressed = true; openDetail(el.dataset.zoom); }
  });

  /* ---------- Hành động người chơi ---------- */
  async function act(fn) {
    if (uiBusy) return;
    uiBusy = true; hidePop(); render();
    try { await fn(); } catch (err) { console.error(err); toast('Lỗi: ' + err.message); }
    finally { uiBusy = false; render(); }
  }
  const pop = $('#pop');
  let ocArm = null; // uid lá đang bật Quá tải trong popover
  function hidePop() {
    pop.hidden = true; pop.classList.remove('oc-on');
    document.querySelectorAll('.hc.sel, .hc.oc').forEach(x => x.classList.remove('sel', 'oc'));
    ocArm = null;
  }
  /* Nội dung popover; bật/tắt Quá tải chỉ vẽ lại phần này (không đóng popover). */
  function popHTML(c) {
    const g = G(), why = B.playBlock(g.p, c), red = B.isAttack(c.def), armed = ocArm === c.uid;
    const cost = B.costOf(g.p, c) + (armed ? B.OVER.cost : 0);
    const ocWhy = red && B.overable(c.def) ? B.overBlock(g.p, c) : null;
    const ocRow = red && B.overable(c.def) ? `<button class="btn oc-toggle ${armed ? 'on' : ''}" data-pop="oc" aria-pressed="${armed}" ${ocWhy ? `disabled title="${esc(ocWhy)}"` : ''}>
        ⚡ Quá tải <small>+${B.OVER.cost} AP → +50% sát thương · ${esc(B.atkText(c.code, g.a, true))}</small></button>${ocWhy && !why ? `<p class="why oc-why">${esc(ocWhy)}</p>` : ''}` : '';
    return `<h4>${esc(c.def.name)} · ${cost} AP${red ? ` · <span class="pop-atk">${armed ? '⚡' : ''}${esc(B.atkText(c.code, g.a, armed))}</span>` : ''}</h4>
      <p class="${why ? 'why' : ''}">${esc(why || c.def.effect)}</p>${ocRow}
      <div class="row-btn"><button class="btn btn-ghost" data-pop="x">Hủy</button>
      <button class="btn btn-ghost" data-pop="info">Chi tiết</button>
      <button class="btn ${armed ? 'btn-oc' : red ? 'btn-danger' : 'btn-primary'}" data-pop="play" ${why ? 'disabled' : ''}>${red ? `${armed ? '⚡ ' : ''}Ném vào ${foe()}` : 'Đánh ra'}</button></div>`;
  }
  function openPop(btn, c) {
    hidePop();
    btn.classList.add('sel');
    pop.innerHTML = popHTML(c);
    const hand = $('#hand-p');
    const left = 292 + btn.offsetLeft + btn.offsetWidth / 2 - 140;
    pop.style.left = Math.max(290, Math.min(1040, left)) + 'px';
    pop.style.top = 'auto'; // neo theo đáy: popover cao lên (chữ to hơn) vẫn không che lá bài
    pop.style.bottom = (900 - (520 + hand.offsetTop) + 40) + 'px';
    pop.hidden = false;
    pop.dataset.uid = c.uid;
    (pop.querySelector('[data-pop="play"]:not([disabled])') || pop.querySelector('[data-pop="x"]')).focus();
  }
  pop.addEventListener('click', e => {
    const b = e.target.closest('[data-pop]'); if (!b) return;
    const g = G(), c = g.p.hand.find(x => x.uid === +pop.dataset.uid);
    if (b.dataset.pop === 'x' || !c) { hidePop(); return; }
    if (b.dataset.pop === 'info') { openDetail(`hand:${c.uid}`); return; }
    if (b.dataset.pop === 'oc') {
      e.stopPropagation(); // nút bị thay khỏi DOM ngay dưới đây → không để trình nghe của sân khấu tưởng là bấm ra ngoài popover
      ocArm = ocArm === c.uid ? null : c.uid;
      if (ocArm) SND('click');
      pop.innerHTML = popHTML(c);
      pop.classList.toggle('oc-on', !!ocArm);
      const el = document.querySelector(`#hand-p [data-hand="${c.uid}"]`);
      if (el) { el.classList.toggle('oc', !!ocArm); const chip = el.querySelector('.hc-atk'); if (chip) chip.lastChild.textContent = (ocArm ? '⚡' : '') + B.atkText(c.code, g.a, !!ocArm); }
      (pop.querySelector('[data-pop="play"]:not([disabled])') || pop.querySelector('[data-pop="x"]')).focus();
      return;
    }
    doPlay(c, ocArm === c.uid);
  });

  stage.addEventListener('click', e => {
    if (longPressed) { longPressed = false; return; }
    const g = G(); if (!g) return;
    const dz = e.target.closest('[data-detail]'); // nút kính lúp trên lá: chỉ xem, không đánh
    if (dz) { openDetail(dz.dataset.detail); return; }
    const h = e.target.closest('[data-hand]');
    if (h) {
      const c = g.p.hand.find(x => x.uid === +h.dataset.hand); if (!c) return;
      if (g.turn !== g.p || uiBusy || g.over) { toast('Chưa tới lượt của bạn.'); return; }
      openPop(h, c); return;
    }
    if (!e.target.closest('#pop')) hidePop();
    const t = e.target.closest('[data-tox]');
    if (t) {
      const tox = g.p.toxins.find(x => x.uid === +t.dataset.tox); if (!tox) return;
      if (!tox.fee) { toast(`${tox.card.def.name}: ${B.toxLife(tox)}.`); return; }
      if (g.turn !== g.p || uiBusy) { toast('Chỉ gỡ được trong lượt của bạn.'); return; }
      act(async () => {
        const v = await B.H.choose(`Gỡ ${tox.card.def.name}?`, [{ label: `Trả ${tox.fee} AP để gỡ`, sub: B.toxRule(tox), value: 1, disabled: g.p.ap < tox.fee }]);
        if (v) await doFee(tox);
      });
      return;
    }
    const gr = e.target.closest('[data-grave]');
    if (gr) {
      const s = g[gr.dataset.grave];
      openModal(`<h3 id="m-title">Mộ bài ${online ? `của ${s === g.p ? 'bạn' : esc(s.label)}` : pvp ?`của ${esc(s.label)}` : s === g.p ? 'của bạn' : 'của AI'} (${s.grave.length})</h3>
        <div class="pick-grid">${s.grave.map(c => `<span class="pick" data-zoom="card:${c.code}"><img src="images/${esc(c.def.image)}" alt="${esc(c.def.name)}"></span>`).join('') || '<p>Trống.</p>'}</div>
        <div class="m-actions"><button class="btn btn-primary" data-close data-autofocus>Đóng</button></div>`);
      mbox.querySelector('[data-close]').addEventListener('click', closeModal);
    }
  });
  document.addEventListener('keydown', e => {
    if ((e.key === 'i' || e.key === 'I') && !e.ctrlKey && !e.metaKey && !e.altKey && modal.hidden) {
      const el = document.activeElement && document.activeElement.closest && document.activeElement.closest('#stage [data-zoom]');
      if (el) { e.preventDefault(); openDetail(el.dataset.zoom); }
      return;
    }
    if (e.key !== 'Escape') return;
    if (detailOpen) { detailOpen = false; closeModal(); return; }
    if (!pop.hidden) { hidePop(); return; }
  });
  $('#btn-end').addEventListener('click', () => doEnd(false));
  $('#btn-active').addEventListener('click', () => doActive());
  $('#btn-quit').addEventListener('click', () => {
    if (online) { onlineQuit(); return; }
    const g = G();
    const back = () => leave(backURL());
    if (!g || g.over) return back();
    const box = openModal(`<h3 id="m-title">Rời trận?</h3><p>${pvp ? 'Trận Đấu 2 Người sẽ bị hủy (trận giao hữu — không ảnh hưởng tiến độ).' : `Trận đấu hiện tại sẽ bị tính là thua và không nhận thưởng.${arena ? ` Đấu trường: <b>−${C.ARENA.lossPts} điểm Rank</b> và mất chuỗi thắng.` : ''}`}</p>
      <div class="m-actions"><button class="btn btn-ghost" data-autofocus id="q-no">Ở lại</button><button class="btn btn-danger" id="q-yes">Rời trận</button></div>`);
    box.querySelector('#q-no').addEventListener('click', closeModal);
    box.querySelector('#q-yes').addEventListener('click', () => {
      if (arena && !g.over) { g.over = true; S.arenaResult(false, arena.diff); }
      back();
    });
  });

  /* ---------- Kết thúc & trả thưởng ---------- */
  /* Bảng tổng kết Rank (Đấu trường) trên màn hình Thắng/Thua. */
  function rankSummaryHTML(ar) {
    const R = C.ARENA.RANKS, rk = R[ar.rankAfter], next = R[ar.rankAfter + 1];
    const pct = next ? Math.min(100, (ar.after - rk.min) / (next.min - rk.min) * 100) : 100;
    const sign = ar.delta > 0 ? '+' : '';
    return `<div class="rank-sum" style="--rc:${rk.color}">
        <div class="rs-badge"><b>${rk.glyph}</b></div>
        <div class="rs-main">
          <div class="rs-top"><span class="rs-name">${esc(rk.name)}</span><span class="rs-delta ${ar.delta > 0 ? 'up' : ar.delta < 0 ? 'down' : ''}">${sign}${ar.delta} điểm</span></div>
          <div class="rs-bar"><i style="width:${pct}%"></i></div>
          <div class="rs-foot"><span>${ar.before} → <b>${ar.after}</b> điểm Rank</span><span>${next ? `Còn ${next.min - ar.after} điểm lên ${esc(next.name)}` : 'Bậc Rank tối thượng'}</span></div>
          <div class="rs-streak ${ar.streakBonus ? 'hot' : ''}">${ar.win ? `🔥 Chuỗi thắng: <b>${ar.streak}</b>${ar.streakBonus ? ` — thưởng chuỗi +${C.ARENA.streakPts} điểm, +${Math.round(C.ARENA.streakAtp * 100)}% Xu ATP` : ar.streak < C.ARENA.streakAt ? ` · thắng thêm ${C.ARENA.streakAt - ar.streak} trận để kích hoạt thưởng chuỗi` : ''}` : 'Chuỗi thắng đã bị ngắt — về 0'}</div>
        </div>
      </div>
      ${ar.rankUps.map(u => `<div class="rank-up">${icon('i-trophy')}<span>THĂNG HẠNG: <b>${esc(u.name)}</b></span><em>${icon('i-nad')}+${u.nad} NAD+</em></div>`).join('')}`;
  }

  B.H.end = res => {
    if (res.online) return concludeOnline(res.outcome, 'hp', res);
    if (res.pvp) return showPvpResult(res);
    const out = { station: station ? station.n : 0, arena: arena ? arena.diff : '', win: res.win, at: Date.now() };
    const chips = [];
    let sub = '', extra = '';
    if (arena) {
      const ar = S.arenaResult(res.win, arena.diff);
      sub = res.win ? `Hạ gục ${aiLabel(G().a)} (${G().a.cell.name}) ở Lượt ${res.round}, còn ${res.hp}/${res.hpMax} HP.`
        : `Tế bào của bạn sụp đổ ở Lượt ${res.round}. ${aiLabel(G().a)} còn ${res.aiHp}/${res.aiHpMax} HP.`;
      if (res.win) {
        chips.push(`<span>${icon('i-atp')}+${ar.atp} Xu ATP${ar.atpStreak ? ` <small>(+${ar.atpStreak} chuỗi thắng)</small>` : ''}${ar.atpVip ? ` <small>(+${ar.atpVip} VIP)</small>` : ''}</span>`, `<span>${icon('i-star')}+${ar.exp} EXP</span>`);
        if (ar.nad) chips.push(`<span>${icon('i-nad')}+${ar.nad} Tinh thể NAD+</span>`);
        if (ar.levelUps) { chips.push(`<span class="lv">${icon('i-trophy')}Lên Cấp ${S.get().level}!</span>`); setTimeout(() => SND('vipup'), 2400); }
      }
      if (ar.rankUps.length) setTimeout(() => SND('celebrate'), 1600);
      Object.assign(out, { atp: ar.atp, exp: ar.exp, nad: ar.nad, pts: ar.after, delta: ar.delta });
      extra = rankSummaryHTML(ar);
      out.text = sub;
      try { localStorage.setItem(RESULT_KEY, JSON.stringify(out)); } catch { /* bỏ qua */ }
      cloudSave();
      return showResult(res, sub, chips, extra);
    }
    if (res.win) {
      sub = `Hạ gục AI ${G().a.cell.name} ở Lượt ${res.round}, còn ${res.hp}/${res.hpMax} HP.`;
      const before = S.get().level;
      let r;
      if (station) {
        const first = S.winStation(station.n);
        r = { atp: station.reward.atp, exp: station.reward.exp };
        if (first && station.reward.nad) r.nad = station.reward.nad;
        if (first && station.reward.cardPool) { const c = S.randomCard(station.reward.cardPool); if (c) r.cards = [c.code]; }
        out.first = first;
        out.unlocked = first && station.n < C.STATIONS.length ? station.n + 1 : null;
      } else { r = { atp: 100, exp: 30 }; S.recordWin(); }
      // Đặc quyền: VIP 1+ (+10% ATP), VIP 3+ / Thẻ Tháng (+20% EXP mỗi loại)
      const bonus = S.battleBonus();
      const atpExtra = Math.round(r.atp * bonus.atp), expExtra = Math.round(r.exp * bonus.exp);
      r.atp += atpExtra; r.exp += expExtra;
      const got = S.reward(r);
      Object.assign(out, { atp: r.atp, exp: r.exp, nad: r.nad || 0, card: got.cards[0] ? got.cards[0].name : '' });
      chips.push(`<span>${icon('i-atp')}+${r.atp} Xu ATP${atpExtra ? ` <small>(+${atpExtra} VIP)</small>` : ''}</span>`, `<span>${icon('i-star')}+${r.exp} EXP${expExtra ? ` <small>(+${expExtra} đặc quyền)</small>` : ''}</span>`);
      if (station && station.reward.title && out.first) { S.grantTitle(station.reward.title); chips.push(`<span class="lv">${icon('i-trophy')}Danh hiệu: ${esc(station.reward.title)}</span>`); }
      if (r.nad) chips.push(`<span>${icon('i-nad')}+${r.nad} Tinh thể NAD+</span>`);
      if (got.cards[0]) chips.push(`<span>${icon('i-card')}Thẻ mới: ${esc(got.cards[0].name)}</span>`);
      const after = S.get().level;
      if (after > before) { chips.push(`<span class="lv">${icon('i-trophy')}Lên Cấp ${after}!</span>`); setTimeout(() => SND('vipup'), 2400); }
      if (out.unlocked) chips.push(`<span class="lv">${icon('i-flag')}Mở khóa Trạm ${out.unlocked}</span>`);
      if (station && !out.first) sub += ' Đã chinh phục trước đó: NAD+ và thẻ chỉ trao ở lần thắng đầu.';
    } else {
      sub = `Tế bào của bạn sụp đổ ở Lượt ${res.round}. AI còn ${res.aiHp}/${res.aiHpMax} HP. Mẹo: dựng Khiên trước Lượt 4, giữ Enzyme khắc chế Boss trên tay.`;
    }
    out.text = sub;
    try { localStorage.setItem(RESULT_KEY, JSON.stringify(out)); } catch { /* bỏ qua */ }
    cloudSave(); // kết thúc trận → lưu đám mây ngay, không đợi debounce
    showResult(res, sub, chips, extra);
  };
  /* Kết quả Đấu 2 Người: trận giao hữu, không thưởng, không ghi Rank. */
  function showPvpResult(res) {
    cover.hidden = true; cover.innerHTML = ''; document.body.classList.remove('passing', 'critical');
    if (window.MET4Audio) { window.MET4Audio.setTension(false); window.MET4Audio.setCritical(false); window.MET4Audio.play('victory'); }
    const w = res.winner ? res.sides[res.winner - 1] : null;
    const box = openModal(`<div class="result win pvp-result">
        ${icon(w ? 'i-trophy' : 'i-shield', 'ic r-ic')}
        <h2 id="m-title">${w ? `${esc(w.label).toUpperCase()} THẮNG!` : 'HÒA!'}</h2>
        <p>Đấu 2 Người · Cùng máy — kết thúc ở Lượt ${res.round}.</p>
        <div class="pvp-sides">${res.sides.map((s, i) => `<div class="${res.winner === i + 1 ? 'won' : res.winner ? 'lost' : ''}">
          <small>NGƯỜI CHƠI ${i + 1}</small><b>${esc(s.label)}</b><span>${esc(s.cell)}</span><em>${s.hp}/${s.hpMax} HP</em></div>`).join('<span class="vs">VS</span>')}</div>
        <p style="color:var(--text-3)">Trận giao hữu — không tính điểm Rank và không nhận thưởng.</p>
        <div class="m-actions"><button class="btn btn-ghost" id="r-back">Về Đấu trường</button><button class="btn btn-primary" id="r-again" data-autofocus>Tái đấu</button></div>
      </div>`);
    box.querySelector('#r-back').addEventListener('click', () => leave(backURL()));
    box.querySelector('#r-again').addEventListener('click', () => leave());
  }
  function showResult(res, sub, chips, extra) {
    document.body.classList.remove('critical');
    if (window.MET4Audio) { window.MET4Audio.setTension(false); window.MET4Audio.setCritical(false); if (res.win) window.MET4Audio.play('victory'); else window.MET4Audio.sfx('lose'); }
    const head = station ? `Trạm ${station.n} · ${esc(station.name)}<br>` : arena ? `Đấu trường Leo Rank · Đối thủ ${esc(C.ARENA.DIFF[arena.diff].label)}<br>` : '';
    const box = openModal(`<div class="result ${res.win ? 'win' : 'lose'}">
        ${icon(res.win ? 'i-trophy' : 'i-skull', 'ic r-ic')}
        <h2 id="m-title">${res.win ? 'CHIẾN THẮNG!' : 'THẤT BẠI'}</h2>
        <p>${head}${esc(sub)}</p>
        ${extra || ''}
        ${chips.length ? `<div class="rw">${chips.join('')}</div>` : ''}
        <div class="m-actions"><button class="btn btn-ghost" id="r-back">${station ? 'Về Bản đồ' : arena ? 'Về Đấu trường' : 'Về Sảnh'}</button><button class="btn btn-primary" id="r-again" data-autofocus>${arena ? 'Đấu tiếp' : 'Đấu lại'}</button></div>
      </div>`);
    box.querySelector('#r-back').addEventListener('click', () => leave(backURL()));
    // Đấu trường: đối thủ đã được làm mới sau trận → "Đấu tiếp" gặp đối thủ mới cùng độ khó
    box.querySelector('#r-again').addEventListener('click', () => leave());
  }

  /* =====================================================================
     SOLO 1v1 ONLINE · battle.html?mode=pvp&room=MÃ&role=host|guest
     Lockstep: hai máy chạy cùng engine với cùng hạt giống; chỉ gửi HÀNH ĐỘNG qua Realtime Broadcast (js/pvp.js):
       play {uid, over} · fee {uid} · active · end {fp, auto} · choose {v} · cards {uids} · surrender
     Máy nhận tái hiện lại đúng hành động đó (kèm hoạt ảnh Hologram) ở bên đối thủ (nửa trên).
     Presence: đối thủ rời kênh quá PVP_ONLINE.leaveSec giây → xử thắng. Đồng hồ turnSec giây/lượt, hết giờ tự kết thúc lượt.
     ===================================================================== */
  const PO = C.PVP_ONLINE;
  const ENTER_KEY = 'met4.pvp.entered'; // sessionStorage: id phòng đã vào sân — tải lại giữa trận = rời trận
  let startGate = null;
  let chain = new Promise(r => { startGate = r; }); // hàng đợi tuần tự cho mọi hành động (mở khi trận bắt đầu)
  const enqueue = fn => (chain = chain.then(fn).catch(err => { console.error(err); }));
  const inbox = [], waiters = [];
  function inboxPush(t, d) {
    const w = waiters.findIndex(x => x.t === t);
    if (w >= 0) waiters.splice(w, 1)[0].res(d); else inbox.push({ t, d });
  }
  /* Engine chờ lựa chọn của đối thủ (hộp chọn hình thái, bỏ bài khi đầy tay). */
  function recv(t) {
    const i = inbox.findIndex(x => x.t === t);
    if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0].d);
    if (!online || online.finished) return Promise.resolve(null);
    return new Promise(res => waiters.push({ t, res }));
  }

  /* ----- Hành động của người chơi trên máy này (Online: kiểm tra → gửi → chạy, theo đúng thứ tự hàng đợi) ----- */
  const myTurnNow = () => { const g = G(); return g && !g.over && g.turn === g.p && !(online && online.finished); };
  /* over = Quá tải. Online: gói "play" {uid, over} — máy kia gọi playCard với cùng cờ nên trừ AP, ×1,5 sát thương,
     cờ 1 lần/lượt (f.overUsed, nằm trong fingerprint) và hoạt ảnh Hologram Quá tải chạy y hệt ở cả hai máy. */
  function doPlay(c, over = false) {
    const g = G();
    over = !!over && !B.overBlock(g.p, c);
    if (!online) { act(() => B.playCard(g.p, c, { over })); return; }
    act(() => enqueue(async () => {
      if (!myTurnNow() || !g.p.hand.includes(c) || B.playBlock(g.p, c)) return;
      if (over && B.overBlock(g.p, c)) over = false; // trạng thái đổi trong lúc chờ hàng đợi → đánh thường
      online.link.send('play', { uid: c.uid, over });
      await B.playCard(g.p, c, { over });
    }));
  }
  async function doFee(tox) {
    const g = G();
    if (!online) { B.payFee(g.p, tox); return; }
    await enqueue(async () => {
      if (!myTurnNow() || !g.p.toxins.includes(tox) || !tox.fee || g.p.ap < tox.fee) return;
      online.link.send('fee', { uid: tox.uid });
      B.payFee(g.p, tox);
    });
  }
  function doActive() {
    const g = G();
    if (!online) { act(() => B.useActive(g.p)); return; }
    act(() => enqueue(async () => {
      if (!myTurnNow() || !B.canActive(g.p)) return;
      online.link.send('active');
      await B.useActive(g.p);
    }));
  }
  const endTask = auto => async () => {
    if (!myTurnNow()) return;
    online.link.send('end', { fp: B.fingerprint(), auto: !!auto });
    await B.endTurn(G().p);
  };
  function doEnd() {
    if (!online) { act(() => B.endPlayerTurn()); return; }
    act(() => enqueue(endTask(false)));
  }
  /* Hết giờ: đóng mọi hộp chọn đang mở (engine nhận "không chọn") rồi kết thúc lượt sau hành động đang dở. */
  function forceEnd() {
    if (!online || online.timedOut) return;
    online.timedOut = true;
    toast(`Hết ${PO.turnSec} giây — tự động kết thúc lượt.`);
    hidePop(); hideZoom(); detailOpen = false;
    dismissModal();
    enqueue(endTask(true)).then(render);
  }

  /* ----- Gói của đối thủ ----- */
  let desynced = false;
  function desync(why) {
    console.warn('[MET4 PvP] lệch đồng bộ:', why);
    if (desynced) return;
    desynced = true;
    B.H.log(`⚠ Lệch đồng bộ giữa hai máy (${esc(why)}). Trận vẫn tiếp tục; nếu bàn đấu hiển thị bất thường, hãy đầu hàng và tạo phòng mới.`, 'bad');
    toast('Cảnh báo: hai máy lệch đồng bộ.');
  }
  function onMessage(t, d) {
    if (!online || online.finished) return;
    if (t === 'choose' || t === 'cards') { inboxPush(t, d); return; }
    if (t === 'surrender') { concludeOnline('win', 'surrender-opp'); return; }
    enqueue(() => applyRemote(t, d || {}));
  }
  async function applyRemote(t, d) {
    const g = G(); if (!g || g.over || !online || online.finished) return;
    const s = g.a;
    if (g.turn !== s) { desync(`nhận "${t}" ngoài lượt đối thủ`); return; }
    if (t === 'play') {
      const c = s.hand.find(x => x.uid === d.uid);
      if (!c) { desync('không thấy lá bài đối thủ vừa đánh'); return; }
      if (d.over && B.overBlock(s, c)) desync('đối thủ bật Quá tải nhưng máy này thấy không hợp lệ');
      const ok = await B.playCard(s, c, { over: !!d.over });
      if (!ok) desync('lá bài đối thủ vừa đánh bị từ chối trên máy này');
    } else if (t === 'fee') {
      const tox = s.toxins.find(x => x.uid === d.uid);
      if (!tox) { desync('không thấy thẻ độc đối thủ vừa gỡ'); return; }
      await B.H.flash(tox.card, s, `${s.label} trả ${tox.fee} AP gỡ ${tox.card.def.name}`);
      B.payFee(s, tox);
      await B.H.flashEnd();
    } else if (t === 'active') {
      await B.useActive(s);
    } else if (t === 'end') {
      if (d.fp && d.fp !== B.fingerprint()) desync('trạng thái bàn đấu khác nhau lúc kết thúc lượt');
      if (d.auto) B.H.log(`${esc(s.label)} hết ${PO.turnSec} giây — tự động kết thúc lượt.`, 'sys');
      await B.endTurn(s);
    }
    render();
  }
  function onControl(t) {
    if (!online || online.finished) return;
    if (t === 'MATCH_READY' && online.role === 'guest') { online.link.control('ACK'); beginMatch(); }
    else if (t === 'ACK' && online.role === 'host') beginMatch();
    else if (t === 'NUDGE') {
      // Máy kia thấy lượt của mình đã quá giờ (tab nền bị trình duyệt hãm đồng hồ) → tự kiểm tra lại ngay
      const g = G();
      if (g && !g.over && g.turn === g.p && online.turnOf === g.p && Date.now() >= online.deadline - 1000) forceEnd();
    }
  }
  function onPresence(here) {
    online.oppHere = here;
    if (!online.started) { if (here && online.role === 'host') sendReady(); connectStatus(); return; }
    if (here) { clearTimeout(online.leaveTimer); online.leaveTimer = null; }
    else if (online.net === 'online' && !online.leaveTimer && !online.finished) {
      online.leaveAt = Date.now() + PO.leaveSec * 1000;
      online.leaveTimer = setTimeout(() => {
        online.leaveTimer = null;
        if (!online.oppHere && online.net === 'online') concludeOnline('win', 'leave');
      }, PO.leaveSec * 1000);
    }
    netBar();
  }
  function onStatus(st) {
    const was = online.net;
    online.net = st;
    if (st !== 'online') { clearTimeout(online.leaveTimer); online.leaveTimer = null; }
    else if (was === 'offline' && online.started && !online.finished) {
      // Vừa nối lại: trong lúc mất mạng, đối thủ có thể đã được máy chủ xử thắng
      window.MET4PvP.roomStatus(online.room.id).then(r => {
        if (r && r.status === 'finished' && !online.finished) concludeOnline(r.winner_id === online.me.id ? 'win' : r.winner_id ? 'lose' : 'draw', 'server');
      });
      if (!online.oppHere) onPresence(false);
    }
    if (!online.started) connectStatus();
    netBar();
  }
  function sendReady() {
    if (online.readyLoop) return;
    const tick = () => {
      if (online.started || online.finished) { clearInterval(online.readyLoop); online.readyLoop = null; return; }
      if (online.oppHere) online.link.control('MATCH_READY');
    };
    tick();
    online.readyLoop = setInterval(tick, 1500);
  }

  /* ----- Đồng hồ lượt + thanh trạng thái mạng ----- */
  function onlineTick() {
    if (!online || !online.started) return;
    const g = G(); if (!g) return;
    const total = PO.turnSec * 1000, left = online.deadline - Date.now(), sec = Math.max(0, Math.ceil(left / 1000));
    const tt = document.querySelector('#turn-banner .tt');
    if (tt) {
      tt.classList.toggle('low', sec <= 10);
      tt.querySelector('i').style.width = Math.max(0, Math.min(100, left / total * 100)) + '%';
      tt.querySelector('.tt-sec').textContent = `${sec}s`;
    }
    netBar();
    if (g.over || online.finished || !g.turn || online.turnOf !== g.turn) return; // lượt mới chưa bấm giờ (turnStart chạy sau lần vẽ đầu)
    if (g.turn === g.p) {
      if (left <= 0) forceEnd();
      else if (sec <= 5 && sec !== online.beep) { online.beep = sec; SND('click'); }
    } else if (g.turn === g.a && online.net === 'online') {
      // Đối thủ quá giờ mà chưa có gói kết thúc lượt → nhắc máy họ; quá lâu nữa → xử thắng vì treo trận
      if (left < -8000 && online.nudged === 0) { online.nudged = 1; online.link.control('NUDGE'); }
      else if (left < -30000 && online.nudged === 1) { online.nudged = 2; online.link.control('NUDGE'); }
      else if (left < -60000 && online.nudged === 2) concludeOnline('win', 'afk');
    }
  }
  B.H.turnStart = s => {
    if (!online) return;
    online.deadline = Date.now() + PO.turnSec * 1000; online.turnOf = s;
    online.timedOut = false; online.nudged = 0; online.beep = 0;
    if (s === G().p) { SND('flip'); toast(`Tới lượt bạn — ${PO.turnSec} giây!`); }
  };
  function netBar() {
    const el = $('#net-bar'); if (!el || !online) return;
    let msg = '';
    if (online.started && !online.finished) {
      if (online.net !== 'online') msg = 'Mất kết nối máy chủ — đang nối lại…';
      else if (!online.oppHere) msg = online.leaveTimer
        ? `${online.opp.name} mất kết nối — xử thắng sau ${Math.max(0, Math.ceil((online.leaveAt - Date.now()) / 1000))} giây`
        : `${online.opp.name} mất kết nối…`;
    }
    el.hidden = !msg;
    if (msg && el.textContent !== msg) el.textContent = msg;
  }

  /* ----- Màn kết nối trước trận ----- */
  const avatarImg = code => {
    const c = CELL_BY[code], slug = c.image.replace(/^cell_/, '').replace(/\.(jpe?g|png)$/i, '');
    return `<img src="images/avatar_${esc(slug)}.png" alt="${esc(c.name)}" onerror="this.onerror=null;this.src='images/${esc(c.image)}'">`;
  };
  function showConnect(title) {
    const sd = online.sides;
    cover.style.setProperty('--pc', '#3de6ff');
    cover.innerHTML = `<div class="pc-grid" aria-hidden="true"></div><div class="pc-scan" aria-hidden="true"></div>
      <div class="pc-card oc-card" role="dialog" aria-modal="true" aria-labelledby="pc-title">
        <span class="pc-corner tl"></span><span class="pc-corner tr"></span><span class="pc-corner bl"></span><span class="pc-corner br"></span>
        <small class="pc-eyebrow">SOLO 1V1 ONLINE · PHÒNG ${esc(online.code)}</small>
        ${sd ? `<div class="oc-vs">
          <div class="oc-p me">${avatarImg((online.role === 'host' ? sd.host : sd.guest).cell)}<b>${esc(online.me.name)}</b><small>Bạn · ${esc(CELL_BY[(online.role === 'host' ? sd.host : sd.guest).cell].name)}</small></div>
          <span class="oc-x">VS</span>
          <div class="oc-p op">${avatarImg((online.role === 'host' ? sd.guest : sd.host).cell)}<b>${esc(online.opp.name)}</b><small>${esc(CELL_BY[(online.role === 'host' ? sd.guest : sd.host).cell].name)}</small></div>
        </div>` : '<div class="oc-spin" aria-hidden="true"></div>'}
        <h2 id="pc-title">${esc(title)}</h2>
        <p class="pc-hint" id="oc-status" aria-live="polite"></p>
        <button class="btn btn-ghost" type="button" id="oc-leave">${icon('i-back')} Hủy &amp; về Đấu trường</button>
      </div>`;
    showCover();
    cover.querySelector('#oc-leave').addEventListener('click', () => {
      const go = () => leave(backURL());
      if (online.room && !online.started) window.MET4PvP.abortRoom(online.room.id).finally(go); else go();
    });
    connectStatus();
  }
  function connectStatus() {
    const el = cover.querySelector('#oc-status'); if (!el || !online) return;
    el.textContent = online.net === 'offline' ? 'Mất kết nối máy chủ — đang thử lại…'
      : online.oppHere ? `${online.opp.name} đã vào sân — đang đồng bộ trận đấu…`
      : online.room ? `Đang chờ ${online.opp.name} vào sân… (tự hủy sau 60 giây)` : 'Đang tải thông tin phòng…';
  }
  function hideConnect() { cover.hidden = true; cover.innerHTML = ''; document.body.classList.remove('passing'); }
  function failOnline(msg, title = 'Không thể vào trận Online') {
    if (online) { online.finished = true; if (online.link) online.link.close(); clearTimeout(online.connectTimer); clearInterval(online.readyLoop); }
    hideConnect();
    const box = openModal(`<h3 id="m-title">${esc(title)}</h3><p>${esc(msg)}</p>
      <div class="m-actions"><button class="btn btn-ghost" id="of-home">Về Sảnh chờ</button><button class="btn btn-primary" id="of-arena" data-autofocus>Về Đấu trường Online</button></div>`);
    box.querySelector('#of-home').addEventListener('click', () => leave('index.html'));
    box.querySelector('#of-arena').addEventListener('click', () => leave('index.html#arena-online'));
  }
  async function connectTimeout() {
    if (!online || online.started || online.finished) return;
    const r = await window.MET4PvP.roomStatus(online.room.id);
    if (online.started || online.finished) return;
    if (r && r.status === 'cancelled') return failOnline('Phòng đã bị hủy.');
    window.MET4PvP.abortRoom(online.room.id);
    failOnline(`${online.opp.name} không vào sân sau 60 giây — phòng đã được hủy. Hãy tạo phòng mới.`, 'Đối thủ chưa vào sân');
  }

  /* ----- Bắt đầu trận (cả hai đã có mặt trên kênh) ----- */
  async function beginMatch() {
    if (online.started || online.finished) return;
    online.started = true;
    clearTimeout(online.connectTimer);
    try { sessionStorage.setItem(ENTER_KEY, online.room.id); } catch { /* bỏ qua */ }
    hideConnect();
    SND('warn');
    const { host, guest } = online.sides;
    const intro = { head: `SOLO 1V1 ONLINE · PHÒNG ${online.code}`, name: `${host.name} VS ${guest.name}`,
      desc: `Đấu trực tuyến thời gian thực. Chủ phòng ${host.name} đi trước; mỗi lượt ${PO.turnSec} giây, hết giờ tự kết thúc lượt. Boss Môi trường xoay vòng giáng đòn lên cả hai bên mỗi 4 lượt.`,
      color: '#3de6ff', foot: 'Bấm để bắt đầu' };
    await showRules(intro, [`${host.name}: ${CELL_BY[host.cell].name}`, `${guest.name}: ${CELL_BY[guest.cell].name}`, `${PO.turnSec} giây / lượt`, 'Boss mỗi 4 lượt']);
    if (online.finished) return;
    online.cfg.net = { send: (t, d) => online.link.send(t, d), recv };
    online.tick = setInterval(onlineTick, 250);
    await B.start(online.cfg);
    startGate();
    render();
  }

  /* ----- Đầu hàng / rời trận ----- */
  function onlineQuit() {
    if (online.finished) { leave(backURL()); return; }
    if (!online.started) { const go = () => leave(backURL()); if (online.room) window.MET4PvP.abortRoom(online.room.id).finally(go); else go(); return; }
    const box = openModal(`<h3 id="m-title">Đầu hàng?</h3><p>Trận Solo 1v1 Online kết thúc ngay và <b>${esc(online.opp.name)}</b> được xử thắng. Đầu hàng không nhận thưởng an ủi.</p>
      <div class="m-actions"><button class="btn btn-ghost" data-autofocus id="q-no">Tiếp tục đấu</button><button class="btn btn-danger" id="q-yes">${icon('i-flag')} Đầu hàng</button></div>`);
    box.querySelector('#q-no').addEventListener('click', closeModal);
    box.querySelector('#q-yes').addEventListener('click', () => {
      closeModal();
      if (online.finished) return;
      online.link.send('surrender');
      concludeOnline('lose', 'surrender-me');
    });
  }

  /* ----- Kết thúc: chốt lên pvp_rooms → thưởng → Cloud Save → màn kết quả ----- */
  async function concludeOnline(outcome, reason, res) {
    if (!online || online.finished) return;
    online.finished = true;
    B.halt();
    clearInterval(online.tick); clearInterval(online.readyLoop); clearTimeout(online.leaveTimer); clearTimeout(online.connectTimer);
    waiters.splice(0).forEach(w => w.res(null));
    try { sessionStorage.removeItem(ENTER_KEY); } catch { /* bỏ qua */ }
    hidePop(); hideZoom(); clearHolo(); dismissModal(); hideConnect(); detailOpen = false;
    const wl = $('#wait-lock'); if (wl) wl.hidden = true;
    netBar(); render();
    openModal(`<div class="result ol-sync"><div class="oc-spin" aria-hidden="true"></div><h3 id="m-title">Đang chốt kết quả…</h3><p>Ghi kết quả trận lên máy chủ và lưu tiến trình lên đám mây.</p></div>`);
    const winnerId = outcome === 'win' ? online.me.id : outcome === 'lose' ? online.opp.id : null;
    const row = await Promise.race([window.MET4PvP.finishRoom(online.room.id, winnerId), new Promise(r => setTimeout(() => r(null), 6000))]);
    let final = outcome, overridden = false;
    if (row && row.status === 'finished') {
      const f = row.winner_id === online.me.id ? 'win' : row.winner_id === online.opp.id ? 'lose' : 'draw';
      if (f !== final) { final = f; overridden = true; }
    }
    const rw = S.pvpOnlineResult(online.room.id, final, { noReward: reason === 'surrender-me' });
    const saved = await cloudSave(5000);
    setTimeout(() => online.link.close(), 2500); // để gói "đầu hàng" kịp tới máy đối thủ
    showOnlineResult(final, reason, rw, { overridden, saved });
  }
  function showOnlineResult(final, reason, rw, info) {
    document.body.classList.remove('critical', 'passing');
    if (window.MET4Audio) { window.MET4Audio.setTension(false); window.MET4Audio.setCritical(false); if (final === 'win') window.MET4Audio.play('victory'); else if (final === 'lose') window.MET4Audio.sfx('lose'); }
    const g = G(), opp = online.opp.name, round = g ? g.round : 1;
    const hpLine = () => (final === 'win' ? `Hạ gục ${opp} ở Lượt ${round}, còn ${g.p.hp}/${g.p.hpMax} HP.`
      : final === 'lose' ? `Tế bào của bạn sụp đổ ở Lượt ${round}. ${opp} còn ${g.a.hp}/${g.a.hpMax} HP.` : `Cả hai Tế bào cùng sụp đổ ở Lượt ${round}.`);
    let sub = ({
      hp: g ? hpLine() : '', 'surrender-me': 'Bạn đã đầu hàng.', 'surrender-opp': `${opp} đã đầu hàng.`,
      leave: `${opp} mất kết nối quá ${PO.leaveSec} giây — bạn được xử thắng.`, afk: `${opp} không phản hồi quá lâu — bạn được xử thắng.`,
      server: 'Máy chủ đã chốt kết quả trong lúc bạn mất kết nối.',
    })[reason] || '';
    if (info.overridden) sub += ' Máy chủ ghi nhận kết quả do máy đối thủ chốt trước.';
    const chips = [];
    if (rw.dup) chips.push(`<span>${icon('i-check')}Trận này đã được tính thưởng trước đó</span>`);
    else if (rw.capped) chips.push(`<span>${icon('i-lock')}Đã đủ ${PO.dailyCap} trận có thưởng hôm nay</span>`);
    else if (rw.atp || rw.exp) {
      chips.push(`<span>${icon('i-atp')}+${rw.atp} Xu ATP</span>`, `<span>${icon('i-star')}+${rw.exp} EXP</span>`);
      if (rw.levelUps) { chips.push(`<span class="lv">${icon('i-trophy')}Lên Cấp ${S.get().level}!</span>`); setTimeout(() => SND('vipup'), 2400); }
    }
    const po = S.get().pvpOnline;
    const box = openModal(`<div class="result ${final === 'win' ? 'win' : final === 'lose' ? 'lose' : 'win pvp-result'}">
        ${icon(final === 'win' ? 'i-trophy' : final === 'lose' ? 'i-skull' : 'i-shield', 'ic r-ic')}
        <h2 id="m-title">${final === 'win' ? 'CHIẾN THẮNG!' : final === 'lose' ? 'THẤT BẠI' : 'HÒA!'}</h2>
        <p>Solo 1v1 Online · Phòng ${esc(online.code)} · ${esc(online.me.name)} vs ${esc(opp)}<br>${esc(sub)}</p>
        ${chips.length ? `<div class="rw">${chips.join('')}</div>` : ''}
        <p class="ol-rec">Thành tích Online: <b>${po.wins}</b> thắng · <b>${po.losses}</b> thua · <b>${po.draws}</b> hòa${rw.dup ? '' : ` · còn ${rw.left} trận có thưởng hôm nay`}</p>
        <p class="ol-save ${info.saved ? 'ok' : ''}">${icon(info.saved ? 'i-check' : 'i-lock')}${info.saved ? 'Đã lưu tiến trình lên đám mây.' : 'Chưa lưu được lên đám mây — Sảnh sẽ tự thử lại.'}</p>
        <div class="m-actions"><button class="btn btn-ghost" id="r-arena">Đấu trường Online</button><button class="btn btn-primary" id="r-home" data-autofocus>Về Sảnh chờ</button></div>
      </div>`);
    box.querySelector('#r-home').addEventListener('click', () => leave('index.html'));
    box.querySelector('#r-arena').addEventListener('click', () => leave('index.html#arena-online'));
  }

  /* ----- Khởi tạo chế độ Online ----- */
  const hashStr = str => { let h = 2166136261; for (const ch of String(str)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  /* Dựng 1 bên từ meta phòng — hai máy chạy CÙNG hàm này trên CÙNG dữ liệu → cùng bộ bài. */
  function onlineSide(meta, name) {
    const m = meta && typeof meta === 'object' ? meta : {};
    const cell = CELL_BY[m.cell] ? m.cell : 'M4-TB01';
    let deck = Array.isArray(m.deck) ? m.deck.filter(c => BY[c] && S.deckable(BY[c])).slice(0, S.DECK_MAX) : [];
    if (deck.length < S.DECK_MIN) deck = B.expand(B.AI_DECKS[cell]);
    return { name: String(name || 'Đặc vụ').slice(0, 20), cell, deck };
  }
  async function initOnline(qs) {
    mode = 'online';
    document.body.classList.add('mode-online');
    const code = String(qs.get('room') || '').replace(/\D/g, '').slice(0, 4);
    online = { code, started: false, finished: false, net: 'connecting', oppHere: false, nudged: 0, deadline: 0, timedOut: false, opp: { name: 'đối thủ' }, me: {} };
    $('#btn-quit').innerHTML = `${icon('i-flag')} Đầu hàng`;
    if (!window.MET4PvP) return failOnline('Thiếu mô-đun đấu Online (js/pvp.js).');
    if (!/^\d{4}$/.test(code)) return failOnline('Mã phòng không hợp lệ.');
    showConnect('Đang tải phòng đấu…');
    try { if (window.MET4Cloud) await window.MET4Cloud.ready; } catch { /* bỏ qua */ }
    const r = await window.MET4PvP.loadRoom(code);
    if (r.error) return failOnline(r.error);
    const room = r.room, uid = window.MET4Cloud.userId();
    const role = room.host_id === uid ? 'host' : 'guest';
    if (qs.get('role') && qs.get('role') !== role) console.warn('[MET4 PvP] role trên URL không khớp — dùng vai trò theo phòng:', role);
    const host = onlineSide(room.host_meta, room.host_name), guest = onlineSide(room.guest_meta, room.guest_name);
    if (host.name === guest.name) guest.name += ' (2)';
    Object.assign(online, {
      room, role, sides: { host, guest },
      me: role === 'host' ? { id: room.host_id, name: host.name } : { id: room.guest_id, name: guest.name },
      opp: role === 'host' ? { id: room.guest_id, name: guest.name } : { id: room.host_id, name: host.name },
    });
    if (room.status === 'cancelled') return failOnline('Phòng đã bị hủy.');
    if (room.status === 'finished') return failOnline(room.winner_id === uid ? 'Trận đấu này đã kết thúc — bạn thắng.' : room.winner_id ? 'Trận đấu này đã kết thúc — bạn thua.' : 'Trận đấu này đã kết thúc với kết quả hòa.', 'Trận đã kết thúc');
    if (room.status !== 'playing' || !room.guest_id) return failOnline('Phòng chưa có đối thủ.');
    // Bản luật (thẻ, sát thương, Quá tải) phải trùng nhau ở hai máy — kể cả với trang trận đang mở từ bộ nhớ đệm cũ
    const rv = (C && C.RULES_VERSION) || '1.0';
    if (window.MET4PvP.rulesMismatch(room.host_meta, room.guest_meta) || window.MET4PvP.rulesMismatch(room.host_meta, { rv })) {
      await window.MET4PvP.abortRoom(room.id).catch(() => {});
      return failOnline(`Hai máy đang chạy hai phiên bản luật khác nhau (cần ${rv}). Cả hai hãy tải lại trang (Ctrl+F5) rồi tạo phòng mới — trận này không tính.`, 'Khác phiên bản');
    }
    let entered = null;
    try { entered = sessionStorage.getItem(ENTER_KEY); } catch { entered = null; }
    if (entered === room.id) {
      // Tải lại trang giữa trận: không khôi phục được ván (chỉ có ở bộ nhớ trang cũ) → tính thua
      try { sessionStorage.removeItem(ENTER_KEY); } catch { /* bỏ qua */ }
      await window.MET4PvP.finishRoom(room.id, online.opp.id);
      S.pvpOnlineResult(room.id, 'lose', { noReward: true });
      cloudSave(4000);
      return failOnline('Bạn đã rời trận đang diễn ra (tải lại / đóng trang) — trận được tính thua.', 'Đã rời trận');
    }
    const seed = Number.isFinite(Number(room.host_meta && room.host_meta.seed)) ? Number(room.host_meta.seed) >>> 0 : hashStr(room.id);
    online.cfg = { online: true, seed, local: role, host, guest, turnSec: PO.turnSec };
    document.title = `MET-4 · Online: ${host.name} vs ${guest.name}`;
    showConnect(`Đang chờ ${online.opp.name} vào sân…`);
    online.link = window.MET4PvP.connect(room, role, { message: onMessage, control: onControl, presence: onPresence, status: onStatus });
    online.connectTimer = setTimeout(connectTimeout, 60000);
    addEventListener('beforeunload', e => { if (online && online.started && !online.finished) { e.preventDefault(); e.returnValue = ''; } });
  }

  /* ---------- Hướng dẫn Tân thủ · Giai đoạn 2 (Bàn đấu) ---------- */
  function battleSteps() {
    const g = G(), boss = g ? BOSS_BY[g.boss()] : null;
    return [
      { sel: '#cell-p', title: 'Thanh HP & AP của bạn', place: 'right',
        html: `<p><b>HP</b> là sinh mệnh Tế bào — <b>bên nào về 0 HP trước sẽ thua</b>. HP còn ≤ 30% thì viền màn hình đập đỏ theo nhịp tim.</p>
          <p>Các viên <b>⚡ AP</b> là điểm hành động của lượt này; mỗi lượt mới hồi lại và tăng dần (tối đa 10). Số tròn vàng ở góc mỗi lá bài là chi phí AP.</p>` },
      { sel: '#hand-p', title: 'Tay bài & luật 3 màu thẻ', place: 'top', pad: 6,
        html: `<ul><li><span class="c-g">Xanh lá · Cơ chất</span> — đặt xuống để <b>dựng Khiên</b> chặn đòn.</li>
          <li><span class="c-y">Vàng · Enzyme/Hormone</span> — <b>hỗ trợ</b>: đổi Khiên ↔ AP, rút bài, giải độc, phản đòn.</li>
          <li><span class="c-r">Đỏ · Độc tố</span> — <b>ném sang AI</b> gây sát thương, phá Khiên, gắn trạng thái.</li></ul>
          <p>Bấm 1 lá để mở nút <b>Đánh ra / Ném vào AI</b>; rê chuột hoặc giữ lâu để soi chi tiết.</p>` },
      { sel: ['#sh-p', '#tox-p'], title: 'Khu Khiên & gỡ Thẻ Độc', place: 'top',
        html: `<p><b>Khiên</b> đỡ từng đòn Đỏ (độ bền ghi trên huy hiệu 🛡). Glycogen/Squalene là Siêu Khiên độ bền 3.</p>
          <p>Ô <b>Độc đang bám</b> chứa thẻ độc AI gắn lên bạn. Lá có nhãn <b>“Gỡ X AP”</b> sáng lên khi đủ AP — <b>bấm vào lá đó</b> để trả phí và gỡ bỏ trong lượt của bạn.</p>` },
      { sel: ['#bio-clock', '#boss-mini', '#hand-p .hc.kc'], title: 'Đồng hồ Boss & huy hiệu KHẮC CHẾ BOSS', place: 'bottom', pad: 8,
        html: `<p><b>Đồng hồ Sinh học</b> đếm ngược 4 → 1: hết vòng, Boss Môi trường${boss ? ` <b>${esc(boss.name)}</b>` : ''} giáng đòn lên <b>cả hai bên</b>.</p>
          <p>Lá có huy hiệu <span class="c-y">🛡 KHẮC CHẾ BOSS</span> — <b>giữ trên tay</b> khi Boss giáng đòn sẽ hóa giải hoàn toàn. Không có thì Khiên đỡ từng điểm, phần còn lại trừ HP.</p>
          <p>Nút <b>?</b> ở góc trên luôn sẵn để xem lại. Chúc Đặc vụ chiến thắng!</p>` },
    ];
  }
  function runTutorial() {
    const T = window.MET4Tutorial, g = G();
    if (!T || T.isActive() || !g || g.over) return;
    if (!modal.hidden) { toast('Hoàn tất lựa chọn đang mở trước khi xem hướng dẫn.'); return; }
    hidePop(); hideZoom();
    T.run({ steps: battleSteps(), finishLabel: 'Vào trận!' }).then(done => {
      S.setTutorialDone('tutorialBattleDone');
      toast(done ? 'Sẵn sàng chiến đấu — lượt của bạn!' : 'Đã bỏ qua — bấm ? ở góc trên để xem lại hướng dẫn.');
    });
  }
  $('#btn-help').addEventListener('click', runTutorial);

  /* ---------- Khởi tạo trận ---------- */
  function fail(msg) {
    openModal(`<h3 id="m-title">Không thể vào trận</h3><p>${esc(msg)}</p>
      <div class="m-actions"><a class="btn btn-primary" href="index.html#deck" style="text-decoration:none">Mở Bộ bài</a><a class="btn btn-ghost" href="index.html" style="text-decoration:none">Về Sảnh</a></div>`);
  }
  /* Bảng Luật Trạm đầu trận (bấm để bỏ qua, tự đóng sau ~2,8 s). */
  /* st: { head, name, desc, color, foot } */
  function showRules(st, list) {
    const fx = $('#boss-fx');
    fx.className = 'boss-fx result rules-fx'; fx.hidden = false;
    fx.innerHTML = `<div class="bfx-text rules-card" style="--c:${esc(st.color)}">
      <small>${esc(st.head)}</small><h2>${esc(st.name)}</h2>
      <p>${esc(st.desc)}</p>
      <div class="rule-tags big">${list.map(t => `<span>${esc(t)}</span>`).join('')}</div>
      <p style="color:var(--text-3);margin-top:14px">${esc(st.foot || 'Bấm để bắt đầu')}</p></div>`;
    return new Promise(res => {
      const done = () => { clearTimeout(t); fx.removeEventListener('click', done); fx.hidden = true; fx.innerHTML = ''; res(); };
      const t = setTimeout(done, REDUCED ? 400 : 2800);
      fx.addEventListener('click', done);
    });
  }

  (function init() {
    if (window.MET4Audio) window.MET4Audio.init('battle', { slot: $('#audio-slot') });
    const qs = new URLSearchParams(location.search);
    if (qs.get('mode') === 'pvp') {
      // Solo 1v1 Online: cần phiên đăng nhập (cloud.js) trước khi đọc phòng
      initOnline(qs)
        .catch(err => { console.error(err); failOnline('Lỗi khi vào trận: ' + (err && err.message || err)); });
      return;
    }
    const n = +qs.get('station');
    const prof = S.get();
    let cfg = null;
    try { cfg = JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null'); } catch { cfg = null; }
    const valid = list => (list || []).filter(code => S.deckable(BY[code]));
    let deck, playerCell, aiCell, bosses;
    if (n) {
      station = C.STATIONS[n - 1];
      if (!station) return fail('Trạm không tồn tại.');
      if (!S.stationOpen(n)) return fail(`Trạm ${n} chưa mở khóa. Hãy thắng Trạm ${n - 1} trước.`);
      const useCfg = cfg && cfg.station === n;
      deck = valid(useCfg ? cfg.deck : S.deckCodes());
      playerCell = useCfg && CELL_BY[cfg.cell] ? cfg.cell : prof.cell;
      aiCell = station.ai;
      bosses = station.bosses;
      mode = 'station';
    } else if (qs.get('mode') === 'arena') {
      // Đấu trường: đối thủ lấy từ hồ sơ (3 đối thủ đang chờ) theo độ khó trên URL
      if (!S.arenaUnlocked()) return fail(`Đấu trường mở ở Cấp ${C.ARENA.unlockLevel} hoặc sau khi thắng Trạm ${C.ARENA.unlockStation}.`);
      const diff = C.ARENA.DIFF[qs.get('diff')] ? qs.get('diff') : 'normal';
      arena = S.arenaOpps().find(o => o.diff === diff);
      if (!arena || !CELL_BY[arena.cell]) return fail('Không tìm thấy đối thủ Đấu trường — hãy chọn lại ở Sảnh.');
      deck = valid(S.deckCodes());
      playerCell = prof.cell;
      aiCell = arena.cell;
      bosses = 'random';
      mode = 'arena';
    } else if (qs.get('mode') === 'pvp2p') {
      // Đấu 2 Người cùng máy: cấu hình từ Sảnh (Chủng Tế Bào + Bộ bài của từng người). Không AI, không thưởng.
      try { pvp = JSON.parse(localStorage.getItem(PVP_KEY) || 'null'); } catch { pvp = null; }
      if (!pvp || !pvp.p1 || !pvp.p2 || !CELL_BY[pvp.p1.cell] || !CELL_BY[pvp.p2.cell]) { pvp = null; return fail('Chưa thiết lập trận Đấu 2 Người — hãy chọn Tế bào và Bộ bài ở Đấu trường.'); }
      const p2deck = pvp.p2.deck === 'std' ? B.expand(B.AI_DECKS[pvp.p2.cell]) : valid(S.slotCodes(+pvp.p2.deck));
      if (p2deck.length < S.DECK_MIN) { const n = p2deck.length; pvp = null; return fail(`Bộ bài của Người chơi 2 cần tối thiểu ${S.DECK_MIN} lá (hiện có ${n}).`); }
      deck = valid(S.slotCodes(+pvp.p1.slot));
      playerCell = pvp.p1.cell;
      aiCell = pvp.p2.cell;
      bosses = 'random';
      mode = 'pvp';
      pvp.p2deck = p2deck;
    } else {
      deck = valid(S.deckCodes());
      playerCell = prof.cell;
      aiCell = Object.keys(CELL_BY).filter(c => c !== playerCell)[Math.floor(Math.random() * 3)];
      bosses = 'random';
      mode = 'free';
    }
    if (!pvp && !S.cellUnlocked(playerCell)) playerCell = 'M4-TB01';
    if (deck.length < S.DECK_MIN) { const who = pvp ? 'của Người chơi 1 ' : ''; pvp = null; return fail(`Bộ bài ra trận ${who}cần tối thiểu ${S.DECK_MIN} lá (hiện có ${deck.length}).`); }
    document.title = station ? `MET-4 · Trạm ${station.n}: ${station.name}` : arena ? `MET-4 · Đấu trường: ${arena.name}` : pvp ? `MET-4 · Đấu 2 Người: ${pvp.p1.name} vs ${pvp.p2.name}` : 'MET-4 · Đấu tự do';
    if (pvp) {
      document.body.classList.add('mode-pvp');
      const intro = { head: 'ĐẤU 2 NGƯỜI · CÙNG MÁY · PASS & PLAY', name: `${pvp.p1.name} VS ${pvp.p2.name}`,
        desc: 'Hai người đánh luân phiên trên 1 thiết bị. Hết lượt, màn che hiện ra — chuyền máy rồi bấm Sẵn sàng để mở tay bài. Boss Môi trường xoay vòng giáng đòn lên cả hai bên mỗi 4 lượt.',
        color: '#ff4fa3', foot: 'Bấm để bắt đầu · Người chơi 1 đi trước' };
      const tags = [`${pvp.p1.name}: ${CELL_BY[playerCell].name}`, `${pvp.p2.name}: ${CELL_BY[aiCell].name}`, 'Boss mỗi 4 lượt', 'Trận giao hữu'];
      return showRules(intro, tags).then(() => {
        showCover(); // che bàn ngay từ đầu — engine mở màn chuyền máy cho Người chơi 1
        return B.start({ pvp: true, names: [pvp.p1.name, pvp.p2.name], playerCell, deck, aiCell, aiDeck: pvp.p2deck, bosses, rules: {}, ruleText: [], bossEvery: 4 });
      });
    }
    let rules = station ? station.rules || {} : {}, ruleText = station ? station.ruleText || [] : [], aiSkill = 1, intro = null;
    if (station && ruleText.length) intro = { head: `TRẠM ${station.n} · ${station.rank.toUpperCase()}`, name: station.name, desc: station.desc, color: station.color, foot: 'Luật Trạm áp dụng cho CẢ HAI BÊN · Bấm để bắt đầu' };
    if (arena) {
      const d = C.ARENA.DIFF[arena.diff], R = C.ARENA.RANKS[S.rankIndex(prof.arena.pts)];
      rules = { aiHp: arena.hp, aiAp: arena.ap, aiDrawEven: d.drawEven };
      aiSkill = d.skill;
      const tags = [`Độ khó: ${d.label}`, `${CELL_BY[arena.cell].name} · ${arena.hp} HP`, `Thắng +${d.pts} điểm Rank`, `Thua −${C.ARENA.lossPts} điểm`];
      if (d.drawEven) tags.push('AI rút +1 lá lượt chẵn');
      if (prof.arena.streak >= C.ARENA.streakAt - 1) tags.push(`🔥 Chuỗi thắng ${prof.arena.streak}`);
      intro = { head: `ĐẤU TRƯỜNG LEO RANK · ${R.name.toUpperCase()}`, name: arena.name, desc: `Đặc vụ AI điều khiển ${CELL_BY[arena.cell].name}. Boss Môi trường xoay vòng ngẫu nhiên giáng đòn lên cả hai bên.`, color: d.color, foot: 'Bấm để bắt đầu' };
      ruleText = tags;
    }
    // Trận đầu tiên: tự chạy Hướng dẫn bàn đấu ngay khi tới lượt người chơi.
    const go = () => Promise.resolve(B.start({ playerCell, deck, aiCell, bosses, station, rules, ruleText: station ? ruleText : [], aiSkill, bossEvery: station ? station.bossEvery || 4 : 4 }))
      .then(() => { if (!S.tutorialDone('tutorialBattleDone')) setTimeout(runTutorial, 450); });
    if (intro) showRules(intro, ruleText).then(go); else go();
  })();
})();
