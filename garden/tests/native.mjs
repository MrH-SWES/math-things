// Model and direct-action checks for the native Ten Frame and Rekenrek, with no
// browser. The real tool modules run against the vendored Three.js, a stub shadow
// DOM and a real perspective camera. Pointer events go through the same ray and
// plane math the Garden uses: each tap is aimed at a *projected* screen point.
//   node garden/tests/native.mjs
import { strict as assert } from 'node:assert';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
register(
  'data:text/javascript,' +
    encodeURIComponent(`
let vendor;
export function initialize(d) { vendor = d.vendor; }
export async function resolve(spec, context, next) {
  if (spec === 'three') return { url: vendor + 'build/three.module.min.js', shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: vendor + 'examples/jsm/' + spec.slice(13), shortCircuit: true };
  return next(spec, context);
}`),
  { parentURL: import.meta.url, data: { vendor: pathToFileURL(root + 'vendor/').href } },
);
const THREE = await import('three');
const V3 = THREE.Vector3;

globalThis.matchMedia = () => ({ matches: true }); // reduced motion: every change lands at once
globalThis.performance ??= { now: () => Date.now() };

// ── a stub shadow DOM, enough for the tools' controls ──
class El {
  constructor(id, html) {
    this.id = id;
    this.attrs = {};
    this.classes = new Set(((html.match(new RegExp(`id="${id}"[^>]*`)) || [''])[0].match(/class="([^"]*)"/) || [, ''])[1].split(/\s+/).filter(Boolean));
    this.dataset = {};
    const color = (html.match(new RegExp(`id="${id}"[^>]*data-color="(\\w+)"`)) || [])[1];
    if (color) this.dataset.color = color;
    this.listeners = {};
    this.hidden = new RegExp(`id="${id}"[^>]*\\bhidden\\b`).test(html);
    this.disabled = false;
    this.innerHTML = '';
    this.textContent = '';
    this.title = '';
    this.classList = {
      toggle: (c, on = !this.classes.has(c)) => (on ? this.classes.add(c) : this.classes.delete(c), on),
      contains: (c) => this.classes.has(c),
    };
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  getAttribute(k) {
    return this.attrs[k];
  }
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  click() {
    if (this.disabled) return;
    (this.listeners.click || []).forEach((fn) => fn({ target: this, currentTarget: this }));
  }
}
// Left-to-right pixels per local unit, from the camera's view of a tool at the origin.
function stage(id, width = 1000, height = 1000) {
  const group = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(35, width / height, 0.05, 6000);
  // The room's own heading: a raised oblique view from the front left.
  const home = new V3(-0.4045, -0.7006, 0.5878).normalize();
  const events = {};
  const els = new Map();
  let html = '';
  const ctx = {
    group,
    camera,
    MAX_ANISO: 1,
    canvas: { style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width, height }) },
    on: (type, fn) => (events[type] ??= []).push(fn),
    requestRender() {},
    controls(markup) {
      html = markup;
      return {
        host: {},
        getElementById: (i) => (els.has(i) ? els.get(i) : (els.set(i, new El(i, html)), els.get(i))),
      };
    },
    localRay(caster, ndc) {
      caster.setFromCamera(ndc, camera);
      caster.ray.applyMatrix4(group.matrixWorld.clone().invert());
    },
  };
  return { ctx, group, camera, events, el: (i) => ctx.controls && els.get(i), els, home, width, height };
}
async function load(id, opts = {}) {
  const s = stage(id);
  const { mount } = await import(pathToFileURL(root + 'tools/' + id + '.js').href);
  const api = mount(s.ctx);
  // Aim at the middle of the tool from the room's usual angle, the way the Garden frames a tool.
  const aim = () => {
    const c = api.bounds().getCenter(new V3());
    s.camera.position.copy(s.home).multiplyScalar(opts.distance ?? 40).add(c);
    s.camera.lookAt(c);
    s.camera.updateMatrixWorld(true);
    s.camera.updateProjectionMatrix();
    s.group.updateMatrixWorld(true);
  };
  aim();
  const fire = (type, e) => (s.events[type] || []).forEach((fn) => fn({ pointerId: 1, pointerType: 'mouse', preventDefault() {}, ...e }));
  const screen = (p) => {
    const v = p.clone().applyMatrix4(s.group.matrixWorld).project(s.camera);
    return { x: ((v.x + 1) / 2) * s.width, y: ((1 - v.y) / 2) * s.height };
  };
  const at = (p) => screen(p instanceof V3 ? p : new V3(...p));
  const tap = (p) => {
    const { x, y } = at(p);
    fire('pointerdown', { clientX: x, clientY: y });
    fire('pointerup', { clientX: x, clientY: y });
  };
  const drag = (a, b, steps = 6) => {
    const A = at(a),
      B = at(b);
    fire('pointerdown', { clientX: A.x, clientY: A.y });
    for (let i = 1; i <= steps; i++)
      fire('pointermove', { clientX: A.x + ((B.x - A.x) * i) / steps, clientY: A.y + ((B.y - A.y) * i) / steps });
    fire('pointerup', { clientX: B.x, clientY: B.y });
  };
  const press = (id) => s.els.get(id)?.click();
  return { ...s, api, aim, fire, at, tap, drag, press, save: () => structuredClone(api.save()), ctx: s.ctx };
}

