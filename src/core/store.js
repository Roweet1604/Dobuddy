const fs = require('node:fs');
const path = require('node:path');

// My Avatar uses one of the other six as its body.
const AVATAR_BASES = ['acrobat', 'bolt', 'nova', 'wren', 'theo', 'ohm'];
const MASCOTS = [...AVATAR_BASES, 'avatar'];
// How My Avatar's photo is drawn: as taken, or with a light or strong cartoon look.
const AVATAR_STYLES = ['natural', 'soft', 'strong'];
// Blend the face into the costume, or replace the whole head with the photo in one of these shapes and borders.
const AVATAR_MODES = ['blend', 'replace'];
const AVATAR_SHAPES = ['circle', 'rounded', 'oval'];
const AVATAR_BORDERS = ['none', 'white', 'yellow'];
// Head size in percent, whole numbers only.
const AVATAR_HEAD_SIZE = { min: 90, max: 140 };
// The quick add shortcut choices, as Electron accelerators. Off registers none.
const QUICK_ADD_KEYS = {
  'ctrl-alt-shift-t': { accelerator: 'Control+Alt+Shift+T', label: 'Ctrl + Alt + Shift + T' },
  'ctrl-shift-space': { accelerator: 'Control+Shift+Space', label: 'Ctrl + Shift + Space' },
  'ctrl-alt-n': { accelerator: 'Control+Alt+N', label: 'Ctrl + Alt + N' },
  off: { accelerator: null, label: 'Off' },
};

const DEFAULT_SETTINGS = {
  snoozeMinutes: 10,
  retryMinutes: 5,
  ignoreAfterSeconds: 60,
  maxIgnores: 3,
  dayStartTime: '07:00',
  startWithWindows: true,
  userName: '',
  mascot: 'acrobat',
  avatarBase: 'acrobat',
  avatarStyle: 'soft',
  avatarMode: 'blend',
  avatarShape: 'circle',
  avatarBorder: 'none',
  avatarHeadSize: 100,
  checkForUpdates: true,
  quietHoursEnabled: false,
  quietStart: '22:00',
  quietEnd: '07:00',
  quickAddKey: 'ctrl-alt-shift-t',
  buddyScreen: 'mouse',
  // On for everyone who has not turned it off, including data from before the setting existed.
  soundEnabled: true,
  soundVolume: 60,
  gentleMotion: false,
  // New installs show the welcome. Data saved before it existed counts as welcomed (see createStore).
  welcomeDone: false,
};

function emptyData() {
  return { tasks: [], settings: { ...DEFAULT_SETTINGS }, lastSummaryDate: null, pausedUntil: null, lastUpdateCheck: null };
}

// Loads data from a JSON file. A damaged file is kept as a backup, never overwritten.
// Settings added in later versions take their defaults, so older files load without losing anything.
// log, if given, gets { warn, error } messages.
function createStore(file, log = console) {
  let data = emptyData();

  if (fs.existsSync(file)) {
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!Array.isArray(saved.tasks)) throw new Error('tasks is not a list');
      data = { ...data, ...saved, settings: { ...DEFAULT_SETTINGS, ...saved.settings } };
      // Someone who used the app before the welcome existed has already set it up.
      if (saved.settings?.welcomeDone === undefined) data.settings.welcomeDone = true;
      // Tasks from before custom repeats have no repeatDays.
      for (const task of data.tasks) if (!Array.isArray(task.repeatDays)) task.repeatDays = [];
    } catch (error) {
      const backup = `${file}.damaged-${Date.now()}`;
      fs.copyFileSync(file, backup);
      log.error(`Could not read ${file} (${error.message}). Backup: ${backup}`);
      // Not a first run: the welcome would only confuse.
      data.settings.welcomeDone = true;
    }
  }

  // Throws a message fit to show when the disk is full or the folder cannot be written.
  function save() {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const temp = `${file}.tmp`;
      fs.writeFileSync(temp, JSON.stringify(data, null, 2));
      fs.renameSync(temp, file);
    } catch (error) {
      log.error(`Could not save ${file} (${error.message})`);
      const friendly = new Error('Dobuddy could not save your changes. Check that your disk is not full, then try again.');
      friendly.code = 'SAVE_FAILED';
      friendly.cause = error;
      throw friendly;
    }
  }

  return { data, save };
}

module.exports = {
  createStore, emptyData, DEFAULT_SETTINGS, MASCOTS, QUICK_ADD_KEYS,
  AVATAR_BASES, AVATAR_STYLES, AVATAR_MODES, AVATAR_SHAPES, AVATAR_BORDERS, AVATAR_HEAD_SIZE,
};
