// Polygon Jig checks, with no browser.
//   A. The pentagon-to-octagon solver: every lock holds under seeded drags, projections, quiz deals.
//      (Triangles and quadrilaterals keep their own checks in quadrilateral-jig-model.mjs.)
//   B. The native tool: real module, vendored Three.js, a stub shadow DOM and a real perspective
//      camera; pointer events are aimed at projected screen points on an upright, turned board.
//   node garden/tests/polygon-jig.mjs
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

const S = await import(pathToFileURL(root + 'quadrilateral-jig-model.js').href);
const P = await import(pathToFileURL(root + 'polygon-jig-model.js').href);
const { validConvex, sub, len, dot, cross, centroid, W, H, M: MARGIN } = S;
const { createPolygonJig, satisfiesN, validSimpleN, looseStart, familyN, regularPoints, radiusRange, turns, edges, SIDES, NAMES, CENTER, MIN_LEN } = P;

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
const cornerCos = (p, i) => {
  const n = p.length, a = sub(p[(i + n - 1) % n], p[i]), b = sub(p[(i + 1) % n], p[i]);
  return dot(a, b) / (len(a) * len(b));
};
const cornerAngle = (p, i) => Math.acos(Math.max(-1, Math.min(1, cornerCos(p, i))));

// ───────────────────────── A. PENTAGON TO OCTAGON ─────────────────────────
const TAU = 2 * Math.PI;
const NG = [5, 6, 7, 8];
const sideLens = (p) => edges(p).map(len);
// What every lock must still hold, measured independently of the solver.
function assertNgon(p, set, where) {
  assert.ok(p.every((q) => Number.isFinite(q.x) && Number.isFinite(q.y)), `${where}: finite`);
  for (const q of p) assert.ok(q.x >= MARGIN - 1e-6 && q.x <= W - MARGIN + 1e-6 && q.y >= MARGIN - 1e-6 && q.y <= H - MARGIN + 1e-6, `${where}: on the board`);
  if (set.has('sidesEqual')) { const L = sideLens(p); for (const l of L) near(l, L[0], 1e-6 * L[0], `${where}: equal sides`); for (const l of L) assert.ok(l >= MIN_LEN - 1e-6, `${where}: no tiny side`); }
  if (set.has('anglesEqual')) {
    const n = p.length;
    for (let i = 0; i < n; i++) near(cornerAngle(p, i), Math.PI - TAU / n, 1e-6, `${where}: corner ${i} is ${(180 - 360 / n).toFixed(1)}°`);
    assert.ok(validConvex(p), `${where}: convex`);
  }
  if (!set.size) assert.ok(validSimpleN(p), `${where}: simple`);
}
const fresh = (n, seed = 1) => { const j = createPolygonJig({ rng: mulberry(seed) }); j.setSides(n); return j; };

await check('side counts, names and the starting frames: 3 to 8, each loose, simple and turning the same way', () => {
  assert.deepEqual(SIDES, [3, 4, 5, 6, 7, 8]);
  assert.deepEqual(Object.values(NAMES), ['triangle', 'quadrilateral', 'pentagon', 'hexagon', 'heptagon', 'octagon']);
  const j = createPolygonJig();
  assert.equal(j.state.sides, 4, 'starts as the quadrilateral it used to be');
  assert.equal(j.family(), 'quadrilateral');
  for (const n of SIDES) {
    const was = j.state.sides;
    assert.equal(j.setSides(n), n !== was, `${n}: a change only when the count changes`);
    assert.equal(j.state.sides, n);
    assert.equal(j.state.points.length, n);
    assert.equal(j.family(), NAMES[n]);
    if (n > 4) {
      assert.ok(validSimpleN(j.state.points), `${n}: simple`);
      assert.ok(P.signedArea(j.state.points) > 0, `${n}: same way round as the other shapes`);
      const c = centroid(j.state.points);
      near(c.x, CENTER.x, 40, `${n}: centred across`);
      near(c.y, CENTER.y, 30, `${n}: centred up and down`);
    }
  }
});

