// Model and direct-action checks for the native Number Bond (Make 10), with no browser. The real tool
// module runs against the vendored Three.js, a stub shadow DOM and a real perspective camera, as in
// measure-bench.mjs. Pointer events are aimed at projected screen points.
//   node garden/tests/number-bond.mjs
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

const { CUBE_EDGE } = await import(pathToFileURL(root + 'units.js').href);
const { catalog } = await import(pathToFileURL(root + 'catalog.js').href);
const { anchorOf } = await import(pathToFileURL(root + 'anchors.js').href);
const { TARGET, CAP } = await import(pathToFileURL(root + 'tools/number-bond.js').href);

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
  const { mount } = await import(pathToFileURL(root + 'tools/number-bond.js').href);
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
  const eq = () => ['vA', 'vB', 'vW'].map((i) => els.get(i).textContent).join(',');
  const settle = () => api.tick(performance.now() + 5000, 1);
  return { api, group, els, tap, drag, key, eq, tg, settle, vibes, save: () => structuredClone(api.save()) };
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
const ab = (s) => [s.a, s.b, s.whole, s.solved];

await check('number bond: in the catalog as a floor tool, held at its middle, Make 10 up to 15', async () => {
  const e = catalog.find((c) => c.id === 'number-bond');
  assert.ok(e, 'catalogued');
  assert.equal(e.tilt, 0);
  assert.equal(e.board, false);
  assert.equal(e.section, 'Boards and frames');
  assert.equal(e.dockable, true);
  assert.equal(TARGET, 10);
  assert.equal(CAP, 15);
  const t = await load();
  const a = anchorOf({ ...e, api: t.api });
  assert.equal(a.kind, 'pivot');
  assert.equal(a.point.x, 0);
  const b = t.api.bounds();
  near(b.min.x, -b.max.x, 1e-9, 'the desk is symmetric about the pivot');
});

await check('number bond: one counter is the Plates & Bags counter, on a one-unit pitch', async () => {
  const t = await load();
  t.tap('partA');
  t.tap('partA');
  const counters = t.group.children.filter((g) => g.isGroup && g.userData.body);
  const box = new THREE.Box3().setFromObject(counters[0].userData.body);
  near(box.max.x - box.min.x, CUBE_EDGE, 1e-3, 'counter diameter');
  near(t.tg('a1').x - t.tg('a0').x, 1, 1e-9, 'one-unit pitch');
});

await check('number bond: a tap on a part adds a counter and its twin in the whole', async () => {
  const t = await load();
  assert.deepEqual(ab(t.save()), [0, 0, 0, false]);
  assert.equal(t.eq(), '0,0,0');
  for (let i = 0; i < 3; i++) t.tap('partA');
  assert.deepEqual(ab(t.save()), [3, 0, 3, false]);
  const tg = t.api.targets();
  assert.ok(tg.w2 && !tg.w3, 'the whole holds exactly the three');
  for (let i = 0; i < 6; i++) t.tap('partB');
  assert.deepEqual(ab(t.save()), [3, 6, 9, false]);
  assert.ok(!t.els.get('eq').classList.contains('solved'));
  assert.deepEqual(t.save().badges, [3, 6, 9]);
});

await check('number bond: 3 + 7 makes 10, the record turns green and says so', async () => {
  const t = await load();
  for (let i = 0; i < 3; i++) t.tap('partA');
  for (let i = 0; i < 7; i++) t.tap('partB');
  assert.deepEqual(ab(t.save()), [3, 7, 10, true]);
  assert.equal(t.eq(), '3,7,10');
  assert.ok(t.els.get('eq').classList.contains('solved'), 'green at 10');
  assert.equal(t.els.get('live').textContent, '3 and 7 make 10.');
});

