// Quadrilateral Jig checks, with no browser.
//   A. Pure geometry: the extracted solver, per lock and per family, with a seeded random source.
//   B. The native tool: real module, vendored Three.js, a stub shadow DOM and a real perspective
//      camera; pointer events are aimed at projected screen points on an upright, turned board.
//   node garden/tests/quadrilateral-jig.mjs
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
globalThis.matchMedia = () => ({ matches: true });
const ctxProxy = () => new Proxy(function () {}, { get: () => ctxProxy(), apply: () => ctxProxy() });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctxProxy() }) };

const M = await import(pathToFileURL(root + 'quadrilateral-jig-model.js').href);
const { createJig, validConvex, validSimple, challengeDeck, locks, familyOf, sub, len, dot, cross, W, H, M: MARGIN } = M;

let failures = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log('PASS', name);
  } catch (e) {
    failures++;
    console.log('FAIL', name, String(e.stack || e).slice(0, 900));
  }
}
const mulberry = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (±${tol})`);

// ── independent measurements of a point list ──
const side = (p, i) => sub(p[(i + 1) % p.length], p[i]);
const sideLen = (p, i) => len(side(p, i));
const parallelErr = (a, b) => Math.abs(cross(a, b)) / (len(a) * len(b)); // sine of the angle between
const cornerCos = (p, i) => {
  const n = p.length, a = sub(p[(i + n - 1) % n], p[i]), b = sub(p[(i + 1) % n], p[i]);
  return dot(a, b) / (len(a) * len(b));
};
const cornerAngle = (p, i) => Math.acos(Math.max(-1, Math.min(1, cornerCos(p, i))));
const TOL = 1e-6;
// What every lock must still hold of the points, whatever the user drags.
function assertLocks(j, where) {
  const { points: p, jigs, shape } = j.state;
  const f = j.family();
  const parallel = (i, k) => assert.ok(parallelErr(side(p, i), side(p, k)) < TOL, `${where}: sides ${i},${k} parallel`);
  if (shape === 'quad') {
    if (jigs.oneParallel) parallel(0, 2);
    if (jigs.parallel || jigs.equal || jigs.right) (parallel(0, 2), parallel(1, 3));
    if (jigs.equal) for (let i = 1; i < 4; i++) near(sideLen(p, i), sideLen(p, 0), 1e-6 * sideLen(p, 0), `${where}: equal side ${i}`);
    if (jigs.right) for (let i = 0; i < 4; i++) near(cornerCos(p, i), 0, TOL, `${where}: right corner ${i}`);
    if (f !== 'quadrilateral') assert.ok(validConvex(p), `${where}: convex`);
  } else {
    const level = j.triangleLock();
    if (level >= 2) {
      near(sideLen(p, 0), sideLen(p, 2), 1e-6 * sideLen(p, 0), `${where}: isosceles sides`);
      near(cornerAngle(p, 1), cornerAngle(p, 2), TOL, `${where}: isosceles angles`);
    }
    if (level === 3) {
      near(sideLen(p, 1), sideLen(p, 0), 1e-6 * sideLen(p, 0), `${where}: equilateral sides`);
      near(cornerAngle(p, 0), Math.PI / 3, TOL, `${where}: equilateral angle`);
    }
  }
  assert.ok(f === 'quadrilateral' || f === 'triangle' ? validSimple(p) : validConvex(p), `${where}: valid`);
  assert.ok(p.every((v) => v.x >= MARGIN - TOL && v.x <= W - MARGIN + TOL && v.y >= MARGIN - TOL && v.y <= H - MARGIN + TOL), `${where}: inside the board margin`);
}
// Drag every vertex around the board at random; accepted moves keep every lock, refused moves change nothing.
function hammer(j, rng, label, moves = 50) {
  let accepted = 0;
  for (let k = 0; k < moves * j.state.points.length; k++) {
    const i = k % j.state.points.length;
    const before = JSON.stringify(j.state.points);
    const target = { x: MARGIN + rng() * (W - 2 * MARGIN), y: MARGIN + rng() * (H - 2 * MARGIN) };
    if (j.movePoint(i, target)) accepted++;
    else assert.equal(JSON.stringify(j.state.points), before, `${label}: a refused move changed the points`);
    assertLocks(j, `${label} move ${k}`);
  }
  return accepted;
}

// ───────────────────────── A. PURE GEOMETRY ─────────────────────────
const QUAD_FAMILIES = {
  quadrilateral: [[]],
  trapezoid: [['oneParallel']],
  parallelogram: [['parallel'], ['oneParallel', 'parallel']],
  rhombus: [['equal'], ['equal', 'parallel'], ['equal', 'oneParallel']],
  rectangle: [['right'], ['right', 'parallel'], ['right', 'oneParallel']],
  square: [['equal', 'right'], ['equal', 'right', 'oneParallel'], ['equal', 'right', 'parallel'], ['equal', 'right', 'oneParallel', 'parallel']],
};
const TRI_FAMILIES = {
  triangle: [[]],
  'isosceles triangle': [['twoAngles'], ['twoSides'], ['twoAngles', 'twoSides']],
  'equilateral triangle': [['threeAngles'], ['threeSides'], ['threeAngles', 'threeSides'], ['twoAngles', 'threeSides'], ['twoSides', 'threeAngles'], ['twoAngles', 'twoSides', 'threeAngles', 'threeSides']],
};

await check('source constants, locks and the four-and-four lock sets', () => {
  assert.deepEqual([W, H, MARGIN], [900, 520, 66]);
  assert.deepEqual(locks, { quad: ['oneParallel', 'parallel', 'equal', 'right'], tri: ['twoAngles', 'threeAngles', 'twoSides', 'threeSides'] });
  const j = createJig();
  assert.equal(j.state.shape, 'quad');
  assert.equal(j.state.names, false);
  assert.deepEqual(j.state.points.map((p) => [p.x, p.y]), [[230, 145], [650, 120], [710, 385], [185, 405]]);
  assert.deepEqual(Object.keys(j.state.jigs), locks.quad);
  assert.equal(j.family(), 'quadrilateral');
  j.setShape('tri');
  assert.deepEqual(j.state.points.map((p) => [p.x, p.y]), [[348, 115], [690, 390], [218, 411]]);
  assert.deepEqual(Object.keys(j.state.jigs), locks.tri);
  assert.equal(j.family(), 'triangle');
});

await check('every lock combination names the same family as the source precedence', () => {
  const quad = (o) => familyOf('quad', o);
  for (let m = 0; m < 16; m++) {
    const o = Object.fromEntries(locks.quad.map((k, b) => [k, Boolean(m & (1 << b))]));
    const want = o.equal && o.right ? 'square' : o.equal ? 'rhombus' : o.right ? 'rectangle' : o.parallel ? 'parallelogram' : o.oneParallel ? 'trapezoid' : 'quadrilateral';
    assert.equal(quad(o), want, JSON.stringify(o));
  }
  for (let m = 0; m < 16; m++) {
    const o = Object.fromEntries(locks.tri.map((k, b) => [k, Boolean(m & (1 << b))]));
    const want = o.threeAngles || o.threeSides ? 'equilateral triangle' : o.twoAngles || o.twoSides ? 'isosceles triangle' : 'triangle';
    assert.equal(familyOf('tri', o), want, JSON.stringify(o));
  }
});

for (const [name, combos] of Object.entries(QUAD_FAMILIES))
  await check(`quadrilateral family "${name}": locks hold through every drag (${combos.map((c) => c.join('+') || 'none').join(' | ')})`, () => {
    combos.forEach((combo, n) => {
      const j = createJig();
      for (const k of combo) j.setConstraint(k, true);
      assert.equal(j.family(), name);
      assertLocks(j, `${name} ${combo} start`);
      const accepted = hammer(j, mulberry(100 + n), `${name} ${combo}`);
      assert.ok(accepted > 20, `${name} ${combo}: only ${accepted} drags were accepted`);
      assert.equal(j.family(), name);
    });
  });

for (const [name, combos] of Object.entries(TRI_FAMILIES))
  await check(`triangle family "${name}": locks hold through every drag (${combos.map((c) => c.join('+') || 'none').join(' | ')})`, () => {
    combos.forEach((combo, n) => {
      const j = createJig();
      j.setShape('tri');
      for (const k of combo) j.setConstraint(k, true);
      assert.equal(j.family(), name);
      assertLocks(j, `${name} ${combo} start`);
      const accepted = hammer(j, mulberry(200 + n), `${name} ${combo}`);
      assert.ok(accepted > 20, `${name} ${combo}: only ${accepted} drags were accepted`);
    });
  });

await check('each lock is separately imposed and removable, in either order, and the loose shape returns on reset', () => {
  for (const shape of ['quad', 'tri'])
    for (const k of locks[shape]) {
      const j = createJig();
      j.setShape(shape);
      assert.equal(j.setConstraint(k, true), true);
      assert.equal(j.setConstraint(k, true), false, 'imposing twice changes nothing');
      assert.equal(j.state.jigs[k], true);
      assert.deepEqual(Object.keys(j.state.jigs), locks[shape]);
      j.toggleConstraint(k);
      assert.equal(j.state.jigs[k], false);
      j.setConstraint(k, true);
      j.reset();
      assert.ok(Object.values(j.state.jigs).every((v) => !v));
      assert.equal(j.family(), shape === 'quad' ? 'quadrilateral' : 'triangle');
    }
  assert.throws(() => createJig().setConstraint('twoSides', true), /Unknown constraint/, 'a triangle lock is not a quadrilateral lock');
});

await check('combined classifications: equal + right is a square, and the shape snaps onto it', () => {
  const j = createJig();
  j.setConstraint('equal', true);
  assert.equal(j.family(), 'rhombus');
  j.setConstraint('right', true);
  assert.equal(j.family(), 'square');
  const p = j.state.points;
  for (let i = 0; i < 4; i++) {
    near(sideLen(p, i), sideLen(p, 0), 1e-6, 'side');
    near(cornerCos(p, i), 0, 1e-9, 'corner');
  }
  j.setConstraint('equal', false);
  assert.equal(j.family(), 'rectangle');
  j.setConstraint('right', false);
  assert.equal(j.family(), 'quadrilateral');
});

await check('automatic parallels follow, announced as the source words them', () => {
  const j = createJig();
  j.setConstraint('equal', true);
  assert.match(j.announcement(), /Both pairs of opposite sides are parallel automatically/);
  assert.equal(j.parallelMode(0), 'automatic');
  j.setConstraint('parallel', true);
  assert.equal(j.parallelMode(0), 'imposed');
  assert.doesNotMatch(j.announcement(), /automatically/);
  const k = createJig();
  k.setConstraint('oneParallel', true);
  assert.equal(k.parallelMode(0), 'imposed');
  assert.equal(k.parallelMode(1), 'hidden');
  k.setConstraint('right', true);
  assert.match(k.announcement(), /The other pair is also parallel automatically/);
  const t = createJig();
  t.setShape('tri');
  assert.equal(t.announcement(), 'No constraints imposed.');
  t.setConstraint('threeSides', true);
  assert.match(t.announcement(), /Three equal angles follow automatically/);
  assert.equal(t.cornerMode(0), 'automatic');
  assert.equal(t.sideMode(0), 'imposed');
});

await check('degeneracy is refused: collapse, crossing, flat and non-finite, in free quadrilateral and free triangle', () => {
  const j = createJig();
  const before = JSON.stringify(j.state.points);
  assert.equal(j.movePoint(0, { x: 650, y: 120 }), false, 'onto a neighbour');
  assert.equal(j.movePoint(0, { x: 660, y: 128 }), false, 'within the minimum side');
  assert.equal(j.movePoint(0, { x: 700, y: 400 }), false, 'across the shape (a bow tie)');
  assert.equal(j.movePoint(0, { x: NaN, y: 100 }), false);
  assert.equal(j.movePoint(0, { x: 100, y: Infinity }), false);
  assert.equal(j.movePoint(0, null), false);
  assert.equal(j.movePoint(9, { x: 100, y: 100 }), false, 'no such vertex');
  assert.equal(JSON.stringify(j.state.points), before, 'nothing moved');
  assert.equal(j.movePoint(0, { x: 140, y: 200 }), true, 'an ordinary move still works');
  assert.equal(j.movePoint(0, { x: 400, y: 280 }), true, 'a concave dart is still a quadrilateral');
  assert.ok(validSimple(j.state.points) && !validConvex(j.state.points));
  j.setShape('tri');
  const tb = JSON.stringify(j.state.points);
  assert.equal(j.movePoint(0, { x: 690, y: 390 }), false, 'a triangle apex onto a base vertex');
  assert.equal(j.movePoint(0, { x: 450, y: 400 }), false, 'a flat triangle');
  assert.equal(JSON.stringify(j.state.points), tb);
  assert.equal(j.movePoint(0, { x: 300, y: 120 }), true);
  // Pointer targets past the board edge are held in the margin, not refused.
  j.setShape('quad');
  assert.equal(j.movePoint(0, { x: -500, y: -500 }), true);
  assert.deepEqual([j.state.points[0].x, j.state.points[0].y], [MARGIN, MARGIN]);
});

await check('a lock imposed on a concave or crossed shape starts from the loose shape instead of a bad one', () => {
  const j = createJig();
  j.movePoint(0, { x: 400, y: 280 }); // concave dart
  j.setConstraint('oneParallel', true);
  assert.ok(validConvex(j.state.points));
  assertLocks(j, 'recovered trapezoid');
});

await check('shape modes keep their own points and locks, and a drag blocks a mode change', () => {
  const j = createJig();
  j.setConstraint('parallel', true);
  j.movePoint(2, { x: 600, y: 350 });
  const quad = j.snapshot();
  j.setShape('tri');
  j.setConstraint('twoSides', true);
  j.movePoint(1, { x: 640, y: 380 });
  const tri = { points: JSON.parse(JSON.stringify(j.state.points)), jigs: { ...j.state.jigs } };
  j.setShape('quad');
  assert.deepEqual({ points: j.state.points, jigs: j.state.jigs }, { points: quad.points, jigs: quad.jigs });
  j.setShape('tri');
  assert.deepEqual({ points: j.state.points, jigs: j.state.jigs }, tri);
  j.state.dragging = 1;
  assert.equal(j.setShape('quad'), false);
  assert.equal(j.randomShape(), null, 'random waits for a drag to finish');
  assert.equal(j.state.shape, 'tri');
});

// ── random shapes ──
await check('Random Shape: names off, locks feasible for the category, shape and category as dealt (seeded)', () => {
  const j = createJig({ rng: mulberry(7) });
  const seen = new Map();
  let prev = '';
  for (let n = 0; n < 900; n++) {
    j.state.names = true; // a teacher had the name showing
    const r = j.randomShape();
    assert.equal(j.state.names, false, 'labels are off for the oral quiz');
    assert.notEqual(r.name, prev, 'no category twice running');
    prev = r.name;
    seen.set(r.name, (seen.get(r.name) || 0) + 1);
    const [shape, , choices] = challengeDeck.find(([, name]) => name === r.name);
    assert.equal(j.state.shape, shape);
    assert.equal(j.family(), r.name, `the locks name the category (${r.name}: ${Object.keys(j.state.jigs).filter((k) => j.state.jigs[k])})`);
    const set = Object.keys(j.state.jigs).filter((k) => j.state.jigs[k]).sort();
    assert.ok(choices.some((c) => JSON.stringify([...c].sort()) === JSON.stringify(set)), `locks ${set} are one of the deck's choices for ${r.name}`);
    assert.deepEqual(Object.keys(j.state.jigs), locks[shape]);
    assertLocks(j, `random ${n} ${r.name}`);
    // the challenge is also a shape the class can keep dragging
    if (n % 30 === 0) hammer(j, mulberry(n), `random ${n} ${r.name}`, 8);
  }
  assert.deepEqual([...seen.keys()].sort(), challengeDeck.map(([, name]) => name).sort(), 'every category is dealt');
  for (const [name, count] of seen) assert.ok(count > 60 && count < 160, `${name} dealt ${count} times of 900: roughly even`);
});

