/* MET-4 · Màn hình Thám hiểm: bách khoa 51 thẻ theo Phân hệ — Lore sinh học + cơ chế y khoa. */
(function () {
  'use strict';
  const D = window.MET4_DATA, S = window.MET4Store;
  const { esc, icon, COLOR_KEY, cardImg, openScreen, openCard } = window.MET4UI;

  const GROUPS = [
    { sys: 'Glucid', label: 'Glucid', color: '#3dffb0', desc: 'Đường phân, glycogen và con đường pentose phosphat — dòng năng lượng nhanh nhất của tế bào.' },
    { sys: 'Lipid', label: 'Lipid', color: '#ffc940', desc: 'Dự trữ năng lượng dài hạn, β-oxy hóa và tổng hợp màng, cholesterol.' },
    { sys: 'Protid', label: 'Protid', color: '#3de6ff', desc: 'Chuyển amin, khử amin và chu trình ure — xử lý nitơ của cơ thể.' },
    { sys: 'DNA', label: 'DNA', color: '#b98cff', desc: 'Chuyển hóa purin, tái bản và sửa chữa vật chất di truyền.' },
    { sys: 'Hormone', label: 'Hormone', color: '#7fb2ff', desc: 'Tín hiệu điều hòa toàn thân: no — đói — stress.' },
    { sys: 'Độc tố', label: 'Độc tố', color: '#ff5d6c', desc: 'Chất độc nội sinh và môi trường gây tổn thương tế bào.' },
    { sys: 'Boss', label: 'Thảm họa', color: '#ff4fa3', desc: 'Bệnh lý chuyển hóa — khi cả một con đường sụp đổ.' },
  ];

  function open() {
    let q = '', only = 'all';
    const body = openScreen({ id: 'codex', eyebrow: 'Cốt truyện thẻ bài', eyebrowIcon: 'i-compass', title: 'Thám hiểm', accent: '#b98cff' });
    body.innerHTML = `
      <div class="codex-screen">
        <div class="codex-tools">
          <label class="search">${icon('i-compass')}<span class="sr-only">Tìm thẻ</span><input type="search" id="cx-q" placeholder="Tìm tên thẻ, enzyme, bệnh lý…" autocomplete="off"></label>
          <nav class="chips" aria-label="Nhảy tới phân hệ">
            <button class="chip" data-g="all" aria-pressed="true">Tất cả</button>
            ${GROUPS.map(g => `<button class="chip" data-g="${g.sys}" aria-pressed="false" style="--gc:${g.color}">${g.label}</button>`).join('')}
          </nav>
        </div>
        <div id="cx-list"></div>
      </div>`;
    const list = body.querySelector('#cx-list');

    function draw() {
      const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
      const nq = norm(q);
      const match = c => !nq || norm(`${c.name} ${c.fullName} ${c.lore} ${c.code}`).includes(nq);
      let total = 0;
      list.innerHTML = GROUPS.filter(g => only === 'all' || g.sys === only).map(g => {
        const cards = D.cards.filter(c => c.system === g.sys && match(c));
        if (!cards.length) return '';
        total += cards.length;
        return `<section class="cx-group" style="--gc:${g.color}" aria-labelledby="cx-${g.sys}">
          <header><h3 id="cx-${g.sys}">${esc(g.label)} <span class="mono">${cards.length}</span></h3><p>${esc(g.desc)}</p></header>
          <div class="cx-grid">${cards.map(c => `
            <button class="cx-card" data-code="${c.code}" data-c="${COLOR_KEY(c)}" aria-label="${esc(c.name)} — xem Lore và cơ chế">
              ${cardImg(c)}
              <span class="cx-name">${esc(c.name)}</span>
              <span class="cx-lore">${esc(c.lore)}</span>
              ${S.ownedCount(c.code) ? `<span class="cx-own">${icon('i-check')}</span>` : ''}
            </button>`).join('')}</div>
        </section>`;
      }).join('') || '<p class="empty">Không tìm thấy thẻ phù hợp.</p>';
      body.querySelector('#cx-q').setAttribute('aria-description', `${total} thẻ`);
    }

    body.querySelector('#cx-q').addEventListener('input', e => { q = e.target.value.trim(); draw(); });
    body.addEventListener('click', e => {
      const g = e.target.closest('[data-g]');
      if (g) {
        only = g.dataset.g;
        body.querySelectorAll('[data-g]').forEach(x => x.setAttribute('aria-pressed', x === g));
        draw();
        return;
      }
      const c = e.target.closest('[data-code]');
      if (c) openCard(c.dataset.code, {
        extra: `<p class="zoom-own">${S.ownedCount(c.dataset.code) ? `${icon('i-check')} Đã có trong bộ sưu tập` : `${icon('i-lock')} Chưa sở hữu`}</p>`,
        actions: '<button class="btn btn-primary" data-close data-autofocus>Đóng</button>',
      });
    });
    draw();
  }

  window.MET4Screens.codex = open;
})();
