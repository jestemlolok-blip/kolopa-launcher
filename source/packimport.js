const fs = require('fs'), path = require('path'), crypto = require('crypto');
const AdmZip = require('adm-zip');

// foldery/pliki, które wolno wgrać do katalogu gry
const ALLOWED = new Set(['mods', 'resourcepacks', 'shaderpacks', 'config', 'defaultconfigs', 'saves', 'datapacks',
  'kubejs', 'scripts', 'options.txt', 'servers.dat']);
// hosty, z których wolno pobierać pliki z paczki .mrpack (zgodnie ze specyfikacją Modrinth)
const HOSTS = ['cdn.modrinth.com', 'github.com', 'raw.githubusercontent.com', 'gitlab.com'];
const LOADERS = { 'fabric-loader': 'Fabric', 'quilt-loader': 'Quilt', forge: 'Forge', neoforge: 'NeoForge' };

const norm = p => p.replace(/\\/g, '/').replace(/^\.\//, '');
const topOf = p => norm(p).split('/')[0];

function safeJoin(base, rel) {
  const r = norm(rel);
  if (!r || r.startsWith('/') || /^[a-zA-Z]:/.test(r) || r.split('/').includes('..')) throw new Error('Niebezpieczna ścieżka w paczce: ' + rel);
  const full = path.resolve(base, r);
  if (full !== base && !full.startsWith(base + path.sep)) throw new Error('Niebezpieczna ścieżka w paczce: ' + rel);
  return full;
}
const okTop = rel => ALLOWED.has(topOf(rel));

// wypakowuje wpisy zip zaczynające się od prefix, tylko dozwolone foldery; zwraca liczbę plików
function extract(zip, prefix, root) {
  let n = 0;
  for (const e of zip.getEntries()) {
    if (e.isDirectory) continue;
    const name = norm(e.entryName);
    if (!name.startsWith(prefix)) continue;
    const rel = name.slice(prefix.length);
    if (!rel || !okTop(rel)) continue;
    const dest = safeJoin(root, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, e.getData()); n++;
  }
  return n;
}

const cleanName = f => path.basename(f).replace(/[^\w.+\-() \[\]]/g, '_');

async function fetchVerified(file, root, report) {
  const rel = norm(file.path);
  if (!okTop(rel)) return 'skip';
  if (file.env && file.env.client === 'unsupported') return 'skip';
  const dest = safeJoin(root, rel);
  const urls = (file.downloads || []).filter(u => { try { const x = new URL(u); return x.protocol === 'https:' && HOSTS.includes(x.hostname); } catch { return false; } });
  if (!urls.length) throw new Error('Brak dozwolonego adresu pobierania dla ' + rel);
  let lastErr;
  for (const u of urls) {
    try {
      const res = await fetch(u, { headers: { 'User-Agent': 'KolopaLauncher/1.0 (pl.kolopa.launcher)' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const buf = Buffer.from(await res.arrayBuffer());
      const h = file.hashes || {};
      if (h.sha512 && crypto.createHash('sha512').update(buf).digest('hex') !== h.sha512) throw new Error('zła suma kontrolna');
      else if (!h.sha512 && h.sha1 && crypto.createHash('sha1').update(buf).digest('hex') !== h.sha1) throw new Error('zła suma kontrolna');
      fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, buf);
      return 'ok';
    } catch (e) { lastErr = e; }
  }
  throw new Error(`${rel}: ${lastErr.message}`);
}

async function importMrpack(zip, root, report) {
  const idx = JSON.parse(zip.readAsText('modrinth.index.json'));
  const files = Array.isArray(idx.files) ? idx.files : [];
  let done = 0, ok = 0; const errors = [];
  const queue = files.slice();
  const worker = async () => {
    while (queue.length) {
      const f = queue.shift();
      try { if (await fetchVerified(f, root) === 'ok') ok++; } catch (e) { errors.push(e.message); }
      report(Math.round(++done / Math.max(1, files.length) * 100), 'Pobieram: ' + (idx.name || 'paczka'));
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  const o1 = extract(zip, 'overrides/', root), o2 = extract(zip, 'client-overrides/', root);
  const dep = idx.dependencies || {};
  const lk = Object.keys(LOADERS).find(k => dep[k]);
  return { kind: 'modpack', name: idx.name || 'paczka', files: ok + o1 + o2, errors,
    mc: dep.minecraft || null, loader: lk ? LOADERS[lk] : null, loaderVersion: lk ? dep[lk] : null };
}

function importZip(zip, root, srcName, srcPath) {
  const names = zip.getEntries().filter(e => !e.isDirectory).map(e => norm(e.entryName));
  const tops = [...new Set(names.map(topOf))];

  // 1) paczka zasobów (pack.mcmeta w głównym katalogu lub w jednym folderze)
  const mcmeta = names.find(n => n === 'pack.mcmeta' || (n.split('/').length === 2 && n.endsWith('/pack.mcmeta')));
  if (mcmeta) {
    const dir = path.join(root, 'resourcepacks'); fs.mkdirSync(dir, { recursive: true });
    if (mcmeta === 'pack.mcmeta') fs.copyFileSync(srcPath, path.join(dir, cleanName(srcName)));
    else {
      const wrap = mcmeta.split('/')[0] + '/'; const copy = new AdmZip();
      for (const e of zip.getEntries()) if (!e.isDirectory && norm(e.entryName).startsWith(wrap)) copy.addFile(norm(e.entryName).slice(wrap.length), e.getData());
      copy.writeZip(path.join(dir, cleanName(srcName)));
    }
    return { kind: 'resourcepack', name: srcName, files: 1 };
  }
  // 2) CurseForge – manifest.json + overrides/ (same mody trzeba dobrać osobno)
  if (names.includes('manifest.json') && names.some(n => n.startsWith('overrides/'))) {
    let m = {}; try { m = JSON.parse(zip.readAsText('manifest.json')); } catch {}
    const n = extract(zip, 'overrides/', root);
    const miss = Array.isArray(m.files) ? m.files.length : 0;
    const ld = (m.minecraft?.modLoaders?.[0]?.id) || null;
    return { kind: 'modpack', name: m.name || srcName, files: n, mc: m.minecraft?.version || null, loader: ld,
      errors: miss ? [`To paczka CurseForge – ${miss} modów z listy trzeba pobrać osobno (launcher wgrał tylko pliki z paczki).`] : [] };
  }
  // 3) zwykła paczka: foldery mods/ config/ itd. (ewentualnie w jednym folderze nadrzędnym)
  const prefixes = ['', ...tops.map(t => t + '/'), 'overrides/', 'minecraft/', '.minecraft/'];
  for (const p of prefixes) {
    if (names.some(n => n.startsWith(p) && okTop(n.slice(p.length)))) {
      const n = extract(zip, p, root);
      return { kind: 'modpack', name: srcName, files: n };
    }
  }
  // 4) tylko pliki .jar w środku – to mody
  const jars = zip.getEntries().filter(e => !e.isDirectory && /\.jar$/i.test(e.entryName));
  if (jars.length) {
    const dir = path.join(root, 'mods'); fs.mkdirSync(dir, { recursive: true });
    for (const e of jars) fs.writeFileSync(path.join(dir, cleanName(e.entryName)), e.getData());
    return { kind: 'mods', name: srcName, files: jars.length };
  }
  throw new Error('Nie rozpoznano zawartości paczki.');
}

async function importFile(file, root, report = () => {}) {
  const name = path.basename(file), ext = path.extname(file).toLowerCase();
  if (ext === '.jar') {
    const dir = path.join(root, 'mods'); fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(file, path.join(dir, cleanName(name)));
    return { file: name, kind: 'mods', name, files: 1 };
  }
  if (ext !== '.zip' && ext !== '.mrpack') throw new Error('Obsługiwane pliki: .zip, .mrpack, .jar');
  const zip = new AdmZip(file);
  if (zip.getEntry('modrinth.index.json')) return { file: name, ...(await importMrpack(zip, root, report)) };
  return { file: name, ...importZip(zip, root, name, file) };
}

module.exports = { importFile };
