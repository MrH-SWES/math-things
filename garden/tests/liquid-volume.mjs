// Model and direct-action checks for the native Liquid Volume set, with no browser. The real tool module
// runs against the vendored Three.js, a stub shadow DOM and a real perspective camera, as in
// hundred-chart.mjs. Pointer events are aimed at projected screen points; reduced motion makes every
// pour finish in one tick.
//   node garden/tests/liquid-volume.mjs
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
globalThis.innerWidth = 1000;
globalThis.innerHeight = 1000;
// Canvas stand-in for printed faces and labels: every drawing call is a no-op.
const ctx2d = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {} })), set: (o, k, v) => ((o[k] = v), true) });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };

const { catalog } = await import(pathToFileURL(root + 'catalog.js').href);
const { anchorOf } = await import(pathToFileURL(root + 'anchors.js').href);
const { VESSELS, amountText, equation, levelOf } = await import(pathToFileURL(root + 'tools/liquid-volume.js').href);

// ── a stub shadow DOM, enough for the tool's controls ──
class El {
  constructor(id, html) {
    this.id = id;
    this.attrs = {};
    this.classes = new Set(((html.match(new RegExp(`id="${id}"[^>]*`)) || [''])[0].match(/class="([^"]*)"/) || [, ''])[1].split(/\s+/).filter(Boolean));
    this.listeners = {};
    this.textContent = '';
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
  click() {
    if (this.onclick) this.onclick({ target: this });
  }
}

async function load() {
  const width = 1000,
    height = 1000;
  const group = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(35, width / height, 0.05, 6000);
  const home = new V3(-0.4045, -0.7006, 0.5878).normalize(); // the room's raised oblique view
  const events = {};
  const els = new Map();
  let html = '';
  const vibes = [];
  globalThis.navigator ??= {};
  try {
    globalThis.navigator.vibrate = (n) => vibes.push(n);
  } catch (_) {}
  const ctx = {
    group,
    camera,
    MAX_ANISO: 1,
    on: (type, fn) => (events[type] ??= []).push(fn),
    requestRender() {},
    controls(markup) {
      html = markup;
      return { getElementById: (i) => (els.has(i) ? els.get(i) : (els.set(i, new El(i, html)), els.get(i))) };
    },
    localRay(caster, ndc) {
      caster.setFromCamera(ndc, camera);
      caster.ray.applyMatrix4(group.matrixWorld.clone().invert());
    },
    hits(caster, objects, recursive = false) {
      const r = new THREE.Raycaster();
      r.ray.copy(caster.ray).applyMatrix4(group.matrixWorld);
      return r.intersectObjects(objects, recursive);
    },
  };
  const { mount } = await import(pathToFileURL(root + 'tools/liquid-volume.js').href);
  const api = mount(ctx);
  const c = api.bounds().getCenter(new V3());
  camera.position.copy(home).multiplyScalar(40).add(c);
  camera.lookAt(c);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  group.updateMatrixWorld(true);
  // The room renders between inputs, which brings every new counter's world matrix up to date.
  const fire = (type, e) => (group.updateMatrixWorld(true), events[type] || []).forEach((fn) => fn({ pointerId: 1, pointerType: 'mouse', preventDefault() {}, type, ...e }));
  const screen = (p) => {
    const v = p.clone().applyMatrix4(group.matrixWorld).project(camera);
    return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height };
  };
  const tg = (k) => {
    const p = api.targets()[k];
    assert.ok(p, 'no target ' + k);
    return p;
  };
  const tap = (k) => {
    const { x, y } = screen(tg(k));
    fire('pointerdown', { clientX: x, clientY: y });
    fire('pointerup', { clientX: x, clientY: y });
  };
  const drag = (a, b, steps = 8) => {
    const A = screen(tg(a)),
      B = screen(tg(b));
    fire('pointerdown', { clientX: A.x, clientY: A.y });
    for (let i = 1; i <= steps; i++) fire('pointermove', { clientX: A.x + ((B.x - A.x) * i) / steps, clientY: A.y + ((B.y - A.y) * i) / steps });
    fire('pointerup', { clientX: B.x, clientY: B.y });
  };
  const key = (k) => fire('keydown', { key: k });
  const settle = () => api.tick(performance.now() + 5000, 1);
  const fireAt = (type, k) => { const { x, y } = screen(tg(k)); fire(type, { clientX: x, clientY: y }); };
  const press = (id) => els.get(id).click();
  return { api, group, els, tap, drag, key, tg, settle, vibes, fire, fireAt, screen, press, save: () => structuredClone(api.save()) };
}

// Carry one container onto another, where the screen shows it, and let go: it pours there and goes home.
function pourInto(t, from, to, { hold = false, up = 0 } = {}) {
  const A = t.screen(t.tg(from)),
    B = t.screen(t.tg(to + 'Mouth').add(new V3(0, 0, up)));
  t.fire('pointerdown', { clientX: A.x, clientY: A.y });
  // carried across the counter, a moment over each spot: nothing spills on the way
  const now = performance.now(),
    before = L(t)[from];
  for (let i = 1; i <= 8; i++) {
    t.fire('pointermove', { clientX: A.x + ((B.x - A.x) * i) / 8, clientY: A.y + ((B.y - A.y) * i) / 8 });
    t.api.tick(now + i * 40, 0.05);
  }
  assert.equal(L(t)[from], before, 'not a drop before it is let go or held there');
  if (hold) for (let i = 1; i <= 3; i++) t.api.tick(now + 800 + i * 300, 0.05);
  const held = L(t)[from];
  t.fire('pointerup', { clientX: B.x, clientY: B.y });
  return held;
}
// Fill a container at the faucet: into the sink, tap the lever, back to the counter.
function fill(t, key) {
  t.tap(key);
  assert.equal(t.save().sink, key, key + ' went into the sink');
  t.tap('lever');
  t.tap(key);
  assert.equal(t.save().sink, null);
}
const L = (t) => t.save().vessels;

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

await check('liquid volume: a floor tool in Measuring, held at the middle of its counter', async () => {
  const e = catalog.find((c) => c.id === 'liquid-volume');
  assert.ok(e, 'catalogued');
  assert.equal(e.name, 'Liquid Volume');
  assert.equal(e.tilt, 0);
  assert.equal(e.section, 'Measuring');
  assert.equal(e.dockable, true);
  const t = await load();
  const a = anchorOf({ ...e, api: t.api });
  assert.equal(a.kind, 'pivot');
  assert.equal(a.point.x, 0);
  const b = t.api.bounds();
  assert.ok(b.max.x - b.min.x < 16 && b.max.y - b.min.y < 11, 'fits one dock pad (16 by 11)');
});

await check('liquid volume: one is one: the liter measure is the unit cube, and every container holds what it says', async () => {
  const { heights, caps } = (await load()).api.inspect();
  near(heights.liter, 1, 1e-12, 'a liter is 10 cm deep in a 10 cm square');
  const pb = 1000 / (Math.PI * 3.9 * 3.9) / 10; // the Pan Balance's bottle: 3.9 cm radius, one liter tall
  near(heights.bottle, pb, 1e-9, 'the bottle is the Pan Balance\'s liter bottle');
  assert.deepEqual(caps, { liter: 1, bottle: 1, mug: 0.3, vase: 2, jar: 2, tank: 8, jug: 6, bowl: 2 });
  for (const v of VESSELS) {
    near(levelOf(v.key, v.cap), v.h, 1e-12, v.key + ' is full at its brim');
    // the water's own volume, integrated from its level, matches what is in it
    if (v.kind === 'round') {
      let vol = 0;
      const N = 4000;
      for (let i = 0; i < N; i++) vol += Math.PI * v.r((i + 0.5) / N) ** 2 * (v.h / N);
      near(vol, v.cap, 2e-3, v.key + ' holds its capacity');
    } else near(v.w * v.d * v.h, v.cap, 1e-12, v.key + ' holds its capacity');
  }
  near(levelOf('tank', 1) / heights.tank, 1 / 8, 1e-12, 'one liter fills an eighth of the fish tank');
  assert.ok(levelOf('vase', 2) > 2 * levelOf('bowl', 2), 'two liters stand tall in the vase and low in the bowl');
  // the jug widens upward, so its liter lines crowd together toward the top, as on a real jug
  const lines = [1, 2, 3, 4, 5, 6].map((k) => levelOf('jug', k));
  for (let k = 1; k < 6; k++) assert.ok(lines[k] > lines[k - 1]);
  assert.ok(lines[1] - lines[0] > lines[5] - lines[4], 'liter lines closer near the top');
});

await check('liquid volume: amounts and equations read in liters', async () => {
  assert.equal(amountText(1), '1 L');
  assert.equal(amountText(0.3), '300 mL');
  assert.equal(amountText(1.25), '1 L 250 mL');
  assert.equal(equation([2], 2), '2 L');
  assert.equal(equation([2, 2, 2], 6), '2 L + 2 L + 2 L = 6 L');
  assert.equal(equation([6, -2], 4), '6 L − 2 L = 4 L');
  assert.equal(equation(Array(8).fill(1), 8), '8 × 1 L = 8 L');
  assert.equal(equation([], 0), '');
});

await check('liquid volume: tap the lever to fill the liter in the sink; tap the liter to bring it back', async () => {
  const t = await load();
  t.tap('lever');
  assert.deepEqual(Object.values(L(t)), Array(8).fill(0), 'an empty sink: the water goes down the drain');
  t.tap('liter');
  assert.equal(t.save().sink, 'liter');
  t.tap('lever');
  assert.equal(L(t).liter, 1);
  assert.equal(t.save().equation, '1 L');
  t.tap('lever');
  assert.equal(L(t).liter, 1, 'full stays full');
  t.tap('liter');
  assert.equal(t.save().sink, null);
  const [hx] = t.api.inspect().spots.liter;
  near(hx, VESSELS[0].at[0] - 7.05, 1e-9, 'back on its spot');
  // the fish tank is too big for the sink
  t.tap('tank');
  assert.equal(t.save().sink, null);
});

await check('liquid volume: estimate, then check: liter after liter fills the fish tank at 8', async () => {
  const t = await load();
  t.press('recordBtn');
  t.tap('liter');
  for (let k = 1; k <= 8; k++) {
    t.tap('lever');
    assert.equal(L(t).liter, 1);
    pourInto(t, 'liter', 'tank');
    assert.equal(L(t).liter, 0, 'the liter empties into the tank');
    assert.equal(L(t).tank, k);
    assert.equal(t.save().sink, 'liter', 'the liter goes back to the sink to refill');
    if (k === 3) assert.equal(t.save().equation, '1 L + 1 L + 1 L = 3 L');
    if (k === 1) near(t.api.inspect().levels.tank, t.api.inspect().heights.tank / 8, 1e-12, 'one liter, one eighth');
  }
  assert.equal(t.save().equation, '8 × 1 L = 8 L');
  t.tap('lever');
  pourInto(t, 'liter', 'tank');
  assert.equal(L(t).tank, 8, 'a full tank takes no more');
  assert.equal(L(t).liter, 1, 'and the liter keeps its water');
  assert.equal(t.els.get('record').classes.has('off'), false, 'the record shows the equation');
  assert.equal(t.els.get('rec').textContent, '8 × 1 L = 8 L');
});

await check('liquid volume: three 2-liter containers empty into the 6-liter jug: 2 L + 2 L + 2 L = 6 L', async () => {
  const t = await load();
  for (const k of ['vase', 'jar', 'bowl']) fill(t, k);
  assert.deepEqual([L(t).vase, L(t).jar, L(t).bowl], [2, 2, 2]);
  for (const k of ['vase', 'jar', 'bowl']) pourInto(t, k, 'jug');
  assert.equal(L(t).jug, 6);
  assert.deepEqual([L(t).vase, L(t).jar, L(t).bowl], [0, 0, 0]);
  assert.equal(t.save().equation, '2 L + 2 L + 2 L = 6 L');
  // pour some back out: the record follows the container last poured into
  fill(t, 'liter');
  pourInto(t, 'jug', 'mug');
  assert.equal(L(t).mug, 0.3);
  assert.equal(L(t).jug, 5.7);
  assert.equal(t.save().last, 'mug');
});

await check('liquid volume: one liter into the bottle fills it; the bottle into the mug overflows nothing', async () => {
  const t = await load();
  fill(t, 'liter');
  pourInto(t, 'liter', 'bottle');
  assert.equal(L(t).bottle, 1, 'the bottle holds exactly a liter');
  assert.equal(L(t).liter, 0);
  pourInto(t, 'bottle', 'mug');
  assert.equal(L(t).mug, 0.3);
  assert.equal(L(t).bottle, 0.7, 'what the mug cannot hold stays in the bottle');
});

await check('liquid volume: what is under the finger on the screen gets the water: on the mouth, on the glass, or a little above it', async () => {
  for (const to of ['vase', 'jar', 'mug', 'tank', 'jug', 'bowl', 'bottle'])
    for (const up of [-0.4, 0, 0.45]) {
      const t = await load();
      fill(t, 'liter');
      pourInto(t, 'liter', to, { up });
      const cap = t.api.inspect().caps[to];
      near(L(t)[to], Math.min(1, cap), 1e-9, `let go ${up} from the mouth of the ${to}`);
    }
  const t = await load();
  fill(t, 'liter');
  assert.equal(pourInto(t, 'liter', 'vase', { hold: true }), 0, 'held still there, it pours before it is let go');
  assert.equal(L(t).vase, 1);
  const home = t.api.inspect().spots.liter;
  near(home[0], VESSELS[0].at[0] - 7.05, 1e-9, 'and it stands back on its own spot');
});

await check('liquid volume: nothing stands behind anything else when you lean in', async () => {
  const t = await load();
  const el = t.api.focusElevation;
  const { spots, heights } = t.api.inspect();
  const boxes = VESSELS.map((v) => {
    const w = v.kind === 'box' ? v.w / 2 : Math.max(v.r(0), v.r(0.5), v.r(1)),
      d = v.kind === 'box' ? v.d / 2 : w,
      [x, y] = spots[v.key],
      top = heights[v.key] + (v.bottle ? 0.74 : 0);
    // the glass itself: its front foot up to its front rim, as the screen stacks them
    return { key: v.key, x0: x - w, x1: x + w, lo: (y - d) * Math.sin(el), hi: (y - d) * Math.sin(el) + top * Math.cos(el) };
  });
  for (const a of boxes) for (const b of boxes) if (a.key < b.key && a.x0 < b.x1 && b.x0 < a.x1) assert.ok(a.hi <= b.lo + 0.05 || b.hi <= a.lo + 0.05, `${a.key} covers ${b.key}`);
});

await check('liquid volume: held over the empty sink, a container pours down the drain', async () => {
  const t = await load();
  fill(t, 'jar');
  const A = t.screen(t.tg('jar')),
    B = t.screen(t.tg('sink'));
  t.fire('pointerdown', { clientX: A.x, clientY: A.y });
  t.fire('pointermove', { clientX: B.x, clientY: B.y });
  t.api.tick(performance.now(), 0.05);
  assert.equal(L(t).jar, 2, 'not yet: a moment over the sink first');
  t.api.tick(performance.now() + 900, 0.05);
  assert.equal(L(t).jar, 0);
  t.fire('pointerup', { clientX: B.x, clientY: B.y });
  assert.equal(t.save().sink, 'jar', 'let go over the empty sink, it stands in the sink');
});

await check('liquid volume: let go on the counter, a container stays; on another, it goes back', async () => {
  const t = await load();
  const before = t.api.inspect().spots.mug;
  const A = t.screen(t.tg('mug'));
  const want = new V3(before[0] + 0.05, before[1] - 0.25, t.api.inspect().carry.mug);
  const B = t.screen(want);
  t.fire('pointerdown', { clientX: A.x, clientY: A.y });
  t.fire('pointermove', { clientX: B.x, clientY: B.y });
  t.fire('pointerup', { clientX: B.x, clientY: B.y });
  const after = t.api.inspect().spots.mug;
  near(after[0], want.x, 1e-6, 'moved along');
  near(after[1], want.y, 1e-6, 'moved nearer');
  pourInto(t, 'mug', 'bowl');
  assert.deepEqual(t.api.inspect().spots.mug, after, 'dropped on the bowl, the mug goes back');
  // a drag the room takes back leaves the container where it was
  const C = t.screen(t.tg('jar'));
  t.fire('pointerdown', { clientX: C.x, clientY: C.y });
  t.fire('pointermove', { clientX: C.x + 60, clientY: C.y - 40 });
  const jarBefore = t.api.inspect().spots.jar;
  t.fire('pointercancel', { clientX: C.x + 60, clientY: C.y - 40 });
  assert.deepEqual(t.api.inspect().spots.jar, jarBefore);
});

await check('liquid volume: keyboard: choose, sink, fill, pour and drain', async () => {
  const t = await load();
  t.key('Enter'); // the liter measure is chosen first
  assert.equal(t.save().sink, 'liter');
  t.key('f');
  assert.equal(L(t).liter, 1);
  t.key('p'); // into the fish tank, chosen first
  assert.equal(L(t).tank, 1);
  t.key('ArrowRight');
  t.key('Enter'); // the bottle can't go in: the liter is there
  assert.equal(t.save().sink, 'liter');
  t.key('ArrowLeft');
  t.key('Enter');
  t.key('ArrowRight');
  t.key('Enter');
  assert.equal(t.save().sink, 'bottle');
  t.key('f');
  t.key('d');
  assert.equal(L(t).bottle, 0);
  t.press('clearBtn');
  assert.deepEqual(Object.values(L(t)), Array(8).fill(0));
  assert.equal(t.save().sink, null);
});

console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
