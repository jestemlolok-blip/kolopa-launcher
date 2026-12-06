document.addEventListener('dragstart', e => e.preventDefault());
document.addEventListener('selectstart', e => { if (!e.target.closest?.('input,textarea')) e.preventDefault(); });
/* Motyw świąteczny działa do 25.12.2026 00:00 (czas lokalny) */
const XMAS_END = new Date(2026, 11, 25, 0, 0, 0).getTime();
const xmasOn = () => Date.now() < XMAS_END;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let S, MAN = [], INST = [], viewer, viewer2, current = null, vfilter = 'release', customSkin = null;
const TYPE = { release: 'Wydanie', snapshot: 'Snapshot', old_beta: 'Beta', old_alpha: 'Alpha' };
const HEADS = {};
function initialsHead(n) {
  const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d');
  let h = 0; for (const ch of String(n || '?')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const base = `hsl(${h % 360} 55% 45%)`, dark = `hsl(${h % 360} 55% 28%)`;
  x.fillStyle = base; x.fillRect(0, 0, 8, 8); x.fillStyle = dark; x.fillRect(0, 0, 8, 2);
  x.fillStyle = '#fff'; x.fillRect(1, 4, 2, 1); x.fillRect(5, 4, 2, 1); x.fillStyle = '#222'; x.fillRect(2, 4, 1, 1); x.fillRect(5, 4, 1, 1);
  x.fillStyle = dark; x.fillRect(3, 6, 2, 1);
  return c.toDataURL();
}
function faceFromSkin(url) {
  return new Promise(res => {
    const im = new Image(); im.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d');
      x.drawImage(im, 8, 8, 8, 8, 0, 0, 8, 8); x.drawImage(im, 40, 8, 8, 8, 0, 0, 8, 8); res(c.toDataURL());
    }; im.onerror = () => res(null); im.src = url;
  });
}
const skinFor = a => a && S.wardrobe.find(w => w.id === a.skinId);
const head = n => HEADS[n] || initialsHead(n);
async function resolveHeads() {
  for (const a of S.accounts) {
    const w = skinFor(a), key = a.name;
    if (HEADS[key] && !w) continue;
    const url = w ? w.data : await api.skin(a.name);
    const face = url && await faceFromSkin(url);
    if (face) { HEADS[key] = face; $$(`img[data-head="${CSS.escape(key)}"]`).forEach(i => i.src = face); }
  }
}
const fmtSize = b => b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : (b / 1e6 | 0) + ' MB';
const fmtTime = m => m < 60 ? m + ' min' : (m / 60).toFixed(1) + ' h';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const active = () => S.accounts.find(a => a.id === S.activeId);
const isInst = id => INST.some(v => v.id === id);
const save = async p => { S = await api.saveSettings(p); };

/* ---------- nawigacja ---------- */
function go(v) {
  $$('.pill').forEach(p => p.classList.toggle('on', p.dataset.view === v));
  $$('.view').forEach(x => x.classList.toggle('on', x.id === 'view-' + v));
  if (v === 'home' || v === 'wardrobe') requestAnimationFrame(sizeSkin);
  if (v === 'wardrobe') renderWardrobe();
  if (v === 'servers') pingAll();
  if (v === 'news') loadNews();
  if (v === 'loaders') renderLoaders();
  if (v === 'settings') clientUi();
  if (v === 'plugins') { pctx(); searchPlugins(); listMods(); }
}
$$('.pill').forEach(p => p.onclick = () => go(p.dataset.view));
$$('[data-win]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); api.win(b.dataset.win); }));
$('#goAdv').onclick = () => { go('versions'); tab('adv'); };
function tab(t) {
  $$('#vtabs .tab').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $$('#view-versions .pane').forEach(p => p.classList.toggle('on', p.id === 'vp-' + t));
}
$$('#vtabs .tab').forEach(b => b.onclick = () => tab(b.dataset.tab));

/* ---------- motyw ---------- */
function applyTheme() {
  const on = xmasOn();
  document.body.classList.toggle('xseason', on);
  document.title = on ? 'KOLOPA LAUNCHER – Święta Edition' : 'KOLOPA LAUNCHER';
  if (!on && S.settings.theme === 'christmas') { S.settings.theme = 'twilight'; save({ theme: 'twilight' }); }
  if (on && !S.settings.xmas26) { S.settings.xmas26 = true; S.settings.theme = 'christmas'; save({ theme: 'christmas', xmas26: true }); }
  if (!localStorage.getItem('kolopa_theme_v1')) { try { localStorage.setItem('kolopa_theme_v1', '1'); } catch {} if (S.settings.theme !== 'kolopa') { S.settings.theme = 'kolopa'; save({ theme: 'kolopa' }); } }
  const t = THEMES[S.settings.theme] || THEMES.kolopa, r = document.documentElement.style;
  document.body.dataset.theme = S.settings.theme;
  document.body.classList.toggle('xmas', !!t.xmas && on);
  r.setProperty('--accent', t.accent); r.setProperty('--accent2', t.accent2);
  Art.draw(S.settings.theme);
  $('#themes').innerHTML = Object.entries(THEMES).filter(([k, v]) => on || !v.xmas).map(([k, v]) =>
    `<button class="theme ${k === S.settings.theme ? 'on' : ''}" data-theme="${k}" style="background:linear-gradient(${v.sky.join(',')})">${v.name}</button>`).join('');
}
$('#themes').onclick = async e => { const b = e.target.closest('[data-theme]'); if (b) { await save({ theme: b.dataset.theme }); applyTheme(); } };

/* ---------- 3D skin ---------- */
function initSkin() {
  viewer = new skinview3d.SkinViewer({ canvas: $('#skin'), width: 400, height: 560 });
  viewer.controls.enableRotate = false; viewer.controls.enableZoom = false; viewer.controls.enablePan = false;
  viewer.zoom = .85; viewer.fov = 35;
  viewer.animation = new skinview3d.IdleAnimation();
  viewer2 = new skinview3d.SkinViewer({ canvas: $('#skin2'), width: 400, height: 560 });
  viewer2.controls.enableZoom = true; viewer2.controls.enablePan = false; viewer2.zoom = .8; viewer2.fov = 35;
  viewer2.animation = new skinview3d.IdleAnimation();
  addEventListener('resize', sizeSkin); sizeSkin();
  addEventListener('mousemove', e => {
    const mx = e.clientX / innerWidth * 2 - 1, my = e.clientY / innerHeight * 2 - 1;
    Art.parallax(mx, my);
    const r = $('#skin').getBoundingClientRect();
    const dx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / 450));
    const dy = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height * .22)) / 350));
    const p = viewer.playerObject;
    p.skin.head.rotation.y = dx * .9; p.skin.head.rotation.x = dy * .55; p.rotation.y = dx * .45;
  });
}
function sizeSkin() {
  const r = $('#stage').getBoundingClientRect(); if (viewer && r.width) viewer.setSize(r.width, r.height);
  const m = $('#mirror').getBoundingClientRect(); if (viewer2 && m.width) viewer2.setSize(m.width, m.height);
}
async function loadSkin() {
  const a = active();
  const w = skinFor(a);
  const url = customSkin?.data || w?.data || (a ? await api.skin(a.name) : null);
  const model = customSkin?.model || w?.model || 'auto-detect';
  current = url ? { data: url, model: model === 'auto-detect' ? 'default' : model } : null;
  for (const v of [viewer, viewer2]) if (url) v.loadSkin(url, { model }).catch(() => {});
  setModelSeg(current?.model || 'default');
}

