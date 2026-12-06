const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
const { Client, Authenticator } = require('minecraft-launcher-core');
const { Auth } = require('msmc');
const AdmZip = require('adm-zip'), tar = require('tar');

const LOC = path.join(app.getPath('userData'), 'location.json');
let ROOT = null, CFG = null;
try { ROOT = JSON.parse(fs.readFileSync(LOC, 'utf8')).root; if (!fs.existsSync(ROOT)) ROOT = null; } catch {}
if (ROOT) CFG = path.join(ROOT, 'launcher.json');
const randomRoot = () => path.join(app.getPath('appData'), '.kolopa-' + Math.random().toString(36).slice(2, 8));
const MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const DEFAULTS = {
  accounts: [], activeId: null, wardrobe: [],
  servers: [{ name: 'Hypixel', host: 'mc.hypixel.net' }],
  stats: { minutes: 0, launches: 0 }, forge: [],
  settings: { ram: 4, version: '', jvmArgs: '', width: 1280, height: 720, fullscreen: false,
              autoJava: true, javaPath: '', hideOnLaunch: true, theme: 'kolopa', boostFps: false, xmas26: true, embers: true, mcDesign: true,
              kolopaClient: true, fxOn: true, fx: { fullbright: false, sprint: true, tooltips: true, noBob: false, fov: 90, render: 12 } }
};
let win, cfg = JSON.parse(JSON.stringify(DEFAULTS)), MAN = null, running = false;

