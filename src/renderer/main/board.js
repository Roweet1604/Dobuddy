// What the Tasks screen shows, worked out from the tasks and the current time. No page code,
// so it runs in the main window (as window.board) and in the tests (as a Node module).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.board = factory();
})(typeof window !== 'undefined' ? window : globalThis, () => {
  function startOfDay(ms) {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function shiftDays(ms, days) {
    const d = new Date(ms);
    d.setDate(d.getDate() + days);
    return d.getTime();
  }

  function formatTime(ms) {
    return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  // '' for today, so callers show the time alone.
  function formatDay(ms, now) {
    const day = startOfDay(ms);
    const today = startOfDay(now);
    if (day === today) return '';
    if (day === shiftDays(today, 1)) return 'Tomorrow';
    if (day === shiftDays(today, -1)) return 'Yesterday';
    const sameYear = new Date(ms).getFullYear() === new Date(now).getFullYear();
    return new Date(ms).toLocaleDateString([], {
      weekday: 'short', day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }),
    });
  }

  // The time, with the day in front when it is not today.
  function formatWhen(ms, now) {
    const day = formatDay(ms, now);
    return day ? `${day}, ${formatTime(ms)}` : formatTime(ms);
  }

  function doneText(ms, now) {
    const day = formatDay(ms, now);
    if (!day) return `Done at ${formatTime(ms)}`;
    return `Done ${day === 'Yesterday' ? 'yesterday' : day}, ${formatTime(ms)}`;
  }

  const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const isRepeating = (task) => ['daily', 'weekdays', 'weekly', 'custom'].includes(task.repeat);

  // How the note says the task repeats, or '' when it does not.
  function repeatText(task) {
    if (task.repeat === 'daily') return 'daily';
    if (task.repeat === 'weekdays') return 'weekdays';
    if (task.repeat === 'weekly') return `every ${DAY_NAMES[new Date(task.due).getDay()]}`;
    if (task.repeat === 'custom') {
      // Monday first, as people read a week.
      const days = [1, 2, 3, 4, 5, 6, 0].filter((d) => (task.repeatDays || []).includes(d));
      return days.map((d) => DAY_NAMES[d]).join(' ');
    }
    return '';
  }

  // A repeating task finished today has already moved on to its next day and cannot be done again today.
  const finishedForToday = (task) => isRepeating(task) && Boolean(task.doneToday);

  function note(task, kind, now) {
    const when = formatWhen(task.due, now);
    const parts = [kind === 'overdue' ? `Overdue, ${when}` : when];
    if (repeatText(task)) parts.push(repeatText(task));
    return {
      id: task.id,
      title: task.title,
      kind,
      meta: parts.join(', '),
      badge: finishedForToday(task) ? 'Done today' : '',
      canComplete: !finishedForToday(task),
    };
  }

  // Open tasks as notes (overdue, then today, then upcoming), finished ones newest first,
  // and the numbers for the room.
  function build(tasks, now) {
    const endOfToday = shiftDays(startOfDay(now), 1);
    const open = tasks.filter((t) => !t.done).sort((a, b) => a.due - b.due);
    const kindOf = (t) => {
      if (t.due < now) return 'overdue';
      return t.due < endOfToday ? 'today' : 'upcoming';
    };
    const notes = open.map((t) => note(t, kindOf(t), now));

    const done = tasks
      .filter((t) => t.done)
      .sort((a, b) => (b.doneAt ?? b.due) - (a.doneAt ?? a.due))
      .map((t) => ({
        id: t.id,
        title: t.title,
        meta: t.doneAt ? doneText(t.doneAt, now) : 'Done',
      }));

    const leftToday = open.filter((t) => t.due < endOfToday && !finishedForToday(t)).length;
    const nextTask = open.find((t) => t.due >= now && !finishedForToday(t));
    const next = nextTask ? { id: nextTask.id, title: nextTask.title, when: formatWhen(nextTask.due, now) } : null;

    return { notes, done, leftToday, next };
  }

  function greeting(userName) {
    const name = String(userName ?? '').trim();
    return name ? `Hey ${name}!` : 'Hey!';
  }

  function leftTodayText(count) {
    if (count === 0) return 'Nothing left today.';
    return `${count} ${count === 1 ? 'task' : 'tasks'} left today.`;
  }

  return { build, greeting, leftTodayText, formatWhen, formatTime, repeatText, DAY_NAMES };
});
