// When to ask GitHub for a newer version: only in the installed app from the website (never the Microsoft Store
// version, which the Store updates), only when allowed, and at most once a day.
const DAY = 24 * 60 * 60 * 1000;

// lastCheck in the future means the PC's clock was moved back, so it counts as long ago.
function shouldCheckForUpdates({ packaged, store = false, enabled, lastCheck, now }) {
  if (!packaged || store || !enabled) return false;
  if (!Number.isFinite(lastCheck) || lastCheck > now) return true;
  return now - lastCheck >= DAY;
}

module.exports = { shouldCheckForUpdates, DAY };
