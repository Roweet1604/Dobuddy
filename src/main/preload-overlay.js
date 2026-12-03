const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('overlayApi', {
  onEvent: (handler) =>
    ipcRenderer.on('mascot:event', (_event, name, payload) => handler(name, payload)),
  respond: (reminderId, action) => ipcRenderer.send('reminder:respond', reminderId, action),
  setClickThrough: (value) => ipcRenderer.send('overlay:click-through', value),
  idle: () => ipcRenderer.send('overlay:idle'),
});