/* ---------- render ---------- */
function render() {
  const a = active();
  $('#chipHead').src = head(a?.name); $('#chipHead').dataset.head = a?.name || ''; $('#chipName').textContent = a?.name || 'Brak konta';
  $('#chipType').textContent = a ? (a.type === 'microsoft' ? 'Microsoft · premium' : 'Offline') + ` · ${S.accounts.length}` : 'Dodaj konto';
  $('#nameplate').textContent = a?.name || 'Gracz';
  const xm = () => { const n = new Date(), y = n.getMonth() === 11 && n.getDate() > 24 ? n.getFullYear() + 1 : n.getFullYear();
    const d = Math.ceil((new Date(y, 11, 24) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
    return d <= 0 ? 'Wesołych Świąt!' : d === 1 ? 'Jutro Wigilia!' : `Do Wigilii: ${d} dni`; };
  $('#hello').textContent = xmasOn() ? (a ? `Wesołych Świąt, ${a.name}! Wybierz wersję i ruszaj. ${xm()}` : `Dodaj konto, aby zacząć grać. ${xm()}`) : (a ? `Cześć, ${a.name}! Wybierz wersję i ruszaj.` : 'Dodaj konto, aby zacząć grać.');
  const s = S.settings;
  $('#ram').max = S.sysRam; $('#ram').value = s.ram; $('#ramVal').textContent = s.ram + ' GB';
  $('#autoJava').checked = s.autoJava; $('#java').value = s.javaPath; $('#jvm').value = s.jvmArgs;
  $('#gw').value = s.width; $('#gh').value = s.height; $('#full').checked = s.fullscreen;
  fxUi(); $('#optClient').checked = s.kolopaClient !== false; $('#optBoost').checked = !!s.boostFps; $('#optEmbers').checked = s.embers; $('#optMc').checked = !!s.mcDesign; $('#hide').checked = s.hideOnLaunch;
  stats(); renderVersions(); renderAccounts(); renderSaved(); renderServers(); resolveHeads();
}
function stats() {
  $('#stTime').textContent = fmtTime(S.stats.minutes); $('#stLaunch').textContent = S.stats.launches; $('#stVers').textContent = INST.length;
}
function renderVersions() {
  const sel = $('#version'), cur = S.settings.version;
  const rel = MAN.filter(v => v.type === 'release' && !isInst(v.id)).slice(0, 60);
  sel.innerHTML = (INST.length ? `<optgroup label="Na tym komputerze">${INST.map(v => `<option value="${esc(v.id)}">${esc(v.id)}</option>`).join('')}</optgroup>` : '') +
    ((S.forge || []).length ? `<optgroup label="Forge / NeoForge">${S.forge.map(f => `<option value="${esc(f.id)}">${esc(f.loader === 'forge' ? 'Forge' : 'NeoForge')} ${esc(f.lv)} (${esc(f.mc)})</option>`).join('')}</optgroup>` : '') +
    `<optgroup label="Do pobrania">${rel.map(v => `<option value="${v.id}">${v.id}</option>`).join('')}</optgroup>`;
  if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
  else if (sel.options[0]) { sel.value = sel.options[0].value; save({ version: sel.value }); }
  badge();
  $('#instList').innerHTML = INST.map(v => `
    <div class="card ${v.id === cur ? 'sel' : ''}"><h4>${esc(v.id)}</h4>
      <small>${v.base ? 'Modyfikowana (' + esc(v.base) + ')' : TYPE[v.type] || v.type} · ${fmtSize(v.size)}</small>
      <div class="acts"><button class="btn" data-use="${esc(v.id)}">${v.id === cur ? 'Wybrana' : 'Wybierz'}</button>
      <button class="btn danger" data-del="${esc(v.id)}">Usuń</button></div></div>`).join('')
    || '<p class="empty">Nie masz jeszcze żadnych wersji. Wybierz wersję i kliknij GRAJ – zostanie pobrana automatycznie.</p>';
  renderAll();
}
function badge() {
  const ok = isInst($('#version').value) || (S.forge || []).some(f => f.id === $('#version').value), b = $('#vbadge');
  b.textContent = ok ? 'zainstalowana' : 'zostanie pobrana'; b.className = 'badge' + (ok ? ' ok' : '');
  $('#playSub').textContent = $('#version').value;
}
function renderAll() {
  const q = $('#vsearch').value.trim().toLowerCase();
  const list = MAN.filter(v => (vfilter === 'old' ? v.type.startsWith('old') : v.type === vfilter) && v.id.toLowerCase().includes(q)).slice(0, 150);
  $('#allList').innerHTML = list.map(v => `<div class="li"><b>${v.id}</b><small>${TYPE[v.type]}${isInst(v.id) ? ' · na dysku' : ''}</small>
    <button class="btn ghost" data-use="${v.id}">Wybierz</button></div>`).join('') || '<p class="empty">Brak wyników.</p>';
}
$('#vsearch').oninput = renderAll;
$$('.chipf').forEach(c => c.onclick = () => { vfilter = c.dataset.f; $$('.chipf').forEach(x => x.classList.toggle('on', x === c)); renderAll(); });
document.addEventListener('click', async e => {
  const u = e.target.closest('[data-use]'), d = e.target.closest('[data-del]');
  if (u) { await save({ version: u.dataset.use }); render(); }
  if (d && confirm(`Usunąć wersję ${d.dataset.del} z dysku?`)) { await api.deleteVersion(d.dataset.del); INST = await api.installed(); render(); }
});
$('#version').onchange = e => { save({ version: e.target.value }); badge(); };

/* ---------- zaawansowane / ustawienia ---------- */
$('#ram').oninput = e => $('#ramVal').textContent = e.target.value + ' GB';
$('#ram').onchange = e => save({ ram: +e.target.value });
$('#autoJava').onchange = e => save({ autoJava: e.target.checked });
$('#java').onchange = e => save({ javaPath: e.target.value.trim() });
$('#jvm').onchange = e => save({ jvmArgs: e.target.value });
$('#gw').onchange = e => save({ width: +e.target.value || 1280 });
$('#gh').onchange = e => save({ height: +e.target.value || 720 });
$('#full').onchange = e => save({ fullscreen: e.target.checked });
$('#hide').onchange = e => save({ hideOnLaunch: e.target.checked });
$('#optEmbers').onchange = e => save({ embers: e.target.checked });
async function showBoost() {
  const box = $('#boostInfo'); box.hidden = false; box.textContent = 'Sprawdzam komputer…';
  const b = await api.boostCheck().catch(e => ({ error: e.message }));
  if (!b || b.error) { box.textContent = 'Nie udało się sprawdzić komputera' + (b?.error ? ': ' + b.error : '.'); return; }
  const o = b.options, rows = [
    ['Komputer', `${b.cores} wątków CPU · ${b.ramTotal} GB RAM · ${b.hz ? b.hz + ' Hz monitor' : 'monitor: brak danych'}`],
    ['Grafika', b.gpu],
    ['Poziom', b.tierName],
    ['Przydział RAM', `${b.ramGb} GB (stały, bez zmian rozmiaru)`],
    ['Limit klatek', 'wyłączony (VSync wył., klatki bez limitu w grze)'],
    ['Grafika w grze', `zasięg ${o.renderDistance}, symulacja ${o.simulationDistance}, cząsteczki ${['wszystkie', 'zmniejszone', 'minimalne'][o.particles]}`],
    ['Java', 'tryb G1 GC z krótkimi pauzami']
  ];
  box.textContent = '';
  rows.forEach(([k, v]) => { const r = document.createElement('div'), a = document.createElement('b'), c = document.createElement('span'); a.textContent = k; c.textContent = v; r.append(a, c); box.append(r); });
  const n = document.createElement('small');
  n.textContent = 'Zmiany wchodzą przy następnym uruchomieniu gry. Po wyłączeniu Boosta launcher przywróci poprzednie ustawienia grafiki. Wymuszony VSync w sterowniku karty nie jest zmieniany.';
  box.append(n);
}
$('#boostCheck').onclick = showBoost;
$('#optBoost').onchange = async e => { await save({ boostFps: e.target.checked }); if (e.target.checked) showBoost(); else $('#boostInfo').hidden = true; };
async function clientUi() {
  const r = await api.clientInfo(), sel = $('#clientMc'), i = r.installed;
  if (!sel.options.length) sel.innerHTML = r.mcs.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
  if (i && r.mcs.includes(i.mc)) sel.value = i.mc;
  $('#clientInfo').textContent = i ? `zainstalowany: ${i.tag} (gra ${i.mc})` + (r.latest && r.latest !== i.tag ? ` · dostępna nowsza: ${r.latest}` : ' · to najnowsza wersja')
    : (r.error ? r.error : 'jeszcze nie zainstalowany – wybierz wersję gry i kliknij przycisk');
}
$('#optClient').onchange = e => save({ kolopaClient: e.target.checked });
$('#clientInstall').onclick = async e => {
  const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Instaluję…';
  const r = await api.clientInstall($('#clientMc').value);
  btn.disabled = false; btn.textContent = 'Zainstaluj / zaktualizuj'; $('#bar').classList.remove('on');
  if (r.error) return toast(r.error);
  S = r.state; INST = await api.installed(); render(); clientUi(); burst(btn.getBoundingClientRect(), 40);
  toast(`KOLOPA Client ${r.tag} zainstalowany – kliknij GRAJ`);
};
const FXO = { fxFull: 'fullbright', fxSprint: 'sprint', fxTip: 'tooltips', fxBob: 'noBob' };
function fxUi() {
  const s = S.settings, f = s.fx || {}; $('#fxOn').checked = !!s.fxOn;
  for (const [id, k] of Object.entries(FXO)) $('#' + id).checked = !!f[k];
  $('#fxFov').value = f.fov; $('#fxFovV').textContent = f.fov + '°'; $('#fxRd').value = String(f.render);
}
const fxSave = p => save({ fx: { ...S.settings.fx, ...p } });
$('#fxOn').onchange = e => save({ fxOn: e.target.checked });
for (const [id, k] of Object.entries(FXO)) $('#' + id).onchange = e => fxSave({ [k]: e.target.checked });
$('#fxFov').oninput = e => { $('#fxFovV').textContent = e.target.value + '°'; };
$('#fxFov').onchange = e => fxSave({ fov: +e.target.value });
$('#fxRd').onchange = e => fxSave({ render: +e.target.value });
$('#srvSync').onclick = async () => { const r = await api.syncServers(); toast(r.error || `Wysłano serwerów do gry: ${r.n}`); };
async function renderWorlds() {
  const w = await api.worlds();
  $('#worldList').innerHTML = w.map(x => `<div class="pi"><i class="jar">MC</i><div><h4>${esc(x.name)}</h4><small>ostatnio: ${new Date(x.time).toLocaleString('pl-PL')}</small></div>
    <button class="btn" data-wplay="${esc(x.name)}">Graj</button><button class="btn ghost" data-wbak="${esc(x.name)}">Kopia</button></div>`).join('')
    || '<p class="empty">Brak światów. Stwórz pierwszy w grze.</p>';
}
$('#worldList').onclick = async e => {
  const p = e.target.closest('[data-wplay]'), b = e.target.closest('[data-wbak]');
  if (p) { go('home'); log.textContent = ''; const r = await api.launch({ world: p.dataset.wplay }); if (r?.error) addLog(r.error); }
  if (b) { b.disabled = true; const r = await api.worldBackup(b.dataset.wbak); b.disabled = false; toast(r.error || 'Kopia zapisana: ' + r.file); }
};
$('#optMc').onchange = e => save({ mcDesign: e.target.checked });
$$('[data-folder]').forEach(b => b.onclick = () => api.openFolder(b.dataset.folder));
$('#pickSkin').onclick = () => go('wardrobe');

/* ---------- przebieralnia ---------- */
const ANIMS = { idle: 'IdleAnimation', walk: 'WalkingAnimation', run: 'RunningAnimation', wave: 'WaveAnimation', fly: 'FlyingAnimation' };
$$('[data-anim]').forEach(b => b.onclick = () => {
  const A = skinview3d[ANIMS[b.dataset.anim]] || skinview3d.IdleAnimation;
  viewer2.animation = new A(); $$('[data-anim]').forEach(x => x.classList.toggle('on', x === b));
});
$('#spin').onclick = e => {
  const on = !viewer2.autoRotate; viewer2.autoRotate = on; viewer2.autoRotateSpeed = 2;
  e.currentTarget.classList.toggle('on', on); e.currentTarget.setAttribute('aria-pressed', on);
};
function setModelSeg(m) { $$('[data-model]').forEach(b => b.classList.toggle('on', b.dataset.model === m)); }
$$('[data-model]').forEach(b => b.onclick = () => {
  if (!current) return; current.model = b.dataset.model; setModelSeg(current.model);
  customSkin = { ...current }; for (const v of [viewer, viewer2]) v.loadSkin(current.data, { model: current.model });
});
function tryOn(data, model = 'default') {
  current = { data, model }; customSkin = { ...current }; setModelSeg(model);
  for (const v of [viewer, viewer2]) v.loadSkin(data, { model }).catch(() => {});
  $('#mirror').classList.remove('flash'); void $('#mirror').offsetWidth; $('#mirror').classList.add('flash');
}
$('#wFetch').onclick = async () => {
  const n = $('#wNick').value.trim(); if (!/^\w{3,16}$/.test(n)) return toast('Nick: 3–16 znaków');
  $('#wFetch').disabled = true; const d = await api.skin(n); $('#wFetch').disabled = false;
  if (!d) return toast('Nie udało się pobrać skina'); tryOn(d); $('#wNick').dataset.name = n; toast('Przymierzasz skin ' + n);
};
$('#wNick').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) $('#wFetch').click(); };
$('#wFile').onclick = async () => { const d = await api.pickSkin(); if (d) { tryOn(d); $('#wNick').dataset.name = 'Mój skin'; } };
$('#wSave').onclick = async e => {
  if (!current) return toast('Najpierw załóż jakiś skin');
  const dup = S.wardrobe.find(w => w.data === current.data && w.model === current.model);
  if (dup) { await wear(dup.id); return; }
  const item = { id: 'sk-' + Date.now().toString(36), name: $('#wNick').dataset.name || active()?.name || 'Skin', data: current.data, model: current.model };
  S = await api.saveWardrobe([...S.wardrobe, item]); await wear(item.id); burst(e.currentTarget.getBoundingClientRect());
  toast('Zapisano w szafie');
};
async function wear(id) {
  if (!active()) { toast('Dodaj konto, aby zapamiętać skin'); return; }
  S = await api.setAccountSkin(id); customSkin = null; delete HEADS[active().name];
  await loadSkin(); render(); renderWardrobe();
}
function renderWardrobe() {
  const a = active();
  $('#wGrid').innerHTML = S.wardrobe.map(w => `<div class="wcard ${a?.skinId === w.id ? 'on' : ''}">
    <button class="wwear" data-wear="${w.id}"><img alt="" data-face="${w.id}"><b>${esc(w.name)}</b><small>${w.model === 'slim' ? 'Alex' : 'Steve'}</small></button>
    <button class="del" data-wdel="${w.id}" aria-label="Usuń ${esc(w.name)}">${Ico('close', 12)}</button></div>`).join('')
    || '<p class="empty">Szafa jest pusta. Pobierz skin po nicku albo wgraj PNG i kliknij „Zapisz”.</p>';
  S.wardrobe.forEach(w => faceFromSkin(w.data).then(f => { const i = $(`img[data-face="${w.id}"]`); if (i && f) i.src = f; }));
}
$('#wGrid').onclick = async e => {
  const d = e.target.closest('[data-wdel]'), w = e.target.closest('[data-wear]');
  if (d) { S = await api.saveWardrobe(S.wardrobe.filter(x => x.id !== d.dataset.wdel)); if (active()?.skinId === d.dataset.wdel) await api.setAccountSkin(null).then(s => S = s); renderWardrobe(); }
  else if (w) { await wear(w.dataset.wear); burst(w.getBoundingClientRect()); toast('Założono skin'); }
};

