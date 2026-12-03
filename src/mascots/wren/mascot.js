// Wren mascot (Kenney Toon Characters, Female adventurer, CC0). Slides down a rope from the top edge and climbs back up.
//
// Poses: arrive rope, idle rope, wave rope (no wave pose; talk needs both hands free), done cheer0, leave climb0/climb1.
// Layers, so each animation owns its own transform:
//   .wren        drop and climb (moves up and down)
//   .wren-swing  sway, pivoting on the rope's top at the screen edge
// data-pose tells the CSS where her hands hold the rope.
(() => {
  const DIR = '../../../assets/mascot-packs/toon/Female%20adventurer/PNG/Poses%20HD/character_femaleAdventurer_';
  const src = (pose) => `${DIR}${pose}.png`;
  const POSES = ['rope', 'cheer0', 'climb0', 'climb1', 'idle'];
  const DONE_MS = 900;
  const CLIMB_MS = 1200;

  let body;
  let img;
  let onScreen = false;
  let leaving = false;
  let frameTimer = null;
  let timers = [];

  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }

  function stopAll() {
    timers.forEach(clearTimeout);
    timers = [];
    clearInterval(frameTimer);
    frameTimer = null;
  }

  function show(pose) {
    img.src = src(pose);
    body.dataset.pose = pose;
  }

  // Shows the poses in turn. Stops by itself once the image has been removed.
  function cycle(poses, ms) {
    clearInterval(frameTimer);
    let i = 0;
    show(poses[0]);
    if (poses.length < 2) return;
    frameTimer = setInterval(() => {
      if (!img.isConnected) return clearInterval(frameTimer);
      i = (i + 1) % poses.length;
      show(poses[i]);
    }, ms);
  }

  // Restarts a CSS animation class even when it is already set.
  function play(className) {
    body.classList.remove('is-dropping', 'is-cheering', 'is-climbing');
    void body.offsetWidth;
    body.classList.add(className);
  }

  function climbAway(stage) {
    play('is-climbing');
    cycle(['climb0', 'climb1'], 200);
    later(() => {
      stopAll();
      onScreen = false;
      leaving = false;
      stage.hide();
    }, CLIMB_MS);
  }

  window.mascots = window.mascots || {};
  window.mascots.wren = {
    name: 'Wren',
    personality: 'Bold explorer. Slides down a rope from the top and climbs back up.',
    line: "Rope's secure. Here's your task!",
    art: `<img src="${src('idle')}" alt="" width="120" height="160">`,
    // My Avatar's face, in pose image pixels (see mascots/avatar/mascot.js). The hole stops under the bangs and inside
    // the ears; hair, headband and ears stay on top. On the rope her head tilts, so it has its own hole and the
    // photo turns with it. Climbing shows her back, so no face.
    head: {
      // Replace head: the whole head (hair, headband, ears, face) is cut out of each pose and the photo sits on
      // the neck. On the rope her head is elsewhere, so it has its own cut.
      replace: {
        x: 99, neck: 169, size: 98,
        cut: 'M50 100 L56 84 L68 72 L84 65 L100 63 L116 65 L132 72 L144 86 L149 104 L150 118 L154 124 L153 140 L149 146 L148 172 L134 176 L126 165 L112 169 L98 170 L84 169 L70 165 L64 176 L52 173 L50 146 L45 141 L43 124 L48 116 Z',
        poses: {
          rope: { x: 84, neck: 156, size: 98, cut: 'M18 110 L21 86 L32 66 L47 53 L65 46 L84 45 L101 49 L114 58 L124 78 L125 98 L119 101 L121 130 L114 146 L104 153 L90 158 L74 168 L56 171 L40 164 L28 146 L22 128 Z' },
        },
      },
      frame: [192, 256], pose: 'idle', x: 99, y: 136, size: 86,
      hole: 'M61 126 L64 116 L70 110 L80 105 L90 101 L96 101 L104 108 L112 115 L120 123 L128 128 L133 134 L134 146 L130 156 L122 163 L110 167 L97 168 L84 167 L72 162 L65 154 L61 142 Z',
      poses: {
        cheer0: { move: [-3, 3] },
        rope: {
          x: 90, y: 122, size: 90, turn: -33,
          hole: 'M54 103 L58 96 L65 96 L72 99 L82 100 L92 98 L104 96 L114 95 L120 99 L123 108 L123 120 L119 132 L113 142 L104 149 L92 153 L78 154 L66 152 L58 147 L56 140 L55 130 L52 124 L50 114 Z',
        },
        climb0: { hidden: true },
        climb1: { hidden: true },
      },
    },

    mount(stage) {
      stopAll();
      onScreen = false;
      leaving = false;
      for (const pose of POSES) new Image().src = src(pose);
      body = document.createElement('div');
      body.className = 'wren';
      const swing = document.createElement('div');
      swing.className = 'wren-swing';
      const rope = document.createElement('div');
      rope.className = 'wren-rope';
      img = document.createElement('img');
      img.alt = '';
      swing.append(rope, img);
      body.append(swing);
      stage.element.append(body);
      show('rope');
    },

    onEvent(name, payload, stage) {
      if (name === 'reminderDue' || name === 'dayStarted') {
        // A new reminder cancels an exit that is still running.
        stopAll();
        onScreen = true;
        leaving = false;
        stage.show();
        stage.moveTo(Math.random() < 0.5 ? 0 : 1, 0);
        show('rope');
        play('is-dropping');
        return;
      }
      if (!payload.closesReminder || !onScreen || leaving) return;

      leaving = true;
      stopAll();
      if (name === 'taskDone') {
        show('cheer0');
        play('is-cheering');
        later(() => climbAway(stage), DONE_MS);
      } else {
        climbAway(stage);
      }
    },
  };
})();
