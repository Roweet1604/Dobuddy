const $ = (id) => document.getElementById(id);
let state = { tasks: [], settings: {} };
let editingId = null;
let openMenuId = null;
let lastDrawn = '';
let roomMascot = null;
let savedPhoto = null; // My Avatar's saved photo, a data: URL, or null

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, className, onClick) {
  const node = el('button', className, label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

const savedMascotId = () => (window.mascots[state.settings.mascot] ? state.settings.mascot : 'acrobat');

// ---------- Tabs ----------

const tabs = [...document.querySelectorAll('[role="tab"]')];

function showTab(tab, focus = false) {
  for (const t of tabs) {
    const selected = t === tab;
    t.setAttribute('aria-selected', String(selected));
    t.tabIndex = selected ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = !selected;
  }
  $('save-bar').hidden = tab.dataset.view === 'tasks';
  if (focus) tab.focus();
}

for (const tab of tabs) {
  tab.addEventListener('click', () => showTab(tab));
  tab.addEventListener('keydown', (event) => {
    const i = tabs.indexOf(tab);
    const target = {
      ArrowRight: tabs[(i + 1) % tabs.length],
      ArrowLeft: tabs[(i - 1 + tabs.length) % tabs.length],
      Home: tabs[0],
      End: tabs[tabs.length - 1],
    }[event.key];
    if (!target) return;
    event.preventDefault();
    showTab(target, true);
  });
}

// ---------- Task form ----------

// The repeat list, and the day boxes shown for "Choose days".
function setRepeat(repeat, days = []) {
  $('repeat').value = ['daily', 'weekdays', 'weekly', 'custom'].includes(repeat) ? repeat : 'none';
  for (const box of $('repeat-days').querySelectorAll('input')) box.checked = days.includes(Number(box.value));
  $('repeat-days').hidden = $('repeat').value !== 'custom';
}

const chosenDays = () => [...$('repeat-days').querySelectorAll('input:checked')].map((box) => Number(box.value));

// Choosing days starts with the due date's weekday ticked.
$('repeat').addEventListener('change', () => {
  const custom = $('repeat').value === 'custom';
  if (custom && chosenDays().length === 0) setRepeat('custom', [new Date(dueMs).getDay()]);
  $('repeat-days').hidden = !custom;
});

function resetForm() {
  editingId = null;
  $('title').value = '';
  setRepeat('none');
  const nextHour = new Date();
  nextHour.setHours(nextHour.getHours() + 1, 0, 0, 0);
  setDue(nextHour.getTime());
  $('submit').textContent = 'Pin it';
  $('cancel').hidden = true;
  $('error').textContent = '';
  markEditing();
}

function startEdit(task) {
  editingId = task.id;
  $('title').value = task.title;
  setDue(task.due);
  setRepeat(task.repeat, task.repeatDays);
  $('submit').textContent = 'Save';
  $('cancel').hidden = false;
  $('error').textContent = '';
  markEditing();
  $('title').focus();
}

function markEditing() {
  for (const node of document.querySelectorAll('.note')) {
    node.classList.toggle('is-editing', node.dataset.id === editingId);
  }
}

async function apply(request) {
  const result = await request;
  if (result.error) {
    $('error').textContent = result.error;
    return false;
  }
  render(result.state);
  return true;
}

function deleteTask(id) {
  if (editingId === id) resetForm();
  apply(window.api.deleteTask(id));
}

$('task-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const input = {
    title: $('title').value,
    due: new Date($('due').value).getTime(),
    repeat: $('repeat').value,
    repeatDays: chosenDays(),
  };
  const request = editingId ? window.api.updateTask(editingId, input) : window.api.addTask(input);
  if (await apply(request)) resetForm();
});
$('cancel').addEventListener('click', resetForm);

// ---------- Date and time pickers ----------

// The hidden #due field keeps the form's value; the button shows it.
let dueMs = 0;