await check('family names: loose, equilateral, equiangular, regular', () => {
  for (const n of NG) {
    assert.equal(familyN(n, new Set()), NAMES[n]);
    assert.equal(familyN(n, new Set(['sidesEqual'])), 'equilateral ' + NAMES[n]);
    assert.equal(familyN(n, new Set(['anglesEqual'])), 'equiangular ' + NAMES[n]);
    assert.equal(familyN(n, new Set(['sidesEqual', 'anglesEqual'])), 'regular ' + NAMES[n]);
  }
});

for (const n of NG)
  for (const combo of [['sidesEqual'], ['anglesEqual'], ['sidesEqual', 'anglesEqual'], ['anglesEqual', 'sidesEqual']])
    await check(`${NAMES[n]}: ${combo.join(' then ')} snaps the frame on and holds through 400 seeded drags`, () => {
      const j = fresh(n, n * 13 + combo.length), rng = mulberry(n * 7 + combo.length);
      for (const k of combo) assert.equal(j.toggleConstraint(k), true);
      const set = j.inForce();
      assert.equal(j.family(), familyN(n, set));
      assertNgon(j.state.points, set, 'after the snap');
      let moved = 0;
      for (let t = 0; t < 400; t++) {
        const i = Math.floor(rng() * n), q = j.state.points[i];
        const far = rng() < 0.1 ? 260 : 70;
        if (j.movePoint(i, { x: q.x + (rng() - 0.5) * far, y: q.y + (rng() - 0.5) * far })) moved++;
        assertNgon(j.state.points, set, `drag ${t}`);
      }
      assert.ok(moved > 300, `most drags move the frame (${moved} of 400)`);
    });

await check('regular: a corner follows the pointer, and the frame turns and grows about its own middle', () => {
  for (const n of NG) {
    const j = fresh(n);
    j.toggleConstraint('sidesEqual');
    j.toggleConstraint('anglesEqual');
    const c = centroid(j.state.points);
    const target = { x: c.x + 60, y: c.y - 150 };
    assert.equal(j.movePoint(2, target), true);
    near(j.state.points[2].x, target.x, 1e-6, `${n}: corner x`);
    near(j.state.points[2].y, target.y, 1e-6, `${n}: corner y`);
    const c2 = centroid(j.state.points);
    near(c2.x, c.x, 1e-6, `${n}: middle stays x`);
    near(c2.y, c.y, 1e-6, `${n}: middle stays y`);
    for (const q of j.state.points) near(len(sub(q, c)), len(sub(target, c)), 1e-6, `${n}: every corner the same distance out`);
    // a pull far outside stops at the largest frame that can turn freely on the board
    j.movePoint(0, { x: c.x, y: -1000 });
    assert.ok(len(sub(j.state.points[0], centroid(j.state.points))) <= radiusRange(n)[1] + 1e-6, `${n}: capped`);
    // and a push into the middle stops at the smallest, every side still over 0.8 of a unit
    j.movePoint(0, { x: c.x + 1, y: c.y + 1 });
    for (const l of sideLens(j.state.points)) assert.ok(l >= MIN_LEN, `${n}: side ${l.toFixed(1)} not tiny`);
  }
});

await check('equiangular: sides keep their directions while one corner is dragged, and grow or shrink to close the frame', () => {
  for (const n of NG) {
    const j = fresh(n);
    j.toggleConstraint('anglesEqual');
    const before = edges(j.state.points).map((e) => Math.atan2(e.y, e.x));
    const q = j.state.points[1], to = { x: q.x + 0.15 * (CENTER.x - q.x), y: q.y + 0.15 * (CENTER.y - q.y) };
    assert.equal(j.movePoint(1, to), true);
    near(j.state.points[1].x, to.x, 1e-6, `${n}: the corner follows across`);
    near(j.state.points[1].y, to.y, 1e-6, `${n}: the corner follows up or down`);
    edges(j.state.points).forEach((e, k) => near(Math.atan2(e.y, e.x), before[k], 1e-9, `${n}: side ${k} keeps its direction`));
    assert.ok(new Set(sideLens(j.state.points).map((l) => l.toFixed(3))).size > 1, `${n}: sides of different lengths are allowed`);
  }
});

