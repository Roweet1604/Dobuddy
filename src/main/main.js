const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, powerMonitor, screen, dialog } = require('electron');
const { createStore } = require('../core/store');
const { readPhotoFile, decodeStoredPhoto, createAvatarStore, avatarChoice } = require('../core/avatar');
const { createEngine } = require('../core/engine');
const { migrateUserData, OLD_NAME } = require('../core/migrate');

const TICK_MS = 5000;
const root = path.join(__dirname, '..');
const icons = path.join(root, '../assets/icons');
const startedHidden = process.argv.includes('--hidden');

let engine;
let avatarStore;
let mainWindow;
let overlay;
let tray;
let quitting = false;

function webPreferences(preload) {
  return { preload: path.join(__dirname, preload), contextIsolation: true, nodeIntegration: false };
}

function openMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
    return;
  }
  mainWindow = new BrowserWindow({
    width: 560,
    height: 720,
    minWidth: 420,
    minHeight: 480,
    title: 'Dobuddy',
    // The installed app gets this from its .exe; this also shows it when run with npm start.
    icon: path.join(icons, 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: webPreferences('preload-main.js'),
  });
  mainWindow.loadFile(path.join(root, 'renderer/main/index.html'));
  // Closing the window keeps the app running in the tray.
  mainWindow.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    mainWindow.hide();
  });
}

function createOverlay() {
  overlay = new BrowserWindow({
    ...screen.getPrimaryDisplay().workArea,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    webPreferences: webPreferences('preload-overlay.js'),
  });
  overlay.setAlwaysOnTop(true, 'screen-saver');
  overlay.setIgnoreMouseEvents(true, { forward: true });
  return overlay.loadFile(path.join(root, 'renderer/overlay/index.html'));
}

// Covers the screen the mouse is on.
function showOverlay() {
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  overlay.setBounds(display.workArea);
  overlay.setIgnoreMouseEvents(true, { forward: true });
  overlay.showInactive();
}

// mascot and avatar override the saved choice, for previews.
function sendToMascot(name, payload, mascot, avatar) {
  if (name === 'reminderDue' || name === 'dayStarted') {
    showOverlay();
    const { settings } = engine.getState();
    payload = { ...payload, userName: settings.userName, mascot: typeof mascot === 'string' ? mascot : settings.mascot };
    if (payload.mascot === 'avatar') {
      payload.avatar = avatar || avatarChoice({
        base: settings.avatarBase,
        photo: avatarStore.load(),
        style: settings.avatarStyle,
        mode: settings.avatarMode,
        shape: settings.avatarShape,
        border: settings.avatarBorder,
        size: settings.avatarHeadSize,
      });
    }
  }
  overlay.webContents.send('mascot:event', name, payload);
}

function refreshMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('state:changed', engine.getState());
  }
}

function onEngineEvent(name, payload) {
  sendToMascot(name, payload);
  refreshMainWindow();
}

function tick() {
  engine.tick();
  refreshMainWindow();
}

function testReminder(mascot, avatar) {
  if (engine.hasActive()) return;
  sendToMascot('reminderDue', {
    reminderId: 'preview',
    task: { title: 'This is a test reminder', due: Date.now() },
    late: false,
  }, mascot, avatar);
}

// An unsaved avatar sent for a preview. Anything unexpected becomes its default.
function previewAvatar(avatar) {
  return avatar ? avatarChoice(avatar) : undefined;
}

