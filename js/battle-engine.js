/* MET-4 · Engine chiến đấu PvPvE: Người chơi vs AI Duelist + Boss Môi trường mỗi 4 lượt.
 * Luật đối xứng cho 2 bên (p = người chơi, a = AI). Thắng/thua duy nhất: bên nào về 0 HP trước.
 * Giao tiếp giao diện qua hooks H (gán bởi battle-ui.js): render, log, flash, choose, chooseCards, fx, bossIntro, bossResult, end. */
(function () {
  'use strict';
  const D = window.MET4_DATA;
  const BY = Object.fromEntries(D.cards.map(c => [c.code, c]));
  const CELL_BY = Object.fromEntries(D.cells.map(c => [c.code, c]));
  const BOSS_BY = Object.fromEntries(D.bosses.map(b => [b.code, b]));
  const GAN = 'M4-TB01', CO = 'M4-TB02', TK = 'M4-TB03', UT = 'M4-TB04';
  const HC = 'B-01', STORM = 'B-02', FATTY = 'B-03';

  /* Nguồn ngẫu nhiên của LUẬT CHƠI. Đấu Online: thay bằng bộ sinh có hạt giống chung (mulberry32) để hai máy
     xáo bài / rút hỏng / bỏ ngẫu nhiên y hệt nhau — chỉ cần truyền hành động, không cần truyền trạng thái. */
  let rnd = Math.random;
  const seeded = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const esc = s => String(s ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const isGreen = d => d.color === 'Xanh lá';
  const isYellow = d => (d.color || '').startsWith('Vàng');
  const isRed = d => d.color === 'Đỏ';
  const ZONE_NAME = { glucid: 'Glucid', lipid: 'Lipid', protid: 'Protid', dna: 'DNA' };

  let uidSeq = 1;
  const inst = code => ({ uid: uidSeq++, code, def: BY[code] });

  /* Hooks giao diện (mặc định rỗng). */
  const H = {
    render() {}, log() {}, fx() {}, toast() {}, shake() {}, bossWarn: async () => {}, passDevice: async () => {},
    flash: async () => {}, flashEnd: async () => {}, choose: async (s, t, opts) => opts.find(o => !o.disabled)?.value,
    chooseCards: async (t, list, n) => list.slice(0, n), bossIntro: async () => {}, bossResult: async () => {}, end() {},
    turnStart() {}, // Đấu Online: bắt đầu lượt của 1 bên (UI chạy đồng hồ 45 giây)
  };

  /* ---------- Bộ bài AI theo Trạm ---------- */
  const AI_DECKS = {
    'M4-TB01': { 'M4-01': 3, 'M4-08': 3, 'M4-05': 1, 'M4-20': 1, 'M4-18': 1, 'M4-02': 1, 'M4-03': 1, 'M4-09': 2, 'M4-17': 2, 'M4-38': 2, 'M4-37': 1, 'M4-42': 1, 'M4-35': 1, 'M4-52': 1 },
    'M4-TB02': { 'M4-01': 3, 'M4-08': 2, 'M4-05': 2, 'M4-19': 1, 'M4-20': 1, 'M4-03': 2, 'M4-06': 1, 'M4-07': 1, 'M4-09': 1, 'M4-34': 1, 'M4-38': 2, 'M4-37': 2, 'M4-39': 1, 'M4-43': 1, 'M4-36': 1, 'M4-33': 1 },
    'M4-TB03': { 'M4-01': 3, 'M4-08': 2, 'M4-22': 1, 'M4-28': 1, 'M4-27': 1, 'M4-19': 1, 'M4-04': 2, 'M4-17': 1, 'M4-24': 1, 'M4-26': 1, 'M4-32': 1, 'M4-39': 2, 'M4-41': 1, 'M4-40': 1, 'M4-43': 1, 'M4-37': 1, 'M4-38': 1 },
    'M4-TB04': { 'M4-01': 3, 'M4-08': 3, 'M4-19': 2, 'M4-18': 1, 'M4-03': 1, 'M4-09': 1, 'M4-14': 1, 'M4-34': 1, 'M4-07': 1, 'M4-12': 1, 'M4-39': 2, 'M4-37': 2, 'M4-38': 2, 'M4-43': 1, 'M4-44': 1, 'M4-36': 1, 'M4-35': 1 },
  };
  const expand = m => Object.entries(m).flatMap(([k, v]) => Array(v).fill(k)).filter(k => BY[k]);

  /* ---------- Boss Môi trường ---------- */
  const KC = (window.MET4Content && window.MET4Content.BOSS_COUNTERS) || {};
  const BOSS_RULE = {
    [FATTY]: { dmg: 4, counters: KC[FATTY] || ['M4-52', 'M4-09', 'M4-11', 'M4-33'], status: 'M4-36', statusTtl: 4,
      hint: 'Đỡ bằng Enzyme đốt mỡ trên tay (Lipase, LPL, CAT I, Glucagon) hoặc Khiên. Bên trúng đòn bị gắn Mảng xơ vữa LDL; vòng sau mọi người −1 AP.' },
    [STORM]: { dmg: 4, counters: KC[STORM] || ['M4-04', 'M4-30'], antiox: true, status: 'M4-46', statusTtl: 2,
      hint: 'Đỡ bằng Khiên chống oxy hóa, G6PD hoặc DNA Methylase trên tay, hoặc Khiên thường. Bên trúng đòn bị Đột Biến Gen; mọi Khiên DNA bị phá.' },
    [HC]: { dmg: 5, counters: KC[HC] || ['M4-32', 'M4-52'], status: 'M4-45', statusFee: 2,
      hint: 'Đỡ bằng Insulin hoặc Lipase trên tay, hoặc Khiên. Bên trúng đòn bị Đề kháng Insulin; vòng sau Nội tại bị khóa và AP tối đa 2.' },
  };

  /* ---------- Trạng thái trận ---------- */
  /* Chế độ Đấu 2 Người (G.pvp): không có AI. Bên ĐANG ĐI luôn được đặt ở G.p (nửa dưới màn hình) — đầu mỗi lượt
     engine hoán đổi G.p ↔ G.a sau màn che chuyền máy (H.passDevice). G.first/G.second giữ thứ tự lượt cố định. */
  /* Chế độ Đấu Online (G.online): G.p luôn là người chơi trên MÁY NÀY, G.a là đối thủ ở máy kia (s.remote).
     Chủ phòng đi trước (G.first). Lựa chọn của bên đối thủ (hộp chọn, bỏ bài) đọc từ mạng qua G.net.recv(),
     lựa chọn của mình gửi đi qua G.net.send() — hai máy luôn đi cùng một nhánh. */
  let G = null;
  const other = s => (s === G.p ? G.a : G.p);
  const isAI = s => !G.pvp && !G.online && s === G.a;
  const isRemote = s => !!(G.online && s.remote);
  const who = s => (G.pvp ? s.label : s === G.p ? 'Bạn' : G.online ? s.label : `AI ${s.cell.name}`);
  const nameOf = s => (G.pvp ? s.label : s === G.p ? 'bạn' : G.online ? s.label : `AI ${s.cell.name}`);
  const log = (html, cls = '') => H.log(html, cls);

  function makeSide(key, cellCode, deckCodes, { hp = 0, apStart = 0 } = {}) {
    const cell = CELL_BY[cellCode];
    return {
      key, cell, hp: hp || cell.hp, hpMax: hp || cell.hp, apStart: apStart || cell.apStart, ap: 0,
      deck: shuffle(deckCodes.map(inst)), hand: [], grave: [],
      shields: [], toxins: [], traps: [],
      f: { pfk: 0, lactic: false, cortisol: 0, atp: false, rna: false, activeUsed: false, played: 0, stunNext: 0 },
    };
  }

  /* ---------- Tiện ích luật ---------- */
  const passivesOn = s => !(G.env.hcRound === G.round) || !s;
  const hasTox = (s, code) => s.toxins.find(t => t.code === code);
  const countTox = (s, code) => s.toxins.filter(t => t.code === code).length;
  const handMax = s => 5 - countTox(s, 'M4-41');
  const glucoseSh = s => s.shields.filter(x => x.tag === 'glucose');
  const lipidSh = s => s.shields.filter(x => x.zone === 'lipid');
  const prppOn = s => s.shields.some(x => x.card.code === 'M4-22') || s.f.prpp;
  const GLUCOSE_CARDS = new Set(['M4-01', 'M4-02', 'M4-03', 'M4-04', 'M4-05', 'M4-12', 'M4-32']);
  const BURN_LIPID = new Set(['M4-09', 'M4-11', 'M4-33', 'M4-52']);

  function costOf(s, c) {
    const d = c.def; let cost = d.ap;
    if (d.code === 'M4-17' && s.cell.code === GAN && passivesOn(s)) cost = 0;
    if (isYellow(d)) {
      if (d.system === 'DNA' && prppOn(s)) cost -= 1;
      if (s.f.rna) cost -= 1;
      else if (hasTox(s, 'M4-43')) cost += 1;
    }
    return Math.max(0, cost);
  }
  function lockReason(s, c) {
    const d = c.def, rna = isYellow(d) && s.f.rna;
    if (GLUCOSE_CARDS.has(d.code) && hasTox(s, 'M4-45')) return 'Đề kháng Insulin đang khóa mọi thẻ Glucose.';
    if (d.code === 'M4-27' && s.cell.code === UT) return `${s.cell.weakName}: không được đặt Khiên DNA.`;
    if (!rna) {
      if (hasTox(s, 'M4-44') && d.system === 'Lipid' && isYellow(d)) return 'Methylmalonyl-CoA khóa mọi Enzyme hệ Lipid.';
      if (hasTox(s, 'M4-40') && BURN_LIPID.has(d.code)) return 'Malonyl-CoA khóa việc đốt Lipid lấy AP.';
    }
    return null;
  }
  function playBlock(s, c) {
    if (G.over) return 'Trận đã kết thúc.';
    if (G.turn !== s) return 'Chưa tới lượt.';
    const eff = EFFECTS[c.code];
    if (!eff) return 'Thẻ này không dùng trong đấu tay đôi.';
    const lock = lockReason(s, c); if (lock) return lock;
    const cost = costOf(s, c); if (cost > s.ap) return `Không đủ AP (cần ${cost}, có ${s.ap}).`;
    const need = eff.need && eff.need(s, other(s), c); if (need) return need;
    return null;
  }

  /* ---------- Rút / bỏ bài ---------- */
  function refill(s) {
    if (s.deck.length || !s.grave.length) return;
    s.deck = shuffle(s.grave.splice(0));
    log(`${who(s)}: cọc bài cạn — xáo Mộ thành cọc mới.`, 'sys');
  }
  function draw(s, n, quiet = false) {
    let got = 0;
    for (let i = 0; i < n; i++) {
      refill(s);
      const c = s.deck.pop(); if (!c) break;
      if (hasTox(s, 'M4-46') && rnd() < 0.5) { s.grave.push(c); log(`Đột Biến Gen: lá rút của ${nameOf(s)} bị hỏng, rơi vào Mộ.`, 'bad'); continue; }
      c.fresh = true; s.hand.push(c); got++;
    }
    if (got && !quiet) log(`${who(s)} rút ${got} lá.`);
    return got;
  }
  const discardCard = (s, c) => { const i = s.hand.indexOf(c); if (i >= 0) { s.hand.splice(i, 1); s.grave.push(c); } };
  function discardRandom(s, n, src) {
    let k = 0;
    for (; k < n && s.hand.length; k++) s.grave.push(s.hand.splice(Math.floor(rnd() * s.hand.length), 1)[0]);
    if (k) log(`${src}: ${nameOf(s)} bỏ ${k} lá ngẫu nhiên vào Mộ.`, s === G.p ? 'bad' : 'good');
  }

  /* ---------- AP / HP ---------- */
  function gainAP(s, n, src) { s.ap += n; log(`${src}: ${nameOf(s)} <b>+${n} AP</b>.`, s === G.p ? 'good' : ''); H.fx(s.key, `+${n} AP`, 'ap'); }
  function heal(s, n, src) {
    const b = s.hp; s.hp = Math.min(s.hpMax, s.hp + n);
    if (s.hp > b) { log(`${src}: ${nameOf(s)} hồi <b>${s.hp - b} HP</b>.`, s === G.p ? 'good' : ''); H.fx(s.key, `+${s.hp - b} HP`, 'heal'); }
  }
  function useTrap(s, kind) {
    const i = s.traps.findIndex(t => t.kind === kind);
    if (i < 0) return null;
    const t = s.traps.splice(i, 1)[0];
    s.grave.push(t.card);
    log(`Bẫy <b>${esc(t.card.def.name)}</b> của ${nameOf(s)} kích hoạt!`, s === G.p ? 'good' : 'bad');
    if (kind !== 'ligase') H.fx(s.key, 'CHẶN!', 'counter', 'sh');
    return t;
  }
  /* Mất HP thật (không qua Khiên). trap=true cho phép DNA Ligase hủy. */
  function loseHP(s, n, src, { trap = true } = {}) {
    if (G.over || n <= 0) return 0;
    if (trap && useTrap(s, 'ligase')) { log(`DNA Ligase hủy ${n} sát thương từ ${src}.`, s === G.p ? 'good' : ''); H.fx(s.key, 'CHẶN!', 'counter'); return 0; }
    s.hp -= n;
    log(`${src}: ${nameOf(s)} <b>−${n} HP</b>.`, s === G.p ? 'bad' : 'good');
    H.fx(s.key, `−${n} HP`, 'dmg');
    if (!G.bossing) checkEnd(); // đòn Boss: chờ đánh xong CẢ HAI bên rồi mới xét thắng/thua
    return n;
  }

  /* ---------- Khiên ---------- */
  function placeShield(s, card, zone, { dur = 1, tag = '', antiox = false, label = '', phantom = false } = {}) {
    if (zone === 'dna' && s.cell.code === UT) { log(`${s.cell.weakName}: ${nameOf(s)} không dựng được Khiên DNA.`, 'bad'); return null; }
    const sh = { uid: uidSeq++, card, zone, dur, max: dur, tag, antiox, guard: false, phantom, label: label || card.def.name };
    s.shields.push(sh);
    log(`${who(s)} dựng <b>${esc(sh.label)}</b> (ô ${ZONE_NAME[zone]}, độ bền ${dur}).`, s === G.p ? 'good' : '');
    if (tag === 'glucose' && s.cell.code === TK && passivesOn(s)) { log(`${s.cell.passiveName}: rút thêm 1 lá.`, s === G.p ? 'good' : ''); draw(s, 1, true); }
    return sh;
  }
  async function breakShield(s, sh, { byEnemy = false, shatter = false } = {}) {
    const i = s.shields.indexOf(sh); if (i < 0) return;
    s.shields.splice(i, 1);
    if (!sh.phantom) s.grave.push(sh.card);
    log(`${esc(sh.label)} của ${nameOf(s)} ${byEnemy ? 'bị phá vỡ' : 'được tiêu hủy'}.`, byEnemy && s === G.p ? 'bad' : '');
    if (byEnemy || shatter) H.fx(s.key, 'VỠ KHIÊN!', 'break', 'sh');
    if (sh.tag === 'glycogen') {
      const gi = s.grave.findIndex(c => c.code === 'M4-01');
      if (gi >= 0) { s.hand.push(s.grave.splice(gi, 1)[0]); log('Glycogen vỡ: hoàn 1 Glucose lên tay.', s === G.p ? 'good' : ''); }
    }
    if (byEnemy && useTrap(s, 'astalt')) discardRandom(other(s), 2, 'AST/ALT báo động');
  }
  /* Khiên hấp thụ 1 đòn: −1 độ bền. */
  async function hitShield(s, sh, attacker) {
    sh.dur -= 1;
    H.fx(s.key, 'CHẶN!', 'block', 'sh');
    if (sh.card.code === 'M4-27' && attacker) { attacker.f.stunNext += 1; log(`Inosine phản ngược: ${nameOf(attacker)} mất 1 AP lượt kế.`, attacker === G.p ? 'bad' : 'good'); }
    if (sh.dur <= 0) await breakShield(s, sh, { byEnemy: true });
  }
  const absorber = s => s.shields.filter(x => !x.antiox).sort((a, b) => a.dur - b.dur)[0] || s.shields.find(x => x.antiox) || null;

  /* ---------- Độc tố bám ---------- */
  function attachTox(s, card, { ttl = null, fee = card.def.fee || 0 } = {}) {
    s.toxins.push({ uid: uidSeq++, card, code: card.code, ttl, fee });
    log(`<b>${esc(card.def.name)}</b> bám lên bàn ${nameOf(s)}.`, s === G.p ? 'bad' : 'good');
  }
  function removeTox(s, t, how) {
    const i = s.toxins.indexOf(t); if (i < 0) return;
    s.toxins.splice(i, 1);
    if (t.owner) t.owner.grave.push(t.card);
    log(`Gỡ <b>${esc(t.card.def.name)}</b> khỏi bàn ${nameOf(s)} (${how}).`, s === G.p ? 'good' : '');
  }
  function toxRule(t) {
    switch (t.code) {
      case 'M4-35': return 'Say: lượt kế −1 AP và bỏ 1 lá ngẫu nhiên.';
      case 'M4-36': return 'Mỗi lượt −1 AP. Gỡ bằng Lipase.';
      case 'M4-40': return 'Khóa đốt Lipid lấy AP (LPL, CAT I, Glucagon, Lipase).';
      case 'M4-41': return 'Tay bài tối đa −1.';
      case 'M4-42': return 'Đầu lượt +2 AP, cuối lượt −1 HP.';
      case 'M4-43': return 'Thẻ Vàng tốn thêm 1 AP.';
      case 'M4-44': return 'Khóa mọi Enzyme hệ Lipid.';
      case 'M4-45': return 'Khóa mọi thẻ Glucose.';
      case 'M4-46': return 'Mỗi lá rút có 50% hỏng.';
      case 'M4-51': return `Đánh thẻ Vàng tốn AP → −${1 + rule('toxBonus')} HP. Gỡ: 4 AP hoặc Allopurinol.`;
      default: return '';
    }
  }
  const toxLife = t => (t.fee ? `Phí gỡ ${t.fee} AP` : t.ttl != null ? `Tự đào thải sau ${t.ttl} lượt` : '');

  /* ---------- Tấn công bằng thẻ Đỏ ---------- */
  const RED = {
    'M4-35': { dmg: 0, attach: { ttl: 1 } },
    'M4-36': { dmg: 0, attach: { ttl: 4 } },
    'M4-37': { dmg: 2, pierce: true },
    'M4-38': { dmg: 2 },
    'M4-39': { ros: true },
    'M4-40': { dmg: 0, attach: {} },
    'M4-41': { dmg: 1, attach: { ttl: 3 } },
    'M4-42': { dmg: 0, attach: {} },
    'M4-43': { dmg: 1, attach: { ttl: 3 } },
    'M4-44': { dmg: 1, attach: {} },
    'M4-51': { dmg: 0, attach: {}, xo: true }, // Bệnh Gout Cấp (thẻ Tím dùng như thẻ tấn công)
  };
  /* Luật Trạm (áp dụng cho cả hai bên): toxBonus, redBonus, bossDmg, aiDrawEven… */
  const rule = k => (G && G.rules && G.rules[k]) || 0;
  const redDmg = (code, target) => {
    const r = RED[code]; let n = r.dmg || 0;
    if ((code === 'M4-38' || code === 'M4-41') && target.cell.code === TK) n *= 2;
    if (r.attach) n += rule('toxBonus');
    if (!r.ros) n += rule('redBonus');
    return n;
  };
  const isAttack = d => !!RED[d.code];
  async function redAttack(s, o, c, { fromCard = true } = {}) {
    const d = c.def, r = RED[d.code];
    const back = () => { if (fromCard) s.grave.push(c); };
    if (d.code === 'M4-37' && (useTrap(o, 'uric') || useTrap(o, 'xo'))) { log('Acid Uric bị chặn hoàn toàn.', o === G.p ? 'good' : 'bad'); back(); return; }
    if (r.xo && useTrap(o, 'xo')) { log('Allopurinol vô hiệu Bệnh Gout Cấp.', o === G.p ? 'good' : 'bad'); back(); return; }
    if (d.code === 'M4-38' && useTrap(o, 'ure')) { log('Chu trình Ure trung hòa NH3.', o === G.p ? 'good' : 'bad'); heal(o, 1, 'Chu trình Ure'); back(); return; }
    // Đòn Độc đã chạm bàn → rung nhẹ khi người chơi là nạn nhân
    H.shake(o === G.p ? 'light' : 'tiny');
    if (r.ros) {
      const ax = o.shields.find(x => x.antiox);
      if (ax) { log('Khiên chống oxy hóa hóa giải ROS.', o === G.p ? 'good' : 'bad'); H.fx(o.key, 'HÓA GIẢI!', 'counter', 'sh'); await breakShield(o, ax); back(); return; }
      const targets = shuffle(o.shields.filter(x => !x.guard)).slice(0, 2);
      if (!targets.length) { loseHP(o, 1 + rule('redBonus'), 'ROS'); back(); return; }
      for (const sh of targets) await breakShield(o, sh, { byEnemy: true });
      back(); return;
    }
    const n = redDmg(d.code, o);
    if (!r.pierce) {
      const sh = absorber(o);
      if (sh) { log(`${esc(sh.label)} của ${nameOf(o)} chặn ${esc(d.name)}.`, o === G.p ? 'good' : 'bad'); await hitShield(o, sh, s); back(); return; }
    }
    if (r.pierce && o.shields.length) H.fx(o.key, 'XUYÊN GIÁP!', 'pierce', 'sh');
    const tk = (d.code === 'M4-38' || d.code === 'M4-41') && o.cell.code === TK;
    if (n) loseHP(o, n, d.name + (tk ? ` (${o.cell.weakName} x2)` : ''));
    if (r.attach && !G.over) { const t = { ...r.attach }; attachTox(o, c, t); o.toxins[o.toxins.length - 1].owner = s; }
    else back();
  }

  /* ---------- Lựa chọn (người chơi hỏi qua UI, AI tự chọn theo điểm) ---------- */
  async function ask(s, title, options) {
    const opts = options.filter(Boolean);
    if (G.online) {
      if (isRemote(s)) { const m = await G.net.recv('choose'); const v = m && m.v; return opts.some(o => o.value === v && !o.disabled) ? v : null; }
      let v = null;
      try { v = await H.choose(title, opts); } catch { v = null; }
      G.net.send('choose', { v: v ?? null });
      return v;
    }
    if (!isAI(s)) return H.choose(title, opts);
    const ok = opts.filter(o => !o.disabled);
    ok.sort((x, y) => (y.ai || 0) - (x.ai || 0));
    return ok[0] ? ok[0].value : null;
  }
  const lowest = list => [...list].sort((a, b) => a.dur - b.dur)[0];
  const handOf = (s, pred, except) => s.hand.filter(x => x !== except && pred(x.def));
  const danger = s => s.hp <= s.hpMax * 0.45 || G.clock === 1;

  /* ---------- Hiệu ứng từng thẻ ---------- */
  const shieldAI = (s, base = 4) => base + (danger(s) ? 6 : 0) + (s.shields.length === 0 ? 3 : 0) - s.shields.length;
  const apAI = (s, gain, c) => {
    const left = s.ap - (c ? costOf(s, c) : 0);
    return 1 + (s.hand.some(x => x !== c && costOf(s, x) > left && costOf(s, x) <= left + gain && !lockReason(s, x)) ? 5 : 0);
  };
  const EFFECTS = {
    /* ----- Xanh lá ----- */
    'M4-01': { play: async (s, o, c, x) => { x.keep = !!placeShield(s, c, 'glucid', { tag: 'glucose' }); }, ai: s => shieldAI(s) },
    'M4-05': {
      play: async (s, o, c, x) => {
        const gl = handOf(s, d => d.code === 'M4-01', c).slice(0, 2);
        gl.forEach(g => discardCard(s, g));
        x.keep = !!placeShield(s, c, 'glucid', { dur: 1 + gl.length, tag: 'glycogen', label: 'Siêu Khiên Glycogen' });
      },
      ai: s => shieldAI(s, 5) + handOf(s, d => d.code === 'M4-01').length,
    },
    'M4-08': { play: async (s, o, c, x) => { x.keep = !!placeShield(s, c, 'lipid', { tag: 'fatty' }); }, ai: s => shieldAI(s) - (s.cell.code === GAN && lipidSh(s).length >= 2 ? 4 : 0) },
    'M4-16': {
      play: async (s, o) => {
        const v = await ask(s, 'Glutamate — chọn hiệu ứng', [
          { label: '+2 AP', value: 'ap', ai: apAI(s, 2) },
          { label: `Ném NH3 vào ${nameOf(o)} (${redDmg('M4-38', o)} sát thương)`, value: 'nh3', ai: 6 },
        ]);
        if (!v) return false;
        if (v === 'ap') gainAP(s, 2, 'Glutamate');
        else await redAttack(s, o, inst('M4-38'), { fromCard: false });
      },
      ai: () => 6,
    },
    'M4-18': {
      play: async (s, o, c, x) => {
        const v = await ask(s, 'α-Keto Acid (Joker) — chọn hình thái', [
          { label: 'Khiên Glucid', value: 'g', ai: shieldAI(s) },
          { label: 'Khiên Lipid', value: 'l', ai: shieldAI(s) - 1 },
          { label: '+2 AP', value: 'ap', ai: apAI(s, 2) },
        ]);
        if (!v) return false;
        if (v === 'ap') gainAP(s, 2, 'α-Keto Acid');
        else x.keep = !!placeShield(s, c, v === 'g' ? 'glucid' : 'lipid', { tag: 'keto' });
      },
      ai: s => Math.max(shieldAI(s), 3),
    },
    'M4-19': { play: async s => { draw(s, 2); }, ai: s => 3 + (s.hand.length <= 3 ? 3 : 0) },
    'M4-20': {
      play: async (s, o, c, x) => {
        const free = s.shields.filter(z => !z.guard);
        if (free.length) { const sh = [...free].sort((a, b) => b.dur - a.dur)[0]; sh.guard = true; log(`Albumin bảo hộ ${esc(sh.label)}: miễn nhiễm phá hủy.`, s === G.p ? 'good' : ''); }
        else x.keep = !!placeShield(s, c, 'protid', { tag: 'albumin' });
      },
      ai: s => (s.shields.some(z => !z.guard && z.dur >= 2) ? 5 : shieldAI(s, 3)),
    },
    'M4-22': {
      play: async (s, o, c, x) => {
        if (s.cell.code === UT) { s.f.prpp = true; log('PRPP: thẻ Vàng hệ DNA rẻ hơn 1 AP (không tạo Khiên).', s === G.p ? 'good' : ''); }
        else x.keep = !!placeShield(s, c, 'dna', { tag: 'prpp' });
      },
      ai: s => shieldAI(s, 3),
    },
    'M4-27': { play: async (s, o, c, x) => { x.keep = !!placeShield(s, c, 'dna', { tag: 'inosine' }); }, ai: s => shieldAI(s, 4) },
    'M4-28': { play: async s => { s.f.rna = true; log('RNA Mồi: thẻ Vàng kế tiếp −1 AP và bỏ qua mọi khóa.', s === G.p ? 'good' : ''); }, ai: s => (s.hand.some(x => isYellow(x.def)) ? 3 : 0) },

    /* ----- Vàng: Enzyme ----- */
    'M4-02': {
      need: s => (glucoseSh(s).length ? null : 'Cần 1 Khiên Glucose trên bàn.'),
      play: async s => { const sh = lowest(glucoseSh(s)); sh.dur += 1; sh.max = Math.max(sh.max, sh.dur); log(`Hexokinase gia cố ${esc(sh.label)} (độ bền ${sh.dur}).`, s === G.p ? 'good' : ''); },
      ai: s => 3 + (danger(s) ? 3 : 0),
    },
    'M4-03': {
      need: s => (glucoseSh(s).length ? null : 'Cần 1 Khiên Glucose để phá.'),
      play: async s => { await breakShield(s, lowest(glucoseSh(s))); gainAP(s, 4, 'PFK-1'); s.f.pfk = 1; },
      ai: (s, o, c) => apAI(s, 4, c) - (danger(s) ? 5 : 0),
    },
    'M4-04': {
      need: s => (glucoseSh(s).length ? null : 'Cần 1 Khiên Glucose.'),
      play: async (s, o, c, x) => {
        await breakShield(s, lowest(glucoseSh(s)));
        const i = s.deck.findIndex(z => isGreen(z.def));
        if (i >= 0) { s.hand.push(s.deck.splice(i, 1)[0]); log('G6PD: rút 1 Cơ chất từ cọc bài.', s === G.p ? 'good' : ''); }
        x.keep = !!placeShield(s, c, 'glucid', { antiox: true, tag: 'antiox', label: 'Khiên chống oxy hóa' });
      },
      ai: (s, o) => 4 + (o.hand.length >= 3 ? 1 : 0) + (G.clock <= 2 && G.boss() === STORM ? 6 : 0),
    },
    'M4-06': {
      need: s => (s.shields.some(z => z.tag === 'glycogen') ? null : 'Cần Siêu Khiên Glycogen trên bàn.'),
      play: async s => { const sh = s.shields.find(z => z.tag === 'glycogen'); sh.dur -= 1; if (sh.dur <= 0) await breakShield(s, sh); gainAP(s, 2, 'Glycogen Phosphorylase'); draw(s, 1); },
      ai: (s, o, c) => apAI(s, 2, c) + 2,
    },
    'M4-07': { play: async s => { s.f.atp = true; log('ATP Synthase: mỗi thẻ Vàng đánh ra trong lượt này hoàn 1 AP.', s === G.p ? 'good' : ''); }, ai: s => (s.hand.filter(x => isYellow(x.def)).length >= 3 ? 4 : 0) },
    'M4-09': {
      need: s => (lipidSh(s).length ? null : 'Cần 1 Khiên Lipid để phá.'),
      play: async s => { await breakShield(s, lowest(lipidSh(s))); gainAP(s, 3, 'LPL'); },
      ai: (s, o, c) => apAI(s, 3, c) - (danger(s) ? 3 : 0),
    },
    'M4-11': {
      need: (s, o, c) => (handOf(s, d => d.code === 'M4-08', c).length ? null : 'Cần 1 thẻ Axit Béo trên tay.'),
      play: async (s, o, c) => { discardCard(s, handOf(s, d => d.code === 'M4-08', c)[0]); gainAP(s, 2, 'CAT I'); },
      ai: (s, o, c) => apAI(s, 2, c) - 1,
    },
    'M4-12': {
      need: (s, o, c) => (handOf(s, d => d.code === 'M4-01', c).length ? null : 'Cần ít nhất 1 Glucose trên tay.'),
      play: async (s, o, c) => {
        const gl = handOf(s, d => d.code === 'M4-01', c).slice(0, 2); gl.forEach(g => discardCard(s, g));
        placeShield(s, inst('M4-08'), 'lipid', { dur: gl.length, tag: 'fatty', label: 'Khiên Axit Béo (ACC)', phantom: true });
      },
      ai: s => shieldAI(s, 3),
    },
    'M4-13': {
      need: (s, o, c) => (handOf(s, isGreen, c).length >= 2 ? null : 'Cần hủy 2 thẻ Xanh trên tay.'),
      play: async (s, o, c, x) => { handOf(s, isGreen, c).slice(0, 2).forEach(g => discardCard(s, g)); x.keep = !!placeShield(s, c, 'lipid', { dur: 3, tag: 'cholesterol', label: 'Siêu Khiên Cholesterol' }); },
      ai: s => shieldAI(s, 4) + 2,
    },
    'M4-14': {
      need: (s, o) => (lipidSh(o).some(z => !z.guard) || o.hand.length ? null : 'Đối thủ không có Khiên Lipid hay bài trên tay.'),
      play: async (s, o) => {
        const sh = lowest(lipidSh(o).filter(z => !z.guard));
        if (sh) await breakShield(o, sh, { byEnemy: true });
        if (o.hand.length) { const st = o.hand.splice(Math.floor(rnd() * o.hand.length), 1)[0]; s.hand.push(st); log(`Phospholipase: ${who(s)} rút trộm 1 lá của ${nameOf(o)}.`, s === G.p ? 'good' : 'bad'); }
      },
      ai: (s, o) => 5 + (lipidSh(o).length ? 2 : 0),
    },
    'M4-15': {
      need: (s, o, c) => (handOf(s, isGreen, c).length >= 2 ? null : 'Cần dung hợp 2 thẻ Xanh trên tay.'),
      play: async (s, o, c, x) => { handOf(s, isGreen, c).slice(0, 2).forEach(g => discardCard(s, g)); x.keep = !!placeShield(s, c, 'lipid', { dur: 2, tag: 'fas' }); },
      ai: s => shieldAI(s, 3),
    },
    'M4-17': {
      play: async (s, o, c, x) => {
        heal(s, 1, 'Chu trình Ure');
        if (!s.traps.some(t => t.kind === 'ure')) { s.traps.push({ kind: 'ure', card: c }); x.keep = true; log('Chu trình Ure úp làm Bẫy: trung hòa NH3 kế tiếp.', s === G.p ? 'good' : ''); }
        if (s.cell.code === GAN && passivesOn(s)) draw(s, 1);
      },
      ai: s => 3 + (s.hp < s.hpMax ? 2 : 0) + (s.cell.code === GAN ? 2 : 0),
    },
    'M4-21': { need: s => (s.traps.some(t => t.kind === 'astalt') ? 'Đã úp AST/ALT.' : null), play: async (s, o, c, x) => { s.traps.push({ kind: 'astalt', card: c }); x.keep = true; log('AST/ALT úp làm Bẫy: khi Khiên vỡ, đối thủ bỏ 2 lá.', s === G.p ? 'good' : ''); }, ai: s => (s.shields.length ? 4 : 1) },
    'M4-23': {
      need: (s, o, c) => (handOf(s, d => isGreen(d) && d.system === 'DNA', c).length ? null : 'Cần bỏ 1 Nucleotide (thẻ Xanh hệ DNA) trên tay.'),
      play: async (s, o, c) => { discardCard(s, handOf(s, d => isGreen(d) && d.system === 'DNA', c)[0]); await redAttack(s, o, inst('M4-37'), { fromCard: false }); },
      ai: () => 7,
    },
    'M4-24': {
      play: async (s, o, c, x) => {
        const i = s.grave.findIndex(z => isGreen(z.def));
        if (i >= 0) { s.hand.push(s.grave.splice(i, 1)[0]); log('HGPRT tái chế 1 thẻ Xanh từ Mộ lên tay.', s === G.p ? 'good' : ''); }
        if (!s.traps.some(t => t.kind === 'uric')) { s.traps.push({ kind: 'uric', card: c }); x.keep = true; log('HGPRT úp làm Bẫy: chặn Acid Uric kế tiếp.', s === G.p ? 'good' : ''); }
      },
      ai: s => 4 + (s.grave.some(z => isGreen(z.def)) ? 1 : 0),
    },
    'M4-25': {
      need: s => (s.shields.length ? null : 'Cần 1 Khiên trên bàn để nhân bản.'),
      play: async s => { const src = [...s.shields].sort((a, b) => b.max - a.max)[0]; placeShield(s, inst(src.card.code), src.zone, { dur: src.max, tag: src.tag, antiox: src.antiox, label: src.label + ' (bản sao)', phantom: true }); },
      ai: s => shieldAI(s, 4) + 1,
    },
    'M4-26': { need: s => (s.traps.some(t => t.kind === 'ligase') ? 'Đã úp DNA Ligase.' : null), play: async (s, o, c, x) => { s.traps.push({ kind: 'ligase', card: c }); x.keep = true; log('DNA Ligase úp làm Bẫy: hủy 1 lần mất HP.', s === G.p ? 'good' : ''); }, ai: s => 4 + (danger(s) ? 3 : 0) },
    'M4-29': {
      need: s => (s.grave.some(z => isGreen(z.def) || isYellow(z.def)) ? null : 'Mộ không có thẻ Xanh/Vàng.'),
      play: async s => { let n = 0; for (let k = s.grave.length - 1; k >= 0 && n < 2; k--) if (isGreen(s.grave[k].def) || isYellow(s.grave[k].def)) { s.hand.push(s.grave.splice(k, 1)[0]); n++; } log(`DNA Gyrase thu hồi ${n} lá từ Mộ.`, s === G.p ? 'good' : ''); },
      ai: s => 3 + (s.hand.length <= 2 ? 3 : 0),
    },
    'M4-30': {
      need: s => (s.shields.some(z => !z.guard) ? null : 'Cần 1 Khiên chưa được bảo hộ.'),
      play: async s => { const sh = [...s.shields.filter(z => !z.guard)].sort((a, b) => b.dur - a.dur)[0]; sh.guard = true; log(`DNA Methylase đánh dấu ${esc(sh.label)}: miễn nhiễm phá hủy.`, s === G.p ? 'good' : ''); },
      ai: s => 3,
    },
    'M4-52': {
      need: s => (hasTox(s, 'M4-36') || lipidSh(s).length ? null : 'Không có Mảng xơ vữa LDL hay Khiên Lipid.'),
      play: async s => {
        const ldl = hasTox(s, 'M4-36'); if (ldl) removeTox(s, ldl, 'Lipase thông tắc mạch');
        if (lipidSh(s).length) { await breakShield(s, lowest(lipidSh(s))); gainAP(s, 2, 'Lipase'); heal(s, 1, 'Lipase'); }
      },
      ai: (s, o, c) => (hasTox(s, 'M4-36') ? 8 : apAI(s, 2, c) + 1) - (G.clock <= 2 && G.boss() === FATTY ? 8 : 0),
    },
    'M4-53': {
      play: async (s, o, c, x) => {
        const gout = hasTox(s, 'M4-51'); if (gout) removeTox(s, gout, 'Allopurinol dập tắt');
        o.f.stunNext += 1; log(`Allopurinol ức chế XO: ${nameOf(o)} mất 1 AP lượt kế.`, s === G.p ? 'good' : 'bad');
        if (!s.traps.some(t => t.kind === 'xo')) { s.traps.push({ kind: 'xo', card: c }); x.keep = true; log('Allopurinol úp làm Bẫy: vô hiệu Acid Uric / Gout Cấp kế tiếp.', s === G.p ? 'good' : ''); }
      },
      ai: s => (hasTox(s, 'M4-51') ? 9 : 5),
    },
    /* ----- Vàng: Hormone ----- */
    'M4-32': {
      play: async (s, o, c) => {
        heal(s, 1, 'Insulin');
        const g = handOf(s, d => d.code === 'M4-01', c)[0];
        if (g) { discardCard(s, g); placeShield(s, inst('M4-08'), 'lipid', { tag: 'fatty', label: 'Khiên Triglycerid', phantom: true }); }
      },
      ai: s => 3 + (s.hp < s.hpMax ? 2 : 0) - (G.clock <= 2 && G.boss() === HC ? 8 : 0),
    },
    'M4-33': {
      need: s => (lipidSh(s).length ? null : 'Cần 1 Khiên Lipid để phá.'),
      play: async s => { await breakShield(s, lowest(lipidSh(s))); gainAP(s, 2, 'Glucagon'); },
      ai: (s, o, c) => apAI(s, 2, c) - (G.clock <= 2 && G.boss() === FATTY ? 6 : 0),
    },
    'M4-34': { play: async s => { gainAP(s, 3, 'Cortisol'); s.f.cortisol += 1; }, ai: (s, o, c) => apAI(s, 3, c) - (s.hp <= 4 ? 10 : 0) },
  };
  /* Thẻ Đỏ: ném sang đối thủ. */
  for (const code of Object.keys(RED)) {
    EFFECTS[code] = {
      red: true,
      play: async (s, o, c, x) => { x.keep = true; await redAttack(s, o, c); },
      ai: (s, o) => {
        const r = RED[code], n = redDmg(code, o), sh = o.shields.length;
        if (r.ros) return o.shields.filter(z => !z.guard).length >= 2 ? 10 : sh ? 6 : 3;
        let v = 5 + n * 2 + (sh && !r.pierce ? -2 : 2);
        if (r.pierce && sh) v += 2;
        if (r.attach && hasTox(o, code) && !r.attach.ttl) v -= 4;
        if (code === 'M4-42') v = sh ? 1 : 4;
        if (o.hp <= n && (!sh || r.pierce)) v += 50;
        return v;
      },
    };
  }

  /* ---------- Đánh 1 lá ---------- */
  async function playCard(s, c) {
    const why = playBlock(s, c); if (why) { if (!isAI(s) && !isRemote(s)) H.toast(why); return false; }
    const o = other(s), d = c.def, cost = costOf(s, c), wasRna = isYellow(d) && s.f.rna;
    const i = s.hand.indexOf(c); if (i >= 0) s.hand.splice(i, 1);
    s.ap -= cost;
    const atk = isAttack(d);
    log(`${who(s)} ${atk ? 'ném' : 'đánh'} <b>${esc(d.name)}</b>${cost ? ` (−${cost} AP)` : ''}${atk ? ` vào ${nameOf(o)}` : ''}.`, 'sys');
    await H.flash(c, s, atk ? `${who(s)} ném ${d.name} → ${G.pvp || G.online ? (o === G.p ? 'Bạn' : o.label) : s === G.p ? `AI ${o.cell.name}` : 'Bạn'}` : `${who(s)} đánh ${d.name}`);
    const x = { keep: false };
    const res = await EFFECTS[d.code].play(s, o, c, x);
    await H.flashEnd();
    if (res === false) { s.hand.push(c); s.ap += cost; H.render(); return false; }
    if (!x.keep) s.grave.push(c);
    s.f.played += 1;
    if (isYellow(d)) {
      if (wasRna) s.f.rna = false;
      if (s.f.atp && d.code !== 'M4-07') gainAP(s, 1, 'ATP Synthase');
      if (cost > 0 && !wasRna && hasTox(s, 'M4-51')) loseHP(s, 1 + rule('toxBonus'), 'Bệnh Gout Cấp', { trap: false });
    }
    H.render();
    checkEnd();
    return true;
  }

  /* Trả Phí Gỡ để gỡ 1 Độc tố đang bám. */
  function payFee(s, t) {
    if (G.over || G.turn !== s || !t.fee || s.ap < t.fee) return false;
    s.ap -= t.fee;
    removeTox(s, t, `trả ${t.fee} AP`);
    H.render();
    return true;
  }
  /* Nội tại Tế bào Cơ xương: 1 lần/lượt hủy 1 Khiên của mình → +2 AP. */
  const canActive = s => s.cell.code === CO && passivesOn(s) && !s.f.activeUsed && s.shields.length > 0 && G.turn === s && !G.over;
  async function useActive(s) {
    if (!canActive(s)) return false;
    const sh = lowest(s.shields);
    await breakShield(s, sh);
    s.f.activeUsed = true;
    gainAP(s, 2, s.cell.passiveName);
    H.render();
    return true;
  }

  /* ---------- Vòng lượt ---------- */
  /* Đấu 2 Người: đưa bên sắp đi xuống nửa dưới (G.p). Khóa 'p'/'a' là vị trí hiển thị nên đổi theo. */
  function seatActive(s) {
    if (s === G.p) return;
    G.a = G.p; G.p = s;
    G.p.key = 'p'; G.a.key = 'a';
  }
  async function beginTurn(s) {
    if (G.over) return;
    if (G.pvp) {
      // Màn che chuyền máy: tay bài bên kia không lộ. Chỉ hoán đổi chỗ ngồi sau khi người mới bấm Sẵn sàng.
      G.turn = null; H.render();
      await H.passDevice(s, other(s));
      if (G.over) return;
      seatActive(s);
    }
    G.turn = s;
    s.f.played = 0; s.f.activeUsed = false; s.f.atp = false;
    log(`— Lượt ${G.round} · ${who(s)} —`, 'turn');

    // Độc tố cuối hạn
    const drunk = hasTox(s, 'M4-35');
    // AP
    let base = Math.min(s.apStart + G.round - 1, s.cell.apMax || 10);
    const notes = [];
    if (G.env.hcRound === G.round && base > 2) { base = 2; notes.push('Hội chứng Chuyển hóa: tối đa 2'); }
    if (countTox(s, 'M4-36')) { base -= countTox(s, 'M4-36'); notes.push('Mảng xơ vữa −1'); }
    if (G.env.fattyRound === G.round) { base -= 1; notes.push('Gan nhiễm mỡ −1'); }
    if (s.f.pfk) { base -= 1; s.f.pfk = 0; notes.push('PFK-1 −1'); }
    if (s.f.lactic) { base -= 1; s.f.lactic = false; notes.push(`${s.cell.weakName} −1`); }
    if (s.f.stunNext) { base -= s.f.stunNext; notes.push(`bị ức chế −${s.f.stunNext}`); s.f.stunNext = 0; }
    if (drunk) { base -= 1; notes.push('Say −1'); }
    if (countTox(s, 'M4-42')) { base += 2 * countTox(s, 'M4-42'); notes.push('Thể Ketone +2'); }
    if (s.cell.code === UT && passivesOn(s)) { base += 1; notes.push(`${s.cell.passiveName} +1`); }
    s.ap = Math.max(0, Math.min(base, 12));
    log(`${who(s)} hồi <b>${s.ap} AP</b>${notes.length ? ` (${notes.join(', ')})` : ''}.`, '');

    // Rút bài
    if (!(G.round === 1 && s === G.first)) {
      if (s.cell.code === GAN && lipidSh(s).length >= 3) log(`${s.cell.weakName}: ${nameOf(s)} mất lượt rút bài.`, s === G.p ? 'bad' : 'good');
      else draw(s, 1);
    }
    if (s.cell.code === UT && passivesOn(s)) draw(s, 1, true);
    if (isAI(s) && rule('aiDrawEven') && G.round % 2 === 0) { draw(s, 1, true); log('Luật Trạm: AI rút thêm 1 lá (lượt chẵn).', 'boss'); }
    if (drunk) { discardRandom(s, 1, 'Say xỉn'); removeTox(s, drunk, 'hết tác dụng'); }
    H.render();
    // Cảnh báo sớm: Đồng hồ Sinh học về mốc 1 → Boss giáng đòn cuối vòng này (mọi chu kỳ 3 hoặc 4 lượt)
    if (!isAI(s) && !isRemote(s) && G.clock === 1) {
      const bc = G.boss();
      log(`CẢNH BÁO: <b>${esc(BOSS_BY[bc].name)}</b> giáng đòn cuối ${G.pvp || G.online ? 'vòng' : 'lượt'} này — dựng Khiên hoặc giữ Enzyme khắc chế trên tay!`, 'boss');
      H.bossWarn(BOSS_BY[bc], BOSS_RULE[bc]);
    }
    if (G.online) H.turnStart(s);
    if (isAI(s)) {
      try { await aiTurn(s); } catch (err) { console.error(err); log('AI gặp sự cố — tự kết thúc lượt.', 'sys'); }
      await endTurn(s);
    }
  }

  async function endTurn(s) {
    if (G.over || G.turn !== s) return;
    G.turn = null;
    const max = handMax(s);
    if (s.hand.length > max) {
      const n = s.hand.length - max;
      let drop = null;
      if (isRemote(s)) {
        const m = await G.net.recv('cards'), ids = (m && Array.isArray(m.uids)) ? m.uids : [];
        drop = ids.map(id => s.hand.find(c => c.uid === id)).filter(Boolean);
        if (new Set(drop).size !== drop.length) drop = null;
      } else if (!isAI(s)) {
        try { drop = await H.chooseCards(`Tay bài vượt giới hạn — bỏ ${n} lá vào Mộ (tối đa ${max})`, [...s.hand], n); } catch { drop = null; }
        if (G.online) G.net.send('cards', { uids: Array.isArray(drop) ? drop.map(c => c.uid) : null });
      }
      // Lựa chọn không hợp lệ / bị hủy → tự bỏ các lá giá trị thấp nhất để luồng lượt luôn chạy tiếp.
      if (!drop || drop.length !== n || drop.some(c => !s.hand.includes(c))) drop = [...s.hand].sort((a, b) => aiValue(s, a) - aiValue(s, b)).slice(0, n);
      drop.forEach(c => discardCard(s, c));
      log(`${who(s)} bỏ ${n} lá do tay bài đầy.`);
    }
    if (s.f.cortisol) { loseHP(s, s.f.cortisol, 'Cortisol (stress)', { trap: false }); s.f.cortisol = 0; }
    for (let k = countTox(s, 'M4-42'); k > 0 && !G.over; k--) loseHP(s, 1 + rule('toxBonus'), 'Thể Ketone toan hóa máu', { trap: false });
    if (s.cell.code === CO && s.f.played >= 3) { s.f.lactic = true; log(`${s.cell.weakName}: ${nameOf(s)} đánh ${s.f.played} lá — lượt sau −1 AP.`, s === G.p ? 'bad' : 'good'); }
    s.f.rna = false;
    for (const t of [...s.toxins]) if (t.ttl != null && t.code !== 'M4-35') { t.ttl -= 1; if (t.ttl <= 0) removeTox(s, t, 'tự đào thải'); }
    H.render();
    if (G.over) return;
    if (s === G.second) await endRound();
    else await beginTurn(other(s));
  }

  async function endRound() {
    if (G.over) return;
    if (G.clock === 1) { await bossStrike(); G.clock = G.bossEvery; }
    else G.clock -= 1;
    if (G.over) return;
    G.round += 1;
    H.render();
    await beginTurn(G.first);
  }

  /* ---------- Boss Môi trường ---------- */
  async function bossStrike() {
    G.strikes += 1;
    const code = G.boss(), boss = BOSS_BY[code], rule = BOSS_RULE[code];
    const dmg = rule.dmg + (G.strikes - 1) * 2 + (G.rules.bossDmg || 0);
    log(`BOSS MÔI TRƯỜNG GIÁNG LÂM: <b>${esc(boss.name)}</b> — ${dmg} sát thương lên cả hai bên!`, 'boss');
    await H.bossIntro(boss, dmg, rule.hint);
    H.shake('boss');
    const report = [];
    G.bossing = true;
    try { for (const s of [G.first, G.second]) report.push(await bossHit(s, code, rule, dmg)); } finally { G.bossing = false; }
    // Hậu quả môi trường cho vòng kế
    if (code === FATTY) G.env.fattyRound = G.round + 1;
    if (code === HC) G.env.hcRound = G.round + 1;
    if (code === STORM) for (const s of [G.first, G.second]) for (const sh of s.shields.filter(z => z.zone === 'dna' && !z.guard)) await breakShield(s, sh, { byEnemy: true });
    H.render();
    await H.bossResult(boss, report);
    if (checkEnd()) return;
    G.bossIdx += 1;
    G.boss(); // bốc Boss kế tiếp NGAY (không đợi lúc giao diện vẽ lại) — Đấu Online cần thứ tự ngẫu nhiên cố định
  }
  async function bossHit(s, code, rule, dmg) {
    const r = { side: s.key, name: who(s), counter: '', absorbed: 0, hp: 0, status: '' };
    const ax = rule.antiox && s.shields.find(z => z.antiox);
    if (ax) { await breakShield(s, ax); r.counter = 'Khiên chống oxy hóa'; log(`${who(s)}: Khiên chống oxy hóa hóa giải hoàn toàn ${BOSS_BY[code].name}.`, s === G.p ? 'good' : ''); H.fx(s.key, 'HÓA GIẢI BOSS!', 'counter'); return r; }
    const ct = s.hand.find(c => rule.counters.includes(c.code));
    if (ct) { discardCard(s, ct); r.counter = ct.def.name; log(`${who(s)} dùng <b>${esc(ct.def.name)}</b> trên tay hóa giải đòn Boss!`, s === G.p ? 'good' : ''); H.fx(s.key, 'HÓA GIẢI BOSS!', 'counter'); return r; }
    let left = dmg;
    for (const sh of [...s.shields].sort((a, b) => a.dur - b.dur)) {
      if (!left) break;
      const take = Math.min(left, sh.dur);
      sh.dur -= take; left -= take; r.absorbed += take;
      if (sh.dur <= 0) await breakShield(s, sh, { byEnemy: false, shatter: true });
    }
    if (r.absorbed) { log(`${who(s)}: Khiên đỡ ${r.absorbed} sát thương.`, s === G.p ? 'good' : ''); H.fx(s.key, `CHẶN ${r.absorbed}!`, 'block', 'sh'); }
    if (left) {
      r.hp = loseHP(s, left, BOSS_BY[code].name);
      if (r.hp && rule.status && !hasTox(s, rule.status) && !G.over) {
        attachTox(s, inst(rule.status), { ttl: rule.statusTtl ?? null, fee: rule.statusFee ?? (BY[rule.status].fee || 0) });
        r.status = BY[rule.status].name;
      }
    }
    return r;
  }

  /* ---------- AI ---------- */
  function aiValue(s, c) {
    const e = EFFECTS[c.code]; if (!e) return 0;
    try { return e.ai ? e.ai(s, other(s), c) : 2; } catch { return 1; }
  }
  const TOX_WEIGHT = { 'M4-36': 7, 'M4-40': 5, 'M4-44': 6, 'M4-45': 7, 'M4-42': 3, 'M4-51': 7 };
  function aiCandidates(s) {
    const o = other(s), out = [];
    for (const c of s.hand) {
      if (playBlock(s, c)) continue;
      let v = aiValue(s, c);
      if (G.clock <= 2 && BOSS_RULE[G.boss()].counters.includes(c.code)) v -= 8; // giữ lá khắc chế Boss
      out.push({ v, label: c.def.name, run: () => playCard(s, c) });
    }
    for (const t of s.toxins) {
      if (!t.fee || t.fee > s.ap) continue;
      let v = TOX_WEIGHT[t.code] || 3;
      if (t.code === 'M4-42' && s.hp <= 5) v += 5;
      if (t.code === 'M4-45' && !s.hand.some(c => GLUCOSE_CARDS.has(c.code))) v -= 4;
      out.push({ v, label: 'gỡ ' + t.card.def.name, run: async () => { await H.flash(t.card, s, `AI trả ${t.fee} AP gỡ ${t.card.def.name}`); const ok = payFee(s, t); await H.flashEnd(); return ok; } });
    }
    if (canActive(s)) {
      const want = s.hand.some(c => !lockReason(s, c) && costOf(s, c) > s.ap && costOf(s, c) <= s.ap + 2 && aiValue(s, c) >= 6);
      if (want && !danger(s)) out.push({ v: 4, label: 'Nội tại', run: () => useActive(s) });
    }
    return out;
  }
  /* cfg.aiSkill (0–1, mặc định 1): độ khéo của AI Đấu trường. Mỗi bước, với xác suất (1 − skill)
     AI chọn ngẫu nhiên 1 hành động hợp lệ (thay vì hành động điểm cao nhất) hoặc dừng lượt sớm. */
  async function aiTurn(s) {
    const skill = G.cfg && G.cfg.aiSkill != null ? Math.max(0, Math.min(1, G.cfg.aiSkill)) : 1;
    for (let guard = 0; guard < 12 && !G.over && G.turn === s; guard++) {
      const cands = aiCandidates(s).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
      if (!cands.length) break;
      let choice = cands[0];
      if (skill < 1 && Math.random() > skill) {
        if (guard > 0 && Math.random() < 0.35) break; // "lóng ngóng": kết thúc lượt sớm
        choice = pick(cands);
      }
      const ok = await choice.run();
      H.render();
      if (!ok) break;
    }
  }

  /* ---------- Kết thúc ---------- */
  function checkEnd() {
    if (G.over) return true;
    const pd = G.p.hp <= 0, ad = G.a.hp <= 0;
    if (!pd && !ad) return false;
    G.over = true; G.turn = null;
    if (G.online) {
      // Hai máy cùng tính ra một kết quả: cùng gục → bên còn HP cao hơn thắng; bằng nhau = hòa.
      const me = G.p, op = G.a;
      const winner = me.hp > op.hp ? me : op.hp > me.hp ? op : null;
      log(winner === me ? `${esc(op.label)} sụp đổ — <b>BẠN THẮNG!</b>` : winner ? `Tế bào của bạn sụp đổ — <b>${esc(op.label)} THẮNG.</b>` : 'Cả hai Tế bào cùng sụp đổ — HÒA!', winner === me ? 'good' : winner ? 'bad' : 'sys');
      me.hp = Math.max(0, me.hp); op.hp = Math.max(0, op.hp);
      H.render();
      setTimeout(() => H.end({ online: true, reason: 'hp', outcome: winner === me ? 'win' : winner ? 'lose' : 'draw', round: G.round,
        hp: me.hp, hpMax: me.hpMax, aiHp: op.hp, aiHpMax: op.hpMax }), 600);
      return true;
    }
    if (G.pvp) {
      // Cả hai cùng về 0 trong 1 đòn (Boss) → bên còn nhiều HP hơn thắng; bằng nhau = hòa.
      const A = G.first, Z = G.second;
      const winner = A.hp > Z.hp ? A : Z.hp > A.hp ? Z : null;
      log(winner ? `${esc(other(winner).label)} sụp đổ — <b>${esc(winner.label)} THẮNG!</b>` : 'Cả hai Tế bào cùng sụp đổ — HÒA!', 'good');
      for (const s of [A, Z]) s.hp = Math.max(0, s.hp);
      H.render();
      setTimeout(() => H.end({ pvp: true, round: G.round, winner: winner ? (winner === A ? 1 : 2) : 0,
        sides: [A, Z].map(s => ({ label: s.label, cell: s.cell.name, hp: s.hp, hpMax: s.hpMax })) }), 600);
      return true;
    }
    const win = ad && (!pd || G.p.hp > G.a.hp);
    G.p.hp = Math.max(0, G.p.hp); G.a.hp = Math.max(0, G.a.hp);
    log(win ? `AI ${G.a.cell.name} sụp đổ — BẠN THẮNG!` : 'Tế bào của bạn sụp đổ — THẤT BẠI.', win ? 'good' : 'bad');
    H.render();
    setTimeout(() => H.end({ win, round: G.round, hp: G.p.hp, hpMax: G.p.hpMax, aiHp: G.a.hp, aiHpMax: G.a.hpMax }), 600);
    return true;
  }

  /* ---------- Khởi tạo ---------- */
  /* cfg: { playerCell, deck:[mã], aiCell, aiDeck?:[mã], bosses:[mã] | 'random', station? }
     Đấu 2 Người: thêm pvp:true, names:[tên NC1, tên NC2] (aiCell/aiDeck = Người chơi 2; không áp luật AI). */
  async function start(cfg) {
    if (cfg.online) return startOnline(cfg);
    rnd = Math.random;
    const bossList = cfg.bosses, pvp = !!cfg.pvp, rl = pvp ? {} : cfg.rules || {};
    G = {
      round: 1, clock: cfg.bossEvery || 4, bossEvery: cfg.bossEvery || 4, rules: rl, strikes: 0, bossIdx: 0, over: false, turn: null, env: {}, cfg, pvp,
      p: makeSide('p', cfg.playerCell, cfg.deck),
      a: makeSide('a', cfg.aiCell, cfg.aiDeck || expand(AI_DECKS[cfg.aiCell]), { hp: rl.aiHp || (CELL_BY[cfg.aiCell].hp + (rl.aiHpBonus || 0)), apStart: rl.aiAp || 0 }),
      bossSeq: [],
    };
    G.first = G.p; G.second = G.a;
    if (pvp) { G.p.label = (cfg.names && cfg.names[0]) || 'Người chơi 1'; G.a.label = (cfg.names && cfg.names[1]) || 'Người chơi 2'; G.p.seat = 1; G.a.seat = 2; }
    G.boss = () => {
      if (bossList !== 'random') return bossList[G.bossIdx % bossList.length];
      while (G.bossSeq.length <= G.bossIdx) G.bossSeq.push(pick(Object.keys(BOSS_RULE)));
      return G.bossSeq[G.bossIdx];
    };
    draw(G.p, 5, true); draw(G.a, 5, true);
    G.p.hand.forEach(c => { c.fresh = false; });
    log(pvp ? `<b>${esc(G.p.label)}</b> (${esc(G.p.cell.name)}) đối đầu <b>${esc(G.a.label)}</b> (${esc(G.a.cell.name)}) — Đấu 2 Người cùng máy. Bên nào về 0 HP trước sẽ thua.`
      : `<b>${esc(G.p.cell.name)}</b> (Bạn) đối đầu <b>AI ${esc(G.a.cell.name)}</b>. Bên nào về 0 HP trước sẽ thua.`, 'sys');
    log(`Boss Môi trường <b>${esc(BOSS_BY[G.boss()].name)}</b> giáng đòn lên cả hai bên cuối mỗi ${G.bossEvery} lượt${bossList !== 'random' && bossList.length > 1 ? ' (luân phiên: ' + bossList.map(b => esc(BOSS_BY[b].name)).join(' → ') + ')' : bossList === 'random' ? ' (xoay vòng ngẫu nhiên)' : ''}.`, 'boss');
    if (cfg.ruleText && cfg.ruleText.length) log(`Luật Trạm: <b>${cfg.ruleText.map(esc).join(' · ')}</b>`, 'boss');
    H.render();
    await beginTurn(G.p);
  }

  /* Đấu Online. cfg: { online:true, seed, local:'host'|'guest', net:{send(t,d), recv(t)},
       host:{name, cell, deck:[mã]}, guest:{...} }. Hai máy dựng trận theo CÙNG một thứ tự (chủ phòng trước, khách sau)
     với cùng hạt giống → cọc bài, mã uid từng lá và mọi lần rút ngẫu nhiên trùng khớp. Chỉ khác chỗ ngồi hiển thị. */
  async function startOnline(cfg) {
    rnd = seeded(cfg.seed);
    uidSeq = 1;
    cfg.bosses = 'random'; // giao diện đọc cfg.bosses để ghi "xoay vòng"
    const hs = makeSide('p', cfg.host.cell, cfg.host.deck), gs = makeSide('a', cfg.guest.cell, cfg.guest.deck);
    hs.label = cfg.host.name; gs.label = cfg.guest.name;
    const meHost = cfg.local === 'host', me = meHost ? hs : gs, op = meHost ? gs : hs;
    me.key = 'p'; op.key = 'a'; op.remote = true;
    G = {
      round: 1, clock: 4, bossEvery: 4, rules: {}, strikes: 0, bossIdx: 0, over: false, turn: null, env: {}, cfg, pvp: false,
      online: true, net: cfg.net, p: me, a: op, first: hs, second: gs, bossSeq: [],
    };
    G.boss = () => {
      while (G.bossSeq.length <= G.bossIdx) G.bossSeq.push(pick(Object.keys(BOSS_RULE)));
      return G.bossSeq[G.bossIdx];
    };
    G.boss(); // bốc trước Boss đầu tiên ngay lúc dựng trận (cùng vị trí trong chuỗi ngẫu nhiên ở cả hai máy)
    draw(hs, 5, true); draw(gs, 5, true);
    me.hand.forEach(c => { c.fresh = false; });
    log(`<b>${esc(me.label)}</b> (Bạn · ${esc(me.cell.name)}) đối đầu <b>${esc(op.label)}</b> (${esc(op.cell.name)}) — Solo 1v1 Online. Bên nào về 0 HP trước sẽ thua.`, 'sys');
    log(`<b>${esc(hs.label)}</b> (chủ phòng) đi trước. Mỗi lượt có ${cfg.turnSec || 45} giây.`, 'sys');
    log(`Boss Môi trường <b>${esc(BOSS_BY[G.boss()].name)}</b> giáng đòn lên cả hai bên cuối mỗi 4 lượt (xoay vòng ngẫu nhiên).`, 'boss');
    H.render();
    await beginTurn(G.first);
  }
  /* Dấu vân tay trạng thái (so khớp hai máy khi kết thúc lượt — phát hiện lệch đồng bộ). */
  function fingerprint() {
    if (!G) return '';
    const side = s => [s.hp, s.ap, s.deck.length, s.hand.map(c => c.uid).join('.'), s.grave.length, s.shields.map(x => x.uid + ':' + x.dur).join('.'), s.toxins.length, s.traps.length].join('|');
    return [G.round, G.clock, side(G.first), side(G.second)].join('#');
  }
  /* Kết thúc trận từ bên ngoài engine (đầu hàng, mất kết nối): khóa mọi thao tác. */
  function halt() { if (G) { G.over = true; G.turn = null; } }

  window.MET4Battle = {
    H, start, get G() { return G; }, BY, CELL_BY, BOSS_BY, BOSS_RULE, RED, AI_DECKS, expand,
    costOf, playBlock, playCard, payFee, canActive, useActive, endTurn, toxRule, toxLife, handMax, redDmg,
    isRed, isGreen, isYellow, isAttack, ZONE_NAME, passivesOn, rule, fingerprint, halt,
    endPlayerTurn: () => (G && G.turn === G.p ? endTurn(G.p) : null),
  };
})();
