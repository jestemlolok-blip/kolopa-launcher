/* Boost FPS (beta): analiza komputera + dobór RAM, parametrów Javy i ustawień grafiki; bez limitu klatek / VSync.
   Zmiany w options.txt są odwracalne: oryginalne wartości trafiają do kolopa-boost-backup.json. */
const fs = require('fs'), path = require('path'), os = require('os');
const VENDORS = { 0x10de: 'NVIDIA', 0x1002: 'AMD', 0x8086: 'Intel', 0x1022: 'AMD', 0x106b: 'Apple' };
const TIER_NAME = { low: 'Słaby', mid: 'Średni', high: 'Mocny' };

async function plan(electron) {
  const { app, screen } = electron;
  const cores = os.cpus().length, totalGb = os.totalmem() / 2 ** 30;
  let gpu = 'nie wykryto', vendor = 0;
  try {
    const gi = await Promise.race([app.getGPUInfo('basic'), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 3000))]);
    const d = (gi.gpuDevice || []).find(x => x.active) || (gi.gpuDevice || [])[0];
    if (d) { vendor = d.vendorId; gpu = (VENDORS[d.vendorId] || 'Nieznany producent') + (gi.auxAttributes?.glRenderer ? ' · ' + String(gi.auxAttributes.glRenderer).replace(/ANGLE \(|\)/g, '').slice(0, 60) : ''); }
  } catch {}
  let hz = 0; try { hz = screen.getPrimaryDisplay().displayFrequency || 0; } catch {}
  let tier = (cores <= 4 || totalGb <= 8) ? 'low' : (cores >= 8 && totalGb >= 16) ? 'high' : 'mid';
  if (vendor === 0x8086 && tier !== 'low') tier = tier === 'high' ? 'mid' : 'low';   // grafika zintegrowana Intel
  let ram = totalGb <= 4 ? 2 : totalGb <= 6 ? 3 : totalGb <= 8 ? 4 : totalGb <= 12 ? 5 : totalGb <= 16 ? 6 : 8;
  ram = Math.max(1, Math.min(ram, Math.floor(totalGb) - 2));
  const jvm = ['-XX:+UnlockExperimentalVMOptions', '-XX:+UseG1GC', '-XX:MaxGCPauseMillis=50', '-XX:G1NewSizePercent=20', '-XX:G1ReservePercent=20',
    '-XX:+ParallelRefProcEnabled', '-XX:+DisableExplicitGC', '-XX:+PerfDisableSharedMem',
    `-XX:ParallelGCThreads=${Math.min(cores, 8)}`, `-XX:ConcGCThreads=${Math.max(1, Math.floor(cores / 4))}`];
  const T = {
    low:  { renderDistance: 8,  simulationDistance: 5,  graphicsMode: 0, fancyGraphics: 'false', particles: 2, biomeBlendRadius: 0, entityShadows: 'false', mipmapLevels: 0, entityDistanceScaling: '0.75', ao: 'false' },
    mid:  { renderDistance: 12, simulationDistance: 8,  graphicsMode: 1, fancyGraphics: 'true',  particles: 1, biomeBlendRadius: 1, entityShadows: 'false', mipmapLevels: 2, entityDistanceScaling: '1.0' },
    high: { renderDistance: 16, simulationDistance: 12, graphicsMode: 1, fancyGraphics: 'true',  particles: 0, biomeBlendRadius: 3, entityShadows: 'true',  mipmapLevels: 4, entityDistanceScaling: '1.0' }
  }[tier];
  const options = { enableVsync: 'false', maxFps: 260, ...T };
  if (vendor === 0x8086) Object.assign(options, { renderDistance: Math.min(options.renderDistance, 6), simulationDistance: 5, graphicsMode: 0, fancyGraphics: 'false', particles: 2, entityDistanceScaling: '0.5', biomeBlendRadius: 0 });   // Intel UHD / zintegrowana: najlżejsze ustawienia   // maxFps 260 = „bez limitu” w grze
  return { cores, ramTotal: Math.round(totalGb * 10) / 10, gpu, hz, tier, tierName: TIER_NAME[tier], ramGb: ram, jvm, options };
}

function readOpts(file) { try { return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean); } catch { return []; } }
function setKeys(lines, map) {
  const left = { ...map };
  const out = lines.map(l => { const i = l.indexOf(':'); const k = i > 0 ? l.slice(0, i) : null; if (k && k in left) { const v = left[k]; delete left[k]; return `${k}:${v}`; } return l; });
  for (const [k, v] of Object.entries(left)) out.push(`${k}:${v}`);
  return out;
}
function apply(root, p) {
  const file = path.join(root, 'options.txt'), bak = path.join(root, 'kolopa-boost-backup.json');
  const lines = readOpts(file);
  if (!fs.existsSync(bak)) {   // zapisz oryginały tylko raz
    const orig = {};
    for (const k of Object.keys(p.options)) { const l = lines.find(x => x.startsWith(k + ':')); orig[k] = l ? l.slice(k.length + 1) : null; }
    fs.writeFileSync(bak, JSON.stringify(orig));
  }
  fs.writeFileSync(file, setKeys(lines, p.options).join('\n') + '\n');
}
function restore(root) {
  const file = path.join(root, 'options.txt'), bak = path.join(root, 'kolopa-boost-backup.json');
  if (!fs.existsSync(bak)) return false;
  const orig = JSON.parse(fs.readFileSync(bak, 'utf8'));
  let lines = readOpts(file);
  const set = {}, drop = [];
  for (const [k, v] of Object.entries(orig)) v === null ? drop.push(k) : (set[k] = v);
  lines = setKeys(lines, set).filter(l => !drop.some(k => l.startsWith(k + ':')));
  fs.writeFileSync(file, lines.join('\n') + '\n'); fs.unlinkSync(bak); return true;
}
module.exports = { plan, apply, restore };
