'use strict';
// 사실적 테마: 배경 풍경 + 지도자 그림 (art.js 필요). student.js / host.js 다음에 불러옴.
(function () {
  const sc = document.createElement('div'); sc.id = 'scene'; sc.innerHTML = sceneSVG(); document.body.prepend(sc);
  const isHost = document.body.classList.contains('host');
  const fig = n => figureSVG(n.id, n.color, n.emoji);
  const esc2 = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const baseRender = window.render;
  window.render = function () {
    baseRender.apply(this, arguments);
    try {
      if (typeof V === 'undefined' || !V || !V.nations) return;
      if (isHost) {
        const c = document.getElementById('center'); if (!c) return;
        const old = c.querySelector('.cover'); if (old) old.remove();
        if (V.phase === 'lobby') c.insertAdjacentHTML('afterbegin', `<div class="cover"><div class="ctitle"><small>중학교 역사 · 학기말 협력 시뮬레이션</small><h1>지구 평화 회의</h1><p>평화를 지키고, 힘을 합쳐 지구를 구하는 나라가 승리합니다</p></div><div class="cfig">${V.nations.map(n => `<div class="cf">${fig(n)}<span>${esc2(n.name)}</span></div>`).join('')}</div></div>`);
      } else {
        const app = document.getElementById('app'); if (!app) return;
        const old = app.querySelector('.hero'); if (old) old.remove();
        const mine = V.me && V.me.nation && V.nations.find(n => n.id === V.me.nation);
        if (mine && V.phase !== 'final' && (typeof UI === 'undefined' || (UI.tab === 'home' && !UI.feedback)) && document.getElementById('tabs').innerHTML)
          app.insertAdjacentHTML('afterbegin', `<div class="hero" style="--c:${mine.color}"><div class="hfig">${fig(mine)}</div><div class="htxt"><small>우리 나라</small><b>${esc2(mine.name)}</b><span>${esc2(V.me.name)} 님은 이 나라의 구성원이에요</span></div></div>`);
        else if (!V.me || !V.me.nation) {
          if (!app.querySelector('.cover-s')) app.insertAdjacentHTML('afterbegin', `<div class="cover-s"><div class="cfig">${V.nations.map(n => `<div class="cf">${fig(n)}</div>`).join('')}</div></div>`);
        }
      }
    } catch (e) { console.warn(e); }
  };
  if (typeof V !== 'undefined' && V) window.render();
})();
