// Acrobat mascot. Drops from the top edge on a rope, hanging upside down, and climbs back up.
//
// Layers, so each animation owns its own transform:
//   .acrobat        drop and climb (moves up and down)
//   .acrobat-swing  sway, pivoting on the rope's top at the screen edge
//   .acrobat-svg    happy spin around the rope
(() => {
  const SPIN_MS = 800;
  const CLIMB_MS = 900;

  // Drawn upright, then flipped so the feet hang from the rope. Colors use attributes, not style=, for the CSP.
  const SVG = `
  <svg class="acrobat-svg" width="144" height="264" viewBox="0 0 120 220" aria-hidden="true">
    <line x1="60" y1="0" x2="60" y2="84" stroke="#b07a3c" stroke-width="3"/>
    <g class="acrobat-body" transform="translate(0 62) rotate(180 60 75)">
      <path d="M45 58 L30 18 Q37 13 44 18 Q52 12 60 17 Q68 12 76 18 Q83 13 90 18 L75 58 Z" fill="#7fe0c2" stroke="#3fae8e" stroke-width="1.5"/>
      <path d="M74 62 L90 40" stroke="#5b2a86" stroke-width="9" stroke-linecap="round"/>
      <circle cx="91" cy="38" r="6.5" fill="#c9cfd6" stroke="#8e96a0" stroke-width="1"/>
      <g class="acrobat-arm">
        <path d="M46 62 L30 38" stroke="#5b2a86" stroke-width="9" stroke-linecap="round"/>
        <circle cx="29" cy="36" r="6.5" fill="#c9cfd6" stroke="#8e96a0" stroke-width="1"/>
      </g>
      <rect x="48" y="96" width="11" height="34" rx="5" fill="#5b2a86"/>
      <rect x="61" y="96" width="11" height="34" rx="5" fill="#5b2a86"/>
      <rect x="46" y="122" width="14" height="16" rx="5" fill="#c9cfd6" stroke="#8e96a0" stroke-width="1"/>
      <rect x="60" y="122" width="14" height="16" rx="5" fill="#c9cfd6" stroke="#8e96a0" stroke-width="1"/>
      <rect x="44" y="56" width="32" height="46" rx="13" fill="#5b2a86" stroke="#3b1660" stroke-width="2"/>
      <rect x="45" y="86" width="30" height="5" fill="#3b1660"/>
      <rect x="56" y="85" width="8" height="7" rx="1.5" fill="#f2c230"/>
      <path d="M60 66 L66 72 L60 78 L54 72 Z" fill="#7fe0c2" stroke="#f2c230" stroke-width="1.5"/>
      <circle cx="47" cy="58" r="3" fill="#f2c230"/>
      <circle cx="73" cy="58" r="3" fill="#f2c230"/>
      <g class="acrobat-head">
      <circle cx="60" cy="32" r="21" fill="#f7c99b" stroke="#c98d5f" stroke-width="1.5"/>
      <path d="M42 26 Q46 9 62 11 Q77 12 79 26 Q72 15 60 17 Q49 17 42 26 Z" fill="#2e2235"/>
      <rect x="40" y="23" width="40" height="12" rx="6" fill="#f2c230" stroke="#b88a00" stroke-width="1.5"/>
      <path d="M45 26 H55" stroke="#fff6c8" stroke-width="1.5" stroke-linecap="round"/>
      <ellipse cx="52" cy="29.5" rx="4" ry="2.2" fill="#6b4a00"/>
      <ellipse cx="68" cy="29.5" rx="4" ry="2.2" fill="#6b4a00"/>
      <path d="M52 42 Q61 48 69 39" fill="none" stroke="#7a3a22" stroke-width="2" stroke-linecap="round"/>
      <path d="M67 40 L70 38" stroke="#7a3a22" stroke-width="2" stroke-linecap="round"/>
      </g>
    </g>
    <path d="M49 82 Q60 89 71 82" fill="none" stroke="#b07a3c" stroke-width="3" stroke-linecap="round"/>
    <path d="M49 87 Q60 94 71 87" fill="none" stroke="#b07a3c" stroke-width="3" stroke-linecap="round"/>
  </svg>`;

  let body;
  let exitTimer = null;
  let onScreen = false;

  // Restarts a CSS animation class even when it is already set.
  function play(className) {
    body.classList.remove('is-dropping', 'is-spinning', 'is-climbing');
    void body.offsetWidth;
    body.classList.add(className);
  }

  function climbAway(stage) {
    play('is-climbing');
    exitTimer = setTimeout(() => {
      exitTimer = null;
      onScreen = false;
      stage.hide();
    }, CLIMB_MS);
  }

  window.mascots = window.mascots || {};
  window.mascots.acrobat = {
    name: 'Acrobat',
    personality: 'Energetic. Drops in upside down and spins when you finish.',
    line: "Let's flip through this!",
    art: SVG,
    // My Avatar's face, in the SVG's units (see mascots/avatar/mascot.js), inside the flipped body so it hangs
    // upside down with the rest of it. The hood and the mask go over it, with holes for the eyes.
    head: {
      // Replace head: the head is hidden and the photo sits on the neck instead, turned upright.
      replace: { layer: '.acrobat-body', hide: '.acrobat-head', x: 60, neck: 55, size: 46, upright: true },
      layer: '.acrobat-body', x: 60, y: 33, size: 46,
      hole: 'M38.25 32 A21.75 21.75 0 1 1 81.75 32 A21.75 21.75 0 1 1 38.25 32 Z',
      chin: [60, 54.5, 12, 2.5],
      over: `
        <path d="M37.6 37 A22.5 22.5 0 0 1 82.4 37 L78.6 36 Q76.5 17.5 60 16.5 Q43.5 17.5 41.4 36 Z" fill="#5b2a86" stroke="#3b1660" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M52 12.5 Q60 10.5 68 12.5" fill="none" stroke="#8a55b8" stroke-width="1.5" stroke-linecap="round"/>
        <path d="M46 23 H74 A6 6 0 0 1 80 29 A6 6 0 0 1 74 35 H46 A6 6 0 0 1 40 29 A6 6 0 0 1 46 23 Z M46.5 29.5 A5.3 3.7 0 1 0 57.1 29.5 A5.3 3.7 0 1 0 46.5 29.5 Z M62.9 29.5 A5.3 3.7 0 1 0 73.5 29.5 A5.3 3.7 0 1 0 62.9 29.5 Z" fill="#f2c230" fill-rule="evenodd" stroke="#b88a00" stroke-width="1.2"/>
        <path d="M44 25.5 H49" stroke="#fff6c8" stroke-width="1.5" stroke-linecap="round"/>`,
    },

    mount(stage) {
      clearTimeout(exitTimer);
      exitTimer = null;
      onScreen = false;
      body = document.createElement('div');
      body.className = 'acrobat';
      const swing = document.createElement('div');
      swing.className = 'acrobat-swing';
      swing.innerHTML = SVG;
      body.append(swing);
      stage.element.append(body);
    },

    onEvent(name, payload, stage) {
      if (name === 'reminderDue' || name === 'dayStarted') {
        // A new reminder cancels an exit that is still running.
        clearTimeout(exitTimer);
        exitTimer = null;
        onScreen = true;
        stage.show();
        stage.moveTo(Math.random() < 0.5 ? 0 : 1, 0);
        play('is-dropping');
        return;
      }
      if (!payload.closesReminder || !onScreen || exitTimer) return;

      if (name === 'taskDone') {
        play('is-spinning');
        exitTimer = setTimeout(() => climbAway(stage), SPIN_MS);
      } else {
        climbAway(stage);
      }
    },
  };
})();
