/* MET-4 · Nhiệm vụ & Thành tựu (màn 'quests', mô-đun QUEST.LOG ở Sảnh).
 * Tab 1 — Nhiệm vụ Hàng ngày (reset theo ngày YYYY-MM-DD) + Thanh Mốc Ngày (3/5 → NAD+, 5/5 → Vé Hộp Đột Biến).
 * Tab 2 — Thành tựu Vĩnh viễn (ATP, NAD+, Danh hiệu) + chọn Danh hiệu đeo cạnh tên ở Sảnh.
 * Tiến độ tự cộng từ store (winStation, arenaResult, ctumpGrant, openBox, điểm danh); cấu hình ở MET4Content.QUESTS/ACHIEVEMENTS. */
(function () {
  'use strict';
  const S = window.MET4Store, C = window.MET4Content;
  const { esc, fmt, icon, toast, openScreen, closeScreen } = window.MET4UI;
  const SFX = n => window.MET4Audio && window.MET4Audio.sfx(n);

  function untilMidnight() {
    const n = new Date(), m = new Date(n); m.setHours(24, 0, 0, 0);
    const mins = Math.max(0, Math.round((m - n) / 60000));
    return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  }
  const bar = (have, need) => `<div class="q-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${need}" aria-valuenow="${have}"><i style="width:${Math.min(100, have / need * 100)}%"></i></div>`;

  /* Đi tới nơi làm nhiệm vụ. */
  function goTo(where) {
    const SCR = window.MET4Screens;
    if (where === 'checkin' || where === 'arena') {
      closeScreen();
      const el = where === 'checkin' ? document.querySelector('#btn-checkin') : document.querySelector('[data-feature="arena"]');
      if (el) setTimeout(() => el.click(), 60);
      return;
    }
    if (SCR[where]) SCR[where]();
  }

  function open(tab = 'daily') {
    const body = openScreen({ id: 'quests', eyebrow: 'Nhật ký nhiệm vụ · QUEST.LOG', eyebrowIcon: 'i-target', title: 'Nhiệm vụ & Thành tựu', accent: '#3dffb0' });
    body.innerHTML = `
      <div class="q-screen">
        <div class="chips q-tabs" role="tablist" aria-label="Nhiệm vụ">
          <button class="chip" role="tab" data-tab="daily" id="qt-daily"></button>
          <button class="chip" role="tab" data-tab="ach" id="qt-ach"></button>
        </div>
        <div id="q-panel" role="tabpanel"></div>
      </div>`;
    const panel = body.querySelector('#q-panel');

    function drawTabs() {
      const qn = S.questClaimable(), an = S.achClaimable();
      body.querySelector('#qt-daily').innerHTML = `${icon('i-calendar')} Nhiệm vụ Hàng ngày${qn ? `<span class="q-badge">${qn}</span>` : ''}`;
      body.querySelector('#qt-ach').innerHTML = `${icon('i-trophy')} Thành tựu Vĩnh viễn${an ? `<span class="q-badge">${an}</span>` : ''}`;
      body.querySelectorAll('[data-tab]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.tab === tab); b.setAttribute('aria-selected', b.dataset.tab === tab); });
    }

    function drawDaily() {
      const p = S.get(), done = S.questsDone(), total = C.QUESTS.length;
      const miles = C.QUEST_MILESTONES.map(m => {
        const reached = done >= m.at, got = p.quests.miles.includes(m.at);
        return `<div class="q-mile ${reached ? 'reached' : ''} ${got ? 'got' : ''}" style="left:${m.at / total * 100}%">
          <span class="q-mile-ic">${m.tickets ? icon('i-gift') : icon('i-nad', 'ic nad')}</span>
          <small>${m.at}/${total} · ${esc(m.label)}</small>
          ${reached && !got ? `<button class="btn btn-gold btn-sm" data-mile="${m.at}" type="button">Nhận</button>` : got ? `<span class="q-got">${icon('i-check')}Đã nhận</span>` : ''}
        </div>`;
      }).join('');
      panel.innerHTML = `
        <section class="q-day glass">
          <div class="q-day-head">
            <div><span class="m-eyebrow">${icon('i-calendar')} ${esc(S.today())}</span><h3>Thanh Mốc Ngày · <b class="mono">${done}/${total}</b> nhiệm vụ</h3></div>
            <span class="q-reset mono">${icon('i-clock')} Làm mới sau ${untilMidnight()}</span>
          </div>
          <div class="q-track">${bar(done, total)}${miles}</div>
        </section>
        <ul class="q-list">${C.QUESTS.map(q => {
          const st = S.questProgress(q);
          return `<li class="q-item glass ${st.done ? 'done' : ''} ${st.claimed ? 'claimed' : ''}">
            <span class="q-ic">${icon(q.icon)}</span>
            <div class="q-body">
              <b>${esc(q.title)}</b><small>${esc(q.desc)}</small>
              <div class="q-prog">${bar(st.have, st.need)}<span class="mono">${st.have}/${st.need}</span></div>
            </div>
            <div class="q-rw"><span>${icon('i-atp', 'ic cur')}+${q.atp}</span><span>${icon('i-star')}+${q.exp} EXP</span></div>
            ${st.claimed ? `<span class="q-got">${icon('i-check')}Đã nhận</span>`
              : st.done ? `<button class="btn btn-gold btn-sm" data-claim="${q.id}" type="button">${icon('i-gift')} Nhận</button>`
              : `<button class="btn btn-ghost btn-sm" data-go="${q.go}" type="button">Đi tới</button>`}
          </li>`;
        }).join('')}</ul>`;
    }

    function drawAch() {
      const p = S.get();
      const groups = [...new Set(C.ACHIEVEMENTS.map(a => a.group))];
      panel.innerHTML = `
        <section class="q-titles glass">
          <div><span class="m-eyebrow">${icon('i-star')} Danh hiệu đang đeo</span>
            <h3>${p.title ? `« ${esc(p.title)} »` : '<span class="muted">Chưa đeo danh hiệu</span>'}</h3>
            <small class="muted">Danh hiệu hiển thị ngay dưới tên bạn ở Sảnh chờ. Mở khóa thêm bằng Thành tựu, Trạm 9 và VIP.</small></div>
          <div class="q-title-list">
            ${p.titles.length ? p.titles.map(t => `<button class="chip ${t === p.title ? 'on' : ''}" data-title="${esc(t)}" aria-pressed="${t === p.title}" type="button">${t === p.title ? icon('i-check') : ''}${esc(t)}</button>`).join('')
              + `<button class="chip" data-title="" aria-pressed="${!p.title}" type="button">Không đeo</button>` : '<span class="muted">Hoàn thành Thành tựu bên dưới để mở khóa Danh hiệu đầu tiên.</span>'}
          </div>
        </section>
        ${groups.map(g => `<h4 class="q-group">${esc(g)}</h4><ul class="q-ach-grid">${C.ACHIEVEMENTS.filter(a => a.group === g).map(a => {
          const st = S.achState(a);
          return `<li class="q-ach glass ${st.done ? 'done' : ''} ${st.claimed ? 'claimed' : ''}">
            <div class="q-ach-head"><span class="q-ach-ic">${st.claimed ? icon('i-check') : icon('i-trophy')}</span><b>${esc(a.name)}</b></div>
            <div class="q-prog">${bar(st.have, st.need)}<span class="mono">${fmt(st.have)}/${fmt(st.need)}</span></div>
            <div class="q-rw"><span>${icon('i-atp', 'ic cur')}+${fmt(a.atp)}</span>${a.nad ? `<span>${icon('i-nad', 'ic cur')}+${a.nad}</span>` : ''}<span class="q-title-tag">${icon('i-star')}« ${esc(a.title)} »</span></div>
            ${st.claimed ? `<span class="q-got">${icon('i-check')}Đã nhận</span>`
              : st.done ? `<button class="btn btn-gold btn-sm" data-ach="${a.id}" type="button">${icon('i-gift')} Nhận thưởng</button>`
              : `<span class="q-lock">${icon('i-lock')}Chưa đạt</span>`}
          </li>`;
        }).join('')}</ul>`).join('')}`;
    }

    function draw() { drawTabs(); if (tab === 'daily') drawDaily(); else drawAch(); }

    body.addEventListener('click', e => {
      const t = e.target.closest('[data-tab]');
      if (t) { tab = t.dataset.tab; draw(); return; }
      const c = e.target.closest('[data-claim]');
      if (c) {
        const got = S.claimQuest(c.dataset.claim);
        if (got) { SFX(got.levelUps ? 'vipup' : 'celebrate'); toast(`Nhận +${got.atp} Xu ATP · +${got.exp} EXP${got.levelUps ? ` — Lên Cấp ${S.get().level}!` : ''}`); }
        draw(); return;
      }
      const m = e.target.closest('[data-mile]');
      if (m) {
        const got = S.claimMilestone(+m.dataset.mile);
        if (got) { SFX('celebrate'); toast(`Mốc ngày ${got.at}/${C.QUESTS.length}: ${got.label}`); }
        draw(); return;
      }
      const a = e.target.closest('[data-ach]');
      if (a) {
        const got = S.claimAch(a.dataset.ach);
        if (got) { SFX('rare'); toast(`Thành tựu: +${got.atp} Xu ATP${got.nad ? ` · +${got.nad} NAD+` : ''} · Danh hiệu « ${got.title} »`); }
        draw(); return;
      }
      const ti = e.target.closest('[data-title]');
      if (ti) { S.setTitle(ti.dataset.title); toast(ti.dataset.title ? `Đã đeo danh hiệu « ${ti.dataset.title} »` : 'Đã gỡ danh hiệu'); draw(); return; }
      const go = e.target.closest('[data-go]');
      if (go) goTo(go.dataset.go);
    });

    draw();
    body.scrollTop = 0;
  }

  window.MET4Screens.quests = open;
})();
