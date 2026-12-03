// Copies the app's own art into website/img: the icons, and every mascot as the app shows it.
// Acrobat, Bolt and Nova are drawn in code, so their SVG is written out. Wren, Theo and Ohm are Kenney
// pose PNGs (CC0), and only the idle and cheer poses the app ships are copied.
// Run: node tools/copy-site-assets.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const mascotsDir = path.join(root, 'src/mascots');
const out = path.join(root, 'website/img');
const POSES = ['idle', 'cheer0'];

fs.mkdirSync(path.join(out, 'mascots'), { recursive: true });
for (const file of ['icon-512.png', 'dobuddy-icon.svg']) {
  fs.copyFileSync(path.join(root, 'assets/icons', file), path.join(out, file));
}

const ids = fs.readdirSync(mascotsDir).filter((id) => id !== 'avatar' && fs.existsSync(path.join(mascotsDir, id, 'mascot.js')));
for (const id of ids) {
  const code = fs.readFileSync(path.join(mascotsDir, id, 'mascot.js'), 'utf8');
  const window = {};
  vm.runInNewContext(code, { window, setTimeout, clearTimeout, setInterval, clearInterval });
  const { art } = window.mascots[id];

  if (art.trim().startsWith('<svg')) {
    const svg = art.trim().replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    fs.writeFileSync(path.join(out, 'mascots', `${id}.svg`), `${svg}\n`);
    console.log(`${id}.svg`);
    continue;
  }
  // The pose folder, as the mascot's code names it relative to src/renderer/<window>/.
  const dir = decodeURIComponent(/const DIR = '([^']+)'/.exec(code)[1]);
  for (const pose of POSES) {
    const from = path.resolve(root, 'src/renderer/main', `${dir}${pose}.png`);
    fs.copyFileSync(from, path.join(out, 'mascots', `${id}-${pose}.png`));
    console.log(`${id}-${pose}.png`);
  }
}
