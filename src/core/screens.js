// Which screen the buddy appears on: the one with the mouse (the default), the main screen, or a chosen one.
const SCREEN_CHOICE = /^(mouse|primary|display:\d+)$/;

// displays: [{ id, bounds: { width, height } }]. A chosen screen that is no longer connected falls back to the mouse.
function pickDisplay(choice, displays, primaryId, mouseId) {
  const byId = (id) => displays.find((d) => d.id === id);
  if (choice === 'primary') return byId(primaryId) || byId(mouseId) || displays[0];
  const match = /^display:(\d+)$/.exec(choice || '');
  if (match && byId(Number(match[1]))) return byId(Number(match[1]));
  return byId(mouseId) || byId(primaryId) || displays[0];
}

// The choices for the Settings list. The saved choice stays listed even while its screen is unplugged.
function screenChoices(displays, primaryId, saved) {
  const choices = [
    { value: 'mouse', label: 'The screen with the mouse' },
    { value: 'primary', label: 'Main screen' },
    ...displays.map((d, i) => ({
      value: `display:${d.id}`,
      label: `Screen ${i + 1} (${d.bounds.width} × ${d.bounds.height}${d.id === primaryId ? ', main' : ''})`,
    })),
  ];
  if (saved && !choices.some((c) => c.value === saved)) choices.push({ value: saved, label: 'A screen that is not connected now' });
  return choices;
}

module.exports = { SCREEN_CHOICE, pickDisplay, screenChoices };
