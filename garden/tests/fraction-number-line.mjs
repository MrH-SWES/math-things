// Model and direct-action checks for the Garden's Fraction & Decimal Space: the line
// extends past one, the regroup switch fuses parts into wholes, and the record reads
// as a mixed number or an improper fraction to match. One is one: every whole is one
// Garden unit. No browser: the real tool module runs against the vendored Three.js,
// a stub shadow DOM, a stub 2D canvas and a real perspective camera.
//   node garden/tests/fraction-number-line.mjs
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
const { CUBE_EDGE } = await import('../units.js');

// A 2D canvas that records nothing: text is measured as 0.6 em per character.
function context2d() {
  let size = 10;
  return new Proxy(
    {
      set font(f) { size = Number(/(\d+(?:\.\d+)?)px/.exec(f)?.[1] ?? 10); },
      get font() { return size + 'px'; },
      measureText: (t) => ({ width: String(t).length * size * 0.6, actualBoundingBoxAscent: size * 0.7, actualBoundingBoxDescent: 0 }),
    },
    { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => ((o[k] = v), true) },
  );
}
globalThis.document = { createElement: () => ({ width: 300, height: 150, getContext: () => context2d() }) };

class El {
  constructor(id, html) {
    this.id = id;
    this.hidden = new RegExp(`id="${id}"[^>]*\\bhidden\\b`).test(html);
    this.checked = new RegExp(`id="${id}"[^>]*\\bchecked\\b`).test(html);
    this._value = '';
    this.attrs = {};
    this.style = {};
    this.dataset = {};
    this.innerHTML = '';
    this.textContent = '';
    this.listeners = {};
    const cls = new Set();
    this.classList = { toggle: (c, on = !cls.has(c)) => (on ? cls.add(c) : cls.delete(c), on), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) };
  }
  get value() { return this._value; }
  set value(v) { this._value = String(v); } // an input's value is always text
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  fire(type) { (this.listeners[type] || []).forEach((fn) => fn({ target: this })); }
  appendChild() {}
  replaceChildren() {}
  select() {}
  click() { this.fire('click'); }
}

async function load() {
  const W = 1000, H = 1000;
  const group = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(35, W / H, 0.05, 6000);
  const events = {}, els = new Map();
  let html = '';
  const ui = {
    activeElement: null,
    getElementById: (i) => (els.has(i) ? els.get(i) : (els.set(i, new El(i, html)), els.get(i))),
  };
  const ctx = {
    group, camera, MAX_ANISO: 1,
    canvas: { style: {}, focus() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: W, height: H }) },
    on: (type, fn) => (events[type] ??= []).push(fn),
    requestRender() {},
    controls(markup) { html = markup; return ui; },
    project: (p) => p.clone().applyMatrix4(group.matrixWorld).project(camera),
  };
  const { mount } = await import(pathToFileURL(root + 'tools/fraction-number-line.js').href);
  const api = mount(ctx);
  const aim = () => {
    const c = api.bounds().getCenter(new V3());
    camera.position.copy(new V3(-0.2, -0.78, 0.6).normalize().multiplyScalar(14).add(c));
    camera.lookAt(c);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
  };
  aim();
  const el = (i) => ui.getElementById(i);
  const fire = (type, e) => (events[type] || []).forEach((fn) => fn({ pointerId: 1, pointerType: 'mouse', preventDefault() {}, stopImmediatePropagation() {}, ...e }));
  const screen = (x) => {
    const v = new V3(x, -0.22, 0.165).applyMatrix4(group.matrixWorld).project(camera);
    return { clientX: ((v.x + 1) / 2) * W, clientY: ((1 - v.y) / 2) * H };
  };
  const type = (id, v) => { ui.activeElement = el(id); el(id).value = v; el(id).fire('input'); };
  const done = (id) => { ui.activeElement = null; el(id).fire('blur'); };
  const record = () => {
    const parts = [];
    if (!el('wholeIn').hidden) parts.push(el('wholeIn').value + ' ');
    if (!el('recFrac').hidden) parts.push(el('numIn').value + '/' + el('denIn').value);
    if (!el('decIn').hidden) parts.push(el('decIn').value);
    return parts.join('');
  };
  const summary = () => el('record').dataset.decimalPieces;
  const setBundle = (on) => { el('bundle').checked = on; el('bundle').fire('change'); };
  const partition = (d) => { el('partition').value = String(d); el('partition').fire('change'); };
  const pieces = () => group.children.find((c) => c.isGroup && c.children.every((m) => m.isMesh) && c !== group);
  return { api, el, fire, screen, type, done, record, summary, setBundle, partition, aim, group };
}

