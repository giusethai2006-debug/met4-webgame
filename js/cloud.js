/* MET-4 · Tài khoản (Tên đăng nhập + Mật khẩu) & Lưu dữ liệu đám mây (Supabase).
 * Phụ thuộc: thư viện @supabase/supabase-js v2 (CDN, window.supabase) + js/store.js.
 * Gắn: <script src="js/cloud.js" data-role="lobby|battle">
 *   - lobby : chặn bằng màn Đăng nhập nếu chưa có phiên & chưa chọn chơi Khách; tải dữ liệu đám mây về khi cần.
 *   - battle: chỉ đẩy dữ liệu lên (không tải về giữa trận).
 * Bảng `player_saves (user_id uuid PK, save_data jsonb, updated_at timestamptz)` — SQL ở supabase/player_saves.sql.
 * save_data = MET4Store.snapshot() = { app:'MET-4', v, at, data:{ khóa met4.*: chuỗi } } (cùng định dạng Mã Lưu).
 * Cờ cục bộ (không đồng bộ): met4.cloud.meta {owner, syncedAt, hash}, met4.cloud.guest.
 * API window.MET4Cloud: ready (Promise), state(), username(), userId(), client(), signedIn(), flush(ms), openAuth({mode}), logout({force}).
 * Phát sự kiện 'met4:cloud' (detail = { state, user, error }). state: off | guest | pending | syncing | synced | error | offline. */