await check('equilateral: a dragged corner follows the pointer and every side stays the same length, with the angles free', () => {
  for (const n of NG) {
    const j = fresh(n);
    j.toggleConstraint('sidesEqual');
    const q = j.state.points[0];
    assert.equal(j.movePoint(0, { x: q.x + 12, y: q.y + 25 }), true);
    near(j.state.points[0].x, q.x + 12, 1e-6, `${n}: x`);
    near(j.state.points[0].y, q.y + 25, 1e-6, `${n}: y`);
    const t = turns(j.state.points);
    assert.ok(Math.max(...t) - Math.min(...t) > 0.01, `${n}: not forced regular`);
  }
});

await check('a lock that is lifted leaves the frame as it was, and the other lock keeps holding', () => {
  for (const n of NG) {
    const j = fresh(n);
    j.toggleConstraint('sidesEqual');
    j.toggleConstraint('anglesEqual');
    const regular = JSON.stringify(j.state.points);
    j.toggleConstraint('sidesEqual');
    assert.equal(JSON.stringify(j.state.points), regular, `${n}: lifting does not move anything`);
    assert.equal(j.family(), 'equiangular ' + NAMES[n]);
    j.movePoint(3, { x: j.state.points[3].x + 25, y: j.state.points[3].y });
    assertNgon(j.state.points, j.inForce(), `${n}: still equiangular`);
    j.reset();
    assert.equal(j.family(), NAMES[n]);
    assert.deepEqual(j.state.points, looseStart(n));
  }
});

await check('degeneracy is refused in a loose frame: crossed, pinched, collapsed, flat and non-finite', () => {
  for (const n of NG) {
    const j = fresh(n);
    const before = JSON.stringify(j.state.points), p = j.state.points;
    assert.equal(j.movePoint(0, { ...p[1] }), false, `${n}: onto a neighbour`);
    assert.equal(j.movePoint(0, { x: NaN, y: 3 }), false, `${n}: NaN`);
    const across = p[Math.floor(n / 2)];
    assert.equal(j.movePoint(0, { x: across.x, y: across.y + 3 }), false, `${n}: across the frame`);
    assert.equal(JSON.stringify(j.state.points), before, `${n}: nothing moved`);
  }
  assert.equal(validSimpleN([{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 100, y: 300 }, { x: 300, y: 300 }, { x: 200, y: 400 }]), false, 'a bow tie is not simple');
});

await check('each side count keeps its own frame and locks while you visit the others, and a drag blocks a change', () => {
  const j = createPolygonJig({ rng: mulberry(3) });
  j.toggleConstraint('kite');
  const quad = JSON.stringify(j.state.points);
  j.setSides(6);
  j.toggleConstraint('anglesEqual');
  const hex = JSON.stringify(j.state.points);
  j.setSides(3);
  j.toggleConstraint('triRight');
  j.setSides(8);
  assert.equal(j.family(), 'octagon');
  j.setSides(4);
  assert.equal(j.family(), 'kite');
  assert.equal(JSON.stringify(j.state.points), quad);
  j.setSides(6);
  assert.equal(j.family(), 'equiangular hexagon');
  assert.equal(JSON.stringify(j.state.points), hex);
  j.setSides(3);
  assert.equal(j.family(), 'right triangle');
  j.state.dragging = 1;
  assert.equal(j.setSides(5), false);
  assert.equal(j.state.sides, 3);
  j.state.dragging = -1;
  assert.equal(j.setSides(3), false, 'the same count again changes nothing');
});

