/* MET-4 · Màn hình Bản đồ Phiêu lưu: 4 Trạm leo rank. "Vào Trận" truyền cấu hình Trạm sang battle.html. */
(function () {
  'use strict';
  const D = window.MET4_DATA, S = window.MET4Store, C = window.MET4Content;
  const { esc, fmt, icon, cellBy, resolveAvatar, toast, openScreen } = window.MET4UI;
  const BOSS_BY = Object.fromEntries(D.bosses.map(b => [b.code, b]));
  const CONFIG_KEY = 'met4.battle.config', RESULT_KEY = 'met4.battle.last';

  /* Vị trí 9 node trên bản đồ (% của khung): hàng dưới trái→phải (Trạm 1–5), quay đầu lên hàng trên phải→trái (Trạm 6–9). */
  const POS = [[8, 84], [27, 70], [46, 84], [65, 70], [87, 80], [84, 42], [62, 28], [40, 42], [15, 22]];

  function open() {
    const p0 = S.get();
    let sel = Math.max(...p0.stations);
    const body = openScreen({ id: 'adventure', eyebrow: 'Hành trình leo rank', eyebrowIcon: 'i-flag', title: 'Bản đồ Phiêu lưu', accent: '#3de6ff' });
    body.innerHTML = `
      <div class="adv-screen">
        <div class="adv-result" id="adv-result" aria-live="polite"></div>
        <div class="adv-layout">
          <section class="adv-map glass" aria-label="Bản đồ 9 Trạm">
            <svg class="adv-path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <path id="adv-line-bg" d=""/><path id="adv-line" d=""/>
            </svg>
            <div id="adv-nodes"></div>
          </section>
          <aside class="adv-detail glass" id="adv-detail" aria-live="polite"></aside>
        </div>
      </div>`;

    function pathD(upto) {
      const pts = POS.slice(0, upto);
      return pts.map(([x, y], i) => {
        if (!i) return `M${x} ${y}`;
        const [px, py] = pts[i - 1];
        const mx = (px + x) / 2;
        return `C${mx} ${py} ${mx} ${y} ${x} ${y}`;
      }).join(' ');
    }

    function drawMap() {
      const p = S.get();
      body.querySelector('#adv-line-bg').setAttribute('d', pathD(POS.length));
      const reach = Math.max(1, ...p.stations);
      body.querySelector('#adv-line').setAttribute('d', pathD(reach));
      body.querySelector('#adv-nodes').innerHTML = C.STATIONS.map((st, i) => {
        const open = S.stationOpen(st.n), done = S.stationCleared(st.n);
        const [x, y] = POS[i];
        return `<button class="adv-node ${open ? 'open' : 'locked'} ${done ? 'done' : ''}" data-n="${st.n}" aria-pressed="${st.n === sel}"
            style="left:${x}%;top:${y}%;--c:${st.color}" aria-label="Trạm ${st.n}: ${esc(st.name)}${open ? '' : ' (đang khóa)'}${done ? ' (đã chinh phục)' : ''}">
          <span class="adv-hex"><span>${open ? (done ? icon('i-trophy') : `<b class="mono">${st.n}</b>`) : icon('i-lock')}</span></span>
          <span class="adv-label"><small>TRẠM ${st.n} · ${esc(st.rank.toUpperCase())}</small>${esc(st.name)}</span>
        </button>`;
      }).join('');
    }

    function drawDetail() {
      const st = C.STATIONS[sel - 1], p = S.get();
      const open = S.stationOpen(st.n), done = S.stationCleared(st.n);
      const ai = cellBy(st.ai), me = cellBy(p.cell);
      const list = st.bosses === 'random' ? C.BOSS_POOL : st.bosses, boss = list.length === 1 ? BOSS_BY[list[0]] : null;
      const deckOk = S.deckValid();
      const box = body.querySelector('#adv-detail');
      box.style.setProperty('--c', st.color);
      box.innerHTML = `
        <span class="m-eyebrow">Trạm ${st.n} · Hạng ${esc(st.rank)}</span>
        <h3 class="adv-title">${esc(st.name)}</h3>
        <p class="adv-desc">${esc(st.desc)}</p>
        <div class="adv-vs">
          <figure class="adv-fighter me"><span class="adv-pic" data-av="${me.code}"><img alt=""></span><figcaption><small>Bạn</small>${esc(me.name)}</figcaption></figure>
          <span class="adv-vs-mark">VS</span>
          <figure class="adv-fighter ai"><span class="adv-pic" data-av="${ai.code}"><img alt=""></span><figcaption><small>AI đối thủ</small>${esc(st.aiName || ai.name)}</figcaption></figure>
        </div>
        <div class="adv-boss">
          <span class="adv-boss-img">${boss ? `<img src="images/${esc(boss.image)}" alt="">` : `<span class="adv-random">${list.map(b => `<img src="images/${esc(BOSS_BY[b].image)}" alt="">`).join('')}</span>`}</span>
          <div>
            <small>${icon('i-skull')} Boss Môi trường · mỗi ${st.bossEvery} lượt</small>
            <b>${boss ? esc(boss.name) : st.bosses === 'random' ? 'Xoay vòng ngẫu nhiên 3 Boss' : 'Luân phiên ' + list.length + ' Boss'}</b>
            <p>${boss ? esc(boss.oppression) : list.map(b => esc(BOSS_BY[b].name)).join(' → ')}</p>
          </div>
        </div>
        ${st.ruleText ? `<div class="adv-rules"><small>${icon('i-info')} Luật Trạm (cả hai bên)</small><div>${st.ruleText.map(x => `<span>${esc(x)}</span>`).join('')}</div></div>` : ''}
        <div class="adv-rewards">
          <small>${icon('i-gift')} Phần thưởng chiến thắng</small>
          <div>${st.rewardText.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
          <p class="muted">${done ? 'Đã chinh phục — thắng lại vẫn nhận ATP + EXP; NAD+ và thẻ chỉ trao ở lần thắng đầu.' : 'Thắng lần đầu nhận trọn bộ phần thưởng và mở Trạm tiếp theo.'}</p>
        </div>
        <div class="adv-win">
          <small>${icon('i-trophy')} Cách chiến thắng</small>
          <p>Đấu tay đôi với AI — <b>bên nào về 0 HP trước sẽ thua</b>. Ném thẻ Đỏ phá Khiên và gây sát thương; cứ mỗi ${st.bossEvery} lượt Boss Môi trường giáng đòn lên <b>cả hai bên</b> — hãy dựng Khiên hoặc giữ Enzyme khắc chế.</p>
        </div>
        ${window.MET4UI.deckPickerHTML(list)}
        ${open
          ? `<button class="btn btn-enter" id="adv-go" ${deckOk ? '' : 'aria-disabled="true"'}>${icon('i-vs')} Vào Trận</button>`
          : `<button class="btn btn-ghost btn-enter" disabled>${icon('i-lock')} Thắng Trạm ${st.n - 1} để mở khóa</button>`}`;

      box.querySelectorAll('[data-av]').forEach(el => resolveAvatar(cellBy(el.dataset.av)).then(av => {
        el.classList.toggle('is-card', av.card);
        el.querySelector('img').src = av.src;
      }));
      window.MET4UI.bindDeckPicker(box, drawDetail);
      const go = box.querySelector('#adv-go');
      if (go) go.addEventListener('click', () => enter(st));
    }

    function enter(st) {
      if (!S.deckValid()) { toast(`Bộ bài cần ${S.DECK_MIN}–${S.DECK_MAX} lá trước khi ra trận`); return; }
      const cfg = { station: st.n, cell: S.get().cell, deck: S.deckCodes(), at: Date.now() };
      try { localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg)); } catch { toast('Không lưu được cấu hình trận đấu'); return; }
      location.href = `battle.html?station=${st.n}`;
    }

    /* Kết quả trận vừa đánh (nếu quay về từ battle.html). */
    function drawResult() {
      let r = null;
      try { r = JSON.parse(localStorage.getItem(RESULT_KEY) || 'null'); localStorage.removeItem(RESULT_KEY); } catch { r = null; }
      if (!r || Date.now() - r.at > 10 * 60 * 1000) return;
      const st = C.STATIONS[r.station - 1];
      if (!st) return; // kết quả Đấu trường / Đấu tự do — không thuộc Bản đồ
      const chips = r.win ? [
        r.atp && `<span class="reward-chip">${icon('i-atp', '')}+${fmt(r.atp)} ATP</span>`,
        r.exp && `<span class="reward-chip">${icon('i-star')}+${r.exp} EXP</span>`,
        r.nad && `<span class="reward-chip">${icon('i-nad', '')}+${r.nad} NAD+</span>`,
        r.card && `<span class="reward-chip">${icon('i-card')}${esc(r.card)}</span>`,
      ].filter(Boolean).join('') : '';
      body.querySelector('#adv-result').innerHTML = `
        <div class="adv-banner ${r.win ? 'win' : 'lose'} glass">
          ${icon(r.win ? 'i-trophy' : 'i-skull')}
          <div><b>${r.win ? `Chinh phục Trạm ${st.n} — ${esc(st.name)}!` : `Thất bại tại Trạm ${st.n}`}</b>
          <p>${esc(r.text || '')}${r.win && r.unlocked ? ` Trạm ${r.unlocked} đã mở khóa!` : ''}</p></div>
          <div class="reward-row">${chips}</div>
        </div>`;
      if (r.win && r.unlocked) sel = r.unlocked;
    }

    body.addEventListener('click', e => {
      const n = e.target.closest('.adv-node');
      if (!n) return;
      sel = +n.dataset.n;
      body.querySelectorAll('.adv-node').forEach(x => x.setAttribute('aria-pressed', x === n));
      drawDetail();
    });

    drawResult();
    drawMap();
    drawDetail();
  }

  window.MET4Screens.adventure = open;
})();