const UA = { 'User-Agent': 'KolopaLauncher/1.0 (pl.kolopa.launcher)' };
const getJson = async u => (await fetch(u, { headers: UA })).json();
function load() {
  try { const c = JSON.parse(fs.readFileSync(CFG, 'utf8'));
    c.accounts = (c.accounts || []).filter(a => a.id !== 'off-undefined' || (a.id = 'off-' + a.name.toLowerCase()));
    c.accounts = c.accounts.filter((a, i, l) => l.findIndex(b => b.id === a.id) === i);
    cfg = { ...cfg, ...c, settings: { ...DEFAULTS.settings, ...c.settings }, stats: { ...DEFAULTS.stats, ...c.stats } };
    cfg.settings.fx = { ...DEFAULTS.settings.fx, ...cfg.settings.fx };
    if (!c.v117) { cfg.settings.mcDesign = true; cfg.v117 = true; } } catch {}
}
const save = () => { fs.mkdirSync(ROOT, { recursive: true }); fs.writeFileSync(CFG, JSON.stringify(cfg, null, 2)); };
const publicState = () => ({
  accounts: cfg.accounts.map(({ id, type, name, skinId, added, lastUsed }) => ({ id, type, name, skinId, added, lastUsed })),
  wardrobe: cfg.wardrobe || [], forge: cfg.forge || [],
  activeId: cfg.activeId, settings: cfg.settings, servers: cfg.servers, stats: cfg.stats,
  sysRam: Math.min(32, Math.floor(os.totalmem() / 2 ** 30))
});
app.whenReady().then(() => {
  const { session } = require('electron');
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube-nocookie.com/*'] }, (d, cb) => {
    if (d.resourceType === 'subFrame') d.requestHeaders['Referer'] = 'https://kolopa-launcher.app/';
    cb({ requestHeaders: d.requestHeaders });
  });
});
const boost = require('./boost');
ipcMain.handle('boost-check', async () => { try { return await boost.plan(require('electron')); } catch (e) { return { error: e.message }; } });
ipcMain.handle('music-search', async (_, q) => {
  q = String(q || '').trim().slice(0, 80);
  const url = q ? `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=25` : 'https://api.deezer.com/chart/0/tracks?limit=25';
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(10000) });
    if (!r.ok) return [];
    const j = await r.json();
    return (j.data || []).filter(x => x.preview).map(x => ({ id: x.id, name: x.title, artist: x.artist?.name || '', url: x.preview }));
  } catch { return []; }
});
const send = (ch, d) => win && !win.isDestroyed() && win.webContents.send(ch, d);

function createWindow() {
  win = new BrowserWindow({
    width: Math.min(1640, require('electron').screen.getPrimaryDisplay().workAreaSize.width), height: Math.min(940, require('electron').screen.getPrimaryDisplay().workAreaSize.height), minWidth: 1180, minHeight: 740, frame: false, show: false, icon: path.join(__dirname, 'renderer', 'img', 'icon.png'), backgroundColor: '#0b0816',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-frame-navigate', e => { try { const u = new URL(e.url); if (u.protocol !== 'file:' && !/(^|\.)youtube-nocookie\.com$/.test(u.hostname)) e.preventDefault(); else if (u.pathname.startsWith('/watch')) e.preventDefault(); } catch {} });
  const zoom = () => { if (!win || win.isDestroyed()) return; const [w, h] = win.getContentSize(); win.webContents.setZoomFactor(Math.max(1, Math.min(w / 1440, h / 880, 1.4))); };
  win.on('resize', zoom); win.webContents.on('did-finish-load', zoom);
  win.loadFile('renderer/index.html');
  win.once('ready-to-show', () => win.show());
}
let setupWin = null, pendingRoot = randomRoot();
function createSetup() {
  setupWin = new BrowserWindow({ width: 760, height: 520, resizable: false, frame: false, show: false, backgroundColor: '#0b0816',
    icon: path.join(__dirname, 'renderer', 'img', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false } });
  setupWin.loadFile(path.join(__dirname, 'renderer', 'setup.html'));
  setupWin.once('ready-to-show', () => setupWin.show());
  win = setupWin;
}
const rpc = require('./rpc'), updater = require('./updater'), mcpack = require('./mcpack'), packimport = require('./packimport'), clientfx = require('./clientfx');
const T0 = Date.now();
function presenceMenu() {
  const a = cfg.accounts.find(x => x.id === cfg.activeId);
  rpc.setPresence({ details: 'Main menu', state: a ? `Nick: ${a.name}` : 'Brak konta', start: T0, version: app.getVersion() });
}
function presenceGame(ver, nick) {
  rpc.setPresence({ details: `Minecraft ${ver}`, state: `Nick: ${nick}`, start: Date.now(), version: app.getVersion() });
}
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
app.whenReady().then(() => {
  if (ROOT) { load(); createWindow(); } else createSetup();
  rpc.start(); presenceMenu();
  updater.start(m => send('log', m));
});
ipcMain.handle('setup-info', () => ({ root: pendingRoot, version: app.getVersion() }));
ipcMain.handle('setup-pick', async () => {
  const r = await dialog.showOpenDialog(setupWin, { title: 'Folder danych KOLOPA', properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled) return pendingRoot;
  pendingRoot = path.join(r.filePaths[0], path.basename(pendingRoot)); return pendingRoot;
});
ipcMain.handle('setup-run', async (_, opts) => {
  try {
    ROOT = pendingRoot; CFG = path.join(ROOT, 'launcher.json');
    const steps = [['Tworzenie folderów', async () => { for (const d of ['versions', 'mods', 'resourcepacks', 'saves', 'screenshots', 'runtime', 'installers']) fs.mkdirSync(path.join(ROOT, d), { recursive: true }); }],
      ['Zapisywanie konfiguracji', async () => { load(); save(); }]];
    if (opts.java) steps.push(['Pobieranie Javy 21 (moduł gry)', () => ensureJava(21)]);
    if (opts.java8) steps.push(['Pobieranie Javy 8 (stare wersje)', () => ensureJava(8)]);
    if (opts.manifest) steps.push(['Pobieranie listy wersji', async () => { const j = await getJson(MANIFEST); fs.writeFileSync(path.join(ROOT, 'versions', 'manifest.json'), JSON.stringify(j)); }]);
    for (let i = 0; i < steps.length; i++) { send('setup-step', { i, n: steps.length, label: steps[i][0] }); await steps[i][1](); }
    fs.mkdirSync(path.dirname(LOC), { recursive: true }); fs.writeFileSync(LOC, JSON.stringify({ root: ROOT }));
    return { ok: true };
  } catch (e) { ROOT = null; return { error: e.message }; }
});
ipcMain.on('setup-finish', () => { createWindow(); const s = setupWin; setupWin = null; s?.close(); });
app.on('window-all-closed', () => app.quit());

/* ---------- podstawowe ---------- */
ipcMain.handle('state', () => publicState());
ipcMain.handle('save-settings', (_, s) => { cfg.settings = { ...cfg.settings, ...s }; save(); return publicState(); });
ipcMain.handle('save-servers', (_, l) => { cfg.servers = l.slice(0, 30); save(); return publicState(); });
ipcMain.handle('set-active', (_, id) => {
  const a = cfg.accounts.find(x => x.id === id); if (!a) return publicState();
  cfg.activeId = id; a.lastUsed = Date.now(); save(); if (!running) presenceMenu(); return publicState();
});
ipcMain.handle('save-wardrobe', (_, list) => {
  cfg.wardrobe = (Array.isArray(list) ? list : []).slice(0, 40)
    .filter(w => w && typeof w.data === 'string' && w.data.startsWith('data:image/png;base64,') && w.data.length < 2e6)
    .map(w => ({ id: String(w.id), name: String(w.name || 'Skin').slice(0, 24), data: w.data, model: w.model === 'slim' ? 'slim' : 'default' }));
  save(); return publicState();
});
ipcMain.handle('set-account-skin', (_, skinId) => {
  const a = cfg.accounts.find(x => x.id === cfg.activeId); if (a) { a.skinId = skinId || null; save(); }
  return publicState();
});
ipcMain.handle('remove-account', (_, id) => {
  cfg.accounts = cfg.accounts.filter(a => a.id !== id);
  if (cfg.activeId === id) cfg.activeId = cfg.accounts[0]?.id || null;
  save(); return publicState();
});
ipcMain.handle('open-folder', (_, sub) => {
  if (!['', 'mods', 'resourcepacks', 'saves', 'screenshots'].includes(sub)) return;
  const p = path.join(ROOT, sub); fs.mkdirSync(p, { recursive: true }); shell.openPath(p);
});
ipcMain.on('win', (e, a) => {
  const w = BrowserWindow.fromWebContents(e.sender); if (!w) return;
  if (a === 'min') w.minimize();
  else if (a === 'max') w.isMaximized() ? w.unmaximize() : w.maximize();
  else if (a === 'close') w.close();
});

/* ---------- wersje ---------- */
async function manifest() { return MAN || (MAN = await getJson(MANIFEST)); }
ipcMain.handle('versions', async () => {
  try { return { versions: (await manifest()).versions.map(v => ({ id: v.id, type: v.type })) }; }
  catch { return { error: 'Brak połączenia z serwerami Mojang.' }; }
});
function dirSize(p) {
  let n = 0;
  for (const f of fs.readdirSync(p, { withFileTypes: true })) {
    const q = path.join(p, f.name); n += f.isDirectory() ? dirSize(q) : fs.statSync(q).size;
  }
  return n;
}
const vjson = id => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'versions', id, id + '.json'), 'utf8')); } catch { return null; } };
ipcMain.handle('installed', () => {
  const vd = path.join(ROOT, 'versions');
  if (!fs.existsSync(vd)) return [];
  return fs.readdirSync(vd).filter(id => vjson(id)).map(id => {
    const j = vjson(id);
    return { id, type: j.type || 'release', base: j.inheritsFrom || null,
             size: dirSize(path.join(vd, id)), mtime: fs.statSync(path.join(vd, id)).mtimeMs };
  }).sort((a, b) => b.mtime - a.mtime);
});
ipcMain.handle('delete-version', (_, id) => {
  if (!/^[\w.+\- ]+$/.test(id)) return false;
  fs.rmSync(path.join(ROOT, 'versions', id), { recursive: true, force: true }); return true;
});