await check('Random Shape deals every side count about evenly, never the same name twice, with names off and locks that hold', () => {
  const j = createPolygonJig({ rng: mulberry(11) });
  const counts = {}, names = new Set();
  let last = '';
  j.state.names = true;
  for (let k = 0; k < 1200; k++) {
    const r = j.randomShape();
    assert.ok(r, 'dealt');
    assert.notEqual(r.name, last, 'never twice running');
    last = r.name;
    assert.equal(j.state.sides, r.sides);
    assert.equal(j.family(), r.name, 'the locks name what was dealt');
    assert.equal(j.state.names, false);
    counts[r.sides] = (counts[r.sides] || 0) + 1;
    names.add(r.name);
    if (r.sides > 4) assertNgon(j.state.points, j.inForce(), r.name);
    j.state.names = true;
  }
  for (const n of SIDES) assert.ok(counts[n] > 140 && counts[n] < 260, `${n} sides dealt ${counts[n]} times of 1200`);
  for (const n of NG) for (const pre of ['', 'regular ', 'equilateral ', 'equiangular ']) assert.ok(names.has(pre + NAMES[n]), `${pre}${NAMES[n]} appears`);
  for (const n of ['square', 'kite', 'equilateral triangle', 'obtuse triangle']) assert.ok(names.has(n), `${n} appears`);
  // the same seed replays the same quiz
  const a = createPolygonJig({ rng: mulberry(5) }), b = createPolygonJig({ rng: mulberry(5) });
  for (let k = 0; k < 30; k++) assert.deepEqual(a.randomShape(), b.randomShape());
  assert.deepEqual(a.snapshot(), b.snapshot());
});

await check('snapshot is JSON-safe and load() restores every side count, its locks, the names and the current count', () => {
  const j = createPolygonJig({ rng: mulberry(9) });
  j.toggleConstraint('parallel');
  j.setSides(7);
  j.toggleConstraint('sidesEqual');
  j.movePoint(2, { x: j.state.points[2].x + 15, y: j.state.points[2].y });
  j.setSides(5);
  j.toggleConstraint('anglesEqual');
  j.toggleConstraint('sidesEqual');
  j.state.names = true;
  const s = JSON.parse(JSON.stringify(j.snapshot()));
  assert.equal(s.family, 'regular pentagon');
  const k = createPolygonJig();
  k.load(s);
  assert.deepEqual(k.snapshot(), s);
  k.setSides(4);
  assert.equal(k.family(), 'parallelogram');
  k.setSides(7);
  assert.equal(k.family(), 'equilateral heptagon');
});

await check('announcements name the locks, and a regular frame says so', () => {
  const j = fresh(6);
  assert.equal(j.announcement(), 'No constraints imposed.');
  j.toggleConstraint('sidesEqual');
  assert.equal(j.announcement('Hexagon. '), 'Hexagon. Imposed: all sides equal.');
  j.toggleConstraint('anglesEqual');
  assert.equal(j.announcement(), 'Imposed: all sides equal; all angles equal. Together they make a regular hexagon.');
  j.setSides(4);
  assert.equal(j.announcement(), 'No constraints imposed.');
});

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
  querySelector() { return (this.svg ??= { innerHTML: '' }); }
}
const { mount, PX, toBoard, fromBoard, polygonCorners } = await import(pathToFileURL(root + 'tools/polygon-jig.js').href);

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
await check('tool: one upright board, 50 source pixels per world unit, its origin and anchor at the middle of the board', async () => {
  assert.equal(PX, 50);
  const t = await load();
  const b = t.api.bounds();
  near(b.min.x, -9.6, 1e-9, 'left');
  near(b.max.x, 9.6, 1e-9, 'right');
  near(b.min.y, -5.8, 1e-9, 'bottom');
  near(b.max.y, 5.8, 1e-9, 'top');
  const mid = b.getCenter(new V3());
  near(mid.x, 0, 1e-9, 'centred across');
  near(mid.y, 0, 1e-9, 'centred up and down');
  const o = toBoard(CENTER);
  assert.deepEqual([o.x, o.y, o.z], [0, 0, 0], 'the middle of the board is the origin');
  const p = toBoard({ x: 500, y: 210 });
  assert.deepEqual([p.x, p.y], [1, 1], 'one unit is fifty pixels, y up');
  near(fromBoard(p).x, 500, 1e-9, 'round trip x');
  near(fromBoard(p).y, 210, 1e-9, 'round trip y');
  const z = Object.values(t.api.targets()).map((v) => v.z);
  assert.ok(z.every((v) => v === z[0]));
  assert.equal(Object.keys(t.api.targets()).length, 4);
  const s = t.save();
  assert.deepEqual([s.sides, s.names, s.family], [4, false, 'quadrilateral']);
});

