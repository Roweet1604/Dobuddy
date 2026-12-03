// Draws the bubble and passes every event to the mascot, which decides how to react.
const $ = (id) => document.getElementById(id);
const actor = $('actor');

let position = [0.5, 0.5];
let current = null; // { look, mascot, stage, revoke }

// The only controls a mascot gets. A replaced mascot's stage stops working, so its late timers do nothing.
function createStage() {
  let live = true;
  const stage = {
    element: $('mascot'),
    show() { if (live) actor.hidden = false; },
    // x and y run from 0 (left or top) to 1 (right or bottom). The actor stays on screen.
    moveTo(x, y) {
      if (!live) return;
      position = [x, y];
      const clamp = (n) => Math.min(1, Math.max(0, n));
      actor.style.left = `${clamp(x) * (window.innerWidth - actor.offsetWidth)}px`;
      actor.style.top = `${clamp(y) * (window.innerHeight - actor.offsetHeight)}px`;
    },
    hide() {
      // A mascot finishing late must not hide a newer reminder.
      if (!live || !$('bubble').hidden) return;
      actor.hidden = true;
      window.overlayApi.setClickThrough(true);
      window.overlayApi.idle();
    },
  };
  return { stage, revoke: () => { live = false; } };
}

// Swaps in another mascot, leaving nothing behind from the previous one.
// My Avatar takes its layout from the body it uses; a new body, photo or look counts as another mascot.
function useMascot(id, avatar) {
  if (!window.mascots[id]) id = 'acrobat';
  const config = id === 'avatar' ? window.mascots.avatar.configure(avatar) : null;
  const look = config ? `avatar:${config.base}:${JSON.stringify(config.look)}:${config.photo ?? ''}` : id;
  if (current?.look === look) return;
  current?.revoke();
  $('mascot').replaceChildren();
  actor.removeAttribute('style');
  actor.dataset.mascot = config ? config.base : id;
  current = { look, mascot: window.mascots[id], ...createStage() };
  current.mascot.mount(current.stage);
}

// A soft two-note chime, made here so there is no sound file to ship. volume runs from 0 (silent) to 100.
let audio = null;
function chime(volume) {
  if (!(volume > 0)) return;
  try {
    audio = audio || new AudioContext();
    const peak = (volume / 100) * 0.3;
    for (const [frequency, delay] of [[659.25, 0], [880, 0.16]]) {
      const start = audio.currentTime + delay;
      const tone = audio.createOscillator();
      const envelope = audio.createGain();
      tone.type = 'sine';
      tone.frequency.value = frequency;
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(peak, start + 0.02);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
      tone.connect(envelope).connect(audio.destination);
      tone.start(start);
      tone.stop(start + 1);
    }
  } catch {
    // No sound device: the reminder still shows.
  }
}

function time(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function showBubble({ greeting, heading, lines = [], buttons }) {
  $('greeting').textContent = greeting;
  $('line').textContent = current.mascot.line;
  $('heading').textContent = heading;
  $('list').replaceChildren(...lines.map((line) => {
    const item = document.createElement('li');
    item.textContent = line;
    return item;
  }));
  $('buttons').replaceChildren(...buttons.map(([label, onClick], index) => {
    const el = document.createElement('button');
    el.textContent = label;
    if (index === 0) el.className = 'primary';
    el.addEventListener('click', onClick);
    return el;
  }));
  $('bubble').hidden = false;
}

function drawBubble(name, payload) {
  const respond = (action) => () => window.overlayApi.respond(payload.reminderId, action);
  const greeting = payload.userName ? `Hey ${payload.userName}!` : 'Hey!';
  if (name === 'reminderDue') {
    const { task, late } = payload;
    showBubble({
      greeting,
      heading: task.title,
      lines: [late ? `This was due at ${time(task.due)}` : `Due now, ${time(task.due)}`],
      buttons: [['Done', respond('done')], ['Snooze', respond('snooze')]],
    });
  } else if (name === 'dayStarted') {
    const { tasks } = payload;
    const lines = tasks.slice(0, 6).map((t) => `${time(t.due)}  ${t.title}`);
    if (tasks.length > 6) lines.push(`and ${tasks.length - 6} more`);
    showBubble({
      greeting,
      heading: `Today's work: ${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}`,
      lines,
      buttons: [['Got it', respond('dismiss')]],
    });
  } else if (payload.closesReminder) {
    $('bubble').hidden = true;
    // The mouse may still be over the closed bubble, which would block clicks during the exit.
    window.overlayApi.setClickThrough(true);
  }
}

actor.addEventListener('mouseenter', () => window.overlayApi.setClickThrough(false));
actor.addEventListener('mouseleave', () => window.overlayApi.setClickThrough(true));

// The window can change size when it moves to another screen.
window.addEventListener('resize', () => current?.stage.moveTo(...position));

window.overlayApi.onEvent((name, payload) => {
  if (name === 'reminderDue' || name === 'dayStarted') {
    // Gentle animation: the buddy appears and leaves with a fade instead of moving about.
    document.body.classList.toggle('gentle', Boolean(payload.gentle));
    useMascot(payload.mascot, payload.avatar);
    chime(payload.volume);
  }
  if (!current) return;
  drawBubble(name, payload);
  current.mascot.onEvent(name, payload, current.stage);
});