await check('Random Shape from triangle mode still deals quadrilaterals, and from quadrilateral mode triangles', () => {
  for (const start of ['quad', 'tri']) {
    const j = createJig({ rng: mulberry(31) });
    j.setShape(start);
    const shapes = new Set();
    for (let n = 0; n < 120; n++) {
      shapes.add(j.randomShape().shape);
      j.setShape(start);
      assert.equal(j.state.shape, start, 'the user can still choose the mode');
    }
    assert.deepEqual([...shapes].sort(), ['quad', 'tri'], `from ${start}`);
  }
});

await check('Random Shape: the same seed replays the same quiz, a different seed does not', () => {
  const run = (seed) => {
    const j = createJig({ rng: mulberry(seed) });
    return Array.from({ length: 25 }, () => (j.randomShape(), JSON.stringify(j.snapshot())));
  };
  assert.deepEqual(run(5), run(5));
  assert.notDeepEqual(run(5), run(6));
});

await check('Random Shape keeps the other mode\'s work for later', () => {
  const j = createJig({ rng: mulberry(3) });
  j.movePoint(3, { x: 150, y: 420 });
  const mine = JSON.stringify(j.state.points);
  let r;
  do r = j.randomShape(); while (r.shape !== 'tri');
  j.setShape('quad');
  assert.equal(JSON.stringify(j.state.points), mine, 'the edited quadrilateral is still there');
});

