/* Silnik efektów: tło cząsteczkowe, wybuchy, smuga kursora, spadające gwiazdy, tilt 3D, fala na przyciskach */
const FX = (() => {
  const bg = document.getElementById('fx'), top = document.getElementById('fxTop');
  const bx = bg.getContext('2d'), tx = top.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const AUTO = { twilight: 'embers', nether: 'embers', end: 'stars', morning: 'petals' };
  const R = (n = 1) => Math.random() * n, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let w = 0, h = 0, S = null, pal = ['#ffb36b', '#ff9f43', '#ff4d8d'], kind = 'none', ps = [], count = 0;
  let bursts = [], trail = [], shoots = [], nextShoot = 0, last = 0, lastTrail = { x: -99, y: -99 };

  const fit = () => { w = bg.width = top.width = innerWidth; h = bg.height = top.height = innerHeight; };
  addEventListener('resize', fit); fit();

  const TYPES = {
    embers: {
      spawn: (p, i) => { p.x = R(w); p.y = i ? R(h) : h + 10; p.s = [3, 4, 6][R(3) | 0]; p.v = .3 + R(.8); p.d = R(6.28); p.c = R() < .7 ? 0 : 1; },
      step: (p, k) => { p.y -= p.v * k; p.d += .02 * k; p.x += Math.sin(p.d) * .4 * k; return p.y < -10; },
      draw: (x, p) => { x.globalAlpha = clamp(p.y / h, 0, .75); x.fillStyle = pal[p.c]; x.fillRect(p.x | 0, p.y | 0, p.s, p.s); }
    },
    snow: {
      spawn: (p, i) => { p.x = R(w); p.y = i ? R(h) : -10; p.s = 2 + (R(3) | 0); p.v = .5 + R(1); p.d = R(6.28); },
      step: (p, k) => { p.y += p.v * k; p.d += .015 * k; p.x += Math.sin(p.d) * .5 * k; return p.y > h + 10; },
      draw: (x, p) => { x.globalAlpha = .85; x.fillStyle = '#fff'; x.fillRect(p.x | 0, p.y | 0, p.s, p.s); }
    },
    rain: {
      spawn: (p, i) => { p.x = R(w + 200); p.y = i ? R(h) : -20; p.v = 9 + R(6); p.l = 8 + (R(8) | 0); },
      step: (p, k) => { p.y += p.v * k; p.x -= 1.6 * k; return p.y > h + 10; },
      draw: (x, p) => { x.globalAlpha = .35; x.fillStyle = '#bfe3ff'; x.fillRect(p.x | 0, p.y | 0, 1, p.l); }
    },
    petals: {
      spawn: (p, i) => { p.x = R(w); p.y = i ? R(h) : -10; p.s = 3 + (R(3) | 0); p.v = .5 + R(.8); p.d = R(6.28); p.c = R() < .5 ? 2 : 0; },
      step: (p, k) => { p.y += p.v * k; p.d += .03 * k; p.x += Math.sin(p.d) * 1.1 * k; return p.y > h + 10; },
      draw: (x, p) => { x.globalAlpha = .85; x.fillStyle = pal[p.c]; x.fillRect(p.x | 0, p.y | 0, p.s + 1, p.s); }
    },
    fireflies: {
      spawn: p => { p.x = R(w); p.y = R(h); p.a = R(6.28); p.v = .2 + R(.4); p.ph = R(6.28); p.c = R() < .6 ? 0 : 1; },
      step: (p, k) => {
        p.a += (R() - .5) * .25 * k; p.x += Math.cos(p.a) * p.v * k; p.y += Math.sin(p.a) * p.v * k; p.ph += .05 * k;
        if (p.x < -10) p.x = w + 10; if (p.x > w + 10) p.x = -10; if (p.y < -10) p.y = h + 10; if (p.y > h + 10) p.y = -10; return false;
      },
      draw: (x, p) => {
        const a = .3 + .7 * (.5 + .5 * Math.sin(p.ph)); x.fillStyle = pal[p.c];
        x.globalAlpha = a * .22; x.fillRect((p.x | 0) - 2, (p.y | 0) - 2, 7, 7); x.globalAlpha = a; x.fillRect(p.x | 0, p.y | 0, 3, 3);
      }
    },
    stars: {
      spawn: p => { p.x = R(w); p.y = R(h); p.s = R() < .12 ? 3 : (R() < .5 ? 2 : 1); p.ph = R(6.28); p.v = .02 + R(.08); p.c = R() < .7 ? '#fff' : 1; },
      step: (p, k) => { p.ph += .035 * k; p.x += p.v * k; if (p.x > w + 4) p.x = -4; return false; },
      draw: (x, p) => {
        x.globalAlpha = .25 + .75 * (.5 + .5 * Math.sin(p.ph)); x.fillStyle = p.c === 1 ? pal[0] : '#fff';
        const X = p.x | 0, Y = p.y | 0;
        if (p.s === 3) { x.fillRect(X - 2, Y, 5, 1); x.fillRect(X, Y - 2, 1, 5); } else x.fillRect(X, Y, p.s, p.s);
      }
    }
  };

  function rebuild() {
    ps = []; const T = TYPES[kind]; if (!T) return;
    for (let i = 0; i < count; i++) { const p = {}; T.spawn(p, true); ps.push(p); }
  }

  function apply(settings, themeKey, theme) {
    S = settings;
    pal = theme ? [theme.ember, theme.accent, theme.accent2] : pal;
    const want = reduce || S.fx === 'none' ? 'none' : (S.fx === 'auto' || !TYPES[S.fx] ? AUTO[themeKey] || 'embers' : S.fx);
    const n = Math.round((S.fxAmount ?? 60) * 1.4);
    if (want !== kind || n !== count) { kind = want; count = want === 'none' ? 0 : n; rebuild(); }
    if (kind === 'none') bx.clearRect(0, 0, w, h);
    if (!S.trail) trail = [];
    document.body.classList.toggle('uifx', !!S.uiFx && !reduce);
  }

  function burst(x, y) {
    for (let i = 0; i < 16; i++) {
      const a = R(6.28), v = 1.5 + R(3.5);
      bursts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, life: 38 + R(14), max: 52, s: 3 + (R(2) | 0), c: 1 + (R() < .5 ? 1 : 0) });
    }
  }
  function shoot() {
    shoots.push({ x: w * .25 + R(w * .75), y: R(h * .35), vx: -(9 + R(5)), vy: 3.5 + R(2.5), life: 55 });
  }

  addEventListener('pointerdown', e => { if (S && S.burst && !reduce) burst(e.clientX, e.clientY); });
  addEventListener('mousemove', e => {
    if (!S || !S.trail || reduce) return;
    if (Math.hypot(e.clientX - lastTrail.x, e.clientY - lastTrail.y) < 9) return;
    lastTrail = { x: e.clientX, y: e.clientY };
    trail.push({ x: e.clientX, y: e.clientY, life: 26, max: 26, s: 5, c: R() < .5 ? 1 : 2 });
    if (trail.length > 60) trail.shift();
  });

  /* tilt 3D kafelków + fala na przyciskach */
  let tilted = null;
  const reset = () => { if (tilted) { tilted.style.transform = ''; tilted = null; } };
  addEventListener('mousemove', e => {
    if (!S || !S.tilt || reduce) return reset();
    const el = e.target.closest && e.target.closest('.tile,.card,.theme,.news,.wcard');
    if (tilted && tilted !== el) reset();
    if (!el) return;
    const r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
    el.style.transform = `perspective(600px) rotateX(${(-py * 9).toFixed(2)}deg) rotateY(${(px * 12).toFixed(2)}deg)`; tilted = el;
  });
  document.addEventListener('mouseleave', reset);
  addEventListener('pointerdown', e => {
    if (!S || !S.uiFx || reduce) return;
    const b = e.target.closest && e.target.closest('.btn,.pill,.play,.tab,.chipf,.theme');
    if (!b) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2, s = document.createElement('span');
    s.className = 'rip';
    s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    b.appendChild(s); setTimeout(() => s.remove(), 600);
  });

  function tick(now) {
    requestAnimationFrame(tick);
    const k = Math.min(3, (now - last) / 16.667 || 1); last = now;
    bx.clearRect(0, 0, w, h); tx.clearRect(0, 0, w, h);
    if (!S || reduce) return;
    const T = TYPES[kind];
    if (T) for (const p of ps) { if (T.step(p, k)) T.spawn(p, false); T.draw(bx, p); }

    if (S.shoot) {
      if (now > nextShoot) { shoot(); nextShoot = now + 2500 + R(5500); }
      for (let i = shoots.length - 1; i >= 0; i--) {
        const s = shoots[i]; s.x += s.vx * k; s.y += s.vy * k; s.life -= k;
        if (s.life <= 0) { shoots.splice(i, 1); continue; }
        for (let j = 0; j < 14; j++) {
          bx.globalAlpha = (1 - j / 14) * Math.min(1, s.life / 20) * .9;
          bx.fillStyle = j === 0 ? '#fff' : pal[0];
          bx.fillRect((s.x - s.vx * j * .55) | 0, (s.y - s.vy * j * .55) | 0, j < 3 ? 3 : 2, j < 3 ? 3 : 2);
        }
      }
    } else shoots = [];

    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]; b.x += b.vx * k; b.y += b.vy * k; b.vy += .14 * k; b.life -= k;
      if (b.life <= 0) { bursts.splice(i, 1); continue; }
      tx.globalAlpha = clamp(b.life / b.max, 0, 1); tx.fillStyle = pal[b.c]; tx.fillRect(b.x | 0, b.y | 0, b.s, b.s);
    }
    for (let i = trail.length - 1; i >= 0; i--) {
      const t = trail[i]; t.life -= k;
      if (t.life <= 0) { trail.splice(i, 1); continue; }
      const f = t.life / t.max, s = Math.max(1, t.s * f);
      tx.globalAlpha = f * .8; tx.fillStyle = pal[t.c]; tx.fillRect((t.x - s / 2) | 0, (t.y - s / 2) | 0, s | 0, s | 0);
    }
    bx.globalAlpha = tx.globalAlpha = 1;
  }
  requestAnimationFrame(tick);

  return { apply };
})();