/* ---------- serwery ---------- */
function renderServers() {
  renderWorlds();
  $('#srvList').innerHTML = S.servers.map((s, i) => `
    <div class="card" data-host="${esc(s.host)}"><div class="srv"><img alt="" src=""><div><h4>${esc(s.name)}</h4>
      <small>${esc(s.host)}</small></div></div><small class="st"><i class="dot"></i>sprawdzam…</small>
      <div class="acts"><button class="btn" data-join="${i}">Dołącz</button><button class="btn danger" data-rm="${i}">Usuń</button></div></div>`).join('')
    || '<p class="empty">Dodaj swój pierwszy serwer powyżej.</p>';
}
async function pingAll() {
  for (const c of $$('#srvList .card')) api.ping(c.dataset.host).then(r => {
    c.querySelector('.st').innerHTML = r.online
      ? `<i class="dot on"></i>${r.players?.online ?? '?'}/${r.players?.max ?? '?'} graczy · ${esc(r.version || '')}` : '<i class="dot off"></i>offline';
    if (r.icon) c.querySelector('img').src = r.icon;
  });
}
$('#srvAdd').onclick = async () => {
  const name = $('#srvName').value.trim(), host = $('#srvHost').value.trim();
  if (!host) return; S = await api.saveServers([...S.servers, { name: name || host, host }]);
  $('#srvName').value = $('#srvHost').value = ''; renderServers(); pingAll();
};
$('#srvList').onclick = async e => {
  const j = e.target.closest('[data-join]'), r = e.target.closest('[data-rm]');
  if (r) { S = await api.saveServers(S.servers.filter((_, i) => i !== +r.dataset.rm)); renderServers(); pingAll(); }
  if (j) { const [host, port] = S.servers[+j.dataset.join].host.split(':'); go('home'); play({ host, port: port || '25565' }); }
};