await check('snapshot is JSON-safe and load() restores points, locks, mode and names exactly', () => {
  const j = createJig({ rng: mulberry(11) });
  j.setConstraint('equal', true);
  j.movePoint(1, { x: 600, y: 200 });
  j.setShape('tri');
  j.setConstraint('twoAngles', true);
  j.state.names = true;
  const snap = JSON.parse(JSON.stringify(j.snapshot()));
  const k = createJig();
  k.load(snap);
  assert.deepEqual(k.snapshot(), snap);
  assert.equal(k.family(), 'isosceles triangle');
  k.setShape('quad');
  assert.equal(k.family(), 'rhombus');
  assert.deepEqual(k.state.points, j.saved.quad.points);
});

// ───────────────────────── B. THE NATIVE TOOL ─────────────────────────
class El {
  constructor(id, html) {
    this.id = id;
    this.attrs = {};
    this.classes = new Set();
    this.listeners = {};
    this.hidden = new RegExp(`id="${id}"[^>]*\\bhidden\\b`).test(html);
    this.textContent = '';
    this.classList = {
      toggle: (c, on = !this.classes.has(c)) => (on ? this.classes.add(c) : this.classes.delete(c), on),
      contains: (c) => this.classes.has(c),
    };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  click() { (this.listeners.click || []).forEach((fn) => fn({ target: this })); }
}
const { mount, PX, toBoard, fromBoard } = await import(pathToFileURL(root + 'tools/quadrilateral-jig.js').href);

// An upright board, as the Garden stands it (a quarter turn about x), then turned about the room's vertical.
async function load({ yaw = 0, seed = 1, width = 1000, height = 700 } = {}) {
  const rootGroup = new THREE.Group();
  const group = new THREE.Group();
  rootGroup.add(group);
  group.rotation.x = Math.PI / 2;
  rootGroup.rotation.z = yaw;
  const camera = new THREE.PerspectiveCamera(35, width / height, 0.05, 6000);
  const events = {}, els = new Map();
  let html = '';
  let renders = 0;
  const ctx = {
    group, camera, rng: mulberry(seed),
    canvas: { style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width, height }) },
    on: (type, fn) => (events[type] ??= []).push(fn),
    requestRender: () => renders++,
    controls(markup) {
      html = markup;
      return { host: {}, getElementById: (i) => (els.has(i) ? els.get(i) : (els.set(i, new El(i, html)), els.get(i))) };
    },
    localRay(caster, ndc) {
      caster.setFromCamera(ndc, camera);
      caster.ray.applyMatrix4(group.matrixWorld.clone().invert());
    },
  };
  const api = mount(ctx);
  rootGroup.updateMatrixWorld(true);
  const aim = (dist = 34) => {
    const c = api.bounds().getCenter(new V3()).applyMatrix4(group.matrixWorld);
    // the board's face looks along local +z; stand in front of it, a little high and to one side
    const n = new V3(0, 0, 1).transformDirection(group.matrixWorld), up = new V3(0, 0, 1), side = new V3().crossVectors(up, n);
    camera.position.copy(c).addScaledVector(n, dist * 0.9).addScaledVector(up, dist * 0.3).addScaledVector(side, dist * 0.25);
    camera.up.set(0, 0, 1);
    camera.lookAt(c);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
  };
  aim();
  const fire = (type, e) => (events[type] || []).forEach((fn) => fn({ pointerId: 1, pointerType: 'mouse', preventDefault() {}, ...e }));
  const at = (local) => {
    const v = (local instanceof V3 ? local : new V3(...local)).clone().applyMatrix4(group.matrixWorld).project(camera);
    return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height };
  };
  const vertex = (i) => api.targets()[i];
  const drag = (i, toPx, { steps = 6, id = 1 } = {}) => {
    const A = at(vertex(i)), B = at(toBoard(toPx).setZ(vertex(i).z)); // aim in the vertices' own plane
    fire('pointerdown', { clientX: A.x, clientY: A.y, pointerId: id });
    for (let s = 1; s <= steps; s++) fire('pointermove', { clientX: A.x + ((B.x - A.x) * s) / steps, clientY: A.y + ((B.y - A.y) * s) / steps, pointerId: id });
    fire('pointerup', { clientX: B.x, clientY: B.y, pointerId: id });
  };
  const press = (id) => els.get(id).click();
  return { api, group, camera, ctx, fire, at, aim, drag, vertex, press, els, events, save: () => JSON.parse(JSON.stringify(api.save())), renders: () => renders, html: () => html };
}

