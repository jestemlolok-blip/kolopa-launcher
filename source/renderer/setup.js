const $ = id => document.getElementById(id);
const pages = [...document.querySelectorAll('.page')];
const steps = [...document.querySelectorAll('.steps li')];

function go(n) {
  pages.forEach((p, i) => p.classList.toggle('on', i === n));
  steps.forEach((s, i) => { s.classList.toggle('on', i === n); s.classList.toggle('done', i < n); });
}

document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(Number(b.dataset.go))));
$('close').addEventListener('click', () => window.api.win('close'));

window.api.setupInfo().then(i => {
  $('root').textContent = i.root;
  $('ver').textContent = 'v' + i.version;
});

$('pick').addEventListener('click', async () => { $('root').textContent = await window.api.setupPick(); });

window.api.onSetupStep(({ i, n, label }) => {
  $('label').textContent = label;
  $('sub').textContent = `Krok ${i + 1} z ${n}`;
  $('fill').style.width = Math.round(i / n * 100) + '%';
});

async function run() {
  go(3);
  $('h3').textContent = 'Instalowanie…';
  $('finish').hidden = true; $('retry').hidden = true;
  $('fill').style.width = '0%';
  const r = await window.api.setupRun({ java: $('java').checked, java8: $('java8').checked, manifest: $('manifest').checked });
  if (r && r.ok) {
    $('fill').style.width = '100%';
    $('h3').textContent = 'Gotowe!';
    $('label').textContent = 'Wszystkie pliki zostały przygotowane.';
    $('sub').textContent = '';
    $('finish').hidden = false;
  } else {
    $('h3').textContent = 'Wystąpił błąd';
    $('label').textContent = (r && r.error) || 'Nieznany błąd';
    $('retry').hidden = false;
  }
}

$('run').addEventListener('click', run);
$('retry').addEventListener('click', run);
$('finish').addEventListener('click', () => window.api.setupFinish());
