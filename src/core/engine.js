const { randomUUID } = require('node:crypto');
const { dayKey, atTime, addDay } = require('./dates');
const {
  MASCOTS, AVATAR_BASES, AVATAR_STYLES, AVATAR_MODES, AVATAR_SHAPES, AVATAR_BORDERS, AVATAR_HEAD_SIZE,
} = require('./store');

const MINUTE = 60 * 1000;
const LATE_AFTER = 2 * MINUTE;

// Task and reminder logic. It knows nothing about windows or mascots:
// it only announces what happened through emit(name, payload).
//
// Events: dayStarted, reminderDue, taskDone, taskSnoozed,
//         reminderIgnored, reminderCancelled
function createEngine({ store, emit, now = Date.now }) {
  const { data } = store;
  let active = null; // what is on screen: { id, type, taskId, shownAt }
  let away = false;
  let counter = 0;

  const find = (id) => data.tasks.find((t) => t.id === id);

  function cleanInput({ title, due, repeat }) {
    const text = String(title ?? '').trim();
    if (!text) throw new Error('Enter a task name');
    if (!Number.isFinite(due)) throw new Error('Choose a date and time');
    return { title: text.slice(0, 200), due, repeat: repeat === 'daily' ? 'daily' : 'none' };
  }

  // Removes the reminder on screen if it belongs to this task.
  function takeActive(taskId) {
    if (!active || active.taskId !== taskId) return false;
    active = null;
    return true;
  }

  function addTask(input) {
    const clean = cleanInput(input);
    const task = {
      id: randomUUID(),
      ...clean,
      remindAt: clean.due,
      ignoredCount: 0,
      done: false,
      doneAt: null,
    };
    data.tasks.push(task);
    store.save();
    return task;
  }

  function updateTask(id, input) {
    const task = find(id);
    if (!task) return;
    const clean = cleanInput(input);
    const timeChanged = clean.due !== task.due;
    const reopened = task.done && clean.repeat === 'daily';
    Object.assign(task, clean);
    if (timeChanged || reopened) {
      Object.assign(task, { remindAt: task.due, ignoredCount: 0, done: false, doneAt: null });
    }
    store.save();
    if (takeActive(id)) emit('reminderCancelled', { closesReminder: true });
  }

  function deleteTask(id) {
    const index = data.tasks.findIndex((t) => t.id === id);
    if (index === -1) return;
    data.tasks.splice(index, 1);
    store.save();
    if (takeActive(id)) emit('reminderCancelled', { closesReminder: true });
  }

  function isDoneToday(task) {
    return task.doneAt !== null && dayKey(task.doneAt) === dayKey(now());
  }

  function completeTask(id) {
    const task = find(id);
    if (!task || task.done) return;
    if (task.repeat === 'daily') {
      if (isDoneToday(task)) return;
      let next = addDay(task.due);
      while (next <= now()) next = addDay(next);
      Object.assign(task, { due: next, remindAt: next });
    } else {
      task.done = true;
    }
    task.doneAt = now();
    task.ignoredCount = 0;
    store.save();
    emit('taskDone', { task: { ...task }, closesReminder: takeActive(id) });
  }

  function reopenTask(id) {
    const task = find(id);
    if (!task || !task.done) return;
    const soon = now() + data.settings.snoozeMinutes * MINUTE;
    Object.assign(task, {
      done: false,
      doneAt: null,
      ignoredCount: 0,
      remindAt: task.due > now() ? task.due : soon,
    });
    store.save();
  }

  // Checks every value before changing anything, so one bad value saves nothing.
  function saveSettings(input) {
    const snooze = Number(input.snoozeMinutes);
    if (!Number.isInteger(snooze) || snooze < 1 || snooze > 240) {
      throw new Error('Snooze minutes must be a whole number from 1 to 240');
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.dayStartTime)) {
      throw new Error('Enter a morning summary time, like 07:00');
    }
    if (typeof input.userName !== 'string') throw new Error('Your name must be text');
    const userName = input.userName.trim();
    if (userName.length > 40) throw new Error('Your name can be at most 40 characters');
    if (!MASCOTS.includes(input.mascot)) throw new Error('Choose a mascot');
    // Left out, the body stays as it is.
    const avatarBase = input.avatarBase === undefined ? data.settings.avatarBase : input.avatarBase;
    if (!AVATAR_BASES.includes(avatarBase)) throw new Error('Choose a body for My Avatar');
    // My Avatar's look. Each one left out stays as it is.
    const kept = (name) => (input[name] === undefined ? data.settings[name] : input[name]);
    const avatarStyle = kept('avatarStyle');
    if (!AVATAR_STYLES.includes(avatarStyle)) throw new Error('Choose a face style for My Avatar');
    const avatarMode = kept('avatarMode');
    if (!AVATAR_MODES.includes(avatarMode)) throw new Error('Choose a face mode for My Avatar');
    const avatarShape = kept('avatarShape');
    if (!AVATAR_SHAPES.includes(avatarShape)) throw new Error('Choose a head shape for My Avatar');
    const avatarBorder = kept('avatarBorder');
    if (!AVATAR_BORDERS.includes(avatarBorder)) throw new Error('Choose a head border for My Avatar');
    const avatarHeadSize = Number(kept('avatarHeadSize'));
    if (!Number.isInteger(avatarHeadSize) || avatarHeadSize < AVATAR_HEAD_SIZE.min || avatarHeadSize > AVATAR_HEAD_SIZE.max) {
      throw new Error(`Head size must be a whole number from ${AVATAR_HEAD_SIZE.min} to ${AVATAR_HEAD_SIZE.max}`);
    }
    if (typeof input.startWithWindows !== 'boolean') throw new Error('Start with Windows must be on or off');

    Object.assign(data.settings, {
      snoozeMinutes: snooze,
      dayStartTime: input.dayStartTime,
      startWithWindows: input.startWithWindows,
      userName,
      mascot: input.mascot,
      avatarBase,
      avatarStyle,
      avatarMode,
      avatarShape,
      avatarBorder,
      avatarHeadSize,
    });
    store.save();
  }

  // An unfinished daily task from an earlier day moves to today.
  function rollDailyTasks(time) {
    let changed = false;
    for (const task of data.tasks) {
      if (task.repeat !== 'daily' || active?.taskId === task.id) continue;
      if (task.due >= atTime(time, 0, 0)) continue;
      const old = new Date(task.due);
      const today = atTime(time, old.getHours(), old.getMinutes());
      Object.assign(task, { due: today, remindAt: today, ignoredCount: 0 });
      changed = true;
    }
    if (changed) store.save();
  }

  function todaysTasks(time) {
    const endOfToday = addDay(atTime(time, 0, 0));
    return data.tasks
      .filter((t) => !t.done && t.due < endOfToday)
      .sort((a, b) => a.due - b.due)
      .map((t) => ({ ...t }));
  }

  function show(type, taskId) {
    counter += 1;
    active = { id: `r${counter}`, type, taskId, shownAt: now() };
    return active.id;
  }

  function ignoreActive(time) {
    const { type, taskId } = active;
    active = null;
    const task = taskId ? find(taskId) : null;
    if (task) {
      task.ignoredCount += 1;
      task.remindAt = time + data.settings.retryMinutes * MINUTE;
    }
    if (type === 'summary') data.lastSummaryDate = dayKey(time);
    store.save();
    emit('reminderIgnored', { type, task: task ? { ...task } : null, closesReminder: true });
  }

  // Call this every few seconds.
  function tick() {
    if (away) return;
    const time = now();

    if (active) {
      if (time - active.shownAt >= data.settings.ignoreAfterSeconds * 1000) ignoreActive(time);
      return;
    }

    rollDailyTasks(time);

    const [hours, minutes] = data.settings.dayStartTime.split(':').map(Number);
    if (data.lastSummaryDate !== dayKey(time) && time >= atTime(time, hours, minutes)) {
      const tasks = todaysTasks(time);
      if (tasks.length) {
        emit('dayStarted', { reminderId: show('summary', null), tasks });
        return;
      }
      data.lastSummaryDate = dayKey(time);
      store.save();
    }

    const next = data.tasks
      .filter((t) => !t.done && t.remindAt <= time && t.ignoredCount < data.settings.maxIgnores)
      .sort((a, b) => a.remindAt - b.remindAt)[0];
    if (!next) return;
    emit('reminderDue', {
      reminderId: show('task', next.id),
      task: { ...next },
      late: time - next.due > LATE_AFTER,
    });
  }

  // action: 'done' | 'snooze' | 'dismiss'
  function respond(reminderId, action) {
    if (!active || active.id !== reminderId) return;
    const { type, taskId } = active;

    if (type === 'summary') {
      active = null;
      data.lastSummaryDate = dayKey(now());
      store.save();
      emit('reminderCancelled', { closesReminder: true });
    } else if (action === 'done') {
      completeTask(taskId);
      // A daily task already completed today still needs its bubble closed.
      if (takeActive(taskId)) emit('reminderCancelled', { closesReminder: true });
    } else if (action === 'snooze') {
      active = null;
      const task = find(taskId);
      task.remindAt = now() + data.settings.snoozeMinutes * MINUTE;
      task.ignoredCount = 0;
      store.save();
      emit('taskSnoozed', { task: { ...task }, closesReminder: true });
    }
  }

  // Away means the PC is locked or asleep. Nothing shows and nothing counts as ignored.
  function setAway(value) {
    away = value;
    if (away && active) {
      active = null;
      emit('reminderCancelled', { closesReminder: true });
    }
  }

  function getState() {
    return {
      tasks: data.tasks.map((t) => ({ ...t, doneToday: isDoneToday(t) })),
      settings: { ...data.settings },
    };
  }

  return {
    addTask, updateTask, deleteTask, completeTask, reopenTask, saveSettings,
    tick, respond, setAway, getState,
    hasActive: () => active !== null,
  };
}

module.exports = { createEngine };