function setDue(ms) {
  dueMs = ms;
  $('due').value = window.datetime.toInputValue(ms);
  $('due-text').textContent = window.datetime.formatDue(ms, Date.now());
}

function timeColumns({ hour, minute, pm }) {
  return [
    { label: 'Hour', items: Array.from({ length: 12 }, (_, i) => String(i + 1)), index: hour - 1 },
    { label: 'Minute', items: Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0')), index: minute },
    { label: 'AM or PM', items: ['AM', 'PM'], index: pm ? 1 : 0 },
  ];
}

// Opens on the task's current time, which may be in the past for an overdue task.
$('due-button').addEventListener('click', () => {
  const dt = window.datetime;
  const now = Date.now();
  const days = dt.dayList(now, dueMs);
  const indexes = (ms) => {
    const parts = dt.toParts(ms);
    return [days.findIndex((d) => d.day === parts.day), parts.hour - 1, parts.minute, parts.pm ? 1 : 0];
  };
  window.picker.open({
    title: 'Date and time',
    opener: $('due-button'),
    columns: [
      { label: 'Date', items: days.map((d) => d.label), index: indexes(dueMs)[0], className: 'date' },
      ...timeColumns(dt.toParts(dueMs)),
    ],
    quick: dt.quickTimes(now).map((choice) => ({ label: choice.label, indexes: indexes(choice.ms) })),
    onSet: ([day, hour, minute, pm]) => setDue(dt.fromParts(days[day].day, hour + 1, minute, pm === 1)),
  });
});

// A time setting: a hidden field with the 'HH:MM' value, and a button showing it that opens the wheel picker.
function setTimeSetting(id, value) {
  $(id).value = value;
  $(`${id}-button`).textContent = window.datetime.formatTime(window.datetime.timeToParts(value));
}

const setDayStart = (value) => setTimeSetting('day-start', value);

// These times are still saved only through the Save bar.
for (const [id, title] of [['day-start', 'Morning summary at'], ['quiet-start', 'Quiet hours from'], ['quiet-end', 'Quiet hours until']]) {
  $(`${id}-button`).addEventListener('click', () => {
    window.picker.open({
      title,
      opener: $(`${id}-button`),
      columns: timeColumns(window.datetime.timeToParts($(id).value)),
      onSet: ([hour, minute, pm]) => {
        setTimeSetting(id, window.datetime.partsToTime({ hour: hour + 1, minute, pm: pm === 1 }));
        onSettingsEdit();
      },
    });
  });
}

// ---------- Note menu (Edit, Delete) ----------

function setMenuOpen(id, focusFirst = false) {
  openMenuId = id;
  for (const more of document.querySelectorAll('.note-more')) {
    const open = more.dataset.id === id;
    more.querySelector('.note-menu').hidden = !open;
    more.querySelector('.more-button').setAttribute('aria-expanded', String(open));
    more.closest('.note').classList.toggle('menu-open', open);
    if (open && focusFirst) more.querySelector('[role="menuitem"]').focus();
  }
}

function noteMenu(task) {
  const more = el('div', 'note-more');
  more.dataset.id = task.id;
  const toggle = button('⋯', 'more-button', () => setMenuOpen(openMenuId === task.id ? null : task.id, true));
  toggle.dataset.key = `more:${task.id}`;
  toggle.setAttribute('aria-label', `More for ${task.title}`);
  toggle.setAttribute('aria-haspopup', 'menu');
  toggle.setAttribute('aria-expanded', 'false');

  const menu = el('div', 'note-menu');
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', task.title);
  menu.hidden = true;
  const item = (label, onClick) => {
    const node = button(label, 'menu-item', () => { setMenuOpen(null); onClick(); });
    node.dataset.key = `${label}:${task.id}`;
    node.setAttribute('role', 'menuitem');
    node.tabIndex = -1;
    return node;
  };
  menu.append(item('Edit', () => startEdit(task)), item('Delete', () => deleteTask(task.id)));
  menu.addEventListener('keydown', (event) => {
    const items = [...menu.querySelectorAll('[role="menuitem"]')];
    const i = items.indexOf(document.activeElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      items[(i + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') { event.preventDefault(); toggle.focus(); }
      setMenuOpen(null);
    }
  });
  more.append(toggle, menu);
  return more;
}

document.addEventListener('click', (event) => {
  if (openMenuId && !event.target.closest('.note-more')) setMenuOpen(null);
});

// ---------- Board ----------

function noteCard(view, task) {
  const node = el('li', `note ${view.kind}`);
  node.dataset.id = view.id;
  const title = el('strong', 'note-title', view.title);
  title.title = view.title;
  node.append(title, el('span', 'note-meta', view.meta));
  if (view.badge) node.append(el('span', 'note-badge', `✓ ${view.badge}`));

  const actions = el('div', 'note-actions');
  if (view.canComplete) {
    const done = button('Done', 'btn btn-purple note-done', () => apply(window.api.completeTask(view.id)));
    done.dataset.key = `done:${view.id}`;
    done.setAttribute('aria-label', `Done: ${view.title}`);
    actions.append(done);
  }
  actions.append(noteMenu(task));
  node.append(actions);
  return node;
}

function doneRow(view) {
  const row = el('li', 'done-row');
  const text = el('div', 'done-text');
  text.append(el('span', 'done-title', view.title), el('small', '', view.meta));
  const undo = button('Undo', 'btn btn-outline small', () => apply(window.api.reopenTask(view.id)));
  undo.dataset.key = `undo:${view.id}`;
  undo.setAttribute('aria-label', `Undo: ${view.title}`);
  const remove = button('Delete', 'btn btn-plain small', () => deleteTask(view.id));
  remove.dataset.key = `delete:${view.id}`;
  remove.setAttribute('aria-label', `Delete: ${view.title}`);
  row.append(text, undo, remove);
  return row;
}

function setText(id, text) {
  if ($(id).textContent !== text) $(id).textContent = text;
}

// The saved mascot stands in the room. It changes only when a new choice is saved.
// My Avatar stands as its body, laid out like that mascot, with the saved photo as its face.
// My Avatar's saved look, as avatarFace.dress() takes it.
function savedLook(settings) {
  return window.avatarFace.validLook({
    style: settings.avatarStyle,
    mode: settings.avatarMode,
    shape: settings.avatarShape,
    border: settings.avatarBorder,
    size: settings.avatarHeadSize,
  });
}

function renderRoom(view) {
  const id = savedMascotId();
  const mascot = window.mascots[id];
  const body = id === 'avatar' ? window.avatarFace.validBase(state.settings.avatarBase) : id;
  const avatarLook = savedLook(state.settings);
  const look = id === 'avatar' ? `avatar:${body}:${JSON.stringify(avatarLook)}:${savedPhoto ?? ''}` : id;
  if (look !== roomMascot) {
    roomMascot = look;
    const actor = $('room-actor');
    actor.dataset.mascot = body;
    actor.setAttribute('aria-label', `${mascot.name}, your mascot`);
    const art = el('div', 'room-art');
    art.innerHTML = window.mascots[body].art;
    if (id === 'avatar') window.avatarFace.dress(art, body, savedPhoto, avatarLook);
    actor.replaceChildren(art);
  }
  setText('room-greeting', window.board.greeting(state.settings.userName));
  setText('room-left', window.board.leftTodayText(view.leftToday));
  setText('room-next', view.next ? `Next: ${view.next.title}, ${view.next.when}.` : 'Nothing else coming up.');
  $('room-next').title = view.next ? view.next.title : '';
}

// The parts of Settings that come from the app itself rather than from saved settings.
function renderAppInfo() {
  const info = state.app || {};
  const kind = info.store ? ' (Microsoft Store)' : info.packaged ? '' : ' (development)';
  setText('version', info.version ? `Dobuddy ${info.version}${kind}` : '');
  // The Store updates its version itself, and Windows Settings switches its startup task.
  $('updates-row').hidden = Boolean(info.store);
  $('startup-row').hidden = Boolean(info.store);
  $('startup-store').hidden = !info.store;
  $('restart-update').hidden = !info.updateReady;
  $('restart-update').textContent = info.updateReady ? `Restart to update to ${info.updateReady}` : 'Restart to update';
  const shortcut = info.shortcut;
  setText('shortcut-status', shortcut && !shortcut.off && !shortcut.ok ? `${shortcut.label} is in use by another app. Choose another.` : '');
  document.body.classList.toggle('gentle', Boolean(state.settings.gentleMotion));
}

// Sound can be changed from the tray (Mute / Unmute) as well as here. The box follows it, unless it was
// changed here and not saved yet.
function followSound(before, after) {
  if (before.soundEnabled === undefined || before.soundEnabled === after.soundEnabled) return;
  if ($('sound').checked !== before.soundEnabled) return;
  $('sound').checked = after.soundEnabled;
  showVolume();
  showSaveState();
}

function render(next) {
  const before = state.settings;
  state = next;
  followSound(before, state.settings);
  renderAppInfo();
  const view = window.board.build(state.tasks, Date.now());
  renderRoom(view);
  markSavedMascot();

  // The app refreshes every few seconds, so redraw only when something changed.
  const drawn = JSON.stringify([view.notes, view.done, savedMascotId()]);
  if (drawn === lastDrawn) return;
  lastDrawn = drawn;

  // Redrawing replaces the buttons, so put the keyboard focus back where it was.
  const focusKey = document.activeElement?.dataset?.key;
  const byId = new Map(state.tasks.map((t) => [t.id, t]));

  $('notes').replaceChildren(...view.notes.map((n) => noteCard(n, byId.get(n.id))));
  if (openMenuId && !byId.has(openMenuId)) openMenuId = null;
  setMenuOpen(openMenuId);
  markEditing();

  const empty = $('empty');
  empty.hidden = view.notes.length > 0;
  empty.textContent = view.done.length
    ? 'All clear! Nothing left on the board. Pin a new task above whenever you like.'
    : `Your board is empty. Pin your first task above and ${window.mascots[savedMascotId()].name} will remind you when it is due.`;

  $('done-list').hidden = view.done.length === 0;
  $('done-summary').textContent = `Done (${view.done.length})`;
  $('done-items').replaceChildren(...view.done.map(doneRow));

  if (focusKey) {
    const target = document.querySelector(`[data-key="${CSS.escape(focusKey)}"]`);
    if (target) target.focus();
    else if (document.activeElement === document.body) $('notes-scroll').focus({ preventScroll: true });
  }
}

// ---------- Mascot cards ----------

// One card per mascot. Preview shows that mascot without changing the saved choice.
// My Avatar's card is built by avatar.js; its preview uses the unsaved body and photo.
const avatarCard = window.avatarCard.create({
  onEdit: () => onSettingsEdit(),
  onPreview: (avatar) => window.api.testReminder('avatar', avatar),
});

function renderMascotCards() {
  const cards = Object.entries(window.mascots).filter(([id]) => id !== 'avatar').map(([id, mascot]) => {
    const card = el('div', 'mascot-card');
    card.dataset.id = id;
    const pick = el('label', 'mascot-pick');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'mascot';
    radio.value = id;
    radio.className = 'visually-hidden';
    radio.addEventListener('change', onSettingsEdit);
    const art = el('span', 'mascot-art');
    art.innerHTML = mascot.art;
    const name = el('strong', 'mascot-name', mascot.name);
    name.append(el('span', 'tick', ' ✓'));
    // The first sentence of the personality, e.g. "Energetic".
    const about = el('span', 'mascot-about', mascot.personality.split('.')[0]);
    about.title = mascot.personality;
    pick.append(radio, art, name, about, el('span', 'mascot-saved', 'In your room'));
    const preview = button('Preview', 'btn btn-purple', () => window.api.testReminder(id));
    preview.setAttribute('aria-label', `Preview ${mascot.name}`);
    card.append(pick, preview);
    return card;
  });
  $('mascot-cards').replaceChildren(...cards, avatarCard.element);
}

function markSavedMascot() {
  for (const card of document.querySelectorAll('.mascot-card')) {
    card.classList.toggle('is-saved', card.dataset.id === savedMascotId());
  }
}

// ---------- Settings and the save bar ----------

function renderSettings() {
  $('user-name').value = state.settings.userName;
  for (const radio of document.getElementsByName('mascot')) radio.checked = radio.value === state.settings.mascot;
  avatarCard.setSaved(state.settings.avatarBase, savedPhoto, savedLook(state.settings));
  $('snooze').value = state.settings.snoozeMinutes;
  setDayStart(state.settings.dayStartTime);
  $('startup').checked = state.settings.startWithWindows;
  $('quiet').checked = state.settings.quietHoursEnabled;
  setTimeSetting('quiet-start', state.settings.quietStart);
  setTimeSetting('quiet-end', state.settings.quietEnd);
  $('quiet-times').classList.toggle('is-off', !state.settings.quietHoursEnabled);
  $('sound').checked = state.settings.soundEnabled;
  $('volume').value = state.settings.soundVolume;
  showVolume();
  $('gentle').checked = state.settings.gentleMotion;
  $('quick-add-key').value = state.settings.quickAddKey;
  $('updates').checked = state.settings.checkForUpdates;
  fillScreens(state.settings.buddyScreen);
}

// The screens connected now. The list is fetched each time Settings is filled in, as screens come and go.
async function fillScreens(saved) {
  const choices = await window.api.listScreens();
  $('buddy-screen').replaceChildren(...choices.map(({ value, label }) => {
    const option = el('option', '', label);
    option.value = value;
    return option;
  }));
  $('buddy-screen').value = saved;
  showSaveState($('settings-status').textContent === 'Saved' ? 'Saved' : '');
}

// Settings and the mascot choice change only on Save. The regular refresh never touches this form,
// switching tabs only hides it, and closing to the tray just hides the window, so unsaved edits stay put.
function formSettings() {
  return {
    userName: $('user-name').value,
    mascot: document.querySelector('input[name="mascot"]:checked')?.value,
    avatarBase: avatarCard.base(),
    avatarStyle: avatarCard.look().style,
    avatarMode: avatarCard.look().mode,
    avatarShape: avatarCard.look().shape,
    avatarBorder: avatarCard.look().border,
    avatarHeadSize: avatarCard.look().size,
    snoozeMinutes: $('snooze').value,
    dayStartTime: $('day-start').value,
    startWithWindows: $('startup').checked,
    quietHoursEnabled: $('quiet').checked,
    quietStart: $('quiet-start').value,
    quietEnd: $('quiet-end').value,
    buddyScreen: $('buddy-screen').value || state.settings.buddyScreen,
    soundEnabled: $('sound').checked,
    soundVolume: Number($('volume').value),
    gentleMotion: $('gentle').checked,
    quickAddKey: $('quick-add-key').value,
    checkForUpdates: $('updates').checked,
  };
}

function dirtyParts() {
  const form = formSettings();
  const saved = state.settings;
  return {
    mascots: form.mascot !== saved.mascot
      || form.avatarBase !== saved.avatarBase
      || form.avatarStyle !== saved.avatarStyle
      || form.avatarMode !== saved.avatarMode
      || form.avatarShape !== saved.avatarShape
      || form.avatarBorder !== saved.avatarBorder
      || form.avatarHeadSize !== saved.avatarHeadSize
      || avatarCard.photoChange() !== undefined,
    settings: form.userName !== saved.userName
      || form.snoozeMinutes !== String(saved.snoozeMinutes)
      || form.dayStartTime !== saved.dayStartTime
      || form.startWithWindows !== saved.startWithWindows
      || ['quietHoursEnabled', 'quietStart', 'quietEnd', 'buddyScreen', 'soundEnabled', 'soundVolume', 'gentleMotion',
        'quickAddKey', 'checkForUpdates'].some((name) => form[name] !== saved[name]),
  };
}

function showSaveState(message = '') {
  const parts = dirtyParts();
  const dirty = parts.mascots || parts.settings;
  $('settings-status').textContent = dirty ? 'Unsaved changes' : message;
  $('settings-status').classList.toggle('is-dirty', dirty);
  $('save').disabled = !dirty;
  $('discard').disabled = !dirty;
  $('tab-mascots').querySelector('.dot').hidden = !parts.mascots;
  $('tab-settings').querySelector('.dot').hidden = !parts.settings;
}

// The volume shows its value, and rests while sound is off.
function showVolume() {
  $('volume-value').textContent = `${$('volume').value}%`;
  $('volume').disabled = !$('sound').checked;
}

function onSettingsEdit() {
  showVolume();
  $('settings-error').textContent = '';
  $('quiet-times').classList.toggle('is-off', !$('quiet').checked);
  showSaveState();
}

// Saves everything together, or nothing if a value is invalid. The photo is sent only when it changed.
async function saveSettings() {
  const photo = avatarCard.photoChange();
  const result = await window.api.saveSettings(formSettings(), photo);
  if (result.error) {
    $('settings-error').textContent = result.error;
    return;
  }
  $('settings-error').textContent = '';
  if (photo !== undefined) savedPhoto = photo;
  render(result.state);
  renderSettings();
  showSaveState('Saved');
}

function discardSettings() {
  renderSettings();
  $('settings-error').textContent = '';
  showSaveState();
}

for (const id of ['user-name', 'snooze', 'startup', 'quiet', 'buddy-screen', 'sound', 'volume', 'gentle', 'quick-add-key', 'updates']) {
  $(id).addEventListener('input', onSettingsEdit);
  $(id).addEventListener('change', onSettingsEdit);
}
$('save').addEventListener('click', saveSettings);
$('discard').addEventListener('click', discardSettings);
$('test').addEventListener('click', () => window.api.testReminder());

// ---------- Your data, updates and help ----------

// Runs a data action and shows its message. These happen straight away, not through the Save bar.
async function dataAction(request) {
  $('data-status').classList.remove('error');
  $('data-status').textContent = 'Working…';
  const result = await request;
  if (result.canceled) {
    $('data-status').textContent = '';
    return;
  }
  $('data-status').textContent = result.error || result.message || '';
  $('data-status').classList.toggle('error', Boolean(result.error));
  if (result.state) render(result.state);
}

$('export').addEventListener('click', () => dataAction(window.api.exportTasks()));
$('import').addEventListener('click', () => dataAction(window.api.importTasks()));
$('backup').addEventListener('click', () => dataAction(window.api.backUp()));
$('open-backups').addEventListener('click', () => window.api.openBackupsFolder());
$('open-logs').addEventListener('click', () => window.api.openLogsFolder());
$('open-startup').addEventListener('click', () => window.api.openStartupSettings());
$('restart-update').addEventListener('click', () => window.api.restartToUpdate());

renderMascotCards();
window.api.onState(render);
Promise.all([window.api.getState(), window.api.getAvatarPhoto()]).then(([first, photo]) => {
  savedPhoto = photo;
  render(first);
  renderSettings();
  showSaveState();
  if (!first.settings.welcomeDone) {
    window.welcome.open(first, (result) => {
      render(result);
      renderSettings();
      showSaveState();
    });
  }
});
resetForm();
