/* MET-4 · Sảnh chờ (Lobby). Phụ thuộc: cards.js, js/store.js, js/content.js, js/ui.js, js/scr-*.js */
(function () {
  'use strict';
  const D = window.MET4_DATA;
  const S = window.MET4Store;
  const { $, esc, fmt, icon, CELL_COLOR, cellBy, resolveAvatar, toast, openModal, closeModal, closeScreen, currentScreen } = window.MET4UI;
  const SCR = window.MET4Screens;

  /* ---------- Co giãn sân khấu 1600×900 ---------- */
  const stage = $('#stage');
  function fitStage() {
    // Đang pinch-zoom (iOS Safari đổi innerWidth theo mức zoom) → giữ nguyên tỷ lệ, không co sân khấu lại
    if (window.visualViewport && visualViewport.scale > 1.01) return;
    const s = Math.min(innerWidth / 1600, innerHeight / 900);
    stage.style.setProperty('--s', s.toFixed(4));
  }
  addEventListener('resize', fitStage);
  addEventListener('orientationchange', () => setTimeout(fitStage, 250)); // iPad/iOS báo kích thước mới trễ sau khi xoay
  fitStage();

  /* ---------- Nhạc nền Sảnh (Bio-Lab ambient) ---------- */
  if (window.MET4Audio) window.MET4Audio.init('lobby', { slot: $('#audio-slot') });

  /* ---------- Render sảnh ---------- */
  let prev = {};
  function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

  function render() {
    const p = S.get();
    $('#pf-name-text').textContent = p.name;
    $('#lv-num').textContent = p.level;
    const need = S.expToNext(p.level);
    const pct = p.level >= S.MAX_LEVEL ? 100 : Math.min(100, (p.exp / need) * 100);
    $('#exp-fill').style.width = pct + '%';
    $('#exp-text').textContent = p.level >= S.MAX_LEVEL ? 'Cấp tối đa' : `${fmt(p.exp)} / ${fmt(need)} EXP`;
    const bar = $('#exp-bar');
    bar.setAttribute('aria-valuemax', need); bar.setAttribute('aria-valuenow', p.exp);

    const atp = $('#atp'), nad = $('#nad');
    atp.textContent = fmt(p.atp); nad.textContent = fmt(p.nad);
    if (prev.atp !== undefined && prev.atp !== p.atp) bump(atp);
    if (prev.nad !== undefined && prev.nad !== p.nad) bump(nad);

    $('#demo-chip').hidden = !p.demo;

    const ci = S.checkinState();
    $('#checkin-dot').hidden = !ci.canClaim;
    $('#btn-checkin').classList.toggle('has-reward', ci.canClaim);
    $('#btn-checkin').setAttribute('aria-label', ci.canClaim ? 'Điểm danh 7 ngày — có quà chưa nhận' : 'Điểm danh 7 ngày');

    const arenaOpen = S.arenaUnlocked(), A = window.MET4Content.ARENA;
    $('#arena-lock').hidden = arenaOpen;
    $('#hex-arena').classList.toggle('is-locked-lv', !arenaOpen);
    $('#arena-code').textContent = arenaOpen ? 'ARENA.ONLINE' : 'ARENA.LOCK';
    $('#hex-arena').setAttribute('aria-label', arenaOpen ? 'Đấu trường Leo Rank' : `Đấu trường — mở ở Cấp ${A.unlockLevel} hoặc sau khi thắng Trạm ${A.unlockStation}`);
    if (arenaOpen) {
      const rk = A.RANKS[S.rankIndex(p.arena.pts)];
      $('#arena-sub').innerHTML = `Rank <b style="color:${rk.color}">${esc(rk.name)}</b> · ${fmt(p.arena.pts)} điểm${p.arena.streak >= 2 ? ` · 🔥 ${p.arena.streak}` : ''}`;
    } else $('#arena-sub').textContent = 'Leo Rank 5 bậc · Tập Sự → Giáo Sư MET-4';

    // Nhiệm vụ: chấm đỏ khi có quà chưa nhận (nhiệm vụ / mốc ngày / thành tựu)
    const qClaim = S.questClaimable() + S.achClaimable();
    $('#quest-dot').hidden = !qClaim;
    $('#mod-quest').classList.toggle('has-reward', !!qClaim);
    $('#quest-sub').textContent = `${S.questsDone()}/${window.MET4Content.QUESTS.length} hôm nay${qClaim ? ` · ${qClaim} quà` : ''}`;
    $('#mod-quest').setAttribute('aria-label', `Nhiệm vụ & Thành tựu${qClaim ? ` — ${qClaim} phần quà chưa nhận` : ''}`);

    $('#adv-sub').textContent = `Đã mở ${p.stations.length} / ${S.STATION_COUNT} Trạm`;
    const dt = S.deckTotal();
    $('#hex-deck-sub').textContent = `${S.deckSlots()[S.deckSlot()].name} · ${dt}/${S.DECK_MAX} lá`;
    $('#hex-deck-sub').classList.toggle('warn', !S.deckValid());
    $('#quiz-dot').hidden = !(S.quizRewardAvailable() || S.ctumpMockAvailable());

    // VIP · khung avatar · danh hiệu · Quà Nạp Đầu · Kho Sinh Phẩm
    const vip = S.vipLevel();
    $('#vip-text').textContent = `VIP ${vip}`;
    $('#vip-badge').className = `vip-badge v${vip}`;
    $('#pf-avatar').classList.toggle('frame-gold', p.frame === 'gold');
    $('#pf-avatar').classList.toggle('frame-neon', p.frame === 'neon');
    const tt = $('#pf-title'); tt.hidden = !p.title; tt.textContent = p.title ? `« ${p.title} »` : '';
    $('.profile').classList.toggle('has-title', !!p.title);
    const fg = $('#first-gift'), ready = p.pay.firstPaid && !p.pay.firstClaimed;
    fg.hidden = p.pay.firstClaimed;
    fg.classList.toggle('ready', ready);
    $('#fg-label').textContent = ready ? 'Nhận Quà!' : 'Quà Nạp Đầu';
    const free = S.trialLeft();
    $('#box-sub').textContent = free ? `Miễn phí: ${free} lượt` : p.gacha.tickets ? `Vé Đột Biến: ${p.gacha.tickets}` : 'Kho Sinh Phẩm';
    $('#box-dot').hidden = !free;
    if (!S.cellUnlocked(p.cell)) { S.setCell('M4-TB01'); return; }

    if (prev.cell !== p.cell) renderCell(p.cell, prev.cell !== undefined);
    prev = { atp: p.atp, nad: p.nad, cell: p.cell };
  }

  function renderCell(code, animate) {
    const c = cellBy(code);
    document.documentElement.style.setProperty('--hero', CELL_COLOR[c.code] || '#3de6ff');
    $('#plate-code').textContent = c.code + ' · CHỦNG TẾ BÀO';
    $('#plate-name').textContent = c.name;
    $('#plate-hp').textContent = c.hp;
    $('#plate-ap').textContent = `${c.apStart}/${c.apMax}`;
    $('#plate-passive-name').textContent = c.passiveName + ':';
    $('#plate-passive').textContent = c.passiveDesc;

    const hero = $('#hero'), img = $('#hero-img'), pf = $('#pf-avatar'), pfImg = $('#pf-avatar-img');
    if (animate) hero.classList.add('swap-out');
    resolveAvatar(c).then(av => {
      setTimeout(() => {
        img.classList.remove('ready');
        img.onload = () => img.classList.add('ready');
        img.src = av.src;
        img.alt = `Nhân vật ${c.name}`;
        if (img.complete && img.naturalWidth) img.classList.add('ready');
        hero.classList.toggle('is-card', av.card);
        hero.classList.remove('swap-out');
        pfImg.src = av.src;
        pf.classList.toggle('is-card', av.card);
      }, animate ? 180 : 0);
    });
  }

  window.addEventListener('met4:change', render);

  /* ---------- Tài khoản & Lưu đám mây (js/cloud.js) ---------- */
  const CL = window.MET4Cloud;
  const CLOUD_TEXT = { pending: 'Có thay đổi — sẽ tự lưu sau vài giây', syncing: 'Đang lưu lên đám mây…', synced: 'Đã lưu lên đám mây', error: 'Chưa lưu được', offline: 'Ngoại tuyến — đang lưu trên máy này' };
  const ICON_CLOUD = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.5 19H7a5 5 0 1 1 1.1-9.9A6 6 0 0 1 19.6 11 4 4 0 0 1 17.5 19z"/></svg>';
  function renderAccount() {
    const b = $('#pf-acct'), name = $('#pf-acct-name');
    const st = CL ? CL.state() : 'off', signed = !!(CL && CL.signedIn());
    b.dataset.state = st;
    b.classList.toggle('is-guest', !signed && !!(CL && CL.available()));
    b.classList.toggle('is-off', !signed && !(CL && CL.available()));
    b.querySelector('.acct-dot') && b.querySelector('.acct-dot').remove();
    if (signed) {
      name.textContent = CL.username();
      b.insertAdjacentHTML('beforeend', '<i class="acct-dot" aria-hidden="true"></i>');
      b.setAttribute('aria-label', `Tài khoản ${CL.username()} — ${CLOUD_TEXT[st] || ''}`);
      b.title = CLOUD_TEXT[st] || '';
    } else if (CL && CL.available()) {
      name.textContent = 'Khách · Lưu đám mây';
      b.setAttribute('aria-label', 'Đang chơi Khách — Đăng nhập hoặc tạo tài khoản để lưu đám mây');
      b.title = 'Tiến trình Khách chỉ lưu trên máy này';
    } else {
      name.textContent = 'Khách · Ngoại tuyến';
      b.setAttribute('aria-label', 'Chơi ngoại tuyến — không kết nối được máy chủ đám mây');
      b.title = '';
    }
    const live = document.getElementById('acct-live');
    if (live) {
      live.className = 'acct-status ' + (st === 'error' || st === 'offline' ? 'bad' : st === 'synced' ? 'ok' : '');
      live.textContent = (CLOUD_TEXT[st] || '') + (CL && CL.error() ? ` · ${CL.error()}` : '');
    }
  }
  window.addEventListener('met4:cloud', renderAccount);

  /* Thẻ thông tin tài khoản dùng chung (hộp Tài khoản + Cài đặt). */
  function accountHTML() {
    if (CL && CL.signedIn()) return `
      <div class="acct-card"><span class="acct-ic">${ICON_CLOUD}</span><div><small>Tên đăng nhập</small><b>${esc(CL.username())}</b>
        <small id="acct-live" class="acct-status" role="status"></small></div></div>
      <p class="set-note">${icon('i-info')}<span>Tiến trình tự động lưu lên đám mây vài giây sau mỗi thay đổi và ngay khi kết thúc trận. Đăng nhập trên máy khác để chơi tiếp đúng chỗ.</span></p>
      <div class="set-btns"><button class="btn btn-ghost" id="acct-sync">${icon('i-swap')} Lưu ngay</button><button class="btn btn-danger" id="acct-out">Đăng xuất</button></div>`;
    if (CL && CL.available()) return `
      <div class="acct-card"><span class="acct-ic">${ICON_CLOUD}</span><div><small>Đang chơi</small><b>Khách</b><small>Tiến trình chỉ lưu trên trình duyệt này.</small></div></div>
      <p class="set-note">${icon('i-info')}<span>Tạo tài khoản (chỉ cần tên đăng nhập + mật khẩu) để lưu tiến trình lên đám mây và chơi tiếp trên máy khác — tiến trình hiện tại được giữ nguyên.</span></p>
      <div class="set-btns"><button class="btn btn-ghost" id="acct-out">Thoát chế độ Khách</button><button class="btn btn-gold" id="acct-in">${icon('i-rocket')} Đăng nhập / Lưu đám mây</button></div>`;
    return `<p class="set-note">${icon('i-info')}<span>Không kết nối được máy chủ đám mây — tiến trình đang lưu trên máy này. Kiểm tra mạng rồi tải lại trang để đăng nhập.</span></p>`;
  }
  function bindAccount(box) {
    renderAccount();
    const sync = box.querySelector('#acct-sync'), out = box.querySelector('#acct-out'), inBtn = box.querySelector('#acct-in');
    if (sync) sync.addEventListener('click', async () => {
      sync.disabled = true;
      const ok = await CL.flush(15000);
      sync.disabled = false;
      toast(ok ? 'Đã lưu tiến trình lên đám mây' : `Chưa lưu được: ${CL.error() || 'hết thời gian chờ'}`);
    });
    if (inBtn) inBtn.addEventListener('click', () => { closeModal(); CL.openAuth({ mode: 'upgrade' }).then(ok => { if (ok) toast(`Đã đăng nhập: ${CL.username()} — tiến trình được lưu đám mây`); }); });
    if (out) out.addEventListener('click', () => openLogoutConfirm());
  }
  function openAccount() {
    if (CL && CL.available() && !CL.signedIn()) { CL.openAuth({ mode: 'upgrade' }).then(ok => { if (ok) toast(`Đã đăng nhập: ${CL.username()} — tiến trình được lưu đám mây`); }); return; }
    const box = openModal(`
      <span class="m-eyebrow">${icon('i-gear')} Hồ sơ</span>
      <h2 class="m-title" id="modal-title">Tài khoản &amp; Lưu đám mây</h2>
      ${accountHTML()}
      <div class="m-actions"><button class="btn btn-primary" data-close data-autofocus>Đóng</button></div>`);
    bindAccount(box);
  }
  /* Đăng xuất (hoặc thoát Khách): ép lưu → xóa dữ liệu phiên trên máy → về màn hình đăng nhập. */
  function openLogoutConfirm() {
    const signed = CL.signedIn();
    const box = openModal(`
      <span class="m-eyebrow">${icon('i-lock')} ${signed ? 'Đăng xuất' : 'Chế độ Khách'}</span>
      <h2 class="m-title" id="modal-title">${signed ? `Đăng xuất khỏi “${esc(CL.username())}”?` : 'Thoát chế độ Khách?'}</h2>
      <p class="m-desc">${signed
        ? 'Tiến trình sẽ được lưu lên đám mây lần cuối, sau đó dữ liệu trên máy này được xóa sạch và quay về màn hình đăng nhập.'
        : '<b>Tiến trình Khách chưa được lưu đám mây sẽ bị xóa vĩnh viễn.</b> Muốn giữ lại, hãy chọn “Đăng nhập / Lưu đám mây” và tạo tài khoản trước.'}</p>
      <p class="set-msg bad" id="lo-msg" role="alert"></p>
      <div class="m-actions"><button class="btn btn-ghost" data-close data-autofocus>Hủy</button><button class="btn btn-danger" id="lo-yes">${signed ? 'Lưu &amp; Đăng xuất' : 'Xóa &amp; Thoát'}</button></div>`);
    const yes = box.querySelector('#lo-yes'), msg = box.querySelector('#lo-msg');
    let force = !signed;
    yes.addEventListener('click', async () => {
      yes.disabled = true; yes.textContent = signed ? 'Đang lưu lần cuối…' : 'Đang thoát…';
      const r = await CL.logout({ force });
      if (r.ok) return;
      // Không lưu được (mất mạng…) → cho chọn: thử lại hoặc vẫn đăng xuất (mất thay đổi chưa đồng bộ)
      force = true; yes.disabled = false; yes.textContent = 'Vẫn đăng xuất (mất thay đổi chưa lưu)';
      msg.textContent = `${r.error} Kiểm tra mạng rồi bấm Hủy để thử lại sau.`;
    });
  }
  $('#pf-acct').addEventListener('click', openAccount);
  renderAccount();

  /* ---------- Đổi tên trực tiếp ---------- */
  const nameBtn = $('#pf-name'), nameInput = $('#pf-name-input');
  let editing = false;
  nameBtn.addEventListener('click', () => {
    editing = true;
    nameInput.value = S.get().name;
    nameBtn.hidden = true; nameInput.hidden = false;
    nameInput.focus(); nameInput.select();
  });
  function endEdit(commit) {
    if (!editing) return;
    editing = false;
    if (commit) {
      const before = S.get().name;
      const after = S.setName(nameInput.value);
      if (after !== before) toast(`Đã đổi tên thành “${after}”`);
    }
    nameInput.hidden = true; nameBtn.hidden = false;
    nameBtn.focus();
  }
  nameInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); endEdit(true); }
    if (e.key === 'Escape') { e.preventDefault(); endEdit(false); }
  });
  nameInput.addEventListener('blur', () => endEdit(true));

  /* ---------- Chế độ Demo Giám khảo: bấm 5 lần liên tiếp vào huy hiệu Cấp ---------- */
  let taps = [];
  $('#lv-badge').addEventListener('click', e => {
    const b = e.currentTarget;
    b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse');
    const now = Date.now();
    taps = taps.filter(t => now - t < 2500);
    taps.push(now);
    if (taps.length >= 5) {
      taps = [];
      const on = S.toggleDemo();
      toast(on ? 'Demo Giám khảo: BẬT — mở toàn bộ thẻ, Trạm & Cấp 8'
               : 'Demo Giám khảo: TẮT — đã khôi phục tiến độ thật', 'demo');
    }
  });

  /* ---------- Lộ trình Phiên bản 2.0 ---------- */
  const ROADMAP = {
    box: { icon: 'i-box', title: 'Hộp ma thuật · Gacha gói bài', items: ['Mở gói 5 lá với tỉ lệ rơi công khai minh bạch', 'Bảo hiểm: tối đa 30 lần mở chắc chắn ra thẻ Hormone hiếm', 'Hiệu ứng mở hộp theo hệ màu Xanh · Vàng · Đỏ · Tím'] },
    guild: { icon: 'i-guild', title: 'Guild · CLB Y khoa', items: ['Lập CLB cùng bạn học, tối đa 30 thành viên', 'Boss Thảm họa toàn Guild: cùng cống nạp để giải cứu', 'Bảng xếp hạng kiến thức hóa sinh giữa các CLB'] },
    fashion: { icon: 'i-coat', title: 'Thời trang · Skin áo blouse', items: ['Skin áo blouse cho 4 Chủng Tế Bào: Neon, Phòng Lab, Phẫu thuật…', 'Khung avatar và mặt lưng thẻ bài tùy chỉnh', 'Hiệu ứng hào quang khi xuất trận'] },
  };
  function openRoadmap(key, extraHTML = '', extraActions = '') {
    const r = ROADMAP[key];
    openModal(`
      <div class="roadmap-head">
        <div class="roadmap-ic">${icon(r.icon)}</div>
        <div>
          <span class="m-eyebrow">${icon('i-rocket')} Lộ trình Phiên bản 2.0</span>
          <h2 class="m-title" id="modal-title">${esc(r.title)}</h2>
        </div>
      </div>
      ${extraHTML || `<p class="m-desc">Tính năng này đang được phòng thí nghiệm MET-4 hoàn thiện. Những gì sẽ có:</p>`}
      <ul class="roadmap-list">${r.items.map(t => `<li>${icon('i-check')}<span>${esc(t)}</span></li>`).join('')}</ul>
      <p class="roadmap-eta">Tiến độ của bạn được lưu sẵn — khi tính năng mở, mọi thẻ và tài nguyên vẫn còn nguyên.</p>
      <div class="m-actions">${extraActions}<button class="btn btn-primary" data-close data-autofocus>Đã hiểu</button></div>`);
  }

  function openArena() {
    const p = S.get(), A = window.MET4Content.ARENA;
    if (S.arenaUnlocked()) { SCR.arena(); return; }
    const box = openModal(`
      <div class="roadmap-head">
        <div class="roadmap-ic">${icon('i-vs')}</div>
        <div><span class="m-eyebrow">${icon('i-lock')} ARENA.LOCK</span><h2 class="m-title" id="modal-title">Đấu trường Leo Rank</h2></div>
      </div>
      <p class="m-desc">Đấu trường mở khi bạn đạt <b>Cấp ${A.unlockLevel}</b> (đang Cấp ${p.level}) <b>hoặc</b> thắng <b>Trạm ${A.unlockStation}</b> trong Phiêu lưu.</p>
      <ul class="roadmap-list">
        <li>${icon('i-check')}<span>5 bậc Rank: ${A.RANKS.map(r => esc(r.name)).join(' → ')} — thăng hạng lần đầu thưởng tới +100 NAD+</span></li>
        <li>${icon('i-check')}<span>Chọn 1 trong 3 đặc vụ AI Dễ / Trung bình / Khó, thắng +${A.DIFF.easy.pts}–${A.DIFF.hard.pts} điểm Rank</span></li>
        <li>${icon('i-check')}<span>Chuỗi thắng từ ${A.streakAt} trận: +${Math.round(A.streakAtp * 100)}% Xu ATP và điểm thưởng chuỗi</span></li>
      </ul>
      <p class="m-desc">${icon('i-vs')} Muốn đấu với bạn bè ngay? <b>Solo 1v1 Online</b> (theo Mã phòng 4 số) và <b>Đấu 2 Người (Cùng máy)</b> luôn mở — không tính Rank.</p>
      <div class="m-actions"><button class="btn btn-ghost" data-close>Đóng</button><button class="btn btn-ghost" id="ar-pvp">${icon('i-vs')} Đấu 2 Người</button><button class="btn btn-ghost" id="ar-online">${icon('i-target')} Solo 1v1 Online</button><button class="btn btn-primary" id="ar-adv" data-autofocus>${icon('i-flag')} Mở Phiêu lưu</button></div>`);
    box.querySelector('#ar-adv').addEventListener('click', () => { closeModal(); SCR.adventure(); });
    box.querySelector('#ar-pvp').addEventListener('click', () => { closeModal(); SCR.pvp({ tab: 'pvp' }); });
    box.querySelector('#ar-online').addEventListener('click', () => { closeModal(); SCR.pvp({ tab: 'online' }); });
  }

  /* ---------- Điểm danh 7 ngày ---------- */
  function rewardIcon(r) {
    if (r.type === 'atp') return icon('i-atp', '');
    if (r.type === 'nad') return icon('i-nad', '');
    if (r.type === 'bundle') return icon('i-star');
    return icon('i-card');
  }
  function openCheckin(result) {
    const st = S.checkinState();
    const days = S.CHECKIN_REWARDS.map(r => {
      const claimed = r.day <= st.claimed;
      const today = st.canClaim && r.day === st.nextDay;
      const cls = ['ci-day', claimed && 'claimed', today && 'today', r.day === 7 && 'day7', r.pool === 'yellow' && 'yellow'].filter(Boolean).join(' ');
      return `<div class="${cls}" aria-label="Ngày ${r.day}: ${esc(r.label)}${claimed ? ' (đã nhận)' : today ? ' (nhận hôm nay)' : ''}">
        <span class="ci-num">NGÀY ${r.day}</span>
        <span class="ci-ic">${rewardIcon(r)}</span>
        <span class="ci-label">${esc(r.label)}</span>
      </div>`;
    }).join('');

    let rewardHTML = '';
    if (result) {
      const r = result.reward;
      const chips = [];
      if (r.type === 'atp') chips.push(`<span class="reward-chip">${icon('i-atp', '')}+${fmt(r.amount)} ATP</span>`);
      if (r.type === 'nad' || r.type === 'bundle') chips.push(`<span class="reward-chip">${icon('i-nad', '')}+${fmt(r.amount)} NAD+</span>`);
      chips.push(`<span class="reward-chip">${icon('i-star')}+20 EXP</span>`);
      if (result.month) chips.push(`<span class="reward-chip">${icon('i-calendar')}Thẻ Tháng: +30 NAD+ · +100 ATP</span>`);
      const cards = result.cards.map(c => `<figure class="reveal-card">${window.MET4UI.cardImg(c)}<figcaption>${esc(c.name)}</figcaption></figure>`).join('');
      rewardHTML = `<div class="reward-row">${cards}</div><div class="reward-row">${chips.join('')}</div>`;
    }

    const btn = st.canClaim
      ? `<button class="btn btn-gold" id="ci-claim" data-autofocus>${icon('i-gift')} Nhận quà Ngày ${st.nextDay}</button>`
      : `<button class="btn btn-ghost" disabled>${icon('i-check')} Đã điểm danh hôm nay</button>`;

    const box = openModal(`
      <span class="m-eyebrow">${icon('i-calendar')} Quà đăng nhập</span>
      <h2 class="m-title" id="modal-title">${result ? 'Nhận quà thành công!' : 'Điểm danh 7 ngày'}</h2>
      ${rewardHTML}
      <div class="ci-grid">${days}</div>
      <p class="ci-note">Mỗi ngày được nhận 1 lần, quà tích lũy theo số ngày đã điểm danh. Nhận đủ 7 ngày sẽ bắt đầu chu kỳ mới.</p>
      <div class="m-actions">${btn}<button class="btn btn-ghost" data-close>Đóng</button></div>`, { size: 'mid' });

    const claim = box.querySelector('#ci-claim');
    if (claim) claim.addEventListener('click', () => {
      const got = S.claimCheckin();
      if (!got) return;
      if (window.MET4Audio) window.MET4Audio.sfx(got.levelUps ? 'vipup' : 'celebrate');
      if (got.levelUps) toast(`Lên Cấp ${S.get().level}!`);
      openCheckin(got);
    });
  }

  /* ---------- Đổi nhân vật ---------- */
  function openSwap() {
    const cur = S.get().cell;
    const box = openModal(`
      <span class="m-eyebrow">${icon('i-swap')} Chủng Tế Bào</span>
      <h2 class="m-title" id="modal-title">Đổi Nhân vật</h2>
      <p class="m-desc">Nhân vật đang chọn sẽ ra trận ở Phiêu lưu. Mỗi Chủng có HP, AP, Nội tại và Điểm yếu riêng.</p>
      <div class="cell-grid" role="radiogroup" aria-label="Chủng Tế Bào">
        ${D.cells.map(c => `
          <button class="cell-opt ${S.cellUnlocked(c.code) ? '' : 'cell-locked'}" role="radio" aria-checked="${c.code === cur}" data-cell="${c.code}" style="--c:${CELL_COLOR[c.code]}" ${c.code === cur ? 'data-autofocus' : ''}>
            <span class="cell-check">${icon('i-check')}</span>
            ${S.cellUnlocked(c.code) ? '' : `<span class="cell-lock">${icon('i-lock')} Mở ở VIP 3</span>`}
            <span class="cell-pic" data-pic="${c.code}"><img alt="" src="images/${esc(c.image)}"></span>
            <span class="cell-body">
              <h3>${esc(c.name)}</h3>
              <span class="plate-stats"><span class="stat hp">${icon('i-heart')}<b>${c.hp}</b></span><span class="stat ap">${icon('i-bolt')}<b>${c.apStart}/${c.apMax}</b></span></span>
              <p><b>${esc(c.passiveName)}:</b> ${esc(c.passiveDesc)}</p>
              <p class="weak"><b>${esc(c.weakName)}:</b> ${esc(c.weakDesc)}</p>
            </span>
          </button>`).join('')}
      </div>`, { size: 'wide' });

    D.cells.forEach(c => resolveAvatar(c).then(av => {
      const pic = box.querySelector(`[data-pic="${c.code}"]`);
      if (!pic) return;
      pic.classList.toggle('is-card', av.card);
      pic.querySelector('img').src = av.src;
    }));
    box.querySelectorAll('.cell-opt').forEach(b => b.addEventListener('click', () => {
      const code = b.dataset.cell;
      if (!S.cellUnlocked(code)) { toast(`${cellBy(code).name} mở khóa ở VIP 3 — xem Đặc quyền VIP.`); window.MET4Pay.openVip(); return; }
      if (code !== S.get().cell) { S.setCell(code); toast(`Đã chọn ${cellBy(code).name}`); }
      closeModal();
    }));
  }

  /* ---------- Cài đặt ---------- */
  /* Cài đặt & Sao lưu Dữ liệu không cần server: Xuất Mã Lưu (Base64) · Nhập Mã Lưu · Đặt lại (xác nhận 2 bước). */
  function openSettings() {
    const p = S.get();
    const box = openModal(`
      <span class="m-eyebrow">${icon('i-gear')} Hệ thống</span>
      <h2 class="m-title" id="modal-title">Cài đặt &amp; Sao lưu</h2>
      <div class="set-row"><p><b>Bộ sưu tập</b>${S.ownedUnique()}/${D.cards.length} loại thẻ · ${S.ownedTotal()} lá · Cấp ${p.level} · Đã thắng ${p.cleared.length}/${S.STATION_COUNT} Trạm</p></div>
      <section class="set-block" aria-labelledby="set-acct-h">
        <h3 id="set-acct-h">${icon('i-lock')} Tài khoản &amp; Lưu đám mây</h3>
        ${accountHTML()}
      </section>
      <p class="set-note">${icon('i-info')}<span>${CL && CL.signedIn() ? 'Mã Lưu bên dưới là bản sao lưu ngoại tuyến bổ sung.' : 'Tiến độ đang lưu trên trình duyệt này (localStorage). Dùng <b>Mã Lưu</b> để chuyển sang máy khác hoặc phòng khi xóa dữ liệu trình duyệt.'}</span></p>

      <section class="set-block" aria-labelledby="set-exp-h">
        <h3 id="set-exp-h">${icon('i-rocket')} Xuất Mã Lưu</h3>
        <p>Đóng gói toàn bộ dữ liệu MET-4 (hồ sơ, 3 Bộ bài, Đấu trường, âm thanh…) thành 1 chuỗi Base64.</p>
        <textarea class="set-code mono" id="set-exp" readonly rows="3" aria-label="Mã Lưu đã xuất" placeholder="Bấm “Tạo Mã Lưu”…"></textarea>
        <div class="set-btns"><button class="btn btn-ghost" id="set-gen">${icon('i-wand')} Tạo Mã Lưu</button><button class="btn btn-primary" id="set-copy" disabled>${icon('i-check')} Sao chép mã</button></div>
      </section>

      <section class="set-block" aria-labelledby="set-imp-h">
        <h3 id="set-imp-h">${icon('i-swap')} Nhập Mã Lưu</h3>
        <p>Dán mã đã xuất. Mã được kiểm tra trước — hợp lệ mới ghi đè dữ liệu hiện tại và tải lại trang.</p>
        <textarea class="set-code mono" id="set-imp" rows="3" aria-label="Dán Mã Lưu" placeholder="MET4SAVE.…" spellcheck="false" autocomplete="off"></textarea>
        <p class="set-msg" id="set-imp-msg" role="status"></p>
        <div class="set-btns"><button class="btn btn-gold" id="set-import" disabled>${icon('i-check')} Kiểm tra &amp; Nhập</button></div>
      </section>

      <section class="set-block danger" aria-labelledby="set-rs-h">
        <h3 id="set-rs-h">${icon('i-trash')} Đặt lại dữ liệu</h3>
        <p>Xóa toàn bộ tiến độ, tài nguyên, thẻ và 3 Bộ bài — chơi lại từ đầu. <b>Không thể hoàn tác</b> (nên Xuất Mã Lưu trước).</p>
        <div class="set-btns"><button class="btn btn-danger" id="btn-reset">${icon('i-trash')} Xóa tiến độ…</button></div>
      </section>
      <div class="m-actions"><button class="btn btn-primary" data-close data-autofocus>Đóng</button></div>`, { size: 'mid' });

    bindAccount(box);
    // Xuất
    const exp = box.querySelector('#set-exp'), copy = box.querySelector('#set-copy');
    box.querySelector('#set-gen').addEventListener('click', () => {
      exp.value = S.exportSave(); copy.disabled = false;
      exp.focus(); exp.select();
      toast(`Đã tạo Mã Lưu (${fmt(exp.value.length)} ký tự)`);
    });
    copy.addEventListener('click', async () => {
      if (!exp.value) return;
      let ok = false;
      try { await navigator.clipboard.writeText(exp.value); ok = true; } catch {
        exp.focus(); exp.select();
        try { ok = document.execCommand('copy'); } catch { ok = false; }
      }
      toast(ok ? 'Đã sao chép Mã Lưu — dán vào ghi chú/tin nhắn để cất giữ' : 'Không sao chép tự động được — hãy chọn mã và nhấn Ctrl+C');
    });

    // Nhập: kiểm tra trực tiếp khi dán
    const imp = box.querySelector('#set-imp'), msg = box.querySelector('#set-imp-msg'), ib = box.querySelector('#set-import');
    let confirmImp = false;
    imp.addEventListener('input', () => {
      confirmImp = false; ib.innerHTML = `${icon('i-check')} Kiểm tra &amp; Nhập`;
      if (!imp.value.trim()) { msg.textContent = ''; msg.className = 'set-msg'; ib.disabled = true; return; }
      const r = S.parseSave(imp.value);
      ib.disabled = !r.ok;
      msg.className = 'set-msg ' + (r.ok ? 'ok' : 'bad');
      msg.textContent = r.ok
        ? `Hợp lệ: “${r.info.name}” · Cấp ${r.info.level} · ${r.info.cards} lá thẻ · thắng ${r.info.cleared} Trạm${r.info.at ? ` · xuất lúc ${new Date(r.info.at).toLocaleString('vi-VN')}` : ''}.`
        : r.error;
    });
    ib.addEventListener('click', () => {
      if (!confirmImp) { confirmImp = true; ib.textContent = 'Bấm lần nữa: ghi đè dữ liệu hiện tại'; return; }
      const r = S.importSave(imp.value);
      if (!r.ok) { msg.className = 'set-msg bad'; msg.textContent = r.error; confirmImp = false; return; }
      toast(`Đã nhập Mã Lưu của “${r.info.name}” — đang tải lại…`);
      setTimeout(() => location.reload(), 600);
    });

    // Đặt lại: xác nhận 2 bước (nút đổi trạng thái → hộp thoại gõ chữ XÓA)
    const rb = box.querySelector('#btn-reset');
    let armed = false;
    rb.addEventListener('click', () => {
      if (!armed) { armed = true; rb.textContent = 'Bước 1/2 · Bấm lần nữa để tiếp tục'; return; }
      openResetConfirm();
    });
  }
  function openResetConfirm() {
    const box = openModal(`
      <span class="m-eyebrow">${icon('i-trash')} Bước 2/2 · Xác nhận cuối</span>
      <h2 class="m-title" id="modal-title">Xóa toàn bộ tiến độ?</h2>
      <p class="m-desc">Mọi Cấp độ, ATP, NAD+, thẻ, 3 Bộ bài, điểm Rank và Nhiệm vụ sẽ mất vĩnh viễn. Gõ <b>XÓA</b> để xác nhận.</p>
      <input class="set-confirm" id="rs-word" type="text" autocomplete="off" aria-label="Gõ XÓA để xác nhận" placeholder="XÓA">
      <div class="m-actions"><button class="btn btn-ghost" id="rs-back" data-autofocus>Hủy · quay lại</button><button class="btn btn-danger" id="rs-yes" disabled>${icon('i-trash')} Xóa vĩnh viễn</button></div>`);
    const w = box.querySelector('#rs-word'), yes = box.querySelector('#rs-yes');
    w.addEventListener('input', () => { yes.disabled = w.value.trim().toUpperCase() !== 'XÓA' && w.value.trim().toUpperCase() !== 'XOA'; });
    box.querySelector('#rs-back').addEventListener('click', openSettings);
    yes.addEventListener('click', () => {
      S.reset();
      closeModal();
      toast('Đã xóa tiến độ — chào mừng Đặc vụ mới!');
    });
  }

  /* ---------- Toàn màn hình ---------- */
  $('#btn-fullscreen').addEventListener('click', async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
      } else {
        await document.exitFullscreen();
      }
    } catch { toast('Trình duyệt không hỗ trợ chế độ toàn màn hình'); }
  });

  /* ---------- Hướng dẫn Tân thủ · Giai đoạn 1 (Sảnh chờ) ---------- */
  const TUT_GIFT = 150;
  function lobbySteps(giftLeft) {
    return [
      { sel: '.profile', title: 'Hồ sơ Đặc vụ của bạn',
        html: `<p>Chào Tân binh! Tôi là <b>Đặc vụ Tế bào Gan</b> — người dẫn đường của Phòng Lab MET-4.</p>
          <p>Đây là thẻ căn cước: bấm vào <b>tên</b> để đổi tên hiển thị, bấm huy hiệu <b>VIP</b> để xem Đặc quyền. Thanh <b>EXP</b> đầy thì bạn lên Cấp — Cấp 3 (hoặc thắng Trạm 2) mở Đấu trường Leo Rank.</p>` },
      { sel: ['.wallet', '#btn-checkin', '.sysbar'], title: 'Kho năng lượng, Điểm danh & Cài đặt',
        html: `<p><b>Xu ATP</b> là đồng tiền chính để mua thẻ trong Tiệm. <b>Tinh thể NAD+</b> là đá quý hiếm dùng mở Hộp Đột Biến.</p>
          <p>Mỗi ngày nhớ bấm <b>Điểm danh</b> — quà 7 ngày tích lũy, ngày 7 có thẻ Hormone hiếm!</p>
          <p>Thanh nhỏ bên trái ví: <b>âm thanh</b>, <b>toàn màn hình</b>, <b>⚙ Cài đặt</b> (Xuất/Nhập Mã Lưu để chuyển máy) và <b>?</b> xem lại hướng dẫn.</p>` },
      { sel: '[data-feature="quiz"]', title: 'Bài tập — ôn thi cuối kỳ Hóa sinh', place: 'top',
        html: `<p>Phòng Lab có ngân hàng <b>Tổng hợp đề thi cuối kỳ Hóa sinh – ĐH Y Dược Cần Thơ (CTUMP)</b>.</p>
          <ul><li><b>Luyện theo Đề</b>: từng đợt 15 câu hoặc trọn bộ, chấm ngay.</li><li><b>Thi thử Tổng hợp</b>: 20 câu/10 phút hoặc 60 câu/30 phút.</li></ul>
          <p>Đúng lần đầu <b>+40 Xu ATP · +15 EXP</b> mỗi câu; thi thử đạt ≥ 80% thưởng <b>+20 NAD+</b>.</p>` },
      { sel: ['.mod-deck', '.mod-shop', '.mod-box'], title: 'Bộ bài · Tiệm bài · Hộp Ma Thuật', place: 'left',
        html: `<p><b>Bộ bài</b>: lưu tới <b>3 bộ</b> 15–30 lá, đổi nhanh trước mỗi trận. <b>Tiệm bài</b>: mua Enzyme, Hormone, Độc tố bằng ATP/NAD+.</p>
          <p><b>Hộp Ma Thuật</b>: mỗi ngày có lượt mở Hộp Thử Nghiệm <b>miễn phí</b> — thử vận may sinh phẩm!</p>` },
      { sel: '.mode-adventure', title: 'PHIÊU LƯU — 9 Trạm chuyển hóa', place: 'top',
        html: `<p>Đây là chiến dịch chính: hạ AI Duelist ở từng Trạm, sống sót trước các <b>Boss Thảm họa</b> để mở Trạm tiếp theo. Khi vào trận đầu tiên, tôi sẽ hướng dẫn tiếp ngay trên bàn đấu.</p>
          ${giftLeft ? `<span class="tut-gift">🎁 Hoàn tất để nhận Quà Tân Thủ: +${TUT_GIFT} Xu ATP</span>` : '<p>Bấm nút <b>?</b> ở góc trên bên phải bất cứ lúc nào để xem lại hướng dẫn.</p>'}` },
    ];
  }
  function runTutorial() {
    const T = window.MET4Tutorial;
    if (!T || T.isActive()) return;
    closeModal();
    if (currentScreen()) closeScreen();
    const giftLeft = !S.get().tutorial.lobbyGift;
    T.run({ steps: lobbySteps(giftLeft), finishLabel: giftLeft ? 'Nhận Quà Tân Thủ' : 'Hoàn tất' }).then(done => {
      S.setTutorialDone('tutorialLobbyDone');
      if (!done) { toast('Đã bỏ qua hướng dẫn — bấm nút ? ở góc trên bên phải để xem lại bất cứ lúc nào.'); return; }
      const g = S.claimTutorialGift();
      if (!g) { toast('Hoàn tất hướng dẫn Sảnh chờ!'); return; }
      if (window.MET4Audio) window.MET4Audio.sfx('celebrate');
      const box = openModal(`
        <span class="m-eyebrow">${icon('i-gift')} Quà Tân Thủ</span>
        <h2 class="m-title" id="modal-title">Chào mừng Đặc vụ mới!</h2>
        <p class="m-desc">Bạn đã hoàn tất huấn luyện tại Sảnh chờ. Phòng Lab gửi tặng quà khởi nghiệp (chỉ nhận 1 lần duy nhất):</p>
        <div class="reward-row"><span class="reward-chip">${icon('i-atp', '')}+${fmt(g.atp)} Xu ATP</span></div>
        <div class="m-actions"><button class="btn btn-ghost" data-close>Ở lại Sảnh</button><button class="btn btn-gold" id="tut-go" data-autofocus>${icon('i-flag')} Mở Phiêu lưu</button></div>`);
      box.querySelector('#tut-go').addEventListener('click', () => { closeModal(); SCR.adventure(); });
    });
  }
  $('#btn-help').addEventListener('click', runTutorial);

  /* ---------- Gắn sự kiện ---------- */
  const FEATURES = {
    deck: () => SCR.deck(),
    shop: () => SCR.shop(),
    quiz: () => SCR.lab(),
    explore: () => SCR.codex(),
    adventure: () => SCR.adventure(),
    arena: openArena,
    quests: () => SCR.quests(),
    box: () => SCR.gacha(),
    guild: () => openRoadmap('guild'),
    fashion: () => openRoadmap('fashion'),
  };
  document.querySelectorAll('[data-feature]').forEach(b => b.addEventListener('click', () => FEATURES[b.dataset.feature]()));
  $('#btn-checkin').addEventListener('click', () => openCheckin());
  $('#btn-settings').addEventListener('click', openSettings);
  $('#btn-swap').addEventListener('click', openSwap);
  $('#btn-topup').addEventListener('click', () => window.MET4Pay.openTopup('nad'));
  $('#vip-badge').addEventListener('click', () => window.MET4Pay.openVip());
  $('#first-gift').addEventListener('click', () => window.MET4Pay.openFirstGift());

  render();

  /* Chờ màn Đăng nhập (nếu có) xong rồi mới mở hash / chạy Hướng dẫn — tránh đè lên lớp đăng nhập. */
  (CL ? CL.ready : Promise.resolve()).then(() => {
    /* Mở thẳng màn hình qua hash (vd. quay về từ trận đấu: index.html#adventure). */
    const ROUTES = { '#adventure': 'adventure', '#deck': 'deck', '#shop': 'shop', '#lab': 'lab', '#codex': 'codex', '#gacha': 'gacha', '#quests': 'quests' };
    const route = ROUTES[location.hash];
    if (route) SCR[route]();
    else if (location.hash === '#arena') openArena();
    else if (location.hash === '#arena-pvp') { if (S.arenaUnlocked()) SCR.arena({ tab: 'pvp' }); else SCR.pvp({ tab: 'pvp' }); }
    else if (location.hash === '#arena-online' || location.hash === '#online') { if (S.arenaUnlocked()) SCR.arena({ tab: 'online' }); else SCR.pvp({ tab: 'online' }); }
    else if (location.hash === '#pvp') SCR.pvp({ tab: 'pvp' });
    /* Lần đầu vào game: tự chạy Hướng dẫn Tân thủ (chờ sân khấu & ảnh nhân vật ổn định). */
    else if (!S.tutorialDone('tutorialLobbyDone')) setTimeout(() => { if (!currentScreen()) runTutorial(); }, 900);
  });
})();
