// Model and direct-action checks for the native Hundred Chart, with no browser. The real tool module
// runs against the vendored Three.js, a stub shadow DOM and a real perspective camera, as in
// number-bond.mjs. Pointer events are aimed at projected screen points.
//   node garden/tests/hundred-chart.mjs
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
const { CHIPS, COVER, PAGES } = await import(pathToFileURL(root + 'tools/hundred-chart.js').href);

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
  const { mount } = await import(pathToFileURL(root + 'tools/hundred-chart.js').href);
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
const marks = (t) => Object.fromEntries(t.save().marks.map(([n, chips, covered]) => [n, covered ? 'cover' + (chips.length ? '+' + chips.join('+') : '') : chips.join('+')]));
const range = (a, b, step = 1) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);

await check('hundred chart: a floor tool in Base ten, held at its zero, ten pages to 1,000', async () => {
  const e = catalog.find((c) => c.id === 'hundred-chart');
  assert.ok(e, 'catalogued');
  assert.equal(e.name, 'Hundred Chart');
  assert.equal(e.tilt, 0);
  assert.equal(e.board, false);
  assert.equal(e.section, 'Base ten');
  assert.equal(e.dockable, true);
  assert.equal(PAGES, 10);
  assert.equal(COVER, CHIPS.length);
  const t = await load();
  const a = anchorOf({ ...e, api: t.api });
  assert.equal(a.kind, 'zero');
  assert.equal(a.point.x, 0);
});

await check('hundred chart: one number is one unit, so column c spans c − 1 to c like the Number Line\'s cubes', async () => {
  const t = await load();
  for (let c = 1; c <= 10; c++) for (let r = 0; r < 10; r++) near(t.tg('n' + (r * 10 + c)).x, c - 0.5, 1e-9, 'column of ' + (r * 10 + c));
  near(t.tg('n11').y, t.tg('n1').y - 1, 1e-9, 'ten more is one row nearer');
  near(t.tg('n2').x, t.tg('n1').x + 1, 1e-9, 'one more is one step right');
  assert.ok(t.tg('n1').y > t.tg('n91').y, '1 is at the back, 91 at the front');
  const tiles = t.group.children.find((m) => m.isInstancedMesh);
  assert.equal(tiles.count, 100);
  const box = new THREE.Box3().setFromBufferAttribute(tiles.geometry.attributes.position);
  near(box.max.x - box.min.x, CUBE_EDGE, 1e-6, 'a tile is a cube face wide');
  const b = t.api.bounds();
  assert.ok(b.min.x < 0 && b.max.x > 10 && b.max.x - b.min.x < 11, 'a metre of numbers in a narrow frame');
});

await check('hundred chart: a tap lays the chosen chip, a second tap lifts it', async () => {
  const t = await load();
  assert.equal(t.save().tool, 'teal');
  t.tap('n34');
  assert.deepEqual(marks(t), { 34: 'teal' });
  assert.equal(t.save().teal, 1);
  t.tap('n34');
  assert.deepEqual(marks(t), {});
});

await check('hundred chart: a stroke down a column lays ten more each time; a stroke that starts on a chip lifts', async () => {
  const t = await load();
  t.drag('n7', 'n97', 30);
  assert.deepEqual(Object.keys(marks(t)).map(Number), range(7, 97, 10));
  t.press('bin1');
  t.drag('n41', 'n50', 30);
  assert.deepEqual(Object.keys(marks(t)).map(Number), [...range(7, 37, 10), ...range(41, 50), ...range(57, 97, 10)]);
  assert.equal(marks(t)[47], 'teal+plum', 'two colours share 47');
  assert.equal(t.save().shared, 1);
  const shared = t.group.children.flatMap((g) => g.children).find((g) => g.userData.kind === 'chips' && g.userData.i === 46);
  assert.equal(shared.children.length, 2, 'as two wedges');
  t.drag('n41', 'n44', 12); // starts on plum: lifts plum only
  assert.equal(t.save().plum, 6);
  assert.equal(marks(t)[41], undefined);
  assert.equal(marks(t)[47], 'teal+plum');
});