let failures = 0;
async function check(name, fn) {
  try { await fn(); console.log('PASS', name); }
  catch (e) { failures++; console.log('FAIL', name, String(e.stack || e).slice(0, 600)); }
}
const near = (a, b, what, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
const state = (t) => t.api.save();
const value = (t) => state(t).numerator / state(t).denominator;

await check('starts as before: 0 to 1, a fourth, regroup on', async () => {
  const t = await load();
  assert.equal(t.record(), '1/4');
  assert.equal(t.summary(), '0,0,0');
  assert.equal(t.el('bundleBox').hidden, false, 'the regroup switch shows for every partition');
  assert.equal(state(t).extended, false);
  near(t.api.bounds().max.x, 2.45, 'track end');
});

await check('past one: the line runs to 5, one Garden unit per whole', async () => {
  const t = await load();
  t.el('extend').click();
  assert.equal(t.el('extend').getAttribute('aria-pressed'), 'true');
  near(t.api.bounds().max.x, 6.45, 'track end');
  t.fire('keydown', { key: 'End' });
  near(value(t), 5, 'End reaches 5');
  near(t.api.targets().bead.x, 5, 'the bead sits at x = 5 units');
  t.fire('keydown', { key: 'ArrowRight' });
  near(value(t), 5, 'no further than 5');
  assert.equal(t.summary(), '5,0,0', 'five red wholes');
});

await check('regroup on: wholes fuse into unit cubes and the record is a mixed number', async () => {
  const t = await load();
  t.el('extend').click();
  t.type('numIn', '9');
  t.done('numIn');
  near(value(t), 2.25, 'nine fourths');
  assert.equal(t.record(), '2 1/4');
  assert.equal(t.summary(), '2,0,0');
  const g = t.group.children.find((c) => c.isGroup && c.children.some((m) => m.userData.decimalKind === 'one'));
  const cubes = g.children.filter((m) => m.userData.decimalKind === 'one');
  assert.deepEqual(cubes.map((c) => c.position.x), [0, 1], 'one cube per whole, one unit apart');
  const size = new THREE.Box3().setFromObject(cubes[0]).getSize(new V3());
  near(size.x, CUBE_EDGE, 'a whole is a unit cube', 1e-6);
  const rest = g.children.filter((m) => !m.userData.decimalKind);
  assert.equal(rest.length, 1, 'one fourth left over');
  near(rest[0].position.x, 2, 'the fourth starts at 2');
});

await check('a regrouped whole is one solid cube: the same plain red for every partition', async () => {
  const t = await load();
  t.el('extend').click();
  t.type('numIn', '5');
  t.done('numIn');
  const cube = (tt) => tt.group.children.flatMap((c) => c.children || []).find((m) => m.userData?.decimalKind === 'one');
  const fourths = cube(t).material;
  t.partition(16);
  assert.equal(cube(t).material, fourths, 'sixteenths fuse into the same plain whole as fourths');
  t.el('decimalMode').click();
  t.partition(100);
  assert.equal(cube(t).material, fourths, 'hundredths too');
  const src = String(fourths.onBeforeCompile);
  assert.ok(!/seamsX|vec3 sp/.test(src), 'no dividing lines across the whole');
});

await check('regroup off: every part stays a part and the record is improper', async () => {
  const t = await load();
  t.el('extend').click();
  t.type('numIn', '9');
  t.done('numIn');
  t.setBundle(false);
  assert.equal(t.record(), '9/4');
  assert.equal(t.summary(), '0,0,0');
  const g = t.group.children.find((c) => c.isGroup && c.children.length === 9);
  assert.ok(g, 'nine fourths on the line');
  assert.deepEqual(g.children.map((m) => m.position.x), [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
  t.setBundle(true);
  assert.equal(t.record(), '2 1/4', 'regrouping again reads mixed');
});

await check('typing a mixed number: the whole and the numerator', async () => {
  const t = await load();
  t.el('extend').click();
  t.type('numIn', '7');
  t.done('numIn');
  assert.equal(t.record(), '1 3/4');
  t.type('wholeIn', '3');
  t.done('wholeIn');
  assert.equal(t.record(), '3 3/4');
  t.type('numIn', '5');
  assert.ok(t.el('numIn').classList.contains('bad'), 'a mixed numerator stays under the denominator');
  t.done('numIn');
  assert.equal(t.record(), '3 3/4');
  t.type('denIn', '8');
  t.done('denIn');
  assert.equal(t.record(), '3 3/8', 'a new denominator keeps the whole and the numerator');
});

await check('0 to 1 refuses values past one', async () => {
  const t = await load();
  t.type('numIn', '5');
  assert.ok(t.el('numIn').classList.contains('bad'));
  t.done('numIn');
  assert.equal(t.record(), '1/4');
  t.el('decimalMode').click();
  t.type('decIn', '1.5');
  assert.ok(t.el('decIn').classList.contains('bad'));
});

await check('at exactly one with regroup on the record reads 1', async () => {
  const t = await load();
  t.fire('keydown', { key: 'End' });
  assert.equal(t.record(), '1 ');
  assert.equal(t.summary(), '1,0,0');
  t.setBundle(false);
  assert.equal(t.record(), '4/4');
});

await check('decimals: 1.3 is one whole and three tenth slabs, or thirteen slabs', async () => {
  const t = await load();
  t.el('extend').click();
  t.el('decimalMode').click();
  t.partition(10);
  t.type('decIn', '1.3');
  t.done('decIn');
  assert.equal(t.record(), '1.3');
  assert.equal(t.summary(), '1,3,0');
  assert.match(t.el('recRes').innerHTML, /<span>1<\/span>.*<span>3<\/span>.*<span>10<\/span>/);
  t.setBundle(false);
  assert.equal(t.summary(), '0,13,0');
  assert.match(t.el('recRes').innerHTML, /<span>13<\/span>.*<span>10<\/span>/);
});

await check('hundredths: 1.25 regroups into a whole, two tenths and five rods', async () => {
  const t = await load();
  t.el('extend').click();
  t.el('decimalMode').click();
  t.partition(100);
  t.type('decIn', '1.25');
  t.done('decIn');
  assert.equal(t.summary(), '1,2,5');
  t.setBundle(false);
  assert.equal(t.summary(), '0,0,125');
});

await check('the bead drags along the whole extended line', async () => {
  const t = await load();
  t.el('extend').click();
  t.aim();
  const a = t.screen(3.5);
  t.fire('pointerdown', a);
  t.fire('pointerup', a);
  near(value(t), 3.5, 'dragged to 3 1/2');
  assert.equal(t.record(), '3 2/4');
});

await check('shortening the line puts the value back on it', async () => {
  const t = await load();
  t.el('extend').click();
  t.type('numIn', '11');
  t.done('numIn');
  t.el('extend').click();
  near(value(t), 1, 'clamped to one');
  near(t.api.bounds().max.x, 2.45, 'track end');
});

await check('switching fraction to decimal and back keeps a value past one', async () => {
  const t = await load();
  t.el('extend').click();
  t.type('numIn', '5');
  t.done('numIn');
  t.el('decimalMode').click();
  assert.equal(t.record(), '1.25');
  t.el('fractionMode').click();
  assert.equal(t.record(), '1 1/4');
});

console.log(failures ? failures + ' FAILED' : 'all passed');
process.exit(failures ? 1 : 0);
