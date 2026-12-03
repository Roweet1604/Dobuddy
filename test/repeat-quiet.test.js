const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createEngine } = require('../src/core/engine');
const { createStore, emptyData, DEFAULT_SETTINGS } = require('../src/core/store');
const { cleanRepeat, nextAfter } = require('../src/core/repeat');
const { inQuietHours, isMuted } = require('../src/core/quiet');
const board = require('../src/renderer/main/board');

const MIN = 60 * 1000;
// December 2026: the 2nd is a Wednesday, the 5th a Saturday, the 7th a Monday.
const at = (day, h, m = 0) => new Date(2026, 11, day, h, m).getTime();

function setup(start = at(2, 10)) {
  const clock = { time: start };
  const events = [];
  const store = { data: emptyData(), save() {} };
  store.data.lastSummaryDate = '2026-12-2';
  const engine = createEngine({ store, now: () => clock.time, emit: (name, payload) => events.push({ name, ...payload }) });
  const find = (id) => engine.getState().tasks.find((t) => t.id === id);
  return { engine, clock, events, store, find };
}

// ---------- Repeating tasks ----------

test('weekday tasks skip the weekend when done', () => {
  const { engine, clock, find } = setup(at(4, 10));
  const task = engine.addTask({ title: 'Standup', due: at(4, 9, 30), repeat: 'weekdays' });
  engine.completeTask(task.id);
  assert.equal(find(task.id).due, at(7, 9, 30), 'Friday moves to Monday');
  clock.time = at(7, 10);
  engine.completeTask(task.id);
  assert.equal(find(task.id).due, at(8, 9, 30), 'Monday moves to Tuesday');
});

test('weekly tasks move a week at a time, on the same weekday', () => {
  const { engine, find } = setup(at(2, 10));
  const task = engine.addTask({ title: 'Bins out', due: at(2, 19), repeat: 'weekly' });
  engine.completeTask(task.id);
  assert.equal(find(task.id).due, at(9, 19));
  assert.equal(board.repeatText(find(task.id)), 'every Wed');
});

test('custom days repeat only on the chosen days, and the first time snaps onto one', () => {
  const { engine, clock, find } = setup(at(2, 10));
  // Mon, Thu. Added on a Wednesday, so it starts on Thursday.
  const task = engine.addTask({ title: 'Gym', due: at(2, 18), repeat: 'custom', repeatDays: [4, 1, 1] });
  assert.deepEqual(find(task.id).repeatDays, [1, 4]);
  assert.equal(find(task.id).due, at(3, 18));
  clock.time = at(3, 19);
  engine.completeTask(task.id);
  assert.equal(find(task.id).due, at(7, 18), 'Thursday moves to Monday');
  assert.equal(board.repeatText(find(task.id)), 'Mon Thu');
});

test('custom repeat needs at least one valid day', () => {
  const { engine } = setup();
  assert.throws(() => engine.addTask({ title: 'Gym', due: at(2, 18), repeat: 'custom', repeatDays: [] }), /at least one day/);
  assert.throws(() => cleanRepeat('custom', [7, -1, 'x']), /at least one day/);
  assert.deepEqual(cleanRepeat('fortnightly', [1]), { repeat: 'none', repeatDays: [] });
  assert.deepEqual(cleanRepeat('daily', [1]), { repeat: 'daily', repeatDays: [] });
});

test('a repeating task is done once a day, and an unfinished one moves to its next day', () => {
  const { engine, clock, find } = setup(at(4, 10));
  const task = engine.addTask({ title: 'Review', due: at(4, 9), repeat: 'weekdays' });
  engine.completeTask(task.id);
  engine.completeTask(task.id);
  assert.equal(find(task.id).due, at(7, 9), 'the second Done the same day does nothing');
  // Left unfinished over the weekend: on Saturday it waits for Monday.
  const other = engine.addTask({ title: 'Plan', due: at(4, 16), repeat: 'weekdays' });
  clock.time = at(5, 10);
  engine.tick();
  assert.equal(find(other.id).due, at(7, 16));
});

test('daily tasks and nextAfter keep the time of day', () => {
  assert.equal(nextAfter({ repeat: 'daily', due: at(2, 7, 15) }), at(3, 7, 15));
  assert.equal(nextAfter({ repeat: 'weekdays', due: at(5, 7, 15) }), at(7, 7, 15));
});

// ---------- Quiet hours and pause ----------

test('quiet hours can run past midnight, and the same start and end mean none', () => {
  assert.equal(inQuietHours(at(2, 23), '22:00', '07:00'), true);
  assert.equal(inQuietHours(at(3, 6, 59), '22:00', '07:00'), true);
  assert.equal(inQuietHours(at(3, 7), '22:00', '07:00'), false);
  assert.equal(inQuietHours(at(2, 13), '12:00', '14:00'), true);
  assert.equal(inQuietHours(at(2, 14), '12:00', '14:00'), false);
  assert.equal(inQuietHours(at(2, 13), '09:00', '09:00'), false);
  assert.equal(isMuted(at(2, 23), { quietHoursEnabled: false, quietStart: '22:00', quietEnd: '07:00' }, null), false);
});

