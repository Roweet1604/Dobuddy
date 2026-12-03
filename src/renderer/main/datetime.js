// Values for the wheel picker: days, times, quick choices and wheel input. No page code,
// so it runs in the main window (as window.datetime) and in the tests (as a Node module).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.datetime = factory();
})(typeof window !== 'undefined' ? window : globalThis, () => {
  const MINUTE = 60 * 1000;
  const pad = (n) => String(n).padStart(2, '0');

  function startOfDay(ms) {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function addDays(ms, days) {
    const d = new Date(ms);
    d.setDate(d.getDate() + days);
    return d.getTime();
  }

  function oneYearAhead(day) {
    const d = new Date(day);
    d.setFullYear(d.getFullYear() + 1);
    return d.getTime();
  }

  // "Today", "Tomorrow", or e.g. "Fri 4 Dec". Days outside the coming year in another year show it.
  function dayLabel(day, now) {
    const today = startOfDay(now);
    if (day === today) return 'Today';
    if (day === addDays(today, 1)) return 'Tomorrow';
    const d = new Date(day);
    const weekday = d.toLocaleDateString([], { weekday: 'short' });
    const month = d.toLocaleDateString([], { month: 'short' });
    const inYear = day >= today && day <= oneYearAhead(today);
    const year = inYear || d.getFullYear() === new Date(now).getFullYear() ? '' : ` ${d.getFullYear()}`;
    return `${weekday} ${d.getDate()} ${month}${year}`;
  }

  // Today up to one year ahead. A selected day outside that, such as an overdue task's, is added.
  function dayList(now, selected) {
    const today = startOfDay(now);
    const end = oneYearAhead(today);
    const days = [];
    for (let day = today; day <= end; day = addDays(day, 1)) days.push(day);
    if (selected !== undefined) {
      const day = startOfDay(selected);
      if (day < today) days.unshift(day);
      else if (day > end) days.push(day);
    }
    return days.map((day) => ({ day, label: dayLabel(day, now) }));
  }

  // hour runs 1-12; pm is true from 12:00.
  function toParts(ms) {
    const d = new Date(ms);
    const hours = d.getHours();
    return { day: startOfDay(ms), hour: hours % 12 || 12, minute: d.getMinutes(), pm: hours >= 12 };
  }

  function fromParts(day, hour, minute, pm) {
    const d = new Date(day);
    d.setHours((hour % 12) + (pm ? 12 : 0), minute, 0, 0);
    return d.getTime();
  }

  // "07:00" is the saved morning summary format.
  function timeToParts(value) {
    const [hours, minutes] = value.split(':').map(Number);
    return { hour: hours % 12 || 12, minute: minutes, pm: hours >= 12 };
  }

  function partsToTime({ hour, minute, pm }) {
    return `${pad((hour % 12) + (pm ? 12 : 0))}:${pad(minute)}`;
  }

  function formatTime({ hour, minute, pm }) {
    return `${hour}:${pad(minute)} ${pm ? 'PM' : 'AM'}`;
  }

  // e.g. "Today, 3:00 PM".
  function formatDue(ms, now) {
    return `${dayLabel(startOfDay(ms), now)}, ${formatTime(toParts(ms))}`;
  }

  // Value for the task form's hidden due field, in local time.
  function toInputValue(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  // Quick choices, leaving out any that have already passed.
  function quickTimes(now) {
    const today = startOfDay(now);
    const inAnHour = new Date(now + 60 * MINUTE);
    inAnHour.setSeconds(0, 0);
    return [
      { label: 'In 1 hour', ms: inAnHour.getTime() },
      { label: 'Tonight 8 PM', ms: fromParts(today, 8, 0, true) },
      { label: 'Tomorrow 9 AM', ms: fromParts(addDays(today, 1), 9, 0, false) },
    ].filter((choice) => choice.ms > now);
  }

  // A mouse wheel moves whole rows, one per notch; a touchpad scrolls by pixels.
  // Chromium reports a notch as wheelDeltaY in steps of 120, or in lines or pages.
  function wheelMove({ deltaMode, deltaY, wheelDeltaY }) {
    if (!deltaY) return { rows: 0 };
    if (deltaMode !== 0) return { rows: Math.sign(deltaY) };
    if (wheelDeltaY && wheelDeltaY % 120 === 0) return { rows: Math.sign(deltaY) * Math.abs(wheelDeltaY / 120) };
    return { pixels: deltaY };
  }

  return {
    startOfDay, dayLabel, dayList, toParts, fromParts, timeToParts, partsToTime,
    formatTime, formatDue, toInputValue, quickTimes, wheelMove,
  };
});