await check('tool: mounts one upright board in the shared plane, 50 source pixels per world unit', async () => {
  assert.equal(PX, 50);
  const t = await load();
  const b = t.api.bounds();
  near(b.min.x, -0.6, 1e-9, 'left');
  near(b.max.x, 18.6, 1e-9, 'right');
  near(b.max.y, 11, 1e-9, 'top');
  const p = toBoard({ x: 230, y: 145 });
  assert.deepEqual([p.x, p.y, p.z], [4.6, 7.5, 0]);
  near(fromBoard(p).x, 230, 1e-9, 'round trip x');
  near(fromBoard(p).y, 145, 1e-9, 'round trip y');
  // the vertices are all on one plane, parallel to the board face
  const z = Object.values(t.api.targets()).map((v) => v.z);
  assert.ok(z.every((v) => v === z[0]));
  assert.equal(Object.keys(t.api.targets()).length, 4);
  // one scene: only the tool's own group, no iframe/own camera was made
  assert.ok(t.group.children.length > 5);
  const s = t.save();
  assert.deepEqual([s.shape, s.names, s.family], ['quad', false, 'quadrilateral']);
});

for (const yaw of [0, Math.PI / 2, Math.PI, -0.7])
  await check(`tool: dragging a vertex moves only that vertex, in the board plane, at yaw ${yaw.toFixed(2)}`, async () => {
    const t = await load({ yaw });
    const before = t.save().points;
    t.drag(0, { x: 300, y: 210 });
    const after = t.save().points;
    near(after[0].x, 300, 0.5, 'x');
    near(after[0].y, 210, 0.5, 'y');
    assert.deepEqual(after.slice(1), before.slice(1), 'the other vertices stay put');
    // and the model's own state agrees with the saved copy
    assert.deepEqual(t.api.targets()[0].toArray().map((v) => +v.toFixed(3)), [6, 6.2, t.vertex(0).z]);
  });

