const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createEngine } = require('../src/core/engine');
const { createStore, emptyData } = require('../src/core/store');

const MIN = 60 * 1000;
const at = (day, h, m = 0) => new Date(2026, 11, day, h, m).getTime();

function setup(start = at(2, 10)) {
  const clock = { time: start };
  const events = [];
  const store = { data: emptyData(), save() {} };
  // Most tests are about reminders, so today's summary counts as already shown.
  store.data.lastSummaryDate = '2026-12-2';
  const engine = createEngine({
    store,
    now: () => clock.time,
    emit: (name, payload) => events.push({ name, ...payload }),
  });
  const last = () => events.at(-1);
  return { engine, clock, events, last, store };
}

test('reminds at the due time, not before', () => {
  const { engine, clock, events, last } = setup();
  engine.addTask({ title: 'Report', due: at(2, 11) });
  engine.tick();
  assert.equal(events.length, 0);
  clock.time = at(2, 11);
  engine.tick();
  assert.equal(last().name, 'reminderDue');
  assert.equal(last().late, false);
});

test('rejects an empty name or a missing time', () => {
  const { engine } = setup();
  assert.throws(() => engine.addTask({ title: '  ', due: at(2, 11) }), /task name/);
  assert.throws(() => engine.addTask({ title: 'A', due: NaN }), /date and time/);
});

test('shows one reminder at a time, earliest first', () => {
  const { engine, events, last } = setup();
  engine.addTask({ title: 'Second', due: at(2, 9) });
  engine.addTask({ title: 'First', due: at(2, 8) });
  engine.tick();
  engine.tick();
  assert.equal(events.length, 1);
  assert.equal(last().task.title, 'First');
  engine.respond(last().reminderId, 'done');
  engine.tick();
  assert.equal(last().task.title, 'Second');
});

test('done stops further reminders', () => {
  const { engine, clock, events, last } = setup();
  engine.addTask({ title: 'A', due: at(2, 10) });
  engine.tick();
  engine.respond(last().reminderId, 'done');
  assert.equal(last().name, 'taskDone');
  assert.equal(last().closesReminder, true);
  clock.time += 60 * MIN;
  engine.tick();
  assert.equal(events.length, 2);
});

test('snooze brings the reminder back after the snooze time', () => {
  const { engine, clock, events, last } = setup();
  engine.addTask({ title: 'A', due: at(2, 10) });
  engine.tick();
  engine.respond(last().reminderId, 'snooze');
  assert.equal(last().name, 'taskSnoozed');
  clock.time += 9 * MIN;
  engine.tick();
  assert.equal(events.length, 2);
  clock.time += MIN;
  engine.tick();
  assert.equal(last().name, 'reminderDue');
});

test('an ignored reminder retries, then stops after three tries', () => {
  const { engine, clock, events } = setup();
  engine.addTask({ title: 'A', due: at(2, 10) });
  for (let i = 0; i < 6; i += 1) {
    engine.tick();
    clock.time += MIN;
    engine.tick();
    clock.time += 5 * MIN;
  }
  assert.equal(events.filter((e) => e.name === 'reminderDue').length, 3);
  assert.equal(events.filter((e) => e.name === 'reminderIgnored').length, 3);
});

test('a task missed while the PC was off is marked late', () => {
  const { engine, clock, last } = setup();
  engine.addTask({ title: 'A', due: at(2, 11) });
  clock.time = at(2, 14);
  engine.tick();
  assert.equal(last().late, true);
});

test('locking the PC hides the reminder without counting it as ignored', () => {
  const { engine, clock, events, last } = setup();
  engine.addTask({ title: 'A', due: at(2, 10) });
  engine.tick();
  engine.setAway(true);
  assert.equal(last().name, 'reminderCancelled');
  clock.time += 60 * MIN;
  engine.tick();
  assert.equal(events.length, 2);
  engine.setAway(false);
  engine.tick();
  assert.equal(last().name, 'reminderDue');
  assert.equal(last().task.ignoredCount, 0);
});

test('morning summary shows once a day, after the set time', () => {
  const { engine, clock, events, last } = setup(at(3, 6));
  engine.addTask({ title: 'A', due: at(3, 15) });
  engine.tick();
  assert.equal(events.length, 0);
  clock.time = at(3, 7);
  engine.tick();
  assert.equal(last().name, 'dayStarted');
  assert.equal(last().tasks.length, 1);
  engine.respond(last().reminderId, 'dismiss');
  engine.tick();
  assert.equal(events.filter((e) => e.name === 'dayStarted').length, 1);
});

test('a daily task moves to the next day when done, once per day', () => {
  const { engine, clock, store } = setup(at(2, 9));
  const task = engine.addTask({ title: 'DSA', due: at(2, 20), repeat: 'daily' });
  engine.completeTask(task.id);
  engine.completeTask(task.id);
  assert.equal(store.data.tasks[0].due, at(3, 20));
  clock.time = at(3, 9);
  assert.equal(engine.getState().tasks[0].doneToday, false);
});

