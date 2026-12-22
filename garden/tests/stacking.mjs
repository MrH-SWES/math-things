// Stacking (Will, Dec 19-20): tools laid against each other anchor to anchor, zero to zero, pivot
// to pivot, or pivot to zero, and several tools sharing one dock seat. No browser: the real tool
// modules run against the vendored Three.js and a stub canvas, seated the way the Garden seats them
// (a root on the floor with position and heading; inside it the group, tilted upright for a board).
//   node garden/tests/stacking.mjs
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
const { layAgainst, REACH } = await import(pathToFileURL(root + 'zero-snap.js').href);
const { CM } = await import(pathToFileURL(root + 'tools/measure-bench.js').href);
const { shapeOf, anchorOf, ANCHORS } = await import(pathToFileURL(root + 'anchors.js').href);
const { catalog, sections } = await import(pathToFileURL(root + 'catalog.js').href);
const { relative, place, union } = await import(pathToFileURL(root + 'stack.js').href);
const { footprint } = await import(pathToFileURL(root + 'placement.js').href);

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


// Any DOM call a tool makes while mounting is answered with another quiet element.
const loose = (el) => new Proxy(el, { get: (o, k) => (k in o || typeof k === 'symbol' ? o[k] : k === 'children' || k === 'childNodes' ? [] : k === 'querySelectorAll' || k === 'getElementsByTagName' ? () => [] : (...a) => loose(new El(String(k)))) });
const plainCanvas = globalThis.document.createElement;
globalThis.document.createElement = (tag) => (tag === 'canvas' ? plainCanvas(tag) : loose(new El(tag)));
globalThis.getComputedStyle ??= () => loose(new El('style'));
globalThis.innerWidth ??= 1000;
globalThis.innerHeight ??= 800;
const entry = (id) => catalog.find((e) => e.id === id);
// Seat a tool as the Garden does: root on the floor, group (tilted if a board) centred inside it.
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
    controls: () => ({ host: loose(new El('host')), getElementById: (i) => (els.has(i) ? els.get(i) : (els.set(i, loose(new El(i))), els.get(i))), querySelector: () => loose(new El('q')), querySelectorAll: () => [] }),
    localRay() {},
    hits: () => [],
    syncBounds() {},
    sizeHandle() {},
    screen: () => ({ x: 0, y: 0 }),
    project: (p) => p.clone(),
    unitsPerPixel: () => 0.01,
    eye: () => new V3(0, -10, 10),
  };
  const { mount } = await import(pathToFileURL(root + 'tools/' + id + '.js').href);
  const api = mount(ctx);
  const e = entry(id);
  const r = new THREE.Group();
  r.add(group);
  group.rotation.x = e.tilt;
  group.updateMatrix();
  const box = api.bounds().clone().applyMatrix4(group.matrix);
  group.position.set(-box.getCenter(new V3()).x, -box.getCenter(new V3()).y, e.board ? 3 - box.min.z : -box.min.z);
  r.position.set(at[0], at[1], 0);
  r.rotation.z = yaw;
  r.updateMatrixWorld(true);
  return { ...e, api, root: r, group, out: true, press: (i) => els.get(i)?.click() };
}
function settle(t, others) {
  const fit = layAgainst(shapeOf(t), others.map(shapeOf));
  if (!fit) return null;
  t.root.position.set(fit.x, fit.y, 0);
  t.root.rotation.z = fit.yaw;
  t.root.updateMatrixWorld(true);
  return fit;
}
const anchorWorld = (t) => anchorOf(t).point.clone().applyMatrix4(t.group.matrixWorld);
// The two tools' facing edges on the floor, in `o`'s root frame.
function edges(t, o) {
  const s = shapeOf(t), so = shapeOf(o);
  const c = Math.cos(o.root.rotation.z), sn = Math.sin(o.root.rotation.z);
  const dy = -sn * (t.root.position.x - o.root.position.x) + c * (t.root.position.y - o.root.position.y);
  const dx = c * (t.root.position.x - o.root.position.x) + sn * (t.root.position.y - o.root.position.y);
  return { t: { min: dy + s.box.min.y, max: dy + s.box.max.y }, o: so.box, along: o.group.worldToLocal(anchorWorld(t)).x, dx };
}
// Drop `t` near `o`'s anchor, `slip` off, on the given side, then let go.
function dropNear(t, o, side, slip = [0.8, 0.7]) {
  const s = shapeOf(t), so = shapeOf(o);
  // root-local x of t's root so its anchor is at o's anchor + slip, and its edge slip past o's edge
  const x = so.anchor - s.anchor + slip[0];
  const y = side === 'front' ? so.box.min.y - s.box.max.y - slip[1] : so.box.max.y - s.box.min.y + slip[1];
  const c = Math.cos(o.root.rotation.z), sn = Math.sin(o.root.rotation.z);
  t.root.position.set(o.root.position.x + c * x - sn * y, o.root.position.y + sn * x + c * y, 0);
  t.root.rotation.z = o.root.rotation.z + 0.06;
  t.root.updateMatrixWorld(true);
  return settle(t, [o]);
}
function lined(t, o, side, what) {
  const fit = dropNear(t, o, side);
  assert.ok(fit, what + ': it snaps');
  assert.equal(fit.side, side, what + ': side');
  const e = edges(t, o);
  near(e.along, o.group.worldToLocal(anchorWorld(o)).x, 1e-9, what + ': anchor meets anchor along the tools');
  if (side === 'front') near(e.t.max, e.o.min.y, 1e-9, what + ': back edge on the front edge');
  else near(e.t.min, e.o.max.y, 1e-9, what + ': front edge on the back edge');
}