/* ---------- skin, serwery, newsy ---------- */
ipcMain.handle('skin', async (_, name) => {
  try {
    const r = await fetch('https://mc-heads.net/skin/' + encodeURIComponent(name));
    return 'data:image/png;base64,' + Buffer.from(await r.arrayBuffer()).toString('base64');
  } catch { return null; }
});
ipcMain.handle('pick-skin', async () => {
  const r = await dialog.showOpenDialog(win, { filters: [{ name: 'Skin PNG', extensions: ['png'] }], properties: ['openFile'] });
  return r.canceled ? null : 'data:image/png;base64,' + fs.readFileSync(r.filePaths[0]).toString('base64');
});
ipcMain.handle('ping', async (_, host) => {
  try {
    const j = await getJson('https://api.mcsrvstat.us/3/' + encodeURIComponent(host));
    return { online: !!j.online, players: j.players, version: j.version, motd: j.motd?.clean?.join(' ') || '', icon: j.icon || null };
  } catch { return { online: false }; }
});
ipcMain.handle('news', async () => {
  try {
    const j = await getJson('https://launchercontent.mojang.com/v2/javaPatchNotes.json');
    return j.entries.slice(0, 12).map(e => ({ title: e.title, version: e.version, type: e.type, text: e.shortText,
      img: e.image?.url ? 'https://launchercontent.mojang.com' + e.image.url : null }));
  } catch { return []; }
});

/* ---------- konta ---------- */
ipcMain.handle('add-offline', async (_, name) => {
  if (!/^\w{3,16}$/.test(name)) return { error: 'Nick: 3–16 znaków, litery, cyfry i _.' };
  const id = 'off-' + name.toLowerCase();
  const prev = cfg.accounts.find(a => a.id === id);
  const acc = { id, type: 'offline', name, skinId: prev?.skinId || null, added: prev?.added || Date.now(), lastUsed: Date.now() };
  cfg.accounts = cfg.accounts.filter(a => a.id !== acc.id).concat(acc); cfg.activeId = acc.id; save(); if (!running) presenceMenu();
  return { state: publicState() };
});
ipcMain.handle('login-ms', async () => {
  try {
    const xbox = await new Auth('select_account').launch('electron');
    const mc = await xbox.getMinecraft();
    const prev = cfg.accounts.find(a => a.id === 'ms-' + mc.profile.id);
    const acc = { id: 'ms-' + mc.profile.id, type: 'microsoft', name: mc.profile.name, refresh: xbox.save(),
                  skinId: prev?.skinId || null, added: prev?.added || Date.now(), lastUsed: Date.now() };
    cfg.accounts = cfg.accounts.filter(a => a.id !== acc.id).concat(acc); cfg.activeId = acc.id; save(); if (!running) presenceMenu();
    return { state: publicState() };
  } catch { return { error: 'Logowanie przerwane lub konto nie posiada Minecrafta Java.' }; }
});