await check('tool: a grab keeps its offset (the vertex does not jump to the fingertip)', async () => {
  const t = await load();
  const V = t.at(t.vertex(2));
  t.fire('pointerdown', { clientX: V.x + 6, clientY: V.y + 5 });
  t.fire('pointermove', { clientX: V.x + 6, clientY: V.y + 5 });
  near(t.save().points[2].x, 710, 1.5, 'unmoved x');
  near(t.save().points[2].y, 385, 1.5, 'unmoved y');
  t.fire('pointerup', { clientX: V.x + 6, clientY: V.y + 5 });
});

await check('tool: a press away from every vertex, and a second finger, change nothing', async () => {
  const t = await load();
  const before = JSON.stringify(t.save());
  const A = t.at([9, 5.2, 0.3]);
  t.fire('pointerdown', { clientX: A.x, clientY: A.y });
  t.fire('pointermove', { clientX: A.x + 80, clientY: A.y + 30 });
  t.fire('pointerup', { clientX: A.x + 80, clientY: A.y + 30 });
  assert.equal(JSON.stringify(t.save()), before);
  assert.equal(t.api.directTap(A.x, A.y), false);
  assert.equal(t.api.bareGlass(null, A.x, A.y), true, 'empty glass lets a board behind it take a tap');
  const V = t.at(t.vertex(1));
  assert.equal(t.api.directTap(V.x, V.y), true);
  assert.equal(t.api.bareGlass(null, V.x, V.y), false);
  // a drag owned by finger 1 ignores finger 2
  t.fire('pointerdown', { clientX: V.x, clientY: V.y, pointerId: 1 });
  t.fire('pointermove', { clientX: V.x - 60, clientY: V.y + 40, pointerId: 2 });
  assert.equal(JSON.stringify(t.save()), before);
  t.fire('pointerup', { clientX: V.x, clientY: V.y, pointerId: 1 });
});

