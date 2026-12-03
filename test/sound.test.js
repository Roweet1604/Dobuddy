const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createEngine } = require('../src/core/engine');
const { createStore, emptyData, DEFAULT_SETTINGS } = require('../src/core/store');
const { chimeVolume } = require('../src/core/sound');

function setup() {
  const store = { data: emptyData(), save() {} };
  const engine = createEngine({ store, now: () => Date.now(), emit: () => {} });
  return { engine, store };
}

function tempFile(t, contents) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dobuddy-sound-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data.json');
  if (contents) fs.writeFileSync(file, JSON.stringify(contents));
  return file;
}

test('sound is on by default at 60% for a new install', (t) => {
  assert.equal(DEFAULT_SETTINGS.soundEnabled, true);
  assert.equal(DEFAULT_SETTINGS.soundVolume, 60);
  const { settings } = createStore(tempFile(t)).data;
  assert.equal(settings.soundEnabled, true);
  assert.equal(chimeVolume(settings), 60);
});

test('sound is on for existing and migrated data saved before the setting existed', (t) => {
  // As a Mascot Todo or early Dobuddy data.json looks: no sound settings at all.
  const file = tempFile(t, { tasks: [], settings: { userName: 'Rohit', mascot: 'theo' }, lastSummaryDate: null });
  const { settings } = createStore(file).data;
  assert.equal(settings.soundEnabled, true);
  assert.equal(settings.soundVolume, 60);
  assert.equal(settings.userName, 'Rohit');
});

test('someone who turned sound off keeps it off after a restart', (t) => {
  const file = tempFile(t);
  const store = createStore(file);
  createEngine({ store, emit: () => {} }).setSound(false);
  assert.equal(createStore(file).data.settings.soundEnabled, false);
});

test('Mute and Unmute change only the sound, and the next chime uses it at once', () => {
  const { engine } = setup();
  engine.saveSettings({ ...engine.getState().settings, userName: 'Sam', soundVolume: 35 });
  const before = engine.getState().settings;

  engine.setSound(false);
  assert.deepEqual(engine.getState().settings, { ...before, soundEnabled: false });
  assert.equal(chimeVolume(engine.getState().settings), 0);

  engine.setSound(true);
  assert.deepEqual(engine.getState().settings, before);
  assert.equal(chimeVolume(engine.getState().settings), 35, 'the volume is kept while muted');
});

test('the Settings toggle and volume save, and a volume of 0 is silent', () => {
  const { engine } = setup();
  engine.saveSettings({ ...engine.getState().settings, soundEnabled: false });
  assert.equal(chimeVolume(engine.getState().settings), 0);
  engine.saveSettings({ ...engine.getState().settings, soundEnabled: true, soundVolume: 0 });
  assert.equal(chimeVolume(engine.getState().settings), 0);
  engine.saveSettings({ ...engine.getState().settings, soundVolume: 100 });
  assert.equal(chimeVolume(engine.getState().settings), 100);
  assert.throws(() => engine.setSound('yes'), /Sound must be on or off/);
});

test('the version is the same in package.json, package-lock.json and the website', () => {
  const root = path.join(__dirname, '..');
  const { version } = require('../package.json');
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);
  const site = fs.readFileSync(path.join(root, 'website/script.js'), 'utf8');
  assert.match(site, new RegExp(`version: '${version.replace(/\./g, '\\.')}'`));
  assert.match(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), new RegExp(`## ${version.replace(/\./g, '\\.')}`));
});
