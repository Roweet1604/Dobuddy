const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getState: () => ipcRenderer.invoke('state:get'),
  addTask: (input) => ipcRenderer.invoke('task:add', input),
  updateTask: (id, input) => ipcRenderer.invoke('task:update', id, input),
  deleteTask: (id) => ipcRenderer.invoke('task:delete', id),
  completeTask: (id) => ipcRenderer.invoke('task:done', id),
  reopenTask: (id) => ipcRenderer.invoke('task:reopen', id),
  saveSettings: (input, photo) => ipcRenderer.invoke('settings:save', input, photo),
  getAvatarPhoto: () => ipcRenderer.invoke('avatar:get'),
  chooseAvatarPhoto: () => ipcRenderer.invoke('avatar:choose'),
  listScreens: () => ipcRenderer.invoke('screens:list'),
  exportTasks: () => ipcRenderer.invoke('data:export'),
  importTasks: () => ipcRenderer.invoke('data:import'),
  backUp: () => ipcRenderer.invoke('data:backup'),
  openLogsFolder: () => ipcRenderer.invoke('folder:logs'),
  openBackupsFolder: () => ipcRenderer.invoke('folder:backups'),
  openStartupSettings: () => ipcRenderer.invoke('startup:open'),
  restartToUpdate: () => ipcRenderer.send('update:restart'),
  testReminder: (mascot, avatar) => ipcRenderer.send('reminder:test', mascot, avatar),
  onState: (handler) => ipcRenderer.on('state:changed', (_event, state) => handler(state)),
});
