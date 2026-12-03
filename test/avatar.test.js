const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { readPhotoFile, decodeStoredPhoto, createAvatarStore, avatarChoice, imageType, MAX_PHOTO_BYTES } = require('../src/core/avatar');
const { createEngine } = require('../src/core/engine');
const { emptyData, createStore } = require('../src/core/store');

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'mascot-avatar-'));
}

// A real, decodable PNG of the given size.
function png(width, height) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  const rows = Buffer.alloc((width * 4 + 1) * height);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const pngUrl = (bytes) => `data:image/png;base64,${bytes.toString('base64')}`;
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')]);

// ---------- Saving and loading ----------

test('a saved photo loads back the same, also from a new store as after a restart', () => {
  const file = path.join(tempDir(), 'avatar.png');
  const url = pngUrl(png(256, 256));
  createAvatarStore(file).save(url);
  assert.equal(createAvatarStore(file).load(), url);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['avatar.png'], 'no temp file is left behind');
});

test('saving replaces the earlier photo, and remove deletes it', () => {
  const file = path.join(tempDir(), 'avatar.png');
  const store = createAvatarStore(file);
  const first = png(256, 256);
  const second = Buffer.from(first);
  second[second.length - 20] ^= 1; // a different photo with the same header
  store.save(pngUrl(first));
  store.save(pngUrl(second));
  assert.equal(store.load(), pngUrl(second));
  store.remove();
  assert.equal(fs.existsSync(file), false);
  assert.equal(store.load(), null);
  assert.doesNotThrow(() => store.remove(), 'removing when there is no photo is fine');
});

test('only a 256 x 256 PNG data: URL is saved, and a refused one leaves the old photo', () => {
  const file = path.join(tempDir(), 'avatar.png');
  const store = createAvatarStore(file);
  const good = pngUrl(png(256, 256));
  store.save(good);
  for (const bad of [
    pngUrl(png(512, 512)),
    pngUrl(png(256, 128)),
    `data:image/jpeg;base64,${JPEG.toString('base64')}`,
    `data:image/png;base64,${Buffer.from('not a picture at all, just text').toString('base64')}`,
    'https://example.com/me.png',
    `data:image/png;base64,${'A'.repeat(2 * 1024 * 1024)}`,
    null,
    42,
  ]) {
    assert.throws(() => store.save(bad), /could not be saved/, String(bad).slice(0, 40));
    assert.throws(() => decodeStoredPhoto(bad), /could not be saved/);
  }
  assert.equal(store.load(), good);
});

// ---------- Missing or damaged stored photo ----------

test('a missing photo loads as null, so the default face is shown', () => {
  const store = createAvatarStore(path.join(tempDir(), 'nothing-here', 'avatar.png'));
  assert.equal(store.load(), null);
});

test('a damaged stored photo loads as null and does not throw', (t) => {
  t.mock.method(console, 'error', () => {});
  const dir = tempDir();
  const file = path.join(dir, 'avatar.png');
  for (const bytes of [Buffer.from('garbage'), Buffer.alloc(0), png(64, 64), JPEG, png(256, 256).subarray(0, 20)]) {
    fs.writeFileSync(file, bytes);
    assert.equal(createAvatarStore(file).load(), null);
  }
  // A folder where the file should be.
  fs.rmSync(file);
  fs.mkdirSync(file);
  assert.equal(createAvatarStore(file).load(), null);
});

// ---------- Choosing a photo ----------

test('a PNG, JPG or WEBP photo opens, checked by its contents', () => {
  const dir = tempDir();
  const cases = [['me.png', png(10, 10), 'png'], ['me.JPG', JPEG, 'jpeg'], ['me.jpeg', JPEG, 'jpeg'], ['me.webp', WEBP, 'webp']];
  for (const [name, bytes, type] of cases) {
    const file = path.join(dir, name);
    fs.writeFileSync(file, bytes);
    assert.equal(readPhotoFile(file), `data:image/${type};base64,${bytes.toString('base64')}`);
  }
});

