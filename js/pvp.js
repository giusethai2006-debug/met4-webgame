/* MET-4 · Solo 1v1 Online — Phòng đấu theo Mã 4 số (Supabase) + kênh đồng bộ trận đấu (Realtime Broadcast/Presence).
 * Phụ thuộc: js/store.js, js/cloud.js (dùng lại client Supabase qua MET4Cloud.client()).
 * Bảng `pvp_rooms` — SQL ở supabase/pvp_rooms.sql.
 *
 * Phòng:  createRoom(meta) → {room}|{error} · watchRoom(room, {onJoined, onGone}) → hàm dừng · cancelRoom(id)
 *         joinRoom(code, meta) → {room}|{error} · loadRoom(code) · finishRoom(id, winnerId|null) → dòng phòng sau khi chốt
 *         myMeta() = thông tin ra trận của người chơi (tướng, cấp, bộ bài đang chọn, ...) · battleURL(code, role)
 * Trận:   connect(room, role, handlers) → link { send(t, d), control(t, d), oppHere(), close() }
 *         handlers: message(t, d) — gói hành động của đối thủ, đã xếp đúng thứ tự (seq), không trùng, không sót
 *                   control(t, d) — gói điều khiển không đánh số (MATCH_READY, ACK, NUDGE, ...)
 *                   presence(bool) — đối thủ có mặt / rời kênh · status('online'|'offline') — kết nối của máy này
 * Đồng bộ kiểu lockstep: cả hai máy chạy cùng engine với cùng hạt giống ngẫu nhiên (host_meta.seed), chỉ truyền
 * hành động. Mỗi gói hành động có số thứ tự; bên nhận thấy hổng số → xin gửi lại (RESEND), vừa nối lại kênh → xin gửi lại. */
