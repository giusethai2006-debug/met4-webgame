/* MET-4 · Âm thanh dùng chung (Sảnh + Trận đấu). Không thư viện ngoài.
 * - Ưu tiên MP3 thật trong audio/ (bgm_lobby.mp3, bgm_battle.mp3, bgm_victory.mp3); thiếu file → nhạc synth Web Audio API.
 * - Tự mở khóa âm thanh ở cú click/phím đầu tiên (chính sách autoplay của trình duyệt).
 * - Nút Bật/Tắt + thanh âm lượng, lưu localStorage 'met4.audio'.
 * API: MET4Audio.init(track, { slot }), play(track), sfx(name), setTension(bool), setCritical(bool).
 * SFX: click, summon (nạp năng lượng triệu hồi), hit (va chạm nặng), shield (đỡ đòn), shatter (vỡ kính/Khiên),
 *      counter (hóa giải), boss (còi báo động Boss), warn (cảnh báo sớm), heartbeat, lose,
 *      chest (mở rương), flip (lật thẻ), rare (thẻ hiếm sáng rực), celebrate (nạp gói), vipup (lên cấp VIP / lên cấp). */
(function () {
  'use strict';
  const KEY = 'met4.audio';
  const FILES = { lobby: 'audio/bgm_lobby.mp3', battle: 'audio/bgm_battle.mp3', victory: 'audio/bgm_victory.mp3' };
  const st = { muted: false, vol: 0.8, v: 2 };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    // Bản cũ mặc định 0.5 (người chơi phản hồi nhỏ) → ai chưa từng chỉnh thì nâng lên mặc định mới 1 lần
    if (saved.v !== 2) { if (saved.vol === 0.5 || saved.vol == null) saved.vol = 0.8; saved.v = 2; }
    Object.assign(st, saved);
  } catch { /* mặc định */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* bỏ qua */ } };
  const level = () => (st.muted ? 0 : st.vol);

  let ctx = null, master, music, sfxBus, echo, noiseBuf;
  let unlocked = false, track = null, tension = false, critical = false, mp3 = null, seq = null, heart = null;
  const mp3Ok = {};

  /* ---------- Đồ thị Web Audio ---------- */
  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    /* Chuỗi tổng: master → cắt siêu trầm → nén "keo" → bù gain (to hơn rõ rệt) → limiter → soft-clip tanh → loa.
       Loa điện thoại không phát được < ~80 Hz, để nguyên siêu trầm chỉ gây rè; limiter + tanh bảo đảm không vỡ tiếng. */
    master = ctx.createGain();
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 55; hp.Q.value = 0.7;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 8; comp.ratio.value = 3.5; comp.attack.value = 0.005; comp.release.value = 0.22;
    const makeup = ctx.createGain(); makeup.gain.value = 1.9;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -4; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.12;
    const clip = ctx.createWaveShaper();
    const curve = new Float32Array(2048);
    for (let i = 0; i < curve.length; i++) { const x = (i / (curve.length - 1)) * 2 - 1; curve[i] = Math.tanh(1.3 * x) / Math.tanh(1.3) * 0.94; }
    clip.curve = curve; clip.oversample = '2x';
    master.connect(hp); hp.connect(comp); comp.connect(makeup); makeup.connect(limiter); limiter.connect(clip); clip.connect(ctx.destination);
    // Cân bằng: nhạc nền nổi rõ (0.95) nhưng SFX vẫn đè lên được ở khoảnh khắc quan trọng (0.8)
    music = ctx.createGain(); music.gain.value = 0.95; music.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.8; sfxBus.connect(master);
    // Vang (delay phản hồi + lọc thấp) — dùng chung cho nhạc & SFX
    echo = ctx.createDelay(1); echo.delayTime.value = 0.32;
    const fb = ctx.createGain(); fb.gain.value = 0.3;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
    const wet = ctx.createGain(); wet.gain.value = 0.32;
    echo.connect(lp); lp.connect(fb); fb.connect(echo); lp.connect(wet); wet.connect(music);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyVol();
    return ctx;
  }
  function applyVol() {
    if (ctx) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.05);
    if (mp3) mp3.volume = Math.min(1, level());
  }
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  /* Một nốt: dạng sóng + bao hình; lọc thấp tùy chọn (lp, lpTo = quét bộ lọc, q = cộng hưởng). */
  function tone(dest, t, f, d, { type = 'sine', g = 0.1, a = 0.02, f2 = 0, lp = 0, lpTo = 0, q = 0.7, det = 0, send = 0 } = {}) {
    const o = ctx.createOscillator(), v = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det;
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    v.gain.setValueAtTime(0.0001, t);
    v.gain.exponentialRampToValueAtTime(g, t + a);
    v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    let n = o;
    if (lp) {
      const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = q;
      fl.frequency.setValueAtTime(lp, t);
      if (lpTo) fl.frequency.exponentialRampToValueAtTime(lpTo, t + Math.max(a * 2, d * 0.6));
      o.connect(fl); n = fl;
    }
    n.connect(v); v.connect(dest);
    if (send) { const s = ctx.createGain(); s.gain.value = send; v.connect(s); s.connect(echo); }
    o.start(t); o.stop(t + d + 0.05);
  }
  function noise(dest, t, d, { g = 0.05, hp = 0, lp = 0, bp = 0, q = 1, send = 0 } = {}) {
    const s = ctx.createBufferSource(), v = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true;
    let n = s;
    const filt = (type, f) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; n.connect(x); n = x; };
    if (hp) filt('highpass', hp);
    if (lp) filt('lowpass', lp);
    if (bp) filt('bandpass', bp);
    v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    n.connect(v); v.connect(dest);
    if (send) { const x = ctx.createGain(); x.gain.value = send; v.connect(x); x.connect(echo); }
    s.start(t, Math.random() * 0.5); s.stop(t + d + 0.05);
  }
  /* Bộ trống điện tử */
  const kick = (dest, t, g = 0.42) => { tone(dest, t, 160, 0.3, { g, f2: 40, a: 0.002 }); noise(dest, t, 0.02, { g: g * 0.15, hp: 3000 }); };
  const snare = (dest, t, g = 0.07) => { noise(dest, t, 0.16, { g, bp: 1900, q: 0.8 }); tone(dest, t, 230, 0.09, { type: 'triangle', g: g * 1.2, f2: 160, a: 0.002 }); };
  const clap = (dest, t, g = 0.06) => { [0, 0.012, 0.024].forEach(o => noise(dest, t + o, 0.1, { g, bp: 1400, q: 1.4, send: 0.15 })); };
  const hat = (dest, t, g = 0.022, open = false) => noise(dest, t, open ? 0.16 : 0.035, { g, hp: 8000 });
  /* Kèn synth: 2 sóng răng cưa lệch nhẹ qua bộ lọc mở dần (tiếng "brass"). */
  function brass(dest, t, m, d, g = 0.05, send = 0.25) {
    [-9, 9].forEach(det => tone(dest, t, mtof(m), d, { type: 'sawtooth', g, a: 0.04, lp: 500, lpTo: 3400, q: 1.2, det, send }));
    tone(dest, t, mtof(m - 12), d, { type: 'square', g: g * 0.35, a: 0.04, lp: 1200 });
  }
  /* Bộ lập lịch nhìn trước 0,25 s — nhịp ổn định kể cả khi tab bận. */
  function sequencer(stepDur, fn) {
    let next = ctx.currentTime + 0.1, step = 0;
    const id = setInterval(() => { while (next < ctx.currentTime + 0.25) { fn(step++, next); next += stepDur(); } }, 50);
    return { stop: () => clearInterval(id) };
  }

  /* ---------- Nhạc synth ---------- */
  const SYNTH = {
    /* Sảnh: Cyberpunk Bio-Lab, 105 BPM — bass mạch đập móc 8 (kiểu sidechain), kick đều, arpeggio 16 sắc nét qua delay. */
    lobby() {
      const prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am – F – C – G
      const roots = [33, 29, 36, 31];
      const arpOrder = [0, 1, 2, 3, 2, 1, 0, 2, 1, 3, 2, 0, 1, 2, 3, 1];
      return sequencer(() => 60 / 105 / 4, (s, t) => {
        const bar = Math.floor(s / 16) % 4, k = s % 16, ch = prog[bar], r = roots[bar];
        const sweep = 900 + 1500 * (0.5 + 0.5 * Math.sin(s / 24)); // lọc arpeggio mở/đóng chậm
        if (k % 4 === 0) kick(music, t, 0.3);
        if (k === 4 || k === 12) clap(music, t, 0.03);
        if (k % 4 === 2) hat(music, t, 0.02, k === 14);
        else if (k % 2 === 1) hat(music, t, 0.009);
        // Bass mạch đập: nốt móc 8 bật lên giữa các phách (pumping)
        if (k % 2 === 0) tone(music, t + 0.03, mtof(r + (k % 8 === 6 ? 12 : 0)), 0.2, { type: 'sawtooth', g: k % 4 === 2 ? 0.085 : 0.05, lp: 420, lpTo: 260, a: 0.02 });
        tone(music, t, mtof(r - 12), 0.12, { type: 'sine', g: k % 4 === 0 ? 0.0001 : 0.06, a: 0.03 });
        // Arpeggio 16
        const tones = [...ch, ch[0] + 12];
        tone(music, t, mtof(tones[arpOrder[k]] + 12), 0.13, { type: 'square', g: 0.02, lp: sweep, q: 4, a: 0.003, send: 0.35 });
        // Pad mỏng đầu ô nhịp
        if (k === 0) ch.forEach((m, i) => tone(music, t, mtof(m), 2.2, { type: 'sawtooth', g: 0.012, a: 0.5, lp: 900, det: i % 2 ? 7 : -7, send: 0.2 }));
        // Chuông lấp lánh thưa
        if (k === 10 && bar % 2 === 1) tone(music, t, mtof(ch[2] + 24), 0.8, { type: 'sine', g: 0.022, a: 0.005, send: 0.7 });
      });
    },
    /* Trận đấu: Anime card-battle, Rê thứ 140 BPM (căng thẳng 148) — kick + hi-hat, bass chạy liên tục, lead saw/square qua lowpass. */
    battle() {
      const roots = [38, 34, 36, 33];                       // Dm – Bb – C – A
      const pads = [[62, 65, 69], [58, 62, 65], [60, 64, 67], [57, 61, 64]];
      const lead = [
        [74, 0, 74, 76, 77, 0, 76, 74, 72, 0, 74, 0, 69, 0, 0, 0],
        [70, 0, 70, 72, 74, 0, 72, 70, 69, 0, 70, 0, 65, 0, 0, 0],
        [72, 0, 72, 74, 76, 0, 74, 72, 76, 0, 79, 0, 77, 0, 76, 0],
        [76, 0, 73, 0, 76, 0, 79, 0, 81, 0, 79, 0, 76, 0, 73, 0],
      ];
      const bassPat = [0, 0, 12, 0, 0, 12, 0, 0, 0, 0, 12, 0, 0, 12, 0, 7];
      const darkRoots = [38, 39, 38, 37];                   // Dm – Eb – Dm – C# (căng)
      const darkArp = [0, 3, 7, 12, 1, 7, 12, 15];
      return sequencer(() => 60 / (tension ? 148 : 140) / 4, (s, t) => {
        const bar = Math.floor(s / 16) % 4, k = s % 16, sd = 60 / (tension ? 148 : 140) / 4;
        const r = (tension ? darkRoots : roots)[bar];
        // Trống
        if (k % 4 === 0 || (tension && k === 14)) kick(music, t, 0.4);
        if (k === 4 || k === 12) { snare(music, t, 0.075); clap(music, t, 0.025); }
        hat(music, t, k % 2 ? 0.013 : 0.022, k === 6 || k === 14);
        if (tension && k % 2) noise(music, t, 0.03, { g: 0.012, hp: 10000 });
        // Bass chạy móc kép
        tone(music, t, mtof(r - 12 + bassPat[k]), sd * 0.9, { type: 'sawtooth', g: 0.075, lp: tension ? 1100 : 760, lpTo: 300, q: 3, a: 0.004 });
        if (k % 4 === 0) tone(music, t, mtof(r - 24), sd * 3, { type: 'sine', g: 0.08, a: 0.005 });
        if (!tension) {
          // Lead giai điệu
          const m = lead[bar][k];
          if (m) {
            const len = lead[bar][(k + 1) % 16] ? sd * 0.95 : sd * 1.8;
            tone(music, t, mtof(m), len, { type: 'sawtooth', g: 0.03, lp: 1400, lpTo: 2600, q: 2, a: 0.006, send: 0.3 });
            tone(music, t, mtof(m), len, { type: 'square', g: 0.014, lp: 2200, a: 0.006, det: 6 });
          }
          if (k === 0) pads[bar].forEach((p, i) => tone(music, t, mtof(p), sd * 15, { type: 'sawtooth', g: 0.01, a: 0.2, lp: 1000, det: i % 2 ? 8 : -8 }));
        } else {
          // Pha Boss: arpeggio tối, chạy móc kép + stab cảnh báo
          tone(music, t, mtof(r + 24 + darkArp[s % 8]), sd * 0.9, { type: 'square', g: 0.022, lp: 2600, q: 3, a: 0.003, send: 0.25 });
          if (k === 0 || k === 6 || k === 12) tone(music, t, mtof(r + 12), sd * 2, { type: 'sawtooth', g: 0.04, lp: 1800, lpTo: 600, a: 0.004, det: 12 });
          if (k === 0 && bar % 2 === 0) tone(music, t, mtof(r + 13), sd * 14, { type: 'sawtooth', g: 0.016, lp: 900, a: 0.4 });
        }
      });
    },
    /* Chiến thắng: kèn synth hào hùng (Đô trưởng) — "ta-ta-ta TAAA" + hợp âm IV–V–I dứt khoát, rồi ngân. */
    victory() {
      const t = ctx.currentTime + 0.08, b = 0.2;
      const mel = [[67, 0, 0.6], [67, 1, 0.6], [67, 2, 0.6], [72, 3, 3.6], [70, 7, 1.6], [72, 9, 1], [74, 10, 1], [76, 11, 2.6], [74, 14, 0.8], [76, 15, 0.8], [79, 16, 6]];
      mel.forEach(([m, at, d]) => brass(music, t + at * b, m, d * b + 0.12, 0.045, 0.3));
      const chords = [[0, [60, 64, 67], 36], [3, [60, 64, 67], 36], [7, [58, 62, 65], 34], [11, [60, 65, 69], 41], [14, [62, 67, 71], 43], [16, [60, 64, 67, 72], 36]];
      chords.forEach(([at, ch, bass], i) => {
        const d = (i === chords.length - 1 ? 7 : (chords[i + 1][0] - at)) * b;
        ch.forEach(m => brass(music, t + at * b, m - 12, d, 0.02, 0.15));
        tone(music, t + at * b, mtof(bass), d, { type: 'triangle', g: 0.12, a: 0.01 });
        kick(music, t + at * b, 0.35);
      });
      [0, 1, 2].forEach(i => snare(music, t + i * b, 0.06));
      for (let i = 0; i < 6; i++) snare(music, t + (13 + i * 0.5) * b, 0.03 + i * 0.012);
      noise(music, t + 16 * b, 1.6, { g: 0.05, hp: 6000, send: 0.3 });                    // cymbal
      [72, 76, 79, 84].forEach((m, i) => tone(music, t + 16 * b + i * 0.05, mtof(m + 12), 1.4, { type: 'sine', g: 0.02, send: 0.6 }));
      return { stop() {} };
    },
  };

  /* ---------- Hiệu ứng âm thanh ---------- */
  const now = () => ctx.currentTime + 0.005;
  const SFX = {
    click() { const t = now(); tone(sfxBus, t, 900, 0.07, { g: 0.04, f2: 1300, a: 0.003 }); },
    /* Triệu hồi 3D: tiếng nạp năng lượng dâng lên rồi "bùng" sáng. */
    summon() {
      const t = now();
      tone(sfxBus, t, 110, 0.6, { type: 'sawtooth', g: 0.05, f2: 880, lp: 400, lpTo: 4000, q: 6, a: 0.05 });
      tone(sfxBus, t, 220, 0.55, { type: 'sine', g: 0.06, f2: 1320, a: 0.03 });
      noise(sfxBus, t, 0.5, { g: 0.03, bp: 2500, q: 2 });
      const hit = t + 0.48;
      [0, 4, 7, 12].forEach((iv, i) => tone(sfxBus, hit + i * 0.035, mtof(84 + iv), 0.45, { type: 'triangle', g: 0.03, send: 0.5 }));
      tone(sfxBus, hit, 70, 0.3, { g: 0.12, f2: 40, a: 0.003 });
    },
    /* Va chạm nặng khi trừ HP. */
    hit() {
      const t = now();
      tone(sfxBus, t, 180, 0.35, { g: 0.32, f2: 38, a: 0.002 });
      tone(sfxBus, t, 90, 0.4, { type: 'square', g: 0.06, f2: 30, lp: 600, a: 0.002 });
      noise(sfxBus, t, 0.25, { g: 0.2, lp: 1400 });
      noise(sfxBus, t, 0.06, { g: 0.08, hp: 3000 });
    },
    /* Khiên đỡ đòn: tiếng "keng" năng lượng. */
    shield() {
      const t = now();
      tone(sfxBus, t, 1400, 0.3, { type: 'triangle', g: 0.05, f2: 900, send: 0.4 });
      tone(sfxBus, t, 2100, 0.18, { type: 'sine', g: 0.025, send: 0.3 });
      noise(sfxBus, t, 0.08, { g: 0.05, bp: 3500, q: 3 });
    },
    /* Khiên vỡ: tiếng vỡ kính — nhiễu cao tần + nhiều mảnh "leng keng" ngẫu nhiên. */
    shatter() {
      const t = now();
      noise(sfxBus, t, 0.45, { g: 0.12, hp: 2500 });
      noise(sfxBus, t, 0.12, { g: 0.1, bp: 5000, q: 1.5 });
      tone(sfxBus, t, 120, 0.2, { g: 0.12, f2: 50, a: 0.002 });
      for (let i = 0; i < 9; i++) tone(sfxBus, t + 0.02 + Math.random() * 0.35, 2600 + Math.random() * 4200, 0.12 + Math.random() * 0.15, { type: 'sine', g: 0.018 + Math.random() * 0.015, a: 0.001, send: 0.25 });
    },
    /* Hóa giải / Chặn thành công. */
    counter() {
      const t = now();
      [72, 79, 84, 88].forEach((m, i) => tone(sfxBus, t + i * 0.05, mtof(m), 0.5, { type: 'triangle', g: 0.04, send: 0.5 }));
      tone(sfxBus, t, 600, 0.4, { type: 'sine', g: 0.04, f2: 2400 });
    },
    /* Boss ra: còi báo động lên xuống + nền trầm. */
    boss() {
      const t = now();
      tone(sfxBus, t, 50, 2.4, { type: 'sawtooth', g: 0.14, lp: 300, a: 0.1 });
      for (let i = 0; i < 3; i++) {
        tone(sfxBus, t + i * 0.7, 520, 0.68, { type: 'sawtooth', g: 0.045, f2: 1040, lp: 2400, a: 0.03 });
        tone(sfxBus, t + i * 0.7, 523, 0.68, { type: 'square', g: 0.02, f2: 1046, lp: 1800, a: 0.03 });
      }
      kick(sfxBus, t, 0.5); noise(sfxBus, t, 1.2, { g: 0.06, lp: 500 });
    },
    /* Cảnh báo sớm (Đồng hồ = 1). */
    warn() {
      const t = now();
      [0, 0.18].forEach(o => { tone(sfxBus, t + o, 880, 0.14, { type: 'square', g: 0.03, lp: 2500, a: 0.004 }); tone(sfxBus, t + o, 660, 0.14, { type: 'square', g: 0.02, lp: 2000, a: 0.004 }); });
    },
    /* Nhịp tim "thình–thịch". */
    heartbeat() {
      const t = now();
      tone(sfxBus, t, 70, 0.18, { g: 0.32, f2: 42, a: 0.004 });
      tone(sfxBus, t + 0.2, 62, 0.16, { g: 0.22, f2: 38, a: 0.004 });
    },
    lose() {
      const t = now();
      [67, 63, 60, 55].forEach((m, i) => tone(sfxBus, t + i * 0.3, mtof(m), 0.6, { type: 'sawtooth', g: 0.035, lp: 1200, lpTo: 400, send: 0.3 }));
      tone(sfxBus, t + 1.2, 55, 1.6, { type: 'sine', g: 0.15, f2: 30 });
    },
    /* Hộp Ma Thuật: mở rương — rung khóa, "cạch", luồng sáng bung ra. */
    chest() {
      const t = now();
      for (let i = 0; i < 4; i++) noise(sfxBus, t + i * 0.07, 0.04, { g: 0.06, bp: 900 + i * 200, q: 3 });
      tone(sfxBus, t + 0.3, 220, 0.12, { type: 'square', g: 0.05, lp: 900, a: 0.002 });
      noise(sfxBus, t + 0.3, 0.06, { g: 0.1, bp: 1500, q: 2 });
      tone(sfxBus, t + 0.34, 300, 0.9, { type: 'sawtooth', g: 0.035, f2: 1800, lp: 600, lpTo: 5000, a: 0.05 });
      noise(sfxBus, t + 0.34, 0.9, { g: 0.04, hp: 5000, send: 0.4 });
      [76, 79, 83, 88, 91].forEach((m, i) => tone(sfxBus, t + 0.5 + i * 0.06, mtof(m), 0.6, { type: 'triangle', g: 0.03, send: 0.6 }));
    },
    /* Lật thẻ: "phạch" + ánh sáng nhỏ. */
    flip() {
      const t = now();
      noise(sfxBus, t, 0.07, { g: 0.09, bp: 2500, q: 0.8 });
      tone(sfxBus, t + 0.04, 1200, 0.25, { type: 'triangle', g: 0.03, f2: 1800, send: 0.4 });
    },
    /* Thẻ hiếm: lật thẻ sáng rực — tiếng ngân lấp lánh đi lên. */
    rare() {
      const t = now();
      noise(sfxBus, t, 0.07, { g: 0.09, bp: 2500, q: 0.8 });
      tone(sfxBus, t, 400, 0.7, { type: 'sawtooth', g: 0.03, f2: 2400, lp: 800, lpTo: 6000, a: 0.04 });
      [72, 76, 79, 84, 88, 91, 96].forEach((m, i) => tone(sfxBus, t + 0.1 + i * 0.05, mtof(m), 0.9, { type: 'sine', g: 0.035, send: 0.7 }));
      [60, 64, 67, 72].forEach(m => tone(sfxBus, t + 0.1, mtof(m), 1.4, { type: 'triangle', g: 0.025, a: 0.05, send: 0.4 }));
    },
    /* Nạp gói thành công: xu rơi leng keng + hợp âm vui. */
    celebrate() {
      const t = now();
      for (let i = 0; i < 7; i++) { const at = t + i * 0.07; tone(sfxBus, at, 1800 + i * 160, 0.18, { type: 'square', g: 0.015, lp: 5000, a: 0.002 }); tone(sfxBus, at + 0.03, 2400 + i * 160, 0.2, { type: 'sine', g: 0.025, a: 0.002, send: 0.3 }); }
      [[60, 64, 67], [65, 69, 72], [67, 71, 74], [72, 76, 79]].forEach((ch, i) => ch.forEach(m => tone(sfxBus, t + 0.5 + i * 0.12, mtof(m), i === 3 ? 1.1 : 0.2, { type: 'triangle', g: 0.03, send: 0.35 })));
    },
    /* Lên cấp VIP / lên cấp: kèn fanfare ngắn. */
    vipup() {
      const t = now();
      [[67, 0, 0.14], [72, 0.14, 0.14], [76, 0.28, 0.14], [79, 0.42, 0.8]].forEach(([m, at, d]) => brass(sfxBus, t + at, m, d, 0.05, 0.35));
      [60, 64, 67, 72].forEach(m => brass(sfxBus, t + 0.42, m - 12, 0.9, 0.018, 0.2));
      noise(sfxBus, t + 0.42, 1, { g: 0.04, hp: 6000, send: 0.3 });
      for (let i = 0; i < 6; i++) tone(sfxBus, t + 0.5 + i * 0.06, mtof(88 + (i % 3) * 3), 0.4, { type: 'sine', g: 0.02, send: 0.6 });
    },
  };

  /* ---------- Phát nhạc nền (MP3 thật → synth dự phòng) ---------- */
  function stopAll() {
    if (seq) { seq.stop(); seq = null; }
    if (mp3) { mp3.pause(); mp3.src = ''; mp3 = null; }
  }
  function startSynth(name) {
    if (!ensure() || track !== name) return;
    seq = SYNTH[name]();
  }
  function start(name) {
    stopAll();
    if (!unlocked || !name) return;
    if (mp3Ok[name] === false) return startSynth(name);
    const a = new Audio(FILES[name]);
    a.loop = name !== 'victory';
    a.volume = Math.min(1, level());
    mp3 = a;
    const fallback = () => { if (mp3 !== a) return; mp3Ok[name] = false; mp3 = null; startSynth(name); };
    a.addEventListener('error', fallback, { once: true });
    a.play().then(() => { mp3Ok[name] = true; if (tension) a.playbackRate = 1.06; }).catch(err => { if (err && err.name !== 'NotAllowedError') fallback(); });
  }
  function play(name) { if (name === track && (seq || mp3)) return; track = name; start(name); }

  function unlock() {
    if (unlocked) return;
    unlocked = true;
    ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume();
    start(track);
    if (critical) startHeart();
    renderWidget();
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, unlock, { once: false, passive: true, capture: true }));
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) { ctx.suspend(); if (mp3) mp3.pause(); }
    else if (unlocked) { ctx.resume(); if (mp3) mp3.play().catch(() => {}); }
  });
  // Tiếng "tách" nhẹ khi bấm nút
  let lastClick = 0;
  document.addEventListener('click', e => {
    if (!unlocked || !e.target.closest('button, a.btn, [role="tab"]') || e.target.closest('.met4-audio')) return;
    const t = performance.now(); if (t - lastClick < 60) return; lastClick = t;
    sfx('click');
  }, true);

  const lastSfx = {};
  function sfx(name) {
    if (!unlocked || st.muted || !SFX[name] || !ensure()) return;
    const t = performance.now();
    if (t - (lastSfx[name] || 0) < 45) return; // chống chồng tiếng cùng loại trong cùng 1 khung
    lastSfx[name] = t;
    try { SFX[name](); } catch { /* bỏ qua */ }
  }
  function setTension(on) {
    if (tension === on) return;
    tension = on;
    if (mp3) mp3.playbackRate = on ? 1.06 : 1;
  }
  /* Nguy kịch (HP thấp): nhịp tim dồn dập lặp lại. */
  function startHeart() {
    if (heart || !unlocked) return;
    sfx('heartbeat');
    heart = setInterval(() => { if (!document.hidden) sfx('heartbeat'); }, 900);
  }
  function setCritical(on) {
    if (critical === on) return;
    critical = on;
    if (on) startHeart(); else if (heart) { clearInterval(heart); heart = null; }
  }

  /* ---------- Nút điều khiển ---------- */
  const CSS = `.met4-audio{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 12px 0 4px;border-radius:20px;background:rgba(4,14,30,.78);border:1px solid rgba(98,220,255,.35);backdrop-filter:blur(8px);color:#e8f6ff;font:600 12px 'Exo 2',system-ui,sans-serif;z-index:85}
.met4-audio.float{position:fixed;top:12px;right:12px}
.met4-audio button{width:34px;height:34px;border:0;border-radius:50%;display:grid;place-items:center;cursor:pointer;color:#3de6ff;background:rgba(61,230,255,.12)}
.met4-audio button:hover{background:rgba(61,230,255,.25)}
.met4-audio button[aria-pressed="true"]{color:#ff8a96;background:rgba(255,93,108,.15)}
.met4-audio svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.met4-audio input{width:84px;accent-color:#3de6ff;cursor:pointer}
.met4-audio .ma-hint{color:#ffc940;white-space:nowrap}
.met4-audio:focus-within{box-shadow:0 0 0 3px rgba(61,230,255,.35)}`;
  let widget = null;
  const ICON_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/></svg>';
  function renderWidget() {
    if (!widget) return;
    const b = widget.querySelector('button'), r = widget.querySelector('input'), h = widget.querySelector('.ma-hint');
    b.innerHTML = st.muted ? ICON_OFF : ICON_ON;
    b.setAttribute('aria-pressed', st.muted);
    b.setAttribute('aria-label', st.muted ? 'Bật âm thanh' : 'Tắt âm thanh');
    b.title = b.getAttribute('aria-label');
    r.value = Math.round(st.vol * 100);
    h.hidden = unlocked || st.muted;
  }
  function mount(slot) {
    if (!document.getElementById('met4-audio-css')) { const s = document.createElement('style'); s.id = 'met4-audio-css'; s.textContent = CSS; document.head.append(s); }
    widget = document.createElement('div');
    widget.className = 'met4-audio' + (slot ? '' : ' float');
    widget.setAttribute('role', 'group');
    widget.setAttribute('aria-label', 'Âm thanh');
    widget.innerHTML = '<button type="button"></button><input type="range" min="0" max="100" step="5" aria-label="Âm lượng"><span class="ma-hint">Chạm để bật nhạc</span>';
    (slot || document.body).append(widget);
    widget.querySelector('button').addEventListener('click', () => {
      st.muted = !st.muted; save(); applyVol(); renderWidget();
      if (!st.muted && unlocked && !seq && !mp3) start(track);
    });
    widget.querySelector('input').addEventListener('input', e => {
      st.vol = +e.target.value / 100; if (st.vol > 0 && st.muted) st.muted = false;
      save(); applyVol(); renderWidget();
    });
    renderWidget();
  }

  window.MET4Audio = {
    init(name, { slot = null } = {}) { track = name; mount(slot); },
    play, sfx, setTension, setCritical,
    get muted() { return st.muted; },
    /* Chẩn đoán: nguồn nhạc đang phát ('mp3' | 'synth' | 'none'). */
    get status() { return { unlocked, track, source: mp3 ? 'mp3' : seq ? 'synth' : 'none', tension, critical, ctx: ctx ? ctx.state : 'none', ...st }; },
  };
})();
