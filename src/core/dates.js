// All times are stored as milliseconds and compared in the PC's local time.
function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function atTime(dayMs, hours, minutes) {
  const d = new Date(dayMs);
  d.setHours(hours, minutes, 0, 0);
  return d.getTime();
}

function addDay(ms) {
  const d = new Date(ms);
  d.setDate(d.getDate() + 1);
  return d.getTime();
}

module.exports = { dayKey, atTime, addDay };
