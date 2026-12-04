# Dobuddy

A little buddy pops up on your screen and tells you what to do today.
Dobuddy is a free todo app for Windows 10 and 11. No account, and nothing leaves your PC.

**[Get it from Microsoft Store](https://apps.microsoft.com/detail/9NQG3ZCD83WS)**
 · [Download installer (.exe)](https://github.com/Roweet1604/Dobuddy/releases/latest/download/Dobuddy-Setup.exe)
 · [Website](https://roweet1604.github.io/Dobuddy/)
 · [Report a problem](https://github.com/Roweet1604/Dobuddy/issues/new/choose)
 · [Privacy](PRIVACY.md)
 · [Changes](CHANGELOG.md)

<p>
  <img src="website/img/shot-tasks.png" alt="The Tasks tab: Theo in a purple room above task notes." width="300">
  <img src="website/img/shot-reminder.png" alt="A reminder: Theo under a bubble saying Call the dentist about Friday, with Done and Snooze." width="300">
</p>

## What it does

- **Reminders with a buddy.** When a task is due, your buddy pops up on screen. Click **Done**, or **Snooze** and
  it comes back later. Each morning it shows a summary of today's and overdue tasks.
- **Six buddies, or your own face.** Acrobat, Bolt, Nova, Wren, Theo and Ohm. **My Avatar** puts your photo on any
  of them, blended into the costume or replacing the whole head.
- **Repeating tasks:** every day, weekdays, every week, or the days you choose.
- **Quiet hours and pause:** no reminders between set times, or for an hour from the tray menu.
- **Quick add:** press **Ctrl + Alt + Shift + T** anywhere to add a task (changeable in Settings).
- **Your choice of screen** on a PC with more than one.
- **Export, import and backups** of your tasks.
- **Sound** on or off with a volume, and a **gentle animation** option.
- **Updates itself:** through the Microsoft Store, or from GitHub once a day at most for the direct download
  (can be turned off).

## Install

**Microsoft Store (recommended):** [get Dobuddy from the Microsoft Store](https://apps.microsoft.com/detail/9NQG3ZCD83WS).
It is signed by Microsoft, shows no Windows warning and updates itself.

**Direct download**, for PCs that can't use the Store:

1. [Download `Dobuddy-Setup.exe`](https://github.com/Roweet1604/Dobuddy/releases/latest/download/Dobuddy-Setup.exe).
2. Open it from your Downloads folder. Dobuddy installs and opens.
3. If Windows shows a blue **"Windows protected your PC"** box, click **More info**, then **Run anyway**.
   This is because Dobuddy is new and not yet code-signed, so Windows does not recognise it yet.

Closing the window keeps Dobuddy in the tray, by the clock, so reminders still arrive. To quit, right-click the tray
icon and choose **Quit**.

**Uninstall:** Settings → Apps → Installed apps → Dobuddy → ⋯ → Uninstall. Your tasks stay in `%APPDATA%\Dobuddy`
in case you reinstall; delete that folder to remove them too.

## How reminders behave

| Situation | What happens |
|---|---|
| Task is due | Your buddy appears with Done and Snooze, and a soft chime (changeable) |
| Snooze | Returns after 10 minutes (changeable) |
| No response for 60 seconds | Hides and retries after 5 minutes, 3 tries in total |
| PC locked or asleep | Waits, then shows what was missed |
| Quiet hours, or paused from the tray | Waits until they end |
| First check after 07:00 (changeable) | Summary of today's and overdue tasks |
| Repeating task not finished | Moves to the next day it repeats on |

The app used to be called Mascot Todo. On the first launch after the rename, if `%APPDATA%\Dobuddy` has no data yet,
everything in `%APPDATA%\Mascot Todo` (tasks, settings, `avatar.png`) is copied there once.

If something goes wrong, Dobuddy shows a short message and writes details to `%APPDATA%\Dobuddy\logs\dobuddy.log`.
Settings → **Open logs folder** opens it, to attach to a [bug report](https://github.com/Roweet1604/Dobuddy/issues/new/choose).

## For developers

Needs Node.js. Open this folder in VS Code, then press Ctrl + ` for the terminal.

    npm install
    npm test
    npm start

To check the overlay, click **Test reminder** in the Settings tab.

**My Avatar:** the cropped 256 x 256 photo is kept only as `avatar.png` in the app's user data folder, never in the
project or the installer. Each mascot's `head` setting in its `mascot.js` says where the face goes and holds its face
mask and costume.

Wren, Theo and Ohm use art from Kenney's Toon Characters 1 (www.kenney.nl, CC0), kept in `assets/mascot-packs/toon`.

### Build the installer

    npm run dist

The installer, `Dobuddy-Setup.exe`, and `latest.yml` (read by installed copies to update) appear in `dist`.
It is unsigned, so Windows may show a SmartScreen warning.

### Build for the Microsoft Store

    npx electron scripts/make-store-assets.js   makes the tile and logo images in build/appx (from assets/icons)
    npm run dist:store

This makes `dist/Dobuddy-Store-<version>.appx` with the Partner Center identity in `build.appx` of
`package.json`. The Store version turns off its own update checks and hides "Check for updates" (the Store
updates it), and starts with Windows through the package's startup task, switched in Windows Settings > Apps >
Startup. The Store text, age rating answers and screenshots are in [STORE-LISTING.md](STORE-LISTING.md);
`npx electron tools/store-screenshots.js` makes the 1920 x 1080 screenshots in `store/screenshots`.

### Website and releases

`website/` is the one-page download site (plain HTML, CSS and JS; open `website/index.html` to preview it).
Download links, version and size are set in the `CONFIG` block at the top of `website/script.js`.
It is never packed into the installer.

    node tools/copy-site-assets.js      copies the icons and mascot art into website/img
    npx electron tools/screenshots.js   retakes the app screenshots with sample data for "Sam"
    npx electron scripts/make-icon.js   remakes icon.ico and the tray icons from assets/icons/icon-512.png

`.github/workflows/pages.yml` publishes `website/` to GitHub Pages on every push to `main`.
`.github/workflows/release.yml` builds the installer for a tag such as `v0.1.0` (it must match the version in
`package.json`) and attaches `Dobuddy-Setup.exe`, its `.blockmap` and `latest.yml` to that GitHub Release.

### Folders

    src/core      tasks, reminders, repeats, quiet hours, saving, export and backups, the log (no screen code)
    src/main      Electron app, tray, windows, updates
    src/renderer  main window, overlay and quick add box
    src/mascots   one folder per mascot
    test          tests for src/core, the task board and the build settings
    website       the download site
    tools         scripts that build the site's and the Store's images
    store         Microsoft Store screenshots
    build/appx    Microsoft Store tile and logo images

## License

[MIT](LICENSE). The Kenney character art is CC0.