// The normal Windows file picker. The file is checked here, and is only read from disk.
async function choosePhoto() {
  const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
  const result = await dialog.showOpenDialog(parent, {
    title: 'Choose a photo',
    properties: ['openFile'],
    filters: [{ name: 'Photos (PNG, JPG, WEBP)', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
  });
  if (result.canceled || result.filePaths.length === 0) return { canceled: true };
  try {
    return { photo: readPhotoFile(result.filePaths[0]) };
  } catch (error) {
    return { error: error.code ? 'That photo could not be opened.' : error.message };
  }
}

function applyStartup() {
  // Only for the installed app, so that development runs are not added to startup.
  if (!app.isPackaged) return;
  app.setLoginItemSettings({
    openAtLogin: engine.getState().settings.startWithWindows,
    args: ['--hidden'],
  });
}

function registerIpc() {
  // Each change returns { error } or { state } to the main window.
  const change = (channel, action) => {
    ipcMain.handle(channel, (_event, ...args) => {
      try {
        action(...args);
      } catch (error) {
        return { error: error.message };
      }
      setImmediate(tick);
      return { state: engine.getState() };
    });
  };

  ipcMain.handle('state:get', () => engine.getState());
  change('task:add', (input) => engine.addTask(input));
  change('task:update', (id, input) => engine.updateTask(id, input));
  change('task:delete', (id) => engine.deleteTask(id));
  change('task:done', (id) => engine.completeTask(id));
  change('task:reopen', (id) => engine.reopenTask(id));
  // photo: left out keeps the saved photo, null removes it, a data: URL replaces it.
  // It is checked before anything is saved.
  change('settings:save', (input, photo) => {
    if (photo) decodeStoredPhoto(photo);
    engine.saveSettings(input);
    if (photo) avatarStore.save(photo);
    else if (photo === null) avatarStore.remove();
    applyStartup();
  });
  ipcMain.handle('avatar:get', () => avatarStore.load());
  ipcMain.handle('avatar:choose', choosePhoto);
  ipcMain.on('reminder:test', (_event, mascot, avatar) => testReminder(mascot, previewAvatar(avatar)));

  ipcMain.on('reminder:respond', (_event, reminderId, action) => {
    if (reminderId === 'preview') {
      const name = action === 'done' ? 'taskDone' : 'taskSnoozed';
      sendToMascot(name, { closesReminder: true });
      return;
    }
    engine.respond(reminderId, action);
    refreshMainWindow();
  });
  ipcMain.on('overlay:click-through', (_event, clickThrough) => {
    overlay.setIgnoreMouseEvents(Boolean(clickThrough), { forward: true });
  });
  ipcMain.on('overlay:idle', () => {
    if (!engine.hasActive()) overlay.hide();
  });
}

function createTray() {
  // tray-64.png is used on high-DPI screens.
  const icon = nativeImage.createFromPath(path.join(icons, 'tray-32.png'));
  icon.addRepresentation({ scaleFactor: 2, buffer: fs.readFileSync(path.join(icons, 'tray-64.png')) });
  tray = new Tray(icon);
  tray.setToolTip('Dobuddy');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open', click: openMainWindow },
    { label: 'Test reminder', click: () => testReminder() },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]));
  tray.on('click', openMainWindow);
}

function watchPower() {
  let asleep = false;
  let locked = false;
  const update = () => {
    engine.setAway(asleep || locked);
    refreshMainWindow();
  };
  powerMonitor.on('suspend', () => { asleep = true; update(); });
  powerMonitor.on('resume', () => { asleep = false; update(); });
  powerMonitor.on('lock-screen', () => { locked = true; update(); });
  powerMonitor.on('unlock-screen', () => { locked = false; update(); });
}

// Before anything reads or writes the data folder.
migrateUserData(path.join(app.getPath('appData'), OLD_NAME), app.getPath('userData'));

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (engine) openMainWindow(); });
  app.on('before-quit', () => { quitting = true; });
  // The app lives in the tray, so closing windows must not quit it.
  app.on('window-all-closed', () => {});

  app.whenReady().then(async () => {
    const store = createStore(path.join(app.getPath('userData'), 'data.json'));
    avatarStore = createAvatarStore(path.join(app.getPath('userData'), 'avatar.png'));
    engine = createEngine({ store, emit: onEngineEvent });
    registerIpc();
    await createOverlay();
    createTray();
    applyStartup();
    watchPower();
    if (!startedHidden) openMainWindow();
    tick();
    setInterval(tick, TICK_MS);
  });
}
