// First-run welcome: your name, a buddy, a first task and Start with Windows.
// Nothing is saved until Finish. Skip saves only that the welcome was seen.
window.welcome = (() => {
  const $ = (id) => document.getElementById(id);
  const BUDDIES = ['acrobat', 'bolt', 'nova', 'wren', 'theo', 'ohm'];

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function open(state, onDone) {
    const answers = {
      userName: state.settings.userName,
      mascot: BUDDIES.includes(state.settings.mascot) ? state.settings.mascot : 'acrobat',
      taskTitle: '',
      taskWhen: 0,
      startWithWindows: state.settings.startWithWindows,
      soundEnabled: state.settings.soundEnabled,
    };
    const times = window.datetime.quickTimes(Date.now());
    let step = 0;

    const steps = [
      {
        title: 'Hi! Welcome to Dobuddy',
        build(body) {
          body.append(el('p', 'welcome-text', 'A little buddy will pop up on your screen when a task is due. What should it call you?'));
          const input = el('input');
          Object.assign(input, { type: 'text', maxLength: 40, value: answers.userName, placeholder: 'Your name', autocomplete: 'off' });
          input.setAttribute('aria-label', 'Your name');
          input.addEventListener('input', () => { answers.userName = input.value; });
          body.append(input);
          return input;
        },
      },
      {
        title: 'Pick your buddy',
        build(body) {
          body.append(el('p', 'welcome-text', 'You can change it, or put your own face on it, in the Mascots tab.'));
          const grid = el('div', 'welcome-buddies');
          grid.setAttribute('role', 'radiogroup');
          grid.setAttribute('aria-label', 'Buddy');
          for (const id of BUDDIES) {
            const mascot = window.mascots[id];
            const label = el('label', 'welcome-buddy');
            const radio = el('input', 'visually-hidden');
            Object.assign(radio, { type: 'radio', name: 'welcome-buddy', value: id, checked: id === answers.mascot });
            radio.addEventListener('change', () => { answers.mascot = id; });
            const art = el('span', 'mascot-art');
            art.innerHTML = mascot.art;
            label.append(radio, art, el('strong', '', mascot.name));
            grid.append(label);
          }
          body.append(grid);
          return grid.querySelector('input:checked');
        },
      },
      {
        title: 'Add your first task',
        build(body) {
          body.append(el('p', 'welcome-text', 'Something you want to be reminded of. You can leave this empty.'));
          const input = el('input');
          Object.assign(input, { type: 'text', maxLength: 200, value: answers.taskTitle, placeholder: 'For example: Drink some water', autocomplete: 'off' });
          input.setAttribute('aria-label', 'Task name');
          input.addEventListener('input', () => { answers.taskTitle = input.value; });
          const when = el('select', 'select');
          when.setAttribute('aria-label', 'When');
          times.forEach((choice, i) => {
            const option = el('option', '', choice.label);
            option.value = String(i);
            when.append(option);
          });
          when.value = String(answers.taskWhen);
          when.addEventListener('change', () => { answers.taskWhen = Number(when.value); });
          body.append(input, when);
          return input;
        },
      },
      {
        title: 'Two last choices',
        build(body) {
          // The Microsoft Store version starts with Windows through its startup task, switched in Windows Settings.
          const store = Boolean(state.app?.store);
          body.append(el('p', 'welcome-text', store
            ? 'Dobuddy starts with Windows and waits quietly in the tray, by the clock. You can turn that off in Windows Settings > Apps > Startup.'
            : 'Start with Windows keeps your buddy there after you restart your PC. It waits quietly in the tray, by the clock.'));
          const choice = (text, note, name) => {
            const label = el('label', 'setting setting-check');
            const box = el('input');
            Object.assign(box, { type: 'checkbox', checked: answers[name] });
            box.addEventListener('change', () => { answers[name] = box.checked; });
            const words = el('span', '', text);
            words.append(el('small', '', note));
            label.append(words, box);
            body.append(label);
            return box;
          };
          const first = store ? null : choice('Start Dobuddy with Windows', 'You can change this in Settings', 'startWithWindows');
          const sound = choice('Sound', 'A soft chime when your buddy pops up. Settings has the volume, and the tray menu can mute it.', 'soundEnabled');
          return first || sound;
        },
      },
    ];

    function show() {
      const current = steps[step];
      $('welcome-step').textContent = `Step ${step + 1} of ${steps.length}`;
      $('welcome-title').textContent = current.title;
      $('welcome-error').textContent = '';
      const body = $('welcome-body');
      body.replaceChildren();
      const focus = current.build(body);
      $('welcome-back').hidden = step === 0;
      $('welcome-next').textContent = step === steps.length - 1 ? 'Finish' : 'Next';
      focus?.focus();
    }

    async function save(finished) {
      const settings = finished
        ? { ...state.settings, userName: answers.userName, mascot: answers.mascot, startWithWindows: answers.startWithWindows, soundEnabled: answers.soundEnabled, welcomeDone: true }
        : { ...state.settings, welcomeDone: true };
      const result = await window.api.saveSettings(settings);
      if (result.error) {
        $('welcome-error').textContent = result.error;
        return;
      }
      let latest = result.state;
      const choice = times[answers.taskWhen];
      if (finished && answers.taskTitle.trim() && choice) {
        const added = await window.api.addTask({ title: answers.taskTitle, due: choice.ms, repeat: 'none' });
        if (added.state) latest = added.state;
      }
      close();
      onDone(latest);
    }

    function next() {
      if (step === 0 && answers.userName.trim().length > 40) {
        $('welcome-error').textContent = 'Your name can be at most 40 characters';
        return;
      }
      if (step < steps.length - 1) {
        step += 1;
        show();
      } else {
        save(true);
      }
    }

    function back() {
      if (step > 0) step -= 1;
      show();
    }

    // Tab stays inside the dialog.
    function trapFocus(event) {
      if (event.key === 'Enter' && event.target.tagName === 'INPUT' && event.target.type === 'text') {
        event.preventDefault();
        next();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = [...$('welcome').querySelectorAll('button:not([hidden]), input, select')]
        .filter((node) => !node.closest('[hidden]') && (node.type !== 'radio' || node.checked));
      const first = items[0];
      const last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }

    const skip = () => save(false);
    function close() {
      $('welcome').hidden = true;
      $('welcome-next').removeEventListener('click', next);
      $('welcome-back').removeEventListener('click', back);
      $('welcome-skip').removeEventListener('click', skip);
      $('welcome').removeEventListener('keydown', trapFocus);
    }

    $('welcome-next').addEventListener('click', next);
    $('welcome-back').addEventListener('click', back);
    $('welcome-skip').addEventListener('click', skip);
    $('welcome').addEventListener('keydown', trapFocus);
    $('welcome').hidden = false;
    show();
  }

  return { open };
})();
