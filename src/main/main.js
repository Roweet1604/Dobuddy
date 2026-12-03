const fs = require('node:fs');
const path = require('node:path');
const {
  app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, powerMonitor, screen, dialog, shell, globalShortcut, Notification,
} = require('electron');
const { createStore, QUICK_ADD_KEYS } = require('../core/store');
const { readPhotoFile, decodeStoredPhoto, createAvatarStore, avatarChoice } = require('../core/avatar');
const { createEngine } = require('../core/engine');
const { migrateUserData, OLD_NAME } = require('../core/migrate');
const { createLog } = require('../core/log');
const { shouldCheckForUpdates } = require('../core/updates');
const { pickDisplay, screenChoices } = require('../core/screens');
const { exportTasks, parseImport, mergeTasks, createBackup } = require('../core/transfer');
const { dayKey } = require('../core/dates');
const { chimeVolume } = require('../core/sound');
const { realFolder } = require('../core/msix');
const { createUpdater } = require('./updater');

const TICK_MS = 5000;
const PAUSE_MINUTES = 60;
// A problem that keeps happening is shown again at most this often.
const WARN_EVERY_MS = 30 * 60 * 1000;
const root = path.join(__dirname, '..');
const icons = path.join(root, '../assets/icons');
const startedHidden = process.argv.includes('--hidden');
// The Microsoft Store (MSIX) build. The Store updates it, and Windows runs its startup task.
const inStore = Boolean(process.windowsStore);
// Stands in for the updater in the Store build, so electron-updater is never even loaded there.
const NO_UPDATER = { check() {}, restart() {}, readyVersion: () => null };

// Before anything reads or writes the data folder.
migrateUserData(path.join(app.getPath('appData'), OLD_NAME), app.getPath('userData'));
const userData = app.getPath('userData');
const log = createLog(path.join(userData, 'logs'));

let store;
let engine;
let avatarStore;
let updater;
let mainWindow;
let overlay;
let quickAdd;
let tray;
let trayDrawn = '';
let quitting = false;
let lastWarnedAt = 0;
let shortcut = { label: 'Off', off: true, ok: true };

// ---------- Problems ----------

// Something went wrong after start-up: log it, and tell the user once in a while, without stopping the app.
function warn(error) {
  log.error(error);
  if (Date.now() - lastWarnedAt < WARN_EVERY_MS) return;
  lastWarnedAt = Date.now();
  dialog.showMessageBox({
    type: 'warning',
    title: 'Dobuddy',
    message: error?.code === 'SAVE_FAILED' ? error.message : 'Something went wrong in Dobuddy, but your tasks are safe.',
    detail: `If it keeps happening, restart Dobuddy or report the problem with the log file from Settings > Open logs folder.\n\n${log.file}`,
  }).catch(() => {});
}

process.on('uncaughtException', warn);
process.on('unhandledRejection', (reason) => log.error(`Unhandled rejection: ${reason?.stack ?? reason}`));

function failedToStart(error) {
  log.error(error);
  dialog.showErrorBox('Dobuddy could not start',
    'Sorry, Dobuddy could not start. Try opening it again.\n\n'
    + `If it still does not start, please report the problem at github.com/Roweet1604/Dobuddy/issues and attach the log file:\n${log.file}`);
  app.exit(1);
}

// ---------- Windows ----------

function webPreferences(preload, extra = {}) {
  return { preload: path.join(__dirname, preload), contextIsolation: true, nodeIntegration: false, ...extra };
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
  mainWindow.webContents.on('render-process-gone', (_event, details) => log.error(`Main window stopped: ${details.reason}`));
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
    // The reminder chime plays without a click first.
    webPreferences: webPreferences('preload-overlay.js', { autoplayPolicy: 'no-user-gesture-required' }),
  });
  overlay.setAlwaysOnTop(true, 'screen-saver');
  overlay.setIgnoreMouseEvents(true, { forward: true });
  overlay.webContents.on('render-process-gone', (_event, details) => {
    log.error(`Overlay stopped: ${details.reason}`);
    if (!quitting) overlay.reload();
  });
  return overlay.loadFile(path.join(root, 'renderer/overlay/index.html'));
}

