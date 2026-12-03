const test = require('node:test');
const assert = require('node:assert/strict');
const board = require('../src/renderer/main/board');

// Wednesday 2 December 2026, 12:00 local time.
const at = (day, hours, minutes = 0) => new Date(2026, 11, day, hours, minutes).getTime();
const NOW = at(2, 12);

function task(id, due, extra = {}) {
  return { id, title: `Task ${id}`, due, repeat: 'none', done: false, doneAt: null, doneToday: false, ...extra };
}

test('notes run overdue, then today, then upcoming, each by time', () => {
  const view = board.build([
    task('later-today', at(2, 18)),
    task('tomorrow', at(3, 9)),
    task('overdue-old', at(1, 9)),
    task('soon', at(2, 15)),
    task('overdue-today', at(2, 11)),
  ], NOW);
  assert.deepEqual(view.notes.map((n) => n.id), ['overdue-old', 'overdue-today', 'soon', 'later-today', 'tomorrow']);
  assert.deepEqual(view.notes.map((n) => n.kind), ['overdue', 'overdue', 'today', 'today', 'upcoming']);
});

test('labels show the day only when it is not today', () => {
  const time = (ms) => board.formatTime(ms);
  const view = board.build([
    task('a', at(2, 11)),
    task('b', at(1, 9)),
    task('c', at(2, 15)),
    task('d', at(3, 9)),
    task('e', at(9, 9)),
    task('f', at(2, 20), { repeat: 'daily' }),
  ], NOW);
  const meta = Object.fromEntries(view.notes.map((n) => [n.id, n.meta]));
  assert.equal(meta.a, `Overdue, ${time(at(2, 11))}`);
  assert.equal(meta.b, `Overdue, Yesterday, ${time(at(1, 9))}`);
  assert.equal(meta.c, time(at(2, 15)));
  assert.equal(meta.d, `Tomorrow, ${time(at(3, 9))}`);
  assert.equal(meta.e, board.formatWhen(at(9, 9), NOW));
  assert.notEqual(meta.e, time(at(9, 9)), 'a later day includes the date');
  assert.equal(meta.f, `${time(at(2, 20))}, daily`);
});

test('finished tasks go to the done list, newest first', () => {
  const view = board.build([
    task('open', at(2, 15)),
    task('old', at(1, 9), { done: true, doneAt: at(1, 10) }),
    task('new', at(2, 9), { done: true, doneAt: at(2, 11) }),
  ], NOW);
  assert.deepEqual(view.notes.map((n) => n.id), ['open']);
  assert.deepEqual(view.done.map((n) => n.id), ['new', 'old']);
  assert.equal(view.done[0].meta, `Done at ${board.formatTime(at(2, 11))}`);
  assert.match(view.done[1].meta, /^Done yesterday, /);
});

test('a daily task finished today stays on the board without a Done button', () => {
  const view = board.build([task('daily', at(3, 20), { repeat: 'daily', doneAt: at(2, 10), doneToday: true })], NOW);
  assert.equal(view.notes[0].canComplete, false);
  assert.equal(view.notes[0].badge, 'Done today');
  assert.equal(view.leftToday, 0);
  assert.equal(view.next, null);
});

test('the room counts what is left today and names the next task', () => {
  const view = board.build([
    task('overdue', at(2, 11)),
    task('report', at(2, 15)),
    task('dsa', at(2, 20)),
    task('tomorrow', at(3, 9)),
    task('finished', at(2, 9), { done: true, doneAt: at(2, 9) }),
  ], NOW);
  assert.equal(view.leftToday, 3);
  assert.deepEqual(view.next, { id: 'report', title: 'Task report', when: board.formatTime(at(2, 15)) });

  const onlyTomorrow = board.build([task('tomorrow', at(3, 9))], NOW);
  assert.equal(onlyTomorrow.leftToday, 0);
  assert.equal(onlyTomorrow.next.when, `Tomorrow, ${board.formatTime(at(3, 9))}`);
});

test('room text', () => {
  assert.equal(board.greeting('Rohit'), 'Hey Rohit!');
  assert.equal(board.greeting('  '), 'Hey!');
  assert.equal(board.greeting(undefined), 'Hey!');
  assert.equal(board.leftTodayText(0), 'Nothing left today.');
  assert.equal(board.leftTodayText(1), '1 task left today.');
  assert.equal(board.leftTodayText(3), '3 tasks left today.');
});

test('an empty board', () => {
  assert.deepEqual(board.build([], NOW), { notes: [], done: [], leftToday: 0, next: null });
});