test('another file type is refused with a clear message', () => {
  const dir = tempDir();
  const write = (name, bytes) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, bytes);
    return file;
  };
  assert.throws(() => readPhotoFile(write('me.gif', Buffer.from('GIF89a'))), /Choose a PNG, JPG or WEBP image/);
  assert.throws(() => readPhotoFile(write('notes.txt', Buffer.from('hello'))), /Choose a PNG, JPG or WEBP image/);
  assert.throws(() => readPhotoFile(write('noextension', png(4, 4))), /Choose a PNG, JPG or WEBP image/);
  // The right name is not enough: the contents must match too.
  assert.throws(() => readPhotoFile(write('fake.png', Buffer.from('MZ this is really a program'))), /not really a PNG, JPG or WEBP/);
  assert.throws(() => readPhotoFile(write('gif.jpg', Buffer.from('GIF89a......'))), /not really a PNG, JPG or WEBP/);
  assert.throws(() => readPhotoFile(write('empty.png', Buffer.alloc(0))), /empty/);
});

test('a photo over 10 MB is refused before it is read', () => {
  const file = path.join(tempDir(), 'big.jpg');
  fs.writeFileSync(file, JPEG);
  fs.truncateSync(file, MAX_PHOTO_BYTES + 1);
  assert.throws(() => readPhotoFile(file), /over 10 MB/);
  fs.truncateSync(file, MAX_PHOTO_BYTES);
  assert.match(readPhotoFile(file), /^data:image\/jpeg;base64,/);
});

test('image types are told apart by their first bytes', () => {
  assert.equal(imageType(png(1, 1)), 'png');
  assert.equal(imageType(JPEG), 'jpeg');
  assert.equal(imageType(WEBP), 'webp');
  assert.equal(imageType(Buffer.from('RIFF0000WAVE')), null);
  assert.equal(imageType(Buffer.alloc(0)), null);
});

// ---------- Settings ----------

function engineWithSettings() {
  const store = { data: emptyData(), save() {} };
  store.data.lastSummaryDate = '2026-12-2';
  return createEngine({ store, now: () => new Date(2026, 11, 2, 10).getTime(), emit: () => {} });
}

test('My Avatar and its body are saved with the other settings', () => {
  const engine = engineWithSettings();
  assert.equal(engine.getState().settings.avatarBase, 'acrobat');
  for (const avatarBase of ['bolt', 'nova', 'wren', 'theo', 'ohm', 'acrobat']) {
    engine.saveSettings({ ...engine.getState().settings, mascot: 'avatar', avatarBase });
    assert.equal(engine.getState().settings.mascot, 'avatar');
    assert.equal(engine.getState().settings.avatarBase, avatarBase);
  }
  // Left out, the body stays as it was.
  const { avatarBase, ...rest } = engine.getState().settings;
  engine.saveSettings({ ...rest, avatarBase: undefined, mascot: 'theo' });
  assert.equal(engine.getState().settings.avatarBase, avatarBase);
});

test('an unknown body is refused and nothing is saved', () => {
  const engine = engineWithSettings();
  const before = engine.getState().settings;
  for (const avatarBase of ['avatar', 'someone', null]) {
    assert.throws(() => engine.saveSettings({ ...before, mascot: 'avatar', avatarBase }), /body for My Avatar/);
  }
  assert.deepEqual(engine.getState().settings, before);
});

test('the face style is saved with the other settings, and soft cartoon is the default', () => {
  const engine = engineWithSettings();
  assert.equal(engine.getState().settings.avatarStyle, 'soft');
  for (const avatarStyle of ['natural', 'strong', 'soft']) {
    engine.saveSettings({ ...engine.getState().settings, avatarStyle });
    assert.equal(engine.getState().settings.avatarStyle, avatarStyle);
  }
  // Left out, the style stays as it was.
  engine.saveSettings({ ...engine.getState().settings, avatarStyle: 'strong' });
  engine.saveSettings({ ...engine.getState().settings, avatarStyle: undefined });
  assert.equal(engine.getState().settings.avatarStyle, 'strong');
});

test('an unknown face style is refused and nothing is saved', () => {
  const engine = engineWithSettings();
  const before = engine.getState().settings;
  for (const avatarStyle of ['cartoon', '', null, 2]) {
    assert.throws(() => engine.saveSettings({ ...before, userName: 'Changed', avatarStyle }), /face style/);
  }
  assert.deepEqual(engine.getState().settings, before);
});

// ---------- Replace head ----------

const HEAD_LOOK = { avatarMode: 'replace', avatarShape: 'oval', avatarBorder: 'yellow', avatarHeadSize: 125 };

