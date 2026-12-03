# Changelog

All notable changes to Dobuddy. Versions follow [Semantic Versioning](https://semver.org/).

## 0.1.1 (unreleased)

### Added
- **Repeating tasks:** every day, weekdays, every week, or the days you choose.
- **Quiet hours and pause:** no reminders between set times, or for an hour from the tray menu. Reminders wait
  and come afterwards.
- **Welcome:** on a first install, set your name, pick a buddy, add a first task, and choose Start with Windows
  and sound.
- **Quick add:** a keyboard shortcut (Ctrl + Alt + Shift + T by default, changeable or off in Settings) opens a
  small box to add a task from anywhere.
- **Screens:** choose which screen your buddy appears on: the one with the mouse, the main screen, or a chosen one.
- **Export, import and backup:** export tasks as JSON, import them (duplicates are skipped), and Back up now.
- **Sound and gentle animation:** a soft reminder chime, on by default, with a volume setting and Mute / Unmute
  in the tray menu; and a gentle animation option where your buddy fades in instead of moving about.
- **Auto-update:** checks GitHub Releases at most once a day, downloads quietly, then offers Restart to update.
  It can be turned off in Settings.
- **Logs:** if something goes wrong, a short message and a log file. Settings has Open logs folder.
- **Microsoft Store version:** an MSIX/appx package for the Store, which updates it itself, with a startup task
  for Start with Windows.

### Fixed
- Reminder bubbles no longer show a scrollbar, and their pointer is no longer cut off.

## 0.1.0

The first version, renamed from Mascot Todo. Tasks, settings and the My Avatar photo are copied across
automatically the first time Dobuddy starts.

### Added
- Buddies that pop up when a task is due, with Done and Snooze, and a morning summary.
- Six buddies (Acrobat, Bolt, Nova, Wren, Theo, Ohm) and My Avatar, which puts your own photo on any of them.
- Daily repeating tasks, Start with Windows, and the tray icon.
