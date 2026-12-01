/* MET-4 · Lớp dữ liệu tiến độ người chơi (localStorage).
 * Mọi màn hình (Sảnh, Bộ bài, Tiệm, Phòng Lab, Phiêu lưu, Trận đấu) đọc/ghi qua window.MET4Store.
 * Phát sự kiện 'met4:change' (detail = profile) mỗi khi dữ liệu đổi. */
(function () {
  'use strict';
  const KEY = 'met4.profile.v1';
  const DEMO_BACKUP_KEY = 'met4.profile.v1.preDemo';
  const D = window.MET4_DATA || { cards: [], cells: [] };
  const BY = Object.fromEntries(D.cards.map(c => [c.code, c]));

  const DEFAULT_NAME = 'Đặc vụ Sinh học';
  const MAX_LEVEL = 30;
  const STATION_COUNT = 9;
  const UT_CELL = 'M4-TB04'; // Đặc vụ Tế bào Ung thư: mở ở VIP 3 (hoặc Demo)
  const DECK_MIN = 15, DECK_MAX = 30;
  /* 3 ô Bộ bài độc lập. profile.deck luôn là bí danh (cùng object) của profile.decks[deckSlot].cards. */
  const DECK_SLOT_NAMES = ['Bộ 1 - Cân bằng', 'Bộ 2 - Độc tố', 'Bộ 3 - Săn Boss'];
  const DECK_NAME_MAX = 24;
  /* Khóa localStorage KHÔNG đưa vào Mã Lưu (dữ liệu tạm của 1 trận). */
  const TRANSIENT_KEYS = new Set(['met4.battle.last', 'met4.battle.config', 'met4.battle.pvp']);
  /* met4.cloud.* = cờ đồng bộ của riêng máy này (chủ dữ liệu, mốc đã đồng bộ, chế độ Khách) — không đóng gói, không bị Nhập Mã Lưu xóa. */
  const isLocalOnly = k => TRANSIENT_KEYS.has(k) || k.startsWith('met4.cloud.');
  const SAVE_PREFIX = 'MET4SAVE.';

  /* Bộ khởi đầu: 18 lá cơ bản (mã thẻ → số bản). Cũng là Bộ bài ra trận mặc định.
     Balance v1.1: 3 Năng lượng (17%) · 8 Tấn công (44%) · 7 Phòng thủ (39%) — trước: 3 · 3 · 12. */
  const STARTER = {
    'M4-01': 3, // Glucose
    'M4-08': 2, // Axit Béo
    'M4-02': 1, // Hexokinase
    'M4-17': 1, // Chu trình Ure
    'M4-03': 1, // PFK-1
    'M4-09': 1, // LPL
    'M4-18': 1, // α-Keto Acid
    'M4-38': 2, // Amoniac
    'M4-37': 2, // Acid Uric
    'M4-41': 1, // Bilirubin
    'M4-43': 1, // Ion H+
    'M4-42': 1, // Thể Ketone
    'M4-56': 1, // Toan Lactic Cấp (thẻ hạng nặng)
  };
  /* Quà bản cân bằng v1.1 cho hồ sơ cũ (1 lần): thêm các lá tấn công của Bộ khởi đầu mới vào kho thẻ. */
  const BALANCE_GIFT = { 'M4-56': 1, 'M4-38': 1, 'M4-37': 1, 'M4-41': 1, 'M4-43': 1 };
  const PATCH = 1;

  /* Quà Điểm danh 7 ngày. */
  const CHECKIN_REWARDS = [
    { day: 1, type: 'atp', amount: 200, label: '200 Xu ATP' },
    { day: 2, type: 'card', pool: 'green', label: '1 lá Xanh lá ngẫu nhiên' },
    { day: 3, type: 'nad', amount: 30, label: '30 Tinh thể NAD+' },
    { day: 4, type: 'atp', amount: 350, label: '350 Xu ATP' },
    { day: 5, type: 'card', pool: 'yellow', label: '1 lá Vàng ngẫu nhiên' },
    { day: 6, type: 'nad', amount: 50, label: '50 Tinh thể NAD+' },
    { day: 7, type: 'bundle', pool: 'hormone', amount: 100, label: '1 lá Hormone hiếm + 100 NAD+' },
  ];

  const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const expToNext = level => 60 + level * 40;

  /* Thẻ Tím (Thảm họa) thuộc phe Boss — không lắp vào bộ bài người chơi. */
  // Ngoại lệ: Bệnh Gout Cấp — bán trong Tiệm / Gói Hủy Diệt, dùng như thẻ tấn công.
  const PLAYABLE_PURPLE = new Set(['M4-51']);
  const deckable = c => !!c && (c.color !== 'Tím' || PLAYABLE_PURPLE.has(c.code));

  function defaults() {
    const decks = DECK_SLOT_NAMES.map(name => ({ name, cards: { ...STARTER } }));
    return {
      version: 2,
      decks, deckSlot: 0, deck: decks[0].cards,
      name: DEFAULT_NAME,
      level: 1,
      exp: 0,
      atp: 300,
      nad: 20,
      cell: 'M4-TB01',
      checkin: { claimed: 0, last: null }, // claimed = số ngày đã nhận trong chu kỳ 7 ngày hiện tại
      owned: { ...STARTER },
      stations: [1],
      cleared: [],
      // ctump = id các câu đề thi CTUMP đã làm đúng; mockDay = ngày đã nhận thưởng Thi thử (≥80%)
      lab: { quizDay: null, quizRounds: 0, puzzles: [], ctump: [], mockDay: null },
      // Hướng dẫn Tân thủ: đã xem xong Sảnh / Bàn đấu, đã nhận Quà Tân Thủ
      tutorial: { tutorialLobbyDone: false, tutorialBattleDone: false, lobbyGift: false },
      pay: { vnd: 0, firstPaid: false, firstClaimed: false, tiers: [], packs: [], monthUntil: 0, orders: 0 },
      gacha: { trialDay: null, trialUsed: 0, pity: 0, tickets: 0, opened: 0 },
      frames: ['default'], frame: 'default', titles: [], title: '',
      // Đấu trường Leo Rank: điểm, chuỗi thắng, bậc đã nhận thưởng, 3 đối thủ đang chờ, lượt Làm mới trong ngày
      arena: { pts: 0, streak: 0, best: 0, wins: 0, losses: 0, ranks: [0], opps: [], refreshDay: null, refreshUsed: 0, pending: null },
      // Solo 1v1 Online: thành tích + phòng đã nhận thưởng (chống nhận 2 lần) + số trận có thưởng trong ngày `day`
      pvpOnline: { wins: 0, losses: 0, draws: 0, rooms: [], day: null, rewarded: 0 },
      // Nhiệm vụ Hàng ngày: bộ đếm của ngày `day`, nhiệm vụ đã nhận, mốc ngày đã nhận
      quests: { day: null, prog: { adv: 0, arena: 0, ctump: 0, box: 0 }, claimed: [], miles: [] },
      ach: [], // id Thành tựu đã nhận thưởng
      stats: { wins: 0 }, // tổng trận thắng mọi chế độ
      demo: false,
      patch: PATCH, // bản cân bằng đã nhận quà (hồ sơ mới đã có sẵn Bộ khởi đầu mới)
      createdAt: Date.now(),
    };
  }

  const intMap = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {})
    .filter(([k]) => BY[k]).map(([k, v]) => [k, Math.max(0, Math.floor(Number(v) || 0))]).filter(([, v]) => v > 0));
  const stationList = a => Array.isArray(a) ? [...new Set(a.map(Number))].filter(n => n >= 1 && n <= STATION_COUNT).sort((x, y) => x - y) : [];
  const strList = a => (Array.isArray(a) ? [...new Set(a.filter(x => typeof x === 'string'))] : []);

  function sanitize(p) {
    const d = defaults();
    if (!p || typeof p !== 'object') return d;
    const out = { ...d, ...p, version: 2 };
    out.name = String(out.name || DEFAULT_NAME).slice(0, 20);
    for (const k of ['level', 'exp', 'atp', 'nad']) out[k] = Math.max(0, Math.floor(Number(out[k]) || 0));
    out.level = Math.min(MAX_LEVEL, Math.max(1, out.level));
    if (!D.cells.some(c => c.code === out.cell)) out.cell = d.cell;
    out.checkin = { ...d.checkin, ...(p.checkin || {}) };
    out.owned = p.owned ? intMap(p.owned) : d.owned;
    if (p.owned && !(Number(p.patch) >= PATCH)) {
      for (const [k, n] of Object.entries(BALANCE_GIFT)) if (BY[k]) out.owned[k] = (out.owned[k] || 0) + n;
    }
    out.patch = PATCH;
    // Bộ bài: chỉ thẻ đã sở hữu, không vượt số lá sở hữu, không có thẻ Tím (trừ Gout Cấp).
    const clipDeck = src => Object.fromEntries(Object.entries(intMap(src))
      .filter(([k]) => deckable(BY[k]))
      .map(([k, v]) => [k, Math.min(v, out.owned[k] || 0)]).filter(([, v]) => v > 0));
    // 3 ô Bộ bài. Hồ sơ cũ (chỉ có `deck`) → ô 1 giữ bộ cũ, ô 2–3 lấy Bộ khởi đầu.
    const slots = Array.isArray(p.decks) ? p.decks : null;
    out.deckSlot = slots ? Math.min(DECK_SLOT_NAMES.length - 1, Math.max(0, Math.floor(Number(p.deckSlot) || 0))) : 0;
    out.decks = DECK_SLOT_NAMES.map((def, i) => {
      const s = slots && slots[i] && typeof slots[i] === 'object' ? slots[i] : null;
      const name = s && typeof s.name === 'string' && s.name.trim() ? s.name.replace(/\s+/g, ' ').trim().slice(0, DECK_NAME_MAX) : def;
      const cards = s ? clipDeck(s.cards) : clipDeck(i === 0 && p.deck ? p.deck : STARTER);
      return { name, cards };
    });
    out.deck = out.decks[out.deckSlot].cards;
    out.stations = stationList(p.stations);
    if (!out.stations.length) out.stations = [1];
    out.cleared = stationList(p.cleared);
    const lab = p.lab || {};
    out.lab = { quizDay: lab.quizDay || null, quizRounds: Math.max(0, Number(lab.quizRounds) || 0), puzzles: Array.isArray(lab.puzzles) ? [...new Set(lab.puzzles)] : [],
      ctump: strList(lab.ctump), mockDay: typeof lab.mockDay === 'string' ? lab.mockDay : null };
    const tu = p.tutorial || {};
    out.tutorial = Object.fromEntries(Object.keys(d.tutorial).map(k => [k, tu[k] === true]));
    const pay = { ...d.pay, ...(p.pay || {}) };
    pay.vnd = Math.max(0, Math.floor(Number(pay.vnd) || 0));
    pay.tiers = strList(pay.tiers); pay.packs = strList(pay.packs);
    pay.monthUntil = Number(pay.monthUntil) || 0;
    out.pay = pay;
    const ga = { ...d.gacha, ...(p.gacha || {}) };
    for (const k of ['trialUsed', 'pity', 'tickets', 'opened']) ga[k] = Math.max(0, Math.floor(Number(ga[k]) || 0));
    out.gacha = ga;
    out.frames = [...new Set(['default', ...strList(p.frames)])];
    if (!out.frames.includes(out.frame)) out.frame = 'default';
    out.titles = strList(p.titles);
    if (!out.titles.includes(out.title)) out.title = '';
    const num = v => Math.max(0, Math.floor(Number(v) || 0));
    const ar = { ...d.arena, ...(p.arena || {}) };
    for (const k of ['pts', 'streak', 'best', 'wins', 'losses', 'refreshUsed']) ar[k] = num(ar[k]);
    ar.ranks = [...new Set([0, ...(Array.isArray(ar.ranks) ? ar.ranks.map(Number).filter(n => n >= 0 && n <= 4) : [])])];
    ar.opps = Array.isArray(ar.opps) ? ar.opps.filter(o => o && typeof o === 'object' && D.cells.some(c => c.code === o.cell)) : [];
    if (!ar.pending || typeof ar.pending !== 'object') ar.pending = null;
    out.arena = ar;
    const po = { ...d.pvpOnline, ...(p.pvpOnline || {}) };
    for (const k of ['wins', 'losses', 'draws', 'rewarded']) po[k] = num(po[k]);
    po.rooms = strList(po.rooms).slice(-50);
    po.day = typeof po.day === 'string' ? po.day : null;
    out.pvpOnline = po;
    const qs = p.quests || {};
    out.quests = { day: typeof qs.day === 'string' ? qs.day : null,
      prog: Object.fromEntries(Object.keys(d.quests.prog).map(k => [k, num((qs.prog || {})[k])])),
      claimed: strList(qs.claimed), miles: Array.isArray(qs.miles) ? [...new Set(qs.miles.map(Number))] : [] };
    out.ach = strList(p.ach);
    // Hồ sơ cũ chưa có thống kê: lấy số Trạm đã thắng làm mốc khởi đầu
    out.stats = { wins: p.stats ? num(p.stats.wins) : out.cleared.length };
    return out;
  }

  function read(key) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch { return null; }
  }

  let profile = sanitize(read(KEY));

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch { /* bộ nhớ đầy / chế độ riêng tư */ }
    window.dispatchEvent(new CustomEvent('met4:change', { detail: profile }));
  }
  save();

  /* ---------- Thẻ ---------- */
  const POOLS = {
    green: c => c.color === 'Xanh lá',
    yellow: c => c.color === 'Vàng',
    hormone: c => c.color === 'Vàng (Hormone)',
    red: c => c.color === 'Đỏ',
    purple: c => c.color === 'Tím',
    lipid: c => c.system === 'Lipid' && deckable(c) && c.color !== 'Đỏ',
  };

  /* Rút 1 thẻ ngẫu nhiên từ một nhóm, ưu tiên thẻ chưa sở hữu / còn thiếu so với số lượng chuẩn. */
  function randomCard(pool) {
    const list = D.cards.filter(POOLS[pool] || (() => true));
    if (!list.length) return null;
    const unowned = list.filter(c => !profile.owned[c.code]);
    const missing = list.filter(c => (profile.owned[c.code] || 0) < Math.max(1, c.qty));
    const src = unowned.length ? unowned : missing.length && Math.random() < 0.7 ? missing : list;
    return src[Math.floor(Math.random() * src.length)];
  }

  const deckTotal = () => Object.values(profile.deck).reduce((a, b) => a + b, 0);
  const slotTotal = i => Object.values((profile.decks[i] || { cards: {} }).cards).reduce((a, b) => a + b, 0);
  /* Thay toàn bộ bộ bài đang chọn (giữ bí danh profile.deck ↔ decks[deckSlot].cards). */
  function setActiveDeck(cards) { profile.decks[profile.deckSlot].cards = cards; profile.deck = cards; }

  /* Phân tích chiến thuật 1 ô Bộ bài: tỷ lệ màu + cảnh báo.
     bosses = danh sách mã Boss sẽ gặp (mặc định cả 3). Trả về { total, valid, mix, pct, notes:[{lvl, text}], ready }. */
  function deckReport(i = profile.deckSlot, bosses = null) {
    const C = window.MET4Content || {}, cards = (profile.decks[i] || { cards: {} }).cards;
    const mix = { green: 0, yellow: 0, red: 0 };
    const roles = { energy: 0, atk: 0, def: 0 }; // Balance v1.1: Năng lượng / Tấn công / Phòng thủ
    let total = 0;
    for (const [k, n] of Object.entries(cards)) {
      const c = BY[k]; if (!c) continue;
      total += n;
      const role = C.roleOf ? C.roleOf(c) : null; if (role) roles[role] += n;
      if (c.color === 'Xanh lá') mix.green += n;
      else if ((c.color || '').startsWith('Vàng')) mix.yellow += n;
      else mix.red += n; // Đỏ + Gout Cấp (thẻ Tím dùng như đòn tấn công)
    }
    const pct = Object.fromEntries(Object.entries(mix).map(([k, v]) => [k, total ? Math.round(v / total * 100) : 0]));
    const valid = total >= DECK_MIN && total <= DECK_MAX;
    const notes = [];
    if (total < DECK_MIN) notes.push({ lvl: 'bad', text: `Thiếu ${DECK_MIN - total} lá — bộ bài cần tối thiểu ${DECK_MIN} lá.` });
    if (total) {
      if (mix.green / total < 0.3) notes.push({ lvl: 'warn', text: `Thiếu thẻ Khiên (Xanh) — mới ${pct.green}%, nên từ 30% để đỡ đòn Độc tố và Boss.` });
      if (mix.yellow / total < 0.15) notes.push({ lvl: 'warn', text: `Ít Enzyme/Hormone (Vàng) — mới ${pct.yellow}%, khó đổi Khiên ↔ AP và giải độc.` });
      if (!mix.red) notes.push({ lvl: 'warn', text: 'Chưa có Độc tố (Đỏ) — không có cách gây sát thương lên đối thủ.' });
      else if (mix.red / total > 0.6) notes.push({ lvl: 'warn', text: `Quá nhiều Độc tố (${pct.red}%) — dễ thiếu Khiên khi Boss giáng đòn.` });
      else if (roles.atk / total < 0.25) notes.push({ lvl: 'warn', text: `Ít thẻ tấn công (${Math.round(roles.atk / total * 100)}%) — nên 40–45% để chủ động hạ đối thủ thay vì chỉ cầm cự dưới đòn Boss.` });
      if (roles.energy / total > 0.3) notes.push({ lvl: 'warn', text: `Nhiều thẻ sinh AP (${Math.round(roles.energy / total * 100)}%) — AP dư không có chỗ xả; thêm thẻ tấn công hạng nặng hoặc dùng Quá tải.` });
      const KC = C.BOSS_COUNTERS || {}, list = bosses && bosses !== 'random' ? bosses : (C.BOSS_POOL || Object.keys(KC));
      const bossName = code => ((D.bosses || []).find(b => b.code === code) || { name: code }).name;
      const miss = [...new Set(list)].filter(b => KC[b] && !KC[b].some(k => cards[k]));
      if (miss.length) notes.push({ lvl: 'warn', text: `Chưa có Enzyme khắc chế Boss: ${miss.map(bossName).join(', ')}.` });
    }
    const ready = valid && !notes.length;
    if (ready) notes.push({ lvl: 'ok', text: 'Đủ tiêu chuẩn ra trận — tỷ lệ màu cân đối, có lá khắc chế Boss.' });
    else if (valid) notes.push({ lvl: 'info', text: 'Bộ bài hợp lệ, vẫn ra trận được — cân nhắc các gợi ý trên.' });
    const rolePct = Object.fromEntries(Object.entries(roles).map(([k, v]) => [k, total ? Math.round(v / total * 100) : 0]));
    return { total, valid, mix, pct, roles, rolePct, notes, ready };
  }

  /* ---------- Sao lưu dữ liệu (Mã Lưu Base64, không cần server) ---------- */
  const b64enc = s => { const b = new TextEncoder().encode(s); let bin = ''; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(bin); };
  const b64dec = s => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s), ch => ch.charCodeAt(0)));
  /* Gói toàn bộ khóa met4.* (trừ dữ liệu tạm & cờ đồng bộ) thành { app, v, at, data:{khóa: chuỗi} }.
     Dùng chung cho Mã Lưu và Cloud Save. Ghi hồ sơ xuống đĩa nhưng KHÔNG phát met4:change (tránh vòng lặp tự lưu). */
  function snapshot() {
    try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch { /* bỏ qua */ }
    const data = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('met4.') && !isLocalOnly(k)) data[k] = localStorage.getItem(k);
      }
    } catch { /* bỏ qua */ }
    if (!data[KEY]) data[KEY] = JSON.stringify(profile);
    return { app: 'MET-4', v: 1, at: Date.now(), data };
  }
  function exportSave() {
    save(); // ghi bản mới nhất trước khi đóng gói
    return SAVE_PREFIX + b64enc(JSON.stringify(snapshot()));
  }
  /* Giải mã + kiểm tra Mã Lưu. Trả về { ok, error } hoặc { ok, pack, info:{name, level, cards, at} } — CHƯA ghi gì. */
  function parseSave(code) {
    const raw = String(code || '').replace(/\s+/g, '');
    if (!raw) return { ok: false, error: 'Chưa dán Mã Lưu.' };
    let pack;
    try { pack = JSON.parse(b64dec(raw.startsWith(SAVE_PREFIX) ? raw.slice(SAVE_PREFIX.length) : raw)); }
    catch { return { ok: false, error: 'Mã Lưu không hợp lệ — không giải mã được Base64/JSON. Hãy sao chép lại trọn vẹn mã.' }; }
    return parsePack(pack);
  }
  /* Kiểm tra 1 gói dữ liệu (đã giải mã) — dùng cho cả Mã Lưu lẫn save_data trên đám mây. */
  function parsePack(pack) {
    if (!pack || pack.app !== 'MET-4' || !pack.data || typeof pack.data !== 'object') return { ok: false, error: 'Đây không phải Mã Lưu của MET-4.' };
    let prof;
    try { prof = JSON.parse(pack.data[KEY]); } catch { prof = null; }
    if (!prof || typeof prof !== 'object' || Array.isArray(prof) || typeof prof.owned !== 'object' || !('level' in prof))
      return { ok: false, error: 'Mã Lưu thiếu hồ sơ người chơi hợp lệ.' };
    for (const [k, v] of Object.entries(pack.data)) if (!k.startsWith('met4.') || typeof v !== 'string') return { ok: false, error: `Mã Lưu chứa khóa dữ liệu lạ (${String(k).slice(0, 40)}).` };
    const s = sanitize(prof);
    return { ok: true, pack, info: { name: s.name, level: s.level, cards: Object.values(s.owned).reduce((a, b) => a + b, 0), cleared: s.cleared.length, at: Number(pack.at) || 0 } };
  }
  /* Ghi đè dữ liệu bằng Mã Lưu đã kiểm tra. Người gọi tự tải lại trang. */
  function importSave(code) { return applyPack(parseSave(code)); }
  /* Ghi đè bằng gói save_data tải từ đám mây. Người gọi tự tải lại trang. */
  function importPack(pack) { return applyPack(parsePack(pack)); }
  function applyPack(r) {
    if (!r.ok) return r;
    try {
      const old = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('met4.') && !k.startsWith('met4.cloud.')) old.push(k); }
      old.forEach(k => localStorage.removeItem(k));
      const prof = sanitize(JSON.parse(r.pack.data[KEY]));
      for (const [k, v] of Object.entries(r.pack.data)) if (k !== KEY && !isLocalOnly(k)) localStorage.setItem(k, v);
      localStorage.setItem(KEY, JSON.stringify(prof));
      profile = prof;
    } catch { return { ok: false, error: 'Trình duyệt không cho ghi dữ liệu (bộ nhớ đầy hoặc chế độ riêng tư).' }; }
    return r;
  }

  /* Thêm thẻ vào bộ sưu tập; autoDeck = tự lắp luôn vào Bộ bài nếu còn chỗ. */
  function addCard(code, n = 1, autoDeck = false) {
    profile.owned[code] = (profile.owned[code] || 0) + n;
    if (autoDeck && deckable(BY[code])) {
      const room = Math.max(0, DECK_MAX - deckTotal());
      const add = Math.min(n, room);
      if (add) profile.deck[code] = (profile.deck[code] || 0) + add;
      return add;
    }
    return 0;
  }

  /* ---------- EXP / Cấp ---------- */
  function addExp(n) {
    let ups = 0;
    profile.exp += n;
    while (profile.level < MAX_LEVEL && profile.exp >= expToNext(profile.level)) {
      profile.exp -= expToNext(profile.level);
      profile.level++;
      ups++;
    }
    if (profile.level >= MAX_LEVEL) profile.exp = 0;
    return ups;
  }

  /* Trao thưởng gộp: { atp, nad, exp, cards:[code] } → trả về { levelUps, cards:[def] } */
  function applyReward(r) {
    if (r.atp) profile.atp += r.atp;
    if (r.nad) profile.nad += r.nad;
    const cards = (r.cards || []).map(code => { addCard(code, 1, true); return BY[code]; }).filter(Boolean);
    const levelUps = r.exp ? addExp(r.exp) : 0;
    return { levelUps, cards };
  }

  /* ---------- Đề thi CTUMP ---------- */
  const CTUMP_REWARD = { firstAtp: 40, firstExp: 15, againAtp: 10, mockPct: 80, mockNad: 20, ticketPct: 95 };
  const TUTORIAL_GIFT_ATP = 150;
  /* Đánh dấu câu (và các câu trùng nội dung) đã chinh phục; trả về phần thưởng chưa cộng. */
  function ctumpGrant(ids) {
    bumpQuest('ctump');
    const list = profile.lab.ctump, first = !list.includes(ids[0]);
    for (const id of ids) if (!list.includes(id)) list.push(id);
    return first ? { atp: CTUMP_REWARD.firstAtp, exp: CTUMP_REWARD.firstExp, first: true } : { atp: CTUMP_REWARD.againAtp, exp: 0, first: false };
  }

  /* ---------- Điểm danh ---------- */
  function checkinState() {
    const claimedToday = profile.checkin.last === todayStr();
    let claimed = profile.checkin.claimed;
    if (claimed >= 7 && !claimedToday) claimed = 0; // đủ 7 ngày + sang ngày mới → chu kỳ mới
    return { claimed, claimedToday, nextDay: claimed + 1, canClaim: !claimedToday && claimed < 7 };
  }

  function claimCheckin() {
    const st = checkinState();
    if (!st.canClaim) return null;
    const reward = CHECKIN_REWARDS[st.nextDay - 1];
    const r = { exp: 20 };
    if (reward.type === 'atp') r.atp = reward.amount;
    if (reward.type === 'nad' || reward.type === 'bundle') r.nad = reward.amount;
    if (reward.type === 'card' || reward.type === 'bundle') { const c = randomCard(reward.pool); if (c) r.cards = [c.code]; }
    const month = monthActive();
    if (month) { r.atp = (r.atp || 0) + 100; r.nad = (r.nad || 0) + 30; }
    profile.checkin = { claimed: st.nextDay, last: todayStr() };
    const got = applyReward(r);
    save();
    return { reward, month, ...got };
  }

  /* ---------- Nạp giả lập · VIP · Gacha ---------- */
  const CT = () => window.MET4Content || {};
  const monthActive = () => profile.pay.monthUntil > Date.now();
  const vipPoints = () => Math.floor(profile.pay.vnd / 1000);
  function vipLevel() {
    const pts = vipPoints(); let lv = 0;
    for (const v of CT().VIP || []) if (pts >= v.pts) lv = v.lv;
    return lv;
  }
  const shopDiscount = () => (vipLevel() >= 5 ? 0.2 : vipLevel() >= 2 ? 0.1 : 0);
  const unlockFrame = id => { if (!profile.frames.includes(id)) profile.frames.push(id); };
  const unlockTitle = t => { if (t && !profile.titles.includes(t)) { profile.titles.push(t); if (!profile.title) profile.title = t; } };
  /* Quyền lợi theo cấp VIP mới đạt được (khung, danh hiệu). */
  function applyVipUnlocks() {
    if (vipLevel() >= 5) { unlockFrame('neon'); unlockTitle('Nhà Tài Trợ Y Sinh'); }
  }
  /* Thực hiện đơn mua (đã "thanh toán" giả lập). Trả về mô tả những gì nhận được. */
  function purchase(id) {
    const C = CT();
    const tier = (C.TOPUP || []).find(t => t.id === id);
    const pack = (C.PACKS || []).find(t => t.id === id);
    if (!tier && !pack) return null;
    const vnd = (tier || pack).vnd, before = vipLevel(), got = { lines: [], cards: [] };
    if (tier) {
      const first = !profile.pay.tiers.includes(id);
      const nad = tier.nad * (first ? 2 : 1);
      profile.nad += nad;
      if (first) profile.pay.tiers.push(id);
      got.lines.push(`+${nad} Tinh thể NAD+${first ? ' (x2 lần đầu)' : ''}`);
    } else if (pack.id === 'month') {
      profile.nad += 150;
      profile.pay.monthUntil = Math.max(Date.now(), profile.pay.monthUntil) + 30 * 864e5;
      got.lines.push('+150 Tinh thể NAD+', 'Thẻ Tháng Phòng Lab kích hoạt 30 ngày');
    } else {
      if (profile.pay.packs.includes(id)) return null;
      for (const code of pack.cards) { addCard(code, 1, true); got.cards.push(BY[code]); }
      got.lines.push(...pack.cards.map(c => `Thẻ ${BY[c].name}`));
    }
    if (pack && !pack.repeat && !profile.pay.packs.includes(id)) profile.pay.packs.push(id);
    profile.pay.vnd += vnd;
    profile.pay.orders += 1;
    if (!profile.pay.firstPaid) { profile.pay.firstPaid = true; got.firstUnlocked = true; }
    applyVipUnlocks();
    got.vipPoints = Math.floor(vnd / 1000);
    got.vipUp = vipLevel() > before ? vipLevel() : 0;
    save();
    return got;
  }
  function claimFirstGift() {
    const g = CT().FIRST_GIFT;
    if (!g || !profile.pay.firstPaid || profile.pay.firstClaimed) return null;
    profile.pay.firstClaimed = true;
    profile.gacha.tickets += g.tickets;
    unlockFrame(g.frame); profile.frame = g.frame;
    const got = applyReward({ atp: g.atp, nad: g.nad, cards: g.cards });
    save();
    return got;
  }
  /* Gacha */
  const trialMax = () => (vipLevel() >= 2 ? 2 : 1);
  function trialLeft() {
    if (profile.gacha.trialDay !== todayStr()) return trialMax();
    return Math.max(0, trialMax() - profile.gacha.trialUsed);
  }
  const pityMax = () => { const G = CT().GACHA || {}; return vipLevel() >= 4 ? G.pityVip4 : G.pity; };
  /* Thêm thẻ từ hộp: vượt số lượng tối đa CSV → quy đổi. Trả về {card, converted, atp, nad}. */
  function gachaGrant(code, rare) {
    const c = BY[code], max = Math.max(1, c.qty);
    if ((profile.owned[code] || 0) >= max) {
      if (rare) { profile.nad += 15; return { card: c, converted: true, nad: 15 }; }
      const atp = c.color === 'Xanh lá' ? 40 : 60;
      profile.atp += atp; return { card: c, converted: true, atp };
    }
    const isNew = !profile.owned[code];
    addCard(code, 1, true);
    return { card: c, converted: false, isNew };
  }
  const pickFrom = list => list[Math.floor(Math.random() * list.length)];
  function openBox(kind) {
    const C = CT(), GA = C.GACHA, pool = codes => codes.filter(k => BY[k]);
    const greens = D.cards.filter(c => c.color === 'Xanh lá').map(c => c.code);
    const yellows = D.cards.filter(c => c.color === 'Vàng' && !GA.special.includes(c.code)).map(c => c.code);
    const results = [];
    if (kind === 'trial') {
      if (trialLeft() <= 0) return { error: 'Hôm nay đã hết lượt Hộp Thử Nghiệm miễn phí.' };
      if (profile.gacha.trialDay !== todayStr()) { profile.gacha.trialDay = todayStr(); profile.gacha.trialUsed = 0; }
      profile.gacha.trialUsed += 1;
      if (Math.random() < 0.4) { profile.atp += GA.trialAtp; results.push({ atpOnly: GA.trialAtp }); }
      else { const code = pickFrom(Math.random() < 0.7 ? greens : yellows); results.push({ ...gachaGrant(code, false), rarity: 'common' }); }
    } else if (kind === 'basic') {
      if (profile.atp < GA.basicCost) return { error: `Cần ${GA.basicCost} Xu ATP.` };
      profile.atp -= GA.basicCost;
      for (let i = 0; i < 3; i++) {
        const r = Math.random();
        const code = r < 0.7 ? pickFrom(greens) : r < 0.9 ? pickFrom(pool(GA.redBasic)) : pickFrom(yellows);
        results.push({ ...gachaGrant(code, false), rarity: r < 0.9 && r >= 0.7 ? 'red' : r >= 0.9 ? 'rare' : 'common' });
      }
    } else if (kind === 'mutant') {
      if (profile.gacha.tickets > 0) profile.gacha.tickets -= 1;
      else if (profile.nad >= GA.mutantCost) profile.nad -= GA.mutantCost;
      else return { error: `Cần ${GA.mutantCost} Tinh thể NAD+ hoặc 1 Vé Hộp Đột Biến.` };
      profile.gacha.pity += 1;
      let gotSpecial = false;
      for (let i = 0; i < 3; i++) {
        const r = Math.random();
        let code, rarity;
        if (r < 0.5) { code = pickFrom(yellows); rarity = 'rare'; }
        else if (r < 0.85) { code = pickFrom(pool(GA.redStrong)); rarity = 'red'; }
        else { code = pickFrom(pool(GA.special)); rarity = 'epic'; gotSpecial = true; }
        // Bảo hiểm: lá cuối chắc chắn là Hormone/đặc biệt CHƯA sở hữu
        if (i === 2 && !gotSpecial && profile.gacha.pity >= pityMax()) {
          const unowned = pool(GA.special).filter(k => !profile.owned[k]);
          code = pickFrom(unowned.length ? unowned : pool(GA.special)); rarity = 'epic'; gotSpecial = true;
          results.pityHit = true;
        }
        results.push({ ...gachaGrant(code, rarity === 'epic'), rarity });
      }
      if (gotSpecial) profile.gacha.pity = 0;
    } else return { error: 'Loại hộp không hợp lệ.' };
    profile.gacha.opened += 1;
    bumpQuest('box');
    save();
    return { results, pityHit: !!results.pityHit };
  }

  /* ---------- Nhiệm vụ Hàng ngày ---------- */
  /* Sang ngày mới (YYYY-MM-DD) → xóa bộ đếm, nhiệm vụ & mốc đã nhận. */
  function questRoll() {
    const q = profile.quests, t = todayStr();
    if (q.day === t) return q;
    q.day = t; q.claimed = []; q.miles = [];
    for (const k of Object.keys(q.prog)) q.prog[k] = 0;
    return q;
  }
  function bumpQuest(key, n = 1) { const q = questRoll(); if (key in q.prog) q.prog[key] += n; }
  function questProgress(def) {
    const q = questRoll();
    const have = def.key === 'checkin' ? (profile.checkin.last === todayStr() ? 1 : 0) : q.prog[def.key] || 0;
    return { have: Math.min(have, def.need), need: def.need, done: have >= def.need, claimed: q.claimed.includes(def.id) };
  }
  const questDefs = () => CT().QUESTS || [];
  const questsDone = () => questDefs().filter(d => questProgress(d).done).length;
  function questClaimable() {
    const q = questRoll(), done = questsDone();
    const quests = questDefs().filter(d => { const s = questProgress(d); return s.done && !s.claimed; }).length;
    const miles = (CT().QUEST_MILESTONES || []).filter(m => done >= m.at && !q.miles.includes(m.at)).length;
    return quests + miles;
  }
  function claimQuest(id) {
    const def = questDefs().find(d => d.id === id);
    if (!def) return null;
    const st = questProgress(def);
    if (!st.done || st.claimed) return null;
    profile.quests.claimed.push(id);
    const got = applyReward({ atp: def.atp, exp: def.exp });
    save();
    return { atp: def.atp, exp: def.exp, levelUps: got.levelUps };
  }
  function claimMilestone(at) {
    const m = (CT().QUEST_MILESTONES || []).find(x => x.at === at), q = questRoll();
    if (!m || questsDone() < at || q.miles.includes(at)) return null;
    q.miles.push(at);
    if (m.nad) profile.nad += m.nad;
    if (m.tickets) profile.gacha.tickets += m.tickets;
    save();
    return m;
  }

  /* ---------- Thành tựu Vĩnh viễn ---------- */
  function achStat(stat) {
    switch (stat) {
      case 'wins': return profile.stats.wins;
      case 'streak': return profile.arena.best;
      case 'ctump': return new Set(profile.lab.ctump).size;
      case 'cards': return D.cards.filter(c => profile.owned[c.code] > 0).length;
      case 'station9': return profile.cleared.includes(STATION_COUNT) ? 1 : 0;
      default: return 0;
    }
  }
  function achState(def) {
    const have = achStat(def.stat);
    return { have: Math.min(have, def.need), need: def.need, done: have >= def.need, claimed: profile.ach.includes(def.id) };
  }
  const achDefs = () => CT().ACHIEVEMENTS || [];
  const achClaimable = () => achDefs().filter(d => { const s = achState(d); return s.done && !s.claimed; }).length;
  function claimAch(id) {
    const def = achDefs().find(d => d.id === id);
    if (!def) return null;
    const st = achState(def);
    if (!st.done || st.claimed) return null;
    profile.ach.push(id);
    applyReward({ atp: def.atp, nad: def.nad });
    unlockTitle(def.title);
    save();
    return def;
  }
  /* Ghi nhận 1 trận thắng (mọi chế độ) cho Thành tựu. */
  const noteWin = () => { profile.stats.wins += 1; };

  /* ---------- Đấu trường Leo Rank ---------- */
  const AR = () => CT().ARENA;
  const arenaUnlocked = () => profile.demo || profile.level >= AR().unlockLevel || profile.cleared.includes(AR().unlockStation);
  function rankIndex(pts) {
    const R = AR().RANKS; let i = 0;
    R.forEach((r, k) => { if (pts >= r.min) i = k; });
    return i;
  }
  function makeOpps() {
    const A = AR(), ri = rankIndex(profile.arena.pts);
    const names = [...A.AGENTS].sort(() => Math.random() - 0.5);
    return Object.entries(A.DIFF).map(([diff, d], i) => {
      const cell = pickFrom(D.cells);
      return { id: `${diff}-${Date.now().toString(36)}-${i}`, diff, name: names[i], cell: cell.code,
        hp: Math.max(10, cell.hp + d.hp + d.hpPerRank * ri), ap: cell.apStart + d.ap };
    });
  }
  function arenaOpps() {
    if (profile.arena.opps.length !== 3) { profile.arena.opps = makeOpps(); save(); }
    return profile.arena.opps;
  }
  function refreshLeft() {
    return profile.arena.refreshDay === todayStr() ? Math.max(0, AR().freeRefresh - profile.arena.refreshUsed) : AR().freeRefresh;
  }
  /* Làm mới 3 đối thủ: miễn phí vài lần/ngày, sau đó tốn ATP. */
  function refreshOpps() {
    const A = AR(), ar = profile.arena;
    if (ar.refreshDay !== todayStr()) { ar.refreshDay = todayStr(); ar.refreshUsed = 0; }
    let cost = 0;
    if (ar.refreshUsed >= A.freeRefresh) {
      cost = A.refreshCost;
      if (profile.atp < cost) return { error: `Cần ${cost} Xu ATP để làm mới.` };
      profile.atp -= cost;
    }
    ar.refreshUsed += 1;
    ar.opps = makeOpps();
    save();
    return { cost };
  }
  /* Chốt kết quả 1 trận Đấu trường. Trả về bảng tổng kết Rank + phần thưởng đã cộng. */
  function arenaResult(win, diff) {
    const A = AR(), d = A.DIFF[diff] || A.DIFF.normal, ar = profile.arena, R = A.RANKS;
    const before = ar.pts, rankBefore = rankIndex(before);
    const out = { win, diff, before, rankBefore, streakBonus: false, atp: 0, exp: 0, nad: 0, atpStreak: 0, atpVip: 0, ptsStreak: 0, levelUps: 0, rankUps: [] };
    if (win) {
      ar.streak += 1; ar.best = Math.max(ar.best, ar.streak); ar.wins += 1;
      noteWin(); bumpQuest('arena');
      out.streakBonus = ar.streak >= A.streakAt;
      out.ptsStreak = out.streakBonus ? A.streakPts : 0;
      ar.pts += d.pts + out.ptsStreak;
      out.atpStreak = out.streakBonus ? Math.round(d.atp * A.streakAtp) : 0;
      const bonus = battleBonusOf();
      out.atpVip = Math.round(d.atp * bonus.atp);
      out.atp = d.atp + out.atpStreak + out.atpVip;
      out.exp = d.exp + Math.round(d.exp * bonus.exp);
      out.nad = d.nad;
    } else {
      ar.streak = 0; ar.losses += 1;
      ar.pts = Math.max(0, ar.pts - A.lossPts);
    }
    out.after = ar.pts; out.delta = ar.pts - before; out.streak = ar.streak;
    out.rankAfter = rankIndex(ar.pts);
    // Thăng hạng lần đầu: thưởng nóng NAD+ cho từng bậc vượt qua
    for (let k = rankBefore + 1; k <= out.rankAfter; k++) {
      if (ar.ranks.includes(k)) continue;
      ar.ranks.push(k);
      out.rankUps.push({ idx: k, name: R[k].name, nad: R[k].nad });
      out.nad += R[k].nad;
    }
    if (out.rankUps.length) ar.pending = { rankUps: out.rankUps, at: Date.now() };
    const got = applyReward({ atp: out.atp, exp: out.exp, nad: out.nad });
    out.levelUps = got.levelUps;
    ar.opps = makeOpps(); // trận xong → đối thủ mới
    save();
    return out;
  }
  function battleBonusOf() {
    return { atp: vipLevel() >= 1 ? 0.1 : 0, exp: (vipLevel() >= 3 ? 0.2 : 0) + (monthActive() ? 0.2 : 0) };
  }

  /* ---------- Chế độ Demo Giám khảo ---------- */
  function toggleDemo() {
    if (!profile.demo) {
      try { localStorage.setItem(DEMO_BACKUP_KEY, JSON.stringify(profile)); } catch { /* bỏ qua */ }
      profile.atp += 5000;
      profile.nad += 500;
      profile.level = Math.max(8, profile.level);
      profile.exp = 0;
      for (const c of D.cards) profile.owned[c.code] = Math.max(profile.owned[c.code] || 0, Math.max(1, c.qty));
      profile.stations = Array.from({ length: STATION_COUNT }, (_, i) => i + 1);
      profile.demo = true;
    } else {
      const backup = sanitize(read(DEMO_BACKUP_KEY));
      backup.name = profile.name; // giữ tên và nhân vật vừa chọn trong lúc Demo
      backup.cell = profile.cell;
      backup.demo = false;
      profile = backup;
      try { localStorage.removeItem(DEMO_BACKUP_KEY); } catch { /* bỏ qua */ }
    }
    save();
    return profile.demo;
  }

  /* ---------- API ---------- */
  window.MET4Store = {
    DEFAULT_NAME, STARTER, CHECKIN_REWARDS, STATION_COUNT, MAX_LEVEL, POOLS, DECK_MIN, DECK_MAX,
    get: () => profile,
    today: todayStr,
    expToNext,
    checkinState,
    claimCheckin,
    toggleDemo,
    randomCard,
    deckable,
    ownedCount: code => profile.owned[code] || 0,
    ownedTotal: () => Object.values(profile.owned).reduce((a, b) => a + b, 0),
    ownedUnique: () => D.cards.filter(c => profile.owned[c.code] > 0).length,
    setName(name) {
      const n = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 20);
      profile.name = n || DEFAULT_NAME;
      save();
      return profile.name;
    },
    setCell(code) {
      if (!D.cells.some(c => c.code === code)) return;
      profile.cell = code;
      save();
    },
    spend(currency, amount) {
      if (profile[currency] < amount) return false;
      profile[currency] -= amount;
      save();
      return true;
    },
    reward(r) { const got = applyReward(r); save(); return got; },
    grantCard(code, n = 1) { addCard(code, n, true); save(); },
    grantExp(n) { const ups = addExp(n); save(); return ups; },

    /* Mua thẻ: trừ tiền + thêm vào bộ sưu tập + tự lắp vào Bộ bài. */
    buyCard(code, currency, price) {
      if (!BY[code] || profile[currency] < price) return null;
      profile[currency] -= price;
      const inDeck = addCard(code, 1, true);
      const levelUps = addExp(10);
      save();
      return { inDeck: inDeck > 0, levelUps };
    },

    /* ---------- Bộ bài ra trận ---------- */
    deckCount: code => profile.deck[code] || 0,
    deckTotal,
    deckCodes: () => Object.entries(profile.deck).flatMap(([k, v]) => Array(v).fill(k)),
    deckValid: () => { const t = deckTotal(); return t >= DECK_MIN && t <= DECK_MAX; },
    /* delta = +1 / -1. Trả về lý do nếu không làm được. */
    changeDeck(code, delta) {
      const c = BY[code];
      if (!c) return 'Không tìm thấy thẻ.';
      const cur = profile.deck[code] || 0;
      if (delta > 0) {
        if (!deckable(c)) return 'Thẻ Tím (Thảm họa) thuộc phe Boss — không lắp vào bộ bài.';
        if (!profile.owned[code]) return 'Bạn chưa sở hữu thẻ này.';
        if (cur >= profile.owned[code]) return `Bạn chỉ sở hữu ${profile.owned[code]} lá ${c.name}.`;
        if (deckTotal() >= DECK_MAX) return `Bộ bài tối đa ${DECK_MAX} lá.`;
      } else if (cur <= 0) return null;
      const next = cur + delta;
      if (next > 0) profile.deck[code] = next; else delete profile.deck[code];
      save();
      return null;
    },
    clearDeck() { setActiveDeck({}); save(); },
    /* ---------- 3 ô Bộ bài ---------- */
    DECK_SLOT_NAMES, DECK_NAME_MAX,
    deckSlot: () => profile.deckSlot,
    deckSlots: () => profile.decks.map((d, i) => { const t = slotTotal(i); return { i, name: d.name, total: t, valid: t >= DECK_MIN && t <= DECK_MAX, active: i === profile.deckSlot }; }),
    setDeckSlot(i) {
      i = Math.floor(Number(i));
      if (!profile.decks[i] || i === profile.deckSlot) return false;
      profile.deckSlot = i; profile.deck = profile.decks[i].cards;
      save(); return true;
    },
    renameDeck(i, name) {
      const d = profile.decks[i]; if (!d) return '';
      const n = String(name || '').replace(/\s+/g, ' ').trim().slice(0, DECK_NAME_MAX);
      d.name = n || DECK_SLOT_NAMES[i];
      save(); return d.name;
    },
    slotCodes: i => (profile.decks[i] ? Object.entries(profile.decks[i].cards).flatMap(([k, v]) => Array(v).fill(k)) : []),
    deckReport,
    /* Tự lắp: lấp đầy tới `target` lá từ thẻ sở hữu, cân bằng Xanh/Vàng/Đỏ. */
    autoDeck(target = 24) {
      const order = ['Xanh lá', 'Vàng', 'Vàng (Hormone)', 'Đỏ'];
      const pool = D.cards.filter(c => deckable(c) && profile.owned[c.code])
        .sort((a, b) => order.indexOf(a.color) - order.indexOf(b.color) || a.ap - b.ap);
      setActiveDeck({});
      let t = 0, guard = 0;
      while (t < target && guard++ < 200) {
        let added = false;
        for (const c of pool) {
          if (t >= target) break;
          const cur = profile.deck[c.code] || 0;
          if (cur < Math.min(profile.owned[c.code], 3)) { profile.deck[c.code] = cur + 1; t++; added = true; }
        }
        if (!added) break;
      }
      save();
      return t;
    },

    /* ---------- Phòng Lab ---------- */
    quizRewardAvailable: () => profile.lab.quizDay !== todayStr(),
    markQuizRewarded() { profile.lab.quizDay = todayStr(); profile.lab.quizRounds += 1; save(); },
    puzzleSolved: id => profile.lab.puzzles.includes(id),
    markPuzzle(id) { if (!profile.lab.puzzles.includes(id)) profile.lab.puzzles.push(id); save(); },

    /* ---------- Đề thi Hóa sinh CTUMP ---------- */
    CTUMP_REWARD,
    ctumpSolved: id => profile.lab.ctump.includes(id),
    /* Đếm số id trong danh sách đã chinh phục (không truyền = tổng số đã chinh phục). */
    ctumpCount(ids) { const s = new Set(profile.lab.ctump); return ids ? ids.reduce((n, id) => n + (s.has(id) ? 1 : 0), 0) : s.size; },
    /* Ghi nhận 1 câu làm ĐÚNG. ids = [id câu, ...id các câu trùng nội dung ở đề khác].
       Đúng lần đầu: +40 ATP +15 EXP · câu đã thuộc: +10 ATP. */
    ctumpAnswer(ids) { const r = ctumpGrant(ids); const got = applyReward(r); save(); return { ...r, levelUps: got.levelUps }; },
    /* Chấm cả bài Thi thử: list = mảng các ids (mỗi phần tử 1 câu đúng). */
    ctumpAnswerMany(list) {
      const tot = { atp: 0, exp: 0, first: 0, again: 0 };
      for (const ids of list) { const r = ctumpGrant(ids); tot.atp += r.atp; tot.exp += r.exp || 0; tot[r.first ? 'first' : 'again']++; }
      const got = applyReward(tot); save();
      return { ...tot, levelUps: got.levelUps };
    },
    ctumpMockAvailable: () => profile.lab.mockDay !== todayStr(),
    /* Thưởng Thi thử (1 lần/ngày): ≥80% → +20 NAD+; ≥95% → thêm 1 Vé mở Hộp Đột Biến. */
    ctumpMockReward(pct) {
      if (pct < CTUMP_REWARD.mockPct || profile.lab.mockDay === todayStr()) return null;
      profile.lab.mockDay = todayStr();
      profile.nad += CTUMP_REWARD.mockNad;
      const ticket = pct >= CTUMP_REWARD.ticketPct;
      if (ticket) profile.gacha.tickets += 1;
      save();
      return { nad: CTUMP_REWARD.mockNad, ticket };
    },

    /* ---------- Hướng dẫn Tân thủ ---------- */
    tutorialDone: k => !!profile.tutorial[k],
    setTutorialDone(k) { if (k in profile.tutorial && !profile.tutorial[k]) { profile.tutorial[k] = true; save(); } },
    /* Quà Tân Thủ +150 ATP — chỉ 1 lần duy nhất. */
    claimTutorialGift() {
      if (profile.tutorial.lobbyGift) return null;
      profile.tutorial.lobbyGift = true;
      const got = applyReward({ atp: TUTORIAL_GIFT_ATP });
      save();
      return { atp: TUTORIAL_GIFT_ATP, levelUps: got.levelUps };
    },

    /* ---------- Phiêu lưu ---------- */
    stationOpen: n => profile.stations.includes(n),
    stationCleared: n => profile.cleared.includes(n),
    /* Ghi nhận thắng Trạm n: mở Trạm n+1. Trả về true nếu là lần đầu thắng. */
    winStation(n) {
      const first = !profile.cleared.includes(n);
      noteWin(); bumpQuest('adv');
      if (first) profile.cleared = stationList([...profile.cleared, n]);
      if (n < STATION_COUNT && !profile.stations.includes(n + 1)) profile.stations = stationList([...profile.stations, n + 1]);
      save();
      return first;
    },
    unlockStation(n) {
      if (n < 1 || n > STATION_COUNT || profile.stations.includes(n)) return;
      profile.stations = stationList([...profile.stations, n]);
      save();
    },
    /* ---------- Nạp · VIP · Gacha · Trang trí ---------- */
    monthActive, vipPoints, vipLevel, shopDiscount, purchase, claimFirstGift, trialLeft, trialMax, pityMax, openBox,
    discounted: price => Math.max(1, Math.round(price * (1 - shopDiscount()))),
    cellUnlocked: code => code !== UT_CELL || vipLevel() >= 3 || profile.demo,
    /* Hệ số thưởng sau trận: VIP1 +10% ATP; VIP3 +20% EXP; Thẻ Tháng +20% EXP. */
    battleBonus: battleBonusOf,
    /* ---------- Nhiệm vụ · Thành tựu ---------- */
    questProgress, questsDone, questClaimable, claimQuest, claimMilestone,
    achState, achStat, achClaimable, claimAch,
    /* Thắng Đấu tự do (không qua Trạm / Đấu trường) — vẫn tính vào Thành tựu. */
    recordWin() { noteWin(); save(); },
    /* Chốt 1 trận Solo 1v1 Online. outcome 'win' | 'lose' | 'draw'. Mỗi phòng chỉ tính 1 lần (tải lại trang không nhận lại);
       thưởng ATP/EXP cho tối đa PVP_ONLINE.dailyCap trận mỗi ngày. Trả về { dup, capped, atp, exp, levelUps, left }. */
    pvpOnlineResult(roomId, outcome, opts = {}) {
      const P = CT().PVP_ONLINE, po = profile.pvpOnline, day = todayStr();
      if (!roomId || po.rooms.includes(roomId)) return { dup: true, atp: 0, exp: 0, levelUps: 0, capped: false, left: 0 };
      if (po.day !== day) { po.day = day; po.rewarded = 0; }
      po.rooms = [...po.rooms, roomId].slice(-50);
      if (outcome === 'win') { po.wins += 1; noteWin(); } else if (outcome === 'lose') po.losses += 1; else po.draws += 1;
      const base = P[outcome] || P.lose, capped = po.rewarded >= P.dailyCap;
      const out = { dup: false, capped, atp: 0, exp: 0, levelUps: 0 };
      if (!capped && !opts.noReward) { // đầu hàng / bỏ trận: không có thưởng an ủi
        po.rewarded += 1;
        const bonus = battleBonusOf();
        out.atp = base.atp + Math.round(base.atp * bonus.atp);
        out.exp = base.exp + Math.round(base.exp * bonus.exp);
        out.levelUps = applyReward({ atp: out.atp, exp: out.exp }).levelUps;
      }
      out.left = Math.max(0, P.dailyCap - po.rewarded);
      save();
      return out;
    },
    /* ---------- Đấu trường ---------- */
    arenaUnlocked, rankIndex, arenaOpps, refreshOpps, refreshLeft, arenaResult,
    takeArenaPending() { const p = profile.arena.pending; if (p) { profile.arena.pending = null; save(); } return p; },
    grantTitle(t) { unlockTitle(t); save(); },
    setFrame(id) { if (profile.frames.includes(id)) { profile.frame = id; save(); } },
    setTitle(t) { if (!t || profile.titles.includes(t)) { profile.title = t || ''; save(); } },
    /* ---------- Sao lưu ---------- */
    exportSave, parseSave, importSave,
    /* ---------- Cloud Save (js/cloud.js) ---------- */
    snapshot, parsePack, importPack,
    reset() {
      try { localStorage.removeItem(DEMO_BACKUP_KEY); } catch { /* bỏ qua */ }
      profile = defaults();
      save();
    },
  };
})();
