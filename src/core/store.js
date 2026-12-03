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
};

function emptyData() {
  return { tasks: [], settings: { ...DEFAULT_SETTINGS }, lastSummaryDate: null };
}

// Loads data from a JSON file. A damaged file is kept as a backup, never overwritten.
function createStore(file) {
  let data = emptyData();

  if (fs.existsSync(file)) {
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!Array.isArray(saved.tasks)) throw new Error('tasks is not a list');
      data = { ...data, ...saved, settings: { ...DEFAULT_SETTINGS, ...saved.settings } };
    } catch (error) {
      const backup = `${file}.damaged-${Date.now()}`;
      fs.copyFileSync(file, backup);
      console.error(`Could not read ${file} (${error.message}). Backup: ${backup}`);
    }
  }

  function save() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(data, null, 2));
    fs.renameSync(temp, file);
  }

  return { data, save };
}

module.exports = {
  createStore, emptyData, DEFAULT_SETTINGS, MASCOTS,
  AVATAR_BASES, AVATAR_STYLES, AVATAR_MODES, AVATAR_SHAPES, AVATAR_BORDERS, AVATAR_HEAD_SIZE,
};
