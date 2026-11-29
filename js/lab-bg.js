/* MET-4 · Nền động Sci-Fi Bio-Lab cho Sảnh (Canvas 2D, ~30 fps, tự dừng khi ẩn tab / mở màn hình chức năng).
 * Lưới tọa độ phòng lab có chiều sâu · chuỗi xoắn DNA mờ · hạt năng lượng ATP & lục giác trôi chậm · tia quét hologram. */
(function () {
  'use strict';
  const cv = document.getElementById('lab-bg');
  if (!cv || !cv.getContext) return;
  const cx = cv.getContext('2d');
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, parts = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(56, (W * H) / 26000));
    parts = Array.from({ length: n }, () => spawn(true));
  }
  function spawn(anywhere) {
    const hex = Math.random() < 0.35;
    return {
      x: Math.random() * W, y: anywhere ? Math.random() * H : H + 20,
      r: hex ? 6 + Math.random() * 10 : 1.2 + Math.random() * 2.6,
      vy: 6 + Math.random() * 14, vx: (Math.random() - 0.5) * 4,
      hex, rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4,
      gold: !hex && Math.random() < 0.35, a: 0.25 + Math.random() * 0.5,
    };
  }
  function hexPath(x, y, r, rot) {
    cx.beginPath();
    for (let i = 0; i < 6; i++) { const t = rot + i * Math.PI / 3; cx[i ? 'lineTo' : 'moveTo'](x + r * Math.cos(t), y + r * Math.sin(t)); }
    cx.closePath();
  }

  function draw(t) {
    cx.clearRect(0, 0, W, H);
    const hz = H * 0.6, vx = W * 0.5;

    // Tường sau: lưới đo đạc mờ
    cx.strokeStyle = 'rgba(61,230,255,0.045)'; cx.lineWidth = 1;
    cx.beginPath();
    for (let x = (t * 4) % 64; x < W; x += 64) { cx.moveTo(x, 0); cx.lineTo(x, hz); }
    for (let y = 32; y < hz; y += 64) { cx.moveTo(0, y); cx.lineTo(W, y); }
    cx.stroke();

    // Sàn: lưới phối cảnh tiến về phía người xem
    const fade = cx.createLinearGradient(0, hz, 0, H);
    fade.addColorStop(0, 'rgba(61,230,255,0)'); fade.addColorStop(1, 'rgba(61,230,255,0.22)');
    cx.strokeStyle = fade; cx.beginPath();
    for (let i = -24; i <= 24; i++) { cx.moveTo(vx + i * 8, hz); cx.lineTo(vx + i * W * 0.11, H); }
    const off = (t * 0.25) % 1;
    for (let i = 0; i < 16; i++) { const k = (i + off) / 16, y = hz + (H - hz) * k * k; cx.moveTo(0, y); cx.lineTo(W, y); }
    cx.stroke();
    // Đường chân trời phát sáng
    const hl = cx.createLinearGradient(0, 0, W, 0);
    hl.addColorStop(0, 'rgba(61,230,255,0)'); hl.addColorStop(0.5, 'rgba(61,230,255,0.35)'); hl.addColorStop(1, 'rgba(255,79,163,0)');
    cx.fillStyle = hl; cx.fillRect(0, hz - 1, W, 2);

    // Chuỗi xoắn DNA mờ bên phải
    const hxX = W * 0.885, amp = Math.min(70, W * 0.045), step = 18;
    for (let y = -20, i = 0; y < H + 20; y += step, i++) {
      const ph = y * 0.022 + t * 0.6, s1 = Math.sin(ph), x1 = hxX + s1 * amp, x2 = hxX - s1 * amp;
      const depth = (Math.cos(ph) + 1) / 2;
      if (i % 2 === 0) { cx.strokeStyle = `rgba(169,195,216,${0.05 + 0.06 * depth})`; cx.beginPath(); cx.moveTo(x1, y); cx.lineTo(x2, y); cx.stroke(); }
      cx.fillStyle = `rgba(61,230,255,${0.12 + 0.25 * depth})`; cx.beginPath(); cx.arc(x1, y, 2 + 1.6 * depth, 0, 7); cx.fill();
      cx.fillStyle = `rgba(255,79,163,${0.12 + 0.25 * (1 - depth)})`; cx.beginPath(); cx.arc(x2, y, 2 + 1.6 * (1 - depth), 0, 7); cx.fill();
    }

    // Hạt năng lượng ATP & lục giác trôi chậm
    for (const p of parts) {
      if (p.hex) {
        cx.strokeStyle = `rgba(61,255,176,${p.a * 0.5})`; cx.lineWidth = 1.2;
        hexPath(p.x, p.y, p.r, p.rot); cx.stroke();
      } else {
        const g = cx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
        const c = p.gold ? '255,201,64' : '61,230,255';
        g.addColorStop(0, `rgba(${c},${p.a})`); g.addColorStop(1, `rgba(${c},0)`);
        cx.fillStyle = g; cx.beginPath(); cx.arc(p.x, p.y, p.r * 4, 0, 7); cx.fill();
      }
    }

    // Tia quét hologram mảnh, quét xuống mỗi ~7 giây
    const sy = ((t % 7) / 7) * (H + 160) - 80;
    const sg = cx.createLinearGradient(0, sy - 60, 0, sy + 4);
    sg.addColorStop(0, 'rgba(61,230,255,0)'); sg.addColorStop(1, 'rgba(61,230,255,0.07)');
    cx.fillStyle = sg; cx.fillRect(0, sy - 60, W, 64);
    cx.fillStyle = 'rgba(160,245,255,0.18)'; cx.fillRect(0, sy, W, 1);
  }

  function update(dt) {
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      p.y -= p.vy * dt; p.x += p.vx * dt; p.rot += p.vr * dt;
      if (p.y < -30) parts[i] = spawn(false);
    }
  }

  let last = 0, acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || document.body.classList.contains('has-screen')) { last = now; return; }
    const dt = Math.min(0.1, (now - (last || now)) / 1000);
    last = now; acc += dt;
    if (acc < 1 / 30) return; // giới hạn ~30 fps
    update(acc); acc = 0;
    draw(now / 1000);
  }

  addEventListener('resize', () => { resize(); if (REDUCED) draw(0); });
  resize();
  if (REDUCED) draw(0); else requestAnimationFrame(frame);
})();
