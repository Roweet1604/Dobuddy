// The wheel picker panel, used for a task's date and time and for the morning summary time.
// window.picker.open({ title, columns, quick, onSet, opener }) shows it; nothing changes until Set.
(() => {
  const ROW = 36; // must match .wheel-item in picker.css
  const ABOVE = 2; // rows above the highlighted centre row
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (id) => document.getElementById(id);
  let wheelCount = 0;
  let current = null; // { wheels, onSet, opener }

  // One scrolling column. position is in rows; the row nearest the centre is the value.
  function createWheel({ label, items, index, className = '' }) {
    wheelCount += 1;
    const wheel = document.createElement('div');
    wheel.className = `wheel ${className}`;
    wheel.tabIndex = 0;
    wheel.setAttribute('role', 'listbox');
    wheel.setAttribute('aria-label', label);
    const track = document.createElement('div');
    track.className = 'wheel-track';
    const options = items.map((text, i) => {
      const option = document.createElement('div');
      option.className = 'wheel-item';
      option.id = `wheel-${wheelCount}-${i}`;
      option.setAttribute('role', 'option');
      option.textContent = text;
      return option;
    });
    track.append(...options);
    wheel.append(track);

    const max = items.length - 1;
    const clamp = (n) => Math.min(max, Math.max(0, n));
    let position = clamp(index);
    let target = position;
    let shown = -1;
    let frame = 0;
    let lastTime = 0;
    let settleTimer = 0;

    function draw() {
      track.style.transform = `translateY(${(ABOVE - position) * ROW}px)`;
      const selected = Math.round(position);
      if (selected === shown) return;
      options[shown]?.setAttribute('aria-selected', 'false');
      options[selected].setAttribute('aria-selected', 'true');
      wheel.setAttribute('aria-activedescendant', options[selected].id);
      shown = selected;
    }

    // Glides towards the target row, slowing as it arrives.
    function glide(time) {
      const step = lastTime ? time - lastTime : 16;
      lastTime = time;
      position += (target - position) * (1 - Math.exp(-step / 70));
      if (Math.abs(target - position) < 0.002) {
        position = target;
        frame = 0;
        draw();
        return;
      }
      draw();
      frame = requestAnimationFrame(glide);
    }

    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      clearTimeout(settleTimer);
    }

    // Slides to a row and snaps there.
    function moveTo(row) {
      clearTimeout(settleTimer);
      target = clamp(Math.round(row));
      if (reducedMotion.matches) {
        stop();
        position = target;
        draw();
      } else if (!frame) {
        lastTime = 0;
        frame = requestAnimationFrame(glide);
      }
    }

    // Follows a touchpad or a drag directly, without gliding.
    function follow(row) {
      stop();
      position = clamp(row);
      target = position;
      draw();
    }

    wheel.addEventListener('wheel', (event) => {
      event.preventDefault();
      const move = window.datetime.wheelMove(event);
      if (move.rows !== undefined) {
        moveTo(target + move.rows);
      } else {
        follow(position + move.pixels / ROW);
        settleTimer = setTimeout(() => moveTo(position), 120);
      }
    }, { passive: false });

    // Dragging moves the column; a press without movement picks the row under the pointer.
    let drag = null;
    wheel.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      wheel.focus();
      wheel.setPointerCapture(event.pointerId);
      drag = { y: event.clientY, start: position, moved: false, lastY: event.clientY, lastTime: event.timeStamp, speed: 0 };
    });
    wheel.addEventListener('pointermove', (event) => {
      if (!drag) return;
      if (Math.abs(event.clientY - drag.y) > 4) drag.moved = true;
      if (!drag.moved) return;
      const elapsed = event.timeStamp - drag.lastTime;
      if (elapsed > 0) drag.speed = (drag.lastY - event.clientY) / ROW / elapsed;
      drag.lastY = event.clientY;
      drag.lastTime = event.timeStamp;
      follow(drag.start + (drag.y - event.clientY) / ROW);
    });
    const endDrag = (event) => {
      if (!drag) return;
      const { moved, speed } = drag;
      drag = null;
      if (moved) {
        // A quick flick carries on a little before snapping.
        moveTo(reducedMotion.matches ? position : position + speed * 150);
      } else if (event.type === 'pointerup') {
        const box = wheel.getBoundingClientRect();
        moveTo(target + (event.clientY - (box.top + (ABOVE + 0.5) * ROW)) / ROW);
      }
    };
    wheel.addEventListener('pointerup', endDrag);
    wheel.addEventListener('pointercancel', endDrag);

    wheel.addEventListener('keydown', (event) => {
      const step = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[event.key];
      if (step) moveTo(target + step);
      else if (event.key === 'Home') moveTo(0);
      else if (event.key === 'End') moveTo(max);
      else return;
      event.preventDefault();
    });

    draw();
    return { element: wheel, moveTo, stop, value: () => Math.round(target) };
  }

  function close(focusOpener = true) {
    if (!current) return;
    for (const wheel of current.wheels) wheel.stop();
    $('picker').hidden = true;
    $('picker-wheels').replaceChildren();
    $('picker-quick').replaceChildren();
    const { opener } = current;
    current = null;
    if (focusOpener) opener?.focus();
  }

  function set() {
    const { wheels, onSet } = current;
    const values = wheels.map((wheel) => wheel.value());
    close();
    onSet(values);
  }

  // columns: [{ label, items, index, className }]; quick: [{ label, indexes }] with one index per column.
  function open({ title, columns, quick = [], onSet, opener }) {
    close(false);
    const wheels = columns.map(createWheel);
    current = { wheels, onSet, opener };
    $('picker-title').textContent = title;
    $('picker-wheels').replaceChildren(...wheels.map((wheel) => wheel.element));
    $('picker-quick').replaceChildren(...quick.map(({ label, indexes }) => {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'btn small btn-outline';
      choice.textContent = label;
      choice.addEventListener('click', () => wheels.forEach((wheel, i) => wheel.moveTo(indexes[i])));
      return choice;
    }));
    $('picker').hidden = false;
    wheels[0].element.focus();
  }

  const panel = $('picker-panel');
  $('picker-set').addEventListener('click', set);
  $('picker-cancel').addEventListener('click', () => close());
  // Clicking outside the panel cancels.
  $('picker').addEventListener('click', (event) => { if (event.target === $('picker')) close(); });
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Enter' && !event.target.closest('button')) {
      event.preventDefault();
      set();
    } else if (event.key === 'Tab') {
      // Keeps the keyboard inside the panel while it is open.
      const stops = [...panel.querySelectorAll('button, .wheel')];
      const i = stops.indexOf(document.activeElement);
      const next = event.shiftKey ? (i <= 0 ? stops.length - 1 : i - 1) : (i === stops.length - 1 ? 0 : i + 1);
      event.preventDefault();
      stops[next].focus();
    }
  });

  window.picker = { open };
})();