let failures = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log('PASS', name);
  } catch (e) {
    failures++;
    console.log('FAIL', name, String(e.stack || e).slice(0, 700));
  }
}
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (±${tol})`);
const only = process.argv.slice(2);
const want = (suite) => !only.length || only.includes(suite);

// ───────────────────────── TEN FRAME ─────────────────────────
if (want('ten-frame')) {
  const { LAYOUTS } = await import(pathToFileURL(root + 'tools/ten-frame.js').href);
  const spot = (t, i) => t.api.targets()[i];
  const { DISK_RADIUS, DISK_DEPTH, WELL_RADIUS } = await import('../units.js');
  const pitch = 2 * WELL_RADIUS + 0.17;

  await check('ten-frame: source layouts and an empty start', async () => {
    assert.deepEqual(LAYOUTS, [[10, 10], [5], [10]]);
    const t = await load('ten-frame');
    const s = t.save();
    assert.deepEqual([s.layout, s.color, s.record, s.red, s.teal, s.total], [0, 'red', false, 0, 0, 0]);
    assert.equal(s.spots.length, 20);
    assert.ok(s.spots.every((c) => c === null));
    assert.equal(Object.keys(t.api.targets()).length, 20);
  });

  await check('ten-frame: structure is rows of five, frames of ten, in order', async () => {
    const t = await load('ten-frame');
    const c = t.api.targets();
    for (let i = 0; i < 20; i++) {
      const f = Math.floor(i / 10),
        k = i % 10;
      near(c[i].x - c[f * 10].x, (k % 5) * pitch, 1e-9, 'column pitch ' + i);
      near(c[f * 10].y - c[i].y, Math.floor(k / 5) * pitch, 1e-9, 'row pitch ' + i);
    }
    assert.ok(c[10].y < c[9].y - 0.5, 'second frame sits clear of the first');
  });

  await check('ten-frame: a tap on an empty spot places the chosen colour, a tap on a counter removes it', async () => {
    const t = await load('ten-frame');
    t.tap(spot(t, 0));
    assert.deepEqual([t.save().spots[0], t.save().total], ['red', 1]);
    t.press('tealBtn');
    assert.equal(t.save().color, 'teal');
    assert.equal(t.els.get('tealBtn').getAttribute('aria-pressed'), 'true');
    assert.equal(t.els.get('redBtn').getAttribute('aria-pressed'), 'false');
    t.tap(spot(t, 7));
    t.tap(spot(t, 12));
    let s = t.save();
    assert.deepEqual([s.red, s.teal, s.total, s.spots[0], s.spots[7], s.spots[12]], [1, 2, 3, 'red', 'teal', 'teal']);
    t.tap(spot(t, 7)); // pluck, whatever colour is chosen
    s = t.save();
    assert.deepEqual([s.spots[7], s.red, s.teal, s.total], [null, 1, 1, 2]);
    t.press('redBtn');
    t.tap(spot(t, 12)); // an occupied spot is never overwritten by the other colour
    assert.deepEqual([t.save().spots[12], t.save().total], [null, 1]);
  });

  await check('ten-frame: the numbers are optional and read the board', async () => {
    const t = await load('ten-frame');
    const rec = () => t.els.get('recExpr');
    const box = () => t.els.get('record');
    assert.equal(box().hidden, true);
    t.press('recordBtn');
    assert.equal(box().hidden, false);
    assert.equal(t.els.get('recordBtn').getAttribute('aria-pressed'), 'true');
    assert.equal(t.save().record, true);
    assert.equal(rec().textContent, '0');
    t.tap(spot(t, 0));
    t.tap(spot(t, 1));
    t.tap(spot(t, 2));
    assert.match(rec().innerHTML, /^<span class="r">3<\/span>$/);
    t.press('tealBtn');
    t.tap(spot(t, 3));
    t.tap(spot(t, 4));
    const text = rec().innerHTML.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
    assert.equal(text, '3 + 2 = 5');
    t.press('recordBtn');
    assert.equal(box().hidden, true);
    assert.equal(t.save().total, 5, 'hiding the numbers changed the math');
    assert.match(t.els.get('live').textContent, /3 red, 2 teal, 5 in all/);
  });

  await check('ten-frame: changing frames keeps counters in order and only to a size that holds them', async () => {
    const t = await load('ten-frame');
    t.press('redBtn');
    for (const i of [2, 5, 11]) t.tap(spot(t, i));
    t.press('tealBtn');
    for (const i of [8, 15]) t.tap(spot(t, i));
    const before = t.save();
    assert.equal(before.total, 5);
    const order = before.spots.filter(Boolean);
    t.press('framesBtn'); // two ten-frames → one five-frame (holds 5)
    let s = t.save();
    assert.equal(s.layout, 1);
    assert.equal(s.spots.length, 5);
    assert.deepEqual(s.spots, order, 'counters fill the new frame in order');
    assert.equal(Object.keys(t.api.targets()).length, 5);
    t.tap(spot(t, 0));
    assert.equal(t.save().total, 4, 'the new frame is live');
    t.press('redBtn'); // spot 0 held red
    t.tap(spot(t, 0));
    t.press('framesBtn'); // → one ten-frame
    s = t.save();
    assert.equal(s.layout, 2);
    assert.deepEqual(s.spots.slice(0, 5), order);
    t.press('framesBtn'); // → two ten-frames again
    assert.equal(t.save().layout, 0);
    // Seven counters don't fit a five-frame: the button skips to the ten-frame.
    t.press('redBtn');
    for (const i of [0, 1]) t.tap(spot(t, i + 12)); // a vacant spot or two
    assert.equal(t.save().total, 7);
    t.press('framesBtn');
    assert.equal(t.save().layout, 2, 'skipped the five-frame');
    assert.equal(t.save().total, 7);
    // Eleven or more fit nowhere else: the button is unavailable and nothing moves.
    t.press('framesBtn'); // → layout 0
    for (let i = 0; i < 20 && t.save().total < 11; i++) if (!t.save().spots[i]) t.tap(spot(t, i));
    assert.ok(t.save().total >= 11);
    const full = t.save();
    assert.equal(t.els.get('framesBtn').disabled, true);
    t.press('framesBtn');
    assert.deepEqual(t.save(), full);
  });

  await check('ten-frame: clear takes every counter off and leaves the choices alone', async () => {
    const t = await load('ten-frame');
    t.press('recordBtn');
    t.press('tealBtn');
    for (let i = 0; i < 12; i++) t.tap(spot(t, i));
    assert.equal(t.save().total, 12);
    t.press('framesBtn');
    assert.equal(t.save().layout, 0, 'twelve fit no smaller frame');
    t.press('clearBtn');
    const s = t.save();
    assert.deepEqual([s.total, s.layout, s.color, s.record], [0, 0, 'teal', true]);
    assert.ok(s.spots.every((c) => c === null));
    assert.equal(t.group.children[1].children.length, 0, 'no counter meshes linger');
  });

  await check('ten-frame: disks are actual whole-unit solids in matching wells', async () => {
    const t = await load('ten-frame');
    t.tap(spot(t, 0));
    t.tap(spot(t, 1));
    const coins = t.group.children[1].children;
    assert.equal(coins.length, 2);
    for (const m of coins) {
      m.geometry.computeBoundingBox();
      const size = m.geometry.boundingBox.getSize(new V3());
      near(size.x, 2 * DISK_RADIUS, 1e-6, 'counter width');
      near(size.y, 2 * DISK_RADIUS, 1e-6, 'counter length');
      near(size.z, DISK_DEPTH, 1e-6, 'counter thickness');
      const verts = m.geometry.attributes.position;
      let volume = 0;
      for (let i = 0; i < verts.count; i += 3) {
        const a = new V3().fromBufferAttribute(verts, i);
        const b = new V3().fromBufferAttribute(verts, i + 1);
        const c = new V3().fromBufferAttribute(verts, i + 2);
        volume += a.dot(b.cross(c)) / 6;
      }
      near(Math.abs(volume), 1, 1e-6, 'volume of the rendered disk');
    }
    near(coins[1].position.x - coins[0].position.x, pitch, 1e-9, 'counter pitch');
    assert.equal(coins[0].scale.x, 1);
  });

  await check('ten-frame: touches near but off the frame do nothing; the frame can be anywhere in the view', async () => {
    const t = await load('ten-frame');
    t.tap([-6, 4, 0]);
    t.tap([20, -20, 0]);
    assert.equal(t.save().total, 0);
    assert.equal(t.api.directTap(t.at(spot(t, 3)).x, t.at(spot(t, 3)).y), true);
    const far = t.at(new V3(-6, 4, 0));
    assert.equal(t.api.directTap(far.x, far.y), false);
    // Move the whole tool, as the room's move/rotate surface would. Spots still answer.
    t.group.position.set(7, -3, 0);
    t.group.rotation.z = 0.9;
    t.group.updateMatrixWorld(true);
    t.tap(spot(t, 13));
    assert.equal(t.save().spots[13], 'red');
  });

  await check('ten-frame: a swipe fills the seats it crosses, and from a counter it clears them', async () => {
    const t = await load('ten-frame');
    t.drag(spot(t, 0), spot(t, 4), 30);
    assert.deepEqual(t.save().spots.slice(0, 6), ['red', 'red', 'red', 'red', 'red', null]);
    t.drag(spot(t, 1), spot(t, 3), 30);
    assert.deepEqual(t.save().spots.slice(0, 5), ['red', null, null, null, 'red']);
    // a second finger takes the pair for the room: the swipe is put back
    const a = t.at(spot(t, 5)), b = t.at(spot(t, 7));
    t.fire('pointerdown', { clientX: a.x, clientY: a.y });
    t.fire('pointermove', { clientX: b.x, clientY: b.y });
    t.fire('pointercancel', {});
    assert.equal(t.save().total, 2);
  });

  await check('ten-frame: a second finger or a cancel is not a tap', async () => {
    const t = await load('ten-frame');
    const { x, y } = t.at(spot(t, 4));
    t.fire('pointerdown', { clientX: x, clientY: y });
    t.fire('pointercancel', {});
    t.fire('pointerup', { clientX: x, clientY: y });
    assert.equal(t.save().total, 0);
    t.fire('pointerdown', { clientX: x, clientY: y, pointerId: 1 });
    t.fire('pointerdown', { clientX: x + 30, clientY: y, pointerId: 2 });
    t.fire('pointerup', { clientX: x, clientY: y, pointerId: 1 });
    assert.equal(t.save().total, 0);
  });

  await check('ten-frame: keys + and − work without a pointer', async () => {
    const t = await load('ten-frame');
    t.fire('keydown', { key: '+' });
    t.fire('keydown', { key: '+' });
    t.press('tealBtn');
    t.fire('keydown', { key: '+' });
    assert.deepEqual(t.save().spots.slice(0, 4), ['red', 'red', 'teal', null]);
    t.fire('keydown', { key: '-' });
    assert.deepEqual(t.save().spots.slice(0, 3), ['red', 'red', null]);
  });

  await check('ten-frame: park and recall keeps the math (the saved model round-trips)', async () => {
    const t = await load('ten-frame');
    t.press('recordBtn');
    for (const i of [0, 4, 9]) t.tap(spot(t, i));
    t.press('beadBtn');
    for (const i of [10, 19]) t.tap(spot(t, i));
    t.press('framesBtn');
    const s = t.save();
    assert.deepEqual(structuredClone(s), s);
    t.api.leave();
    assert.deepEqual(t.save(), s, 'leaving changed the math');
  });
}

// ───────────────────────── REKENREK ─────────────────────────
if (want('rekenrek')) {
  const bead = (t, r, i) => t.api.targets()[r + '.' + i];
  const settle = (t) => t.api.tick(0, 0.016);
  const beadsOf = (t, r) => t.group.children[1].children[r].children.slice(3); // after the rod and two end caps
  const hex = (m) => m.material.color.getHex();
  const sample = await load('rekenrek');
  const beadGeometry = beadsOf(sample, 0)[0].geometry;
  beadGeometry.computeBoundingBox();
  // The actual rendered sphere compensates for faceting. Use its measured
  // radius for spacing tests and independently integrate its volume below.
  const RAD = beadGeometry.parameters.radius,
    BP = 2 * RAD + 0.04, // bead pitch along a rod
    ROW = 2 * RAD + 0.3; // rod pitch
  const rest = (i, n) => (i + 0.5) * BP + (i < n ? 0 : 4 * BP);
  const shift = (p, dx) => p.clone().add(new V3(dx, 0, 0));

  await check('rekenrek: starts as the source does: two rows, every bead on the right, shade off', async () => {
    const t = await load('rekenrek');
    const s = t.save();
    assert.deepEqual([s.rows, s.left, s.total, s.shade.on], [2, [0, 0], 0, false]);
    settle(t);
    assert.equal(Object.keys(t.api.targets()).length, 20);
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 10; i++) near(bead(t, r, i).x, rest(i, 0), 1e-9, `rest x of ${r}.${i}`);
    assert.equal(t.els.get('shadeBtn').getAttribute('aria-pressed'), 'false');
    assert.equal(t.els.get('removeRowBtn').disabled, false);
  });

  await check('rekenrek: two colours in fives, swapped from the sixth row', async () => {
    const t = await load('rekenrek');
    for (let i = 0; i < 8; i++) t.press('addRowBtn');
    assert.equal(t.save().rows, 10);
    const RED = 0xdc143c,
      WHITE = 0xf5f5f7;
    for (let r = 0; r < 10; r++) {
      const first = r < 5 ? RED : WHITE,
        second = r < 5 ? WHITE : RED;
      assert.deepEqual(beadsOf(t, r).map(hex), [...Array(5).fill(first), ...Array(5).fill(second)], 'row ' + (r + 1));
    }
  });

  await check('rekenrek: every bead is a whole sphere of volume 1, and nothing touches', async () => {
    const t = await load('rekenrek');
    for (let i = 0; i < 8; i++) t.press('addRowBtn');
    settle(t);
    // Independent measurements from the vertex data: extent, and volume by the divergence theorem.
    const volume = (g) => {
      const p = g.attributes.position, ix = g.index;
      const v = (k) => new V3().fromBufferAttribute(p, k);
      let sum = 0;
      for (let k = 0; k < ix.count; k += 3) sum += v(ix.getX(k)).dot(v(ix.getX(k + 1)).cross(v(ix.getX(k + 2)))) / 6;
      return sum;
    };
    const geos = new Set();
    for (let r = 0; r < 10; r++)
      for (const m of beadsOf(t, r)) {
        assert.deepEqual(m.scale.toArray(), [1, 1, 1], 'no per-bead scale');
        geos.add(m.geometry);
      }
    assert.equal(geos.size, 1, 'one shared bead shape');
    const g = [...geos][0];
    g.computeBoundingBox();
    const size = g.boundingBox.getSize(new V3());
    for (const k of ['x', 'y', 'z']) near(size[k], 2 * RAD, 1e-6, 'diameter ' + k);
    near(volume(g), 1, 1e-6, 'rendered volume of the compensated bead');
    const all = Object.entries(t.api.targets());
    assert.equal(all.length, 100);
    let least = Infinity;
    for (const [, a] of all) for (const [, b] of all) if (a !== b) least = Math.min(least, a.distanceTo(b));
    assert.ok(least >= 2 * RAD + 0.03, 'closest two beads are ' + least + ' apart');
    near(bead(t, 0, 1).x - bead(t, 0, 0).x, BP, 1e-9, 'bead pitch');
    near(bead(t, 0, 0).y - bead(t, 1, 0).y, ROW, 1e-9, 'row pitch');
    assert.ok(ROW - 2 * RAD >= 0.25, 'rods clear each other by more than a bead diameter');
    const box = t.api.bounds();
    for (const [, c] of all) {
      assert.ok(c.x - RAD >= box.min.x && c.x + RAD <= box.max.x && c.y - RAD >= box.min.y && c.y + RAD <= box.max.y, 'bead inside bounds');
      assert.ok(c.z - RAD >= box.min.z && c.z + RAD <= box.max.z);
    }
  });

  await check('rekenrek: a tap moves a contiguous group, as the source does', async () => {
    const t = await load('rekenrek');
    const left = () => t.save().left[0];
    t.tap(bead(t, 0, 3)); // right side: bead 3 and everything to its left come over
    assert.equal(left(), 4);
    settle(t);
    t.tap(bead(t, 0, 1)); // left side: bead 1 and everything to its right go over
    assert.equal(left(), 1);
    settle(t);
    t.tap(bead(t, 0, 0));
    assert.equal(left(), 0);
    settle(t);
    t.tap(bead(t, 0, 9));
    assert.equal(left(), 10);
    settle(t);
    t.tap(bead(t, 0, 9)); // the last bead on the left goes back alone
    assert.equal(left(), 9);
    settle(t);
    t.tap(bead(t, 1, 6)); // rows are independent
    assert.deepEqual(t.save().left, [9, 7]);
    assert.equal(t.save().total, 16);
    settle(t);
    for (let i = 0; i < 10; i++) near(bead(t, 1, i).x, rest(i, 7), 1e-9, 'bead ' + i);
    assert.match(t.els.get('live').textContent, /Row 2: 7 on the left/);
  });

  await check('rekenrek: dragging carries the group and lets go with the pointer', async () => {
    const t = await load('rekenrek');
    t.tap(bead(t, 0, 4));
    settle(t);
    assert.equal(t.save().left[0], 5);
    // Take bead 2 (left side) and pull it 1.5 units to the right: beads 2..4 follow it.
    const A = t.at(bead(t, 0, 2)),
      B = t.at(shift(bead(t, 0, 2), 1.5));
    t.fire('pointerdown', { clientX: A.x, clientY: A.y });
    for (let i = 1; i <= 4; i++) t.fire('pointermove', { clientX: A.x + ((B.x - A.x) * i) / 4, clientY: A.y + ((B.y - A.y) * i) / 4 });
    settle(t);
    for (const i of [2, 3, 4]) near(bead(t, 0, i).x, rest(i, 5) + 1.5, 0.05, 'held bead ' + i);
    for (const i of [0, 1]) near(bead(t, 0, i).x, rest(i, 5), 1e-9, 'untouched bead ' + i);
    for (const i of [5, 9]) near(bead(t, 0, i).x, rest(i, 5), 1e-9, 'bead on the other side ' + i);
    assert.equal(t.save().left[0], 5, 'the model waits for the release');
    t.fire('pointerup', { clientX: B.x, clientY: B.y });
    assert.equal(t.save().left[0], 2);
    settle(t);
    for (const i of [2, 3, 4]) near(bead(t, 0, i).x, rest(i, 2), 1e-9, 'landed ' + i);
    // Bring bead 6 (right side) back over to the left: beads 2..6 join.
    t.drag(bead(t, 0, 6), shift(bead(t, 0, 6), -3));
    assert.equal(t.save().left[0], 7);
    settle(t);
    // A short drag means nothing. So does dragging a bead the wrong way.
    t.drag(bead(t, 0, 3), shift(bead(t, 0, 3), 0.3));
    assert.equal(t.save().left[0], 7);
    t.drag(bead(t, 0, 3), shift(bead(t, 0, 3), -2));
    assert.equal(t.save().left[0], 7);
    t.drag(bead(t, 0, 8), shift(bead(t, 0, 8), 2));
    assert.equal(t.save().left[0], 7);
    settle(t);
    for (let i = 0; i < 10; i++) near(bead(t, 0, i).x, rest(i, 7), 1e-9, 'resting ' + i);
    // A cancelled drag puts everything back.
    const c = t.at(bead(t, 0, 1));
    t.fire('pointerdown', { clientX: c.x, clientY: c.y });
    t.fire('pointermove', { clientX: c.x + 80, clientY: c.y });
    t.fire('pointercancel', {});
    settle(t);
    assert.equal(t.save().left[0], 7);
    near(bead(t, 0, 1).x, rest(1, 7), 1e-9, 'cancelled drag');
  });

  await check('rekenrek: any run of taps and drags leaves each row a left group and a right group', async () => {
    const t = await load('rekenrek');
    for (let i = 0; i < 4; i++) t.press('addRowBtn');
    let seed = 7;
    const rnd = (n) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n);
    for (let k = 0; k < 80; k++) {
      settle(t);
      const r = rnd(t.save().rows),
        b = rnd(10);
      if (rnd(2)) t.tap(bead(t, r, b));
      else t.drag(bead(t, r, b), shift(bead(t, r, b), (rnd(9) - 4) * 1.1));
      const s = t.save();
      assert.ok(s.left.every((n) => Number.isInteger(n) && n >= 0 && n <= 10));
      assert.equal(s.total, s.left.reduce((a, b) => a + b, 0));
    }
    settle(t);
    const s = t.save();
    for (let r = 0; r < s.rows; r++)
      for (let i = 0; i < 10; i++) near(bead(t, r, i).x, rest(i, s.left[r]), 1e-9, `bead ${r}.${i}`);
  });

  await check('rekenrek: rows add and remove between one and ten; reset clears every row', async () => {
    const t = await load('rekenrek');
    const h0 = t.api.bounds().getSize(new V3()).y;
    t.tap(bead(t, 1, 3));
    for (let i = 0; i < 8; i++) t.press('addRowBtn');
    assert.equal(t.save().rows, 10);
    assert.equal(t.els.get('addRowBtn').disabled, true);
    t.press('addRowBtn');
    assert.equal(t.save().rows, 10);
    assert.deepEqual(t.save().left.slice(0, 3), [0, 4, 0], 'earlier rows keep their beads');
    near(t.api.bounds().getSize(new V3()).y, h0 + 8 * ROW, 1e-9, 'tray grows by a row pitch');
    assert.equal(Object.keys(t.api.targets()).length, 100);
    t.press('resetBtn');
    assert.ok(t.save().left.every((n) => n === 0));
    assert.equal(t.save().rows, 10, 'reset keeps the rows');
    for (let i = 0; i < 12; i++) t.press('removeRowBtn');
    assert.equal(t.save().rows, 1);
    assert.equal(t.els.get('removeRowBtn').disabled, true);
    assert.equal(t.group.children[1].children.length, 1, 'no stray rows in the scene');
    assert.equal(Object.keys(t.api.targets()).length, 10);
    t.press('addRowBtn');
    assert.deepEqual(t.save().left, [0, 0]);
  });

  await check('rekenrek: the shade hides the right side and slides; the beads under it stay put', async () => {
    const t = await load('rekenrek');
    t.tap(bead(t, 0, 2));
    settle(t);
    const before = t.save();
    t.press('shadeBtn');
    const s = t.save();
    assert.deepEqual([s.shade.on, s.shade.width], [true, 5]);
    assert.equal(t.els.get('shadeBtn').getAttribute('aria-pressed'), 'true');
    assert.equal(t.els.get('shadeBtn').getAttribute('aria-label'), 'Hide shade');
    assert.deepEqual(s.left, before.left, 'showing the shade moved a bead');
    // A bead under the shade can't be touched; the touch belongs to the shade.
    t.tap(bead(t, 1, 8));
    assert.deepEqual(t.save().left, before.left);
    const under = t.at(bead(t, 1, 8));
    assert.equal(t.api.directTap(under.x, under.y), true);
    // Slide the shade two units left, then far past either end.
    const g = t.api.targets().shade;
    t.drag(g, shift(g, -2));
    near(t.save().shade.width, 7, 0.1, 'shade width after a 2 unit slide');
    assert.deepEqual(t.save().left, before.left);
    const g2 = t.api.targets().shade;
    t.drag(g2, shift(g2, -30));
    near(t.save().shade.width, 14 * BP + 0.8, 1e-6, 'widest');
    const g3 = t.api.targets().shade;
    t.drag(g3, shift(g3, 40));
    near(t.save().shade.width, 0.75, 1e-6, 'narrowest');
    // Reset and row changes leave the shade alone.
    t.press('resetBtn');
    t.press('addRowBtn');
    assert.deepEqual(t.save().shade, { on: true, width: 0.75 });
    t.press('shadeBtn');
    assert.equal(t.save().shade.on, false);
    assert.equal(t.els.get('shadeBtn').getAttribute('aria-label'), 'Show shade');
    t.tap(bead(t, 0, 5)); // the beads answer again
    assert.equal(t.save().left[0], 6);
  });

  await check('rekenrek: taps off the beads do nothing, and the tool works wherever it has been moved', async () => {
    const t = await load('rekenrek');
    t.tap([2, 0, 0.5]); // empty rod between the groups
    t.tap([2, -0.75, 0.5]);
    t.tap([7, 5, 0]);
    assert.equal(t.save().total, 0);
    t.group.position.set(-9, 6, 0);
    t.group.rotation.z = -0.7;
    t.group.updateMatrixWorld(true);
    t.tap(bead(t, 1, 4));
    assert.deepEqual(t.save().left, [0, 5]);
  });

  await check('rekenrek: park and recall keeps the math (the saved model round-trips)', async () => {
    const t = await load('rekenrek');
    t.press('addRowBtn');
    t.tap(bead(t, 0, 6));
    t.tap(bead(t, 2, 1));
    t.press('shadeBtn');
    const s = t.save();
    assert.deepEqual(structuredClone(s), s);
    t.api.leave();
    assert.deepEqual(t.save(), s);
    assert.deepEqual([s.rows, s.left, s.total], [3, [7, 0, 2], 9]);
  });
}

console.log(failures ? failures + ' failed' : 'all passed');
process.exitCode = failures ? 1 : 0;
