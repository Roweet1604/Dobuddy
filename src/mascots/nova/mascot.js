// Nova mascot. A round little space explorer that floats in from the side at mid-height and floats back out.
//
// Layers, so each animation owns its own transform:
//   .nova      float in and out (moves sideways)
//   .nova-bob  gentle bob up and down
//   .nova-svg  loop when a task is done
(() => {
  const LOOP_MS = 1000;
  const LEAVE_MS = 1100;

  // Colors use attributes, not style=, for the CSP.
  const SVG = `
  <svg class="nova-svg" width="120" height="131" viewBox="0 0 110 120" aria-hidden="true">
    <rect x="22" y="58" width="66" height="40" rx="10" fill="#9aa7b8" stroke="#6f7d90" stroke-width="1.5"/>
    <ellipse cx="27" cy="84" rx="7" ry="10" fill="#f4f1ea" stroke="#c9c3b6" stroke-width="1.5"/>
    <ellipse cx="83" cy="84" rx="7" ry="10" fill="#f4f1ea" stroke="#c9c3b6" stroke-width="1.5"/>
    <rect x="40" y="98" width="11" height="13" rx="5" fill="#f4f1ea" stroke="#c9c3b6" stroke-width="1.5"/>
    <rect x="59" y="98" width="11" height="13" rx="5" fill="#f4f1ea" stroke="#c9c3b6" stroke-width="1.5"/>
    <rect x="38" y="107" width="15" height="7" rx="3" fill="#ff7a59"/>
    <rect x="57" y="107" width="15" height="7" rx="3" fill="#ff7a59"/>
    <circle cx="55" cy="82" r="24" fill="#f4f1ea" stroke="#c9c3b6" stroke-width="2"/>
    <circle cx="55" cy="86" r="6" fill="#ff7a59"/>
    <circle cx="55" cy="86" r="2.5" fill="#fff3ee"/>
    <rect x="35" y="64" width="40" height="7" rx="3.5" fill="#ff7a59"/>
    <g class="nova-head">
    <circle cx="55" cy="40" r="20" fill="#e8b48a"/>
    <path d="M37 36 Q40 20 55 20 Q70 20 73 36 Q64 27 55 28 Q46 27 37 36 Z" fill="#3a2a45"/>
    <circle cx="48" cy="41" r="2.6" fill="#1d2129"/>
    <circle cx="62" cy="41" r="2.6" fill="#1d2129"/>
    <circle cx="49" cy="40" r="0.9" fill="#fff"/>
    <circle cx="63" cy="40" r="0.9" fill="#fff"/>
    <circle cx="43" cy="47" r="3" fill="#f59b8a" opacity="0.7"/>
    <circle cx="67" cy="47" r="3" fill="#f59b8a" opacity="0.7"/>
    <path d="M48 49 Q55 55 62 49" fill="none" stroke="#7a3a22" stroke-width="2" stroke-linecap="round"/>
    <circle class="nova-helmet" cx="55" cy="40" r="30" fill="#cdeeff" fill-opacity="0.3" stroke="#e9eef5" stroke-width="4"/>
    <path d="M36 26 Q42 17 52 15" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.8"/>
    <line x1="78" y1="18" x2="86" y2="8" stroke="#9aa7b8" stroke-width="2"/>
    <circle cx="87" cy="7" r="3.5" fill="#ff7a59"/>
    </g>
  </svg>`;

  let body;
  let side = 'left';
  let exitTimer = null;
  let onScreen = false;

  // Restarts a CSS animation class even when it is already set.
  function play(className) {
    body.className = `nova from-${side}`;
    void body.offsetWidth;
    body.classList.add(className);
  }

  function floatAway(stage) {
    play('is-leaving');
    exitTimer = setTimeout(() => {
      exitTimer = null;
      onScreen = false;
      stage.hide();
    }, LEAVE_MS);
  }

  window.mascots = window.mascots || {};
  window.mascots.nova = {
    name: 'Nova',
    personality: 'Cheerful. Floats in from the side and loops when you finish.',
    line: 'Mission time!',
    art: SVG,
    // My Avatar's face, in the SVG's units (see mascots/avatar/mascot.js). It fills the head behind the helmet,
    // whose glass and reflection stay drawn over it.
    head: {
      // Replace head: the head, helmet and antenna are hidden and the photo sits on the collar instead.
      replace: { hide: '.nova-head', x: 55, neck: 61, size: 46 },
      before: '.nova-helmet', x: 55, y: 42.5, size: 46,
      hole: 'M34.5 40 A20.5 20.5 0 1 1 75.5 40 A20.5 20.5 0 1 1 34.5 40 Z',
      chin: [55, 61, 13, 2.6],
      over: `
        <path d="M65 24 Q72 29 73.5 37" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity="0.5"/>
        <ellipse cx="44" cy="29" rx="7" ry="3.2" transform="rotate(-38 44 29)" fill="#fff" opacity="0.2"/>`,
    },

    mount(stage) {
      clearTimeout(exitTimer);
      exitTimer = null;
      onScreen = false;
      body = document.createElement('div');
      body.className = 'nova';
      const bob = document.createElement('div');
      bob.className = 'nova-bob';
      bob.innerHTML = SVG;
      body.append(bob);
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
        stage.moveTo(side === 'left' ? 0 : 1, 0.5);
        play('is-entering');
        return;
      }
      if (!payload.closesReminder || !onScreen || exitTimer) return;

      if (name === 'taskDone') {
        play('is-looping');
        exitTimer = setTimeout(() => floatAway(stage), LOOP_MS);
      } else {
        floatAway(stage);
      }
    },
  };
})();
