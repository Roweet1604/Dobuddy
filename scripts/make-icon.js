// Makes the app and tray icons from assets/icons/icon-512.png:
// icon.ico (16 to 256 px, for the app, installer and uninstaller), tray-32.png and tray-64.png (high-DPI tray).
// Runs in Electron for its image resizer. Run: npx electron scripts/make-icon.js
const fs = require('node:fs');
const path = require('node:path');
const { app, nativeImage } = require('electron');

const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];
const TRAY_SIZES = [32, 64];
const dir = path.join(__dirname, '../assets/icons');

// An .ico file holding one PNG per size. A width or height of 0 means 256.
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, data }) => {
    const entry = Buffer.alloc(16);
    entry[0] = size % 256;
    entry[1] = size % 256;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map((image) => image.data)]);
}

app.whenReady().then(() => {
  const source = nativeImage.createFromPath(path.join(dir, 'icon-512.png'));
  if (source.isEmpty()) throw new Error(`Could not read ${path.join(dir, 'icon-512.png')}`);
  const resized = (size) => source.resize({ width: size, height: size, quality: 'best' }).toPNG();

  fs.writeFileSync(path.join(dir, 'icon.ico'), ico(ICO_SIZES.map((size) => ({ size, data: resized(size) }))));
  for (const size of TRAY_SIZES) fs.writeFileSync(path.join(dir, `tray-${size}.png`), resized(size));
  console.log(`Wrote icon.ico (${ICO_SIZES.join(', ')} px) and ${TRAY_SIZES.map((size) => `tray-${size}.png`).join(', ')} in ${dir}`);
  app.quit();
});
