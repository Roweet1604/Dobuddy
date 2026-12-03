const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('quickApi', {
  addTask: (input) => ipcRenderer.invoke('task:add', input),
  close: () => ipcRenderer.send('quickadd:close'),
});