(function () {
  'use strict';
  const TABLE = 'pvp_rooms', CODE_RE = /^\d{4}$/;
  const WAIT_TTL = 30 * 60 * 1000; // phòng chờ quá 30 phút coi như hết hạn
  const S = window.MET4Store;
  const CL = () => window.MET4Cloud;
  const sbc = () => (CL() && CL().client ? CL().client() : null);

  function viError(e, fallback) {
    const code = String((e && e.code) || ''), msg = String((e && e.message) || e || '').toLowerCase();
    if (code === '42P01' || msg.includes('could not find the table') || (msg.includes('relation') && msg.includes('does not exist')))
      return 'Máy chủ chưa tạo bảng pvp_rooms — quản trị viên cần chạy supabase/pvp_rooms.sql.';
    if (code === '42501' || msg.includes('row-level security')) return 'Máy chủ từ chối thao tác phòng đấu (thiếu quyền RLS cho pvp_rooms).';
    if (msg.includes('jwt') || msg.includes('session')) return 'Phiên đăng nhập đã hết hạn — hãy đăng nhập lại.';
    if (msg.includes('failed to fetch') || msg.includes('network') || msg.includes('load failed') || msg.includes('timeout'))
      return 'Không kết nối được máy chủ — kiểm tra mạng rồi thử lại.';
    return fallback || 'Có lỗi xảy ra với phòng đấu, vui lòng thử lại.';
  }

  /* null = sẵn sàng; ngược lại là lý do không dùng được chế độ Online. */
  async function readiness() {
    if (!CL()) return 'offline';
    try { await CL().ready; } catch { /* bỏ qua */ }
    if (!sbc()) return 'offline';
    return CL().signedIn() ? null : 'guest';
  }

  /* Phiên bản luật chiến đấu (MET4Content.RULES_VERSION). Lockstep chỉ đúng khi hai máy chạy CÙNG bảng thẻ / sát thương /
     Quá tải — khác bản (một máy chưa tải lại sau bản cân bằng) thì từ chối ghép trận thay vì để lệch đồng bộ giữa chừng. */
  const RULES = () => (window.MET4Content && window.MET4Content.RULES_VERSION) || '1.0';
  const rulesMismatch = (a, b) => ((a && a.rv) || '1.0') !== ((b && b.rv) || '1.0');

  /* Thông tin ra trận gửi kèm phòng: đối thủ dựng đúng Tế bào + bộ bài của mình trên máy họ. */
  function myMeta() {
    const p = S.get(), deck = S.deckCodes().filter(c => S.deckable(window.MET4_DATA.cards.find(x => x.code === c)));
    const slot = S.deckSlots()[S.deckSlot()];
    return {
      v: 1, rv: RULES(), nick: p.name, cell: S.cellUnlocked(p.cell) ? p.cell : 'M4-TB01', level: p.level, title: p.title || '',
      frame: p.frame || 'default', deck, deckName: slot ? slot.name : '',
    };
  }

  const battleURL = (code, role) => `battle.html?mode=pvp&room=${encodeURIComponent(code)}&role=${role === 'host' ? 'host' : 'guest'}`;

  /* ---------- Tạo phòng ---------- */
  async function createRoom(meta) {
    const why = await readiness(); if (why) return { error: why === 'guest' ? 'Cần đăng nhập tài khoản để đấu Online.' : 'Không kết nối được máy chủ đám mây.' };
    const sb = sbc(), uid = CL().userId(), name = CL().username();
    try { await sb.rpc('pvp_cleanup'); } catch { /* hàm dọn phòng là tùy chọn */ }
    // Phòng chờ cũ của chính mình (đóng tab khi đang chờ) → hủy để giải phóng mã
    try { await sb.from(TABLE).update({ status: 'cancelled' }).eq('host_id', uid).eq('status', 'waiting'); } catch { /* bỏ qua */ }
    const seed = (Math.random() * 0xffffffff) >>> 0;
    for (let i = 0; i < 10; i++) {
      const code = String(1000 + Math.floor(Math.random() * 9000));
      try {
        const { data, error } = await sb.from(TABLE)
          .insert({ room_code: code, host_id: uid, host_name: name, host_meta: { ...meta, seed }, status: 'waiting' })
          .select().single();
        if (!error) return { room: data };
        if (error.code !== '23505') return { error: viError(error) }; // 23505 = trùng mã đang sống → thử mã khác
      } catch (e) { return { error: viError(e) }; }
    }
    return { error: 'Máy chủ đang bận, chưa cấp được mã phòng trống — thử lại sau giây lát.' };
  }

  /* Chủ phòng chờ khách: Realtime (postgres_changes) + hỏi lại mỗi 3 giây (dự phòng khi Realtime chưa bật cho bảng). */
  function watchRoom(room, { onJoined, onGone }) {
    const sb = sbc();
    let done = false, ch = null, poll = null;
    const stop = () => { done = true; clearInterval(poll); if (ch) { try { sb.removeChannel(ch); } catch { /* bỏ qua */ } ch = null; } };
    const check = r => {
      if (done || !r) return;
      if (r.status === 'playing' && r.guest_id) { stop(); onJoined(r); }
      else if (r.status === 'cancelled' || r.status === 'finished') { stop(); if (onGone) onGone(r); }
    };
    try {
      ch = sb.channel(`met4-room-${room.id}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: TABLE, filter: `id=eq.${room.id}` }, p => check(p.new))
        .subscribe();
    } catch { ch = null; }
    poll = setInterval(async () => {
      try { const { data } = await sb.from(TABLE).select('*').eq('id', room.id).maybeSingle(); check(data); } catch { /* thử lại lượt sau */ }
    }, 3000);
    return stop;
  }

  /* Hủy phòng của mình (đang chờ). Khách vừa vào cùng lúc → phòng cũng bị hủy, trang trận của khách tự báo. */
  async function cancelRoom(id) {
    const sb = sbc(); if (!sb || !id) return false;
    try {
      const { error } = await sb.from(TABLE).update({ status: 'cancelled' }).eq('id', id).eq('host_id', CL().userId()).in('status', ['waiting', 'playing']);
      return !error;
    } catch { return false; }
  }

  /* ---------- Vào phòng ---------- */
  async function joinRoom(code, meta) {
    code = String(code || '').replace(/\D/g, '');
    if (!CODE_RE.test(code)) return { error: 'Mã phòng gồm đúng 4 chữ số (VD: 4829).' };
    const why = await readiness(); if (why) return { error: why === 'guest' ? 'Cần đăng nhập tài khoản để đấu Online.' : 'Không kết nối được máy chủ đám mây.' };
    const sb = sbc(), uid = CL().userId();
    let r;
    try {
      const { data, error } = await sb.from(TABLE).select('id, room_code, status, host_id, host_name, host_meta, guest_id, created_at')
        .eq('room_code', code).eq('status', 'waiting').order('created_at', { ascending: false }).limit(1);
      if (error) return { error: viError(error) };
      r = data && data[0];
    } catch (e) { return { error: viError(e) }; }
    if (!r) return { error: `Không tìm thấy phòng ${code} đang chờ — mã sai, phòng đã bị hủy hoặc đã đủ 2 người.` };
    if (r.host_id === uid) return { error: 'Đây là phòng do chính bạn tạo — hãy gửi mã cho đối thủ (dùng tài khoản khác để vào).' };
    if (Date.now() - Date.parse(r.created_at) > WAIT_TTL) return { error: `Phòng ${code} đã hết hạn (chờ quá 30 phút). Hãy nhờ chủ phòng tạo phòng mới.` };
    if (rulesMismatch(r.host_meta, meta)) return { error: `Hai máy đang chạy hai phiên bản luật khác nhau (chủ phòng: ${(r.host_meta && r.host_meta.rv) || '1.0'}, bạn: ${(meta && meta.rv) || '1.0'}). Cả hai hãy tải lại trang (Ctrl+F5) rồi tạo phòng mới.` };
    try {
      const { data, error } = await sb.from(TABLE)
        .update({ guest_id: uid, guest_name: CL().username(), guest_meta: meta, status: 'playing' })
        .eq('id', r.id).eq('status', 'waiting').is('guest_id', null)
        .select().maybeSingle();
      if (error) return { error: viError(error) };
      if (!data) return { error: `Phòng ${code} vừa có người khác vào trước — phòng đã đủ người.` };
      return { room: data };
    } catch (e) { return { error: viError(e) }; }
  }

  /* Trang trận: phòng mới nhất mang mã này mà mình là chủ hoặc khách. */
  async function loadRoom(code) {
    const why = await readiness(); if (why) return { error: why === 'guest' ? 'Bạn chưa đăng nhập — chế độ Online cần tài khoản.' : 'Không kết nối được máy chủ đám mây.' };
    const sb = sbc(), uid = CL().userId();
    try {
      const { data, error } = await sb.from(TABLE).select('*').eq('room_code', String(code))
        .or(`host_id.eq.${uid},guest_id.eq.${uid}`).order('created_at', { ascending: false }).limit(1);
      if (error) return { error: viError(error) };
      if (!data || !data[0]) return { error: `Không tìm thấy phòng ${code} của bạn.` };
      return { room: data[0] };
    } catch (e) { return { error: viError(e) }; }
  }

  /* Chốt kết quả: chỉ lần ghi ĐẦU TIÊN có hiệu lực (điều kiện status = 'playing'), sau đó đọc lại để cả hai máy
     cùng hiển thị kết quả chính thức. winnerId = null → hòa. */
  async function finishRoom(id, winnerId) {
    const sb = sbc(); if (!sb) return null;
    try { await sb.from(TABLE).update({ status: 'finished', winner_id: winnerId || null }).eq('id', id).eq('status', 'playing'); } catch { /* đọc lại bên dưới */ }
    try { const { data } = await sb.from(TABLE).select('*').eq('id', id).maybeSingle(); return data || null; } catch { return null; }
  }
  /* Bỏ trận chưa bắt đầu (đối thủ không vào sân / bấm Hủy ở màn kết nối) → cancelled, giải phóng mã. */
  async function abortRoom(id) {
    const sb = sbc(); if (!sb || !id) return false;
    try { const { error } = await sb.from(TABLE).update({ status: 'cancelled' }).eq('id', id).eq('status', 'playing'); return !error; } catch { return false; }
  }
  async function roomStatus(id) {
    const sb = sbc(); if (!sb) return null;
    try { const { data } = await sb.from(TABLE).select('status, winner_id').eq('id', id).maybeSingle(); return data || null; } catch { return null; }
  }

  /* ---------- Kênh trận đấu ---------- */
  function connect(room, role, h) {
    const sb = sbc(), me = CL().userId(), oppId = role === 'host' ? room.guest_id : room.host_id;
    const ch = sb.channel(`met4-pvp-${room.room_code}`, { config: { broadcast: { self: false, ack: false }, presence: { key: me } } });
    const sent = [], buf = new Map();
    let sendSeq = 0, recvSeq = 0, here = false, closed = false, askedAt = 0;
    const raw = (t, d, seq = 0) => {
      if (closed) return;
      try { ch.send({ type: 'broadcast', event: 'm', payload: { rid: room.id, from: me, seq, t, d: d ?? null } }); } catch { /* kênh đang nối lại — RESEND sẽ bù */ }
    };
    const askResend = force => { const now = Date.now(); if (force || now - askedAt > 800) { askedAt = now; raw('RESEND', { have: recvSeq }); } };

    ch.on('broadcast', { event: 'm' }, ({ payload: p }) => {
      if (closed || !p || p.rid !== room.id || p.from !== oppId) return; // mã phòng có thể trùng với trận cũ → lọc theo id phòng
      if (!p.seq) {
        if (p.t === 'RESEND') { for (const m of sent) if (m.seq > ((p.d && p.d.have) || 0)) raw(m.t, m.d, m.seq); return; }
        if (h.control) h.control(p.t, p.d);
        return;
      }
      if (p.seq <= recvSeq || buf.has(p.seq)) return; // gói trùng (gửi lại)
      buf.set(p.seq, p);
      if (p.seq > recvSeq + 1) askResend(false); // hổng số → xin gửi lại phần thiếu
      while (buf.has(recvSeq + 1)) {
        const m = buf.get(recvSeq + 1); buf.delete(recvSeq + 1); recvSeq += 1;
        try { h.message(m.t, m.d); } catch (err) { console.error(err); }
      }
    });
    ch.on('presence', { event: 'sync' }, () => {
      const now = !!ch.presenceState()[oppId];
      if (now !== here) { here = now; if (h.presence) h.presence(now); }
    });
    ch.subscribe(async st => {
      if (closed) return;
      if (st === 'SUBSCRIBED') {
        if (h.status) h.status('online');
        try { await ch.track({ role, at: Date.now() }); } catch { /* bỏ qua */ }
        askResend(true); // vừa (nối lại) vào kênh → xin những gói có thể đã lỡ
      } else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') {
        if (h.status) h.status('offline');
      }
    });
    return {
      me, oppId,
      send(t, d) { const m = { seq: ++sendSeq, t, d: d ?? null }; sent.push(m); raw(m.t, m.d, m.seq); },
      control: (t, d) => raw(t, d, 0),
      oppHere: () => here,
      close() { if (closed) return; closed = true; try { ch.untrack(); } catch { /* bỏ qua */ } try { sb.removeChannel(ch); } catch { /* bỏ qua */ } },
    };
  }

  window.MET4PvP = { readiness, myMeta, rulesMismatch, battleURL, createRoom, watchRoom, cancelRoom, joinRoom, loadRoom, finishRoom, abortRoom, roomStatus, connect, viError };
})();
