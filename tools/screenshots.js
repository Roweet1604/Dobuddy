// Takes screenshots of the real app for the website, with sample data for "Sam" in a temporary data folder,
// so your own tasks, settings and photo are never read or changed.
// Saves website/img/shot-{reminder,tasks,mascots,my-avatar,settings}.png.
// With --store, it runs as the Microsoft Store version and saves only shot-settings-store.png: Settings scrolled to
// quiet hours and sound, for the Store screenshots (tools/store-screenshots.js).
// The windows appear on screen for a few seconds while this runs.
// Run: npx electron tools/screenshots.js [--store]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow, nativeImage } = require('electron');
const { dayKey, atTime, addDay } = require('../src/core/dates');

const root = path.join(__dirname, '..');
const storeMode = process.argv.includes('--store');
// What Electron sets inside a Store (MSIX) package. The app reads it when it starts, below.
if (storeMode) Object.defineProperty(process, 'windowsStore', { value: true });
const out = path.join(root, 'website/img');
const MINUTE = 60 * 1000;

// The app still holds files in its folder while it quits, so each run also removes the folders of earlier runs.
for (const old of fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith('dobuddy-shots-'))) {
  try {
    fs.rmSync(path.join(os.tmpdir(), old), { recursive: true, force: true });
  } catch {
    // Still in use; the next run tries again.
  }
}
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'dobuddy-shots-'));
app.setPath('userData', userData);

function sampleData() {
  const now = Date.now();
  const tomorrow = addDay(now);
  const task = (title, due, more = {}) => ({
    id: `sample-${title.length}-${due}`, title, due, repeat: 'none', remindAt: due, ignoredCount: 0, done: false, doneAt: null, ...more,
  });
  return {
    tasks: [
      // Due a moment ago, so the reminder pops up as soon as the app starts.
      task('Call the dentist about Friday', now - 30 * 1000),
      task('Water the plants', now + 90 * MINUTE, { repeat: 'daily' }),
      task('Finish the history essay', now + 4 * 60 * MINUTE),
      task('Buy milk and bread', atTime(tomorrow, 9, 30)),
      task('30 minute walk', atTime(tomorrow, 7, 15), { repeat: 'daily' }),
      task('Reply to Alex', now - 2 * 60 * MINUTE, { done: true, doneAt: now - 60 * MINUTE }),
    ],
    settings: {
      snoozeMinutes: 10, retryMinutes: 5, ignoreAfterSeconds: 60, maxIgnores: 3, dayStartTime: '07:00',
      startWithWindows: true, userName: 'Sam', mascot: 'theo',
      avatarBase: 'wren', avatarStyle: 'soft', avatarMode: 'blend', avatarShape: 'circle', avatarBorder: 'none', avatarHeadSize: 100,
      // Only the Store shot shows quiet hours. Elsewhere they stay off, as they would hold back the reminder at night.
      quietHoursEnabled: storeMode,
    },
    // The morning summary has already been shown today, so the reminder above is what appears.
    lastSummaryDate: dayKey(now),
  };
}

// My Avatar's sample photo is the Dobuddy face from the app icon, never a real person.
function samplePhoto() {
  const icon = nativeImage.createFromPath(path.join(root, 'assets/icons/icon-512.png'));
  return icon.crop({ x: 76, y: 92, width: 360, height: 360 }).resize({ width: 256, height: 256, quality: 'best' }).toPNG();
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function windowTitled(title) {
  for (let i = 0; i < 100; i++) {
    const win = BrowserWindow.getAllWindows().find((w) => w.getTitle() === title && !w.webContents.isLoading());
    if (win) return win;
    await wait(100);
  }
  throw new Error(`No window titled ${title}`);
}

// Captures the whole page, or everything the elements matching selector cover, with some room around it.
// solid names an element that must come out fully opaque at its centre; the capture is retried until it does.
async function save(win, name, selector, pad = 0, solid = null) {
  let rect;
  if (selector) {
    rect = await win.webContents.executeJavaScript(`(() => {
      const rects = [...document.querySelectorAll(${JSON.stringify(selector)})]
        .map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height);
      const x = Math.min(...rects.map((r) => r.left));
      const y = Math.min(...rects.map((r) => r.top));
      const right = Math.min(innerWidth, Math.max(...rects.map((r) => r.right)));
      const bottom = Math.min(innerHeight, Math.max(...rects.map((r) => r.bottom)));
      return { x, y, width: right - x, height: bottom - y };
    })()`);
    const x = Math.max(0, Math.floor(rect.x - pad));
    const y = Math.max(0, Math.floor(rect.y - pad));
    rect = { x, y, width: Math.ceil(rect.width + 2 * pad), height: Math.ceil(rect.height + 2 * pad) };
  }
  let image = await win.webContents.capturePage(rect);
  for (let tries = 0; solid && tries < 20 && !(await isOpaque(win, image, rect, solid)); tries++) {
    win.webContents.invalidate();
    await wait(400);
    image = await win.webContents.capturePage(rect);
  }
  fs.writeFileSync(path.join(out, `shot-${name}.png`), image.toPNG());
  console.log(`shot-${name}.png ${image.getSize().width} x ${image.getSize().height}`);
}

// The transparent overlay sometimes gives a frame that is not fully painted, which looks faded.
async function isOpaque(win, image, rect, selector) {
  const centre = await win.webContents.executeJavaScript(`(() => {
    const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  const { width, height } = image.getSize();
  const scale = width / rect.width;
  const x = Math.round((centre.x - rect.x) * scale);
  const y = Math.round((centre.y - rect.y) * scale);
  if (x < 0 || y < 0 || x >= width || y >= height) return true;
  // BGRA, 4 bytes a pixel.
  return image.toBitmap()[(y * width + x) * 4 + 3] === 255;
}

async function click(win, selector) {
  await win.webContents.executeJavaScript(`document.querySelector(${JSON.stringify(selector)}).click()`);
  await wait(600);
}

async function run() {
  const overlay = await windowTitled('Mascot overlay');
  const main = await windowTitled('Dobuddy');
  main.setContentSize(560, 720);
  main.center();

  if (storeMode) {
    await wait(2000);
    await click(main, '#tab-settings');
    await main.webContents.executeJavaScript(`document.querySelector('.settings-heading').scrollIntoView({ block: 'start' })`);
    await wait(600);
    await save(main, 'settings-store');
    return;
  }

  await wait(2000);
  await save(main, 'tasks');
  await click(main, '#tab-mascots');
  await save(main, 'mascots');
  await main.webContents.executeJavaScript(`document.querySelector('.avatar-card').scrollIntoView({ block: 'center' })`);
  await wait(800);
  await save(main, 'my-avatar', '.avatar-card', 6);
  await click(main, '#tab-settings');
  await save(main, 'settings');

  // Theo has walked in with the dentist reminder by now. It stays up for a minute. The main window is hidden
  // first, because a window over the overlay leaves parts of the capture faded.
  main.hide();
  await wait(1500);
  await save(overlay, 'reminder', '#actor, #actor *', 16, '#bubble');
}

fs.writeFileSync(path.join(userData, 'data.json'), JSON.stringify(sampleData(), null, 2));
app.whenReady().then(() => {
  fs.writeFileSync(path.join(userData, 'avatar.png'), samplePhoto());
  run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  }).finally(() => app.quit());
});

// The app itself, unchanged, reading the sample folder above.
require('../src/main/main.js');
