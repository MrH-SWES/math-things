// Model and direct-action checks for the native Protractor and Pan Balance, with no
// browser. The real tool modules run against the vendored Three.js, a stub shadow
// DOM and a real perspective camera. Pointer events go through the same ray and
// plane math the Garden uses: each tap is aimed at a *projected* screen point.
//   node garden/tests/protractor-balance.mjs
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
    // as the Garden: a local ray goes back into the room to meet the meshes
    hits(caster, objects, recursive = false) {
      const r = new THREE.Raycaster();
      r.ray.copy(caster.ray).applyMatrix4(group.matrixWorld);
      return r.intersectObjects(objects, recursive);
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

// Canvas stand-in for printed faces and labels: every drawing call is a no-op.
const ctx2d = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {} })), set: (o, k, v) => ((o[k] = v), true) });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };

// ───────────────────────── PROTRACTOR ─────────────────────────
if (want('protractor')) {
  const { R, RAY, MAX_ARMS, LAST, measure } = await import(pathToFileURL(root + 'tools/protractor.js').href);
  const tg = (t, k) => t.api.targets()[k];

  await check('protractor: opens with an angle on it: black at 30, brass at 80; no rays, no measure', async () => {
    const t = await load('protractor');
    const s = t.save();
    assert.deepEqual(s.arms, [{ mark: 30, colour: 'black' }, { mark: 80, colour: 'brass' }]);
    assert.deepEqual([s.parts, s.whole, s.rays, s.record], [[50], 50, false, false]);
    t.press('dropArm');
    assert.equal(t.els.get('dropArm').disabled, true);
  });

  await check('protractor: tap a number and the nearest arm swings to it', async () => {
    const t = await load('protractor');
    t.tap(tg(t, 'n110'));
    assert.deepEqual(t.save().arms.map((a) => a.mark), [30, 110], 'brass was nearer');
    t.tap(tg(t, 'n40'));
    assert.deepEqual(t.save().arms.map((a) => a.mark), [40, 110], 'black was nearer');
    assert.equal(t.save().whole, 70);
    t.tap(tg(t, 'n110'));
    assert.deepEqual(t.save().arms.map((a) => a.mark), [40, 110], 'already there');
    t.tap(tg(t, 'n0'));
    t.tap(tg(t, 'n180'));
    assert.deepEqual(t.save().arms.map((a) => a.mark), [0, LAST], 'the ends too');
  });

  await check('protractor: measure counts one-degree slices between arms', async () => {
    assert.deepEqual(measure([0, 40]), { sorted: [0, 40], parts: [40], whole: 40 });
    assert.deepEqual(measure([70, 0, 30]), { sorted: [0, 30, 70], parts: [30, 40], whole: 70 });
  });

  await check('protractor: a third arm is white; never more than three', async () => {
    const t = await load('protractor');
    t.press('addArm');
    const s = t.save();
    assert.equal(s.arms[2].colour, 'white');
    assert.ok(s.arms[2].mark > 110 && s.arms[2].mark < 150, 'lands in the widest open stretch: ' + s.arms[2].mark);
    assert.equal(t.els.get('addArm').disabled, true);
    t.press('addArm');
    assert.equal(t.save().arms.length, MAX_ARMS);
    t.press('dropArm');
    t.press('dropArm');
    assert.deepEqual(t.save().arms.map((a) => a.colour), ['black']);
    t.press('dropArm');
    assert.equal(t.save().arms.length, 1);
  });

  await check('protractor: dragging an arm turns it to whole degrees on the scale', async () => {
    const t = await load('protractor');
    t.drag(tg(t, 'arm1'), tg(t, 'deg40'), 10);
    let s = t.save();
    assert.equal(s.arms[1].mark, 40);
    assert.deepEqual([s.parts, s.whole], [[10], 10]);
    // the black arm turns too
    t.drag(tg(t, 'arm0'), tg(t, 'deg10'), 10);
    s = t.save();
    assert.deepEqual([s.arms[0].mark, s.whole], [10, 30]);
    // it stops at the ends of the scale
    t.drag(tg(t, 'arm1'), [R * 0.8 * Math.cos(Math.PI * 1.1), R * 0.8 * Math.sin(Math.PI * 1.1), 0.13], 10);
    assert.equal(t.save().arms[1].mark, LAST);
  });

  await check('protractor: three arms read as parts and a whole', async () => {
    const t = await load('protractor');
    t.press('addArm');
    t.drag(tg(t, 'arm0'), tg(t, 'deg0'), 10);
    t.drag(tg(t, 'arm1'), tg(t, 'deg30'), 10);
    t.drag(tg(t, 'arm2'), tg(t, 'deg70'), 10);
    const s = t.save();
    assert.deepEqual(s.arms.map((a) => a.mark), [0, 30, 70]);
    assert.deepEqual([s.parts, s.whole], [[30, 40], 70]);
    t.press('recordBtn');
    assert.equal(t.els.get('record').hidden, false);
    assert.match(t.els.get('record').innerHTML, /30°.*\+.*40°.*=.*70°/);
  });

  await check('protractor: rays reach past the arc, and the angle stays the same', async () => {
    const t = await load('protractor');
    t.drag(tg(t, 'arm1'), tg(t, 'deg60'), 10);
    const before = t.save();
    const box0 = t.api.bounds().clone();
    t.press('rayBtn');
    const s = t.save();
    assert.equal(s.rays, true);
    assert.deepEqual([s.parts, s.whole], [before.parts, before.whole]);
    assert.ok(t.api.bounds().equals(box0), 'rays never move or resize the protractor');
    t.drag(tg(t, 'arm1'), tg(t, 'deg90'), 10);
    assert.equal(t.save().arms[1].mark, 90);
    t.press('rayBtn');
    assert.equal(t.save().rays, false);
  });

  await check('protractor: keys turn the last arm touched; reset starts again', async () => {
    const t = await load('protractor');
    t.drag(tg(t, 'arm1'), tg(t, 'deg50'), 10);
    const key = (k, shiftKey = false) => (t.events.keydown || []).forEach((fn) => fn({ key: k, shiftKey, preventDefault() {} }));
    key('ArrowUp');
    key('ArrowUp', true);
    assert.equal(t.save().arms[1].mark, 61);
    key('+');
    assert.equal(t.save().arms.length, 3);
    t.press('resetBtn');
    assert.deepEqual(t.save().arms, [{ mark: 30, colour: 'black' }, { mark: 80, colour: 'brass' }]);
  });

  await check('protractor: a tap on bare face is not an arm', async () => {
    const t = await load('protractor');
    const p = t.at([-R * 0.5, R * 0.5, 0.13]);
    assert.equal(t.api.directTap(p.x, p.y), false);
    const q = t.at(tg(t, 'arm0'));
    assert.equal(t.api.directTap(q.x, q.y), true);
  });
}

