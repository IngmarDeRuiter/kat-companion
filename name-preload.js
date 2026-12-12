// Brug voor het venstertje "Naam geven".
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nameApi', {
  get: () => ipcRenderer.invoke('get-name'),
  save: (name) => ipcRenderer.send('set-name', name),
  cancel: () => ipcRenderer.send('close-name-window'),
});