/* ---------- automatyczna Java (Adoptium) ---------- */
function findJava(dir) {
  const exe = process.platform === 'win32' ? 'javaw.exe' : 'java';
  const walk = (d, depth) => {
    if (depth > 5 || !fs.existsSync(d)) return null;
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) { if (f.name === 'bin' && fs.existsSync(path.join(p, exe))) return path.join(p, exe);
        const r = walk(p, depth + 1); if (r) return r; }
    }
    return null;
  };
  return walk(dir, 0);
}
async function ensureJava(major) {
  const dir = path.join(ROOT, 'runtime', 'java-' + major);
  const found = findJava(dir); if (found) return found;
  const osn = { win32: 'windows', darwin: 'mac', linux: 'linux' }[process.platform];
  const arch = process.arch === 'arm64' ? 'aarch64' : 'x64';
  send('log', `Pobieram Javę ${major} (jednorazowo)…`);
  const res = await fetch(`https://api.adoptium.net/v3/binary/latest/${major}/ga/${osn}/${arch}/jre/hotspot/normal/eclipse`);
  if (!res.ok) throw new Error('Nie udało się pobrać Javy ' + major);
  const total = +res.headers.get('content-length') || 0, chunks = []; let got = 0;
  for await (const c of res.body) {
    chunks.push(c); got += c.length;
    if (total) send('progress', { pct: Math.round(got / total * 100), label: 'Java ' + major });
  }
  const buf = Buffer.concat(chunks); fs.mkdirSync(dir, { recursive: true });
  send('log', 'Rozpakowuję Javę…');
  if (osn === 'windows') new AdmZip(buf).extractAllTo(dir, true);
  else { const f = path.join(dir, 'jre.tar.gz'); fs.writeFileSync(f, buf); await tar.x({ file: f, cwd: dir }); fs.rmSync(f); }
  const j = findJava(dir); if (!j) throw new Error('Nie znaleziono Javy po rozpakowaniu.');
  return j;
}
async function javaMajor(id) {
  let j = vjson(id);
  if (j && !j.javaVersion && j.inheritsFrom) j = vjson(j.inheritsFrom) || j;
  if (j?.javaVersion) return j.javaVersion.majorVersion;
  try { const e = (await manifest()).versions.find(v => v.id === (j?.inheritsFrom || id));
        if (e) return (await getJson(e.url)).javaVersion?.majorVersion || 8; } catch {}
  return 17;
}

