// Exporting and importing tasks as JSON, and backups of the whole data folder.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { cleanRepeat } = require('./repeat');

const FORMAT = 'dobuddy-tasks';
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const KEEP_BACKUPS = 10;

function exportTasks(tasks, appVersion, now) {
  return JSON.stringify({
    format: FORMAT,
    formatVersion: 1,
    appVersion,
    exportedAt: new Date(now).toISOString(),
    tasks: tasks.map(({ title, due, repeat, repeatDays, done, doneAt }) => ({ title, due, repeat, repeatDays, done, doneAt })),
  }, null, 2);
}

// Reads an export, or a data.json from Dobuddy or Mascot Todo. Returns clean tasks with new ids,
// or throws a message fit to show. A task that cannot be read is skipped, not guessed at.
function parseImport(text) {
  if (typeof text !== 'string' || text.length > MAX_IMPORT_BYTES) throw new Error('That file is too large to be a Dobuddy export.');
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('That file is not a Dobuddy export (it is not valid JSON).');
  }
  if (!parsed || !Array.isArray(parsed.tasks)) throw new Error('That file has no tasks in it.');

  const tasks = [];
  let skipped = 0;
  for (const raw of parsed.tasks) {
    const title = typeof raw?.title === 'string' ? raw.title.trim().slice(0, 200) : '';
    const due = Number(raw?.due);
    let repeat;
    try {
      repeat = cleanRepeat(raw.repeat, raw.repeatDays);
    } catch {
      repeat = null;
    }
    if (!title || !Number.isFinite(due) || !repeat) {
      skipped += 1;
      continue;
    }
    const done = raw.done === true && repeat.repeat === 'none';
    tasks.push({
      id: randomUUID(),
      title,
      due,
      ...repeat,
      remindAt: due,
      ignoredCount: 0,
      done,
      doneAt: done && Number.isFinite(raw.doneAt) ? raw.doneAt : null,
    });
  }
  return { tasks, skipped };
}

// Adds the imported tasks to the list, leaving out any that are already there (same name, time and repeat).
function mergeTasks(existing, incoming) {
  const key = (t) => JSON.stringify([t.title, t.due, t.repeat, t.repeatDays ?? []]);
  const have = new Set(existing.map(key));
  const added = [];
  for (const task of incoming) {
    if (have.has(key(task))) continue;
    have.add(key(task));
    added.push(task);
  }
  return { added, duplicates: incoming.length - added.length };
}

// Copies data.json and avatar.png into backups/<date and time>/ and keeps the newest KEEP_BACKUPS backups.
function createBackup(userData, now) {
  const stamp = new Date(now).toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
  const root = path.join(userData, 'backups');
  const dir = path.join(root, stamp);
  fs.mkdirSync(dir, { recursive: true });
  for (const file of ['data.json', 'avatar.png']) {
    const from = path.join(userData, file);
    if (fs.existsSync(from)) fs.copyFileSync(from, path.join(dir, file));
  }
  const all = fs.readdirSync(root).filter((name) => /^\d{4}-\d\d-\d\d_/.test(name)).sort();
  for (const old of all.slice(0, Math.max(0, all.length - KEEP_BACKUPS))) {
    fs.rmSync(path.join(root, old), { recursive: true, force: true });
  }
  return dir;
}

module.exports = { exportTasks, parseImport, mergeTasks, createBackup, FORMAT, KEEP_BACKUPS };
