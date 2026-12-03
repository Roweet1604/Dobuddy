// My Avatar. The user's photo as the face of one of the other mascots, which keeps its own body,
// movement, speech and entrance. Only the face changes.
//
// window.avatarFace.dress(container, baseId, photo, look) fits the face into that mascot's art inside container.
// look.mode 'blend' (the default) fits the face into the costume; 'replace' swaps the whole head for the photo.
// Each mascot's head config says how, in its art's units (SVG units, or pose image pixels):
//   x, y, size  centre and size of the square photo; turn tilts it, in degrees
//   hole        SVG path of the face area. The photo fills all of it, so nothing of the old face shows.
//   keep        image mascots: parts of the art inside the hole that stay on top, like a moustache
//   glass       SVG markup over the photo, inside the hole: a visor's tint, scan lines
//   over        SVG markup over the photo and the art, not clipped: a mask, a hood, a glowing rim
//   chin        [cx, cy, rx, ry] a soft shadow under the face, on the body
//   backing     the colour around the face, where the photo's own background fades out (default: the photo's skin)
//   whole       true shows the whole photo, background and all, as a screen would
// Drawn mascots add { layer?, before? }: the face goes inside that layer, so it moves, nods and spins with it.
// Image mascots add { frame, pose, poses }: the pose image's size, the pose the rest is measured on, and for
// other poses { move: [dx, dy, degrees] } (the head shifted, then turned about x, y), { hidden: true }
// (the face is not seen) or fields of their own. The pose art is drawn again with the hole cut out by a mask,
// so hair, ears and the like stay on top of the photo.
// head.replace is for Replace head: { x, neck, size } the neck point and the head's size at 100%, and
//   drawn mascots  { layer?, hide, upright? }: the head parts to hide, the layer the photo goes in, and
//                  upright to turn it the right way up on a body drawn upside down
//   image mascots  { cut, poses? }: SVG path of the whole head, cut out of each pose. Poses move it with
//                  head.poses' moves, or have a { x, neck, size, cut } of their own.
// The photo is always a 256 x 256 PNG data: URL; anything else, or a photo that fails to load, shows the default face.
(() => {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const BASES = ['acrobat', 'bolt', 'nova', 'wren', 'theo', 'ohm'];
  const STYLES = ['natural', 'soft', 'strong'];
  const PHOTO_URL = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/;
  const POSE = /_([A-Za-z0-9]+)\.png$/;

  // The cartoon look is drawn when the face is drawn, so the saved photo stays as taken and the style
  // can change without cropping again. Canvas filters soften detail and lift contrast and colour,
  // each channel is cut to a few levels, and a last light blur keeps grain from turning into speckles.
  const LOOKS = {
    natural: null,
    soft: { filter: 'blur(1px) contrast(1.12) saturate(1.3)', levels: 10, smooth: 'blur(0.6px)' },
    strong: { filter: 'blur(1.8px) contrast(1.22) saturate(1.4)', levels: 6, smooth: 'blur(0.8px)' },
  };

  const MODES = ['blend', 'replace'];
  const SHAPES = ['circle', 'rounded', 'oval'];
  const BORDERS = ['none', 'white', 'yellow'];

  const validBase = (id) => (BASES.includes(id) ? id : 'acrobat');
  const validStyle = (style) => (STYLES.includes(style) ? style : 'soft');
  const pick = (list, value) => (list.includes(value) ? value : list[0]);
  // How the face is shown. Anything missing or unknown takes its default, so older settings show Blend into costume.
  const validLook = (look = {}) => ({
    style: validStyle(look.style),
    mode: pick(MODES, look.mode),
    shape: pick(SHAPES, look.shape),
    border: pick(BORDERS, look.border),
    size: Number.isInteger(look.size) && look.size >= 90 && look.size <= 140 ? look.size : 100,
  });
  const validPhoto = (photo) => (typeof photo === 'string' && PHOTO_URL.test(photo) ? photo : null);

  let ids = 0;

  function svg(tag, attrs = {}, children = []) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    node.append(...children.filter(Boolean));
    return node;
  }

  function markup(text) {
    const group = svg('g');
    if (text) group.innerHTML = text;
    return group;
  }

  // ---------- The photo's look ----------

  // `${style}:${url}` -> Promise<{ href, tone }>. The editor's live preview makes a new photo every frame,
  // so only the last few are kept.
  const painted = new Map();

  function paint(url, style) {
    const key = `${style}:${url}`;
    if (!painted.has(key)) {
      if (painted.size >= 6) painted.delete(painted.keys().next().value);
      painted.set(key, paintPhoto(url, LOOKS[style]));
    }
    return painted.get(key);
  }

  function paintPhoto(url, look) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (look) ctx.filter = look.filter;
        ctx.drawImage(img, 0, 0);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const tone = skinTone(pixels);
        if (!look) return resolve({ href: url, tone });
        posterize(pixels.data, look.levels);
        ctx.putImageData(pixels, 0, 0);
        const smooth = document.createElement('canvas');
        smooth.width = canvas.width;
        smooth.height = canvas.height;
        const smoothCtx = smooth.getContext('2d');
        smoothCtx.filter = look.smooth;
        smoothCtx.drawImage(canvas, 0, 0);
        return resolve({ href: smooth.toDataURL('image/png'), tone });
      };
      img.src = url;
    });
  }

  function posterize(data, levels) {
    const step = 255 / (levels - 1);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = Math.round(data[i] / step) * step;
      data[i + 1] = Math.round(data[i + 1] / step) * step;
      data[i + 2] = Math.round(data[i + 2] / step) * step;
    }
  }

  // The skin colour, from the cheeks and nose just below the middle of the photo. The median ignores
  // eyes, lips and stray background. It fills the head around the face, so the photo's edge and
  // background fade into skin rather than showing the old head or a wall.
  function skinTone({ data, width, height }) {
    const channels = [[], [], []];
    const cx = width / 2;
    const cy = height * 0.58;
    const radius = Math.min(width, height) * 0.13;
    for (let y = Math.floor(cy - radius); y <= cy + radius; y += 2) {
      for (let x = Math.floor(cx - radius); x <= cx + radius; x += 2) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > radius ** 2 || x < 0 || y < 0 || x >= width || y >= height) continue;
        const i = (y * width + x) * 4;
        if (data[i + 3] < 200) continue;
        for (let c = 0; c < 3; c++) channels[c].push(data[i + c]);
      }
    }
    if (!channels[0].length) return '#e8b48a';
    const [r, g, b] = channels.map((values) => values.sort((p, q) => p - q)[values.length >> 1]);
    return `rgb(${r}, ${g}, ${b})`;
  }

  // ---------- One face ----------

  // A friendly face for when there is no photo, in a 100 x 100 box. Colors come from mascot.css.
  function defaultFace() {
    return svg('g', { class: 'avatar-default' }, [
      svg('rect', { class: 'avatar-skin', x: -20, y: -20, width: 140, height: 140 }),
      svg('circle', { class: 'avatar-cheek', cx: 27, cy: 60, r: 7 }),
      svg('circle', { class: 'avatar-cheek', cx: 73, cy: 60, r: 7 }),
      svg('circle', { class: 'avatar-eye', cx: 35, cy: 44, r: 5.5 }),
      svg('circle', { class: 'avatar-eye', cx: 65, cy: 44, r: 5.5 }),
      svg('path', { class: 'avatar-smile', d: 'M34 64 Q50 78 66 64' }),
    ]);
  }

  // Backing, photo and shading inside the hole, then the costume. Returns { face, over, setPhoto }.
  // Drawn mascots clip to the hole, so the head keeps a clean outline. Image mascots let the backing
  // reach just past the hole, under the art's soft cut edge.
  function buildFace(spot, image) {
    const id = `avatar-${++ids}`;
    const { x, y, size, turn = 0 } = spot;
    const feather = size * 0.025;
    const url = (name) => `url(#${id}-${name})`;

    const defs = svg('defs', {}, [
      svg('filter', { id: `${id}-soft`, x: '-25%', y: '-25%', width: '150%', height: '150%' }, [
        svg('feGaussianBlur', { stdDeviation: feather }),
      ]),
      svg('filter', { id: `${id}-blur`, x: '-50%', y: '-50%', width: '200%', height: '200%' }, [
        svg('feGaussianBlur', { stdDeviation: feather * 1.5 }),
      ]),
      svg('clipPath', { id: `${id}-clip` }, [svg('path', { d: spot.hole })]),
      svg('mask', { id: `${id}-fade` }, [svg('path', { d: spot.hole, fill: '#fff', filter: url('soft') })]),
      // The face stays and the photo's background around it fades out, as an oval a little taller than wide.
      svg('radialGradient', {
        id: `${id}-oval`, cx: 0.5, cy: 0.48, r: 0.5,
        gradientTransform: 'translate(0.5 0.48) scale(1 1.2) translate(-0.5 -0.48)',
      }, [
        svg('stop', { offset: 0.52, 'stop-color': '#fff' }),
        svg('stop', { offset: 0.88, 'stop-color': '#fff', 'stop-opacity': 0 }),
      ]),
      svg('mask', { id: `${id}-face`, maskContentUnits: 'userSpaceOnUse' }, [
        svg('rect', { x: x - size / 2, y: y - size / 2, width: size, height: size, fill: url('oval') }),
      ]),
      // Shadow from the hair or helmet across the top, and under the chin.
      svg('linearGradient', { id: `${id}-shade`, x1: 0, y1: 0, x2: 0, y2: 1 }, [
        svg('stop', { offset: 0, 'stop-color': '#1b1020', 'stop-opacity': 0.34 }),
        svg('stop', { offset: 0.3, 'stop-color': '#1b1020', 'stop-opacity': 0 }),
        svg('stop', { offset: 0.74, 'stop-color': '#1b1020', 'stop-opacity': 0 }),
        svg('stop', { offset: 1, 'stop-color': '#1b1020', 'stop-opacity': 0.3 }),
      ]),
    ]);

    const backing = svg('path', { class: 'avatar-backing', d: spot.hole });
    if (image) backing.setAttribute('stroke-width', feather * 4);
    // Flipped back by CSS when the body turns, so the photo never shows the user mirrored.
    const picture = svg('g', { class: 'avatar-picture' });
    const inside = svg('g', image ? {} : { 'clip-path': url('clip') }, [
      backing,
      svg('g', { mask: url('fade') }, [
        svg('g', { transform: `rotate(${turn} ${x} ${y})` }, [
          spot.whole ? picture : svg('g', { mask: url('face') }, [picture]),
        ]),
      ]),
      svg('path', { d: spot.hole, fill: url('shade') }),
      spot.glass && svg('g', { 'clip-path': url('clip') }, [markup(spot.glass)]),
    ]);
    const chin = spot.chin && svg('ellipse', {
      cx: spot.chin[0], cy: spot.chin[1], rx: spot.chin[2], ry: spot.chin[3],
      fill: '#1b1020', 'fill-opacity': 0.28, filter: url('blur'),
    });

    function setPhoto(photo) {
      const box = { x: x - size / 2, y: y - size / 2, width: size, height: size };
      let content = svg('g', { transform: `translate(${box.x} ${box.y}) scale(${size / 100})` }, [defaultFace()]);
      if (photo) {
        content = svg('image', { href: photo.href, ...box, preserveAspectRatio: 'xMidYMid slice' });
        content.addEventListener('error', () => setPhoto(null), { once: true });
      }
      const tone = spot.backing || photo?.tone;
      backing.classList.toggle('avatar-skin', !tone);
      if (tone) {
        backing.setAttribute('fill', tone);
        backing.setAttribute('stroke', tone);
      }
      picture.replaceChildren(content);
    }

    return {
      face: svg('g', { class: 'avatar-face' }, [defs, chin, inside]),
      over: svg('g', { class: 'avatar-over' }, [markup(spot.over)]),
      setPhoto,
    };
  }

  // ---------- Replace head ----------

  // The photo as a whole head: a plain shape on the neck, no costume. Returns { face, over, setPhoto }.
  // spot is the body's { x, neck, size, upright? }; options are the user's { shape, border, size }.
  function buildHead(spot, { shape, border, size: percent }) {
    const id = `avatar-${++ids}`;
    const size = (spot.size * percent) / 100;
    // The bottom sits a little below the neck point, so the head overlaps the neck and looks attached.
    const overlap = size * 0.07;
    const x = spot.x;
    const y = spot.neck - size / 2 + overlap;
    const outline = () => {
      if (shape === 'rounded') return svg('rect', { x: x - size / 2, y: y - size / 2, width: size, height: size, rx: size * 0.3 });
      if (shape === 'oval') return svg('ellipse', { cx: x, cy: y, rx: size * 0.41, ry: size / 2 });
      return svg('circle', { cx: x, cy: y, r: size / 2 });
    };
    // The saved photo is round, so for the rounded square it is drawn larger to reach the corners.
    const photoSize = shape === 'rounded' ? size * 1.19 : size;

    const backing = outline();
    backing.setAttribute('class', 'avatar-backing');
    const picture = svg('g', { class: 'avatar-picture' });
    const rim = border !== 'none' && outline();
    if (rim) {
      rim.setAttribute('class', `avatar-border avatar-border-${border}`);
      rim.setAttribute('stroke-width', size * 0.05);
    }
    const face = svg('g', { class: 'avatar-face avatar-head' }, [
      svg('defs', {}, [
        svg('clipPath', { id: `${id}-clip` }, [outline()]),
        svg('filter', { id: `${id}-blur`, x: '-50%', y: '-100%', width: '200%', height: '300%' }, [
          svg('feGaussianBlur', { stdDeviation: size * 0.04 }),
        ]),
      ]),
      // A soft shadow where the head meets the body.
      svg('ellipse', {
        cx: x, cy: spot.neck + overlap * 0.4, rx: size * 0.3, ry: size * 0.07,
        fill: '#1b1020', 'fill-opacity': 0.35, filter: `url(#${id}-blur)`,
      }),
      svg('g', spot.upright ? { transform: `rotate(180 ${x} ${y})` } : {}, [
        svg('g', { 'clip-path': `url(#${id}-clip)` }, [backing, picture]),
        rim,
      ]),
    ]);

    function setPhoto(photo) {
      const box = { x: x - photoSize / 2, y: y - photoSize / 2, width: photoSize, height: photoSize };
      let content = svg('g', { transform: `translate(${box.x} ${box.y}) scale(${photoSize / 100})` }, [defaultFace()]);
      if (photo) {
        content = svg('image', { href: photo.href, ...box, preserveAspectRatio: 'xMidYMid slice' });
        content.addEventListener('error', () => setPhoto(null), { once: true });
      }
      backing.classList.toggle('avatar-skin', !photo);
      if (photo) backing.setAttribute('fill', photo.tone);
      picture.replaceChildren(content);
    }

    return { face, over: svg('g'), setPhoto };
  }

  // ---------- Fitting it to a mascot ----------

  // Every face of one dressed mascot, so a new photo reaches the faces of poses not shown yet.
  function faceSet() {
    const faces = [];
    let current = null;
    return {
      add(face) {
        faces.push(face);
        face.setPhoto(current);
      },
      set(photo) {
        current = photo;
        for (const face of faces) face.setPhoto(photo);
      },
    };
  }

  function dressDrawn(container, head, faces) {
    const art = container.querySelector('svg');
    const { face, over, setPhoto } = buildFace(head, false);
    faces.add({ setPhoto });
    const holder = svg('g', { class: 'avatar-holder' }, [face, over]);
    const before = head.before && art.querySelector(head.before);
    if (before) before.before(holder);
    else (head.layer ? art.querySelector(head.layer) : art).append(holder);
  }

  // Replace head on a drawn mascot: its head parts are hidden and the photo goes in the layer that moves.
  function dressDrawnHead(container, head, faces, options) {
    const art = container.querySelector('svg');
    const spot = head.replace;
    for (const part of art.querySelectorAll(spot.hide)) part.setAttribute('display', 'none');
    const { face, setPhoto } = buildHead(spot, options);
    faces.add({ setPhoto });
    (spot.layer ? art.querySelector(spot.layer) : art).append(face);
  }

  // A point moved like the head: shifted, then turned about the head's centre.
  function movePoint([px, py], [dx = 0, dy = 0, turn = 0], [cx, cy]) {
    const a = (turn * Math.PI) / 180;
    const x = px + dx - cx;
    const y = py + dy - cy;
    return [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)];
  }

  // How each pose of an image mascot is fitted, or null when the pose hides the face:
  // { key, build, cut, cutTransform, soft, place }. The pose art is masked by the cut paths (black cuts,
  // white keeps) and the face from build() goes on top, moved by place. Poses with the same key share one face.
  function blendFit(head) {
    return (name) => {
      const spot = { ...head, ...head.poses?.[name] };
      if (spot.hidden) return null;
      const [dx = 0, dy = 0, turn = 0] = spot.move || [];
      const transform = `rotate(${turn} ${head.x} ${head.y}) translate(${dx} ${dy})`;
      return {
        key: JSON.stringify([spot.hole, spot.x, spot.y, spot.size, spot.turn, spot.glass, spot.over, spot.backing, spot.whole]),
        build: () => buildFace(spot, true),
        cut: [svg('path', { d: spot.hole, fill: '#000' }), spot.keep && svg('path', { d: spot.keep, fill: '#fff' })],
        cutTransform: transform,
        soft: spot.size * 0.02,
        place: transform,
      };
    };
  }

  // Replace head: the whole head is cut out sharply, so none of it is left at the edge, and the photo
  // sits upright on the moved neck point.
  function headFit(head, options) {
    return (name) => {
      if (head.poses?.[name]?.hidden) return null;
      const own = head.replace.poses?.[name];
      const spot = { ...head.replace, ...own };
      const move = own ? [] : head.poses?.[name]?.move || [];
      const [dx = 0, dy = 0, turn = 0] = move;
      const [x, y] = movePoint([spot.x, spot.neck], move, [head.x, head.y]);
      return {
        key: JSON.stringify([spot.x, spot.neck, spot.size]),
        build: () => buildHead(spot, options),
        // The stroke takes the outline's soft edge pixels with it.
        cut: [svg('path', { d: spot.cut, fill: '#000', stroke: '#000', 'stroke-width': 6, 'stroke-linejoin': 'round' })],
        cutTransform: `rotate(${turn} ${head.x} ${head.y}) translate(${dx} ${dy})`,
        soft: 0,
        place: `translate(${x - spot.x} ${y - spot.neck})`,
      };
    };
  }

  // The pose image stays in place, unseen, so the mascot's own code and CSS keep moving and turning it.
  // A layer of the same size draws each pose with its face. Every pose gets its own image, made once,
  // so changing pose never waits for an image to load.
  function dressImage(container, head, faces, fit) {
    const img = container.querySelector('img');
    const rig = document.createElement('span');
    rig.className = 'avatar-rig';
    img.replaceWith(rig);
    img.classList.add('avatar-source');
    const [width, height] = head.frame;
    const defs = svg('defs');
    const back = svg('g');
    const art = svg('g');
    const front = svg('g');
    const layer = svg('svg', {
      class: 'avatar-layer', viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: 'none', 'aria-hidden': 'true',
    }, [defs, back, art, front]);
    rig.append(img, layer);

    const shapes = new Map(); // one face for each key
    const poses = new Map(); // pose name -> { image, shape, transform }
    let shown = null;

    function shapeFor({ key, build }) {
      if (!shapes.has(key)) {
        const shape = build();
        shape.face.setAttribute('display', 'none');
        shape.over.setAttribute('display', 'none');
        back.append(shape.face);
        front.append(shape.over);
        faces.add(shape);
        shapes.set(key, shape);
      }
      return shapes.get(key);
    }

    function addPose(name) {
      const href = (img.getAttribute('src') || '').replace(POSE, `_${name}.png`);
      const image = svg('image', { href, width, height, preserveAspectRatio: 'none', display: 'none' });
      art.append(image);
      const spot = fit(name);
      if (!spot) return poses.set(name, { image });

      const id = `avatar-${++ids}`;
      const cut = svg('g', { transform: spot.cutTransform }, spot.cut);
      if (spot.soft) {
        defs.append(svg('filter', { id: `${id}-soft`, x: '-25%', y: '-25%', width: '150%', height: '150%' }, [
          svg('feGaussianBlur', { stdDeviation: spot.soft }),
        ]));
        cut.setAttribute('filter', `url(#${id}-soft)`);
      }
      defs.append(svg('mask', { id, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width, height }, [
        svg('rect', { width, height, fill: '#fff' }),
        cut,
      ]));
      image.setAttribute('mask', `url(#${id})`);
      return poses.set(name, { image, shape: shapeFor(spot), transform: spot.place });
    }

    function show() {
      const name = POSE.exec(img.getAttribute('src') || '')?.[1];
      if (!name || name === shown) return;
      if (!poses.has(name)) addPose(name);
      const previous = poses.get(shown);
      if (previous) {
        previous.image.setAttribute('display', 'none');
        previous.shape?.face.setAttribute('display', 'none');
        previous.shape?.over.setAttribute('display', 'none');
      }
      const next = poses.get(name);
      next.image.setAttribute('display', 'inline');
      // A pose that hides the face hides the photo with it.
      if (next.shape) {
        for (const part of [next.shape.face, next.shape.over]) {
          part.setAttribute('transform', next.transform);
          part.setAttribute('display', 'inline');
        }
      }
      shown = name;
    }

    for (const name of [head.pose, ...Object.keys(head.poses || {})]) {
      if (!poses.has(name)) addPose(name);
    }
    show();
    new MutationObserver(show).observe(img, { attributes: true, attributeFilter: ['src'] });
  }

  // Returns { setPhoto } so a live preview can change the photo without redrawing the body.
  // look is { style, mode, shape, border, size }; anything missing or unknown takes its default.
  function dress(container, baseId, photo, look) {
    const { head } = window.mascots[validBase(baseId)];
    const { style, mode, ...options } = validLook(look);
    const faces = faceSet();
    if (mode === 'replace') {
      if (head.frame) dressImage(container, head, faces, headFit(head, options));
      else dressDrawnHead(container, head, faces, options);
    } else if (head.frame) {
      dressImage(container, head, faces, blendFit(head));
    } else {
      dressDrawn(container, head, faces);
    }

    // A photo still being painted when the next arrives is dropped, so the last one always wins.
    let latest = 0;
    const setPhoto = (next) => {
      const url = validPhoto(next);
      const mine = ++latest;
      if (!url) return faces.set(null);
      return paint(url, style).then(
        (painted) => { if (mine === latest) faces.set(painted); },
        () => { if (mine === latest) faces.set(null); },
      );
    };
    setPhoto(photo);
    return { setPhoto };
  }

  window.avatarFace = { dress, validBase, validLook, validPhoto, BASES };

  // For reminders. configure() is called with the saved or previewed choice before mount().
  let config = { base: 'acrobat', photo: null, look: validLook() };
  const baseMascot = () => window.mascots[config.base];

  window.mascots = window.mascots || {};
  window.mascots.avatar = {
    name: 'My Avatar',
    personality: 'Your face on the body you choose. Moves and talks like that mascot.',
    get line() { return baseMascot()?.line ?? ''; },
    // The main window draws this card itself.
    art: '',

    configure({ base, photo, ...look } = {}) {
      config = { base: validBase(base), photo: validPhoto(photo), look: validLook(look) };
      return config;
    },

    baseId: () => config.base,

    mount(stage) {
      if (!baseMascot()) return;
      baseMascot().mount(stage);
      dress(stage.element, config.base, config.photo, config.look);
    },

    onEvent(name, payload, stage) {
      baseMascot()?.onEvent(name, payload, stage);
    },
  };
})();