test('face mode and head options are saved, and kept after a restart', () => {
  const file = path.join(tempDir(), 'data.json');
  const store = createStore(file);
  const engine = createEngine({ store, now: () => new Date(2026, 11, 2, 10).getTime(), emit: () => {} });
  engine.saveSettings({ ...engine.getState().settings, mascot: 'avatar', ...HEAD_LOOK });
  const again = createEngine({ store: createStore(file), now: () => Date.now(), emit: () => {} });
  const { settings } = again.getState();
  for (const [name, value] of Object.entries(HEAD_LOOK)) assert.equal(settings[name], value, name);
  assert.equal(settings.mascot, 'avatar');
});

test('settings saved before Replace head existed load as Blend into costume with default head options', () => {
  const file = path.join(tempDir(), 'data.json');
  const old = { mascot: 'avatar', avatarBase: 'theo', avatarStyle: 'strong', userName: 'Sam' };
  fs.writeFileSync(file, JSON.stringify({ tasks: [], settings: old, lastSummaryDate: null }));
  const { settings } = createStore(file).data;
  assert.equal(settings.avatarMode, 'blend');
  assert.equal(settings.avatarShape, 'circle');
  assert.equal(settings.avatarBorder, 'none');
  assert.equal(settings.avatarHeadSize, 100);
  assert.equal(settings.avatarBase, 'theo');
  assert.equal(settings.avatarStyle, 'strong');
});

test('head options left out stay as they were', () => {
  const engine = engineWithSettings();
  engine.saveSettings({ ...engine.getState().settings, ...HEAD_LOOK });
  const rest = { ...engine.getState().settings };
  for (const name of Object.keys(HEAD_LOOK)) delete rest[name];
  engine.saveSettings({ ...rest, userName: 'Changed' });
  for (const [name, value] of Object.entries(HEAD_LOOK)) assert.equal(engine.getState().settings[name], value, name);
});

test('unknown face modes, shapes, borders and head sizes are refused and nothing is saved', () => {
  const engine = engineWithSettings();
  const before = engine.getState().settings;
  const bad = [
    [{ avatarMode: 'swap' }, /face mode/], [{ avatarMode: null }, /face mode/],
    [{ avatarShape: 'star' }, /head shape/], [{ avatarBorder: 'red' }, /head border/],
    [{ avatarHeadSize: 89 }, /Head size/], [{ avatarHeadSize: 141 }, /Head size/],
    [{ avatarHeadSize: 100.5 }, /Head size/], [{ avatarHeadSize: 'big' }, /Head size/],
  ];
  for (const [change, message] of bad) {
    assert.throws(() => engine.saveSettings({ ...before, userName: 'Changed', ...change }), message, JSON.stringify(change));
  }
  assert.deepEqual(engine.getState().settings, before);
  // The ends of the slider are allowed.
  for (const avatarHeadSize of [90, 140]) {
    engine.saveSettings({ ...before, avatarHeadSize });
    assert.equal(engine.getState().settings.avatarHeadSize, avatarHeadSize);
  }
});

test('a missing or broken photo shows the default face, in either face mode', () => {
  for (const photo of [undefined, null, '', 'data:image/png;base64,AAAA', 'https://example.com/me.png']) {
    for (const mode of ['blend', 'replace']) {
      const choice = avatarChoice({ base: 'ohm', photo, mode });
      assert.equal(choice.photo, null);
      assert.equal(choice.mode, mode);
      assert.equal(choice.base, 'ohm');
    }
  }
  // A missing photo file is no photo, too.
  assert.equal(createAvatarStore(path.join(tempDir(), 'avatar.png')).load(), null);
  const good = `data:image/png;base64,${png(256, 256).toString('base64')}`;
  assert.equal(avatarChoice({ photo: good, mode: 'replace' }).photo, good);
});

test('an avatar choice from old settings or a bad preview falls back to the defaults', () => {
  assert.deepEqual(avatarChoice({}), {
    base: 'acrobat', photo: null, style: 'soft', mode: 'blend', shape: 'circle', border: 'none', size: 100,
  });
  const odd = avatarChoice({ base: 'nobody', style: 'x', mode: 'x', shape: 'x', border: 'x', size: 400 });
  assert.deepEqual({ ...odd }, { base: 'acrobat', photo: null, style: 'soft', mode: 'blend', shape: 'circle', border: 'none', size: 100 });
  assert.deepEqual(
    avatarChoice({ base: 'wren', style: 'natural', mode: 'replace', shape: 'rounded', border: 'white', size: 90 }),
    { base: 'wren', photo: null, style: 'natural', mode: 'replace', shape: 'rounded', border: 'white', size: 90 },
  );
});