/* ---------- loadery ---------- */
const LOADER_META = {
  fabric: 'https://meta.fabricmc.net/v2/versions',
  quilt: 'https://meta.quiltmc.org/v3/versions'
};
/* ---------- źródła wersji loaderów (z cache) ---------- */
const FORGE_MIN = '1.7.10';   // najstarszy MC pokazywany dla Forge – zmień wg uznania
const FORGE_META = 'https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml';
const NEO_API = 'https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforge';
const CACHE = {};
const cached = async (k, fn) => CACHE[k] || (CACHE[k] = await fn());
const verCmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
const forgeAll = () => cached('forge', async () => {
  const res = await fetch(FORGE_META, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error('Forge metadata HTTP ' + res.status);
  const map = {};
  for (const m of (await res.text()).matchAll(/<version>([^<]+)<\/version>/g)) {
    const v = m[1], i = v.indexOf('-'); if (i < 1) continue;
    (map[v.slice(0, i)] ||= []).push(v.slice(i + 1));
  }
  if (!Object.keys(map).length) throw new Error('Forge metadata pusta');
  return map;
});
const neoAll = () => cached('neo', async () => (await getJson(NEO_API)).versions || []);
const neoPrefix = mc => /^1\./.test(mc) ? mc.slice(2) + (mc.split('.').length === 2 ? '.0' : '') + '.' : mc + '.';
const relIds = async () => (await manifest()).versions.filter(v => v.type === 'release').map(v => v.id);

const forgeUrl = (mc, lv) => `https://maven.minecraftforge.net/net/minecraftforge/forge/${mc}-${lv}/forge-${mc}-${lv}-installer.jar`;
const hasInstaller = async (mc, lv) => {
  try { return (await fetch(forgeUrl(mc, lv), { method: 'HEAD', headers: UA, signal: AbortSignal.timeout(8000) })).ok; } catch { return false; }
};
const validJar = f => {
  try { const fd = fs.openSync(f, 'r'), b = Buffer.alloc(2); fs.readSync(fd, b, 0, 2, 0); fs.closeSync(fd); return b[0] === 0x50 && b[1] === 0x4b; } catch { return false; }
};
const safeId = v => /^[\w.+\-]+$/.test(v);
ipcMain.handle('loader-mc', async (_, loader) => {
  try {
    const rel = await relIds();
    if (LOADER_META[loader]) {
      const g = await cached('game-' + loader, () => getJson(`${LOADER_META[loader]}/game`));
      const ok = new Set(g.filter(x => x.stable !== false).map(x => x.version));
      return { versions: rel.filter(id => ok.has(id)) };
    }
    if (loader === 'forge') {
      const ok = new Set(Object.keys(await forgeAll()).filter(k => verCmp(k, FORGE_MIN) >= 0));
      return { versions: rel.filter(id => ok.has(id)) };
    }
    if (loader === 'neoforge') {
      const l = await neoAll();
      return { versions: rel.filter(id => l.some(v => v.startsWith(neoPrefix(id)))) };
    }
  } catch (e) { console.error('[loader-mc]', e); return { error: 'Brak połączenia z serwerem loadera.' }; }
  return { error: 'Nieznany loader.' };
});
ipcMain.handle('loader-versions', async (_, loader, mc) => {
  if (!safeId(mc)) return { error: 'Zła wersja gry.' };
  try {
    if (LOADER_META[loader]) {
      const l = await getJson(`${LOADER_META[loader]}/loader/${mc}`);
      if (!Array.isArray(l) || !l.length) return { error: `${loader} nie wspiera wersji ${mc}.` };
      return { versions: l.slice(0, 30).map(x => ({ id: x.loader.version, stable: x.loader.stable !== false && !/beta|pre|rc/i.test(x.loader.version) })) };
    }
    if (loader === 'forge') {
      const all = [...((await forgeAll())[mc] || [])].reverse(), l = [];
      for (let i = 0; i < all.length && l.length < 15; i += 6) {
        const batch = all.slice(i, i + 6), ok = await Promise.all(batch.map(lv => hasInstaller(mc, lv)));
        batch.forEach((lv, k) => ok[k] && l.push(lv));
      }
      if (!l.length) return { error: `Forge nie ma dostępnego instalatora dla ${mc}.` };
      return { versions: l.map((id, i) => ({ id, stable: i === 0 })) };
    }
    if (loader === 'neoforge') {
      const pre = neoPrefix(mc), l = (await neoAll()).filter(v => v.startsWith(pre)).reverse();
      if (!l.length) return { error: `NeoForge nie wspiera wersji ${mc}.` };
      return { versions: l.slice(0, 30).map(id => ({ id, stable: !/beta|alpha/.test(id) })) };
    }
  } catch (e) { console.error('[loader-versions]', e); return { error: 'Brak połączenia z serwerem loadera.' }; }
  return { error: 'Nieznany loader.' };
});
async function download(url, file, label) {
  const res = await fetch(url, { headers: UA }); if (!res.ok) throw new Error('Pobieranie nie powiodło się (' + res.status + ')');
  const total = +res.headers.get('content-length') || 0, chunks = []; let got = 0;
  for await (const c of res.body) { chunks.push(c); got += c.length; if (total) send('progress', { pct: Math.round(got / total * 100), label }); }
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.concat(chunks));
}
ipcMain.handle('install-loader', async (_, loader, mc, lv) => {
  if (!safeId(mc) || !safeId(lv)) return { error: 'Zła wersja.' };
  try {
    if (LOADER_META[loader]) {
      const prof = await getJson(`${LOADER_META[loader]}/loader/${mc}/${lv}/profile/json`);
      if (!prof?.id) throw new Error('Brak profilu loadera.');
      const dir = path.join(ROOT, 'versions', prof.id); fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, prof.id + '.json'), JSON.stringify(prof, null, 2));
      cfg.settings.version = prof.id; save(); return { id: prof.id, state: publicState() };
    }
    const id = `${loader}-${mc}-${lv}`;
    const url = loader === 'forge'
      ? forgeUrl(mc, lv)
      : `https://maven.neoforged.net/releases/net/neoforged/neoforge/${lv}/neoforge-${lv}-installer.jar`;
    const file = path.join(ROOT, 'installers', id + '.jar');
    if (!fs.existsSync(file) || !validJar(file)) {
      send('log', `Pobieram instalator ${loader} ${lv}…`); await download(url, file, loader + ' ' + lv);
      if (!validJar(file)) { fs.rmSync(file, { force: true }); throw new Error('Serwer nie zwrócił poprawnego instalatora. Wybierz inną wersję.'); }
    }
    cfg.forge = (cfg.forge || []).filter(f => f.id !== id).concat({ id, loader, mc, lv, file });
    cfg.settings.version = id; save(); return { id, state: publicState() };
  } catch (e) { return { error: e.message }; }
});
ipcMain.handle('remove-forge', (_, id) => {
  const f = (cfg.forge || []).find(x => x.id === id); if (f) fs.rmSync(f.file, { force: true });
  cfg.forge = (cfg.forge || []).filter(x => x.id !== id); save(); return publicState();
});

