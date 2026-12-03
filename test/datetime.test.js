const test = require('node:test');
const assert = require('node:assert/strict');
const dt = require('../src/renderer/main/datetime');

// Wednesday 2 December 2026, 3:20 PM local time.
const at = (month, day, h = 0, m = 0, year = 2026) => new Date(year, month - 1, day, h, m).getTime();
const NOW = at(12, 2, 15, 20);
const weekday = (ms) => new Date(ms).toLocaleDateString([], { weekday: 'short' });
const month = (ms) => new Date(ms).toLocaleDateString([], { month: 'short' });

test('the date column starts with Today and Tomorrow, then dates like "Fri 4 Dec"', () => {
  const days = dt.dayList(NOW);
  assert.equal(days[0].label, 'Today');
  assert.equal(days[0].day, at(12, 2));
  assert.equal(days[1].label, 'Tomorrow');
  assert.equal(days[2].label, `${weekday(at(12, 4))} 4 ${month(at(12, 4))}`);
});

test('the date column runs one year ahead, one row per day', () => {
  const days = dt.dayList(NOW);
  assert.equal(days.at(-1).day, at(12, 2, 0, 0, 2027));
  assert.equal(days.length, 366);
  assert.ok(days.every((d, i) => i === 0 || d.day > days[i - 1].day));
  // Inside the coming year no year is shown, even in January.
  assert.equal(days.find((d) => d.day === at(1, 5, 0, 0, 2027)).label, `${weekday(at(1, 5, 0, 0, 2027))} 5 ${month(at(1, 5, 0, 0, 2027))}`);
});

test("an overdue task's past date is added at the start", () => {
  const days = dt.dayList(NOW, at(11, 30, 9, 0));
  assert.equal(days[0].day, at(11, 30));
  assert.equal(days[0].label, `${weekday(at(11, 30))} 30 ${month(at(11, 30))}`);
  assert.equal(days[1].label, 'Today');

  const lastYear = dt.dayList(NOW, at(12, 30, 9, 0, 2025));
  assert.match(lastYear[0].label, / 2025$/);
});

test('a date further than a year ahead is added at the end, with its year', () => {
  const days = dt.dayList(NOW, at(3, 1, 9, 0, 2028));
  assert.equal(days.at(-1).day, at(3, 1, 0, 0, 2028));
  assert.match(days.at(-1).label, / 2028$/);
  assert.equal(dt.dayList(NOW, at(12, 10, 9)).length, 366, 'a date inside the year adds nothing');
});

test('times convert to and from the Hour, Minute and AM/PM columns', () => {
  assert.deepEqual(dt.toParts(at(12, 2, 0, 5)), { day: at(12, 2), hour: 12, minute: 5, pm: false });
  assert.deepEqual(dt.toParts(at(12, 2, 12, 0)), { day: at(12, 2), hour: 12, minute: 0, pm: true });
  assert.deepEqual(dt.toParts(at(12, 2, 23, 59)), { day: at(12, 2), hour: 11, minute: 59, pm: true });
  assert.equal(dt.fromParts(at(12, 2), 12, 0, false), at(12, 2, 0, 0));
  assert.equal(dt.fromParts(at(12, 2), 12, 30, true), at(12, 2, 12, 30));
  assert.equal(dt.fromParts(at(12, 2), 7, 45, true), at(12, 2, 19, 45));
});

test('the morning summary time keeps its saved "HH:MM" format', () => {
  for (const value of ['00:00', '07:00', '11:59', '12:00', '12:30', '19:05', '23:59']) {
    assert.equal(dt.partsToTime(dt.timeToParts(value)), value);
  }
  assert.deepEqual(dt.timeToParts('07:00'), { hour: 7, minute: 0, pm: false });
  assert.equal(dt.formatTime(dt.timeToParts('19:05')), '7:05 PM');
  assert.equal(dt.formatTime(dt.timeToParts('00:00')), '12:00 AM');
});

test('the date and time button and the hidden field show the same moment', () => {
  assert.equal(dt.formatDue(at(12, 2, 16, 0), NOW), 'Today, 4:00 PM');
  assert.equal(dt.formatDue(at(12, 3, 9, 0), NOW), 'Tomorrow, 9:00 AM');
  assert.equal(dt.toInputValue(at(12, 3, 9, 5)), '2026-12-03T09:05');
  assert.equal(new Date(dt.toInputValue(at(12, 3, 9, 5))).getTime(), at(12, 3, 9, 5));
});

test('quick choices hide any time that has already passed', () => {
  const labels = (now) => dt.quickTimes(now).map((q) => q.label);
  assert.deepEqual(labels(NOW), ['In 1 hour', 'Tonight 8 PM', 'Tomorrow 9 AM']);
  assert.deepEqual(labels(at(12, 2, 20, 0)), ['In 1 hour', 'Tomorrow 9 AM']);
  assert.deepEqual(labels(at(12, 2, 21, 30)), ['In 1 hour', 'Tomorrow 9 AM']);

  const [inAnHour, tonight, tomorrow] = dt.quickTimes(NOW);
  assert.equal(inAnHour.ms, at(12, 2, 16, 20));
  assert.equal(tonight.ms, at(12, 2, 20, 0));
  assert.equal(tomorrow.ms, at(12, 3, 9, 0));
});

test('"In 1 hour" late at night lands on tomorrow, without seconds', () => {
  const now = at(12, 2, 23, 30) + 42 * 1000;
  assert.equal(dt.quickTimes(now)[0].ms, at(12, 3, 0, 30));
});

test('one mouse wheel notch moves one row; a touchpad moves by pixels', () => {
  assert.deepEqual(dt.wheelMove({ deltaMode: 0, deltaY: 100, wheelDeltaY: -120 }), { rows: 1 });
  assert.deepEqual(dt.wheelMove({ deltaMode: 0, deltaY: -100, wheelDeltaY: 120 }), { rows: -1 });
  assert.deepEqual(dt.wheelMove({ deltaMode: 0, deltaY: 200, wheelDeltaY: -240 }), { rows: 2 });
  assert.deepEqual(dt.wheelMove({ deltaMode: 1, deltaY: 3 }), { rows: 1 });
  assert.deepEqual(dt.wheelMove({ deltaMode: 0, deltaY: 4.5, wheelDeltaY: -5.4 }), { pixels: 4.5 });
  assert.deepEqual(dt.wheelMove({ deltaMode: 0, deltaY: 0, wheelDeltaY: 0 }), { rows: 0 });
});