await check('hundred chart: a cover hides a number, which takes no chips until it comes off', async () => {
  const t = await load();
  t.tap('n35'); // teal under the cover
  t.press('bin3');
  assert.equal(t.save().tool, 'cover');
  t.tap('n34');
  t.tap('n35');
  assert.deepEqual(marks(t), { 34: 'cover', 35: 'cover+teal' });
  t.press('bin0');
  t.tap('n34');
  assert.deepEqual(marks(t), { 34: 'cover', 35: 'cover+teal' }, 'no chip on a covered number');
  t.press('bin3');
  t.tap('n35');
  assert.deepEqual(marks(t), { 34: 'cover', 35: 'teal' }, 'lifting the cover shows the chip again');
  assert.equal(t.save().covered, 1);
});

await check('hundred chart: each hundred is its own page, from 1–100 to 901–1,000', async () => {
  const t = await load();
  assert.equal(t.els.get('pagePrev').disabled, true);
  t.tap('n5');
  t.press('pageNext');
  assert.equal(t.save().first, 101);
  assert.ok(t.api.targets().n200 && !t.api.targets().n100);
  t.tap('n105');
  assert.deepEqual(marks(t), { 5: 'teal', 105: 'teal' });
  assert.equal(t.save().teal, 1, 'counts are for the page in view');
  for (let i = 0; i < 12; i++) t.press('pageNext');
  assert.equal(t.save().first, 901);
  assert.ok(t.api.targets().n1000);
  assert.equal(t.els.get('pageNext').disabled, true);
  t.key('PageUp');
  t.key('[');
  assert.equal(t.save().first, 701);
  for (let i = 0; i < 9; i++) t.press('pagePrev');
  assert.equal(t.save().first, 1);
  assert.deepEqual(marks(t), { 5: 'teal', 105: 'teal' }, 'chips stay on their own page');
});

await check('hundred chart: the counts are hidden until asked for, and Clear takes everything off every page', async () => {
  const t = await load();
  assert.ok(t.els.get('record').classList.contains('off'));
  t.drag('n1', 'n3', 10);
  t.press('recordBtn');
  assert.equal(t.save().record, true);
  assert.ok(!t.els.get('record').classList.contains('off'));
  assert.match(t.els.get('rec').innerHTML, />3</);
  t.press('pageNext');
  t.tap('n150');
  t.press('clearBtn');
  assert.deepEqual(t.save().marks, []);
  t.settle();
  assert.equal(t.group.children.flatMap((g) => g.children).filter((g) => g.userData.kind).length, 0, 'no chip or cover left in the room');
});

await check('hundred chart: keys move a ring and lay or lift there, without a pointer', async () => {
  const t = await load();
  t.key('ArrowLeft'); // already at the left edge: stays on 1
  t.key('ArrowDown');
  t.key('ArrowDown');
  t.key('ArrowRight');
  assert.equal(t.save().cursor, 22);
  t.key(' ');
  t.key('2');
  t.key('Enter');
  assert.deepEqual(marks(t), { 22: 'teal+plum' });
  assert.equal(t.els.get('live').textContent, '22, teal and plum chip');
  t.key('4');
  t.key(' ');
  assert.equal(t.els.get('live').textContent, 'Covered.');
});

await check('hundred chart: a stroke the room takes back leaves the chart as it was; off the board does nothing', async () => {
  const t = await load();
  t.tap('n60');
  t.fireAt('pointerdown', 'n51');
  t.fireAt('pointermove', 'n52');
  t.fireAt('pointermove', 'n53');
  assert.equal(t.save().teal, 4);
  t.fireAt('pointercancel', 'n53');
  assert.deepEqual(marks(t), { 60: 'teal' });
  const p = t.screen(new V3(-3, 3, 0));
  assert.equal(t.api.directTap(p.x, p.y), false);
  const q = t.screen(t.tg('n55'));
  assert.equal(t.api.directTap(q.x, q.y), true);
  t.fire('pointerdown', { clientX: p.x, clientY: p.y });
  t.fire('pointerup', { clientX: p.x, clientY: p.y });
  assert.deepEqual(marks(t), { 60: 'teal' });
});

console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