/* ---------- funkcje klienta: światy i serwery ---------- */
ipcMain.handle('worlds', () => clientfx.worlds(ROOT));
ipcMain.handle('world-backup', (_, name) => { try { return { file: clientfx.backup(ROOT, name) }; } catch (e) { return { error: e.message }; } });
ipcMain.handle('sync-servers', () => { try { return { n: clientfx.syncServers(ROOT, cfg.servers || []) }; } catch (e) { return { error: e.message }; } });

/* ---------- Discord + wgrywanie paczek ---------- */
const DISCORD_URL = 'https://discord.gg/j9RE2GXeh5';
// API peleryn/kosmetyków KOLOPA – adres przekazywany grze (dla moda) jako -Dkolopa.api
const KOLOPA_API = 'http://de3.bot-hosting.cloud:25882';
ipcMain.handle('open-discord', () => shell.openExternal(DISCORD_URL));
ipcMain.handle('pack-import', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Wgraj paczkę', properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Paczki i mody (.zip, .mrpack, .jar)', extensions: ['zip', 'mrpack', 'jar'] }] });
  if (r.canceled || !r.filePaths.length) return { canceled: true };
  const results = [];
  for (const f of r.filePaths) {
    try { results.push(await packimport.importFile(f, ROOT, (pct, label) => send('progress', { pct, label }))); }
    catch (e) { results.push({ file: path.basename(f), error: e.message }); }
  }
  return { results };
});

/* ---------- pluginy (mody z Modrinth) ---------- */
const MR = 'https://api.modrinth.com/v2';
const MODS = () => { const p = path.join(ROOT, 'mods'); fs.mkdirSync(p, { recursive: true }); return p; };
ipcMain.handle('mods-search', async (_, q, mc, loader, type = 'mod') => {
  const facets = [[`project_type:${type === 'resourcepack' ? 'resourcepack' : 'mod'}`]];
  if (mc) facets.push([`versions:${mc}`]);
  if (loader && type !== 'resourcepack') facets.push([`categories:${loader}`]);
  try {
    const j = await getJson(`${MR}/search?limit=30&index=${q ? 'relevance' : 'downloads'}&query=${encodeURIComponent(q || '')}&facets=${encodeURIComponent(JSON.stringify(facets))}`);
    return { hits: j.hits.map(h => ({ id: h.project_id, slug: h.slug, title: h.title, desc: h.description, icon: h.icon_url, downloads: h.downloads, author: h.author })) };
  } catch { return { error: 'Nie udało się połączyć z Modrinth.' }; }
});
ipcMain.handle('mods-install', async (_, id, mc, loader, type = 'mod') => {
  if (!/^\w+$/.test(id)) return { error: 'Zły projekt.' };
  try {
    const qs = new URLSearchParams(); if (mc) qs.set('game_versions', JSON.stringify([mc]));
    if (loader && type !== 'resourcepack') qs.set('loaders', JSON.stringify([loader]));
    const vs = await getJson(`${MR}/project/${id}/version?${qs}`);
    const f = vs?.[0]?.files?.find(x => x.primary) || vs?.[0]?.files?.[0];
    if (!f) return { error: 'Brak pliku dla tej wersji gry/loadera.' };
    const name = path.basename(f.filename); if (!/^[\w.+\-() \[\]]+\.(jar|zip)$/.test(name)) return { error: 'Niebezpieczna nazwa pliku.' };
    const dir = type === 'resourcepack' ? path.join(ROOT, 'resourcepacks') : MODS();
    await download(f.url, path.join(dir, name), name); return { ok: true, file: name };
  } catch (e) { return { error: e.message }; }
});
ipcMain.handle('mods-list', () => fs.readdirSync(MODS()).filter(f => /\.jar(\.disabled)?$/.test(f))
  .map(f => ({ file: f, on: !f.endsWith('.disabled'), size: fs.statSync(path.join(MODS(), f)).size })));
const modPath = f => { if (path.basename(f) !== f || !/\.jar(\.disabled)?$/.test(f)) throw new Error('bad'); return path.join(MODS(), f); };
ipcMain.handle('mods-toggle', (_, f) => { const p = modPath(f); fs.renameSync(p, f.endsWith('.disabled') ? p.slice(0, -9) : p + '.disabled'); return true; });
ipcMain.handle('mods-delete', (_, f) => { fs.rmSync(modPath(f), { force: true }); return true; });