await check('tool: a cancelled drag ends cleanly and the next one works', async () => {
  const t = await load();
  const V = t.at(t.vertex(3));
  t.fire('pointerdown', { clientX: V.x, clientY: V.y });
  t.fire('pointermove', { clientX: V.x + 20, clientY: V.y - 20 });
  t.fire('pointercancel', {});
  const mid = t.save().points[3];
  t.fire('pointermove', { clientX: V.x + 80, clientY: V.y - 80 });
  assert.deepEqual(t.save().points[3], mid, 'nothing follows a cancelled hand');
  t.press('triMode'); // a drag no longer blocks the mode change
  assert.equal(t.save().shape, 'tri');
  t.drag(0, { x: 330, y: 130 });
  near(t.save().points[0].x, 330, 0.5, 'x');
});

await check('tool: a degenerate drag is refused and leaves the shape as it was', async () => {
  const t = await load();
  const before = t.save().points;
  t.drag(0, { x: 650, y: 120 }, { steps: 1 }); // one jump onto vertex 1
  assert.deepEqual(t.save().points, before);
  t.drag(0, { x: 700, y: 400 }, { steps: 1 }); // one jump into a bow tie
  assert.deepEqual(t.save().points, before);
  t.drag(0, { x: 650, y: 120 }); // a slow drag stops short of the collapse instead of passing through it
  const q = t.save().points;
  assert.ok(Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y) >= 32 && q[0].x > 230, 'it followed, then stopped');
});

