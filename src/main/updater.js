// Updates from GitHub Releases (see build.publish in package.json): checks, downloads quietly,
// then offers "Restart to update". Being offline, or GitHub being down, is only logged.
function createUpdater({ log, onReady }) {
  let autoUpdater = null;
  let readyVersion = null;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch (error) {
    log.error(`Updates are off: electron-updater could not load (${error.message})`);
  }

  if (autoUpdater) {
    autoUpdater.autoDownload = true;
    // An update left waiting installs the next time the app quits.
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.logger = { info: log.info, warn: log.warn, error: log.warn, debug() {} };
    autoUpdater.on('error', (error) => log.warn(`Update check failed: ${error?.message ?? error}`));
    autoUpdater.on('update-downloaded', (info) => {
      readyVersion = info.version;
      log.info(`Update ${info.version} downloaded`);
      onReady(info.version);
    });
  }

  async function check() {
    if (!autoUpdater || readyVersion) return;
    try {
      await autoUpdater.checkForUpdates();
    } catch (error) {
      log.warn(`Update check failed: ${error?.message ?? error}`);
    }
  }

  // Quits, installs without the installer's pages, and opens the new version.
  function restart() {
    if (!autoUpdater || !readyVersion) return;
    try {
      autoUpdater.quitAndInstall(true, true);
    } catch (error) {
      log.error(error);
    }
  }

  return { check, restart, readyVersion: () => readyVersion };
}

module.exports = { createUpdater };
