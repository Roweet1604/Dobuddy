const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { shouldCheckForUpdates } = require('../src/core/updates');
const { packageFamilyName, realFolder } = require('../src/core/msix');

const root = path.join(__dirname, '..');
const pkg = require('../package.json');
const { build } = pkg;

function walk(dir) {
  if (!fs.existsSync(path.join(root, dir))) return [];
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true })
    .flatMap((entry) => (entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]));
}

// ---------- The Store build ----------

test('npm run dist:store builds only the appx package and publishes nothing', () => {
  assert.equal(pkg.scripts['dist:store'], 'electron-builder --win appx --x64 --publish never');
});

test('the Store package uses the Partner Center identity', () => {
  assert.equal(build.appx.identityName, 'Roweet.Dobuddy');
  assert.equal(build.appx.publisher, 'CN=082987B3-B526-45B4-8687-5E57BD33F83E');
  assert.equal(build.appx.publisherDisplayName, 'Roweet');
  assert.equal(build.appx.displayName, 'Dobuddy');
  assert.equal(build.appx.addAutoLaunchExtension, true, 'Start with Windows needs the package startup task');
});

test('the Store build packs the same files as the installer: nothing from website/, tools/ or store/', () => {
  // The appx target has no file list of its own, so build.files decides for both builds.
  for (const options of [build.appx, build.win]) {
    for (const key of ['files', 'extraFiles', 'extraResources']) assert.equal(options[key], undefined, `${key} would change what is packed`);
  }
  assert.equal(build.extraFiles, undefined);
  assert.equal(build.extraResources, undefined);
  const outside = [...walk('website'), ...walk('tools'), ...walk('store')];
  assert.ok(outside.includes('website/privacy.html'));
  for (const file of outside) {
    assert.ok(!build.files.some((pattern) => path.posix.matchesGlob(file, pattern)), `${file} would be packed`);
  }
});

test('the NSIS installer settings are unchanged', () => {
  assert.equal(build.appId, 'com.rohit.mascottodo');
  assert.equal(build.productName, 'Dobuddy');
  assert.equal(pkg.scripts.dist, 'electron-builder --win');
  assert.deepEqual(build.win, { target: 'nsis', icon: 'assets/icons/icon.ico' });
  assert.deepEqual(build.nsis, {
    installerIcon: 'assets/icons/icon.ico',
    uninstallerIcon: 'assets/icons/icon.ico',
    artifactName: 'Dobuddy-Setup.exe',
    shortcutName: 'Dobuddy',
  });
});

test('the Store tile and logo images exist at their sizes', () => {
  const sizes = {
    'StoreLogo.scale-100.png': [50, 50],
    'Square44x44Logo.scale-100.png': [44, 44],
    'Square150x150Logo.scale-100.png': [150, 150],
    'Wide310x150Logo.scale-100.png': [310, 150],
    'LargeTile.scale-100.png': [310, 310],
    'SmallTile.scale-100.png': [71, 71],
    'Square44x44Logo.targetsize-256_altform-unplated.png': [256, 256],
  };
  for (const [name, [width, height]] of Object.entries(sizes)) {
    const image = fs.readFileSync(path.join(root, 'build/appx', name));
    assert.equal(image.toString('latin1', 1, 4), 'PNG', name);
    assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [width, height], name);
  }
});

// ---------- Inside the Store package ----------

test('the Store version never checks GitHub for updates', () => {
  const now = Date.now();
  assert.equal(shouldCheckForUpdates({ packaged: true, store: true, enabled: true, lastCheck: null, now }), false);
  assert.equal(shouldCheckForUpdates({ packaged: true, store: false, enabled: true, lastCheck: null, now }), true);
});

test('logs and backups open where Windows really keeps a packaged app\'s AppData', () => {
  const execPath = 'C:\\Program Files\\WindowsApps\\Roweet.Dobuddy_0.1.1.0_x64__8wekyb3d8bbwe\\app\\Dobuddy.exe';
  assert.equal(packageFamilyName(execPath), 'Roweet.Dobuddy_8wekyb3d8bbwe');
  const where = { execPath, appData: 'C:\\Users\\Sam\\AppData\\Roaming', localAppData: 'C:\\Users\\Sam\\AppData\\Local' };
  assert.equal(realFolder('C:\\Users\\Sam\\AppData\\Roaming\\Dobuddy\\logs', where),
    'C:\\Users\\Sam\\AppData\\Local\\Packages\\Roweet.Dobuddy_8wekyb3d8bbwe\\LocalCache\\Roaming\\Dobuddy\\logs');
  // Not packaged, or not under AppData: unchanged.
  assert.equal(realFolder('C:\\Users\\Sam\\AppData\\Roaming\\Dobuddy', { ...where, execPath: 'C:\\Program Files\\Dobuddy\\Dobuddy.exe' }),
    'C:\\Users\\Sam\\AppData\\Roaming\\Dobuddy');
  assert.equal(realFolder('D:\\Backups', where), 'D:\\Backups');
});