test('an unfinished daily task moves to today', () => {
  const { engine, clock, store } = setup();
  engine.addTask({ title: 'DSA', due: at(2, 20), repeat: 'daily' });
  clock.time = at(5, 9);
  store.data.lastSummaryDate = '2026-12-5';
  engine.tick();
  assert.equal(store.data.tasks[0].due, at(5, 20));
});

test('deleting the task on screen closes the reminder, and old clicks do nothing', () => {
  const { engine, events, last } = setup();
  const task = engine.addTask({ title: 'A', due: at(2, 10) });
  engine.tick();
  const { reminderId } = last();
  engine.deleteTask(task.id);
  assert.equal(last().name, 'reminderCancelled');
  engine.respond(reminderId, 'done');
  assert.equal(events.length, 2);
});

test('tasks survive a restart, and a damaged file is backed up', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  const file = path.join(dir, 'data.json');
  const first = createStore(file);
  createEngine({ store: first, emit() {} }).addTask({ title: 'Saved', due: at(2, 10) });
  assert.equal(createStore(file).data.tasks[0].title, 'Saved');

  fs.writeFileSync(file, '{broken');
  const logged = console.error;
  console.error = () => {};
  assert.equal(createStore(file).data.tasks.length, 0);
  console.error = logged;
  assert.ok(fs.readdirSync(dir).some((name) => name.includes('damaged')));
  fs.rmSync(dir, { recursive: true });
});

test('a finished task changed to daily becomes active again', () => {
  const { engine, store } = setup();
  const task = engine.addTask({ title: 'A', due: at(2, 20) });
  engine.completeTask(task.id);
  engine.updateTask(task.id, { title: 'A', due: at(2, 20), repeat: 'daily' });
  assert.equal(store.data.tasks[0].done, false);
});

const validSettings = (engine, changes) => ({ ...engine.getState().settings, ...changes });

test('saves the name for the greeting trimmed, and allows it empty', () => {
  const { engine } = setup();
  assert.equal(engine.getState().settings.userName, '');
  engine.saveSettings(validSettings(engine, { userName: '  Rohit  ' }));
  assert.equal(engine.getState().settings.userName, 'Rohit');
  engine.saveSettings(validSettings(engine, { userName: '' }));
  assert.equal(engine.getState().settings.userName, '');
});

test('saves any known mascot', () => {
  const { engine } = setup();
  assert.equal(engine.getState().settings.mascot, 'acrobat');
  for (const mascot of ['bolt', 'nova', 'wren', 'theo', 'ohm', 'acrobat']) {
    engine.saveSettings(validSettings(engine, { mascot }));
    assert.equal(engine.getState().settings.mascot, mascot);
  }
});

test('saves all settings together', () => {
  const { engine } = setup();
  engine.saveSettings({
    snoozeMinutes: '15', dayStartTime: '08:30', startWithWindows: false, userName: 'Sam', mascot: 'theo',
  });
  assert.deepEqual(engine.getState().settings, {
    ...validSettings(engine),
    snoozeMinutes: 15, dayStartTime: '08:30', startWithWindows: false, userName: 'Sam', mascot: 'theo',
  });
});

test('rejects an empty or invalid setting with a clear message', () => {
  const { engine } = setup();
  const cases = [
    [{ snoozeMinutes: '' }, /Snooze minutes/],
    [{ snoozeMinutes: '0' }, /Snooze minutes/],
    [{ snoozeMinutes: '241' }, /Snooze minutes/],
    [{ snoozeMinutes: '2.5' }, /Snooze minutes/],
    [{ snoozeMinutes: 'ten' }, /Snooze minutes/],
    [{ dayStartTime: '' }, /morning summary time/],
    [{ dayStartTime: '24:00' }, /morning summary time/],
    [{ dayStartTime: '7:00' }, /morning summary time/],
    [{ userName: 'x'.repeat(41) }, /at most 40/],
    [{ userName: undefined }, /name must be text/],
    [{ mascot: 'someone-else' }, /Choose a mascot/],
    [{ mascot: undefined }, /Choose a mascot/],
    [{ startWithWindows: 'yes' }, /Start with Windows/],
  ];
  for (const [changes, message] of cases) {
    assert.throws(() => engine.saveSettings(validSettings(engine, changes)), message, JSON.stringify(changes));
  }
});

test('one invalid setting saves nothing', () => {
  const { engine, store } = setup();
  let saves = 0;
  store.save = () => { saves += 1; };
  const before = engine.getState().settings;
  assert.throws(() => engine.saveSettings({
    snoozeMinutes: '20', dayStartTime: '09:00', startWithWindows: false, userName: 'Sam', mascot: 'not-a-mascot',
  }), /Choose a mascot/);
  assert.deepEqual(engine.getState().settings, before);
  assert.equal(saves, 0);
});