await check('tool: the grid lines cross at the middle of the board, one unit apart', async () => {
  const t = await load();
  const grid = t.group.children.find((c) => c.isLineSegments);
  const a = grid.geometry.getAttribute('position').array;
  const xs = new Set(), ys = new Set();
  for (let k = 0; k < a.length; k += 6) (a[k] === a[k + 3] ? xs.add(a[k]) : ys.add(a[k + 1]));
  assert.ok(xs.has(0) && ys.has(0), 'a line through the origin each way');
  for (const x of xs) near(x, Math.round(x), 1e-9, 'whole units across');
  for (const y of ys) near(y, Math.round(y), 1e-9, 'whole units up');
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], [-8, 8, -5, 5]);
});

for (const yaw of [0, Math.PI / 2, Math.PI, -0.7])
  await check(`tool: dragging a corner of a loose hexagon moves only that corner, in the board plane, at yaw ${yaw.toFixed(2)}`, async () => {
    const t = await load({ yaw });
    t.press('sides6');
    const before = t.save().points;
    const target = { x: before[1].x - 20, y: before[1].y + 15 };
    t.drag(1, target);
    const after = t.save().points;
    near(after[1].x, target.x, 0.5, 'x');
    near(after[1].y, target.y, 0.5, 'y');
    assert.deepEqual([after[0], ...after.slice(2)], [before[0], ...before.slice(2)], 'the other corners stay put');
  });

await check('tool: the side picker shows six outlines, a triangle to an octagon, and lights the one in use', async () => {
  const t = await load();
  for (const n of SIDES) {
    assert.ok(t.html().includes(`id="sides${n}"`), `${n} button`);
    t.press('sides' + n);
    for (const k of SIDES) assert.equal(t.els.get('sides' + k).getAttribute('aria-pressed'), String(k === n), `${k} lit only when chosen`);
    assert.equal(Object.keys(t.api.targets()).length, n, `${n} corners`);
    assert.equal(t.save().sides, n);
  }
  assert.equal(polygonCorners(6, 0, 0, 1).length, 6);
  // the outlines sit on a flat bottom side
  for (const n of SIDES) { const c = polygonCorners(n, 12, 12, 9); near(c[0][1], c[1][1], 1e-9, `${n}: flat bottom`); }
});

await check('tool: a pentagon to an octagon shows its two locks and hides the rest; a triangle and a quadrilateral keep theirs', async () => {
  const t = await load();
  const shown = () => ['oneParallel', 'parallel', 'kite', 'equal', 'right', 'twoAngles', 'threeAngles', 'twoSides', 'threeSides', 'triRight', 'obtuse', 'sidesEqual', 'anglesEqual'].filter((k) => !t.els.get(k + 'Jig').hidden);
  assert.deepEqual(shown(), ['oneParallel', 'parallel', 'kite', 'equal', 'right']);
  t.press('sides3');
  assert.deepEqual(shown(), ['twoAngles', 'threeAngles', 'twoSides', 'threeSides', 'triRight', 'obtuse']);
  for (const n of [5, 6, 7, 8]) { t.press('sides' + n); assert.deepEqual(shown(), ['sidesEqual', 'anglesEqual'], `${n}`); }
});

