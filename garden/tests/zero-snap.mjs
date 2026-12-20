// Laying the Measure Bench against the Number Line, zero to zero, with no browser.
// The real tool modules run against the vendored Three.js and a stub canvas. Each tool is seated the
// way the Garden seats a flat tool: a root on the floor that carries position and heading, and the
// tool's group inside it, offset so the root sits at the middle of the tool's box.
//   node garden/tests/zero-snap.mjs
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
const { inFrontOf, layAgainst, REACH } = await import(pathToFileURL(root + 'zero-snap.js').href);
const { CM } = await import(pathToFileURL(root + 'tools/measure-bench.js').href);
const { shapeOf } = await import(pathToFileURL(root + 'anchors.js').href);

globalThis.matchMedia = () => ({ matches: true });
globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {};
globalThis.requestAnimationFrame ??= () => 0;
globalThis.performance ??= { now: () => Date.now() };
const ctx2d = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {}, width: 0 })), set: (o, k, v) => ((o[k] = v), true) });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };

class El {
  constructor(id) {
    this.id = id;
    this.attrs = {};
    this.dataset = {};
    this.listeners = {};
    this.hidden = false;
    this.disabled = false;
    this.value = '';
    this.innerHTML = this.textContent = this.title = '';
    this.style = {};
    this.classList = { toggle() {}, contains: () => false, add() {}, remove() {} };
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  getAttribute(k) {
    return this.attrs[k];
  }
  removeAttribute(k) {
    delete this.attrs[k];
  }
  toggleAttribute() {}
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  focus() {}
  blur() {}
  click() {
    (this.listeners.click || []).forEach((fn) => fn({ target: this, currentTarget: this }));
  }
}

// Seat a tool as the Garden does: root on the floor, group centred inside it.
async function seat(id, at, yaw = 0) {
  const group = new THREE.Group();
  const els = new Map();
  const ctx = {
    group,
    camera: new THREE.PerspectiveCamera(35, 1, 0.05, 6000),
    MAX_ANISO: 1,
    canvas: { style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 1000 }) },
    on() {},
    requestRender() {},
    controls: () => ({ host: {}, getElementById: (i) => (els.has(i) ? els.get(i) : (els.set(i, new El(i)), els.get(i))) }),
    localRay() {},
    hits: () => [],
    syncBounds() {},
    sizeHandle() {},
    screen: () => ({ x: 0, y: 0 }),
    project: (p) => p.clone(),
    unitsPerPixel: () => 0.01,
  };
  const { mount } = await import(pathToFileURL(root + 'tools/' + id + '.js').href);
  const api = mount(ctx);
  const r = new THREE.Group();
  r.add(group);
  group.position.copy(api.bounds().getCenter(new V3())).negate();
  group.position.z = -api.bounds().min.z;
  r.position.set(at[0], at[1], 0);
  r.rotation.z = yaw;
  r.updateMatrixWorld(true);
  return { id, api, root: r, group, section: 'Measuring', press: (i) => els.get(i)?.click() };
}
const shape = (t) => shapeOf(t);
function settle(t, others) {
  const fit = layAgainst(shape(t), others.map(shape));
  if (!fit) return null;
  t.root.position.set(fit.x, fit.y, 0);
  t.root.rotation.z = fit.yaw;
  t.root.updateMatrixWorld(true);
  return fit;
}
const world = (t, p) => p.clone().applyMatrix4(t.group.matrixWorld);
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (±${tol})`);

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

// Ten cubes on the line, and the bench showing its meter stick.
async function pair(lineAt, benchAt, lineYaw = 0, benchYaw = lineYaw) {
  const line = await seat('number-line', lineAt, lineYaw);
  const bench = await seat('measure-bench', benchAt, benchYaw);
  bench.press('front-meter');
  return { line, bench };
}
// Where the line's zero would have to sit for the bench to lie just behind it.
function behind(line, bench, slip = [0, 0]) {
  const lb = line.api.bounds(),
    bb = bench.api.bounds();
  const local = new V3(slip[0], lb.max.y - bb.min.y + slip[1], 0); // bench zero, in line-local units
  const benchZeroWorld = world(line, local);
  // the bench zero sits at the root plus the group offset, turned with the root
  const back = bench.group.position.clone().applyAxisAngle(new V3(0, 0, 1), bench.root.rotation.z);
  return [benchZeroWorld.x - back.x, benchZeroWorld.y - back.y];
}

await check('both tools work in Garden units: one unit is one cell, and 10 cm', async () => {
  const { line, bench } = await pair([0, 0], [0, 5]);
  assert.equal(line.group.getWorldScale(new V3()).x, 1, 'the line is never scaled');
  assert.equal(bench.group.getWorldScale(new V3()).x, 1, 'the bench group is never scaled');
  near(CM * 10, 1, 1e-12, 'ten centimetres');
  assert.ok(line.api.zero && bench.api.zero, 'both tools know where zero is');
});

await check('a bench dropped a little off lies against the back of the line, 0 under 0', async () => {
  const { line, bench } = await pair([0, 0], [0, 0]);
  const [x, y] = behind(line, bench, [0.7, 0.6]); // 7 cm to the right, 6 cm too far back
  bench.root.position.set(x, y, 0);
  bench.root.updateMatrixWorld(true);
  const fit = settle(bench, [line]);
  assert.ok(fit, 'it snaps');
  assert.equal(fit.side, 'back');
  near(world(bench, new V3(0, 0, 0)).x, world(line, new V3(0, 0, 0)).x, 1e-9, 'zero meets zero along the line');
  // every ten centimetres of the stick meets the end of a cube on the line
  for (let n = 0; n <= 10; n++) {
    const stick = world(bench, new V3(n * 10 * CM, 0, 0)),
      cell = world(line, new V3(n, 0, 0));
    near(stick.x, cell.x, 1e-9, `${n * 10} cm under the end of cube ${n}`);
  }
  // the facing edges touch: no gap, no overlap
  const lineBack = world(line, new V3(0, line.api.bounds().max.y, 0)).y,
    benchFront = world(bench, new V3(0, bench.api.bounds().min.y, 0)).y;
  near(benchFront, lineBack, 1e-9, 'the stick rests against the back edge of the tray');
});

await check('in front works too, and so does a turned pair', async () => {
  for (const yaw of [0, Math.PI / 2, -2.4]) {
    const { line, bench } = await pair([3, -2], [0, 0], yaw, yaw + 0.05);
    const lb = line.api.bounds(),
      bb = bench.api.bounds();
    // bench placed in front: its back edge 1.2 units short of the line's front edge, 1.1 units left
    const zeroLocal = new V3(-1.1, lb.min.y - bb.max.y - 1.2, 0);
    const zw = world(line, zeroLocal);
    const off = bench.group.position.clone().applyAxisAngle(new V3(0, 0, 1), bench.root.rotation.z);
    bench.root.position.set(zw.x - off.x, zw.y - off.y, 0);
    bench.root.updateMatrixWorld(true);
    const fit = settle(bench, [line]);
    assert.ok(fit, `snaps at yaw ${yaw}`);
    assert.equal(fit.side, 'front');
    near(fit.yaw, yaw, 1e-12, 'it takes the line’s heading');
    const toLine = (p) => line.group.worldToLocal(p.clone());
    near(toLine(world(bench, new V3(0, 0, 0))).x, 0, 1e-9, '0 under 0');
    near(toLine(world(bench, new V3(100 * CM, 0, 0))).x, 10, 1e-9, '100 cm under 10 cubes');
    near(toLine(world(bench, new V3(0, bb.max.y, 0))).y, lb.min.y, 1e-9, 'back edge on the front edge');
  }
});

await check('far away, or turned another way, nothing moves', async () => {
  const { line, bench } = await pair([0, 0], [0, 0]);
  const [x, y] = behind(line, bench, [REACH + 0.5, 0]);
  bench.root.position.set(x, y, 0);
  assert.equal(layAgainst(shape(bench), [shape(line)]), null, 'zero too far along');
  const [x2, y2] = behind(line, bench, [0, REACH + 0.5]);
  bench.root.position.set(x2, y2, 0);
  assert.equal(layAgainst(shape(bench), [shape(line)]), null, 'edges too far apart');
  const [x3, y3] = behind(line, bench);
  bench.root.position.set(x3, y3, 0);
  bench.root.rotation.z = Math.PI / 4;
  assert.equal(layAgainst(shape(bench), [shape(line)]), null, 'a quarter of a right angle off');
});

await check('the line laid against a resting bench lines up the same way', async () => {
  const { line, bench } = await pair([0, 0], [0, 0]);
  // put the bench behind exactly, then nudge the line instead
  const [x, y] = behind(line, bench);
  bench.root.position.set(x, y, 0);
  bench.root.updateMatrixWorld(true);
  line.root.position.x += 0.9;
  line.root.position.y -= 0.8;
  line.root.updateMatrixWorld(true);
  const fit = settle(line, [bench]);
  assert.ok(fit);
  assert.equal(fit.side, 'front');
  near(world(line, new V3(1, 0, 0)).x, world(bench, new V3(10 * CM, 0, 0)).x, 1e-9, 'one cube is 10 cm');
});

await check('direct additions align to the base and clear the whole group on a rotated dock', () => {
  const yaw = Math.PI / 3, c = Math.cos(yaw), s = Math.sin(yaw);
  const box = (min, max) => ({ min: {x: -4, y: min}, max: {x: 4, y: max} });
  const base = { pos: {x: 8, y: 12}, yaw, box: box(-2, 2), anchor: -3 };
  const member = { ...base, pos: {x: 8 + s*4, y: 12 - c*4} };
  const newTool = { ...base, anchor: 1, box: box(-1, 1) };
  const fit = inFrontOf(newTool, base, [base, member]);
  near(fit.yaw, yaw, 1e-9, 'heading');
  const dx = fit.x - base.pos.x, dy = fit.y - base.pos.y;
  near(c * dx + s * dy + newTool.anchor, base.anchor, 1e-9, 'same zero');
  near(-s * dx + c * dy + newTool.box.max.y, -6, 1e-9, 'touches only the leading edge');
});

console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