test('reminders wait for quiet hours to end, without counting as ignored', () => {
  const { engine, clock, events } = setup(at(2, 21));
  engine.saveSettings({ ...engine.getState().settings, quietHoursEnabled: true, quietStart: '22:00', quietEnd: '07:00' });
  const task = engine.addTask({ title: 'Late call', due: at(2, 23) });
  clock.time = at(2, 23);
  engine.tick();
  clock.time = at(3, 3);
  engine.tick();
  assert.equal(events.filter((e) => e.name === 'reminderDue').length, 0);
  // At 7:00 quiet hours end and the morning summary, which lists the late call, comes first.
  clock.time = at(3, 7);
  engine.tick();
  assert.equal(events.at(-1).name, 'dayStarted');
  assert.equal(events.at(-1).tasks[0].id, task.id);
  engine.respond(events.at(-1).reminderId, 'dismiss');
  engine.tick();
  const shown = events.filter((e) => e.name === 'reminderDue');
  assert.equal(shown.length, 1);
  assert.equal(shown[0].task.id, task.id);
  assert.equal(shown[0].task.ignoredCount, 0);
});

test('pausing for an hour closes the reminder on screen and brings it back afterwards', () => {
  const { engine, clock, events } = setup(at(2, 11));
  engine.addTask({ title: 'Report', due: at(2, 11) });
  engine.tick();
  assert.equal(events.at(-1).name, 'reminderDue');
  engine.pause(60);
  assert.equal(events.at(-1).name, 'reminderCancelled');
  assert.equal(engine.getState().pausedUntil, at(2, 12));
  clock.time = at(2, 11, 30);
  engine.tick();
  assert.equal(events.at(-1).name, 'reminderCancelled');
  clock.time = at(2, 12);
  engine.tick();
  assert.equal(events.at(-1).name, 'reminderDue');
  assert.equal(engine.getState().pausedUntil, null);
});

test('resume ends a pause at once', () => {
  const { engine, events } = setup(at(2, 11));
  engine.addTask({ title: 'Report', due: at(2, 11) });
  engine.pause(60);
  engine.resume();
  engine.tick();
  assert.equal(events.at(-1).name, 'reminderDue');
});

// ---------- New settings ----------

test('new settings save, and each one left out stays as it is', () => {
  const { engine } = setup();
  const changes = {
    checkForUpdates: false, quietHoursEnabled: true, quietStart: '21:30', quietEnd: '06:45', quickAddKey: 'ctrl-alt-n',
    buddyScreen: 'display:12345', soundEnabled: false, soundVolume: 25, gentleMotion: true, welcomeDone: true,
  };
  engine.saveSettings({ ...engine.getState().settings, ...changes });
  assert.deepEqual(engine.getState().settings, { ...DEFAULT_SETTINGS, ...changes });
  const { checkForUpdates, soundVolume, ...rest } = engine.getState().settings;
  engine.saveSettings({ ...rest, userName: 'Sam' });
  assert.equal(engine.getState().settings.checkForUpdates, false);
  assert.equal(engine.getState().settings.soundVolume, 25);
});

test('rejects invalid new settings with a clear message, saving nothing', () => {
  const { engine } = setup();
  const before = engine.getState().settings;
  const cases = [
    [{ checkForUpdates: 'yes' }, /Check for updates/],
    [{ quietHoursEnabled: 1 }, /Quiet hours/],
    [{ quietStart: '25:00' }, /quiet hours/],
    [{ quietEnd: '' }, /quiet hours/],
    [{ quickAddKey: 'ctrl-q' }, /quick add shortcut/],
    [{ quickAddKey: 'toString' }, /quick add shortcut/],
    [{ buddyScreen: 'display:abc' }, /screen for your buddy/],
    [{ soundEnabled: null }, /Sound/],
    [{ soundVolume: 101 }, /Volume/],
    [{ soundVolume: 2.5 }, /Volume/],
    [{ gentleMotion: 'on' }, /Gentle animation/],
    [{ welcomeDone: 'done' }, /Welcome/],
  ];
  for (const [change, message] of cases) {
    assert.throws(() => engine.saveSettings({ ...before, userName: 'Changed', ...change }), message, JSON.stringify(change));
  }
  assert.deepEqual(engine.getState().settings, before);
});

// ---------- Old data ----------

test('data from an older version keeps its tasks and settings, gets the new defaults and skips the welcome', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dobuddy-old-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'data.json');
  fs.writeFileSync(file, JSON.stringify({
    tasks: [{ id: 'a', title: 'Old daily', due: at(2, 9), repeat: 'daily', remindAt: at(2, 9), ignoredCount: 0, done: false, doneAt: null }],
    settings: { userName: 'Rohit', mascot: 'wren', snoozeMinutes: 15 },
    lastSummaryDate: '2026-12-2',
  }));
  const { data } = createStore(file);
  assert.equal(data.tasks[0].title, 'Old daily');
  assert.deepEqual(data.tasks[0].repeatDays, []);
  assert.equal(data.settings.userName, 'Rohit');
  assert.equal(data.settings.snoozeMinutes, 15);
  assert.equal(data.settings.welcomeDone, true);
  assert.equal(data.settings.checkForUpdates, true);
  assert.equal(data.settings.quietHoursEnabled, false);
  assert.equal(data.settings.soundVolume, 60);
  assert.equal(data.pausedUntil, null);
});

test('a brand new install shows the welcome', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dobuddy-new-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.equal(createStore(path.join(dir, 'data.json')).data.settings.welcomeDone, false);
});

test('a failed save throws a friendly message and logs the real reason', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dobuddy-save-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  // A folder where the file should be makes every write fail.
  const file = path.join(dir, 'data.json');
  const logged = [];
  const store = createStore(file, { error: (m) => logged.push(m), warn() {} });
  fs.mkdirSync(`${file}.tmp`);
  assert.throws(() => store.save(), (error) => error.code === 'SAVE_FAILED' && /could not save your changes/.test(error.message));
  assert.equal(logged.length, 1);
});
