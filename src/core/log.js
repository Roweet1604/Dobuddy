// A plain text log in the app data folder, for problem reports. It holds error messages, never task names.
// Writing it must never fail the app, so every error here is swallowed.
const fs = require('node:fs');
const path = require('node:path');

const MAX_BYTES = 1024 * 1024;

function createLog(dir, { now = () => new Date() } = {}) {
  const file = path.join(dir, 'dobuddy.log');

  function write(level, message) {
    const line = `${now().toISOString()} ${level.toUpperCase()} ${message}\n`;
    try {
      fs.mkdirSync(dir, { recursive: true });
      // One older file is kept, so the log never grows past about 2 MB.
      if (fs.existsSync(file) && fs.statSync(file).size > MAX_BYTES) fs.renameSync(file, path.join(dir, 'dobuddy.old.log'));
      fs.appendFileSync(file, line);
    } catch {
      // Nowhere left to report it.
    }
    if (level === 'error') console.error(line.trimEnd());
  }

  const text = (value) => (value instanceof Error ? value.stack || value.message : String(value));
  return {
    dir,
    file,
    info: (message) => write('info', text(message)),
    warn: (message) => write('warn', text(message)),
    error: (message) => write('error', text(message)),
  };
}

module.exports = { createLog, MAX_BYTES };
