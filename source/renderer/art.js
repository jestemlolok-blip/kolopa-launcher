/* Proceduralna pikselowa sceneria – 4 warstwy z paralaksą, 4 motywy */
const THEMES = {
  twilight: { name: 'Zmierzch', sky: ['#1d0b45', '#6a2a8c', '#e04f86', '#ffb36b'], sun: ['#ffe9a8', .72, .56, 15], stars: .5,
    hills: ['#5b2a7e', '#3f1b62', '#2a1146', '#180a2b'], tree: '#1d0c33', accent: '#ff9f43', accent2: '#ff4d8d', ember: '#ffb36b' },
  nether:   { name: 'Nether', sky: ['#1a0303', '#4d0b0b', '#a02a0e', '#ff7a1f'], sun: ['#ffd27a', .3, .8, 18], stars: 0,
    hills: ['#6b1a10', '#4a0f0b', '#2e0807', '#170404'], tree: '#120303', accent: '#ff5a36', accent2: '#ffb020', ember: '#ff6a1a' },
  end:      { name: 'Kres', sky: ['#04030f', '#0e0826', '#221650', '#46368f'], sun: ['#e9e4ff', .78, .3, 11], stars: 1.2,
    hills: ['#3b2f78', '#2a2158', '#1a1440', '#0d0a24'], tree: '#0b0820', accent: '#b9a6ff', accent2: '#6fd6ff', ember: '#cdbfff' },
  christmas: { name: 'Święta', sky: ['#050b24', '#0f2557', '#2c5a8f', '#bcd7ee'], sun: ['#fff8dc', .78, .26, 13], stars: 1.1, xmas: true,
    hills: ['#dfeaf5', '#c3d6e8', '#9fb9d3', '#6e8fb3'], tree: '#0b3d2a', accent: '#ff5148', accent2: '#2fd47a', ember: '#ffffff' },
  kolopa:   { name: 'Minecraft', sky: ['#2f6fc4', '#5b9fe8', '#9bcdf6', '#d8efff'], sun: ['#fff6b0', .22, .45, 14], stars: 0,
    hills: ['#5fb34a', '#43903a', '#7a5230', '#4a2f19'], tree: '#1c5a26', accent: '#5fd64a', accent2: '#ffc83d', ember: '#e6f7a0' },
  morning:  { name: 'Poranek', sky: ['#2a78b8', '#58aede', '#9bdcf0', '#f3f7d8'], sun: ['#fff6b0', .22, .5, 14], stars: 0,
    hills: ['#6fb46a', '#4d9a52', '#337a40', '#1f5a2f'], tree: '#16482a', accent: '#6be36b', accent2: '#ffd84a', ember: '#fff3a0' }
};
const Art = (() => {
  const W = 320, H = 180;
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join()})`; };
  const stop = (st, t) => { const p = t * (st.length - 1), i = Math.min(st.length - 2, p | 0); return mix(st[i], st[i + 1], p - i); };

  function draw(key) {
    const T = THEMES[key] || THEMES.twilight, R = rng(11);
    const cv = [...document.querySelectorAll('#scene canvas')];
    const ctx = cv.map(c => { c.width = W; c.height = H; const x = c.getContext('2d'); x.clearRect(0, 0, W, H); return x; });
    const sky = ctx[0], bands = 16;
    for (let i = 0; i < bands; i++) { sky.fillStyle = stop(T.sky, i / (bands - 1)); sky.fillRect(0, i * H / bands, W, H / bands + 1); }
    for (let i = 0; i < T.stars * 90; i++) { sky.fillStyle = `rgba(255,255,255,${.25 + R() * .6})`; sky.fillRect(R() * W | 0, R() * H * .6 | 0, 1, 1); }
    const [sc, sx, sy, sr] = T.sun, cx = sx * W | 0, cy = sy * H | 0;
    for (let r = sr * 3; r > sr; r -= 3) { sky.fillStyle = sc + '14'; for (let y = -r; y <= r; y++) { const w = Math.sqrt(r * r - y * y) | 0; sky.fillRect(cx - w, cy + y, w * 2, 1); } }
    sky.fillStyle = sc; for (let y = -sr; y <= sr; y++) { const w = Math.sqrt(sr * sr - y * y) | 0; sky.fillRect(cx - w, cy + y, w * 2, 1); }
    const cfg = [[.52, 26, .7], [.62, 22, 1.1], [.74, 18, 1.6], [.86, 12, 2.2]];
    T.hills.forEach((col, l) => {
      const x = ctx[l + 1] || ctx[3], [base, amp, f] = cfg[l], ph = R() * 9, ph2 = R() * 9;
      for (let px = 0; px < W; px++) {
        const y = Math.round(H * base + Math.sin(px / 38 * f + ph) * amp * .6 + Math.sin(px / 13 * f + ph2) * amp * .25 + Math.sin(px / 90 + l) * amp * .5);
        x.fillStyle = col; x.fillRect(px, y, 1, H - y);
        x.fillStyle = mix(col, '#ffffff', .14); x.fillRect(px, y, 1, 1);
        if (l >= 2 && R() < .035) { x.fillStyle = T.tree; const h = 7 + R() * 8 | 0;
          for (let k = 0; k < h; k++) x.fillRect(px - (k / 3 | 0), y - h + k, 1 + 2 * (k / 3 | 0), 1);
          x.fillRect(px, y, 1, 2); }
      }
    });
    if (T.xmas) xmasExtras(ctx, T);
  }
  /* świąteczne dodatki: śnieżne czapy, choinki z lampkami, domek z oknem */
  function xmasExtras(ctx, T) {
    const R = rng(24), lights = ['#ff4d4d', '#ffd84a', '#4dd2ff', '#7dff7d', '#ff8ad8'];
    const tree = (x, ctxL, base, h, lit) => {
      for (let k = 0; k < h; k++) {
        const half = 1 + (k * .55 | 0), y = base - h + k;
        ctxL.fillStyle = k % 6 < 2 ? '#0d5a3a' : '#0a4630';
        ctxL.fillRect(x - half, y, half * 2 + 1, 1);
        if (k % 6 === 0 && k > 1) { ctxL.fillStyle = '#f4f9ff'; ctxL.fillRect(x - half, y, half * 2 + 1, 1); }
      }
      ctxL.fillStyle = '#4a2c14'; ctxL.fillRect(x, base, 1, 2);
      ctxL.fillStyle = '#ffd84a'; ctxL.fillRect(x, base - h - 1, 1, 2); ctxL.fillRect(x - 1, base - h, 3, 1);
      if (lit) for (let k = 3; k < h; k += 3) {
        const half = 1 + (k * .55 | 0), px = x + ((R() * 2 - 1) * half | 0);
        ctxL.fillStyle = lights[R() * lights.length | 0]; ctxL.fillRect(px, base - h + k, 1, 1);
      }
    };
    // drzewa na ostatnich dwóch planach
    [[2, 14, 7], [3, 11, 9]].forEach(([l, n, hh]) => {
      const x = ctx[l], img = x.getImageData(0, 0, W, H);
      for (let i = 0; i < n; i++) {
        const px = 8 + (R() * (W - 16) | 0); let y = 0;
        for (y = 0; y < H; y++) if (img.data[(y * W + px) * 4 + 3] > 0) break;
        if (y < H - 6) tree(px, x, y + 1, hh + (R() * 6 | 0), l === 3);
      }
    });
    // domek z ciepłym oknem na planie 3
    const x3 = ctx[3], hx = (W * .18) | 0, hyImg = x3.getImageData(hx, 0, 1, H).data; let hy = 0;
    for (; hy < H; hy++) if (hyImg[hy * 4 + 3] > 0) break;
    x3.fillStyle = '#2b1a14'; x3.fillRect(hx - 8, hy - 10, 17, 11);
    for (let k = 0; k < 8; k++) {
      const y = hy - 11 - k, w = 19 - k * 2;
      x3.fillStyle = '#c0392b'; x3.fillRect(hx - 9 + k, y, w, 1);
      x3.fillStyle = '#f4f9ff'; if (w > 4) x3.fillRect(hx - 8 + k, y, w - 2, 1);
    }
    x3.fillStyle = '#ffd36b'; x3.fillRect(hx - 5, hy - 7, 4, 4); x3.fillRect(hx + 2, hy - 7, 3, 4);
    x3.fillStyle = '#3b2a20'; x3.fillRect(hx - 4, hy - 6, 1, 2); x3.fillRect(hx + 3, hy - 6, 1, 2);
    x3.fillStyle = '#9aa7b8'; x3.fillRect(hx + 4, hy - 20, 2, 5);
  }
  function parallax(mx, my) {
    [3, 8, 16, 28].forEach((k, i) => { document.querySelectorAll('#scene canvas')[i].style.transform = `translate(${-mx * k}px,${-my * k * .5}px)`; });
  }
  return { draw, parallax };
})();
