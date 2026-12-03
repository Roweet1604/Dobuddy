// Bolt mascot. A small boxy robot that walks in along the bottom edge and walks back out the same side.
//
// Layers, so each animation owns its own transform:
//   .bolt        walk in and out (moves sideways)
//   .bolt-head   nod when a task is done
//   .bolt-leg-*  steps while walking
(() => {
  const NOD_MS = 900;
  const LEAVE_MS = 1100;

  // Colors use attributes, not style=, for the CSP.
  const SVG = `
  <svg class="bolt-svg" width="110" height="132" viewBox="0 0 100 120" aria-hidden="true">
    <rect x="16" y="60" width="9" height="26" rx="4" fill="#6f8299"/>
    <rect x="75" y="60" width="9" height="26" rx="4" fill="#6f8299"/>
    <g class="bolt-leg-l">
      <rect x="34" y="94" width="11" height="18" rx="3" fill="#6f8299"/>
      <rect x="31" y="110" width="17" height="8" rx="3" fill="#56657a"/>
    </g>
    <g class="bolt-leg-r">
      <rect x="55" y="94" width="11" height="18" rx="3" fill="#6f8299"/>
      <rect x="52" y="110" width="17" height="8" rx="3" fill="#56657a"/>
    </g>
    <rect x="26" y="57" width="48" height="38" rx="5" fill="#8ea3ba" stroke="#56657a" stroke-width="2"/>
    <rect x="36" y="65" width="28" height="14" rx="2" fill="#c9d6e3"/>
    <circle cx="42" cy="72" r="2" fill="#ffb547"/>
    <circle cx="50" cy="72" r="2" fill="#5ef0e6"/>
    <circle cx="58" cy="72" r="2" fill="#56657a"/>
    <rect x="45" y="52" width="10" height="6" fill="#56657a"/>
    <g class="bolt-head">
      <line x1="50" y1="6" x2="50" y2="16" stroke="#56657a" stroke-width="2.5"/>
      <circle class="bolt-light" cx="50" cy="5" r="4" fill="#ffb547"/>
      <rect x="22" y="16" width="56" height="36" rx="6" fill="#8ea3ba" stroke="#56657a" stroke-width="2"/>
      <rect x="29" y="23" width="42" height="22" rx="4" fill="#1f2a38"/>
      <circle cx="40" cy="33" r="4.5" fill="#5ef0e6"/>
      <circle cx="60" cy="33" r="4.5" fill="#5ef0e6"/>
      <rect x="43" y="40" width="14" height="2" rx="1" fill="#5ef0e6"/>
    </g>
  </svg>`;

  let body;
  let side = 'left';
  let exitTimer = null;
  let onScreen = false;

  // Restarts a CSS animation class even when it is already set.
  function play(className) {
    body.className = `bolt from-${side}`;
    void body.offsetWidth;
    body.classList.add(className);
  }

  function walkAway(stage) {
    play('is-leaving');
    exitTimer = setTimeout(() => {
      exitTimer = null;
      onScreen = false;
      stage.hide();
    }, LEAVE_MS);
  }

  window.mascots = window.mascots || {};
  window.mascots.bolt = {
    name: 'Bolt',
    personality: 'Calm and precise. Walks in along the bottom and nods when done.',
    line: 'Task ready.',
    art: SVG,
    // My Avatar's face, in the SVG's units (see mascots/avatar/mascot.js). The whole photo fills the screen, inside
    // the head so it nods with it, under faint scan lines and a soft glow.
    head: {
      // Replace head: the head's parts are hidden and the photo goes in their place, so it still nods.
      replace: { layer: '.bolt-head', hide: '.bolt-head > *', x: 50, neck: 54, size: 50 },
      layer: '.bolt-head', x: 50, y: 35.5, size: 48, whole: true,
      hole: 'M33 23 H67 A4 4 0 0 1 71 27 V41 A4 4 0 0 1 67 45 H33 A4 4 0 0 1 29 41 V27 A4 4 0 0 1 33 23 Z',
      glass: `
        <rect x="29" y="23" width="42" height="22" fill="#5ef0e6" fill-opacity="0.1"/>
        <path d="${Array.from({ length: 15 }, (_, i) => `M29 ${23.75 + i * 1.5}H71`).join('')}" stroke="#0b1a26" stroke-opacity="0.2" stroke-width="0.55"/>
        <path d="M31 24.5 H60 Q48 28 31 33 Z" fill="#fff" fill-opacity="0.12"/>
        <rect x="29" y="23" width="42" height="22" rx="4" fill="none" stroke="#1f2a38" stroke-opacity="0.45" stroke-width="2.4"/>`,
      over: `
        <rect x="28.4" y="22.4" width="43.2" height="23.2" rx="4.6" fill="none" stroke="#5ef0e6" stroke-opacity="0.2" stroke-width="1.8"/>
        <rect x="29.3" y="23.3" width="41.4" height="21.4" rx="3.7" fill="none" stroke="#5ef0e6" stroke-opacity="0.6" stroke-width="0.7"/>`,
    },

    mount(stage) {
      clearTimeout(exitTimer);
      exitTimer = null;
      onScreen = false;
      body = document.createElement('div');
      body.className = 'bolt';
      body.innerHTML = SVG;
      stage.element.append(body);
    },

    onEvent(name, payload, stage) {
      if (name === 'reminderDue' || name === 'dayStarted') {
        // A new reminder cancels an exit that is still running.
        clearTimeout(exitTimer);
        exitTimer = null;
        onScreen = true;
        side = Math.random() < 0.5 ? 'left' : 'right';
        stage.show();
        stage.moveTo(side === 'left' ? 0 : 1, 1);
        play('is-entering');
        return;
      }
      if (!payload.closesReminder || !onScreen || exitTimer) return;

      // The bubble above has closed, so settle back onto the bottom edge.
      stage.moveTo(side === 'left' ? 0 : 1, 1);
      if (name === 'taskDone') {
        play('is-nodding');
        exitTimer = setTimeout(() => walkAway(stage), NOD_MS);
      } else {
        walkAway(stage);
      }
    },
  };
})();
