const { app, dialog, BrowserWindow } = require('electron');
const { autoUpdater } = require('electron-updater');

const FEED = { provider: 'github', owner: 'takigisio4-ai', repo: 'Launcherupdates', releaseType: 'release' };
let prompted = false;

function start(log = () => {}) {
  if (!app.isPackaged) return;
  autoUpdater.setFeedURL(FEED);
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', i => log(`Dostępna aktualizacja v${i.version}, pobieranie…`));
  autoUpdater.on('error', e => log('Aktualizacja: ' + (e?.message || e)));
  autoUpdater.on('update-downloaded', async i => {
    if (prompted) return; prompted = true;
    const parent = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
    const { response } = await dialog.showMessageBox(parent, {
      type: 'info', title: 'KOLOPA LAUNCHER',
      message: `Pobrano nową wersję v${i.version}`,
      detail: 'Uruchom ponownie launcher, aby zainstalować aktualizację.',
      buttons: ['Uruchom ponownie teraz', 'Później'], defaultId: 0, cancelId: 1
    });
    if (response === 0) setImmediate(() => autoUpdater.quitAndInstall(true, true));
    else prompted = false;
  });

  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  setTimeout(check, 5000);
  setInterval(check, 60 * 60 * 1000);
}

module.exports = { start };
