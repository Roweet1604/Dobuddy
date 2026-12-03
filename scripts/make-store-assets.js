// Makes the Microsoft Store (appx) tile and logo images in build/appx, where electron-builder looks for them.
// Source: assets/icons/icon-1024.png if it exists, otherwise icon-512.png. The art is never drawn larger than the
// source, so a scale that would need that is left out and Windows uses the next smaller one.
// Runs in Electron for its image resizer. Run: npx electron scripts/make-store-assets.js
const fs = require('node:fs');
const path = require('node:path');
const { app, nativeImage } = require('electron');

const icons = path.join(__dirname, '../assets/icons');
const out = path.join(__dirname, '../build/appx');
const SCALES = [100, 125, 150, 200, 400];

// name, size at 100%, and how much of the tile's height the icon fills (the rest is the tile's own colour).
const ASSETS = [
  { name: 'StoreLogo', width: 50, height: 50, fill: 1 },
  { name: 'Square44x44Logo', width: 44, height: 44, fill: 1 },
  { name: 'SmallTile', width: 71, height: 71, fill: 0.7 },
  { name: 'Square150x150Logo', width: 150, height: 150, fill: 0.66 },
  { name: 'Wide310x150Logo', width: 310, height: 150, fill: 0.66 },
  { name: 'LargeTile', width: 310, height: 310, fill: 0.6 },
];
// The taskbar, Start menu and file lists ask for these exact sizes of Square44x44Logo.
const TARGET_SIZES = [16, 24, 32, 48, 256];

// The icon centred on a transparent canvas.
function tile(source, width, height, iconSize) {
  const icon = source.resize({ width: iconSize, height: iconSize, quality: 'best' }).toBitmap();
  const canvas = Buffer.alloc(width * height * 4);
  const left = Math.round((width - iconSize) / 2);
  const top = Math.round((height - iconSize) / 2);
  for (let y = 0; y < iconSize; y++) {
    icon.copy(canvas, ((top + y) * width + left) * 4, y * iconSize * 4, (y + 1) * iconSize * 4);
  }
  return nativeImage.createFromBitmap(canvas, { width, height }).toPNG();
}

app.whenReady().then(() => {
  const big = path.join(icons, 'icon-1024.png');
  const file = fs.existsSync(big) ? big : path.join(icons, 'icon-512.png');
  const source = nativeImage.createFromPath(file);
  if (source.isEmpty()) throw new Error(`Could not read ${file}`);
  const max = source.getSize().width;

  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const written = [];
  const write = (name, png) => {
    fs.writeFileSync(path.join(out, name), png);
    written.push(name);
  };

  for (const { name, width, height, fill } of ASSETS) {
    for (const scale of SCALES) {
      const w = Math.round((width * scale) / 100);
      const h = Math.round((height * scale) / 100);
      const iconSize = Math.round(h * fill);
      if (iconSize > max) continue;
      write(`${name}.scale-${scale}.png`, tile(source, w, h, iconSize));
    }
  }
  for (const size of TARGET_SIZES) {
    if (size > max) continue;
    const png = tile(source, size, size, size);
    write(`Square44x44Logo.targetsize-${size}.png`, png);
    // "Unplated" is how the icon looks on the taskbar, without a tile colour behind it.
    write(`Square44x44Logo.targetsize-${size}_altform-unplated.png`, png);
  }
  console.log(`Wrote ${written.length} images to ${out} from ${path.basename(file)}`);
  app.quit();
});