// Covers the screen chosen in Settings: by default the one the mouse is on.
function showOverlay() {
  const { settings } = engine.getState();
  const mouse = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const display = pickDisplay(settings.buddyScreen, screen.getAllDisplays(), screen.getPrimaryDisplay().id, mouse.id);
  overlay.setBounds(display.workArea);
  overlay.setIgnoreMouseEvents(true, { forward: true });
  overlay.showInactive();
}

// A small box for adding a task from anywhere, on the screen with the mouse. It closes when it loses focus.
function openQuickAdd() {
  if (quickAdd && !quickAdd.isDestroyed()) {
    quickAdd.show();
    quickAdd.focus();
    return;
  }
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const width = 460;
  const height = 190;
  quickAdd = new BrowserWindow({
    width,
    height,
    x: Math.round(area.x + (area.width - width) / 2),
    y: Math.round(area.y + area.height * 0.22),
    title: 'Quick add',
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    backgroundColor: '#4b2a8c',
    webPreferences: webPreferences('preload-quickadd.js'),
  });
  quickAdd.loadFile(path.join(root, 'renderer/quickadd/index.html'));
  quickAdd.once('ready-to-show', () => {
    quickAdd.show();
    quickAdd.focus();
  });
  quickAdd.on('blur', () => { if (!quickAdd.isDestroyed()) quickAdd.close(); });
}

function parentWindow() {
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
}

// ---------- State ----------

// What the main window shows: tasks and settings, plus facts about the app itself.
function fullState() {
  return {
    ...engine.getState(),
    app: { version: app.getVersion(), packaged: app.isPackaged, store: inStore, updateReady: updater.readyVersion(), shortcut },
  };
}

// mascot and avatar override the saved choice, for previews.
function sendToMascot(name, payload, mascot, avatar) {
  if (name === 'reminderDue' || name === 'dayStarted') {
    showOverlay();
    const { settings } = engine.getState();
    payload = {
      ...payload,
      userName: settings.userName,
      mascot: typeof mascot === 'string' ? mascot : settings.mascot,
      volume: chimeVolume(settings),
      gentle: settings.gentleMotion,
    };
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
    mainWindow.webContents.send('state:changed', fullState());
  }
}

function onEngineEvent(name, payload) {
  sendToMascot(name, payload);
  refreshMainWindow();
}

function maybeCheckForUpdates() {
  const now = Date.now();
  const enabled = engine.getState().settings.checkForUpdates;
  if (!shouldCheckForUpdates({ packaged: app.isPackaged, store: inStore, enabled, lastCheck: store.data.lastUpdateCheck, now })) return;
  store.data.lastUpdateCheck = now;
  store.save();
  updater.check();
}

