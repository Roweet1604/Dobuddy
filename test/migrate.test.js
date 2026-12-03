const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { migrateUserData } = require('../src/core/migrate');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const DATA = JSON.stringify({ tasks: [{ id: '1', title: 'Pay rent' }], settings: { userName: 'Rohit' } });

function appData(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dobuddy-migrate-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { oldDir: path.join(dir, 'Mascot Todo'), newDir: path.join(dir, 'Dobuddy') };
}

function writeOldApp(oldDir) {
  fs.mkdirSync(path.join(oldDir, 'Local Storage'), { recursive: true });
  fs.writeFileSync(path.join(oldDir, 'data.json'), DATA);
  fs.writeFileSync(path.join(oldDir, 'avatar.png'), PNG);
  fs.writeFileSync(path.join(oldDir, 'Local Storage', 'nested.txt'), 'kept');
}

function assertCopied(newDir) {
  assert.equal(fs.readFileSync(path.join(newDir, 'data.json'), 'utf8'), DATA);
  assert.deepEqual(fs.readFileSync(path.join(newDir, 'avatar.png')), PNG);
  assert.equal(fs.readFileSync(path.join(newDir, 'Local Storage', 'nested.txt'), 'utf8'), 'kept');
}

test('copies tasks, settings and avatar.png from Mascot Todo when Dobuddy does not exist', (t) => {
  const { oldDir, newDir } = appData(t);
  writeOldApp(oldDir);

  assert.equal(migrateUserData(oldDir, newDir), true);
  assertCopied(newDir);
  // The old folder is left as it was.
  assert.equal(fs.readFileSync(path.join(oldDir, 'data.json'), 'utf8'), DATA);
});

test('also copies when Electron has already made an empty Dobuddy folder, keeping its files', (t) => {
  const { oldDir, newDir } = appData(t);
  writeOldApp(oldDir);
  fs.mkdirSync(newDir);
  fs.writeFileSync(path.join(newDir, 'Local State'), 'electron');

  assert.equal(migrateUserData(oldDir, newDir), true);
  assertCopied(newDir);
  assert.equal(fs.readFileSync(path.join(newDir, 'Local State'), 'utf8'), 'electron');
});

test('runs only once: a Dobuddy folder with its own data.json is never overwritten', (t) => {
  const { oldDir, newDir } = appData(t);
  writeOldApp(oldDir);
  fs.mkdirSync(newDir);
  fs.writeFileSync(path.join(newDir, 'data.json'), 'new');

  assert.equal(migrateUserData(oldDir, newDir), false);
  assert.equal(fs.readFileSync(path.join(newDir, 'data.json'), 'utf8'), 'new');
  assert.equal(fs.existsSync(path.join(newDir, 'avatar.png')), false);
});

test('does nothing when there is no Mascot Todo folder', (t) => {
  const { oldDir, newDir } = appData(t);
  assert.equal(migrateUserData(oldDir, newDir), false);
  assert.equal(fs.existsSync(newDir), false);
});

test('a copy that fails part way leaves no data.json, so it is tried again next launch', (t) => {
  const { oldDir, newDir } = appData(t);
  writeOldApp(oldDir);
  const realCopy = fs.cpSync;
  const copy = t.mock.method(fs, 'cpSync', (from, ...rest) => {
    if (from.endsWith('avatar.png')) throw new Error('file is busy');
    return realCopy(from, ...rest);
  });
  t.mock.method(console, 'error', () => {});

  assert.equal(migrateUserData(oldDir, newDir), false);
  assert.equal(fs.existsSync(path.join(newDir, 'data.json')), false);

  copy.mock.restore();
  assert.equal(migrateUserData(oldDir, newDir), true);
  assertCopied(newDir);
});
