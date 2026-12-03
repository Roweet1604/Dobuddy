// Makes the Microsoft Store screenshots (1920 x 1080) from the app screenshots in website/img, each on a
// Dobuddy-coloured background with a short caption. Retake those first with tools/screenshots.js if the app changed,
// and with tools/screenshots.js --store for the Store's own Settings shot.
// Saves store/screenshots/01-reminder.png and the rest.
// Run: npx electron tools/store-screenshots.js
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, screen } = require('electron');

const root = path.join(__dirname, '..');
const img = (name) => pathToFileURL(path.join(root, 'website/img', name)).href;
const out = path.join(root, 'store/screenshots');
const WIDTH = 1920;
const HEIGHT = 1080;

const SLIDES = [
  { file: '01-reminder', title: 'Your buddy pops up when a task is due', text: 'Click Done, or Snooze and it comes back later.', shots: ['shot-reminder.png'] },
  { file: '02-tasks', title: 'All your tasks, pinned below your buddy', text: 'Repeat them every day, on weekdays, weekly or on the days you choose.', shots: ['shot-tasks.png'] },
  { file: '03-buddies', title: 'Pick a buddy, or put your own face on one', text: 'Six buddies, each with its own way of showing up.', shots: ['shot-mascots.png', 'shot-my-avatar.png'] },
  { file: '04-settings', title: 'Quiet hours, sound and more', text: 'No account. Everything stays on your PC.', shots: ['shot-settings-store.png'] },
];

function page({ title, text, shots }) {
  const pictures = shots.map((name) => `<img src="${img(name)}" alt="">`).join('');
  return `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=Figtree:wght@500&display=swap">
<style>
  html, body { margin: 0; width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
  body { display: grid; grid-template-columns: 640px 1fr; align-items: center; gap: 40px; padding: 0 90px; box-sizing: border-box;
    background: radial-gradient(circle at 80% 20%, #5b36a8, #4b2a8c 55%, #3f2580); color: #fff;
    font-family: 'Figtree', 'Segoe UI', sans-serif; }
  .logo { width: 96px; height: 96px; border-radius: 22px; border: 4px solid #111; box-shadow: 6px 6px 0 #111; }
  h1 { margin: 36px 0 20px; font: 800 76px/1.02 'Bricolage Grotesque', 'Segoe UI', sans-serif; color: #ffd21f;
    -webkit-text-stroke: 2px #111; paint-order: stroke fill; text-shadow: 5px 5px 0 #111; }
  p { margin: 0; font-size: 34px; line-height: 1.35; color: #fff2cc; }
  .shots { display: flex; align-items: center; justify-content: center; gap: 36px; height: 100%; }
  .shots img { max-height: 900px; max-width: ${shots.length > 1 ? 540 : 1000}px; object-fit: contain; background: #fff2cc;
    border: 5px solid #111; border-radius: 26px; box-shadow: 12px 12px 0 #111; }
</style></head><body>
  <div><img class="logo" src="${img('icon-512.png')}" alt=""><h1>${title}</h1><p>${text}</p></div>
  <div class="shots">${pictures}</div>
</body></html>`;
}

app.whenReady().then(async () => {
  fs.mkdirSync(out, { recursive: true });
  // Windows keeps a window within the screen, so a smaller screen gets a smaller window with the page zoomed out:
  // the page is still laid out at 1920 x 1080, and the capture is scaled to exactly that.
  const area = screen.getPrimaryDisplay().workAreaSize;
  const zoom = Math.min(1, (area.width - 40) / WIDTH, (area.height - 40) / HEIGHT);
  const win = new BrowserWindow({
    show: false, width: Math.floor(WIDTH * zoom), height: Math.floor(HEIGHT * zoom), useContentSize: true, frame: false,
    webPreferences: { zoomFactor: zoom },
  });
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dobuddy-store-'));
  for (const slide of SLIDES) {
    const file = path.join(temp, `${slide.file}.html`);
    fs.writeFileSync(file, page(slide));
    await win.loadFile(file);
    await win.webContents.executeJavaScript('document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode())))');
    await new Promise((resolve) => setTimeout(resolve, 300));
    let image = await win.webContents.capturePage();
    const layout = await win.webContents.executeJavaScript('[innerWidth, innerHeight]');
    // Zooming can round the layout by a pixel or two, which the fixed-size page does not notice.
    if (Math.abs(layout[0] - WIDTH) > 4 || Math.abs(layout[1] - HEIGHT) > 4) console.warn(`Laid out at ${layout.join(' x ')}, not ${WIDTH} x ${HEIGHT}`);
    if (image.getSize().width !== WIDTH) image = image.resize({ width: WIDTH, height: HEIGHT, quality: 'best' });
    fs.writeFileSync(path.join(out, `${slide.file}.png`), image.toPNG());
    console.log(`${slide.file}.png ${image.getSize().width} x ${image.getSize().height}`);
  }
  fs.rmSync(temp, { recursive: true, force: true });
  app.quit();
});
