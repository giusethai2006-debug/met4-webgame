/* MET-4 · Hướng dẫn Tân thủ — Interactive Spotlight Tutorial (dùng chung Sảnh + Bàn đấu).
 * window.MET4Tutorial.run({ steps, onFinish }) → Promise<boolean> (true = đi hết các bước, false = Bỏ qua).
 * step: { sel: 'css' | ['css', ...], title, html, pad?, radius?, place?: 'top'|'bottom'|'left'|'right' }
 *   - Mỗi selector khớp → 1 ô sáng (lỗ trong mặt nạ SVG); phần tử không thấy được bị bỏ qua.
 *   - Không khớp phần tử nào → khung thoại ở giữa màn hình.
 * Lớp phủ chặn mọi thao tác bên dưới để người chơi không lỡ tay bấm đi chỗ khác. */
(function () {
  'use strict';
  const AGENT = { name: 'Đặc vụ Tế bào Gan', code: 'M4-TB01 · LIVER OPS', img: 'images/avatar_gan.png', fallback: 'images/cell_gan.jpg' };
  const NS = 'http://www.w3.org/2000/svg';
  let active = null, seq = 0;

  function build() {
    const mid = 'tut-mask-' + (++seq);
    const root = document.createElement('div');
    root.className = 'tut';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'tut-title');
    root.setAttribute('aria-describedby', 'tut-text');
    root.innerHTML = `
      <svg class="tut-mask" aria-hidden="true"><defs><mask id="${mid}" maskUnits="userSpaceOnUse"><rect class="tut-mask-bg" x="0" y="0" width="100%" height="100%" fill="#fff"/></mask></defs>
        <rect x="0" y="0" width="100%" height="100%" class="tut-shade" mask="url(#${mid})"/></svg>
      <div class="tut-rings" aria-hidden="true"></div>
      <div class="tut-box" role="document">
        <div class="tut-agent">
          <div class="tut-ava"><img alt="" src="${AGENT.img}"></div>
          <span class="tut-agent-code">${AGENT.code}</span>
        </div>
        <div class="tut-body">
          <div class="tut-head">
            <span class="tut-who">${AGENT.name}</span>
            <span class="tut-step" aria-live="polite"></span>
          </div>
          <div class="tut-dots" aria-hidden="true"></div>
          <h3 class="tut-title" id="tut-title"></h3>
          <div class="tut-text" id="tut-text"></div>
          <div class="tut-actions">
            <button type="button" class="tut-skip">Bỏ qua (Skip)</button>
            <span class="tut-keys" aria-hidden="true">Enter tiếp · Esc bỏ qua</span>
            <button type="button" class="tut-next">Tiếp theo <span aria-hidden="true">›</span></button>
          </div>
        </div>
        <i class="tut-corner tl"></i><i class="tut-corner br"></i>
      </div>`;
    const img = root.querySelector('.tut-ava img');
    img.addEventListener('error', () => { if (!img.dataset.fb) { img.dataset.fb = '1'; img.src = AGENT.fallback; img.parentElement.classList.add('is-card'); } });
    document.body.append(root);
    return root;
  }

  function rectsFor(step) {
    const pad = step.pad != null ? step.pad : 10, out = [];
    for (const s of [].concat(step.sel || [])) {
      document.querySelectorAll(s).forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || el.closest('[hidden]')) return;
        out.push({ x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 });
      });
    }
    return out;
  }

  function place(root, step, rects) {
    const box = root.querySelector('.tut-box');
    const vw = innerWidth, vh = innerHeight, m = 14;
    const bw = box.offsetWidth, bh = box.offsetHeight;
    if (!rects.length) { box.style.left = Math.max(m, (vw - bw) / 2) + 'px'; box.style.top = Math.max(m, (vh - bh) / 2) + 'px'; box.dataset.side = 'center'; return; }
    const u = rects.reduce((a, r) => ({ x1: Math.min(a.x1, r.x), y1: Math.min(a.y1, r.y), x2: Math.max(a.x2, r.x + r.w), y2: Math.max(a.y2, r.y + r.h) }), { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity });
    const cx = (u.x1 + u.x2) / 2, cy = (u.y1 + u.y2) / 2, gap = 18;
    const clampX = x => Math.max(m, Math.min(vw - bw - m, x)), clampY = y => Math.max(m, Math.min(vh - bh - m, y));
    const opts = {
      bottom: { ok: u.y2 + gap + bh <= vh - m, x: clampX(cx - bw / 2), y: u.y2 + gap },
      top: { ok: u.y1 - gap - bh >= m, x: clampX(cx - bw / 2), y: u.y1 - gap - bh },
      right: { ok: u.x2 + gap + bw <= vw - m, x: u.x2 + gap, y: clampY(cy - bh / 2) },
      left: { ok: u.x1 - gap - bw >= m, x: u.x1 - gap - bw, y: clampY(cy - bh / 2) },
    };
    const order = [step.place, 'bottom', 'top', 'right', 'left'].filter(Boolean);
    const side = order.find(k => opts[k] && opts[k].ok);
    const p = side ? opts[side] : { x: clampX(cx - bw / 2), y: clampY(vh - bh - m) };
    box.style.left = p.x + 'px'; box.style.top = p.y + 'px';
    box.dataset.side = side || 'over';
  }

  function draw(st) {
    const { root, steps, i } = st, step = steps[i];
    const rects = rectsFor(step);
    // mặt nạ: nền trắng (che tối) + các lỗ đen (vùng sáng)
    const mask = root.querySelector('mask');
    mask.querySelectorAll('.tut-hole').forEach(n => n.remove());
    const rings = root.querySelector('.tut-rings');
    rings.innerHTML = '';
    const rad = step.radius != null ? step.radius : 16;
    for (const r of rects) {
      const h = document.createElementNS(NS, 'rect');
      h.setAttribute('class', 'tut-hole');
      for (const [k, v] of Object.entries({ x: r.x, y: r.y, width: r.w, height: r.h, rx: rad, ry: rad, fill: '#000' })) h.setAttribute(k, v);
      mask.append(h);
      const ring = document.createElement('i');
      ring.className = 'tut-ring';
      Object.assign(ring.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', borderRadius: rad + 'px' });
      rings.append(ring);
    }
    place(root, step, rects);
  }

  function render(st) {
    const { root, steps, i } = st, step = steps[i], last = i === steps.length - 1;
    root.querySelector('.tut-step').textContent = `Bước ${i + 1}/${steps.length}`;
    root.querySelector('.tut-dots').innerHTML = steps.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'cur' : ''}"></i>`).join('');
    root.querySelector('.tut-title').textContent = step.title;
    root.querySelector('.tut-text').innerHTML = step.html;
    const next = root.querySelector('.tut-next');
    next.innerHTML = last ? (st.finishLabel || 'Hoàn tất') + ' <span aria-hidden="true">✓</span>' : 'Tiếp theo <span aria-hidden="true">›</span>';
    next.classList.toggle('is-last', last);
    const box = root.querySelector('.tut-box');
    box.classList.remove('enter'); void box.offsetWidth; box.classList.add('enter');
    if (step.before) try { step.before(); } catch (e) { /* bỏ qua */ }
    draw(st);
    next.focus({ preventScroll: true });
  }

  function end(st, completed) {
    if (active !== st) return;
    active = null;
    removeEventListener('resize', st.onResize);
    document.removeEventListener('keydown', st.onKey, true);
    st.root.classList.add('leave');
    setTimeout(() => st.root.remove(), 220);
    if (st.lastFocus && st.lastFocus.isConnected && st.lastFocus.focus) st.lastFocus.focus({ preventScroll: true });
    st.resolve(completed);
  }

  function run({ steps, finishLabel } = {}) {
    if (active) return Promise.resolve(false);
    const list = (steps || []).filter(Boolean);
    if (!list.length) return Promise.resolve(false);
    return new Promise(resolve => {
      const st = { root: build(), steps: list, i: 0, resolve, finishLabel, lastFocus: document.activeElement };
      active = st;
      const sfx = n => window.MET4Audio && window.MET4Audio.sfx(n);
      const next = () => { sfx('click'); if (st.i >= st.steps.length - 1) end(st, true); else { st.i++; render(st); } };
      const prev = () => { if (st.i > 0) { st.i--; render(st); } };
      st.root.querySelector('.tut-next').addEventListener('click', next);
      st.root.querySelector('.tut-skip').addEventListener('click', () => end(st, false));
      // Bấm ra ngoài khung thoại: không làm gì, chỉ nháy nút Tiếp theo để gợi ý.
      st.root.addEventListener('click', e => {
        if (e.target.closest('.tut-box')) return;
        const b = st.root.querySelector('.tut-next'); b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge');
      });
      st.onKey = e => {
        if (active !== st) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(st, false); }
        else if (e.key === 'ArrowRight' || (e.key === 'Enter' && !e.target.closest('.tut-skip'))) { e.preventDefault(); e.stopPropagation(); next(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); prev(); }
        else if (e.key === 'Tab') { // giữ focus trong khung thoại
          const f = [...st.root.querySelectorAll('button')]; const a = f[0], z = f[f.length - 1];
          if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
          else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
          else if (!st.root.contains(document.activeElement)) { e.preventDefault(); a.focus(); }
        }
      };
      st.onResize = () => { if (active === st) draw(st); };
      document.addEventListener('keydown', st.onKey, true);
      addEventListener('resize', st.onResize);
      render(st);
      // Bố cục sân khấu có thể còn đang co giãn / ảnh đang nạp → vẽ lại vài lần đầu.
      [120, 400, 900].forEach(ms => setTimeout(() => { if (active === st) draw(st); }, ms));
    });
  }

  window.MET4Tutorial = { run, isActive: () => !!active, AGENT };
})();