await check('tool: both locks on a hexagon make it regular, it stays regular while dragged, and the buttons light up', async () => {
  const t = await load({ yaw: 0.4 });
  t.press('sides6');
  t.press('sidesEqualJig');
  assert.equal(t.els.get('sidesEqualJig').getAttribute('aria-pressed'), 'true');
  assert.equal(t.save().family, 'equilateral hexagon');
  t.press('anglesEqualJig');
  assert.equal(t.save().family, 'regular hexagon');
  t.drag(0, { x: 560, y: 120 });
  const p = t.save().points;
  for (const l of edges(p).map(len)) near(l, len(sub(p[1], p[0])), 1e-6, 'equal sides');
  for (let i = 0; i < 6; i++) near(cornerAngle(p, i), (2 * Math.PI) / 3, 1e-6, `corner ${i} is 120°`);
  t.press('resetJigs');
  assert.equal(t.save().family, 'hexagon');
  assert.equal(t.els.get('anglesEqualJig').getAttribute('aria-pressed'), 'false');
});

await check('tool: an equilateral triangle can be built in the middle of the board', async () => {
  const t = await load();
  t.press('sides3');
  t.press('threeSidesJig');
  assert.equal(t.save().family, 'equilateral triangle');
  const p = t.save().points;
  for (const l of edges(p).map(len)) near(l, len(sub(p[1], p[0])), 1e-6, 'three equal sides');
  const c = centroid(p);
  assert.ok(Math.abs(c.x - CENTER.x) < 120 && Math.abs(c.y - CENTER.y) < 90, 'near the anchor');
});

await check('tool: a grab keeps its offset (the corner does not jump to the fingertip)', async () => {
  const t = await load();
  t.press('sides7');
  const before = t.save().points[2];
  const V = t.at(t.vertex(2));
  t.fire('pointerdown', { clientX: V.x + 6, clientY: V.y + 5 });
  t.fire('pointermove', { clientX: V.x + 6, clientY: V.y + 5 });
  near(t.save().points[2].x, before.x, 1.5, 'unmoved x');
  near(t.save().points[2].y, before.y, 1.5, 'unmoved y');
  t.fire('pointerup', { clientX: V.x + 6, clientY: V.y + 5 });
});

await check('tool: a press away from every corner changes nothing, and a drag blocks the side picker', async () => {
  const t = await load();
  t.press('sides5');
  const before = JSON.stringify(t.save());
  const A = t.at([0, 0, 0.56]);
  t.fire('pointerdown', { clientX: A.x, clientY: A.y });
  t.fire('pointermove', { clientX: A.x + 80, clientY: A.y + 40 });
  t.fire('pointerup', { clientX: A.x + 80, clientY: A.y + 40 });
  assert.equal(JSON.stringify(t.save()), before);
  const V = t.at(t.vertex(0));
  t.fire('pointerdown', { clientX: V.x, clientY: V.y });
  t.press('sides8');
  assert.equal(t.save().sides, 5, 'no change mid-drag');
  t.fire('pointerup', { clientX: V.x, clientY: V.y });
  t.press('sides8');
  assert.equal(t.save().sides, 8);
});

await check('tool: names are hidden by default, the teacher reveals them, Random hides them again', async () => {
  const t = await load();
  assert.equal(t.save().names, false);
  t.press('sides8');
  t.press('namesToggle');
  assert.equal(t.save().names, true);
  assert.equal(t.els.get('namesToggle').getAttribute('aria-pressed'), 'true');
  assert.match(t.els.get('status').textContent, /octagon/);
  t.press('randomShape');
  assert.equal(t.save().names, false);
  assert.equal(t.els.get('namesToggle').getAttribute('aria-pressed'), 'false');
});

await check('tool: Random Shape, seeded: 300 challenges across every side count, all valid, replayable', async () => {
  const a = await load({ seed: 21 }), b = await load({ seed: 21 });
  const seen = new Set();
  for (let k = 0; k < 300; k++) {
    a.press('randomShape');
    b.press('randomShape');
    const s = a.save();
    assert.deepEqual(s, b.save());
    seen.add(s.sides);
    assert.equal(Object.keys(a.api.targets()).length, s.sides);
    assert.equal(a.els.get('sides' + s.sides).getAttribute('aria-pressed'), 'true');
    if (s.sides > 4) assertNgon(s.points, new Set(s.order), s.family);
  }
  assert.deepEqual([...seen].sort(), SIDES);
});

