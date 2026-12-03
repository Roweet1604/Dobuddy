// The My Avatar card on the Mascots tab, and its photo editor.
// window.avatarCard.create({ onEdit, onPreview }) builds the card. Its body, look and photo are a draft
// until the Save bar saves them; setSaved() puts the draft back to the saved choice.
(() => {
  const VIEW = 200; // the crop circle's size in CSS pixels; must match .avatar-crop in avatar.css
  const STORED = 256; // the saved photo is 256 x 256
  const LIVE = 128; // smaller, for the live preview while dragging
  const MAX_ZOOM = 4;
  const $ = (id) => document.getElementById(id);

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

  const color = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  // Draws the base mascot's art with the face into box. look is { style, mode, shape, border, size }.
  // Returns { setPhoto }.
  function drawBody(box, base, photo, look) {
    const id = window.avatarFace.validBase(base);
    box.dataset.base = id;
    box.innerHTML = window.mascots[id].art;
    return window.avatarFace.dress(box, id, photo, look);
  }

  // ---------- Photo editor ----------

  // crop: { zoom, x, y } where x and y move the photo's centre from the circle's centre, in CSS pixels.
  let edit = null; // { img, url, crop, live, opener, onUse }
  let liveFrame = 0;

  function scaleFor(img, zoom) {
    return Math.max(VIEW / img.naturalWidth, VIEW / img.naturalHeight) * zoom;
  }

  // Keeps the photo covering the whole circle.
  function clampCrop({ img, crop }) {
    const scale = scaleFor(img, crop.zoom);
    const maxX = Math.max(0, (img.naturalWidth * scale - VIEW) / 2);
    const maxY = Math.max(0, (img.naturalHeight * scale - VIEW) / 2);
    crop.x = Math.min(maxX, Math.max(-maxX, crop.x));
    crop.y = Math.min(maxY, Math.max(-maxY, crop.y));
  }

  function drawPhoto(ctx) {
    const { img, crop } = edit;
    const scale = scaleFor(img, crop.zoom);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    ctx.drawImage(img, VIEW / 2 + crop.x - w / 2, VIEW / 2 + crop.y - h / 2, w, h);
  }

  // The round photo the app keeps: transparent outside the circle.
  function renderPhoto(size) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.scale(size / VIEW, size / VIEW);
    ctx.beginPath();
    ctx.arc(VIEW / 2, VIEW / 2, VIEW / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = color('--cream');
    ctx.fillRect(0, 0, VIEW, VIEW);
    ctx.imageSmoothingQuality = 'high';
    drawPhoto(ctx);
    return canvas.toDataURL('image/png');
  }

  // The whole photo, dimmed outside the circle, so the user sees what is cut off.
  function drawEditor() {
    const canvas = $('avatar-crop');
    const ctx = canvas.getContext('2d');
    const k = canvas.width / VIEW;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = color('--cream');
    ctx.fillRect(0, 0, VIEW, VIEW);
    drawPhoto(ctx);
    ctx.beginPath();
    ctx.rect(0, 0, VIEW, VIEW);
    ctx.arc(VIEW / 2, VIEW / 2, VIEW / 2 - 1.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(17, 17, 17, 0.55)';
    ctx.fill('evenodd');
    ctx.beginPath();
    ctx.arc(VIEW / 2, VIEW / 2, VIEW / 2 - 1.5, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = color('--purple');
    ctx.stroke();

    // The preview on the body follows at most once a frame.
    if (!liveFrame) {
      liveFrame = requestAnimationFrame(() => {
        liveFrame = 0;
        if (edit) edit.live.setPhoto(renderPhoto(LIVE));
      });
    }
  }

  function setCrop(changes) {
    const { crop, img } = edit;
    if (changes.zoom !== undefined) {
      // Zooms around the circle's centre.
      const zoom = Math.min(MAX_ZOOM, Math.max(1, changes.zoom));
      const ratio = scaleFor(img, zoom) / scaleFor(img, crop.zoom);
      crop.x *= ratio;
      crop.y *= ratio;
      crop.zoom = zoom;
      $('avatar-zoom').value = String(zoom);
    }
    if (changes.dx) crop.x += changes.dx;
    if (changes.dy) crop.y += changes.dy;
    clampCrop(edit);
    drawEditor();
  }

  function closeEditor() {
    if (!edit) return;
    cancelAnimationFrame(liveFrame);
    liveFrame = 0;
    $('avatar-editor').hidden = true;
    $('avatar-live').replaceChildren();
    const { opener } = edit;
    edit = null;
    opener?.focus();
  }

  // Loads the photo first; onError is called if the browser cannot read it.
  function openEditor({ url, crop, base, look, opener, onUse, onError }) {
    const img = new Image();
    img.onerror = () => onError('That photo could not be opened. Try another one.');
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        onError('That photo could not be opened. Try another one.');
        return;
      }
      const live = drawBody($('avatar-live'), base, null, look);
      edit = { img, url, crop: { zoom: 1, x: 0, y: 0, ...crop }, live, opener, onUse };
      $('avatar-zoom').value = String(edit.crop.zoom);
      $('avatar-editor').hidden = false;
      setCrop({});
      $('avatar-crop').focus();
    };
    img.src = url;
  }

  function useEdit() {
    const { onUse, url, crop } = edit;
    const photo = renderPhoto(STORED);
    closeEditor();
    onUse(photo, { url, crop: { ...crop } });
  }

  // Dragging moves the photo. The canvas may be drawn smaller than VIEW in a short window.
  let drag = null;
  const crop = $('avatar-crop');
  crop.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !edit) return;
    crop.setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY, k: VIEW / crop.getBoundingClientRect().width };
  });
  crop.addEventListener('pointermove', (event) => {
    if (!drag) return;
    setCrop({ dx: (event.clientX - drag.x) * drag.k, dy: (event.clientY - drag.y) * drag.k });
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  const endDrag = () => { drag = null; };
  crop.addEventListener('pointerup', endDrag);
  crop.addEventListener('pointercancel', endDrag);
  crop.addEventListener('wheel', (event) => {
    event.preventDefault();
    if (edit) setCrop({ zoom: edit.crop.zoom * Math.exp(-event.deltaY / 600) });
  }, { passive: false });
  crop.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 20 : 5;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (move) setCrop({ dx: move[0], dy: move[1] });
    else if (event.key === '+' || event.key === '=') setCrop({ zoom: edit.crop.zoom + 0.1 });
    else if (event.key === '-') setCrop({ zoom: edit.crop.zoom - 0.1 });
    else return;
    event.preventDefault();
  });
  $('avatar-zoom').addEventListener('input', (event) => setCrop({ zoom: Number(event.target.value) }));
  $('avatar-use').addEventListener('click', useEdit);
  $('avatar-cancel').addEventListener('click', closeEditor);
  $('avatar-editor').addEventListener('click', (event) => { if (event.target === $('avatar-editor')) closeEditor(); });
  $('avatar-editor-panel').addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeEditor();
    } else if (event.key === 'Tab') {
      // Keeps the keyboard inside the editor while it is open.
      const stops = [...$('avatar-editor-panel').querySelectorAll('canvas, input, button')];
      const i = stops.indexOf(document.activeElement);
      const next = event.shiftKey ? (i <= 0 ? stops.length - 1 : i - 1) : (i === stops.length - 1 ? 0 : i + 1);
      event.preventDefault();
      stops[next].focus();
    }
  });

  // ---------- Card ----------

  // A labelled select. onChange gets the chosen value.
  function choice(label, options, onChange) {
    const wrap = el('label', 'avatar-body', label);
    const select = document.createElement('select');
    for (const [value, text] of options) {
      const option = el('option', '', text);
      option.value = value;
      select.append(option);
    }
    select.addEventListener('change', () => onChange(select.value));
    wrap.append(select);
    return { wrap, select };
  }

  function create({ onEdit, onPreview }) {
    const saved = { base: 'acrobat', photo: null, look: window.avatarFace.validLook() };
    // source: { url, crop } for Adjust
    const draft = { base: 'acrobat', photo: null, look: window.avatarFace.validLook(), source: null };

    const card = el('div', 'mascot-card avatar-card');
    card.dataset.id = 'avatar';

    const pick = el('label', 'mascot-pick');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'mascot';
    radio.value = 'avatar';
    radio.className = 'visually-hidden';
    radio.addEventListener('change', onEdit);
    const art = el('span', 'mascot-art avatar-art');
    const name = el('strong', 'mascot-name', window.mascots.avatar.name);
    name.append(el('span', 'tick', ' ✓'));
    const about = el('span', 'mascot-about', 'Your face on any body');
    about.title = window.mascots.avatar.personality;
    pick.append(radio, art, name, about, el('span', 'mascot-saved', 'In your room'));

    const edited = () => {
      update();
      onEdit();
    };
    const setLook = (changes) => {
      draft.look = window.avatarFace.validLook({ ...draft.look, ...changes });
      edited();
    };

    const controls = el('div', 'avatar-controls');
    const body = choice('Body', window.avatarFace.BASES.map((id) => [id, window.mascots[id].name]), (value) => {
      draft.base = value;
      edited();
    });
    // How the photo is drawn on the body. The saved photo itself is never changed.
    const style = choice('Face style', [['natural', 'Natural'], ['soft', 'Soft cartoon'], ['strong', 'Strong cartoon']],
      (value) => setLook({ style: value }));
    const mode = choice('Face mode', [['blend', 'Blend into costume'], ['replace', 'Replace head']],
      (value) => setLook({ mode: value }));

    // Only for Replace head.
    const shape = choice('Shape', [['circle', 'Circle'], ['rounded', 'Rounded square'], ['oval', 'Oval']],
      (value) => setLook({ shape: value }));
    const border = choice('Border', [['none', 'None'], ['white', 'White'], ['yellow', 'Yellow']],
      (value) => setLook({ border: value }));
    const sizeLabel = el('label', 'avatar-size', 'Head size');
    const size = document.createElement('input');
    size.type = 'range';
    size.min = '90';
    size.max = '140';
    size.step = '5';
    const sizeValue = el('output', 'avatar-size-value');
    size.addEventListener('input', () => setLook({ size: Number(size.value) }));
    sizeLabel.append(size, sizeValue);
    const headOptions = el('div', 'avatar-head-options');
    const pair = el('div', 'avatar-pair');
    pair.append(shape.wrap, border.wrap);
    headOptions.append(pair, sizeLabel);

    const error = el('p', 'error');
    error.setAttribute('role', 'alert');
    const showError = (message) => { error.textContent = message; };

    const choose = button('Choose photo', 'btn btn-outline small', async () => {
      showError('');
      const result = await window.api.chooseAvatarPhoto();
      if (result.error) showError(result.error);
      if (!result.photo) return;
      editPhoto({ url: result.photo }, choose);
    });
    const adjust = button('Adjust', 'btn btn-outline small', () => {
      editPhoto(draft.source || { url: draft.photo }, adjust);
    });
    const remove = button('Remove photo', 'btn btn-plain small', () => {
      showError('');
      draft.photo = null;
      draft.source = null;
      edited();
      choose.focus();
    });
    const buttons = el('div', 'avatar-buttons');
    buttons.append(choose, adjust, remove);
    const hint = el('p', 'avatar-hint', 'Add a photo to put your face on the mascot.');
    const privacy = el('p', 'avatar-privacy', 'Your photo stays on this PC and is never uploaded.');
    controls.append(body.wrap, style.wrap, mode.wrap, headOptions, buttons, privacy, hint, error);

    const preview = button('Preview', 'btn btn-purple', () => onPreview({ base: draft.base, photo: draft.photo, ...draft.look }));
    preview.setAttribute('aria-label', 'Preview My Avatar');
    card.append(pick, controls, preview);

    function editPhoto(source, opener) {
      showError('');
      openEditor({
        ...source,
        base: draft.base,
        look: draft.look,
        opener,
        onError: showError,
        onUse: (photo, used) => {
          draft.photo = photo;
          draft.source = used;
          edited();
        },
      });
    }

    function update() {
      const { look } = draft;
      body.select.value = draft.base;
      style.select.value = look.style;
      mode.select.value = look.mode;
      shape.select.value = look.shape;
      border.select.value = look.border;
      size.value = String(look.size);
      sizeValue.textContent = `${look.size}%`;
      headOptions.hidden = look.mode !== 'replace';
      drawBody(art, draft.base, draft.photo, look);
      adjust.hidden = !draft.photo;
      remove.disabled = !draft.photo;
      hint.hidden = Boolean(draft.photo);
    }

    return {
      element: card,
      setSaved(base, photo, look) {
        saved.base = window.avatarFace.validBase(base);
        saved.look = window.avatarFace.validLook(look);
        saved.photo = photo;
        Object.assign(draft, { base: saved.base, look: saved.look, photo, source: null });
        showError('');
        update();
      },
      base: () => draft.base,
      look: () => draft.look,
      // undefined when the photo is unchanged, null to remove it, or the new photo.
      photoChange: () => (draft.photo === saved.photo ? undefined : draft.photo),
    };
  }

  window.avatarCard = { create };
})();
