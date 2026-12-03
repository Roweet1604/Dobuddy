# Dobuddy

A desktop todo app where a mascot reminds you of today's work.
The main window has three tabs. **Tasks** shows your saved mascot in its room above your task notes.
**Mascots** lets you pick Acrobat, Bolt, Nova, Wren, Theo or Ohm (each has a Preview button), and
**Settings** holds your name, snooze, morning summary time and startup. Mascot and settings changes
apply only when you click Save.

**My Avatar** puts your own photo as the face on one of the six bodies. The cropped 256 x 256 photo is kept
only as `avatar.png` in the app's user data folder (`%APPDATA%\Dobuddy`), never in the project or the
installer, and it is never uploaded. Each mascot's `head` setting in its `mascot.js` says where the face goes and
holds its face mask and costume. **Face style** (Natural, Soft cartoon, Strong cartoon) changes only how the photo is
drawn; the saved photo itself stays as cropped. **Face mode** blends the face into the costume (the default) or
**Replace head**s it: the whole head is removed and the photo sits on the neck, with a shape, border and size of your choice.

Wren, Theo and Ohm use art from Kenney's Toon Characters 1 (www.kenney.nl, CC0),
kept in `assets/mascot-packs/toon`.

## Run it (VS Code terminal)

Needs Node.js. Open this folder in VS Code, then press Ctrl + ` for the terminal.

    npm install --save-dev electron electron-builder
    npm test
    npm start

To check the overlay, click **Test reminder** in the Settings tab.
Closing the window keeps the app in the tray. Quit from the tray icon's menu.

## Build the installer

    npm run dist

The installer, `Dobuddy-Setup.exe`, appears in the `dist` folder. It is unsigned, so Windows
may show a SmartScreen warning.

## Website and releases

`website/` is the one-page download site (plain HTML, CSS and JS; open `website/index.html` to preview it).
Download links, version and size are set in the `CONFIG` block at the top of `website/script.js`.
It is never packed into the installer.

    node tools/copy-site-assets.js      copies the icons and mascot art into website/img
    npx electron tools/screenshots.js   retakes the app screenshots with sample data for "Sam"
    npx electron scripts/make-icon.js   remakes icon.ico and the tray icons from assets/icons/icon-512.png

`.github/workflows/pages.yml` publishes `website/` to GitHub Pages on every push to `main`.
`.github/workflows/release.yml` builds `Dobuddy-Setup.exe` for a tag such as `v0.1.0` (it must match the version in
`package.json`) and attaches it to that GitHub Release.

## How reminders behave

| Situation | What happens |
|---|---|
| Task is due | Mascot appears with Done and Snooze |
| Snooze | Returns after 10 minutes (changeable) |
| No response for 60 seconds | Hides and retries after 5 minutes, 3 tries in total |
| PC locked or asleep | Waits, then shows what was missed |
| First check after 07:00 (changeable) | Summary of today's and overdue tasks |
| Daily task not finished | Moves to the next day |

The app used to be called Mascot Todo. On the first launch after the rename, if `%APPDATA%\Dobuddy` does not
exist yet, everything in `%APPDATA%\Mascot Todo` (tasks, settings, `avatar.png`) is copied there once.

## Folders

    src/core      tasks, reminders, saving, data folder migration (no screen code)
    src/main      Electron app, tray, windows
    src/renderer  main window and overlay
    src/mascots   one folder per mascot
    test          tests for src/core, the task board and the build file list
    website       the download site
    tools         scripts that build the site's images
