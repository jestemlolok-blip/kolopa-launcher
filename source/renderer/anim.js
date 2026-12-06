/* KOLOPA – pakiet animacji 1.2.0: kolejność wejścia elementów, liczniki, podświetlenie panelu, iskry po kliknięciu */
(() => {
  'use strict';
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const STAG = '.glass,.card,.tile,.wcard,.news,.theme';

  /* kolejne opóźnienie (--d) dla elementów widoku */
  const stagger = root => $$(STAG, root).forEach((el, i) => el.style.setProperty('--d', Math.min(i, 16)));
  const vo = new MutationObserver(ms => ms.forEach(m => {
    const v = m.target; if (v.classList.contains('view') && v.classList.contains('on')) stagger(v);
  }));
  $$('.view').forEach(v => vo.observe(v, { attributes: true, attributeFilter: ['class'] }));
  const first = document.querySelector('.view.on'); if (first) stagger(first);

  /* elementy dodane później (listy wersji, kart, modów) też wchodzą po kolei */
  const main = document.querySelector('main');
  if (main) new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
    if (n.nodeType !== 1) return;
    const items = n.matches(STAG) ? [n] : $$(STAG, n);
    items.forEach(el => {
      const idx = [...(el.parentElement ? el.parentElement.children : [])].indexOf(el);
      el.style.setProperty('--d', Math.min(Math.max(idx, 0), 14));
    });
  }))).observe(main, { childList: true, subtree: true });

  /* licznik: liczby w kafelkach statystyk „dobiegają” do wartości */
  const tween = el => {
    if (!el) return;
    let cur = 0, last = null, token = 0;
    new MutationObserver(() => {
      const txt = el.textContent; if (txt === last) return;
      const m = /^(\d+)([\s\S]*)$/.exec(txt.trim()); if (!m) return;
      const to = +m[1], suf = m[2], from = cur, my = ++token; cur = to;
      if (from === to) return;
      const t0 = performance.now();
      (function step(t) {
        if (my !== token) return;
        const k = Math.min(1, (t - t0) / 700), v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
        last = v + suf; el.textContent = last;
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    }).observe(el, { childList: true, characterData: true, subtree: true });
  };
  ['#stTime', '#stLaunch', '#stVers'].forEach(s => tween(document.querySelector(s)));

  /* podświetlenie panelu podąża za kursorem */
  addEventListener('pointermove', e => {
    const g = e.target.closest && e.target.closest('.glass'); if (!g) return;
    const r = g.getBoundingClientRect();
    g.style.setProperty('--gx', (e.clientX - r.left) + 'px'); g.style.setProperty('--gy', (e.clientY - r.top) + 'px');
  }, { passive: true });

  /* iskry po kliknięciu głównych przycisków (używa silnika efektów z renderer.js) */
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.play,.pill,.chip,.dcbtn,.btn');
    if (!b || typeof burst !== 'function') return;
    try { burst(b.getBoundingClientRect(), b.matches('.play') ? 44 : 12); } catch {}
  }, true);
  /* przebieralnia: błysk i iskry przy zmianie skina */
  const mirror = document.getElementById('mirror'), sk = document.getElementById('skin2');
  const pop = () => {
    if (sk && sk.animate) sk.animate(
      [{ scale: 1, filter: 'brightness(1)' }, { scale: 1.09, filter: 'brightness(1.7)', offset: .35 }, { scale: 1, filter: 'brightness(1)' }],
      { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' });
    if (mirror && typeof burst === 'function') { try { burst(mirror.getBoundingClientRect(), 36); } catch {} }
  };
  document.addEventListener('click', e => {
    if (e.target.closest && e.target.closest('#wGrid .wcard,#wFetch,#wSave,#view-wardrobe .seg button')) setTimeout(pop, 120);
  }, true);
})();
