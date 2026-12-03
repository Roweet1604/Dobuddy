const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const mascotsDir = path.join(__dirname, '..', 'src/mascots');
const BASES = ['acrobat', 'bolt', 'nova', 'wren', 'theo', 'ohm'];
const PATH = /^M[-\d\s.,MLHVQAZ]+Z$/;

// Runs a mascot file and its mount() with a minimal fake page, recording every pose image it loads.
function load(id) {
  const poses = new Set();
  const record = (url) => { const pose = /_([A-Za-z0-9]+)\.png$/.exec(url)?.[1]; if (pose) poses.add(pose); };
  const element = () => ({ dataset: {}, classList: { add() {}, remove() {} }, append() {}, set src(url) { record(url); } });
  const window = {};
  class Image { set src(url) { record(url); } }
  const code = fs.readFileSync(path.join(mascotsDir, id, 'mascot.js'), 'utf8');
  vm.runInNewContext(code, { window, Image, document: { createElement: element }, setTimeout, clearTimeout, setInterval, clearInterval });
  const mascot = window.mascots[id];
  mascot.mount({ element: element() });
  for (const [, url] of mascot.art.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)) record(url);
  return { mascot, poses: [...poses] };
}

test('every body says where My Avatar\'s face goes, as a closed face shape', () => {
  for (const id of BASES) {
    const { head, art } = load(id).mascot;
    assert.ok(head, `${id} has no head`);
    for (const key of ['x', 'y', 'size']) assert.equal(typeof head[key], 'number', `${id} head.${key}`);
    assert.match(head.hole, PATH, `${id} head.hole`);
    if (head.keep) assert.match(head.keep, PATH, `${id} head.keep`);
    if (!head.frame) {
      // Drawn mascots: the face goes inside a layer of their own art.
      const selector = head.before || head.layer;
      assert.ok(selector && art.includes(`class="${selector.slice(1)}"`), `${id} head names a layer its art does not have`);
    }
  }
});

test('every pose an image body shows has a face place, so the photo never floats', () => {
  for (const id of BASES) {
    const { mascot, poses } = load(id);
    const { head } = mascot;
    if (!head.frame) continue;
    assert.ok(poses.length > 1, `found no poses for ${id}`);
    for (const pose of poses) {
      const spot = pose === head.pose ? head : head.poses?.[pose];
      assert.ok(spot, `${id} shows ${pose}, which has no face place`);
      if (spot.hidden) continue;
      const { move = [] } = spot;
      assert.ok(move.length <= 3 && move.every(Number.isFinite), `${id} ${pose} move`);
      if (spot.hole) assert.match(spot.hole, PATH, `${id} ${pose} hole`);
    }
  }
});

test('Wren hides the face while climbing, when only her back shows', () => {
  const { head } = load('wren').mascot;
  assert.equal(head.poses.climb0.hidden, true);
  assert.equal(head.poses.climb1.hidden, true);
});

test('every body has a Replace head place, and drawn bodies name head parts their art has', () => {
  for (const id of BASES) {
    const { head, art } = load(id).mascot;
    const spot = head.replace;
    assert.ok(spot, `${id} has no head.replace`);
    for (const key of ['x', 'neck', 'size']) assert.equal(typeof spot[key], 'number', `${id} head.replace.${key}`);
    if (head.frame) {
      assert.match(spot.cut, PATH, `${id} head.replace.cut`);
    } else {
      const hidden = spot.hide.split(/[\s>*]+/).find(Boolean);
      assert.ok(art.includes(`class="${hidden.slice(1)}"`), `${id} hides ${spot.hide}, which its art does not have`);
    }
  }
});

test('every pose an image body shows has its head cut out in Replace head, or hides the face', () => {
  for (const id of BASES) {
    const { mascot, poses } = load(id);
    const { head } = mascot;
    if (!head.frame) continue;
    for (const pose of poses) {
      if (head.poses?.[pose]?.hidden) continue;
      const own = head.replace.poses?.[pose];
      const moved = pose === head.pose || head.poses?.[pose]?.move;
      assert.ok(own || moved, `${id} shows ${pose}, which has no Replace head place`);
      if (own) assert.match(own.cut, PATH, `${id} ${pose} cut`);
    }
  }
});
