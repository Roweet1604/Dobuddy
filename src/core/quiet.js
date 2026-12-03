// Whether reminders are muted: during quiet hours, or while paused from the tray.
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const minutesOf = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

// start and end are 'HH:MM'. A range like 22:00 to 07:00 runs past midnight. The same start and end mean none.
function inQuietHours(ms, start, end) {
  if (!TIME.test(start) || !TIME.test(end)) return false;
  const d = new Date(ms);
  const now = d.getHours() * 60 + d.getMinutes();
  const from = minutesOf(start);
  const to = minutesOf(end);
  if (from === to) return false;
  return from < to ? now >= from && now < to : now >= from || now < to;
}

function isMuted(ms, settings, pausedUntil) {
  if (Number.isFinite(pausedUntil) && ms < pausedUntil) return true;
  return Boolean(settings.quietHoursEnabled) && inQuietHours(ms, settings.quietStart, settings.quietEnd);
}

module.exports = { TIME, inQuietHours, isMuted };