/* ---------- KOLOPA Client (mod Fabric) ---------- */
const CLIENT_REPO = 'takigisio4-ai/kolopa-client';   // repozytorium GitHub z wydaniami jarów (kolopa-client-<wersja gry>.jar)
const CLIENT_MC = ['1.21.1', '1.21.11', '26.2', '26.3'];
const isFabricId = id => /^fabric-loader-/.test(String(id));
const jarName = n => /^[\w.+\-]+\.jar$/.test(n);
async function latestClient(mc) {
  const r = await fetch(`https://api.github.com/repos/${CLIENT_REPO}/releases/latest`, { headers: { ...UA, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('Nie znaleziono wydania KOLOPA Client (HTTP ' + r.status + ').');
  const j = await r.json(), name = `kolopa-client-${mc}.jar`, a = (j.assets || []).find(x => x.name === name);
  if (!a) throw new Error(`Wydanie ${j.tag_name} nie ma pliku ${name}.`);
  return { tag: j.tag_name, name, url: a.browser_download_url };
}
async function latestFabricApi(mc) {
  const qs = new URLSearchParams({ game_versions: JSON.stringify([mc]), loaders: JSON.stringify(['fabric']) });
  const vs = await getJson(`${MR}/project/fabric-api/version?${qs}`);
  const f = vs?.[0]?.files?.find(x => x.primary) || vs?.[0]?.files?.[0];
  if (!f || !jarName(path.basename(f.filename))) throw new Error('Brak Fabric API dla ' + mc);
  return { name: path.basename(f.filename), url: f.url };
}
async function installFabric(mc) {
  const l = await getJson(`${LOADER_META.fabric}/loader/${mc}`);
  if (!Array.isArray(l) || !l.length) throw new Error(`Fabric nie wspiera wersji ${mc}.`);
  const best = l.find(x => x.loader.stable !== false && !/beta|pre|rc/i.test(x.loader.version)) || l[0];
  const prof = await getJson(`${LOADER_META.fabric}/loader/${mc}/${best.loader.version}/profile/json`);
  if (!prof?.id || !safeId(prof.id)) throw new Error('Brak profilu loadera.');
  const dir = path.join(ROOT, 'versions', prof.id); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, prof.id + '.json'), JSON.stringify(prof, null, 2));
  return prof.id;
}
// pobiera/aktualizuje najnowszego KOLOPA Client + Fabric API do folderu mods
async function ensureClient(mc) {
  if (!CLIENT_MC.includes(mc)) throw new Error(`KOLOPA Client nie wspiera wersji ${mc} (${CLIENT_MC.join(', ')}).`);
  const mods = MODS(), c = cfg.client || {}, cl = await latestClient(mc), file = path.join(mods, cl.name);
  const upToDate = c.mc === mc && c.tag === cl.tag;
  if (upToDate && fs.existsSync(file)) { /* aktualny */ }
  else if (upToDate && fs.existsSync(file + '.disabled')) fs.renameSync(file + '.disabled', file);
  else {
    for (const f of fs.readdirSync(mods)) if (/^kolopa-client-.*\.jar(\.disabled)?$/.test(f)) fs.rmSync(path.join(mods, f), { force: true });
    send('log', `Pobieram KOLOPA Client ${cl.tag} (${mc})…`);
    await download(cl.url, file, 'KOLOPA Client');
    if (!validJar(file)) { fs.rmSync(file, { force: true }); throw new Error('Pobrany plik KOLOPA Client jest uszkodzony.'); }
  }
  const fa = await latestFabricApi(mc);
  if (c.api && c.api !== fa.name) fs.rmSync(path.join(mods, c.api), { force: true });
  const foreign = fs.readdirSync(mods).some(f => /^fabric-api-.*\.jar$/.test(f) && f !== fa.name);
  if (foreign) send('log', 'Fabric API: używam pliku, który już masz w folderze mods.');
  else if (!fs.existsSync(path.join(mods, fa.name))) {
    send('log', 'Pobieram Fabric API…'); await download(fa.url, path.join(mods, fa.name), 'Fabric API');
  }
  cfg.client = { mc, tag: cl.tag, api: foreign ? null : fa.name }; save();
  return cl.tag;
}
// wyłączony klient = plik w mods dostaje .disabled (Fabric go wtedy ignoruje)
function disableClient() {
  try { const mods = MODS(); for (const f of fs.readdirSync(mods)) if (/^kolopa-client-.*\.jar$/.test(f)) fs.renameSync(path.join(mods, f), path.join(mods, f + '.disabled')); } catch {}
}
ipcMain.handle('client-info', async () => {
  const out = { mcs: CLIENT_MC, installed: cfg.client || null, latest: null };
  try { out.latest = (await latestClient(CLIENT_MC[0])).tag; } catch (e) { out.error = e.message; }
  return out;
});
ipcMain.handle('client-install', async (_, mc) => {
  if (!CLIENT_MC.includes(mc)) return { error: 'Zła wersja gry.' };
  try {
    const id = await installFabric(mc), tag = await ensureClient(mc);
    cfg.settings.version = id; cfg.settings.kolopaClient = true; save();
    return { id, tag, state: publicState() };
  } catch (e) { return { error: e.message }; }
});

/* ---------- start gry ---------- */
ipcMain.handle('launch', async (_, opts = {}) => {
  if (running) return;
  const acc = cfg.accounts.find(a => a.id === cfg.activeId), s = cfg.settings;
  if (!acc) return { error: 'Dodaj konto, aby zagrać.' };
  if (!s.version) return { error: 'Wybierz wersję gry.' };
  running = true; send('status', 'launching');
  try {
    let authorization;
    if (acc.type === 'microsoft') {
      send('log', 'Odświeżanie sesji Microsoft…');
      const mc = await (await new Auth('select_account').refresh(acc.refresh)).getMinecraft();
      authorization = mc.mclc(); save();
    } else authorization = await Authenticator.getAuth(acc.name);

    const fg = (cfg.forge || []).find(f => f.id === s.version);
    let javaPath = s.javaPath || undefined;
    if (!javaPath && s.autoJava) javaPath = await ensureJava(await javaMajor(fg ? fg.mc : s.version));

    const local = vjson(s.version);
    if (isFabricId(s.version)) {
      if (s.kolopaClient) {
        const base = local?.inheritsFrom;
        if (CLIENT_MC.includes(base)) {
          try { send('log', 'KOLOPA Client: sprawdzam najnowszą wersję…'); send('log', `KOLOPA Client ${await ensureClient(base)}: gotowy (najnowsza wersja)`); }
          catch (e) { send('log', 'KOLOPA Client: ' + e.message); }
        } else send('log', `KOLOPA Client: brak wersji dla ${base || s.version} – start bez niego`);
      } else disableClient();
    }
    let version = { number: fg ? fg.mc : s.version, type: local?.type || 'release' };
    if (fg) {}
    else if (!local) { const e = (await manifest()).versions.find(v => v.id === s.version); version.type = e?.type || 'release'; }
    else if (local.inheritsFrom) version = { number: local.inheritsFrom, type: 'release', custom: s.version };

    try { mcpack.apply(ROOT, !!s.mcDesign, path.join(__dirname, 'renderer', 'img', 'icon.png'), s.theme || 'twilight'); if (s.mcDesign) send('log', 'Design KOLOPA w grze: włączony'); }
    catch (e) { send('log', 'Design KOLOPA w grze: ' + e.message); }
    if (s.fxOn) { try { clientfx.apply(ROOT, s.fx); send('log', 'Funkcje klienta KOLOPA: zastosowane'); } catch (e) { send('log', 'Funkcje klienta: ' + e.message); } }
    let memory = { max: `${s.ram}G`, min: '1G' }, boostArgs = [];
    if (s.boostFps) {
      try {
        const b = await boost.plan(require('electron')); memory = { max: `${b.ramGb}G`, min: `${b.ramGb}G` }; boostArgs = b.jvm; boost.apply(ROOT, b);
        send('log', `Boost FPS (beta): poziom ${b.tierName}, RAM ${b.ramGb} GB, bez limitu klatek i VSync`);
      } catch (e) { send('log', 'Boost FPS: ' + e.message); }
    } else { try { if (boost.restore(ROOT)) send('log', 'Boost FPS wyłączony: przywrócono poprzednie ustawienia grafiki'); } catch {} }
    const o = { authorization, root: ROOT, javaPath, version,
      memory,
      window: { width: s.width, height: s.height, fullscreen: s.fullscreen } };
    if (fg) o.forge = fg.file;
    o.customArgs = [`-Dkolopa.api=${KOLOPA_API}`, ...boostArgs, ...(s.jvmArgs.trim() ? s.jvmArgs.trim().split(/\s+/) : [])];
    if (opts.server) o.quickPlay = undefined, o.server = opts.server;
    if (opts.world && path.basename(opts.world) === opts.world) o.quickPlay = { type: 'singleplayer', identifier: opts.world };

    const t0 = Date.now(), launcher = new Client();
    presenceGame(s.version, acc.name);
    launcher.on('progress', p => send('progress', { pct: p.total ? Math.round(p.task / p.total * 100) : 0, label: p.type }));
    launcher.on('debug', m => send('log', String(m)));
    launcher.on('data', m => { send('status', 'running'); send('log', String(m).trim()); });
    launcher.on('close', () => {
      running = false; presenceMenu(); cfg.stats.minutes += Math.round((Date.now() - t0) / 60000); cfg.stats.launches++; save();
      send('stats', publicState()); send('status', 'idle'); if (win && !win.isVisible()) win.show();
    });
    await launcher.launch(o);
    if (s.hideOnLaunch) setTimeout(() => win && win.hide(), 4000);
  } catch (e) { running = false; send('status', 'idle'); send('log', 'Błąd: ' + e.message); return { error: e.message }; }
});