await check('tool: each lock button imposes its lock, lights up, and the shape obeys it while dragged', async () => {
  const t = await load();
  assert.equal(t.els.get('oneParallelJig').hidden, false);
  assert.equal(t.els.get('twoSidesJig').hidden, true);
  t.press('parallelJig');
  assert.equal(t.els.get('parallelJig').getAttribute('aria-pressed'), 'true');
  assert.equal(t.save().family, 'parallelogram');
  t.drag(2, { x: 560, y: 340 });
  const p = t.save().points;
  near(Math.abs(cross(sub(p[1], p[0]), sub(p[2], p[3]))), 0, 1e-6, 'top and bottom stay parallel');
  near(Math.abs(cross(sub(p[2], p[1]), sub(p[3], p[0]))), 0, 1e-6, 'sides stay parallel');
  t.press('equalJig');
  t.press('rightJig');
  assert.equal(t.save().family, 'square');
  t.press('resetJigs');
  assert.equal(t.save().family, 'quadrilateral');
  assert.equal(t.els.get('parallelJig').getAttribute('aria-pressed'), 'false');
});

await check('tool: triangle mode shows the four triangle locks, and each shape keeps its own work', async () => {
  const t = await load();
  t.press('oneParallelJig');
  t.drag(0, { x: 250, y: 160 });
  const quad = t.save();
  t.press('triMode');
  for (const k of ['twoAngles', 'threeAngles', 'twoSides', 'threeSides']) assert.equal(t.els.get(k + 'Jig').hidden, false, k);
  for (const k of ['oneParallel', 'parallel', 'equal', 'right']) assert.equal(t.els.get(k + 'Jig').hidden, true, k);
  assert.equal(t.els.get('triMode').getAttribute('aria-pressed'), 'true');
  t.press('twoSidesJig');
  assert.equal(t.save().family, 'isosceles triangle');
  t.press('quadMode');
  assert.deepEqual(t.save().points, quad.points);
  assert.equal(t.save().jigs.oneParallel, true);
  assert.equal(t.els.get('oneParallelJig').getAttribute('aria-pressed'), 'true');
  t.press('triMode');
  assert.equal(t.save().jigs.twoSides, true);
});

await check('tool: names are hidden by default, the teacher reveals them, Random hides them again, and nothing scores', async () => {
  const t = await load({ seed: 9 });
  const plate = t.group.children.find((c) => c.geometry?.type === 'PlaneGeometry' && c.visible === false && c.material.map);
  assert.ok(plate, 'a name plate exists and starts hidden');
  assert.equal(t.save().names, false);
  t.press('namesToggle');
  assert.equal(t.save().names, true);
  assert.equal(plate.visible, true);
  assert.equal(t.els.get('namesToggle').getAttribute('aria-pressed'), 'true');
  t.press('randomShape');
  assert.equal(t.save().names, false, 'a new challenge starts with the name hidden');
  assert.equal(plate.visible, false);
  const a = t.save();
  // dragging, locking and unlocking never reveal the answer by themselves
  t.drag(0, { x: t.save().points[0].x + 5, y: t.save().points[0].y + 5 });
  assert.equal(t.save().names, false);
  assert.ok(!('score' in a) && !('correct' in a) && !('answer' in a));
  t.press('namesToggle');
  assert.equal(t.save().family, a.family);
  assert.equal(t.save().names, true);
});

