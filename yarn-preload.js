// Brug voor het venster van de bol wol (renderer/yarn.html).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('yarnApi', {
  getInit: () => ipcRenderer.invoke('yarn-init'),
  getCursor: () => ipcRenderer.invoke('get-cursor'),
  move: (x, y) => ipcRenderer.send('move-yarn', x, y),
  setIgnore: (ignore) => ipcRenderer.send('yarn-ignore', ignore),
  state: (s) => ipcRenderer.send('yarn-state', s),
  onKick: (cb) => ipcRenderer.on('kick', (_e, vx, vy) => cb(vx, vy)),
  onDisplays: (cb) => ipcRenderer.on('displays-changed', (_e, info) => cb(info)),
});