/* ---------- nowości ---------- */
let newsLoaded = false;
async function loadNews() {
  if (newsLoaded) return;
  const n = await api.news(); if (!n.length) { $('#newsList').innerHTML = '<p class="glass empty">Nie udało się pobrać nowości. Sprawdź połączenie.</p>'; return; }
  newsLoaded = true;
  $('#newsList').innerHTML = n.map(x => `<article class="glass news">${x.img ? `<img src="${esc(x.img)}" alt="">` : ''}<div>
    <small>${esc(x.version)} · ${esc(x.type)}</small><h4>${esc(x.title)}</h4><p>${esc(x.text)}</p></div></article>`).join('');
}

/* ---------- konta ---------- */
const modal = $('#modal'), err = $('#err');
function renderAccounts() {
  $('#accList').innerHTML = S.accounts.map(a => `<li class="${a.id === S.activeId ? 'on' : ''}" data-id="${a.id}">
    <img src="${head(a.name)}" data-head="${esc(a.name)}" alt=""><div><strong>${esc(a.name)}</strong><small>${a.type === 'microsoft' ? 'Microsoft · premium' : 'Offline'}</small></div>
    <button class="del" data-delacc="${a.id}" aria-label="Usuń konto">${Ico('close', 12)}</button></li>`).join('')
    || '<li style="cursor:default;color:var(--mute)">Brak kont.</li>';
}
const openModal = () => { err.textContent = ''; modal.hidden = false; };
$('#accountBtn').onclick = openModal; $('#closeModal').onclick = () => modal.hidden = true;
modal.onclick = e => { if (e.target === modal) modal.hidden = true; };
$$('[data-mtab]').forEach(t => t.onclick = () => {
  $$('[data-mtab]').forEach(x => x.classList.toggle('on', x === t));
  $('#mt-ms').classList.toggle('on', t.dataset.mtab === 'ms'); $('#mt-off').classList.toggle('on', t.dataset.mtab === 'off');
});
$('#accList').onclick = async e => {
  const d = e.target.closest('[data-delacc]'), li = e.target.closest('li[data-id]');
  if (d) S = await api.removeAccount(d.dataset.delacc); else if (li) S = await api.setActive(li.dataset.id);
  render(); loadSkin(); if (!d && li) toast('Przełączono na ' + active()?.name);
};
function renderSaved() {
  $('#savedCount').textContent = S.accounts.length;
  $('#savedList').innerHTML = S.accounts.map(a => `<button class="sv ${a.id === S.activeId ? 'on' : ''}" data-sw="${a.id}" title="${esc(a.name)}">
    <img src="${head(a.name)}" data-head="${esc(a.name)}" alt=""><span>${esc(a.name)}</span></button>`).join('') +
    '<button class="sv add" data-sw="+" aria-label="Dodaj konto"><i>+</i><span>Dodaj</span></button>';
}
$('#savedList').onclick = async e => {
  const b = e.target.closest('[data-sw]'); if (!b) return;
  if (b.dataset.sw === '+') return openModal();
  if (b.dataset.sw === S.activeId) return;
  S = await api.setActive(b.dataset.sw); customSkin = null; render(); loadSkin(); toast('Przełączono na ' + active()?.name);
  burst(b.getBoundingClientRect());
};
async function done(r) { if (r.error) { err.textContent = r.error; return; } S = r.state; customSkin = null; render(); loadSkin(); modal.hidden = true; }
$('#msLogin').onclick = async () => { $('#msLogin').disabled = true; await done(await api.loginMs()); $('#msLogin').disabled = false; };
$('#addOff').onclick = async () => { const r = await api.addOffline($('#nick').value.trim()); if (!r.error) $('#nick').value = ''; done(r); };
$('#nick').onkeydown = e => { if (e.key === 'Enter') $('#addOff').click(); };

/* ---------- start gry ---------- */
const log = $('#log'), addLog = t => { log.textContent += t + '\n'; log.scrollTop = log.scrollHeight; };
async function play(server) {
  if (!active()) return openModal();
  burst($('#play').getBoundingClientRect(), 60); document.body.classList.add('shake'); setTimeout(() => document.body.classList.remove('shake'), 400);
  log.textContent = ''; const r = await api.launch(server ? { server } : {}); if (r?.error) addLog(r.error);
}
$('#play').onclick = () => play();
api.onLog(addLog);
api.onStats(st => { S = st; stats(); });
api.onProgress(p => { $('#bar').classList.add('on'); $('#barFill').style.width = p.pct + '%'; $('#barLabel').textContent = `${p.label} · ${p.pct}%`; });
api.onStatus(async s => {
  $('#play').disabled = s !== 'idle';
  $('#playLabel').textContent = s === 'idle' ? 'GRAJ' : s === 'launching' ? 'START…' : 'W GRZE';
  if (s !== 'launching') setTimeout(() => $('#bar').classList.remove('on'), 800);
  if (s === 'idle') { INST = await api.installed(); render(); }
});

/* ---------- iskry ---------- */
(() => {
  const c = $('#embers'), x = c.getContext('2d'); let w, h;
  const fit = () => { w = c.width = innerWidth; h = c.height = innerHeight; }; addEventListener('resize', fit); fit();
  const mk = init => ({ x: Math.random() * w, y: init ? Math.random() * h : h + 10, s: [3, 4, 6][Math.random() * 3 | 0], v: .3 + Math.random() * .8, d: Math.random() * 6.28 });
  const ps = Array.from({ length: 90 }, () => mk(true));
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  (function tick() {
    x.clearRect(0, 0, w, h);
    if (S?.settings.embers) {
      const snow = !!THEMES[S.settings.theme]?.xmas && xmasOn();
      for (const p of ps) {
        if (snow) { p.y += p.v * 1.1; p.d += .015; p.x += Math.sin(p.d) * .6; }
        else { p.y -= p.v; p.d += .02; p.x += Math.sin(p.d) * .4; }
        x.globalAlpha = snow ? .85 : Math.max(0, Math.min(.7, p.y / h));
        x.fillStyle = THEMES[S.settings.theme]?.ember || '#ffb36b';
        const sz = snow ? Math.max(2, p.s - 1) : p.s;
        x.fillRect(p.x | 0, p.y | 0, sz, sz);
        if (snow ? p.y > h + 10 : p.y < -10) Object.assign(p, mk(false), snow ? { y: -10 } : {});
      }
    }
    requestAnimationFrame(tick);
  })();
})();

