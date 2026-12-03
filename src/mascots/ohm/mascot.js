// Ohm mascot (Kenney Toon Characters, Robot, CC0). Jumps in from the side onto the bottom edge and jumps back out.
//
// Poses: arrive jump/fall/duck, idle idle, wave idle/talk (the pack has no wave pose), done cheer1/cheer0, leave duck/jump/fall.
// Layers: .ohm moves sideways, .ohm-hop moves up and down, the img shows the pose and flips to face the way he jumps.
(() => {
  const DIR = '../../../assets/mascot-packs/toon/Robot/PNG/Poses%20HD/character_robot_';
  const src = (pose) => `${DIR}${pose}.png`;
  const POSES = ['jump', 'fall', 'duck', 'idle', 'talk', 'cheer0', 'cheer1'];
  const HOP_MS = 1000;
  const PEAK_MS = 450;
  const LAND_MS = 150;
  const WAVE_MS = 2400;
  const DONE_MS = 1000;

  let body;
  let img;
  let side = 'left';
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

  // Shows the poses in turn. Stops by itself once the image has been removed.
  function cycle(poses, ms) {
    clearInterval(frameTimer);
    let i = 0;
    img.src = src(poses[0]);
    if (poses.length < 2) return;
    frameTimer = setInterval(() => {
      if (!img.isConnected) return clearInterval(frameTimer);
      i = (i + 1) % poses.length;
      img.src = src(poses[i]);
    }, ms);
  }

  // Restarts a CSS animation class even when it is already set.
  function play(className, facing) {
    body.className = `ohm from-${side} face-${facing}`;
    void body.offsetWidth;
    if (className) body.classList.add(className);
  }

  function leave(stage) {
    play('', side);
    cycle(['duck'], 0);
    later(() => {
      play('is-leaving', side);
      cycle(['jump'], 0);
      later(() => cycle(['fall'], 0), PEAK_MS);
      later(() => {
        stopAll();
        onScreen = false;
        leaving = false;
        stage.hide();
      }, HOP_MS);
    }, LAND_MS);
  }

  window.mascots = window.mascots || {};
  window.mascots.ohm = {
    name: 'Ohm',
    personality: 'Bouncy and playful. Jumps in from the side and cheers when done.',
    line: 'Boing! Task incoming!',
    art: `<img src="${src('idle')}" alt="" width="120" height="160">`,
    // My Avatar's face, in pose image pixels (see mascots/avatar/mascot.js). It shows through a visor in the front
    // of his head, in the dark inside of the helmet, under the glass's tint and reflection; the rim, antenna and
    // ears stay on top. Measured on idle; moves are the head's offset and tilt.
    head: {
      // Replace head: the whole head (box, antenna, horns, ears) is cut out of each pose and the photo sits on the body.
      replace: {
        x: 99, neck: 164, size: 96,
        cut: 'M58 100 L64 88 L68 84 L74 86 L76 80 L85 73 L99 70 L113 73 L122 80 L124 86 L130 84 L135 90 L140 100 L141 112 L150 114 L154 127 L152 149 L140 151 L131 164 L99 165 L67 164 L58 151 L46 149 L43 127 L47 114 L57 112 Z',
      },
      frame: [192, 256], pose: 'idle', x: 99, y: 132, size: 90, backing: '#22344a',
      hole: 'M68 107 H129.5 Q133.5 107 133 111 L128.4 156 Q128 160 124 160 H74 Q70 160 69.6 156 L64.5 111 Q64 107 68 107 Z',
      glass: `
        <rect x="60" y="100" width="80" height="66" fill="#9fd3ff" fill-opacity="0.14"/>
        <path d="M75 107 H91 L79 160 H64 Z" fill="#fff" fill-opacity="0.16"/>
        <path d="M96 107 H102 L90 160 H84 Z" fill="#fff" fill-opacity="0.1"/>`,
      over: `
        <path d="M68 107 H129.5 Q133.5 107 133 111 L128.4 156 Q128 160 124 160 H74 Q70 160 69.6 156 L64.5 111 Q64 107 68 107 Z" fill="none" stroke="#24405f" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M71 110.5 H126.5" stroke="#fff" stroke-opacity="0.4" stroke-width="1.6" stroke-linecap="round"/>`,
      poses: {
        talk: { move: [-2, 0, -3.5] },
        jump: { move: [-2, -9, -7] },
        fall: { move: [1, -9, 3.5] },
        duck: { move: [-2, 35, 0] },
        cheer0: { move: [-3, 2, -4.5] },
        cheer1: { move: [-2, -13, -4.5] },
      },
    },

    mount(stage) {
      stopAll();
      onScreen = false;
      leaving = false;
      for (const pose of POSES) new Image().src = src(pose);
      body = document.createElement('div');
      body.className = 'ohm';
      const hop = document.createElement('div');
      hop.className = 'ohm-hop';
      img = document.createElement('img');
      img.alt = '';
      img.src = src('idle');
      hop.append(img);
      body.append(hop);
      stage.element.append(body);
    },

    onEvent(name, payload, stage) {
      if (name === 'reminderDue' || name === 'dayStarted') {
        // A new reminder cancels an exit that is still running.
        stopAll();
        onScreen = true;
        leaving = false;
        side = Math.random() < 0.5 ? 'left' : 'right';
        stage.show();
        stage.moveTo(side === 'left' ? 0 : 1, 1);
        play('is-entering', side === 'left' ? 'right' : 'left');
        cycle(['jump'], 0);
        later(() => cycle(['fall'], 0), PEAK_MS);
        later(() => cycle(['duck'], 0), HOP_MS);
        later(() => {
          play('', 'right');
          cycle(['idle', 'talk'], 400);
        }, HOP_MS + LAND_MS);
        later(() => cycle(['idle'], 0), HOP_MS + LAND_MS + WAVE_MS);
        return;
      }
      if (!payload.closesReminder || !onScreen || leaving) return;

      leaving = true;
      stopAll();
      // The bubble above has closed, so settle back onto the bottom edge.
      stage.moveTo(side === 'left' ? 0 : 1, 1);
      if (name === 'taskDone') {
        play('', 'right');
        cycle(['cheer1', 'cheer0'], 220);
        later(() => leave(stage), DONE_MS);
      } else {
        leave(stage);
      }
    },
  };
})();
