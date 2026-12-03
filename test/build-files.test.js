const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const mascotsDir = path.join(root, 'src/mascots');
const { files } = require('../package.json').build;
// Both windows sit at src/renderer/<name>/, so image paths resolve the same from either.
const pageDir = path.join(root, 'src/renderer/overlay');

// Runs a mascot file and its mount() with a minimal fake page, recording every image it loads.
function imagesUsedBy(id) {
  const urls = new Set();
  const element = () => ({
    dataset: {},
    classList: { add() {}, remove() {} },
    append() {},
    set src(url) { urls.add(url); },
  });
  const window = {};
  class Image { set src(url) { urls.add(url); } }
  const code = fs.readFileSync(path.join(mascotsDir, id, 'mascot.js'), 'utf8');
  vm.runInNewContext(code, { window, Image, document: { createElement: element }, setTimeout, clearTimeout, setInterval, clearInterval });

  const mascot = window.mascots[id];
  assert.ok(mascot, `${id}/mascot.js registers window.mascots.${id}`);
  mascot.mount({ element: element() });
  // The card art in the main window.
  for (const [, url] of mascot.art.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)) urls.add(url);

  return [...urls].map((url) =>
    path.relative(root, path.resolve(pageDir, decodeURIComponent(url))).split(path.sep).join('/'));
}

const ids = fs.readdirSync(mascotsDir).filter((id) => fs.existsSync(path.join(mascotsDir, id, 'mascot.js')));

test('the glob matcher used below is available', () => {
  assert.equal(typeof path.posix.matchesGlob, 'function', 'path.posix.matchesGlob is missing in this Node version');
});

test('every image a mascot uses exists and is packed into the installer', () => {
  const checked = new Set();
  for (const id of ids) {
    const used = imagesUsedBy(id);
    // Guards against passing because nothing was found.
    if (['wren', 'theo', 'ohm'].includes(id)) assert.ok(used.length > 0, `found no images for ${id}`);
    for (const file of used) {
      assert.ok(fs.existsSync(path.join(root, file)), `${id} uses ${file}, which does not exist`);
      assert.ok(files.some((pattern) => path.posix.matchesGlob(file, pattern)),
        `${id} uses ${file}, which no build.files pattern includes`);
      checked.add(file);
    }
  }
  // Wren 5, Theo 12 and Ohm 7 poses.
  assert.equal(checked.size, 24);
});

test('the app and installer use assets/icons/icon.ico, which holds a 256 x 256 image', () => {
  const { build } = require('../package.json');
  assert.equal(build.win.icon, 'assets/icons/icon.ico');
  assert.equal(build.nsis.installerIcon, 'assets/icons/icon.ico');
  assert.equal(build.nsis.uninstallerIcon, 'assets/icons/icon.ico');

  const icon = fs.readFileSync(path.join(root, 'assets/icons/icon.ico'));
  assert.equal(icon.readUInt16LE(0), 0, 'reserved field');
  assert.equal(icon.readUInt16LE(2), 1, 'type is icon');
  const count = icon.readUInt16LE(4);
  const entries = Array.from({ length: count }, (_, i) => icon.subarray(6 + 16 * i, 22 + 16 * i));
  // In an .ico entry, a width and height of 0 mean 256.
  const large = entries.find((entry) => entry[0] === 0 && entry[1] === 0);
  assert.ok(large, 'no 256 x 256 entry');
  const image = icon.subarray(large.readUInt32LE(12), large.readUInt32LE(12) + large.readUInt32LE(8));
  assert.equal(image.toString('latin1', 1, 4), 'PNG');
  assert.equal(image.readUInt32BE(16), 256, 'PNG width');
  assert.equal(image.readUInt32BE(20), 256, 'PNG height');
});

test('the license, window icon and tray icons are packed into the installer', () => {
  const packed = ['assets/mascot-packs/toon/License.txt', 'assets/icons/icon.ico', 'assets/icons/tray-32.png', 'assets/icons/tray-64.png'];
  for (const file of packed) {
    assert.ok(fs.existsSync(path.join(root, file)), `${file} does not exist`);
    assert.ok(files.some((pattern) => path.posix.matchesGlob(file, pattern)), `${file} is not in build.files`);
  }
});

test('the tray icons are 32 x 32 and 64 x 64 PNGs', () => {
  for (const size of [32, 64]) {
    const image = fs.readFileSync(path.join(root, `assets/icons/tray-${size}.png`));
    assert.equal(image.toString('latin1', 1, 4), 'PNG');
    assert.equal(image.readUInt32BE(16), size, 'PNG width');
    assert.equal(image.readUInt32BE(20), size, 'PNG height');
  }
});

// The website and its tools are published separately and must never end up in the installer.
test('nothing from website/ or tools/ is packed into the installer', () => {
  const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true })
    .flatMap((entry) => (entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]));
  const outside = [...walk('website'), ...walk('tools')];
  assert.ok(outside.includes('website/index.html'), 'website/index.html is missing');
  for (const file of outside) {
    assert.ok(!files.some((pattern) => path.posix.matchesGlob(file, pattern)), `${file} would be packed into the installer`);
  }
});

// Installed copies update themselves from the same GitHub repo the website downloads from.
test('updates come from the GitHub repo the website links to, and electron-updater is packed', () => {
  const pkg = require('../package.json');
  assert.deepEqual(pkg.build.publish, [{ provider: 'github', owner: 'Roweet1604', repo: 'Dobuddy' }]);
  assert.ok(pkg.dependencies['electron-updater'], 'electron-updater must be a dependency, not a devDependency');
  const site = fs.readFileSync(path.join(root, 'website/script.js'), 'utf8');
  assert.match(site, /githubUser: 'Roweet1604'/);
  assert.match(site, /repo: 'Dobuddy'/);
  const release = fs.readFileSync(path.join(root, '.github/workflows/release.yml'), 'utf8');
  for (const file of ['dist/Dobuddy-Setup.exe', 'dist/latest.yml']) assert.ok(release.includes(file), `release.yml does not upload ${file}`);
  assert.equal(pkg.build.appId, 'com.rohit.mascottodo', 'the appId must never change');
});
