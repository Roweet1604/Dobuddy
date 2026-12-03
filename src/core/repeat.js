// How a task repeats: which weekdays it falls on and when it comes next. Days run 0 (Sunday) to 6 (Saturday).
// A repeating task keeps its time of day; only the day moves.
const { addDay } = require('./dates');

const REPEATS = ['none', 'daily', 'weekdays', 'weekly', 'custom'];
const WEEKDAYS = [1, 2, 3, 4, 5];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// The weekdays a task falls on, or null for a task that does not repeat. Weekly uses the due date's weekday.
function daysOf(task) {
  switch (task.repeat) {
    case 'daily': return [0, 1, 2, 3, 4, 5, 6];
    case 'weekdays': return WEEKDAYS;
    case 'weekly': return [new Date(task.due).getDay()];
    case 'custom': return Array.isArray(task.repeatDays) && task.repeatDays.length ? task.repeatDays : null;
    default: return null;
  }
}

const isRepeating = (task) => daysOf(task) !== null;

// The first time at or after ms that falls on one of days, at ms's time of day.
function onOrAfter(ms, days) {
  let next = ms;
  for (let i = 0; i < 7 && !days.includes(new Date(next).getDay()); i++) next = addDay(next);
  return next;
}

// The task's next time after its current one, on the next day it falls on.
function nextAfter(task, ms = task.due) {
  return onOrAfter(addDay(ms), daysOf(task));
}

// Checks repeat and repeatDays from the task form. Returns { repeat, repeatDays }, or throws a message fit to show.
function cleanRepeat(repeat, repeatDays) {
  const kind = REPEATS.includes(repeat) ? repeat : 'none';
  if (kind !== 'custom') return { repeat: kind, repeatDays: [] };
  const days = [...new Set((Array.isArray(repeatDays) ? repeatDays : []).map(Number))]
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    .sort((a, b) => a - b);
  if (!days.length) throw new Error('Choose at least one day for the task to repeat on');
  return { repeat: 'custom', repeatDays: days };
}

module.exports = { REPEATS, DAY_NAMES, daysOf, isRepeating, onOrAfter, nextAfter, cleanRepeat };