await check('every stacking tool has an anchor of the right kind; machines and loose objects have none', async () => {
  for (const [name, ids] of sections) {
    for (const id of ids) {
      const t = { ...entry(id), api: {} };
      const a = ['fraction-lab', 'fraction-pieces'].includes(id) ? ANCHORS[id] : anchorOf(t);
      if (name === 'Machines' || id === 'zooming-number-line' || id === 'place-value-blocks-original') assert.equal(anchorOf(t), null, id + ' never stacks');
      else if (['the-dial', 'protractor', 'pan-balance', 'polygon-jig', 'fraction-pieces', 'number-bond', 'liquid-volume', 'money', 'balance-scale', 'place-value-cards', 'rounding-waves', 'pattern-blocks', 'symmetry-fold', 'solids', 'cardinality-table', 'spinner-dice', 'color-sorter', 'pair-sorter', 'nets', 'circles', 'crossing-lines', 'slicing-solids', 'chance-lab', 'euclids-playground', 'puzzle-cube'].includes(id)) assert.equal(a.kind ?? a[0], 'pivot', id + ' is held at its centre');
      else assert.equal(a.kind ?? a[0], 'zero', id + ' is held at its zero, front-left ("zero is zero")');
    }
  }
});

await check('a number line on the floor lies in front of a standing Array Board, 0 under 0', async () => {
  for (const yaw of [0, 1.1]) {
    const board = await seat('array-architect-3d', [4, 2], yaw);
    const line = await seat('number-line', [0, 0], yaw);
    lined(line, board, 'front', 'line before board at ' + yaw);
    // Cell n of the table ends where cube n of the line ends: same size, nothing scaled.
    for (const n of [1, 5, 12]) near(board.group.worldToLocal(new V3(n, 0, 0).applyMatrix4(line.group.matrixWorld)).x, n, 1e-9, 'cube ' + n);
  }
});

await check('the fraction number line lies in front of the number line, zero to zero', async () => {
  const line = await seat('number-line', [0, 0], 0.4);
  const frac = await seat('fraction-number-line', [0, 0], 0.4);
  lined(frac, line, 'front', 'fraction line before number line');
});

await check('the Protractor stands in front of The Dial, centre on centre', async () => {
  const dial = await seat('the-dial', [0, 0], -0.7);
  const prot = await seat('protractor', [0, 0], -0.7);
  lined(prot, dial, 'front', 'protractor before dial');
});

await check('pivot to zero: the Protractor\'s centre over the number line\'s 0, and the Pan Balance\'s fulcrum too', async () => {
  const line = await seat('number-line', [0, 0], 0);
  const prot = await seat('protractor', [0, 0], 0);
  lined(prot, line, 'back', 'protractor behind the line');
  const bal = await seat('pan-balance', [0, 0], 0);
  lined(bal, line, 'back', 'balance behind the line');
});

await check('Number Bond is held at its middle: centre over the Ten Frame\'s 0, and on The Dial\'s centre', async () => {
  const frame = await seat('ten-frame', [0, 0], 0);
  const bond = await seat('number-bond', [0, 0], 0);
  lined(bond, frame, 'back', 'bond behind the ten frame');
  const dial = await seat('the-dial', [0, 0], 0.4);
  const bond2 = await seat('number-bond', [0, 0], 0.4);
  lined(bond2, dial, 'front', 'bond before the dial');
});

