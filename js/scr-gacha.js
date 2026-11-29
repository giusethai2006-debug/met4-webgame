/* MET-4 · Kho Sinh Phẩm (Hộp Ma Thuật / Gacha): Hộp Thử Nghiệm (miễn phí/ngày), Hộp Cơ Bản (300 ATP), Hộp Đột Biến (80 NAD+ / Vé, có Bảo hiểm).
 * Logic rút thẻ ở MET4Store.openBox; màn hình này lo giao diện + hoạt ảnh lật thẻ theo độ hiếm. */
(function () {
  'use strict';
  const S = window.MET4Store, C = window.MET4Content;
  const { esc, fmt, icon, cardImg, toast, openScreen, openCard } = window.MET4UI;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const RARITY = { common: 'Thường', red: 'Độc tố', rare: 'Hiếm', epic: 'Cực hiếm' };

  function open() {
    const GA = C.GACHA;
    const body = openScreen({ id: 'gacha', eyebrow: 'Hộp Ma Thuật · GACHA.BOX', eyebrowIcon: 'i-box', title: 'Kho Sinh Phẩm', accent: '#b98cff' });
    body.innerHTML = `
      <div class="gacha-screen">
        <div class="gacha-bar glass">
          <span>${icon('i-gift')} Vé Hộp Đột Biến: <b class="mono" id="g-tix"></b></span>
          <span>${icon('i-calendar')} Hộp Thử Nghiệm hôm nay: <b class="mono" id="g-trial"></b></span>
          <span class="g-note">Thẻ trùng vượt số lượng tối đa trong bộ (theo CSV) tự quy đổi thành Xu ATP — hoặc 15 NAD+ với thẻ cực hiếm.</span>
        </div>
        <div class="gacha-boxes">
          <article class="gbox" data-kind="trial" style="--c:61,255,176">
            <div class="gbox-art" aria-hidden="true"><i class="lid"></i><i class="body"></i>${icon('i-flask')}</div>
            <h3>Hộp Thử Nghiệm</h3>
            <p>1 thẻ Xanh/Vàng ngẫu nhiên hoặc ${GA.trialAtp} Xu ATP.</p>
            <ul class="rates"><li>60% thẻ bài</li><li>40% ${GA.trialAtp} Xu ATP</li></ul>
            <button class="btn btn-primary" data-open="trial" id="b-trial"></button>
          </article>
          <article class="gbox" data-kind="basic" style="--c:255,201,64">
            <div class="gbox-art" aria-hidden="true"><i class="lid"></i><i class="body"></i>${icon('i-box')}</div>
            <h3>Hộp Cơ Bản</h3>
            <p>3 thẻ cho bộ bài khởi đầu.</p>
            <ul class="rates"><li>70% Xanh lá</li><li>20% Đỏ cơ bản</li><li>10% Vàng</li></ul>
            <button class="btn btn-gold" data-open="basic">${icon('i-atp', 'cur-ic')} ${fmt(GA.basicCost)}</button>
          </article>
          <article class="gbox gbox-epic" data-kind="mutant" style="--c:196,102,255">
            <div class="gbox-art" aria-hidden="true"><i class="lid"></i><i class="body"></i>${icon('i-dna')}</div>
            <h3>Hộp Đột Biến</h3>
            <p>3 thẻ cao cấp.</p>
            <ul class="rates"><li>50% Vàng</li><li>35% Đỏ mạnh</li><li>15% Hormone / đặc biệt</li></ul>
            <div class="pity" id="g-pity" role="meter" aria-label="Bảo hiểm Hộp Đột Biến"></div>
            <button class="btn btn-violet" data-open="mutant" id="b-mutant"></button>
          </article>
        </div>
        <section class="reveal" id="reveal" aria-live="polite" hidden></section>
      </div>`;

    function draw() {
      const g = S.get().gacha, left = S.trialLeft(), max = S.trialMax(), pm = S.pityMax();
      body.querySelector('#g-tix').textContent = g.tickets;
      body.querySelector('#g-trial').textContent = `${left}/${max}${max > 1 ? ' (VIP 2)' : ''}`;
      const bt = body.querySelector('#b-trial');
      bt.disabled = left <= 0;
      bt.innerHTML = left > 0 ? `${icon('i-gift')} Mở miễn phí (${left})` : 'Hết lượt — quay lại ngày mai';
      body.querySelector('#b-mutant').innerHTML = g.tickets > 0 ? `${icon('i-gift')} Dùng Vé (${g.tickets})` : `${icon('i-nad', 'cur-ic')} ${GA.mutantCost}`;
      const pity = body.querySelector('#g-pity');
      pity.setAttribute('aria-valuemin', 0); pity.setAttribute('aria-valuemax', pm); pity.setAttribute('aria-valuenow', g.pity);
      pity.innerHTML = `<span>Bảo hiểm ${Math.min(g.pity, pm)}/${pm}${pm < GA.pity ? ' · VIP 4' : ''}</span><div>${Array.from({ length: pm }, (_, i) => `<i class="${i < g.pity ? 'on' : ''}"></i>`).join('')}</div>
        <small>Đủ ${pm} lần chắc chắn ra 1 thẻ Hormone/đặc biệt chưa sở hữu</small>`;
    }

    async function reveal(kind, res) {
      const box = body.querySelector('#reveal');
      box.hidden = false;
      box.innerHTML = `<div class="reveal-row">${res.results.map((r, i) => `
        <div class="rv rv-${r.atpOnly ? 'atp' : r.rarity}" style="--i:${i}">
          <div class="rv-in">
            <div class="rv-back"><img src="images/card_back.jpg" alt=""></div>
            <div class="rv-front">${r.atpOnly ? `<div class="rv-coin">${icon('i-atp', '')}<b>+${fmt(r.atpOnly)}</b><span>Xu ATP</span></div>` : `<button class="rv-card" data-card="${r.card.code}" aria-label="Xem ${esc(r.card.name)}">${cardImg(r.card)}</button>`}</div>
          </div>
          <div class="rv-cap">${r.atpOnly ? 'Xu ATP' : `<b>${esc(r.card.name)}</b><span class="rv-rar">${RARITY[r.rarity] || ''}${r.isNew ? ' · <em>MỚI</em>' : ''}</span>${r.converted ? `<span class="rv-conv">Trùng tối đa → +${r.nad ? `${r.nad} NAD+` : `${r.atp} ATP`}</span>` : ''}`}</div>
        </div>`).join('')}</div>
        ${res.pityHit ? `<p class="pity-hit">${icon('i-star')} Bảo hiểm kích hoạt — đảm bảo 1 thẻ Hormone/đặc biệt!</p>` : ''}
        <div class="m-actions" style="justify-content:center"><button class="btn btn-ghost" id="rv-close">Đóng</button><button class="btn btn-primary" id="rv-again" data-again="${kind}">Mở tiếp</button></div>`;
      box.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'center' });
      const cards = [...box.querySelectorAll('.rv')];
      for (const el of cards) {
        await new Promise(r => setTimeout(r, REDUCED ? 30 : 420));
        el.classList.add('flip');
        // Lật thẻ: thẻ Hiếm / Cực hiếm → tiếng ngân sáng rực; còn lại → tiếng lật "phạch"
        if (window.MET4Audio) window.MET4Audio.sfx(el.classList.contains('rv-epic') || el.classList.contains('rv-rare') ? 'rare' : 'flip');
      }
      box.querySelector('#rv-close').addEventListener('click', () => { box.hidden = true; box.innerHTML = ''; });
      box.querySelector('#rv-again').addEventListener('click', () => doOpen(kind));
      box.querySelectorAll('[data-card]').forEach(b => b.addEventListener('click', () => openCard(b.dataset.card)));
    }

    let busy = false;
    async function doOpen(kind) {
      if (busy) return;
      busy = true;
      const res = S.openBox(kind);
      if (res.error) { toast(res.error); busy = false; return; }
      const art = body.querySelector(`.gbox[data-kind="${kind}"] .gbox-art`);
      art.classList.remove('shake'); void art.offsetWidth; art.classList.add('shake');
      if (window.MET4Audio) window.MET4Audio.sfx('chest');
      draw();
      await new Promise(r => setTimeout(r, REDUCED ? 0 : 380)); // để tiếng "cạch" mở rương vang trước khi lật thẻ
      await reveal(kind, res);
      busy = false;
    }
    body.addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b && !b.disabled) doOpen(b.dataset.open); });
    draw();
  }

  window.MET4Screens.gacha = open;
})();
