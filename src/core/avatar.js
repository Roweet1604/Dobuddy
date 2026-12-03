// The My Avatar photo. Everything here stays on this PC: files are only read from and written to disk.
const fs = require('node:fs');
const path = require('node:path');
const { AVATAR_BASES, AVATAR_STYLES, AVATAR_MODES, AVATAR_SHAPES, AVATAR_BORDERS, AVATAR_HEAD_SIZE } = require('./store');

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
// A 256 x 256 PNG is about 260 KB even uncompressed, so anything far larger is not one of ours.
const MAX_STORED_BYTES = 1024 * 1024;
const STORED_SIZE = 256;
const EXTENSIONS = { '.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.webp': 'webp' };
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const STORED_URL = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/;

// Reads the file's first bytes, so a renamed file of another kind is caught.
function imageType(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return 'png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (bytes.length >= 12 && bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

// A photo the user picked, as a data: URL for the crop editor. Throws a message fit to show.
function readPhotoFile(file) {
  if (!EXTENSIONS[path.extname(file).toLowerCase()]) throw new Error('Choose a PNG, JPG or WEBP image.');
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size === 0) throw new Error('That file is empty or not a file.');
  if (stat.size > MAX_PHOTO_BYTES) throw new Error('That photo is over 10 MB. Choose a smaller one.');
  const bytes = fs.readFileSync(file);
  const type = imageType(bytes);
  if (!type) throw new Error('That file is not really a PNG, JPG or WEBP image.');
  return `data:image/${type};base64,${bytes.toString('base64')}`;
}

// Checks a cropped photo from the main window and returns its bytes. It must be a 256 x 256 PNG.
function decodeStoredPhoto(url) {
  const match = typeof url === 'string' && url.length <= MAX_STORED_BYTES * 1.4 && STORED_URL.exec(url);
  if (!match) throw new Error('The photo could not be saved. Choose it again.');
  return checkStoredBytes(Buffer.from(match[1], 'base64'));
}

function checkStoredBytes(bytes) {
  const ok = bytes.length > 24 && bytes.length <= MAX_STORED_BYTES
    && imageType(bytes) === 'png'
    && bytes.toString('latin1', 12, 16) === 'IHDR'
    && bytes.readUInt32BE(16) === STORED_SIZE
    && bytes.readUInt32BE(20) === STORED_SIZE;
  if (!ok) throw new Error('The photo could not be saved. Choose it again.');
  return bytes;
}

// The saved photo lives in one file in the app's user data folder.
function createAvatarStore(file) {
  // The photo as a data: URL, or null when there is none or it is damaged.
  function load() {
    let bytes;
    try {
      bytes = fs.readFileSync(file);
    } catch (error) {
      if (error.code !== 'ENOENT') console.error(`Could not read ${file} (${error.message})`);
      return null;
    }
    try {
      return `data:image/png;base64,${checkStoredBytes(bytes).toString('base64')}`;
    } catch {
      console.error(`${file} is not a 256 x 256 PNG, so the default face is shown`);
      return null;
    }
  }

  function save(url) {
    const bytes = decodeStoredPhoto(url);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.tmp`;
    fs.writeFileSync(temp, bytes);
    fs.renameSync(temp, file);
  }

  function remove() {
    fs.rmSync(file, { force: true });
  }

  return { load, save, remove };
}

// My Avatar as sent to the overlay, from saved settings or an unsaved preview. Anything missing or unexpected
// becomes its default: no photo shows the default face, and older settings show Blend into costume.
function avatarChoice(input = {}) {
  const pick = (list, value) => (list.includes(value) ? value : list[0]);
  let photo = null;
  try {
    decodeStoredPhoto(input.photo);
    photo = input.photo;
  } catch {
    // No photo, or not one of ours: the default face.
  }
  const { size } = input;
  return {
    base: pick(AVATAR_BASES, input.base),
    photo,
    style: AVATAR_STYLES.includes(input.style) ? input.style : 'soft',
    mode: pick(AVATAR_MODES, input.mode),
    shape: pick(AVATAR_SHAPES, input.shape),
    border: pick(AVATAR_BORDERS, input.border),
    size: Number.isInteger(size) && size >= AVATAR_HEAD_SIZE.min && size <= AVATAR_HEAD_SIZE.max ? size : 100,
  };
}

module.exports = { readPhotoFile, decodeStoredPhoto, createAvatarStore, avatarChoice, imageType, MAX_PHOTO_BYTES, STORED_SIZE };
