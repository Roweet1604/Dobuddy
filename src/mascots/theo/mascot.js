// Theo mascot (Kenney Toon Characters, Male person, CC0). Walks in along the bottom edge and walks back out.
//
// Poses: arrive walk0-7, idle idle, wave idle/talk (the pack has no wave pose), done cheer0/cheer1, leave walk0-7.
// Layers: .theo moves sideways; the img shows the pose and flips to face the way he walks.
(() => {
  const DIR = '../../../assets/mascot-packs/toon/Male%20person/PNG/Poses%20HD/character_malePerson_';
  const src = (pose) => `${DIR}${pose}.png`;
  const WALK = ['walk0', 'walk1', 'walk2', 'walk3', 'walk4', 'walk5', 'walk6', 'walk7'];
  const POSES = [...WALK, 'idle', 'talk', 'cheer0', 'cheer1'];
  const ENTER_MS = 2000;
  const WAVE_MS = 2700;
  const DONE_MS = 1000;
  const LEAVE_MS = 1800;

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
    body.className = `theo from-${side} face-${facing}`;
    void body.offsetWidth;
    if (className) body.classList.add(className);
  }

  function leave(stage) {
    play('is-leaving', side);
    cycle(WALK, 90);
    later(() => {
      stopAll();
      onScreen = false;
      leaving = false;
      stage.hide();
    }, LEAVE_MS);
  }

  window.mascots = window.mascots || {};
  window.mascots.theo = {
    name: 'Theo',
    personality: 'Easygoing and friendly. Strolls in along the bottom and cheers when done.',
    line: 'Hey, quick thing for you.',
    art: `<img src="${src('idle')}" alt="" width="120" height="160">`,
    // My Avatar's face, in pose image pixels (see mascots/avatar/mascot.js). The hole runs from sideburn to sideburn
    // and hairline to chin; hair, ears and the moustache stay on top. Measured on idle; moves are the head's offset.
    head: {
      // Replace head: the whole head (hair, ears, face) is cut out of each pose and the photo sits on the neck.
      replace: {
        x: 99, neck: 167, size: 100,
        cut: 'M52 68 L60 63 L100 62 L122 64 L132 62 L140 64 L146 70 L146 104 L140 112 L148 118 L153 130 L152 145 L146 153 L135 156 L130 163 L115 168 L99 169 L83 168 L68 163 L62 156 L52 153 L45 145 L44 130 L48 118 L51 112 L47 100 L47 75 Z',
      },
      frame: [192, 256], pose: 'idle', x: 99, y: 138, size: 88,
      hole: 'M68 110 L99 109 L129 110 L130 147 L134 152 L134 157 L128 162 Q114 166.5 99 166.5 Q84 166.5 70 162 L64 157 L64 152 L67 147 Z',
      keep: 'M79 152 L81 145 L89 141 L97 143 L105 141 L114 145 L118 152 L111 155 L103 153 L97 152 L91 153 L84 155 Z',
      poses: {
        talk: { move: [-1, 1] },
        walk0: { move: [0, -3] }, walk1: { move: [1, 5] }, walk2: { move: [0, 1] }, walk3: { move: [0, -3] },
        walk4: { move: [0, 1] }, walk5: { move: [1, 5] }, walk6: { move: [0, 1] }, walk7: { move: [0, -3] },
        cheer0: { move: [-3, 3] }, cheer1: { move: [-3, -12] },
      },
    },

    mount(stage) {
      stopAll();
      onScreen = false;
      leaving = false;
      for (const pose of POSES) new Image().src = src(pose);
      body = document.createElement('div');
      body.className = 'theo';
      img = document.createElement('img');
      img.alt = '';
      img.src = src('idle');
      body.append(img);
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
        cycle(WALK, 90);
        later(() => {
          play('', 'right');
          cycle(['idle', 'talk'], 450);
        }, ENTER_MS);
        later(() => cycle(['idle'], 0), ENTER_MS + WAVE_MS);
        return;
      }
      if (!payload.closesReminder || !onScreen || leaving) return;

      leaving = true;
      stopAll();
      // The bubble above has closed, so settle back onto the bottom edge.
      stage.moveTo(side === 'left' ? 0 : 1, 1);
      if (name === 'taskDone') {
        play('', 'right');
        cycle(['cheer0', 'cheer1'], 250);
        later(() => leave(stage), DONE_MS);
      } else {
        leave(stage);
      }
    },
  };
})();
