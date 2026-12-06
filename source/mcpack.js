const fs = require('fs'), path = require('path'), zlib = require('zlib');

const PACK = 'KOLOPA-UI', ID = 'file/' + PACK, REV = '5';

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * Math.max(0, Math.min(1, t))));

function loadThemes() {
  try {
    const src = fs.readFileSync(path.join(__dirname, 'renderer', 'art.js'), 'utf8');
    return new Function(src.split('const Art')[0] + '\nreturn THEMES;')();
  } catch {
    return { twilight: { sky: ['#1d0b45', '#6a2a8c', '#e04f86', '#ffb36b'], sun: ['#ffe9a8', .72, .56, 15], stars: .5,
      hills: ['#5b2a7e', '#3f1b62', '#2a1146', '#180a2b'], tree: '#1d0c33', accent: '#ff9f43', accent2: '#ff4d8d' } };
  }
}

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = b => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4), c = Buffer.alloc(4), td = Buffer.concat([Buffer.from(t), d]); l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, c]); };

class Img {
  constructor(w, h) { this.w = w; this.h = h; this.d = Buffer.alloc(w * h * 4); }
  px(x, y, [r, g, b], a = 255) {
    x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const i = (y * this.w + x) * 4, d = this.d, sa = Math.min(1, a / 255), da = d[i + 3] / 255, oa = sa + da * (1 - sa);
    d[i] = (r * sa + d[i] * da * (1 - sa)) / oa; d[i + 1] = (g * sa + d[i + 1] * da * (1 - sa)) / oa;
    d[i + 2] = (b * sa + d[i + 2] * da * (1 - sa)) / oa; d[i + 3] = oa * 255;
  }
  get(x, y) { const i = (y * this.w + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]]; }
  rect(x, y, w, h, c, a) { for (let j = Math.max(0, y | 0); j < Math.min(this.h, y + h); j++) for (let i = Math.max(0, x | 0); i < Math.min(this.w, x + w); i++) this.px(i, j, c, a); }
  png() {
    const raw = Buffer.alloc((this.w * 4 + 1) * this.h);
    for (let y = 0; y < this.h; y++) this.d.copy(raw, y * (this.w * 4 + 1) + 1, y * this.w * 4, (y + 1) * this.w * 4);
    const ih = Buffer.alloc(13); ih.writeUInt32BE(this.w); ih.writeUInt32BE(this.h, 4); ih[8] = 8; ih[9] = 6;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
  }
}

function decodePng(buf) {
  let i = 8, w = 0, h = 0, type = 6; const ids = [];
  while (i < buf.length) {
    const len = buf.readUInt32BE(i), t = buf.toString('ascii', i + 4, i + 8);
    if (t === 'IHDR') { w = buf.readUInt32BE(i + 8); h = buf.readUInt32BE(i + 12); type = buf[i + 17]; }
    else if (t === 'IDAT') ids.push(buf.slice(i + 8, i + 8 + len));
    i += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(ids)), stride = w * bpp, out = new Img(w, h), prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = Buffer.from(raw.slice(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? line[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      line[x] = (line[x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]) & 255;
    }
    for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; out.d[o] = line[x * bpp]; out.d[o + 1] = line[x * bpp + 1]; out.d[o + 2] = line[x * bpp + 2]; out.d[o + 3] = bpp === 4 ? line[x * bpp + 3] : 255; }
    line.copy(prev);
  }
  return out;
}

function resize(src, W, H) {
  const out = new Img(W, H), sx = src.w / W, sy = src.h / H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let j = Math.floor(y * sy); j < Math.max(Math.floor(y * sy) + 1, Math.floor((y + 1) * sy)); j++)
      for (let i = Math.floor(x * sx); i < Math.max(Math.floor(x * sx) + 1, Math.floor((x + 1) * sx)); i++) {
        const [pr, pg, pb, pa] = src.get(Math.min(src.w - 1, i), Math.min(src.h - 1, j)); r += pr * pa; g += pg * pa; b += pb * pa; a += pa; n++;
      }
    const o = (y * W + x) * 4; if (a) { out.d[o] = r / a; out.d[o + 1] = g / a; out.d[o + 2] = b / a; out.d[o + 3] = a / n; }
  }
  return out;
}

function rrCover(x, y, w, h, r) {
  let n = 0;
  for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
    const px = x + (sx + .5) / 4, py = y + (sy + .5) / 4;
    const dx = Math.max(r - px, px - (w - r), 0), dy = Math.max(r - py, py - (h - r), 0);
    if (px >= 0 && py >= 0 && px <= w && py <= h && dx * dx + dy * dy <= r * r) n++;
  }
  return n / 16;
}