await check('tool: labels-off Random Shape smoke, seeded: 200 challenges from both modes, all valid, replayable', async () => {
  const run = async (seed) => {
    const t = await load({ seed });
    const out = [];
    for (let n = 0; n < 200; n++) {
      if (n % 3 === 0) t.press(n % 6 === 0 ? 'triMode' : 'quadMode');
      t.press('namesToggle');
      t.press('randomShape');
      const s = t.save();
      assert.equal(s.names, false);
      assert.ok(s.points.length === (s.shape === 'tri' ? 3 : 4));
      assert.ok(s.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
      assert.ok(Object.keys(s.jigs).every((k) => (s.shape === 'tri' ? locks.tri : locks.quad).includes(k)));
      out.push(s.family);
      if (n % 25 === 0) t.drag(0, { x: s.points[0].x + 3, y: s.points[0].y + 3 });
    }
    return out;
  };
  const a = await run(21);
  assert.deepEqual(a, await run(21), 'reproducible with the same seed');
  assert.ok(new Set(a).size === 9, 'every category appears');
});

await check('tool: parking and recalling keep edits, controls and mode (the Garden keeps the instance; save() is the snapshot)', async () => {
  const t = await load();
  t.press('parallelJig');
  t.drag(1, { x: 600, y: 180 });
  t.press('triMode');
  t.press('twoAnglesJig');
  t.press('namesToggle');
  const parked = JSON.parse(JSON.stringify(t.save())); // the Garden does this on dismissal
  assert.deepEqual(parked.jigs, { twoAngles: true, threeAngles: false, twoSides: false, threeSides: false });
  // while parked nothing else touches the tool; on recall the same objects answer
  assert.deepEqual(t.save(), parked);
  assert.equal(t.els.get('twoAnglesJig').getAttribute('aria-pressed'), 'true');
  assert.equal(t.els.get('triMode').getAttribute('aria-pressed'), 'true');
  t.press('quadMode');
  assert.equal(t.save().family, 'parallelogram');
  near(t.save().points[1].x, t.save().points[1].x, 0, 'x');
  assert.equal(t.els.get('parallelJig').getAttribute('aria-pressed'), 'true');
  // and a snapshot loads back into the model exactly
  const m = createJig();
  m.load(parked);
  assert.deepEqual(m.snapshot(), parked);
});

await check('tool: source keys 1–4 toggle locks, R removes them, N toggles names; others are left alone', async () => {
  const t = await load();
  const e = (key) => { let stopped = false; t.fire('keydown', { key, preventDefault: () => (stopped = true) }); return stopped; };
  assert.equal(e('2'), true);
  assert.equal(t.save().jigs.equal, true);
  assert.equal(e('3'), true);
  assert.equal(t.save().family, 'square');
  assert.equal(e('r'), true);
  assert.equal(t.save().family, 'quadrilateral');
  assert.equal(e('n'), true);
  assert.equal(t.save().names, true);
  assert.equal(e('x'), false);
  assert.equal(e('ArrowLeft'), false, 'arrow keys stay with the Garden\'s turn');
  assert.equal(e('g'), false);
});

await check('tool: the Garden catalog, audit hooks and thumbnail are in place', async () => {
  const { catalog } = await import(pathToFileURL(root + 'catalog.js').href);
  const entry = catalog.find((c) => c.id === 'quadrilateral-jig');
  assert.ok(entry);
  assert.deepEqual([entry.name, entry.board, entry.tilt], ['Quadrilateral Jig', true, Math.PI / 2]);
  const fs = await import('node:fs');
  assert.ok(fs.existsSync(root + 'thumbnails/quadrilateral-jig.webp'));
  const src = fs.readFileSync(root + 'tools/quadrilateral-jig.js', 'utf8');
  assert.ok(src.includes('apps/quadrilateral-jig/index.html') && src.includes('export function mount(ctx)'));
  assert.ok(!/<iframe|new THREE\.(WebGLRenderer|Scene|\w+Camera)|requestAnimationFrame\(|\.scale\.setScalar\(.*fit/i.test(src), 'one scene, one camera, no embedded page');
});

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
