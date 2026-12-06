const fs = require('fs'), path = require('path'), AdmZip = require('adm-zip');

// Funkcje klienta: zapis ustawień do options.txt (przy starcie gry), światy i lista serwerów
function setOpts(root, kv) {
  const file = path.join(root, 'options.txt'); let lines = [];
  try { lines = fs.readFileSync(file, 'utf8').split(/\r?\n/); } catch {}
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  for (const [k, v] of Object.entries(kv)) {
    const i = lines.findIndex(l => l.startsWith(k + ':')), line = `${k}:${v}`;
    if (i >= 0) lines[i] = line; else lines.push(line);
  }
  fs.writeFileSync(file, lines.join('\n') + '\n');
}
function apply(root, fx = {}) {
  const fov = Math.max(30, Math.min(110, +fx.fov || 70));
  setOpts(root, {
    fov: ((fov - 70) / 40).toFixed(2), gamma: fx.fullbright ? '15.0' : '0.5',
    toggleSprint: !!fx.sprint, advancedItemTooltips: !!fx.tooltips, bobView: !fx.noBob,
    renderDistance: Math.max(2, Math.min(32, +fx.render || 12))
  });
}
function worlds(root) {
  const dir = path.join(root, 'saves'); let out = [];
  try { out = fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'level.dat')))
    .map(d => ({ name: d.name, time: fs.statSync(path.join(dir, d.name, 'level.dat')).mtimeMs })).sort((a, b) => b.time - a.time); } catch {}
  return out;
}
function backup(root, name) {
  if (path.basename(name) !== name) throw new Error('Zła nazwa świata.');
  const src = path.join(root, 'saves', name); if (!fs.existsSync(src)) throw new Error('Nie ma takiego świata.');
  const dst = path.join(root, 'backups'); fs.mkdirSync(dst, { recursive: true });
  const z = new AdmZip(); z.addLocalFolder(src, name);
  const file = path.join(dst, `${name}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.zip`);
  z.writeZip(file); return path.basename(file);
}
// servers.dat (NBT) – lista serwerów z launchera widoczna w menu Multiplayer
const str = s => { const b = Buffer.from(s, 'utf8'), l = Buffer.alloc(2); l.writeUInt16BE(b.length); return Buffer.concat([l, b]); };
const tag = (t, n) => Buffer.concat([Buffer.from([t]), str(n)]);
function syncServers(root, servers) {
  const items = servers.slice(0, 50).map(s => Buffer.concat([tag(8, 'name'), str(String(s.name)), tag(8, 'ip'), str(String(s.host)), Buffer.from([0])]));
  const n = Buffer.alloc(4); n.writeInt32BE(items.length);
  const buf = Buffer.concat([tag(10, ''), tag(9, 'servers'), Buffer.from([10]), n, ...items, Buffer.from([0])]);
  const f = path.join(root, 'servers.dat');
  if (fs.existsSync(f) && !fs.existsSync(f + '.kolopa-bak')) fs.copyFileSync(f, f + '.kolopa-bak');
  fs.writeFileSync(f, buf); return items.length;
}
module.exports = { apply, worlds, backup, syncServers };