await check('number bond: the whole shows 10 as two full rows of five, reds first', async () => {
  const t = await load();
  for (let i = 0; i < 3; i++) t.tap('partA');
  for (let i = 0; i < 7; i++) t.tap('partB');
  const tg = t.api.targets();
  const w = Array.from({ length: 10 }, (_, i) => tg['w' + i]);
  for (let i = 0; i < 5; i++) {
    near(w[i].y, w[0].y, 1e-9, 'first row');
    near(w[i + 5].y, w[5].y, 1e-9, 'second row');
    near(w[i + 5].x, w[i].x, 1e-9, 'columns line up');
  }
  near(w[0].y - w[5].y, 1, 1e-9, 'one unit between rows');
  const reds = t.group.children.filter((g) => g.isGroup && g.userData.body && g.userData.body.material.color.getHex() === 0xdc143c);
  assert.equal(reds.length, 6, 'three reds in the part, three in the whole');
});

await check('number bond: a tap on a counter takes it away, and its twin leaves the whole', async () => {
  const t = await load();
  for (let i = 0; i < 3; i++) t.tap('partA');
  for (let i = 0; i < 7; i++) t.tap('partB');
  t.tap('a1');
  assert.deepEqual(ab(t.save()), [2, 7, 9, false]);
  assert.ok(!t.api.targets().w9, 'the whole lost one too');
  t.settle();
  const left = t.group.children.filter((g) => g.isGroup && g.userData.body).length;
  assert.equal(left, 18, 'the taken counter and its twin are gone from the room');
});

await check('number bond: dragged out of its part, a counter is gone; dropped back, it stays', async () => {
  const t = await load();
  for (let i = 0; i < 2; i++) t.tap('partA');
  for (let i = 0; i < 7; i++) t.tap('partB');
  t.drag('b0', 'off');
  assert.deepEqual([t.save().a, t.save().b], [2, 6], 'dragged out: gone');
  t.drag('b0', 'partB');
  assert.deepEqual([t.save().a, t.save().b], [2, 6], 'dropped back in its own part: kept');
  near(t.tg('b0').x, t.tg('b1').x - 1, 1e-9, 'and back in its row');
});

await check('number bond: arrows add to a part, Backspace takes back the last one added', async () => {
  const t = await load();
  t.key('ArrowLeft');
  t.key('ArrowLeft');
  t.key('ArrowRight');
  assert.deepEqual([t.save().a, t.save().b], [2, 1]);
  assert.deepEqual(t.save().order, [0, 0, 1]);
  t.key('Backspace');
  assert.deepEqual([t.save().a, t.save().b], [2, 0]);
  t.key('Backspace');
  assert.deepEqual([t.save().a, t.save().b], [1, 0]);
});

await check('number bond: at most 15 in all, then the part says "uh uh" and nothing is added', async () => {
  const t = await load();
  for (let i = 0; i < 9; i++) t.tap('partA');
  for (let i = 0; i < 6; i++) t.tap('partB');
  assert.equal(t.save().whole, 15);
  t.tap('partA');
  t.key('ArrowRight');
  assert.deepEqual([t.save().a, t.save().b, t.save().whole], [9, 6, 15]);
  assert.equal(t.eq(), '9,6,15');
  // fifteen in a part still fits inside its dish
  const u = await load();
  for (let i = 0; i < 15; i++) u.tap('partA');
  assert.equal(u.save().a, 15);
  const tg = u.api.targets();
  for (let i = 0; i < 15; i++) {
    const p = tg['a' + i];
    assert.ok(Math.hypot(p.x + 4.5, p.y + 0.8) + CUBE_EDGE / 2 < 3.15 - 0.2, 'counter ' + i + ' inside the dish');
  }
});

await check('number bond: the record hides and shows, and Clear empties the desk', async () => {
  const t = await load();
  for (let i = 0; i < 4; i++) t.tap('partA');
  t.els.get('bRec').click();
  assert.ok(t.els.get('record').classList.contains('off'));
  assert.equal(t.save().record, false);
  t.els.get('bRec').click();
  assert.ok(!t.els.get('record').classList.contains('off'));
  t.els.get('bR').click();
  assert.deepEqual(ab(t.save()), [0, 0, 0, false]);
  assert.deepEqual(t.save().badges, [0, 0, 0]);
  t.settle();
  assert.equal(t.group.children.filter((g) => g.isGroup && g.userData.body).length, 0, 'every counter left');
});

console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
