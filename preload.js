const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('catApi', {
  setIgnoreMouse: (ignore) => ipcRenderer.send('set-ignore-mouse', ignore),
  moveWindow: (x, y) => ipcRenderer.send('move-window', x, y),
  getInit: () => ipcRenderer.invoke('get-init'),
  getSpriteMasks: (names) => ipcRenderer.invoke('get-sprite-masks', names),
  getCursor: () => ipcRenderer.invoke('get-cursor'),
  canPrank: process.platform === 'win32', // iconen verschuiven kan alleen op Windows
  fed: () => ipcRenderer.send('fed'),
  explained: () => ipcRenderer.send('explained'),
  toured: () => ipcRenderer.send('toured'),
  onTour: (cb) => ipcRenderer.on('tour', () => cb()),
  onHunger: (cb) => ipcRenderer.on('hunger', (_e, h) => cb(h)),
  onPrankSetting: (cb) => ipcRenderer.on('prank-setting', (_e, on) => cb(on)),
  onPrank: (cb) => ipcRenderer.on('prank', (_e, steps) => cb(steps)),
  prankStep: (i) => ipcRenderer.invoke('prank-step', i),
  onSay: (cb) => ipcRenderer.on('say', (_e, text) => cb(text)),
  onDisplaysChanged: (cb) => ipcRenderer.on('displays-changed', (_e, info) => cb(info)),
  onUpdateReady: (cb) => ipcRenderer.on('update-ready', (_e, version) => cb(version)),
  onPaused: (cb) => ipcRenderer.on('set-paused', (_e, paused) => cb(paused)),
  onName: (cb) => ipcRenderer.on('name', (_e, name) => cb(name)),
  boxInside: (inside) => ipcRenderer.send('box-inside', inside),
  onBox: (cb) => ipcRenderer.on('box', (_e, box) => cb(box)),
  onWizard: (cb) => ipcRenderer.on('wizard', (_e, on) => cb(on)),
  onCallCat: (cb) => ipcRenderer.on('call-cat', () => cb()),
});