await check('Hundred Chart is held at its zero: the Number Line in front, 7 under 7, 17, 27 …', async () => {
  const chart = await seat('hundred-chart', [0, 0], 0.3);
  const line = await seat('number-line', [0, 0], 0.3);
  lined(line, chart, 'front', 'line before the chart');
  // the chart's 7 and the line's seventh cube share one centre along the tools
  const along = chart.group.worldToLocal(anchorWorld(line)).x;
  near(along, 0, 1e-9, 'zero meets zero');
  near(chart.api.targets().n97.x - along, 6.5, 1e-9, 'the seventh column is the seventh cube');
  const frame = await seat('ten-frame', [0, 0], 0);
  const chart2 = await seat('hundred-chart', [0, 0], 0);
  lined(chart2, frame, 'back', 'chart behind the ten frame');
});

await check('Liquid Volume is held at the middle of its counter: the Pan Balance behind it, centre on centre', async () => {
  const set = await seat('liquid-volume', [0, 0], 0.2);
  const bal = await seat('pan-balance', [0, 0], 0.2);
  lined(bal, set, 'back', 'balance behind the containers');
  const line = await seat('number-line', [0, 0], 0);
  const set2 = await seat('liquid-volume', [0, 0], 0);
  lined(set2, line, 'back', 'containers behind the line, the counter\'s middle over 0');
});

await check('Money is held at the middle of its drawer: the Pan Balance behind it, centre on centre', async () => {
  const set = await seat('money', [0, 0], 0.2);
  const bal = await seat('pan-balance', [0, 0], 0.2);
  lined(bal, set, 'back', 'balance behind the money');
  const line = await seat('number-line', [0, 0], 0);
  const set2 = await seat('money', [0, 0], 0);
  lined(set2, line, 'back', 'money behind the line, the drawer\'s middle over 0');
});

await check('Fraction Pieces is circles only and is held at the middle of its circles (Dec 20)', async () => {
  const line = await seat('number-line', [0, 0], 0);
  const pieces = await seat('fraction-pieces', [0, 0], 0);
  const a = anchorOf(pieces);
  assert.equal(a.kind, 'pivot', 'held at its centre');
  const box = pieces.api.bounds();
  assert.ok(a.point.x > box.min.x && a.point.x < box.max.x, 'the pivot is on the tool');
  const kinds = new Set();
  pieces.group.traverse((o) => { if (o.userData.mini) kinds.add(o.userData.mini.kind); if (o.userData.piece) kinds.add(o.userData.piece.kind); });
  assert.deepEqual([...kinds], ['wedge'], 'only wedges in the dispensers');
  lined(pieces, line, 'back', 'circles behind the line, centre over 0');
});

await check('far away, or turned another way, nothing snaps', async () => {
  const dial = await seat('the-dial', [0, 0], 0);
  const prot = await seat('protractor', [0, 0], 0);
  assert.equal(dropNear(prot, dial, 'front', [REACH + 0.4, 0]), null, 'centres too far apart');
  assert.equal(dropNear(prot, dial, 'front', [0, REACH + 0.4]), null, 'edges too far apart');
  prot.root.rotation.z = 0.5;
  assert.equal(layAgainst(shapeOf(prot), [shapeOf(dial)]), null, 'turned another way');
});

await check('a stack keeps its shape when its dock moves it, and one pad covers it all', async () => {
  const board = await seat('array-architect-3d', [4, 2], 0.3);
  const line = await seat('number-line', [0, 0], 0.3);
  dropNear(line, board, 'front', [0, 0]);
  const pose = (t) => ({ x: t.root.position.x, y: t.root.position.y, yaw: t.root.rotation.z });
  const rel = relative(pose(board), pose(line));
  const before = line.group.worldToLocal(anchorWorld(board).clone()).x;
  // the dock turns the board and moves it; the line rides along
  board.root.rotation.z = 2.2;
  board.root.position.set(-7, 9, 0);
  board.root.updateMatrixWorld(true);
  const p = place(pose(board), rel);
  line.root.position.set(p.x, p.y, 0);
  line.root.rotation.z = p.yaw;
  line.root.updateMatrixWorld(true);
  near(line.group.worldToLocal(anchorWorld(board).clone()).x, before, 1e-9, 'still 0 under 0');
  const u = union([footprint(board), footprint(line)], board.root.rotation.z);
  const fb = footprint(board), fl = footprint(line);
  assert.ok(u.width >= 2 * fb.radius(fb.x) - 1e-9 && u.depth >= 2 * fb.radius(fb.y) + 2 * fl.radius(fl.y) - 1e-6, 'the pad holds both');
});

