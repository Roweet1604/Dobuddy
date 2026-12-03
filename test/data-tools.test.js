const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { exportTasks, parseImport, mergeTasks, createBackup, KEEP_BACKUPS } = require('../src/core/transfer');
const { createLog, MAX_BYTES } = require('../src/core/log');
const { shouldCheckForUpdates, DAY } = require('../src/core/updates');
const { pickDisplay, screenChoices } = require('../src/core/screens');
const datetime = require('../src/renderer/main/datetime');

const at = (day, h, m = 0) => new Date(2026, 11, day, h, m).getTime();

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dobuddy-tools-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// ---------- Export and import ----------

const saved = [
  { id: '1', title: 'Pay rent', due: at(3, 9), repeat: 'none', repeatDays: [], remindAt: at(3, 9), ignoredCount: 2, done: false, doneAt: null },
  { id: '2', title: 'Gym', due: at(3, 18), repeat: 'custom', repeatDays: [1, 4], remindAt: at(3, 18), ignoredCount: 0, done: false, doneAt: null },
  { id: '3', title: 'Old', due: at(1, 9), repeat: 'none', repeatDays: [], remindAt: at(1, 9), ignoredCount: 0, done: true, doneAt: at(1, 10) },
];

test('an export imports back with the same tasks and new ids', () => {
  const text = exportTasks(saved, '0.1.0', at(2, 12));
  assert.equal(JSON.parse(text).format, 'dobuddy-tasks');
  const { tasks, skipped } = parseImport(text);
  assert.equal(skipped, 0);
  assert.deepEqual(tasks.map((t) => [t.title, t.due, t.repeat, t.repeatDays, t.done, t.doneAt]),
    saved.map((t) => [t.title, t.due, t.repeat, t.repeatDays, t.done, t.doneAt]));
  assert.ok(tasks.every((t) => !['1', '2', '3'].includes(t.id) && t.ignoredCount === 0));
});

test('a data.json from Mascot Todo imports too', () => {
  const old = JSON.stringify({ tasks: [{ id: 'x', title: 'From before', due: at(2, 9), repeat: 'daily' }], settings: {} });
  const { tasks } = parseImport(old);
  assert.equal(tasks[0].title, 'From before');
  assert.equal(tasks[0].repeat, 'daily');
});

test('bad tasks are skipped and bad files are refused with a clear message', () => {
  const text = JSON.stringify({ tasks: [{ title: '', due: 1 }, { title: 'No time' }, { title: 'Bad days', due: 1, repeat: 'custom', repeatDays: [] }, { title: 'Fine', due: 1 }] });
  const { tasks, skipped } = parseImport(text);
  assert.deepEqual(tasks.map((t) => t.title), ['Fine']);
  assert.equal(skipped, 3);
  assert.throws(() => parseImport('not json'), /not valid JSON/);
  assert.throws(() => parseImport('{"items": []}'), /no tasks/);
  assert.throws(() => parseImport('null'), /no tasks/);
});

test('importing leaves out tasks that are already there', () => {
  const incoming = parseImport(exportTasks(saved, '0.1.0', 0)).tasks;
  const { added, duplicates } = mergeTasks(saved.slice(0, 2), incoming);
  assert.deepEqual(added.map((t) => t.title), ['Old']);
  assert.equal(duplicates, 2);
});

test('a backup copies the tasks and photo, and only the newest backups are kept', (t) => {
  const dir = tempDir(t);
  fs.writeFileSync(path.join(dir, 'data.json'), '{"tasks":[]}');
  fs.writeFileSync(path.join(dir, 'avatar.png'), 'png');
  const first = createBackup(dir, at(2, 12));
  assert.equal(fs.readFileSync(path.join(first, 'data.json'), 'utf8'), '{"tasks":[]}');
  assert.equal(fs.readFileSync(path.join(first, 'avatar.png'), 'utf8'), 'png');
  for (let i = 1; i <= KEEP_BACKUPS + 2; i++) createBackup(dir, at(2, 12) + i * 1000);
  const kept = fs.readdirSync(path.join(dir, 'backups'));
  assert.equal(kept.length, KEEP_BACKUPS);
  assert.ok(!kept.includes(path.basename(first)), 'the oldest backup is removed');
});

// ---------- Log ----------

test('the log appends lines and starts a new file past 1 MB', (t) => {
  const dir = tempDir(t);
  const log = createLog(dir, { now: () => new Date(at(2, 12)) });
  log.info('started');
  log.warn(new Error('offline'));
  const text = fs.readFileSync(log.file, 'utf8');
  assert.match(text, /INFO started\n/);
  assert.match(text, /WARN Error: offline/);
  fs.writeFileSync(log.file, 'x'.repeat(MAX_BYTES + 1));
  log.info('after');
  assert.equal(fs.readFileSync(log.file, 'utf8').trim().endsWith('INFO after'), true);
  assert.ok(fs.existsSync(path.join(dir, 'dobuddy.old.log')));
});

test('the log never throws, even when it cannot write', (t) => {
  const dir = tempDir(t);
  const blocked = path.join(dir, 'blocked');
  fs.writeFileSync(blocked, 'a file, not a folder');
  t.mock.method(console, 'error', () => {});
  assert.doesNotThrow(() => createLog(blocked).error('lost'));
});

// ---------- Update checks ----------

test('updates are checked only when installed, allowed, and not in the last day', () => {
  const now = at(2, 12);
  assert.equal(shouldCheckForUpdates({ packaged: true, enabled: true, lastCheck: null, now }), true);
  assert.equal(shouldCheckForUpdates({ packaged: false, enabled: true, lastCheck: null, now }), false);
  assert.equal(shouldCheckForUpdates({ packaged: true, enabled: false, lastCheck: null, now }), false);
  assert.equal(shouldCheckForUpdates({ packaged: true, enabled: true, lastCheck: now - DAY + 1, now }), false);
  assert.equal(shouldCheckForUpdates({ packaged: true, enabled: true, lastCheck: now - DAY, now }), true);
  assert.equal(shouldCheckForUpdates({ packaged: true, enabled: true, lastCheck: now + DAY, now }), true, 'clock moved back');
});

// ---------- Screens ----------

const displays = [{ id: 1, bounds: { width: 1920, height: 1080 } }, { id: 2, bounds: { width: 2560, height: 1440 } }];

test('the buddy appears on the chosen screen, falling back to the mouse when it is unplugged', () => {
  assert.equal(pickDisplay('mouse', displays, 1, 2).id, 2);
  assert.equal(pickDisplay('primary', displays, 1, 2).id, 1);
  assert.equal(pickDisplay('display:2', displays, 1, 1).id, 2);
  assert.equal(pickDisplay('display:9', displays, 1, 2).id, 2);
  assert.equal(pickDisplay('display:9', displays, 1, 99).id, 1);
});

test('the screen list names each screen and keeps an unplugged saved choice', () => {
  const labels = screenChoices(displays, 1, 'display:9').map((c) => c.label);
  assert.deepEqual(labels, ['The screen with the mouse', 'Main screen', 'Screen 1 (1920 × 1080, main)', 'Screen 2 (2560 × 1440)', 'A screen that is not connected now']);
  assert.equal(screenChoices(displays, 1, 'display:2').length, 4);
});

// ---------- Quick add times ----------

test('quick add offers only times still to come', () => {
  const late = datetime.quickTimes(at(2, 21)).map((c) => c.label);
  assert.deepEqual(late, ['In 1 hour', 'Tomorrow 9 AM']);
  assert.equal(datetime.quickTimes(at(2, 12))[0].ms, at(2, 13));
});
