const fs = require('node:fs');
const path = require('node:path');

// The app was called Mascot Todo, and its data folder follows the app name.
const OLD_NAME = 'Mascot Todo';
// Tasks and settings. Its presence means the new folder is already set up.
const DATA_FILE = 'data.json';

// Copies the old data folder (tasks, settings, avatar.png) into the new one, once.
// Electron creates the new folder before any app code runs, so "not set up yet" means it has no data.json.
// Files already in the new folder are kept. data.json is copied last, so a copy that fails part way
// leaves no data.json and is tried again next launch.
function migrateUserData(oldDir, newDir) {
  if (fs.existsSync(path.join(newDir, DATA_FILE)) || !fs.existsSync(oldDir)) return false;
  try {
    fs.mkdirSync(newDir, { recursive: true });
    const names = fs.readdirSync(oldDir).filter((name) => name !== DATA_FILE);
    if (fs.existsSync(path.join(oldDir, DATA_FILE))) names.push(DATA_FILE);
    for (const name of names) {
      fs.cpSync(path.join(oldDir, name), path.join(newDir, name), { recursive: true, force: false });
    }
    return true;
  } catch (error) {
    fs.rmSync(path.join(newDir, DATA_FILE), { force: true });
    console.error(`Could not copy ${oldDir} to ${newDir} (${error.message})`);
    return false;
  }
}

module.exports = { migrateUserData, OLD_NAME };