/* ---------- loadery ---------- */
let LDR = 'fabric', ldrReq = 0;
const LNAME = { fabric: 'Fabric', quilt: 'Quilt', forge: 'Forge', neoforge: 'NeoForge' };
function renderLoaders() {
  loadLoaderMc();
  const fab = INST.filter(v => v.base).map(v => ({ id: v.id, name: /quilt/i.test(v.id) ? 'Quilt' : /fabric/i.test(v.id) ? 'Fabric' : 'Modyfikowana', mc: v.base, sz: fmtSize(v.size), del: 'data-del' }));
  const fg = (S.forge || []).map(f => ({ id: f.id, name: LNAME[f.loader] + ' ' + f.lv, mc: f.mc, sz: 'instalator', del: 'data-delforge' }));
  $('#ldrList').innerHTML = [...fab, ...fg].map(x => `<div class="card ${x.id === S.settings.version ? 'sel' : ''}"><h4>${esc(x.name)}</h4>
    <small>Minecraft ${esc(x.mc)} · ${esc(x.sz)}</small><div class="acts"><button class="btn" data-use="${esc(x.id)}">${x.id === S.settings.version ? 'Wybrany' : 'Wybierz'}</button>
    <button class="btn danger" ${x.del}="${esc(x.id)}">Usuń</button></div></div>`).join('') || '<p class="empty">Brak profili z loaderem.</p>';
}
async function loadLoaderMc() {
  const id = ++ldrReq, sel = $('#ldrMc'), keep = sel.value;
  sel.innerHTML = '<option>Wczytuję…</option>'; sel.disabled = $('#ldrVer').disabled = $('#ldrInstall').disabled = true;
  const r = await api.loaderMc(LDR); if (id !== ldrReq) return;
  if (r.error || !r.versions.length) { sel.innerHTML = `<option>${esc(r.error || 'Brak wersji')}</option>`; $('#ldrVer').innerHTML = ''; $('#ldrInfo').textContent = 'niedostępny'; return; }
  sel.innerHTML = r.versions.map(v => `<option>${esc(v)}</option>`).join('');
  sel.value = r.versions.includes(keep) ? keep : r.versions[0]; sel.disabled = false;
  loadLoaderVersions();
}
async function loadLoaderVersions() {
  const id = ++ldrReq, sel = $('#ldrVer'); sel.innerHTML = '<option>Wczytuję…</option>'; sel.disabled = $('#ldrInstall').disabled = true;
  const r = await api.loaderVersions(LDR, $('#ldrMc').value); if (id !== ldrReq) return;
  if (r.error) { sel.innerHTML = `<option>${esc(r.error)}</option>`; $('#ldrInfo').textContent = 'niedostępny'; return; }
  sel.innerHTML = r.versions.map(v => `<option value="${esc(v.id)}">${esc(v.id)}${v.stable ? ' · stabilna' : ''}</option>`).join('');
  sel.value = (r.versions.find(v => v.stable) || r.versions[0]).id; $('#ldrInfo').textContent = r.versions.length + ' wersji';
  sel.disabled = $('#ldrInstall').disabled = false;
}
$('#loaderPick').onclick = e => { const b = e.target.closest('[data-loader]'); if (!b) return;
  LDR = b.dataset.loader; $$('[data-loader]').forEach(x => x.classList.toggle('on', x === b)); loadLoaderMc(); };
$('#ldrMc').onchange = loadLoaderVersions;
$('#ldrInstall').onclick = async e => {
  const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Instaluję…';
  const r = await api.installLoader(LDR, $('#ldrMc').value, $('#ldrVer').value);
  btn.disabled = false; btn.textContent = 'Zainstaluj'; $('#bar').classList.remove('on');
  if (r.error) return toast(r.error);
  S = r.state; INST = await api.installed(); render(); renderLoaders(); burst(btn.getBoundingClientRect(), 40);
  toast(`${LNAME[LDR]} zainstalowany – kliknij GRAJ`);
};
$('#ldrList').addEventListener('click', async e => {
  const d = e.target.closest('[data-delforge]'); if (d) { S = await api.removeForge(d.dataset.delforge); render(); renderLoaders(); }
  if (e.target.closest('[data-use],[data-del]')) setTimeout(renderLoaders, 300);
});

/* ---------- pluginy ---------- */
let ptype = 'mod', pTimer, pReq = 0;
function ctx() {
  const v = S.settings.version, f = (S.forge || []).find(x => x.id === v);
  if (f) return { mc: f.mc, loader: f.loader };
  const i = INST.find(x => x.id === v);
  if (i?.base) return { mc: i.base, loader: /quilt/i.test(v) ? 'quilt' : /fabric/i.test(v) ? 'fabric' : null };
  return { mc: v, loader: null };
}
function pctx() {
  const c = ctx();
  $('#pctx').innerHTML = c.loader ? `Pokazujemy pluginy dla <b>${LNAME[c.loader]}</b> · Minecraft <b>${esc(c.mc)}</b>`
    : `Wybrana wersja <b>${esc(c.mc || '–')}</b> nie ma loadera. <button class="link" id="toLdr">Zainstaluj loader</button>, aby mody działały.`;
  $('#toLdr')?.addEventListener('click', () => go('loaders'));
}
async function searchPlugins() {
  const id = ++pReq, c = ctx(); $('#plist').innerHTML = '<p class="empty">Szukam…</p>';
  const r = await api.modsSearch($('#pq').value.trim(), c.mc, c.loader, ptype); if (id !== pReq) return;
  if (r.error) { $('#plist').innerHTML = `<p class="empty">${esc(r.error)}</p>`; return; }
  const fmtN = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' mln' : n > 1e3 ? (n / 1e3 | 0) + ' tys.' : n;
  $('#plist').innerHTML = r.hits.map(h => `<div class="pi"><img src="${esc(h.icon || '')}" alt="" loading="lazy">
    <div><h4>${esc(h.title)}</h4><p>${esc(h.desc)}</p><small>${esc(h.author)} · ${fmtN(h.downloads)} pobrań</small></div>
    <button class="btn" data-inst="${esc(h.id)}">Instaluj</button></div>`).join('') || '<p class="empty">Brak wyników dla tej wersji.</p>';
}
$('#pq').oninput = () => { clearTimeout(pTimer); pTimer = setTimeout(searchPlugins, 350); };
$$('[data-ptype]').forEach(b => b.onclick = () => { ptype = b.dataset.ptype; $$('[data-ptype]').forEach(x => x.classList.toggle('on', x === b)); searchPlugins(); });
$$('[data-ptab]').forEach(b => b.onclick = () => {
  $$('[data-ptab]').forEach(x => x.classList.toggle('on', x === b));
  ['browse', 'mine', 'import'].forEach(t => $('#pp-' + t).classList.toggle('on', b.dataset.ptab === t));
});
$('#dcTop').onclick = $('#dcSet').onclick = () => api.openDiscord();
const KIND = { modpack: 'Modpack', resourcepack: 'Paczka zasobów', mods: 'Mody' };
$('#packPick').onclick = async () => {
  const b = $('#packPick'); b.disabled = true; b.textContent = 'Wgrywam…';
  const r = await api.packImport(); $('#bar').classList.remove('on'); b.disabled = false; b.textContent = 'Wybierz plik…';
  if (r.canceled) return;
  $('#packRes').innerHTML = r.results.map(x => {
    if (x.error) return `<div class="pi off"><i class="jar">ERR</i><div><h4>${esc(x.file)}</h4><p>${esc(x.error)}</p></div></div>`;
    const info = [x.mc && 'Minecraft ' + esc(x.mc), x.loader && esc(x.loader) + (x.loaderVersion ? ' ' + esc(x.loaderVersion) : '')].filter(Boolean).join(' · ');
    const warn = (x.errors || []).length ? `<p>${esc(x.errors.slice(0, 3).join(' · '))}</p>` : '';
    const hint = x.kind === 'modpack' && info ? `<p>Wymaga: ${info}. Zainstaluj ten loader w zakładce Loadery.</p>` : '';
    return `<div class="pi"><i class="jar">OK</i><div><h4>${esc(x.name)}</h4><small>${KIND[x.kind] || ''} · wgrano plików: ${x.files}</small>${hint}${warn}</div></div>`;
  }).join('');
  if (r.results.some(x => !x.error)) { burst($('#packPick').getBoundingClientRect(), 30); toast('Paczka wgrana'); listMods(); }
};
$('#plist').onclick = async e => {
  const b = e.target.closest('[data-inst]'); if (!b) return; const c = ctx();
  b.disabled = true; b.textContent = 'Pobieram…';
  const r = await api.modsInstall(b.dataset.inst, c.mc, c.loader, ptype); $('#bar').classList.remove('on');
  if (r.error) { b.disabled = false; b.textContent = 'Instaluj'; return toast(r.error); }
  b.textContent = 'Zainstalowano'; b.classList.add('ghost'); burst(b.getBoundingClientRect(), 30); toast('Dodano ' + r.file); listMods();
};
async function listMods() {
  const l = await api.modsList(); $('#modCount').textContent = l.length;
  $('#mlist').innerHTML = l.map(m => `<div class="pi ${m.on ? '' : 'off'}"><i class="jar">JAR</i><div><h4>${esc(m.file.replace(/\.disabled$/, ''))}</h4>
    <small>${fmtSize(m.size)} · ${m.on ? 'włączony' : 'wyłączony'}</small></div>
    <input type="checkbox" class="sw" data-tog="${esc(m.file)}" ${m.on ? 'checked' : ''} aria-label="Włącz ${esc(m.file)}">
    <button class="btn danger" data-mdel="${esc(m.file)}">Usuń</button></div>`).join('')
    || '<p class="empty">Brak zainstalowanych pluginów. <button class="link" data-openmods>Otwórz folder mods</button></p>';
}
$('#mlist').onclick = async e => {
  const t = e.target.closest('[data-tog]'), d = e.target.closest('[data-mdel]');
  if (e.target.closest('[data-openmods]')) api.openFolder('mods');
  if (t) { await api.modsToggle(t.dataset.tog); listMods(); }
  if (d && confirm('Usunąć ' + d.dataset.mdel + '?')) { await api.modsDelete(d.dataset.mdel); listMods(); }
};