function panel(w, h, { r, fill, fillA = 255, border, borderA = 0, bw = 1 }) {
  const img = new Img(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const outer = rrCover(x, y, w, h, r), inner = border ? rrCover(x - bw, y - bw, w - 2 * bw, h - 2 * bw, Math.max(0, r - bw)) : outer;
    if (!outer) continue;
    const c = typeof fill === 'function' ? fill(x / (w - 1), y / (h - 1)) : fill;
    if (border && outer - inner > 0) img.px(x, y, border, (outer - inner) * borderA);
    if (inner) img.px(x, y, c, inner * fillA);
  }
  return img;
}

function scene(T, withSun) {
  const W = 320, H = 180, img = new Img(W, H);
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const stop = (st, t) => { const p = t * (st.length - 1), i = Math.min(st.length - 2, p | 0); return mix(hex(st[i]), hex(st[i + 1]), p - i); };
  const R = rng(11), bands = 16;
  for (let i = 0; i < bands; i++) img.rect(0, Math.round(i * H / bands), W, Math.ceil(H / bands) + 1, stop(T.sky, i / (bands - 1)));
  for (let i = 0; i < T.stars * 90; i++) { const a = .25 + R() * .6; img.px(R() * W | 0, R() * H * .6 | 0, [255, 255, 255], a * 255); }
  const [sc, sx, sy, sr] = T.sun, cx = sx * W | 0, cy = sy * H | 0;
  if (withSun) {
    for (let r = sr * 3; r > sr; r -= 3) for (let y = -r; y <= r; y++) { const w = Math.sqrt(r * r - y * y) | 0; img.rect(cx - w, cy + y, w * 2, 1, hex(sc), 0x14); }
    for (let y = -sr; y <= sr; y++) { const w = Math.sqrt(sr * sr - y * y) | 0; img.rect(cx - w, cy + y, w * 2, 1, hex(sc)); }
  }
  const cfg = [[.52, 26, .7], [.62, 22, 1.1], [.74, 18, 1.6], [.86, 12, 2.2]];
  T.hills.forEach((col, l) => {
    const [base, amp, f] = cfg[l], ph = R() * 9, ph2 = R() * 9, C = hex(col);
    for (let px = 0; px < W; px++) {
      const y = Math.round(H * base + Math.sin(px / 38 * f + ph) * amp * .6 + Math.sin(px / 13 * f + ph2) * amp * .25 + Math.sin(px / 90 + l) * amp * .5);
      img.rect(px, y, 1, H - y, C);
      img.px(px, y, mix(C, [255, 255, 255], .14));
      if (l >= 2 && R() < .035) {
        const h = 7 + R() * 8 | 0;
        for (let k = 0; k < h; k++) img.rect(px - (k / 3 | 0), y - h + k, 1 + 2 * (k / 3 | 0), 1, hex(T.tree));
        img.rect(px, y, 1, 2, hex(T.tree));
      }
    }
  });
  const ov = [11, 8, 22];
  for (let y = 0; y < H; y++) { const t = y / H, a = t < .3 ? 0x88 * (1 - t / .3) : 0xcc * (t - .3) / .7; img.rect(0, y, W, 1, ov, a); }
  return img;
}

function face(src, mirror, S = 1024) {
  const img = new Img(S, S), sh = Math.round(S * src.h / src.w), oy = Math.round(S / 2 - sh / 2 + S * .09);
  const top = src.get(0, 0), bot = src.get(0, src.h - 1);
  for (let y = 0; y < S; y++) {
    const v = (y - oy) / sh;
    for (let x = 0; x < S; x++) {
      let c;
      if (v < 0) c = top; else if (v >= 1) c = bot;
      else { const u = x / S, sxp = Math.min(src.w - 1, (mirror ? 1 - u : u) * src.w | 0); c = src.get(mirror ? Math.min(src.w - 1, sxp) : sxp, Math.min(src.h - 1, v * src.h | 0)); }
      const o = (y * S + x) * 4; img.d[o] = c[0]; img.d[o + 1] = c[1]; img.d[o + 2] = c[2]; img.d[o + 3] = 255;
    }
  }
  return img;
}
function cap(color, stars, S = 1024) {
  const img = new Img(S, S); img.rect(0, 0, S, S, color);
  let s = 77; const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < stars * 260; i++) { const z = r() < .15 ? 6 : 3; img.rect(r() * S | 0, r() * S | 0, z, z, [255, 255, 255], 60 + r() * 140); }
  return img;
}