function tick() {
  try {
    engine.tick();
    maybeCheckForUpdates();
  } catch (error) {
    warn(error);
  }
  refreshMainWindow();
  updateTray();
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
  const result = await dialog.showOpenDialog(parentWindow(), {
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
  // Only for the installed app, so that development runs are not added to startup. In the Store build the
  // package's startup task does this instead, and people switch it in Windows Settings > Apps > Startup.
  if (!app.isPackaged || inStore) return;
  app.setLoginItemSettings({
    openAtLogin: engine.getState().settings.startWithWindows,
    args: ['--hidden'],
  });
}

// The quick add shortcut from Settings. Another app may already use it, which Settings then shows.
function registerQuickAdd() {
  globalShortcut.unregisterAll();
  const choice = QUICK_ADD_KEYS[engine.getState().settings.quickAddKey] || QUICK_ADD_KEYS.off;
  let ok = true;
  if (choice.accelerator) {
    try {
      ok = globalShortcut.register(choice.accelerator, openQuickAdd);
    } catch (error) {
      log.warn(error);
      ok = false;
    }
    if (!ok) log.warn(`The quick add shortcut ${choice.label} is in use by another app`);
  }
  shortcut = { label: choice.label, off: !choice.accelerator, ok };
}

// ---------- Your data: export, import, backup ----------

async function exportToFile() {
  const result = await dialog.showSaveDialog(parentWindow(), {
    title: 'Export tasks',
    defaultPath: path.join(app.getPath('documents'), `Dobuddy tasks ${dayKey(Date.now())}.json`),
    filters: [{ name: 'Dobuddy tasks', extensions: ['json'] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  try {
    fs.writeFileSync(result.filePath, exportTasks(store.data.tasks, app.getVersion(), Date.now()));
  } catch (error) {
    log.error(error);
    return { error: 'The tasks could not be saved there. Try another folder.' };
  }
  const count = store.data.tasks.length;
  return { message: `Exported ${count} ${count === 1 ? 'task' : 'tasks'}.` };
}

async function importFromFile() {
  const result = await dialog.showOpenDialog(parentWindow(), {
    title: 'Import tasks',
    properties: ['openFile'],
    filters: [{ name: 'Dobuddy tasks', extensions: ['json'] }],
  });
  if (result.canceled || result.filePaths.length === 0) return { canceled: true };
  let parsed;
  try {
    parsed = parseImport(fs.readFileSync(result.filePaths[0], 'utf8'));
  } catch (error) {
    if (error.code) log.error(error);
    return { error: error.code ? 'That file could not be opened.' : error.message };
  }
  const { added, duplicates } = mergeTasks(store.data.tasks, parsed.tasks);
  try {
    engine.importTasks(added);
  } catch (error) {
    return { error: error.message };
  }
  setImmediate(tick);
  const parts = [`Imported ${added.length} ${added.length === 1 ? 'task' : 'tasks'}.`];
  if (duplicates) parts.push(`${duplicates} ${duplicates === 1 ? 'was' : 'were'} already on your board.`);
  if (parsed.skipped) parts.push(`${parsed.skipped} could not be read.`);
  return { message: parts.join(' '), state: fullState() };
}

function backUp() {
  try {
    createBackup(userData, Date.now());
    return { message: 'Backed up. Dobuddy keeps your 10 newest backups.' };
  } catch (error) {
    log.error(error);
    return { error: 'The backup could not be made. Check that your disk is not full.' };
  }
}

function openFolder(dir) {
  fs.mkdirSync(dir, { recursive: true });
  if (inStore) {
    const real = realFolder(dir, { execPath: process.execPath, appData: app.getPath('appData'), localAppData: process.env.LOCALAPPDATA || '' });
    if (fs.existsSync(real)) return shell.openPath(real);
  }
  return shell.openPath(dir);
}

// ---------- IPC ----------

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
      return { state: fullState() };
    });
  };

  ipcMain.handle('state:get', () => fullState());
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
    registerQuickAdd();
  });
  ipcMain.handle('avatar:get', () => avatarStore.load());
  ipcMain.handle('avatar:choose', choosePhoto);
  ipcMain.handle('screens:list', () =>
    screenChoices(screen.getAllDisplays(), screen.getPrimaryDisplay().id, engine.getState().settings.buddyScreen));
  ipcMain.handle('data:export', exportToFile);
  ipcMain.handle('data:import', importFromFile);
  ipcMain.handle('data:backup', backUp);
  ipcMain.handle('folder:logs', () => openFolder(log.dir));
  ipcMain.handle('folder:backups', () => openFolder(path.join(userData, 'backups')));
  ipcMain.on('update:restart', () => updater.restart());
  ipcMain.handle('startup:open', () => shell.openExternal('ms-settings:startupapps'));
  ipcMain.on('reminder:test', (_event, mascot, avatar) => testReminder(mascot, previewAvatar(avatar)));
  ipcMain.on('quickadd:close', () => { if (quickAdd && !quickAdd.isDestroyed()) quickAdd.close(); });

  ipcMain.on('reminder:respond', (_event, reminderId, action) => {
    if (reminderId === 'preview') {
      const name = action === 'done' ? 'taskDone' : 'taskSnoozed';
      sendToMascot(name, { closesReminder: true });
      return;
    }
    try {
      engine.respond(reminderId, action);
    } catch (error) {
      warn(error);
    }
    refreshMainWindow();
  });
  ipcMain.on('overlay:click-through', (_event, clickThrough) => {
    overlay.setIgnoreMouseEvents(Boolean(clickThrough), { forward: true });
  });
  ipcMain.on('overlay:idle', () => {
    if (!engine.hasActive()) overlay.hide();
  });
}