/* ---------- efekty ---------- */
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
const FX = (() => {
  const c = $('#fx'), x = c.getContext('2d'); let w, h; const ps = [], stars = [];
  const fit = () => { w = c.width = innerWidth; h = c.height = innerHeight; }; addEventListener('resize', fit); fit();
  const col = () => { const t = THEMES[S?.settings.theme] || THEMES.twilight; return [t.accent, t.accent2, t.ember, '#ffffff'][Math.random() * 4 | 0]; };
  let lx = 0, ly = 0;
  addEventListener('mousemove', e => {
    if (reduced || !S?.settings.embers) return;
    const d = Math.hypot(e.clientX - lx, e.clientY - ly); if (d < 14) return; lx = e.clientX; ly = e.clientY;
    ps.push({ x: lx, y: ly, vx: (Math.random() - .5) * .6, vy: -Math.random() * .6, life: 1, s: 3, c: col(), g: 0 });
  });
  function add(x0, y0, n) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 2 + Math.random() * 5;
      ps.push({ x: x0, y: y0, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, life: 1, s: [3, 4, 5][i % 3], c: col(), g: .18 }); }
  }
  (function tick() {
    x.clearRect(0, 0, w, h);
    if (!reduced && S?.settings.embers && Math.random() < .006 && stars.length < 2)
      stars.push({ x: Math.random() * w * .8 + w * .2, y: Math.random() * h * .3, v: 9 + Math.random() * 5, life: 1 });
    for (let i = stars.length - 1; i >= 0; i--) { const s = stars[i]; s.x -= s.v; s.y += s.v * .45; s.life -= .015;
      const g = x.createLinearGradient(s.x, s.y, s.x + 90, s.y - 40); g.addColorStop(0, `rgba(255,255,255,${s.life})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.strokeStyle = g; x.lineWidth = 2; x.beginPath(); x.moveTo(s.x, s.y); x.lineTo(s.x + 90, s.y - 40); x.stroke();
      if (s.life <= 0) stars.splice(i, 1); }
    for (let i = ps.length - 1; i >= 0; i--) { const p = ps[i];
      p.x += p.vx; p.y += p.vy; p.vy += p.g; p.life -= .022;
      x.globalAlpha = Math.max(0, p.life); x.fillStyle = p.c; x.fillRect(p.x | 0, p.y | 0, p.s, p.s);
      if (p.life <= 0) ps.splice(i, 1); }
    x.globalAlpha = 1; requestAnimationFrame(tick);
  })();
  return { add };
})();
function burst(r, n = 26) { if (!reduced && r) FX.add(r.left + r.width / 2, r.top + r.height / 2, n); }
let toastT; function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2200); }
document.addEventListener('click', e => { const b = e.target.closest('.pill,.btn,.chipf,.theme'); if (b) burst(b.getBoundingClientRect(), 10); });
$('#play').addEventListener('mousemove', e => { const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', (e.clientX - r.left) + 'px'); e.currentTarget.style.setProperty('--my', (e.clientY - r.top) + 'px'); });

/* ---------- ekran ładowania ---------- */
const splashDone = new Promise(res => {
  const dur = 2000 + Math.random() * 2000, t0 = performance.now(), fill = $('#spFill');
  const tips = ['Wieszanie lampek…', 'Ubieranie choinki…', 'Pakowanie prezentów…', 'Lepienie bałwana…', 'Mikołaj już jedzie…'];
  (function step(now) {
    const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 2.2);
    fill.style.width = (e * 100).toFixed(1) + '%';
    $('#spTip').textContent = tips[Math.min(tips.length - 1, p * tips.length | 0)];
    p < 1 ? requestAnimationFrame(step) : res();
  })(t0);
});
splashDone.then(() => { $('#splash').classList.add('out'); setTimeout(() => $('#splash').remove(), 600); });

/* ---------- start ---------- */
(async () => {
  S = await api.state(); S.wardrobe ||= []; applyTheme(); initSkin(); render(); loadSkin();
  INST = await api.installed(); render();
  const r = await api.versions(); if (r.error) addLog(r.error); else { MAN = r.versions; render(); }
})();
/* ---------- Święta: odliczanie + kalendarz adwentowy ---------- */
const ADVENT = [
  ['życzenia','Niech każdy dzień grudnia będzie jak świeżo wykopany diament. Wesołego Adwentu!'],
  ['wyzwanie','Zbuduj w Minecrafcie bałwana z dyni i śniegu – im bardziej krzywy, tym lepszy.'],
  ['ciekawostka','Choinki w grze nie ma, ale świerk z 4 pni i trochę świecących kamieni daje świetny efekt.'],
  ['życzenia','Samych zielonych creeperów… czyli takich, które nie wybuchają. Spokojnego wieczoru!'],
  ['wyzwanie','Dziś przetrwaj całą noc w igloo. Bez łóżka. Powodzenia!'],
  ['pomysł','Postaw latarnie wzdłuż drogi do domu – światełka na ścieżce to najprostsza świąteczna dekoracja.'],
  ['Mikołajki','Mikołaj ma dla Ciebie prezent: stack chleba i jeden wymarzony enchant. Zasłużyłeś!'],
  ['ciekawostka','Śnieg w Minecrafcie topi się tylko od źródeł światła – pochodnia to jego wróg numer jeden.'],
  ['wyzwanie','Zrób piernikowy domek: ciemny dąb, pomarańczowa terakota i białe płytki jako lukier.'],
  ['życzenia','Niech Twój ping będzie niski, a serwer pełen dobrych ludzi. Wesołych Świąt!'],
  ['pomysł','Ustaw nutblocki i zagraj kolędę przy kominku – sprawdź, jak długo wytrzymają sąsiedzi.'],
  ['wyzwanie','Zbuduj sanie z łodzi i pociągnij je za sobą na lodzie. Niebieski lód jest najszybszy!'],
  ['ciekawostka','Najszybszy sposób na zimowe podróże: łódź na lodzie. Reniferów nie ma, ale lód zastępuje sanie.'],
  ['życzenia','Życzę Ci pełnego ekwipunku, pustej kolejki do pieca i zero lagów w święta!'],
  ['pomysł','Powieś na ścianie zdjęcia ze zrzutów ekranu – ramki na ścianę to świetna galeria wspomnień.'],
  ['wyzwanie','Zaproś kolegę i zbudujcie razem największą choinkę, jaką widział Wasz świat.'],
  ['życzenia','Niech pod choinką czeka na Ciebie nowa wersja Minecrafta i dużo wolnego czasu na granie.'],
  ['ciekawostka','Wigilia to wyjątkowy dzień – zostaw puste miejsce przy stole, a w grze – wolne miejsce w ekwipunku na prezenty.'],
  ['pomysł','Ozdób dom świecącymi jagodami i latarniami morskimi – tak świeci się całe miasteczko.'],
  ['wyzwanie','Dziś zrób wymianę ze wsiarzem: sprzedaj 20 pszenicy za szmaragd i kup sobie ciasteczko.'],
  ['życzenia','Niech 2027 będzie rokiem wielkich budowli, epickich przygód i samych legendarnych dropów!'],
  ['wyzwanie','Przejdź cały dzień bez zabijania ani jednego moba. Pokój na świecie zaczyna się od Ciebie.'],
  ['pomysł','Ostatnie przygotowania: zrób zapas ciastek, pieczonych ziemniaków i ciepłego ubrania na zimę.'],
  ['ciekawostka','Dziś dzień przed Wigilią – dobry moment na ostatni spacer po świecie i podziwianie ośnieżonych krajobrazów.'],
  ['Wigilia','Wesołych Świąt! Niech ten wieczór będzie pełen spokoju, rodziny i dobrych chwil. Z Minecraftem czy bez – wszystkiego najlepszego od KOLOPA!']
];
function advOpened() { try { return JSON.parse(localStorage.getItem('kolopa_advent26') || '[]'); } catch { return []; } }
function renderXmasBottom() {
  const n = new Date(), inDec = n.getMonth() === 11, today = inDec ? n.getDate() : 0;
  const base = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  const y = (n.getMonth() === 11 && n.getDate() > 26) ? n.getFullYear() + 1 : n.getFullYear();
  const d = Math.ceil((new Date(y, 11, 24) - base) / 864e5);
  if (d <= 0) $('#xbDays').innerHTML = Ico('tree', 40); else $('#xbDays').textContent = d;
  $('#xbLabel').textContent = d <= 0 ? 'Wesołych Świąt!' : d === 1 ? 'dzień do Wigilii' : 'dni do Wigilii';
  const opened = advOpened();
  $('#advInfo').textContent = inDec ? `otwarte: ${opened.length}/24 · dziś: ${Math.min(today, 24)} grudnia` : 'okienka otworzą się w grudniu';
  $('#advGrid').innerHTML = ADVENT.map((_, i) => {
    const day = i + 1, locked = !inDec || day > today, op = opened.includes(day);
    return `<button class="adv-door ${op ? 'open' : ''} ${day === today ? 'today' : ''}" data-day="${day}" ${locked ? 'disabled' : ''} title="${locked ? 'Jeszcze zamknięte' : 'Otwórz okienko ' + day}">${day}</button>`;
  }).join('');
}
$('#advGrid').addEventListener('click', e => {
  const b = e.target.closest('.adv-door'); if (!b || b.disabled) return;
  const day = +b.dataset.day, [kind, text] = ADVENT[day - 1], opened = advOpened();
  if (!opened.includes(day)) { opened.push(day); try { localStorage.setItem('kolopa_advent26', JSON.stringify(opened)); } catch {} }
  $('#advTitle').textContent = `Okienko ${day} grudnia`; $('#advKind').textContent = kind; $('#advText').textContent = text;
  $('#advIcon').innerHTML = Ico(day === 24 ? 'tree' : ['gift', 'star', 'bell', 'cookie', 'deer', 'flake'][day % 6], 64);
  $('#advModal').hidden = false; burst(b.getBoundingClientRect(), 45); renderXmasBottom();
});
$('#closeAdv').addEventListener('click', () => { $('#advModal').hidden = true; });
$('#advModal').addEventListener('click', e => { if (e.target.id === 'advModal') $('#advModal').hidden = true; });
renderXmasBottom(); setInterval(renderXmasBottom, 3600e3);

/* ---------- muzyka: YouTube Music (oficjalny odtwarzacz osadzony, bez logowania) + hity 30 s (Deezer) + pełne utwory indie (Audius) ---------- */
const MP = { list: [], i: -1, playing: false, audio: new Audio(), vol: .6, fails: 0, busy: false, q: '', src: 'yt', sleep: 0, sleepT: null };
MP.audio.preload = 'none'; MP.audio.volume = MP.vol;
const MP_APP = 'KOLOPA';
const MP_YT_KEY = 'AIzaSyD36SbUdIApNS2unm92aPkkMJ_aVD__Iq4';   // wbudowany klucz YouTube Data API (można go nadpisać własnym w panelu)
const mpLS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const mpSig = ms => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(ms) : undefined;
const mpDec = s => { const t = document.createElement('textarea'); t.innerHTML = s || ''; return t.value; };
const mpCur = () => MP.list[MP.i];

/* --- stany panelu --- */
function mpSet(state, title, sub) {
  const p = $('#musicPanel'); p.dataset.state = state; p.dataset.src = MP.src;
  $('#mbNet').hidden = state !== 'offline';
  if (state === 'loading') { title = MP.q ? 'Szukam…' : 'Ładowanie muzyki…'; sub = ''; }
  if (title !== undefined) { $('#mpMsgT').textContent = title; $('#mpMsgS').textContent = sub || ''; }
  $('#mpRetry').hidden = state !== 'error';
}
function mpIcon() { $('#mpPlay').innerHTML = Ico(MP.playing ? 'pause' : 'play', 14); }

/* --- osadzony odtwarzacz YouTube (postMessage, bez zewnętrznych skryptów) --- */
const YT = { frame: null, vid: null, t: 0, d: 0 };
function ytShow(on) { $('#mpVideo').hidden = !on; }
function ytClear() { $('#mpVideoBox').textContent = ''; YT.frame = null; YT.vid = null; YT.t = YT.d = 0; }
function ytCmd(func, args = []) { try { YT.frame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*'); } catch {} }
function ytLoad(id) {
  ytClear();
  const f = document.createElement('iframe');
  f.src = `https://www.youtube-nocookie.com/embed/${id}?enablejsapi=1&autoplay=1&controls=0&rel=0&modestbranding=1&iv_load_policy=3&disablekb=1&fs=0&playsinline=1&cc_load_policy=0`;
  f.allow = 'autoplay; encrypted-media'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.title = 'Odtwarzacz muzyki';
  f.addEventListener('load', () => {
    try { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*'); } catch {}
    setTimeout(() => ytCmd('setVolume', [Math.round(MP.vol * 100)]), 700);
  });
  $('#mpVideoBox').append(f); YT.frame = f; YT.vid = id;
}
window.addEventListener('message', e => {
  if (!YT.frame || e.source !== YT.frame.contentWindow) return;
  let d; try { d = JSON.parse(e.data); } catch { return; }
  if (d.event === 'onError') { mpFail(); return; }
  const i = d.info; if (!i || typeof i !== 'object') return;
  if (typeof i.currentTime === 'number') YT.t = i.currentTime;
  if (i.duration) YT.d = i.duration;
  if (YT.d) $('#mpFill').style.width = Math.min(100, YT.t / YT.d * 100) + '%';
  if (typeof i.playerState === 'number') {
    if (i.playerState === 1) { MP.fails = 0; MP.playing = true; mpIcon(); }
    else if (i.playerState === 2) { MP.playing = false; mpIcon(); }
    else if (i.playerState === 0) { mpLoad(MP.i + 1); mpPlay(); }
  }
});

/* --- źródła muzyki --- */
async function mpYoutube(q) {
  const key = String(mpLS.get('kolopa_ytkey', '')).trim() || MP_YT_KEY;
  if (!key) return 'nokey';
  try {
    const b = 'https://www.googleapis.com/youtube/v3/', k = encodeURIComponent(key);
    const url = q ? `${b}search?part=snippet&type=video&videoCategoryId=10&videoEmbeddable=true&maxResults=25&q=${encodeURIComponent(q)}&key=${k}`
                  : `${b}videos?part=snippet,status&chart=mostPopular&videoCategoryId=10&regionCode=PL&maxResults=25&key=${k}`;
    const r = await fetch(url, { signal: mpSig(10000) });
    if (r.status === 400 || r.status === 403) return 'badkey';
    if (!r.ok) return [];
    const j = await r.json();
    return (j.items || []).filter(x => x.status?.embeddable !== false).map(x => {
      const id = x.id?.videoId || x.id;
      return typeof id === 'string' ? { id: 'y' + id, yt: id, name: mpDec(x.snippet?.title), artist: mpDec(x.snippet?.channelTitle) + ' · YouTube' } : null;
    }).filter(Boolean);
  } catch { return []; }
}
/* --- lista, ładowanie, sterowanie --- */
function mpStopAll() { try { MP.audio.pause(); } catch {} MP.audio.removeAttribute('src'); MP.audio.load(); ytClear(); ytShow(false); }
function mpOffline() { MP.playing = false; mpIcon(); mpStopAll(); MP.list = []; MP.i = -1; mpSet('offline'); }
function mpRender() {
  const ul = $('#mpList'); ul.textContent = '';
  MP.list.forEach((t, i) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.dataset.i = i; if (i === MP.i) b.className = 'on';
    const n = document.createElement('b'), a = document.createElement('small');
    n.textContent = t.name; a.textContent = t.artist; b.append(n, a); li.append(b); ul.append(li);
  });
}
async function mpInit(q = MP.q) {
  if (MP.busy) return;
  MP.q = (q || '').trim();
  if (!navigator.onLine) return mpOffline();
  MP.busy = true; mpSet('loading');
  let l;
  l = await mpYoutube(MP.q);
  MP.busy = false;
  if (!navigator.onLine) return mpOffline();
  if (l === 'nokey') return mpSet('nokey', 'Wyszukiwanie niedostępne', 'Wklej link do utworu poniżej, aby go odtworzyć.');
  if (l === 'badkey') return mpSet('error', 'Wyszukiwanie chwilowo niedostępne', 'Skończył się dzienny limit YouTube. Wklej link do utworu poniżej.');
  const seen = new Set(); l = l.filter(t => !seen.has(t.id) && seen.add(t.id));
  if (!l.length) return MP.q ? mpSet('empty', 'Nic nie znaleziono', 'Spróbuj innej frazy.') : mpSet('error', 'Nie udało się pobrać muzyki', 'Serwer muzyczny nie odpowiada. Spróbuj za chwilę.');
  MP.list = l; MP.fails = 0; MP.i = -1; MP.playing = false; mpStopAll(); mpIcon();
  $('#mpTitle').textContent = MP.q ? `Wyniki: ${MP.q}` : 'Popularne teraz'; $('#mpSub').textContent = 'Wybierz utwór z listy'; $('#mpFill').style.width = '0';
  mpRender(); mpSet('ready');
}
function mpLoad(i) {
  if (!MP.list.length) return;
  MP.i = (i + MP.list.length) % MP.list.length; const t = mpCur();
  $('#mpTitle').textContent = t.name; $('#mpSub').textContent = t.artist; $('#mpFill').style.width = '0';
  if (t.yt) { MP.audio.pause(); MP.audio.removeAttribute('src'); ytShow(true); if (MP.playing) ytLoad(t.yt); else ytClear(); }
  else { ytClear(); ytShow(false); MP.audio.src = t.url; }
  document.querySelectorAll('#mpList button').forEach(b => b.classList.toggle('on', +b.dataset.i === MP.i));
  document.querySelector('#mpList button.on')?.scrollIntoView({ block: 'nearest' });
}
async function mpPlay() {
  if (!MP.list.length || !navigator.onLine) return;
  if (MP.i < 0) mpLoad(0);
  const t = mpCur(); MP.playing = true; mpIcon();
  if (t.yt) { if (YT.vid !== t.yt) ytLoad(t.yt); else ytCmd('playVideo'); return; }
  if (!MP.audio.getAttribute('src')) MP.audio.src = t.url;
  try { await MP.audio.play(); } catch (e) { if (e?.name !== 'AbortError') mpFail(); }
}
function mpPause() { if (mpCur()?.yt) ytCmd('pauseVideo'); MP.audio.pause(); MP.playing = false; mpIcon(); }
function mpFail() {
  if (!navigator.onLine) return mpOffline();
  if (++MP.fails >= 3) { MP.playing = false; mpIcon(); mpStopAll(); return mpSet('error', 'Nie udało się odtworzyć utworu', 'Utwór może nie mieć zgody na osadzanie. Spróbuj innego.'); }
  mpLoad(MP.i + 1); if (MP.playing) mpPlay();
}
MP.audio.addEventListener('playing', () => { MP.fails = 0; });
MP.audio.addEventListener('error', () => { if (MP.audio.getAttribute('src')) mpFail(); });
MP.audio.addEventListener('ended', () => { mpLoad(MP.i + 1); mpPlay(); });
MP.audio.addEventListener('timeupdate', () => { $('#mpFill').style.width = (MP.audio.currentTime / (MP.audio.duration || 1) * 100) + '%'; });

/* --- ulubione, wyłącznik czasowy, link --- */
function mpSleepSet(min) {
  clearTimeout(MP.sleepT); MP.sleep = min;
  $('#mpSleep').textContent = min ? `Sen: ${min} min` : 'Sen: wył.'; $('#mpSleep').classList.toggle('on', !!min);
  if (min) MP.sleepT = setTimeout(() => { mpPause(); mpSleepSet(0); }, min * 60e3);
}
function mpParseYT(s) { s = (s || '').trim(); const m = s.match(/(?:[?&]v=|youtu\.be\/|\/embed\/|\/shorts\/)([A-Za-z0-9_-]{11})/); return m ? m[1] : /^[A-Za-z0-9_-]{11}$/.test(s) ? s : null; }
async function mpPlayLink() {
  const id = mpParseYT($('#mpLink').value); if (!id) { $('#mpLink').classList.add('bad'); return; }
  $('#mpLink').classList.remove('bad');
  const t = { id: 'y' + id, yt: id, name: 'Utwór z linku', artist: 'YouTube' };
  fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`, { signal: mpSig(6000) })
    .then(r => r.json()).then(j => { t.name = mpDec(j.title); t.artist = mpDec(j.author_name) + ' · YouTube'; if (mpCur()?.id === t.id) { $('#mpTitle').textContent = t.name; $('#mpSub').textContent = t.artist; } mpRender(); }).catch(() => {});
  MP.list = [t, ...MP.list.filter(x => x.id !== t.id)]; MP.i = -1; mpRender(); mpSet('ready'); mpLoad(0); MP.playing = true; mpPlay();
  $('#mpLink').value = '';
}

/* --- zdarzenia --- */
$('#mpPlay').addEventListener('click', () => MP.playing ? mpPause() : mpPlay());
$('#mpNext').addEventListener('click', () => { mpLoad(MP.i + 1); if (MP.playing) mpPlay(); });
$('#mpPrev').addEventListener('click', () => { mpLoad(MP.i - 1); if (MP.playing) mpPlay(); });
$('#mpVol').addEventListener('input', e => { MP.vol = e.target.value / 100; MP.audio.volume = MP.vol; ytCmd('setVolume', [Math.round(MP.vol * 100)]); });
$('#mpSleep').addEventListener('click', () => mpSleepSet([0, 15, 30, 60][([0, 15, 30, 60].indexOf(MP.sleep) + 1) % 4]));
$('#mpList').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (!b) return; mpLoad(+b.dataset.i); mpPlay(); });
$('#mpForm').addEventListener('submit', e => { e.preventDefault(); MP.busy = false; mpInit($('#mpQ').value); });
$('#mpRetry').addEventListener('click', () => mpInit());
$('#mpLinkGo').addEventListener('click', mpPlayLink);
$('#mpLink').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); mpPlayLink(); } });
window.addEventListener('offline', mpOffline);
window.addEventListener('online', () => mpInit());
function musicToggle(open) {
  const p = $('#musicPanel'); open = open ?? p.hidden; p.hidden = !open;
  $('#musicBtn').setAttribute('aria-expanded', open);
  if (open) { if (p.dataset.state === 'error') mpInit(); else if (p.dataset.state !== 'offline') $('#mpQ').focus(); }
}
$('#musicBtn').addEventListener('click', () => musicToggle());
$('#musicClose').addEventListener('click', () => musicToggle(false));
mpIcon(); mpInit();
/* koniec sezonu: 25.12 o 0:00 znika motyw i kalendarz (muzyka zostaje) */
let xmasWas = xmasOn();
setInterval(() => {
  const now = xmasOn(); if (now === xmasWas) return; xmasWas = now;
  
  if (S) { applyTheme(); render(); }
}, 15e3);
