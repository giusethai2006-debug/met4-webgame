/* MET-4 · Màn hình Tiệm bài: bán thẻ chưa sở hữu (thẻ Đỏ: bán tới khi đủ số lượng CSV).
 * Giảm giá tự động theo VIP (VIP 2: −10%, VIP 5: −20%). Mua xong trừ tiền + lắp ngay vào Bộ bài. */
(function () {
  'use strict';
  const D = window.MET4_DATA, S = window.MET4Store, C = window.MET4Content;
  const { esc, fmt, icon, BY, COLOR_KEY, cardImg, toast, openScreen, openCard, closeModal } = window.MET4UI;

  const TABS = [['all', 'Tất cả'], ['green', 'Xanh lá'], ['yellow', 'Vàng'], ['red', 'Đỏ']];
  const CUR = { atp: { ic: 'i-atp', name: 'Xu ATP', btn: 'btn-gold' }, nad: { ic: 'i-nad', name: 'Tinh thể NAD+', btn: 'btn-violet' } };

  /* Thẻ đang bán: chưa sở hữu; thẻ Đỏ / Gout: còn thiếu so với số lượng tối đa trong CSV. */
  function forSale() {
    return D.cards.map(c => ({ c, p: C.priceOf(c) })).filter(({ c, p }) => {
      if (!p) return false;
      const own = S.ownedCount(c.code);
      return p.group === 'red' ? own < Math.max(1, c.qty) : own === 0;
    });
  }
  const priceTag = (o, cls = '') => {
    const now = S.discounted(o.price), off = now < o.price;
    return `<span class="price ${cls}">${icon(CUR[o.cur].ic, 'cur-ic')} ${off ? `<s>${fmt(o.price)}</s> ` : ''}<b>${fmt(now)}</b></span>`;
  };

  function open() {
    let tab = 'all';
    const body = openScreen({ id: 'shop', eyebrow: 'Kho dược phẩm sinh học', eyebrowIcon: 'i-shop', title: 'Tiệm bài', accent: '#ffc940' });
    body.innerHTML = `
      <div class="shop-screen">
        <div class="shop-banner glass">
          <div>
            <h3>Thẻ hiếm & Độc tố cho bộ bài của bạn</h3>
            <p>Xanh lá <b>150 ATP</b> · Enzyme <b>250 ATP</b> · Hormone/đặc biệt <b>40–60 NAD+</b> · Độc tố <b>200 ATP</b> · Acid Uric/ROS <b>350 ATP hoặc 35 NAD+</b> · Gout Cấp/Mảng xơ vữa LDL <b>50 NAD+</b>.</p>
          </div>
          <div class="shop-side">
            <span class="shop-vip" id="shop-vip"></span>
            <span class="shop-left mono" id="shop-left"></span>
          </div>
        </div>
        <div class="chips" role="tablist" aria-label="Lọc theo màu">${TABS.map(([k, l]) => `<button class="chip" role="tab" data-tab="${k}" aria-selected="${k === tab}" aria-pressed="${k === tab}">${l}</button>`).join('')}</div>
        <div class="shop-items" id="shop-items"></div>
      </div>`;

    function draw() {
      const p = S.get(), all = forSale(), disc = S.shopDiscount(), vip = S.vipLevel();
      body.querySelector('#shop-left').textContent = `${all.length} thẻ đang bán`;
      body.querySelector('#shop-vip').innerHTML = disc
        ? `${icon('i-star')} VIP ${vip}: giảm ${Math.round(disc * 100)}% toàn Tiệm`
        : `${icon('i-star')} VIP 2 giảm 10% · VIP 5 giảm 20%`;
      const list = all.filter(x => tab === 'all' || x.p.group === tab)
        .sort((a, b) => ['green', 'yellow', 'red'].indexOf(a.p.group) - ['green', 'yellow', 'red'].indexOf(b.p.group) || a.p.opts[0].price - b.p.opts[0].price || a.c.code.localeCompare(b.c.code));
      body.querySelector('#shop-items').innerHTML = list.map(({ c, p: pr }) => {
        const own = S.ownedCount(c.code), max = Math.max(1, c.qty);
        return `<article class="shop-item" data-c="${COLOR_KEY(c)}">
          <button class="shop-art" data-view="${c.code}" aria-label="Xem ${esc(c.name)}">${cardImg(c)}<span class="shop-tier">${esc(pr.tier)}</span></button>
          <h4>${esc(c.name)}</h4>
          <p>${esc(c.system)} · ${c.ap} AP${pr.group === 'red' ? ` · có ${own}/${max}` : ''}</p>
          <div class="shop-buys">${pr.opts.map((o, i) => `<button class="btn ${CUR[o.cur].btn} shop-buy" data-buy="${c.code}" data-opt="${i}" ${p[o.cur] >= S.discounted(o.price) ? '' : 'aria-disabled="true"'}>${priceTag(o)}</button>`).join('')}</div>
        </article>`;
      }).join('') || `<div class="empty-state glass">${icon('i-check')}<h3>Đã sở hữu toàn bộ thẻ nhóm này!</h3><p>Hãy lắp chúng vào Bộ bài và thử sức ở Phiêu lưu.</p></div>`;
    }

    function confirmBuy(code, optIdx = 0) {
      const c = BY[code], pr = C.priceOf(c), p = S.get();
      let oi = Math.min(optIdx, pr.opts.length - 1);
      const box = openCard(code, {
        extra: `<div class="buy-box" id="buy-box"></div><p class="buy-warn" id="buy-warn" hidden></p>`,
        actions: `<button class="btn btn-ghost" data-close>Để sau</button><button class="btn" id="buy-ok" data-autofocus>${icon('i-shop')} Mua ngay</button>`,
      });
      const ok = box.querySelector('#buy-ok');
      function sync() {
        const o = pr.opts[oi], now = S.discounted(o.price), afford = p[o.cur] >= now;
        box.querySelector('#buy-box').innerHTML = `
          ${pr.opts.length > 1 ? `<span>Thanh toán bằng</span><span class="buy-opts">${pr.opts.map((x, i) => `<button class="chip" data-oi="${i}" aria-pressed="${i === oi}">${CUR[x.cur].name}</button>`).join('')}</span>` : ''}
          <span>Giá</span>${priceTag(o, 'big')}
          ${S.shopDiscount() ? `<span>Ưu đãi</span><b class="mono" style="color:var(--mint)">VIP ${S.vipLevel()} −${Math.round(S.shopDiscount() * 100)}%</b>` : ''}
          <span>Bạn đang có</span><b class="mono">${fmt(p[o.cur])} ${CUR[o.cur].name}</b>`;
        const w = box.querySelector('#buy-warn');
        w.hidden = afford;
        w.innerHTML = afford ? '' : `${icon('i-info')} Chưa đủ ${CUR[o.cur].name}. ${o.cur === 'atp' ? 'Kiếm thêm qua Phòng Lab, Phiêu lưu, Kho Sinh Phẩm và Điểm danh.' : 'Nạp Tinh thể NAD+ bằng nút + cạnh số dư, hoặc nhận từ các Trạm Phiêu lưu.'}`;
        ok.className = `btn ${CUR[o.cur].btn}`;
        ok.disabled = !afford;
      }
      box.querySelector('#buy-box').addEventListener('click', e => { const b = e.target.closest('[data-oi]'); if (b) { oi = +b.dataset.oi; sync(); } });
      sync();
      ok.addEventListener('click', () => {
        const o = pr.opts[oi], res = S.buyCard(code, o.cur, S.discounted(o.price));
        if (!res) { toast(`Không đủ ${CUR[o.cur].name}`); return; }
        closeModal();
        toast(res.inDeck ? `Đã mua ${c.name} — đã lắp vào Bộ bài (${S.deckTotal()}/${S.DECK_MAX})` : `Đã mua ${c.name} — Bộ bài đã đủ ${S.DECK_MAX} lá, thẻ nằm trong Kho`);
        if (res.levelUps) setTimeout(() => toast(`Lên Cấp ${S.get().level}!`), 2700);
        draw();
      });
    }

    body.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.tab) {
        tab = t.dataset.tab;
        body.querySelectorAll('[data-tab]').forEach(x => { x.setAttribute('aria-pressed', x === t); x.setAttribute('aria-selected', x === t); });
        draw();
      } else if (t.dataset.buy) confirmBuy(t.dataset.buy, +t.dataset.opt || 0);
      else if (t.dataset.view) confirmBuy(t.dataset.view);
    });
    redraw = draw;
    draw();
  }
  let redraw = null;
  window.addEventListener('met4:change', () => { if (redraw && window.MET4UI.currentScreen() === 'shop') redraw(); });

  window.MET4Screens.shop = open;
})();
