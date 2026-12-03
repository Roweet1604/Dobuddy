# Microsoft Store listing

Text and answers to paste into Partner Center (Store listings → English (United States), and Age ratings).
Store identity: `Roweet.Dobuddy`, publisher `CN=082987B3-B526-45B4-8687-5E57BD33F83E`, display name `Roweet`.

## Product name

Dobuddy

## Short description

A little buddy pops up on your screen and tells you what to do today. A friendly todo app with reminders,
repeating tasks and quiet hours. No account, and everything stays on your PC.

## Description

Dobuddy is a todo app with a friend in it. Pin your tasks, and when one is due, your buddy pops up on your
screen to remind you. Click Done, or Snooze and it comes back later. Every morning it shows a short summary
of what is on today.

Pick one of six buddies: Acrobat drops in upside down on a rope, Bolt the robot walks in along the bottom,
Nova floats in from the side, Wren slides down a rope, Theo strolls in, and Ohm bounces in. With My Avatar
you can put your own photo on any of them, blended into the costume or replacing the whole head.

Tasks can repeat every day, on weekdays, every week or on the days you choose. Set quiet hours so nothing
pops up at night, or pause reminders for an hour from the tray. Add a task from anywhere with a keyboard
shortcut, choose which screen your buddy appears on, and turn the reminder chime and its volume up, down or
off. A gentle animation option keeps movement calm.

Dobuddy has no account and no ads, and it does not track you. Your tasks, settings and photo stay on your
own PC. Export, import and back up your tasks whenever you like.

## Product features (5)

- A buddy pops up on your screen when a task is due, with Done and Snooze
- Six buddies to choose from, or put your own face on one with My Avatar
- Repeating tasks: every day, weekdays, weekly or the days you choose
- Quiet hours, pause for an hour, and a quick add keyboard shortcut
- No account, no tracking: your tasks stay on your PC, with export and backup

## Keywords (7)

todo, reminder, tasks, to-do list, planner, productivity, mascot

## Category

Productivity (no subcategory).

## Privacy policy URL

https://roweet1604.github.io/Dobuddy/privacy.html

## Website and support

- Website: https://roweet1604.github.io/Dobuddy/
- Support contact: https://github.com/Roweet1604/Dobuddy/issues/new/choose

## Copyright and trademark info

© 2026 Rohit. Wren, Theo and Ohm art by Kenney (kenney.nl), CC0.

## Age rating questionnaire (IARC)

Category: choose **Productivity / Utility** (not a game). Answers:

| Question | Answer |
|---|---|
| Violence, blood or gore | No |
| Sexual content or nudity | No |
| Bad language or crude humour | No |
| Drugs, alcohol or tobacco | No |
| Gambling or simulated gambling | No |
| Fear or horror content | No |
| Users can talk to or share content with other users | No |
| Shares the user's location with other users | No |
| Digital purchases or in-app purchases | No |
| Unrestricted internet access (for example a web browser) | No |
| Collects or shares personal information | No (everything stays on the PC; no account) |

Expected rating: **3+ / Everyone** (PEGI 3, ESRB Everyone).

## Screenshots (Desktop)

Upload these, in this order. All are 1920 x 1080 (the Store asks for 1366 x 768 or larger). Make them with
`npx electron tools/store-screenshots.js`. If the app changed, first run `npx electron tools/screenshots.js` and
`npx electron tools/screenshots.js --store` (the Settings slide shows the Store version's Settings).

| # | File | Caption to enter (optional) |
|---|---|---|
| 1 | `store/screenshots/01-reminder.png` | Your buddy pops up when a task is due |
| 2 | `store/screenshots/02-tasks.png` | All your tasks, pinned below your buddy |
| 3 | `store/screenshots/03-buddies.png` | Pick a buddy, or put your own face on one |
| 4 | `store/screenshots/04-settings.png` | Quiet hours, sound and more |

## Store logos (optional, in the listing)

- Store display image 1:1 (300 x 300 or larger): `assets/icons/icon-512.png`

## Notes for certification

- **Restricted capability `runFullTrust`**: explain it as "Dobuddy is a desktop (Electron) app packaged as MSIX;
  runFullTrust is required for all packaged desktop apps."
- **Startup task**: the package declares a startup task so Dobuddy can start with Windows. Users turn it on or
  off in Windows Settings > Apps > Startup.
- **Updates**: the Store version has its own update checks turned off; the Store updates it.