function logo(iconPath) {
  const img = new Img(1024, 256);
  try { const ic = resize(decodePng(fs.readFileSync(iconPath)), 176, 176); for (let y = 0; y < 176; y++) for (let x = 0; x < 176; x++) { const [r, g, b, a] = ic.get(x, y); img.px(424 + x, y, [r, g, b], a); } } catch {}
  return img;
}

function nine(w, h, border) { return JSON.stringify({ gui: { scaling: { type: 'nine_slice', width: w, height: h, border } } }); }

function build(dir, iconPath, themeKey) {
  const THEMES = loadThemes(), T = THEMES[themeKey] || THEMES.twilight;
  const A1 = hex(T.accent), A2 = hex(T.accent2), ink = [13, 9, 25], deep = [7, 4, 15], white = [255, 255, 255], mute = [169, 162, 207], dark = [26, 11, 0];
  const grad = (u, v) => mix(A1, A2, (u + v * .35) / 1.35);
  const gradHi = (u, v) => mix(mix(A1, white, .12), mix(A2, white, .12), (u + v * .35) / 1.35);

  fs.rmSync(dir, { recursive: true, force: true });
  const put = (rel, data) => { const f = path.join(dir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
  const tex = (rel, img, meta) => { put('assets/minecraft/textures/' + rel, img.png()); if (meta) put('assets/minecraft/textures/' + rel + '.mcmeta', meta); };

  put('pack.mcmeta', JSON.stringify({ pack: {
    pack_format: 15, supported_formats: { min_inclusive: 15, max_inclusive: 999 }, min_format: 15, max_format: 999,
    description: '§6KOLOPA §dLAUNCHER§r – wygląd launchera w grze'
  } }, null, 2));
  try { if (iconPath && fs.existsSync(iconPath)) put('pack.png', fs.readFileSync(iconPath)); } catch {}

  tex('gui/title/minecraft.png', logo(iconPath));
  tex('gui/title/edition.png', new Img(128, 16));
  const withSun = scene(T, true), noSun = scene(T, false);
  [[withSun, false], [noSun, true], [noSun, false], [noSun, true]].forEach(([s, m], i) => tex(`gui/title/background/panorama_${i}.png`, face(s, m)));
  tex('gui/title/background/panorama_4.png', cap(withSun.get(0, 0), T.stars));
  tex('gui/title/background/panorama_5.png', cap(withSun.get(0, withSun.h - 1), 0));
  const overlay = new Img(16, 128);
  for (let y = 0; y < 128; y++) { const t = y / 127; overlay.rect(0, y, 16, 1, [11, 8, 22], t < .3 ? 0x60 * (1 - t / .3) : 0x90 * (t - .3) / .7); }
  tex('gui/title/background/panorama_overlay.png', overlay);

  const W = 'gui/sprites/widget/', R = 5;
  const glass = { r: R, fill: [38, 33, 54], fillA: 200, border: white, borderA: 38 };
  const btnMeta = nine(200, 20, 6);
  tex(W + 'button.png', panel(200, 20, glass), btnMeta);
  tex(W + 'button_highlighted.png', panel(200, 20, { r: R, fill: grad, border: mix(A1, white, .35), borderA: 120 }), btnMeta);
  tex(W + 'button_disabled.png', panel(200, 20, { r: R, fill: ink, fillA: 120, border: white, borderA: 16 }), btnMeta);

  const track = hi => panel(200, 20, { r: R, fill: deep, fillA: 225, border: hi ? A1 : white, borderA: hi ? 210 : 38 });
  tex(W + 'slider.png', track(false), btnMeta);
  tex(W + 'slider_highlighted.png', track(true), btnMeta);
  tex(W + 'slider_handle.png', panel(8, 20, { r: 3, fill: mute }), nine(8, 20, 4));
  tex(W + 'slider_handle_highlighted.png', panel(8, 20, { r: 3, fill: grad }), nine(8, 20, 4));
  tex(W + 'text_field.png', track(false), btnMeta);
  tex(W + 'text_field_highlighted.png', track(true), btnMeta);

  const check = (img, col) => { [[4, 8], [5, 9], [6, 10], [7, 11], [8, 10], [9, 9], [10, 8], [11, 7], [12, 6]].forEach(([x, y]) => img.rect(x, y, 1, 2, col)); return img; };
  tex(W + 'checkbox.png', panel(17, 17, { r: 4, fill: deep, fillA: 225, border: white, borderA: 38 }));
  tex(W + 'checkbox_highlighted.png', panel(17, 17, { r: 4, fill: deep, fillA: 225, border: A1, borderA: 220 }));
  tex(W + 'checkbox_selected.png', check(panel(17, 17, { r: 4, fill: grad }), dark));
  tex(W + 'checkbox_selected_highlighted.png', check(panel(17, 17, { r: 4, fill: gradHi, border: white, borderA: 120 }), dark));

  tex(W + 'scroller.png', panel(6, 32, { r: 3, fill: white, fillA: 80 }), nine(6, 32, 3));
  tex(W + 'scroller_background.png', panel(6, 32, { r: 3, fill: white, fillA: 14 }), nine(6, 32, 3));

  const tab = (sel, hi) => { const img = panel(130, 24, { r: 5, fill: white, fillA: hi ? 26 : sel ? 14 : 0 }); if (sel) for (let x = 3; x < 127; x++) img.rect(x, 21, 1, 3, mix(A1, A2, x / 130)); return img; };
  const tabMeta = nine(130, 24, { left: 6, top: 6, right: 6, bottom: 4 });
  tex(W + 'tab.png', tab(false, false), tabMeta);
  tex(W + 'tab_highlighted.png', tab(false, true), tabMeta);
  tex(W + 'tab_selected.png', tab(true, false), tabMeta);
  tex(W + 'tab_selected_highlighted.png', tab(true, true), tabMeta);

  const flat = (c, a, s = 16) => { const img = new Img(s, s); img.rect(0, 0, s, s, c, a); return img; };
  tex('gui/menu_background.png', flat(ink, 184));
  tex('gui/menu_list_background.png', flat(ink, 70));
  tex('gui/inworld_menu_background.png', flat(ink, 150));
  tex('gui/inworld_menu_list_background.png', flat(ink, 60));
  tex('gui/options_background.png', flat([52, 36, 100], 255));
  tex('gui/light_dirt_background.png', flat([60, 42, 112], 255));
  const sep = top => { const img = new Img(32, 2); img.rect(0, top ? 0 : 1, 32, 1, white, 31); img.rect(0, top ? 1 : 0, 32, 1, [0, 0, 0], 50); return img; };
  tex('gui/header_separator.png', sep(true));
  tex('gui/footer_separator.png', sep(false));
  tex('gui/inworld_header_separator.png', sep(true));
  tex('gui/inworld_footer_separator.png', sep(false));

  try {
    put('assets/minecraft/font/manrope.ttf', fs.readFileSync(path.join(__dirname, 'assets', 'manrope.ttf')));
    put('assets/minecraft/font/default.json', JSON.stringify({ providers: [
      { type: 'reference', id: 'minecraft:include/space' },
      { type: 'ttf', file: 'minecraft:manrope.ttf', size: 10, oversample: 4, shift: [0, 0.5] },
      { type: 'reference', id: 'minecraft:include/default' },
      { type: 'reference', id: 'minecraft:include/unifont' }
    ] }, null, 2));
  } catch {}

  put('assets/minecraft/texts/splashes.txt', '');
  put('.rev', REV + '-' + themeKey);
}

const listRe = key => new RegExp('^' + key + ':(.*)$');
function editList(lines, key, fn) {
  const i = lines.findIndex(l => listRe(key).test(l));
  let arr = [];
  if (i >= 0) try { arr = JSON.parse(lines[i].match(listRe(key))[1]); } catch { arr = []; }
  const out = fn(arr.filter(x => x !== ID));
  const line = `${key}:${JSON.stringify(out)}`;
  if (i >= 0) lines[i] = line; else lines.push(line);
}

function apply(root, on, iconPath, theme = 'twilight') {
  const dir = path.join(root, 'resourcepacks', PACK), file = path.join(root, 'options.txt');
  if (on) {
    let rev = ''; try { rev = fs.readFileSync(path.join(dir, '.rev'), 'utf8'); } catch {}
    if (rev !== REV + '-' + theme) build(dir, iconPath, theme);
  }
  let lines = [];
  try { lines = fs.readFileSync(file, 'utf8').split(/\r?\n/); }
  catch { if (!on) return; }
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  if (!on && !lines.some(l => l.includes(ID))) return;
  editList(lines, 'resourcePacks', a => on ? [...(a.length ? a : ['vanilla']), ID] : a);
  editList(lines, 'incompatibleResourcePacks', a => on ? [...a, ID] : a);
  fs.writeFileSync(file, lines.join('\n') + '\n');
}

module.exports = { apply, build, PACK };
