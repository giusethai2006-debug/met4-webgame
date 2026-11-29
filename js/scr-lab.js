/* MET-4 · Màn hình Bài tập — Phòng Lab Thực Hành.
 * Tab Trắc nghiệm: (1) Luyện theo Đề thi CTUMP · (2) Thi thử Tổng hợp tính giờ · (3) Quiz Thẻ bài hằng ngày.
 * Tab Giải Thế Cờ. Ngân hàng đề: data/ctump_quiz.js (window.MET4_CTUMP), sinh bởi scripts/import_exams.py. */
(function () {
  'use strict';
  const S = window.MET4Store, C = window.MET4Content;
  const { esc, fmt, icon, BY, COLOR_KEY, cardImg, toast, openScreen, openCard, openModal, closeModal } = window.MET4UI;

  const ROUND = 5, PER_ATP = 50, PER_EXP = 20, PUZZLE_ATP = 150;
  const BATCH = 15;
  const MOCKS = [{ n: 20, min: 10, label: 'Thi nhanh', title: '20 câu · 10 phút' }, { n: 60, min: 30, label: 'Đề chuẩn', title: '60 câu · 30 phút' }];
  const SOURCE = 'Tổng hợp đề thi cuối kỳ Hóa sinh – ĐH Y Dược Cần Thơ (CTUMP)';
  const R = S.CTUMP_REWARD;
  const LETTER = 'ABCD';
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const SND = n => window.MET4Audio && window.MET4Audio.sfx(n);
  const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

  /* ---------- Ngân hàng đề CTUMP (nạp lười, chạy được cả khi mở bằng file://) ---------- */
  let BANK = null, bankLoading = null;
  function prepare(list) {
    const norm = s => String(s).toLowerCase().replace(/\s+/g, ' ').trim();
    const exams = [], byExam = {}, twins = {};
    for (const q of list) {
      if (!byExam[q.examId]) {
        const m = /^(.*\S)\s*\(([^()]*)\)\s*$/.exec(q.exam); // tách cặp ngoặc CUỐI: "Đề 6 – Đề 200 (Bổ sung) (HK II…, Y K50)"
        byExam[q.examId] = { id: q.examId, name: q.exam, short: m ? m[1] : q.exam, sub: m ? m[2] : '', code: q.examCode, qs: [] };
        exams.push(byExam[q.examId]);
      }
      byExam[q.examId].qs.push(q);
      q.key = norm(q.question) + '|' + norm(q.options[q.answer]);
      (twins[q.key] = twins[q.key] || []).push(q.id);
    }
    for (const q of list) q.ids = [q.id, ...twins[q.key].filter(x => x !== q.id)];
    return { all: list, exams, byExam, uniq: Object.keys(twins).length, source: (list[0] && list[0].source) || SOURCE };
  }
  function loadBank() {
    if (BANK) return Promise.resolve(BANK);
    if (bankLoading) return bankLoading;
    bankLoading = new Promise((res, rej) => {
      const done = list => { BANK = prepare(list); res(BANK); };
      if (Array.isArray(window.MET4_CTUMP)) return done(window.MET4_CTUMP);
      const s = document.createElement('script');
      s.src = 'data/ctump_quiz.js';
      s.onload = () => (Array.isArray(window.MET4_CTUMP) ? done(window.MET4_CTUMP) : rej(new Error('empty')));
      s.onerror = () => fetch('data/ctump_quiz.json').then(r => r.json()).then(done).catch(rej);
      document.head.append(s);
    }).catch(err => { bankLoading = null; throw err; });
    return bankLoading;
  }

  /* Nhãn nguồn trang trọng — dùng ở đầu mục, trong lúc làm và ở bảng kết quả. */
  const srcLine = examName => `<p class="src-line">${icon('i-book')}<span><b>Nguồn:</b> ${esc(BANK ? BANK.source : SOURCE)}${examName ? ` <span class="src-exam">· ${esc(examName)}</span>` : ''}</span></p>`;
  const progBar = (x, y, label = 'Đã chinh phục') => `<div class="ct-prog" role="progressbar" aria-valuemin="0" aria-valuemax="${y}" aria-valuenow="${x}" aria-label="${label}: ${x} trên ${y} câu">
      <div class="ct-bar"><i style="width:${pct(x, y)}%"></i></div><small>${label}: <b class="mono">${x} / ${y}</b> câu</small></div>`;

  function open(startTab = 'quiz') {
    let tab = startTab, sub = 'exam';
    let timer = null, keyHandler = null;
    const stop = () => { if (timer) { clearInterval(timer); timer = null; } keyHandler = null; };
    const body = openScreen({ id: 'lab', eyebrow: 'Phòng Lab Thực Hành', eyebrowIcon: 'i-flask', title: 'Bài tập', accent: '#3dffb0', onClose: stop });
    body.innerHTML = `
      <div class="lab-screen">
        <aside class="src-banner glass" id="src-banner" aria-label="Nguồn đề thi"></aside>
        <div class="tabs" role="tablist" aria-label="Chế độ bài tập">
          <button class="tab" role="tab" id="tab-quiz" data-tab="quiz">${icon('i-quiz')} Trắc nghiệm Hóa sinh</button>
          <button class="tab" role="tab" id="tab-puzzle" data-tab="puzzle">${icon('i-puzzle')} Giải Thế Cờ</button>
        </div>
        <div class="lab-panel" id="lab-panel" role="tabpanel"></div>
      </div>`;
    const panel = body.querySelector('#lab-panel');
    const banner = body.querySelector('#src-banner');
    let view = panel; // vùng vẽ của chế độ đang chọn
    panel.addEventListener('keydown', e => { if (keyHandler && !e.altKey && !e.ctrlKey && !e.metaKey) keyHandler(e); });

    function drawBanner() {
      if (!banner.isConnected) return;
      const total = BANK ? BANK.all.length : 0, got = BANK ? S.ctumpCount(BANK.all.map(q => q.id)) : 0;
      banner.innerHTML = `
        <span class="src-seal" aria-hidden="true">${icon('i-book')}</span>
        <div class="src-text">
          <small>Nguồn đề thi chính thức của mục Bài tập</small>
          <b>${esc(BANK ? BANK.source : SOURCE)}</b>
          <span>${BANK ? `${BANK.exams.length} đề · ${total} câu trắc nghiệm (${BANK.uniq} câu khác nhau) · đáp án theo bảng đáp án của từng đề` : 'Đang nạp ngân hàng đề…'}</span>
        </div>
        ${BANK ? progBar(got, total) : ''}`;
    }
    window.addEventListener('met4:change', drawBanner);
    const prevStop = stop;
    // gỡ listener khi rời màn hình
    const obs = new MutationObserver(() => { if (!banner.isConnected) { window.removeEventListener('met4:change', drawBanner); obs.disconnect(); prevStop(); } });
    obs.observe(body, { childList: true });
    drawBanner();

    function setTab(t) {
      stop();
      tab = t;
      body.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
      panel.setAttribute('aria-labelledby', 'tab-' + t);
      if (t === 'quiz') quizHome(); else { view = panel; puzzleList(); }
    }
    body.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });

    /* ================= TRẮC NGHIỆM: khung chọn chế độ ================= */
    function quizHome() {
      stop();
      panel.innerHTML = `
        <div class="ct-modes" role="tablist" aria-label="Chế độ trắc nghiệm">
          <button class="ct-mode" role="tab" data-sub="exam">${icon('i-book')}<span><b>Luyện theo Đề</b><small>Chọn đề · đợt 15 câu hoặc trọn bộ · chấm ngay</small></span></button>
          <button class="ct-mode" role="tab" data-sub="mock">${icon('i-clock')}<span><b>Thi thử Tổng hợp</b><small>Rút ngẫu nhiên · tính giờ · nộp bài mới chấm</small></span>${S.ctumpMockAvailable() ? '<i class="dot-mini" aria-label="Có thưởng hôm nay"></i>' : ''}</button>
          <button class="ct-mode" role="tab" data-sub="daily">${icon('i-card')}<span><b>Quiz Thẻ bài</b><small>${C.QUIZ.length} câu cơ chế thẻ · thưởng mỗi ngày</small></span>${S.quizRewardAvailable() ? '<i class="dot-mini" aria-label="Có thưởng hôm nay"></i>' : ''}</button>
        </div>
        <div class="ct-view" id="ct-view"></div>`;
      view = panel.querySelector('#ct-view');
      panel.querySelector('.ct-modes').addEventListener('click', e => { const b = e.target.closest('[data-sub]'); if (b) setSub(b.dataset.sub); });
      setSub(sub);
    }
    function setSub(s) {
      stop();
      sub = s;
      panel.querySelectorAll('[data-sub]').forEach(b => b.setAttribute('aria-selected', b.dataset.sub === s));
      if (s === 'daily') return quizIntro();
      view.innerHTML = `<div class="ct-loading glass">${icon('i-flask')} Đang nạp ngân hàng đề thi…</div>`;
      loadBank().then(() => { drawBanner(); if (sub === s) (s === 'exam' ? examList() : mockIntro()); })
        .catch(() => { view.innerHTML = `<div class="qe bad"><b>${icon('i-info')} Không nạp được ngân hàng đề.</b><p>Thiếu file <code>data/ctump_quiz.js</code>. Chạy <code>python scripts/import_exams.py</code> (hoặc <code>scripts\\import_exams.ps1</code>) để tạo lại.</p></div>`; });
    }

    /* ================= (1) LUYỆN THEO ĐỀ ================= */
    function examList() {
      stop();
      view.innerHTML = `
        <p class="m-desc ct-lead">Chọn một đề rồi làm <b>từng đợt ${BATCH} câu</b> (đỡ ngợp) hoặc <b>trọn bộ</b>. Chọn đáp án là chấm ngay.
          Đúng lần đầu <b>+${R.firstAtp} Xu ATP · +${R.firstExp} EXP</b>, làm lại câu đã thuộc <b>+${R.againAtp} Xu ATP</b>.</p>
        <div class="ct-exams">${BANK.exams.map(ex => {
          const ids = ex.qs.map(q => q.id), got = S.ctumpCount(ids);
          const batches = [];
          for (let f = 0; f < ex.qs.length; f += BATCH) {
            const part = ex.qs.slice(f, f + BATCH), g = S.ctumpCount(part.map(q => q.id));
            batches.push(`<button class="ct-batch ${g === part.length ? 'done' : ''}" data-exam="${ex.id}" data-from="${f}" data-to="${f + part.length}">
              <span>Câu ${part[0].no}–${part[part.length - 1].no}</span><small class="mono">${g}/${part.length}</small></button>`);
          }
          return `<article class="ct-exam glass ${got === ids.length ? 'done' : ''}">
            <header><span class="ct-exam-code mono">${esc(ex.short.toUpperCase())}</span><h3>${esc(ex.sub || ex.name)}</h3></header>
            ${progBar(got, ids.length)}
            <div class="ct-batches">${batches.join('')}</div>
            <button class="btn btn-primary ct-full" data-exam="${ex.id}" data-from="0" data-to="${ex.qs.length}">${icon('i-quiz')} Trọn bộ ${ex.qs.length} câu</button>
          </article>`;
        }).join('')}</div>`;
      view.querySelector('.ct-exams').addEventListener('click', e => {
        const b = e.target.closest('[data-exam]'); if (!b) return;
        practice(BANK.byExam[b.dataset.exam], +b.dataset.from, +b.dataset.to);
      });
    }

    function practice(ex, from, to) {
      stop();
      const qs = ex.qs.slice(from, to), n = qs.length, full = from === 0 && to === ex.qs.length;
      let i = 0, correct = 0, done = 0, atp = 0, exp = 0, ups = 0, firsts = 0;
      const wrong = [];
      const runLabel = full ? `Trọn bộ ${n} câu` : `Đợt Câu ${qs[0].no}–${qs[n - 1].no}`;

      function show() {
        const q = qs[i], known = S.ctumpSolved(q.id);
        let answered = false;
        view.innerHTML = `
          <div class="quiz-card glass ct-card">
            ${srcLine(ex.name)}
            <div class="quiz-top">
              <span class="m-eyebrow">Câu ${q.no} · ${i + 1}/${n} · ${esc(runLabel)}</span>
              <div class="ct-runbar" aria-hidden="true"><i style="width:${pct(i, n)}%"></i></div>
              <span class="quiz-score mono" title="Số câu đúng">${icon('i-check')} ${correct}</span>
              <button class="btn btn-ghost btn-sm" id="ct-stop">Kết thúc</button>
            </div>
            ${known ? `<span class="ct-known">${icon('i-check')} Đã thuộc · ôn lại +${R.againAtp} ATP</span>` : ''}
            <h3 class="quiz-q ct-q" id="quiz-q">${esc(q.question)}</h3>
            <div class="quiz-opts ct-opts" role="group" aria-labelledby="quiz-q">
              ${q.options.map((o, k) => `<button class="quiz-opt" data-k="${k}"><span class="mono">${LETTER[k]}</span>${esc(o)}</button>`).join('')}
            </div>
            <p class="ct-keys">Phím tắt: <kbd>A</kbd>–<kbd>D</kbd> chọn đáp án · <kbd>Enter</kbd> câu tiếp</p>
            <div class="quiz-explain" id="quiz-explain" aria-live="polite"></div>
          </div>`;
        view.querySelector('.quiz-opt').focus();
        view.querySelector('#ct-stop').addEventListener('click', finish);
        const pick = k => {
          if (answered) return;
          answered = true; done++;
          const ok = k === q.answer;
          view.querySelectorAll('.quiz-opt').forEach((x, j) => {
            x.disabled = true;
            if (j === q.answer) x.classList.add('right'); else if (j === k) x.classList.add('wrong');
          });
          let gain = '';
          if (ok) {
            correct++;
            const r = S.ctumpAnswer(q.ids);
            atp += r.atp; exp += r.exp; ups += r.levelUps; if (r.first) firsts++;
            gain = `<span class="gain">+${r.atp} ATP${r.exp ? ` · +${r.exp} EXP` : ''} ${r.first ? '(chinh phục mới)' : '(ôn lại)'}</span>`;
            SND('shield');
          } else { wrong.push({ q, pick: k }); SND('hit'); }
          const last = i === n - 1;
          view.querySelector('#quiz-explain').innerHTML = `
            <div class="qe ${ok ? 'ok' : 'bad'}">
              <b>${ok ? `${icon('i-check')} Chính xác!` : `${icon('i-info')} Chưa đúng.`}</b> ${gain}
              <p>Đáp án đúng theo bảng đáp án ${esc(ex.short)}: <b>${LETTER[q.answer]}. ${esc(q.options[q.answer])}</b>${q.answerFrom ? ` <small class="muted">(đề này không kèm bảng đáp án — đối chiếu câu trùng ${esc(q.answerFrom.replace('_c', ' · Câu ').replace('de', 'Đề '))})</small>` : ''}</p>
            </div>
            <div class="m-actions"><button class="btn btn-primary" id="quiz-next">${last ? 'Xem kết quả' : 'Câu tiếp theo'}</button></div>`;
          const nx = view.querySelector('#quiz-next');
          nx.focus();
          nx.addEventListener('click', () => { i++; if (i < n) show(); else finish(); });
        };
        view.querySelector('.quiz-opts').addEventListener('click', e => { const b = e.target.closest('.quiz-opt'); if (b) pick(+b.dataset.k); });
        keyHandler = e => {
          const k = LETTER.indexOf(e.key.toUpperCase());
          if (!answered && k >= 0 && k < q.options.length && !e.target.matches('input')) { e.preventDefault(); pick(k); }
          else if (answered && e.key === 'Enter' && e.target.id !== 'quiz-next') { e.preventDefault(); view.querySelector('#quiz-next').click(); }
        };
      }

      function finish() {
        stop();
        const got = S.ctumpCount(ex.qs.map(q => q.id));
        const nextFrom = to < ex.qs.length ? to : null;
        const grade = !done ? 'Bạn chưa trả lời câu nào trong đợt này.' : correct === done ? 'Xuất sắc! Không sai câu nào.' : pct(correct, done) >= 80 ? 'Rất tốt! Xem lại vài câu sai bên dưới nhé.' : pct(correct, done) >= 50 ? 'Khá ổn — ôn lại các câu sai rồi làm lại đợt này.' : 'Cần ôn thêm — đọc kỹ đáp án đúng ở danh sách bên dưới.';
        view.innerHTML = `
          <div class="quiz-result glass ct-result">
            ${srcLine(ex.name)}
            <span class="m-eyebrow">${esc(runLabel)} · Luyện theo Đề</span>
            <div class="qr-score"><b class="mono">${correct}</b><span>/ ${done} câu đã làm${done < n ? ` (đợt có ${n})` : ''}</span></div>
            <h3>${grade}</h3>
            ${atp ? `<div class="reward-row"><span class="reward-chip">${icon('i-atp', '')}+${fmt(atp)} ATP</span>${exp ? `<span class="reward-chip">${icon('i-star')}+${exp} EXP</span>` : ''}${firsts ? `<span class="reward-chip">${icon('i-check')}${firsts} câu chinh phục mới</span>` : ''}</div>` : ''}
            <div class="ct-result-prog">${progBar(got, ex.qs.length, `${ex.short} · Đã chinh phục`)}</div>
            ${reviewHTML(wrong, false)}
            <div class="m-actions" style="justify-content:center">
              <button class="btn btn-ghost" id="r-list">${icon('i-back')} Chọn đề khác</button>
              <button class="btn btn-ghost" id="r-again">Làm lại đợt này</button>
              ${nextFrom != null && !full ? `<button class="btn btn-primary" id="r-next" data-autofocus>Đợt tiếp: Câu ${ex.qs[nextFrom].no}–${ex.qs[Math.min(nextFrom + BATCH, ex.qs.length) - 1].no}</button>` : ''}
            </div>
          </div>`;
        if (ups) toast(`Lên Cấp ${S.get().level}!`);
        if (done && correct === done) SND('celebrate');
        view.querySelector('#r-list').addEventListener('click', examList);
        view.querySelector('#r-again').addEventListener('click', () => practice(ex, from, to));
        const nx = view.querySelector('#r-next');
        if (nx) nx.addEventListener('click', () => practice(ex, nextFrom, Math.min(nextFrom + BATCH, ex.qs.length)));
        (nx || view.querySelector('#r-again')).focus({ preventScroll: true });
        body.scrollTop = 0;
      }
      show();
    }

    /* Danh sách xem lại câu sai (dùng chung 2 chế độ). */
    function reviewHTML(list, showOrigin) {
      if (!list.length) return '';
      return `<section class="ct-review">
        <h4>${icon('i-info')} Xem lại ${list.length} câu sai${showOrigin ? ' / bỏ trống' : ''}</h4>
        <ol>${list.map(({ q, pick }) => `<li>
          <span class="ct-rv-origin mono">${showOrigin ? esc(BANK.byExam[q.examId].short) + ' · ' : ''}Câu ${q.no}</span>
          <p class="ct-q">${esc(q.question)}</p>
          <p class="ct-rv-pick ${pick == null ? 'blank' : ''}">${pick == null ? 'Bỏ trống' : `Bạn chọn: <b>${LETTER[pick]}. ${esc(q.options[pick])}</b>`}</p>
          <p class="ct-rv-right">Đáp án đúng: <b>${LETTER[q.answer]}. ${esc(q.options[q.answer])}</b></p>
        </li>`).join('')}</ol></section>`;
    }

    /* ================= (2) THI THỬ TỔNG HỢP ================= */
    function mockIntro() {
      stop();
      const avail = S.ctumpMockAvailable();
      view.innerHTML = `
        <div class="ct-mock-intro">
          <p class="m-desc ct-lead">Câu hỏi được <b>rút ngẫu nhiên từ toàn bộ ${BANK.exams.length} đề</b> (${BANK.uniq} câu khác nhau, không lặp). Làm hết rồi <b>nộp bài mới chấm điểm</b>; hết giờ hệ thống tự nộp.</p>
          <div class="ct-presets">${MOCKS.map((m, k) => `
            <button class="ct-preset glass" data-mock="${k}" ${k === 0 ? 'data-autofocus' : ''}>
              <span class="ct-preset-ic">${icon(k ? 'i-trophy' : 'i-clock')}</span>
              <small>${esc(m.label)}</small><b>${esc(m.title)}</b>
              <span class="mono">${(m.min * 60 / m.n).toFixed(0)} giây / câu</span>
            </button>`).join('')}</div>
          <ul class="qi-rules ct-rules">
            <li>${icon('i-atp', 'cur-ic')}<span>Mỗi câu đúng: lần đầu <b>+${R.firstAtp} ATP · +${R.firstExp} EXP</b>, câu đã thuộc <b>+${R.againAtp} ATP</b></span></li>
            <li>${icon('i-nad', 'cur-ic')}<span>Đạt <b>≥ ${R.mockPct}%</b>: <b>+${R.mockNad} Tinh thể NAD+</b> · đạt <b>≥ ${R.ticketPct}%</b>: tặng thêm <b>1 Vé mở Hộp Đột Biến</b> (1 lần/ngày)</span></li>
            <li>${icon('i-calendar')}<span>${avail ? `<b>Thưởng NAD+ hôm nay: còn 1 lượt</b> (tính cho lần đầu đạt ≥ ${R.mockPct}%)` : 'Đã nhận thưởng NAD+ hôm nay — vẫn có thưởng ATP/EXP theo từng câu. Quay lại ngày mai!'}</span></li>
          </ul>
        </div>`;
      view.querySelector('.ct-presets').addEventListener('click', e => { const b = e.target.closest('[data-mock]'); if (b) mockRun(MOCKS[+b.dataset.mock]); });
      view.querySelector('[data-autofocus]').focus();
    }

    function mockRun(preset) {
      stop();
      const seen = new Set(), qs = [];
      for (const q of shuffle(BANK.all)) { if (seen.has(q.key)) continue; seen.add(q.key); qs.push(q); if (qs.length >= preset.n) break; }
      const n = qs.length, picks = new Array(n).fill(null), limit = preset.min * 60, t0 = Date.now();
      let i = 0, left = limit, submitted = false;
      const examCount = new Set(qs.map(q => q.examId)).size;
      const label = `Thi thử Tổng hợp · ${n} câu rút từ ${examCount} đề`;

      view.innerHTML = `
        <div class="ct-mock">
          <div class="ct-mock-head glass">
            ${srcLine(label)}
            <div class="ct-mock-bar">
              <span class="ct-timer mono" id="ct-timer" role="timer" aria-label="Thời gian còn lại">${icon('i-clock')}<b>${mmss(left)}</b></span>
              <span class="ct-answered mono" id="ct-answered">0/${n} đã chọn</span>
              <button class="btn btn-gold" id="ct-submit">${icon('i-check')} Nộp bài</button>
            </div>
          </div>
          <div class="ct-mock-main">
            <div class="quiz-card glass ct-card" id="ct-qbox"></div>
            <nav class="ct-nav glass" aria-label="Danh sách câu"><span class="m-eyebrow">Bảng câu hỏi</span><div class="ct-nav-grid" id="ct-nav"></div></nav>
          </div>
        </div>`;
      const qbox = view.querySelector('#ct-qbox'), nav = view.querySelector('#ct-nav'), tEl = view.querySelector('#ct-timer');

      function drawNav() {
        nav.innerHTML = qs.map((_, k) => `<button class="ct-nav-n ${picks[k] != null ? 'on' : ''} ${k === i ? 'cur' : ''}" data-go="${k}" aria-label="Câu ${k + 1}${picks[k] != null ? ', đã chọn ' + LETTER[picks[k]] : ', chưa chọn'}">${k + 1}</button>`).join('');
        view.querySelector('#ct-answered').textContent = `${picks.filter(x => x != null).length}/${n} đã chọn`;
      }
      function show() {
        const q = qs[i];
        qbox.innerHTML = `
          <div class="quiz-top">
            <span class="m-eyebrow">Câu ${i + 1} / ${n}</span>
            <span class="ct-origin mono">${esc(BANK.byExam[q.examId].short)} · Câu ${q.no}</span>
          </div>
          <h3 class="quiz-q ct-q" id="quiz-q">${esc(q.question)}</h3>
          <div class="quiz-opts ct-opts" role="radiogroup" aria-labelledby="quiz-q">
            ${q.options.map((o, k) => `<button class="quiz-opt ${picks[i] === k ? 'picked' : ''}" role="radio" aria-checked="${picks[i] === k}" data-k="${k}"><span class="mono">${LETTER[k]}</span>${esc(o)}</button>`).join('')}
          </div>
          <div class="m-actions ct-step">
            <button class="btn btn-ghost" id="ct-prev" ${i === 0 ? 'disabled' : ''}>${icon('i-back')} Câu trước</button>
            <button class="btn btn-primary" id="ct-next">${i === n - 1 ? 'Xem bảng câu hỏi' : 'Câu sau ›'}</button>
          </div>
          <p class="ct-keys">Phím tắt: <kbd>A</kbd>–<kbd>D</kbd> chọn · <kbd>←</kbd> <kbd>→</kbd> chuyển câu</p>`;
        drawNav();
        qbox.querySelector('.quiz-opts').addEventListener('click', e => { const b = e.target.closest('.quiz-opt'); if (b) choose(+b.dataset.k); });
        qbox.querySelector('#ct-prev').addEventListener('click', () => go(i - 1));
        qbox.querySelector('#ct-next').addEventListener('click', () => (i === n - 1 ? view.querySelector('#ct-submit').focus() : go(i + 1)));
        const f = qbox.querySelector('.quiz-opt.picked') || qbox.querySelector('.quiz-opt');
        if (f) f.focus({ preventScroll: true });
      }
      function choose(k) {
        picks[i] = k;
        qbox.querySelectorAll('.quiz-opt').forEach((x, j) => { x.classList.toggle('picked', j === k); x.setAttribute('aria-checked', j === k); });
        drawNav();
        SND('click');
        if (i < n - 1) setTimeout(() => { if (!submitted && qs[i] && picks[i] === k) go(i + 1); }, 260);
      }
      function go(k) { if (k < 0 || k >= n) return; i = k; show(); }
      nav.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(+b.dataset.go); });
      keyHandler = e => {
        if (e.target.matches('input')) return;
        const k = LETTER.indexOf(e.key.toUpperCase());
        if (k >= 0 && k < qs[i].options.length) { e.preventDefault(); choose(k); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
      };
      view.querySelector('#ct-submit').addEventListener('click', () => {
        const blank = picks.filter(x => x == null).length;
        if (!blank) return submit(false);
        const box = openModal(`
          <span class="m-eyebrow">${icon('i-clock')} Thi thử Tổng hợp</span>
          <h2 class="m-title" id="modal-title">Nộp bài?</h2>
          <p class="m-desc">Bạn còn <b>${blank} câu chưa chọn</b> — các câu bỏ trống sẽ tính là sai.</p>
          <div class="m-actions"><button class="btn btn-ghost" data-close data-autofocus>Làm tiếp</button><button class="btn btn-gold" id="m-submit">Nộp bài</button></div>`);
        box.querySelector('#m-submit').addEventListener('click', () => { closeModal(); submit(false); });
      });

      function tick() {
        left = Math.max(0, limit - Math.floor((Date.now() - t0) / 1000));
        if (!tEl.isConnected) return stop();
        tEl.querySelector('b').textContent = mmss(left);
        tEl.classList.toggle('warn', left <= 60);
        if (left <= 0) { closeModal(); submit(true); }
      }
      timer = setInterval(tick, 1000);

      function submit(timeUp) {
        if (submitted) return;
        submitted = true;
        stop();
        const used = Math.min(limit, Math.round((Date.now() - t0) / 1000));
        const right = [], wrong = [];
        qs.forEach((q, k) => (picks[k] === q.answer ? right : wrong).push({ q, pick: picks[k] }));
        const p = pct(right.length, n);
        const r = right.length ? S.ctumpAnswerMany(right.map(x => x.q.ids)) : { atp: 0, exp: 0, first: 0, again: 0, levelUps: 0 };
        const bonus = S.ctumpMockReward(p);
        let bonusHTML;
        if (bonus) bonusHTML = `<span class="reward-chip big">${icon('i-nad', '')}+${bonus.nad} Tinh thể NAD+</span>${bonus.ticket ? `<span class="reward-chip big">${icon('i-box')}+1 Vé Hộp Đột Biến</span>` : ''}`;
        else if (p >= R.mockPct) bonusHTML = `<p class="muted">Đạt ≥ ${R.mockPct}% nhưng thưởng NAD+ hôm nay đã nhận — quay lại ngày mai.</p>`;
        else bonusHTML = `<p class="muted">Cần đạt ≥ ${R.mockPct}% (${Math.ceil(n * R.mockPct / 100)}/${n} câu) để nhận +${R.mockNad} NAD+${S.ctumpMockAvailable() ? ' — hôm nay vẫn còn lượt thưởng' : ''}.</p>`;
        const grade = p >= 95 ? 'Xuất sắc — phong độ thi cuối kỳ!' : p >= 80 ? 'Rất tốt — bạn đã sẵn sàng cho kỳ thi.' : p >= 50 ? 'Đạt — ôn thêm các câu sai bên dưới.' : 'Chưa đạt — luyện theo từng đề để củng cố.';
        view.innerHTML = `
          <div class="quiz-result glass ct-result">
            ${srcLine(label)}
            <span class="m-eyebrow">${timeUp ? `${icon('i-clock')} Hết giờ — hệ thống đã tự nộp bài` : 'Kết quả Thi thử Tổng hợp'}</span>
            <div class="qr-score"><b class="mono">${right.length}</b><span>/ ${n} · ${p}%</span></div>
            <h3>${grade}</h3>
            <p class="m-desc">Thời gian làm bài: <b class="mono">${mmss(used)}</b> / ${mmss(limit)}</p>
            <div class="reward-row">${r.atp ? `<span class="reward-chip">${icon('i-atp', '')}+${fmt(r.atp)} ATP</span>` : ''}${r.exp ? `<span class="reward-chip">${icon('i-star')}+${r.exp} EXP</span>` : ''}${r.first ? `<span class="reward-chip">${icon('i-check')}${r.first} câu chinh phục mới</span>` : ''}${bonus ? bonusHTML : ''}</div>
            ${bonus ? '' : bonusHTML}
            ${reviewHTML(wrong, true)}
            <div class="m-actions" style="justify-content:center">
              <button class="btn btn-ghost" id="r-home">${icon('i-back')} Chọn chế độ khác</button>
              <button class="btn btn-primary" id="r-again" data-autofocus>Thi lại ${esc(preset.title)}</button>
            </div>
          </div>`;
        if (r.levelUps) toast(`Lên Cấp ${S.get().level}!`);
        if (bonus) { SND(bonus.ticket ? 'vipup' : 'celebrate'); toast(bonus.ticket ? `Đạt ${p}%! +${bonus.nad} NAD+ và 1 Vé Hộp Đột Biến` : `Đạt ${p}%! +${bonus.nad} Tinh thể NAD+`); }
        view.querySelector('#r-home').addEventListener('click', mockIntro);
        view.querySelector('#r-again').addEventListener('click', () => mockRun(preset));
        view.querySelector('#r-again').focus({ preventScroll: true });
        body.scrollTop = 0;
        drawBanner();
      }
      show();
    }

    /* ================= (3) QUIZ THẺ BÀI HẰNG NGÀY ================= */
    function quizIntro() {
      const can = S.quizRewardAvailable();
      view.innerHTML = `
        <div class="quiz-intro glass">
          <div class="qi-icon">${icon('i-quiz')}</div>
          <div class="qi-text">
            <h3>Daily Quiz · ${C.QUIZ.length} câu trong ngân hàng</h3>
            <p>Mỗi lượt gồm <b>${ROUND} câu ngẫu nhiên</b> bám sát Lore và cơ chế của các thẻ bài. Sau mỗi câu có giải thích ngắn gọn.</p>
            <ul class="qi-rules">
              <li>${icon('i-atp', 'cur-ic')} Trả lời đúng: <b>+${PER_ATP} Xu ATP</b> và <b>+${PER_EXP} EXP</b> mỗi câu</li>
              <li>${icon('i-calendar')} ${can ? '<b>Lượt có thưởng hôm nay: còn 1</b>' : 'Đã nhận thưởng hôm nay — các lượt tiếp theo là <b>luyện tập</b> (không thưởng). Quay lại vào ngày mai!'}</li>
            </ul>
          </div>
          <button class="btn ${can ? 'btn-gold' : 'btn-primary'} btn-lg" id="quiz-start" data-autofocus>${can ? 'Bắt đầu lượt có thưởng' : 'Luyện tập'}</button>
        </div>`;
      view.querySelector('#quiz-start').addEventListener('click', () => quizRun(can));
      view.querySelector('#quiz-start').focus();
    }

    function quizRun(rewarded) {
      if (rewarded) S.markQuizRewarded();
      const qs = shuffle(C.QUIZ).slice(0, ROUND).map(q => {
        const opts = shuffle(q.o.map((t, i) => ({ t, ok: i === q.a })));
        return { ...q, opts };
      });
      let i = 0, correct = 0, atp = 0, exp = 0, ups = 0;

      function show() {
        const q = qs[i];
        view.innerHTML = `
          <div class="quiz-card glass">
            <div class="quiz-top">
              <span class="m-eyebrow">Câu ${i + 1} / ${ROUND}${rewarded ? '' : ' · Luyện tập'}</span>
              <div class="quiz-dots" aria-hidden="true">${qs.map((_, k) => `<i class="${k < i ? (qs[k].right ? 'ok' : 'bad') : k === i ? 'cur' : ''}"></i>`).join('')}</div>
              <span class="quiz-score mono">${icon('i-check')} ${correct}</span>
            </div>
            <h3 class="quiz-q" id="quiz-q">${esc(q.q)}</h3>
            <div class="quiz-opts" role="group" aria-labelledby="quiz-q">
              ${q.opts.map((o, k) => `<button class="quiz-opt" data-k="${k}"><span class="mono">${'ABCD'[k]}</span>${esc(o.t)}</button>`).join('')}
            </div>
            <div class="quiz-explain" id="quiz-explain" aria-live="polite"></div>
          </div>`;
        view.querySelector('.quiz-opt').focus();
        view.querySelector('.quiz-opts').addEventListener('click', e => {
          const b = e.target.closest('.quiz-opt'); if (!b || q.answered) return;
          q.answered = true;
          const pick = q.opts[+b.dataset.k];
          q.right = pick.ok;
          view.querySelectorAll('.quiz-opt').forEach((x, k) => {
            x.disabled = true;
            if (q.opts[k].ok) x.classList.add('right');
            else if (x === b) x.classList.add('wrong');
          });
          let gain = '';
          if (pick.ok) {
            correct++;
            if (rewarded) {
              const got = S.reward({ atp: PER_ATP, exp: PER_EXP });
              atp += PER_ATP; exp += PER_EXP; ups += got.levelUps;
              gain = `<span class="gain">+${PER_ATP} ATP · +${PER_EXP} EXP</span>`;
            }
          }
          const c = BY[q.card];
          const last = i === ROUND - 1;
          view.querySelector('#quiz-explain').innerHTML = `
            <div class="qe ${pick.ok ? 'ok' : 'bad'}">
              <b>${pick.ok ? `${icon('i-check')} Chính xác!` : `${icon('i-info')} Chưa đúng.`}</b> ${gain}
              <p>${esc(q.why)}</p>
              ${c ? `<button class="qe-card" data-card="${c.code}">${cardImg(c)}<span>Thẻ liên quan: <b>${esc(c.name)}</b><small>Bấm để xem Lore & cơ chế</small></span></button>` : ''}
            </div>
            <div class="m-actions"><button class="btn btn-primary" id="quiz-next">${last ? 'Xem kết quả' : 'Câu tiếp theo'}</button></div>`;
          const cardBtn = view.querySelector('.qe-card');
          if (cardBtn) cardBtn.addEventListener('click', () => openCard(cardBtn.dataset.card));
          const nx = view.querySelector('#quiz-next');
          nx.focus();
          nx.addEventListener('click', () => { i++; if (i < ROUND) show(); else finish(); });
        });
      }

      function finish() {
        const grade = correct === ROUND ? 'Xuất sắc! Bạn nắm vững cơ chế hóa sinh.' : correct >= 3 ? 'Khá tốt! Ôn lại các câu sai trong phần Thám hiểm nhé.' : 'Cần ôn thêm — mở Thám hiểm để đọc Lore và cơ chế từng thẻ.';
        view.innerHTML = `
          <div class="quiz-result glass">
            <div class="qr-score"><b class="mono">${correct}</b><span>/ ${ROUND}</span></div>
            <h3>${grade}</h3>
            ${rewarded ? `<div class="reward-row"><span class="reward-chip">${icon('i-atp', '')}+${fmt(atp)} ATP</span><span class="reward-chip">${icon('i-star')}+${exp} EXP</span></div>` : '<p class="m-desc">Lượt luyện tập — không có thưởng.</p>'}
            <div class="m-actions" style="justify-content:center">
              <button class="btn btn-ghost" id="q-review">${icon('i-dna')} Mở Thám hiểm</button>
              <button class="btn btn-primary" id="q-again" data-autofocus>Làm lượt khác</button>
            </div>
          </div>`;
        if (ups) toast(`Lên Cấp ${S.get().level}!`);
        view.querySelector('#q-again').addEventListener('click', quizIntro);
        view.querySelector('#q-review').addEventListener('click', () => window.MET4Screens.codex());
        view.querySelector('#q-again').focus();
      }
      show();
    }

    /* ================= GIẢI THẾ CỜ ================= */
    function puzzleList() {
      panel.innerHTML = `
        <p class="m-desc">Mỗi thế cờ cho sẵn <b>4 AP</b> và <b>4 lá trên tay</b>. Chọn đúng lá hóa giải để thắng — lần đầu giải được nhận <b>+${PUZZLE_ATP} Xu ATP</b> và <b>mở khóa 1 lá bài liên quan</b>.</p>
        <div class="pz-list">${C.PUZZLES.map((pz, k) => {
          const done = S.puzzleSolved(pz.id), rc = BY[pz.reward];
          return `<button class="pz-item glass ${done ? 'done' : ''}" data-pz="${k}">
            <span class="pz-num mono">THẾ CỜ ${k + 1}</span>
            <span class="pz-status">${pz.statuses.map(s => cardImg(BY[s])).join('')}</span>
            <h3>${esc(pz.title)}</h3>
            <p>${esc(pz.goal)}</p>
            <span class="pz-reward">${done ? `${icon('i-check')} Đã giải · thưởng đã nhận` : `${icon('i-gift')} +${PUZZLE_ATP} ATP · mở khóa ${esc(rc.name)}`}</span>
          </button>`;
        }).join('')}</div>`;
      panel.querySelector('.pz-list').addEventListener('click', e => { const b = e.target.closest('[data-pz]'); if (b) puzzlePlay(+b.dataset.pz); });
    }

    function puzzlePlay(k) {
      const pz = C.PUZZLES[k];
      const hand = shuffle(pz.hand);
      panel.innerHTML = `
        <div class="pz-board">
          <div class="pz-head">
            <button class="btn btn-ghost" id="pz-back">${icon('i-back')} Danh sách thế cờ</button>
            <h3>Thế cờ ${k + 1}: ${esc(pz.title)}</h3>
          </div>
          <div class="pz-field glass">
            <div class="pz-threats">
              <span class="row-label">${icon('i-skull')} Đang tấn công / bám trên bảng</span>
              <div class="pz-threat-cards">${pz.statuses.map(s => `<button class="pz-threat" data-card="${s}" data-c="${COLOR_KEY(BY[s])}">${cardImg(BY[s])}<span>${esc(BY[s].name)}</span></button>`).join('')}</div>
            </div>
            <div class="pz-info">
              <p>${esc(pz.board)}</p>
              <p class="pz-goal">${icon('i-flag')} <b>Mục tiêu:</b> ${esc(pz.goal)}</p>
              <div class="pz-vitals">
                <span class="stat hp">${icon('i-heart')}<b>${pz.hp}</b> HP</span>
                <span class="pz-ap" aria-label="${pz.ap} AP">${Array.from({ length: pz.ap }, () => `<i>${icon('i-bolt')}</i>`).join('')}<b class="mono">${pz.ap} AP</b></span>
              </div>
            </div>
          </div>
          <div class="pz-hand" role="group" aria-label="Bài trên tay">${hand.map((h, j) => {
            const c = BY[h.code];
            return `<button class="pz-card" data-h="${j}" data-c="${COLOR_KEY(c)}" ${c.ap > pz.ap ? 'disabled' : ''} aria-label="Đánh ${esc(c.name)}, ${c.ap} AP">
              <span class="pz-cost mono">${c.ap}</span>${cardImg(c)}<span class="pz-name">${esc(c.name)}</span></button>`;
          }).join('')}</div>
          <div class="pz-result" id="pz-result" aria-live="polite"></div>
        </div>`;
      panel.querySelector('#pz-back').addEventListener('click', puzzleList);
      panel.querySelectorAll('.pz-threat').forEach(b => b.addEventListener('click', () => openCard(b.dataset.card)));
      const res = panel.querySelector('#pz-result');
      panel.querySelector('.pz-hand').addEventListener('click', e => {
        const b = e.target.closest('.pz-card'); if (!b || b.disabled) return;
        const h = hand[+b.dataset.h], c = BY[h.code];
        if (!h.ok) {
          b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake', 'tried');
          res.innerHTML = `<div class="qe bad"><b>${icon('i-info')} ${esc(c.name)} không giải được thế cờ.</b><p>${esc(h.why)}</p><p class="muted">Hãy thử lá khác.</p></div>`;
          return;
        }
        panel.querySelectorAll('.pz-card').forEach(x => { x.disabled = true; });
        b.classList.add('win');
        const first = !S.puzzleSolved(pz.id);
        let rewardHTML = '<p class="muted">Bạn đã nhận thưởng thế cờ này trước đó.</p>';
        if (first) {
          S.markPuzzle(pz.id);
          const got = S.reward({ atp: PUZZLE_ATP, cards: [pz.reward] });
          const rc = BY[pz.reward];
          rewardHTML = `<div class="reward-row"><span class="reward-chip">${icon('i-atp', '')}+${PUZZLE_ATP} ATP</span>
            <figure class="reveal-card small">${cardImg(rc)}<figcaption>Mở khóa: ${esc(rc.name)}</figcaption></figure></div>`;
          if (got.levelUps) toast(`Lên Cấp ${S.get().level}!`);
        }
        res.innerHTML = `<div class="qe ok"><b>${icon('i-trophy')} Giải thành công!</b><p>${esc(h.why)}</p>${rewardHTML}</div>
          <div class="m-actions"><button class="btn btn-ghost" id="pz-card">${icon('i-info')} Xem thẻ ${esc(c.name)}</button><button class="btn btn-primary" id="pz-next">${icon('i-puzzle')} Thế cờ khác</button></div>`;
        panel.querySelector('#pz-next').addEventListener('click', puzzleList);
        panel.querySelector('#pz-card').addEventListener('click', () => openCard(c.code));
        panel.querySelector('#pz-next').focus();
      });
    }

    setTab(tab);
    loadBank().then(drawBanner).catch(() => {});
  }

  window.MET4Screens.lab = open;
})();