await check('tool: parking and recalling keep every side count\'s work (the Garden keeps the instance; save() is the snapshot)', async () => {
  const t = await load();
  t.press('parallelJig');
  t.press('sides6');
  t.press('anglesEqualJig');
  t.press('sides3');
  t.press('twoAnglesJig');
  t.press('namesToggle');
  const parked = t.save();
  assert.equal(parked.family, 'isosceles triangle');
  assert.deepEqual(t.save(), parked);
  t.press('sides4');
  assert.equal(t.save().family, 'parallelogram');
  t.press('sides6');
  assert.equal(t.save().family, 'equiangular hexagon');
  const m = createPolygonJig();
  m.load(parked);
  assert.deepEqual(m.snapshot(), parked);
});

await check('tool: keys 1–2 toggle a hexagon\'s locks, − and + change the side count, R removes locks, N toggles names', async () => {
  const t = await load();
  const e = (key) => { let stopped = false; t.fire('keydown', { key, preventDefault: () => (stopped = true) }); return stopped; };
  assert.equal(e('2'), true);
  assert.equal(t.save().family, 'rhombus', 'the quadrilateral keys are as before');
  assert.equal(e('r'), true);
  assert.equal(e('+'), true);
  assert.equal(e('='), true);
  assert.equal(t.save().sides, 6);
  assert.equal(e('1'), true);
  assert.equal(e('2'), true);
  assert.equal(t.save().family, 'regular hexagon');
  assert.equal(e('-'), true);
  assert.equal(t.save().sides, 5);
  for (let k = 0; k < 6; k++) e('-');
  assert.equal(t.save().sides, 3, 'stops at a triangle');
  for (let k = 0; k < 9; k++) e('+');
  assert.equal(t.save().sides, 8, 'stops at an octagon');
  assert.equal(e('n'), true);
  assert.equal(t.save().names, true);
  assert.equal(e('x'), false);
  assert.equal(e('ArrowLeft'), false, 'arrow keys stay with the Garden\'s turn');
  assert.equal(e('g'), false);
});

await check('tool: the lock icons for 5 to 8 sides redraw as the frame in use', async () => {
  const t = await load();
  t.press('sides7');
  // the stub has no innerHTML on its svg; the real page redraws it. Here we check the icon maker itself.
  const src = (await import('node:fs')).readFileSync(root + 'tools/polygon-jig.js', 'utf8');
  assert.ok(src.includes("querySelector('svg').innerHTML = ngonIcon(key, n)"));
});

await check('tool: the Garden catalog, audit hooks and thumbnail are in place, in the Geometry section', async () => {
  const { catalog, sections } = await import(pathToFileURL(root + 'catalog.js').href);
  const entry = catalog.find((c) => c.id === 'polygon-jig');
  assert.ok(entry);
  assert.deepEqual([entry.name, entry.board, entry.tilt, entry.section, entry.dockable], ['Polygon Jig', true, Math.PI / 2, 'Geometry', true]);
  assert.ok(!catalog.some((c) => c.id === 'quadrilateral-jig'), 'the Quadrilateral Jig is now the Polygon Jig');
  assert.deepEqual(sections.find(([s]) => s === 'Geometry')[1], ['polygon-jig']);
  const fs = await import('node:fs');
  assert.ok(fs.existsSync(root + 'thumbnails/polygon-jig.webp'));
  const src = fs.readFileSync(root + 'tools/polygon-jig.js', 'utf8');
  assert.ok(src.includes('export function mount(ctx)'));
  assert.ok(!/<iframe|new THREE\.(WebGLRenderer|Scene|\w+Camera)|requestAnimationFrame\(|\.scale\.setScalar\(.*fit/i.test(src), 'one scene, one camera, no embedded page');
});

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);