(function () {
  'use strict';
  const SUPABASE_URL = 'https://ayrrcmpnauvlajfbceqg.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_JKkeSm3TEvokaqOEOvGS9Q_iFvbTDZs';
  const TABLE = 'player_saves';
  const DOMAIN = '@met4.app';
  const DEBOUNCE_MS = 2500;
  const META_KEY = 'met4.cloud.meta', GUEST_KEY = 'met4.cloud.guest';
  const USER_RE = /^[A-Za-z0-9_]{3,20}$/, PASS_MIN = 6;

  const S = window.MET4Store;
  const role = (document.currentScript && document.currentScript.dataset.role) || 'lobby';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const wait = ms => new Promise(r => setTimeout(r, ms));

  let sb = null, user = null, state = 'off', lastError = '';
  let syncOn = false, timer = null, inflight = null, unloading = false, loggingOut = false;

  /* ---------- Tiện ích ---------- */
  const readMeta = () => { try { return JSON.parse(localStorage.getItem(META_KEY) || '{}') || {}; } catch { return {}; } };
  const writeMeta = m => { try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch { /* bỏ qua */ } };
  const loginName = u => String((u && u.email) || '').replace(/@met4\.app$/i, '');
  /* FNV-1a trên phần data (bỏ mốc `at`) — so sánh nhanh "dữ liệu máy này đã khác bản đã đồng bộ chưa". */
  function hashPack(pack) {
    const d = (pack && pack.data) || {};
    const s = JSON.stringify(Object.keys(d).sort().map(k => [k, d[k]]));
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16) + ':' + s.length;
  }
  function emit(st, error) {
    state = st;
    lastError = error || '';
    window.dispatchEvent(new CustomEvent('met4:cloud', { detail: { state, user: loginName(user), error: lastError } }));
  }

  /* Tên đăng nhập: chữ không dấu, số, "_" · 3–20 ký tự → chuẩn hóa trim().toLowerCase(). */
  function checkInput(name, pass) {
    const raw = String(name || '').trim();
    if (!raw) return { error: 'Hãy nhập Tên đăng nhập.' };
    if (raw.length < 3 || raw.length > 20) return { error: 'Tên đăng nhập phải dài 3–20 ký tự.' };
    if (!USER_RE.test(raw)) return { error: 'Tên đăng nhập chỉ gồm chữ cái không dấu (a–z), số và dấu gạch dưới "_".' };
    if (String(pass || '').length < PASS_MIN) return { error: `Mật khẩu cần tối thiểu ${PASS_MIN} ký tự.` };
    const username = raw.toLowerCase();
    return { username, email: username + DOMAIN };
  }

  /* Lỗi Supabase → câu tiếng Việt dễ hiểu. */
  function viError(err, mode) {
    const code = String((err && (err.code || err.error_code)) || '');
    const msg = String((err && err.message) || err || '').toLowerCase();
    const status = err && err.status;
    if (code === 'user_already_exists' || msg.includes('already registered') || msg.includes('already exists')) return 'Tên đăng nhập đã có người dùng — hãy chọn tên khác hoặc chuyển sang Đăng nhập.';
    if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) return 'Sai tên đăng nhập hoặc mật khẩu.';
    if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) return 'Tài khoản chưa được kích hoạt: máy chủ đang bật "Xác nhận email". Quản trị viên cần tắt Confirm email trong Supabase.';
    if (code === 'weak_password' || msg.includes('password should')) return `Mật khẩu quá yếu — dùng tối thiểu ${PASS_MIN} ký tự, nên trộn chữ và số.`;
    if (code === 'signup_disabled' || msg.includes('signups not allowed')) return 'Máy chủ đang tạm khóa đăng ký tài khoản mới.';
    if (code === 'email_address_invalid' || msg.includes('invalid format') || msg.includes('is invalid')) return 'Tên đăng nhập không hợp lệ.';
    if (status === 429 || code.includes('rate_limit') || msg.includes('rate limit') || msg.includes('too many')) return 'Bạn thao tác quá nhanh — hãy thử lại sau ít phút.';
    if (code === '42P01' || msg.includes('does not exist') || msg.includes('could not find the table')) return 'Máy chủ chưa tạo bảng player_saves — xem supabase/player_saves.sql.';
    if (code === '42501' || msg.includes('row-level security')) return 'Máy chủ từ chối ghi dữ liệu (thiếu quyền RLS cho bảng player_saves).';
    if (msg.includes('failed to fetch') || msg.includes('network') || msg.includes('load failed') || msg.includes('timeout')) return 'Không kết nối được máy chủ — kiểm tra mạng rồi thử lại.';
    if (msg.includes('jwt') || msg.includes('session')) return 'Phiên đăng nhập đã hết hạn — hãy đăng nhập lại.';
    return mode === 'sync' ? 'Chưa lưu được lên đám mây — sẽ thử lại khi có thay đổi tiếp theo.' : 'Có lỗi xảy ra, vui lòng thử lại.';
  }

  /* ---------- Đồng bộ ---------- */
  async function fetchRow(uid) {
    const { data, error } = await sb.from(TABLE).select('save_data, updated_at').eq('user_id', uid).maybeSingle();
    if (error) throw error;
    return data;
  }

  /* Đẩy bản hiện tại lên. Bỏ qua nếu không đổi so với lần đồng bộ trước (trừ force). Trả về true/false. */
  async function push(force) {
    if (!syncOn || !user) return true;
    const pack = S.snapshot(), h = hashPack(pack), m = readMeta();
    if (!force && m.owner === user.id && m.hash === h) { emit('synced'); return true; }
    emit('syncing');
    try {
      const { data, error } = await sb.from(TABLE)
        .upsert({ user_id: user.id, save_data: pack, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
        .select('updated_at').single();
      if (error) throw error;
      writeMeta({ owner: user.id, syncedAt: data.updated_at, hash: h });
      emit('synced');
      return true;
    } catch (e) {
      emit('error', viError(e, 'sync'));
      return false;
    }
  }

  /* Lưu ngay (hủy hẹn giờ debounce, chờ lượt đang gửi). ms = giới hạn thời gian chờ (trả false nếu quá). */
  function flush(ms) {
    clearTimeout(timer); timer = null;
    if (!syncOn) return Promise.resolve(true);
    const run = (async () => {
      while (inflight) { try { await inflight; } catch { /* bỏ qua */ } }
      inflight = push(false);
      try { return await inflight; } finally { inflight = null; }
    })();
    return ms ? Promise.race([run, wait(ms).then(() => false)]) : run;
  }
  function schedule() {
    if (!syncOn || loggingOut) return;
    clearTimeout(timer);
    if (state !== 'syncing') emit('pending');
    timer = setTimeout(() => flush(), DEBOUNCE_MS);
  }

  /* Ghi save_data đám mây đè lên máy này. true = đã ghi (người gọi tải lại trang). */
  function applyCloud(row) {
    const r = S.importPack(row.save_data);
    if (!r.ok) return false;
    writeMeta({ owner: user.id, syncedAt: row.updated_at, hash: hashPack(S.snapshot()) });
    try { localStorage.removeItem(GUEST_KEY); } catch { /* bỏ qua */ }
    return true;
  }

  /* Ghép phiên đăng nhập với dữ liệu trên máy. Trả về 'reload' | 'pushed' | 'ok' | 'offline'.
     - Máy chưa thuộc tài khoản này: đám mây có dữ liệu → tải về; chưa có → đẩy dữ liệu đang có (Khách) lên.
     - Máy đã thuộc tài khoản: đám mây bị thiết bị khác cập nhật → tải về (đám mây thắng); máy có thay đổi chưa gửi → đẩy lên. */
  async function adopt() {
    const m = readMeta();
    let row;
    try { row = await fetchRow(user.id); } catch (e) {
      syncOn = m.owner === user.id;
      emit('offline', viError(e, 'sync'));
      return 'offline';
    }
    const valid = !!(row && row.save_data && S.parsePack(row.save_data).ok);
    if (m.owner !== user.id) {
      if (valid && applyCloud(row)) return 'reload';
      if (m.owner) S.reset(); // dữ liệu còn sót của tài khoản khác → không đẩy nhầm sang tài khoản này
      syncOn = true;
      try { localStorage.removeItem(GUEST_KEY); } catch { /* bỏ qua */ }
      await push(true);
      return 'pushed';
    }
    syncOn = true;
    if (valid && row.updated_at !== m.syncedAt && applyCloud(row)) return 'reload';
    const dirty = hashPack(S.snapshot()) !== m.hash;
    if (dirty || !valid) await push(true); else emit('synced');
    return 'ok';
  }

  /* ---------- Đăng nhập / Đăng ký ---------- */
  async function signIn(name, pass) {
    const v = checkInput(name, pass);
    if (v.error) return { error: v.error };
    try {
      const { data, error } = await sb.auth.signInWithPassword({ email: v.email, password: pass });
      if (error) return { error: viError(error) };
      user = data.user;
    } catch (e) { return { error: viError(e) }; }
    return { result: await adopt() };
  }
  async function signUp(name, pass) {
    const v = checkInput(name, pass);
    if (v.error) return { error: v.error };
    try {
      const { data, error } = await sb.auth.signUp({ email: v.email, password: pass, options: { data: { username: v.username } } });
      if (error) return { error: viError(error) };
      // Supabase giấu "đã tồn tại" khi bật xác nhận email: user trả về không có identity
      if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) return { error: viError({ code: 'user_already_exists' }) };
      if (!data.session) return { error: viError({ code: 'email_not_confirmed' }) };
      user = data.user;
    } catch (e) { return { error: viError(e) }; }
    return { result: await adopt() };
  }

  /* Đăng xuất: ép lưu lần cuối → thoát phiên → xóa sạch dữ liệu phiên trên máy → về màn hình đăng nhập. */
  async function logout(opts) {
    const force = opts && opts.force;
    if (user && syncOn) {
      const ok = await flush(10000);
      if (!ok && !force) return { ok: false, error: lastError || 'Chưa lưu được tiến trình lên đám mây.' };
    }
    loggingOut = true; syncOn = false; clearTimeout(timer);
    try { const { error } = await sb.auth.signOut(); if (error) throw error; }
    catch { try { await sb.auth.signOut({ scope: 'local' }); } catch { /* bỏ qua */ } }
    user = null;
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && (k.startsWith('met4.') || k.startsWith('sb-'))) keys.push(k); }
      keys.forEach(k => localStorage.removeItem(k));
      sessionStorage.clear();
    } catch { /* bỏ qua */ }
    location.replace('index.html');
    return { ok: true };
  }

  /* ---------- Giao diện Đăng nhập / Đăng ký ---------- */
  const ICON_EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const ICON_CLOUD = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.5 19H7a5 5 0 1 1 1.1-9.9A6 6 0 0 1 19.6 11 4 4 0 0 1 17.5 19z"/></svg>';
  let authEl = null;

  /* mode 'gate' = màn chặn lúc vào game (có nút Khách, không đóng được);
     mode 'upgrade' = Khách muốn tạo/đăng nhập tài khoản từ Hồ sơ (đóng được, mặc định tab Đăng ký).
     Trả về Promise: true = đã đăng nhập, false = chơi Khách / đóng. */
  function openAuth(opts) {
    const mode = (opts && opts.mode) || 'gate';
    if (!sb) return Promise.resolve(false);
    if (authEl) authEl.remove();
    let tab = mode === 'upgrade' ? 'up' : 'in', busy = false;
    const prevFocus = document.activeElement;
    const el = document.createElement('div');
    authEl = el;
    el.className = 'auth-gate' + (mode === 'upgrade' ? ' is-upgrade' : '');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'auth-title');
    el.innerHTML = `
      <div class="auth-card">
        ${mode === 'upgrade' ? '<button class="auth-x" type="button" data-x aria-label="Đóng">×</button>' : ''}
        <div class="auth-brand"><b>MET-4</b><span>Chiến Tuyến Chuyển Hóa</span></div>
        <h1 class="auth-title" id="auth-title">${mode === 'upgrade' ? 'Lưu tiến trình lên đám mây' : 'Đăng nhập Phòng Lab'}</h1>
        <div class="auth-tabs" role="tablist">
          <button type="button" role="tab" data-tab="in">Đăng nhập</button>
          <button type="button" role="tab" data-tab="up">Đăng ký</button>
        </div>
        <form class="auth-form" novalidate>
          <label class="auth-field"><span>Tên đăng nhập</span>
            <input name="u" type="text" inputmode="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20" placeholder="vd: dacvu_gan01" required></label>
          <p class="auth-hint">3–20 ký tự · chữ không dấu, số và dấu gạch dưới “_”</p>
          <label class="auth-field"><span>Mật khẩu</span>
            <span class="auth-pass"><input name="p" type="password" minlength="${PASS_MIN}" placeholder="Tối thiểu ${PASS_MIN} ký tự" required>
            <button type="button" class="auth-eye" data-eye aria-label="Hiện mật khẩu" aria-pressed="false">${ICON_EYE}</button></span></label>
          <p class="auth-err" role="alert" aria-live="assertive"></p>
          <button class="auth-submit" type="submit"></button>
        </form>
        <p class="auth-note"></p>
        ${mode === 'gate' ? '<div class="auth-or"><span>hoặc</span></div><button class="auth-guest" type="button" data-guest>Chơi thử không cần tài khoản (Khách)</button><p class="auth-small">Tiến trình Khách chỉ lưu trên máy này. Bạn có thể tạo tài khoản sau trong Hồ sơ mà không mất tiến trình.</p>' : ''}
      </div>`;
    document.body.append(el);
    document.body.classList.add('auth-open');

    const form = el.querySelector('form'), u = form.elements.u, p = form.elements.p;
    const err = el.querySelector('.auth-err'), submit = el.querySelector('.auth-submit'), note = el.querySelector('.auth-note');
    function setTab(t) {
      tab = t;
      el.querySelectorAll('[data-tab]').forEach(b => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
      p.autocomplete = t === 'up' ? 'new-password' : 'current-password';
      submit.textContent = t === 'up' ? 'Tạo tài khoản' : 'Đăng nhập';
      note.innerHTML = t === 'up'
        ? (mode === 'upgrade' ? 'Tiến trình đang chơi (Khách) sẽ được <b>giữ nguyên</b> và lưu lên tài khoản mới.' : 'Không cần email — chỉ cần nhớ tên đăng nhập và mật khẩu.')
        : (mode === 'upgrade' ? 'Lưu ý: đăng nhập tài khoản <b>đã có dữ liệu</b> sẽ thay tiến trình Khách trên máy này bằng dữ liệu đám mây. Muốn giữ tiến trình hiện tại → chọn <b>Đăng ký</b>.' : 'Đăng nhập trên máy mới sẽ tải về đúng tiến trình bạn vừa chơi.');
      err.textContent = '';
    }
    function close(result) {
      el.remove(); if (authEl === el) authEl = null;
      document.body.classList.remove('auth-open');
      if (prevFocus && prevFocus.isConnected) prevFocus.focus();
      done(result);
    }
    function onKey(e) {
      if (e.key === 'Escape' && mode === 'upgrade' && !busy) { e.stopPropagation(); close(false); }
      e.stopPropagation(); // phím trong hộp đăng nhập không lọt xuống Sảnh / Hướng dẫn
    }
    let done;
    const promise = new Promise(r => { done = r; });

    setTab(tab);
    el.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { if (!busy) { setTab(b.dataset.tab); u.focus(); } }));
    el.querySelector('[data-eye]').addEventListener('click', e => {
      const show = p.type === 'password';
      p.type = show ? 'text' : 'password';
      e.currentTarget.setAttribute('aria-pressed', show);
      e.currentTarget.setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
    });
    const x = el.querySelector('[data-x]'); if (x) x.addEventListener('click', () => { if (!busy) close(false); });
    const g = el.querySelector('[data-guest]');
    if (g) g.addEventListener('click', () => {
      try { localStorage.setItem(GUEST_KEY, '1'); } catch { /* bỏ qua */ }
      close(false);
    });
    u.addEventListener('input', () => { err.textContent = ''; });
    p.addEventListener('input', () => { err.textContent = ''; });
    el.addEventListener('keydown', onKey);

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (busy) return;
      const v = checkInput(u.value, p.value);
      if (v.error) { err.textContent = v.error; (v.error.includes('Mật khẩu') ? p : u).focus(); return; }
      busy = true; el.classList.add('busy'); submit.disabled = true;
      submit.textContent = tab === 'up' ? 'Đang tạo tài khoản…' : 'Đang đăng nhập…';
      const r = tab === 'up' ? await signUp(u.value, p.value) : await signIn(u.value, p.value);
      if (r.error) {
        busy = false; el.classList.remove('busy'); submit.disabled = false; setTab(tab);
        err.textContent = r.error; p.select(); p.focus();
        return;
      }
      if (r.result === 'reload') { submit.textContent = 'Đang tải tiến trình từ đám mây…'; location.reload(); return; }
      close(true);
    });
    setTimeout(() => u.focus(), 50);
    return promise;
  }

  /* ---------- Khởi động ---------- */
  const ready = (async () => {
    if (!S) return;
    if (!window.supabase || !window.supabase.createClient) { emit('off', 'Không tải được thư viện đám mây — đang chơi ngoại tuyến (chỉ lưu trên máy này).'); return; }
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      // Khi trang đang đóng: gửi bằng keepalive để yêu cầu lưu không bị trình duyệt hủy giữa chừng
      global: { fetch: (url, o) => fetch(url, unloading ? { ...(o || {}), keepalive: true } : o) },
    });
    window.addEventListener('met4:change', schedule);
    sb.auth.onAuthStateChange((ev, session) => {
      if (ev === 'SIGNED_OUT' && user && !loggingOut) { user = null; syncOn = false; emit('guest', 'Phiên đăng nhập đã hết — tiến trình đang lưu trên máy này.'); }
      else if (session && user && session.user.id === user.id) user = session.user;
    });

    let session = null;
    try { ({ data: { session } } = await sb.auth.getSession()); } catch { session = null; }
    if (session) {
      user = session.user;
      if (role === 'lobby') {
        if (await adopt() === 'reload') { location.reload(); return new Promise(() => {}); }
      } else {
        syncOn = readMeta().owner === user.id; // trong trận chỉ đẩy lên, không tải về
        if (syncOn) { emit('synced'); schedule(); } else emit('off');
      }
      return;
    }
    if (role === 'lobby' && localStorage.getItem(GUEST_KEY) !== '1') {
      const inGame = await openAuth({ mode: 'gate' });
      if (inGame) return;
    }
    emit('guest');
  })();

  // Rời trang / ẩn tab: gửi nốt thay đổi đang chờ (dự phòng — các điểm quan trọng đã ép lưu chủ động)
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) flush(); });
  addEventListener('pagehide', () => { if (timer && syncOn) { unloading = true; flush(); } });

  window.MET4Cloud = {
    ready,
    available: () => !!sb,
    state: () => state,
    error: () => lastError,
    signedIn: () => !!user,
    username: () => loginName(user),
    userId: () => (user ? user.id : null),
    client: () => sb, // dùng chung cho js/pvp.js (Realtime + bảng pvp_rooms)
    flush,
    openAuth,
    logout,
  };
})();