// ---------- Tray ----------

function createTray() {
  // tray-64.png is used on high-DPI screens.
  const icon = nativeImage.createFromPath(path.join(icons, 'tray-32.png'));
  icon.addRepresentation({ scaleFactor: 2, buffer: fs.readFileSync(path.join(icons, 'tray-64.png')) });
  tray = new Tray(icon);
  tray.on('click', openMainWindow);
  updateTray();
}

const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

// Rebuilt only when the pause, the sound or a waiting update changes.
function updateTray() {
  if (!tray) return;
  const { pausedUntil, settings } = engine.getState();
  const ready = updater.readyVersion();
  const drawn = JSON.stringify([pausedUntil, settings.soundEnabled, ready]);
  if (drawn === trayDrawn) return;
  trayDrawn = drawn;

  const run = (action) => () => {
    try {
      action();
    } catch (error) {
      warn(error);
    }
    tick();
  };
  const items = [
    { label: 'Open', click: openMainWindow },
    { label: 'Quick add task', click: openQuickAdd },
    { label: 'Test reminder', click: () => testReminder() },
    { type: 'separator' },
    pausedUntil
      ? { label: `Resume reminders (paused until ${clock(pausedUntil)})`, click: run(() => engine.resume()) }
      : { label: 'Pause reminders for 1 hour', click: run(() => engine.pause(PAUSE_MINUTES)) },
    settings.soundEnabled
      ? { label: 'Mute reminder sound', click: run(() => engine.setSound(false)) }
      : { label: 'Unmute reminder sound', click: run(() => engine.setSound(true)) },
  ];
  if (ready) items.push({ type: 'separator' }, { label: `Restart to update to ${ready}`, click: () => updater.restart() });
  items.push({ type: 'separator' }, { label: 'Quit', click: () => app.quit() });
  tray.setContextMenu(Menu.buildFromTemplate(items));
  tray.setToolTip(pausedUntil ? `Dobuddy (paused until ${clock(pausedUntil)})` : 'Dobuddy');
}

function onUpdateReady(version) {
  updateTray();
  refreshMainWindow();
  if (!Notification.isSupported()) return;
  const note = new Notification({ title: 'Dobuddy update ready', body: `Version ${version} is ready. Click to restart and update.` });
  note.on('click', () => updater.restart());
  note.show();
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

// ---------- Start ----------

async function start() {
  log.info(`Dobuddy ${app.getVersion()} starting${inStore ? ' (Microsoft Store)' : ''}`);
  store = createStore(path.join(userData, 'data.json'), log);
  avatarStore = createAvatarStore(path.join(userData, 'avatar.png'));
  engine = createEngine({ store, emit: onEngineEvent });
  updater = inStore ? NO_UPDATER : createUpdater({ log, onReady: onUpdateReady });
  registerIpc();
  await createOverlay();
  createTray();
  applyStartup();
  registerQuickAdd();
  watchPower();
  if (!startedHidden) openMainWindow();
  tick();
  setInterval(tick, TICK_MS);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (engine) openMainWindow(); });
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  // The app lives in the tray, so closing windows must not quit it.
  app.on('window-all-closed', () => {});
  app.whenReady().then(start).catch(failedToStart);
}