// ───────────────────────── PAN BALANCE ─────────────────────────
if (want('pan-balance')) {
  const { MASSES, OBJECTS, PAN_MAX, targetTilt } = await import(pathToFileURL(root + 'tools/pan-balance.js').href);
  const tg = (t, k) => t.api.targets()[k];
  const settle = (t) => { for (let i = 0; i < 5; i++) t.api.tick(performance.now(), 0.016); };

  await check('pan-balance: the original set, both pans empty and level', async () => {
    assert.deepEqual(MASSES, [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]);
    assert.deepEqual(OBJECTS.map((o) => o.g), [1, 6, 180, 750, 1000]);
    const t = await load('pan-balance');
    const s = t.save();
    assert.deepEqual([s.left, s.right, s.level, s.tilt, s.record], [[], [], true, 0, false]);
  });

  await check('pan-balance: one is one: a liter of water, real-size brass', async () => {
    const { brassWidth, WATER_LITERS } = await import(pathToFileURL(root + 'tools/pan-balance.js').href);
    near(WATER_LITERS, 1, 1e-9, 'the bottle holds one liter (one unit cube)');
    // a real 1 kg brass cylinder is about 5 cm across; 100 g about 2.5 cm
    near(brassWidth(1000), 0.53, 0.03, '1 kg width in units');
    near(brassWidth(100), 0.25, 0.02, '100 g width in units');
  });

  await check('pan-balance: every thing to weigh can be matched exactly by the brass', async () => {
    const sums = new Set([0]);
    for (const g of MASSES) for (const v of [...sums]) sums.add(v + g);
    for (const o of OBJECTS) assert.ok(sums.has(o.g), o.name);
  });

  await check('pan-balance: a tap sets a thing on the left and brass on the right', async () => {
    const t = await load('pan-balance');
    t.tap(tg(t, 'apple'));
    t.tap(tg(t, 'g100'));
    let s = t.save();
    assert.deepEqual([s.left, s.right, s.leftGrams, s.rightGrams], [['apple'], ['100 g brass mass'], 180, 100]);
    assert.ok(s.tilt < 0, 'leans left');
    t.tap(tg(t, 'g50'));
    t.tap(tg(t, 'g20'));
    t.tap(tg(t, 'g10'));
    s = t.save();
    assert.deepEqual([s.level, s.tilt, s.brassRight, s.brassLeft], [true, 0, 180, 0]);
  });

  await check('pan-balance: any difference shows, and big ones lean all the way', async () => {
    assert.equal(targetTilt(1030, 1030), 0);
    assert.ok(targetTilt(1030, 1031) > (2.5 * Math.PI) / 180, 'a gram shows');
    near(targetTilt(0, 1000), (12 * Math.PI) / 180, 1e-9, 'full lean');
    assert.ok(targetTilt(1000, 0) < 0);
  });

  await check('pan-balance: drag from the tray to either pan; drag between pans; back to the tray', async () => {
    const t = await load('pan-balance');
    t.drag(tg(t, 'book'), tg(t, 'panR'), 12);
    let s = t.save();
    assert.deepEqual([s.left, s.right], [[], ['book']]);
    t.drag(tg(t, 'g500'), tg(t, 'panL'), 12);
    s = t.save();
    assert.deepEqual([s.left, s.right], [['500 g brass mass'], ['book']]);
    settle(t);
    t.aim();
    t.drag(tg(t, 'R0'), tg(t, 'panL'), 12);
    s = t.save();
    assert.deepEqual([s.left.length, s.right.length], [2, 0]);
    settle(t);
    t.aim();
    t.drag(tg(t, 'L0'), tg(t, 'tray'), 12);
    s = t.save();
    assert.deepEqual([s.left, s.right], [['book'], []]);
    // dropped in the air, a piece goes back to its pan; a new piece is put away
    t.drag(tg(t, 'L0'), [0, -1.5, 9], 12);
    assert.deepEqual(t.save().left, ['book']);
    t.drag(tg(t, 'g1'), [0, -1.5, 9], 12);
    assert.equal(t.save().right.length, 0);
  });

  await check('pan-balance: the record reads only the brass', async () => {
    const t = await load('pan-balance');
    t.tap(tg(t, 'bottle'));
    t.tap(tg(t, 'g1000'));
    t.press('recordBtn');
    const s = t.save();
    assert.deepEqual([s.level, s.brassLeft, s.brassRight, s.record], [true, 0, 1000, true]);
  });

  await check('pan-balance: a pan holds at most 14, and Empty clears both', async () => {
    const t = await load('pan-balance');
    for (let i = 0; i < PAN_MAX + 3; i++) t.tap(tg(t, 'g1'));
    assert.equal(t.save().right.length, PAN_MAX);
    for (let i = 0; i < 3; i++) t.tap(tg(t, 'bottle'));
    const bottles = t.save().left.length;
    assert.ok(bottles >= 1 && bottles <= 3, 'liter bottles fill the left pan: ' + bottles);
    t.press('clearBtn');
    const s = t.save();
    assert.deepEqual([s.left.length, s.right.length, s.level], [0, 0, true]);
  });

  await check('pan-balance: stacked pieces stay inside the pan, below the beam', async () => {
    const t = await load('pan-balance');
    for (let i = 0; i < PAN_MAX; i++) t.tap(tg(t, 'g1000'));
    const n = t.save().right.length;
    assert.equal(n, PAN_MAX, 'fourteen real kilograms fit on a pan');
    settle(t);
    const pan = tg(t, 'panR').z - 0.5;
    const top = Math.max(...Array.from({ length: n }, (_, i) => tg(t, 'R' + i).z));
    assert.ok(top - pan < 3.7 - 0.55, 'pile stays under the hanger ring: ' + (top - pan).toFixed(2));
    for (let i = 0; i < n; i++) {
      const p = tg(t, 'R' + i);
      assert.ok(Math.abs(p.x - tg(t, 'panR').x) < 1.6 && Math.abs(p.y) < 1.6, 'inside the dish');
    }
  });
}

console.log(failures ? failures + ' failed' : 'all passed');
process.exitCode = failures ? 1 : 0;