await check('every zero tool mounts, knows its zero, and lies in front of the number line 0 under 0', async () => {
  for (const id of ['volume-space', 'exponent-understander', 'multiple-stacks', 'division-architect-3d', 'fraction-tabletop', 'fraction-lab', 'bar-model-3d', 'ten-frame', 'rekenrek', 'hundred-chart']) {
    const line = await seat('number-line', [0, 0], 0.2);
    const t = await seat(id, [0, 0], 0.2);
    const a = anchorOf(t);
    assert.ok(a && a.kind === 'zero', id + ' has a zero');
    const box = t.api.bounds();
    assert.ok(a.point.x >= box.min.x - 1e-9 && a.point.x <= box.max.x + 1e-9, id + ': its zero is on the tool');
    lined(t, line, 'back', id + ' behind the line');
  }
});

await check('in the docks: a tool laid against a seated one shares its dock, moves with it, and leaves cleanly', async () => {
  globalThis.innerWidth = 1000;
  globalThis.innerHeight = 800;
  globalThis.document.body ??= loose(new El('body'));
  const { createDocks } = await import(pathToFileURL(root + 'docks.js').href);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 6000);
  camera.position.set(0, -40, 30);
  const tools = [];
  const make = globalThis.document.createElement;
  globalThis.document.createElement = (tag) => {
    const el = make(tag);
    if (tag === 'div') Object.defineProperty(el, 'children', { value: [0, 1, 2].map((i) => loose(new El('b' + i))) });
    return el;
  };
  const docks = createDocks({
    scene: new THREE.Scene(),
    controls: { target: new V3(), frame() {}, flight: null },
    camera,
    live: () => tools,
    invalidate() {},
    busy: () => false,
    atFloor: () => new V3(0, 0, 0),
    occupied: () => [],
    reduced: { matches: true },
  });
  globalThis.document.createElement = make;
  const board = await seat('array-architect-3d', [0, 0], 0);
  const line = await seat('number-line', [30, 30], 0);
  tools.push(board, line);
  docks.enable();
  assert.ok(docks.seat(board), 'the board takes a dock');
  const k = board.seat;
  const padBefore = docks.inspect().slots[k].dims;
  // put the line just in front of the board, as the snap leaves it, then join
  line.root.rotation.z = board.root.rotation.z;
  dropNear(line, board, 'front', [0, 0]);
  const gap = line.group.worldToLocal(anchorWorld(board).clone()).x;
  assert.ok(docks.stack(line, board), 'the line joins the board\'s dock');
  assert.equal(line.seat, k);
  const slot = docks.inspect().slots[k];
  assert.deepEqual(slot.tool.stack, ['number-line'], 'one dock, two tools');
  assert.ok(slot.dims[1] > padBefore[1] - 1e-9, 'the pad is at least as deep');
  near(line.group.worldToLocal(anchorWorld(board).clone()).x, gap, 1e-9, 'still 0 under 0 after the dock settles');
  // the pad's middle is the middle of the whole stack
  const c = slot.tool.centre;
  near(Math.hypot(c[0] - slot.pos[0], c[1] - slot.pos[1]), 0, 1e-6, 'the stack is centred on its pad');
  // a machine cannot join
  const machine = { id: 'addition-machine', section: 'Machines', out: true, api: {} };
  assert.equal(anchorOf(machine), null);
  // taking the line off leaves the board where it was
  const at = board.root.position.clone();
  docks.release(line);
  assert.equal(line.seat, undefined);
  assert.deepEqual(docks.inspect().slots[k].tool.stack, []);
  near(board.root.position.distanceTo(at), 0, 1e-12, 'the board did not move');
  // put it back, then the board leaves: the line keeps the dock and nothing moves
  docks.stack(line, board);
  const lineAt = line.root.position.clone();
  docks.release(board);
  assert.equal(docks.occupant(k), line, 'the line holds the dock now');
  assert.equal(line.stackedOn, undefined);
  near(line.root.position.distanceTo(lineAt), 0, 1e-12, 'the line did not move');
});

console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
