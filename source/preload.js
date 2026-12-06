const { contextBridge, ipcRenderer: ipc } = require('electron');
const inv = ch => (...a) => ipc.invoke(ch, ...a);
const on = ch => cb => ipc.on(ch, (_, d) => cb(d));
contextBridge.exposeInMainWorld('api', {
  state: inv('state'), versions: inv('versions'), installed: inv('installed'), deleteVersion: inv('delete-version'),
  saveSettings: inv('save-settings'), saveServers: inv('save-servers'), setActive: inv('set-active'),
  removeAccount: inv('remove-account'), addOffline: inv('add-offline'), loginMs: inv('login-ms'),
  skin: inv('skin'), pickSkin: inv('pick-skin'), ping: inv('ping'), news: inv('news'),
  saveWardrobe: inv('save-wardrobe'), setAccountSkin: inv('set-account-skin'),
  loaderVersions: inv('loader-versions'), loaderMc: inv('loader-mc'), installLoader: inv('install-loader'), removeForge: inv('remove-forge'),
  modsSearch: inv('mods-search'), modsInstall: inv('mods-install'), modsList: inv('mods-list'), modsToggle: inv('mods-toggle'), modsDelete: inv('mods-delete'),
  setupInfo: inv('setup-info'), setupPick: inv('setup-pick'), setupRun: inv('setup-run'), setupFinish: () => ipc.send('setup-finish'),
  launch: inv('launch'), musicSearch: inv('music-search'), boostCheck: inv('boost-check'), openFolder: inv('open-folder'), worlds: inv('worlds'), worldBackup: inv('world-backup'), syncServers: inv('sync-servers'), openDiscord: inv('open-discord'), packImport: inv('pack-import'), clientInfo: inv('client-info'), clientInstall: inv('client-install'), win: a => ipc.send('win', a),
  onSetupStep: on('setup-step'), onProgress: on('progress'), onLog: on('log'), onStatus: on('status'), onStats: on('stats')
});