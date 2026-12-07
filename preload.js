const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('catApi', {
  setIgnoreMouse: (ignore) => ipcRenderer.send('set-ignore-mouse', ignore),
  moveWindow: (x, y) => ipcRenderer.send('move-window', x, y),
  getInit: () => ipcRenderer.invoke('get-init'),
  getSpriteMasks: (names) => ipcRenderer.invoke('get-sprite-masks', names),
  getCursor: () => ipcRenderer.invoke('get-cursor'),
  onDisplaysChanged: (cb) => ipcRenderer.on('displays-changed', (_e, info) => cb(info)),
  onResync: (cb) => ipcRenderer.on('resync', (_e, info) => cb(info)),
  onUpdateReady: (cb) => ipcRenderer.on('update-ready', (_e, version) => cb(version)),
  onPaused: (cb) => ipcRenderer.on('set-paused', (_e, paused) => cb(paused)),
  onCallCat: (cb) => ipcRenderer.on('call-cat', () => cb()),
});
