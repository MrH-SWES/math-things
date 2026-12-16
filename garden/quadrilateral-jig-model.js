// The Quadrilateral Jig's mathematics, with no DOM, SVG or Three.js, so it can be tested directly.
// Extracted from apps/quadrilateral-jig/index.html @ 6dcd709. The solver functions (project*, move*,
// family, validConvex, challengePoints and the challenge deck) are the source's own, in the
// source's own 900 × 520 plane with y running down. Only three things differ:
//   - they close over `state` made by createJig() instead of a page global;
//   - the random source is injectable (default Math.random) so a quiz can be replayed;
//   - a drag is also refused if it would leave a free quadrilateral degenerate: a non-finite
//     coordinate, a side shorter than MIN_SIDE, two crossing sides, or no area. The source
//     accepted any free-quadrilateral position. Concave quadrilaterals are still allowed.
export const W = 900, H = 520, M = 66, STEP = 8, MIN_SIDE = 32;
const initial = [{ x: 230, y: 145 }, { x: 650, y: 120 }, { x: 710, y: 385 }, { x: 185, y: 405 }];
const triangleInitial = [{ x: 348, y: 115 }, { x: 690, y: 390 }, { x: 218, y: 411 }];
const starts = { quad: initial, tri: triangleInitial };
export const locks = { quad: ['oneParallel', 'parallel', 'equal', 'right'], tri: ['twoAngles', 'threeAngles', 'twoSides', 'threeSides'] };
export const labels = {
  oneParallel: 'one pair of opposite sides parallel', parallel: 'both pairs of opposite sides parallel',
  equal: 'all four sides equal', right: 'all four corners right angles', twoAngles: 'two equal angles',
  threeAngles: 'three equal angles', twoSides: 'two equal sides', threeSides: 'three equal sides',
};
export const newShape = (shape) => ({ points: starts[shape].map((p) => ({ ...p })), jigs: Object.fromEntries(locks[shape].map((key) => [key, false])) });

export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y }), sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y }), mul = (a, s) => ({ x: a.x * s, y: a.y * s });
export const len = (a) => Math.hypot(a.x, a.y), dot = (a, b) => a.x * b.x + a.y * b.y, mid = (a, b) => mul(add(a, b), .5), perp = (a) => ({ x: -a.y, y: a.x });
export const unit = (a, fallback = { x: 1, y: 0 }) => { const n = len(a); return n < .0001 ? fallback : mul(a, 1 / n); };
export const clampPoint = (p) => ({ x: Math.max(M, Math.min(W - M, p.x)), y: Math.max(M, Math.min(H - M, p.y)) });
export const centroid = (pts) => mul(pts.reduce((s, p) => add(s, p), { x: 0, y: 0 }), 1 / pts.length);
export const cross = (a, b) => a.x * b.y - a.y * b.x;
export const rotate = (a, angle) => ({ x: a.x * Math.cos(angle) - a.y * Math.sin(angle), y: a.x * Math.sin(angle) + a.y * Math.cos(angle) });

export const validConvex = (p) => p.every((a, i) => {
  const b = p[(i + 1) % p.length], c = p[(i + 2) % p.length], ab = sub(b, a), bc = sub(c, b);
  return len(ab) >= 32 && cross(ab, bc) > len(ab) * len(bc) * .035;
});
const finite = (p) => p.every((v) => v && Number.isFinite(v.x) && Number.isFinite(v.y));
const segmentsCross = (a, b, c, d) => {
  const s = (p, q, r) => Math.sign(cross(sub(q, p), sub(r, p)));
  return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0;
};
// A free quadrilateral may be concave, but not collapsed, crossed or flat.
export function validSimple(p) {
  if (!finite(p) || p.length < 3) return false;
  const n = p.length;
  for (let i = 0; i < n; i++) if (len(sub(p[(i + 1) % n], p[i])) < MIN_SIDE) return false;
  if (n === 4 && (segmentsCross(p[0], p[1], p[2], p[3]) || segmentsCross(p[1], p[2], p[3], p[0]))) return false;
  const area = Math.abs(p.reduce((s, a, i) => s + cross(a, p[(i + 1) % n]), 0)) / 2;
  return area > 400;
}
export function clampAll(points) {
  let out = points.map((p) => ({ ...p }));
  let minX = Math.min(...out.map((p) => p.x)), maxX = Math.max(...out.map((p) => p.x)), minY = Math.min(...out.map((p) => p.y)), maxY = Math.max(...out.map((p) => p.y));
  const scale = Math.min(1, (W - 2 * M) / (maxX - minX), (H - 2 * M) / (maxY - minY));
  if (scale < 1) { const c = centroid(out); out = out.map((p) => add(c, mul(sub(p, c), scale))); minX = Math.min(...out.map((p) => p.x)); maxX = Math.max(...out.map((p) => p.x)); minY = Math.min(...out.map((p) => p.y)); maxY = Math.max(...out.map((p) => p.y)); }
  let dx = 0, dy = 0; if (minX < M) dx = M - minX; else if (maxX > W - M) dx = W - M - maxX; if (minY < M) dy = M - minY; else if (maxY > H - M) dy = H - M - maxY;
  return out.map((p) => ({ x: p.x + dx, y: p.y + dy }));
}
// Keep the two side lengths independent when just one opposite pair is locked.
export function projectOne(p) {
  const top = sub(p[1], p[0]), bottom = sub(p[2], p[3]);
  const axis = unit(add(unit(top), unit(bottom)), unit(top));
  const t = mid(p[0], p[1]), b = mid(p[2], p[3]);
  const u = mul(axis, len(top) / 2), v = mul(axis, len(bottom) / 2);
  return clampAll([sub(t, u), add(t, u), add(b, v), sub(b, v)]);
}
function apexFromBase(p, height, minHeight = 45) {
  const axis = unit(sub(p[2], p[1])), base = mid(p[1], p[2]);
  p[0] = add(base, mul(perp(axis), Math.max(minHeight, height)));
  return p;
}
const moveFree = (p0, i, target) => { const p = p0.map((v) => ({ ...v })); p[i] = clampPoint(target); return p; };

// Deal categories evenly, then vary which compatible locks are applied.
// Several lock combinations imply the same category, e.g. three equal angles
// and three equal sides. Sampling raw lock combinations would skew the quiz.
export const challengeDeck = [
  ['quad', 'quadrilateral', [[]]],
  ['quad', 'trapezoid', [['oneParallel']]],
  ['quad', 'parallelogram', [['parallel'], ['oneParallel', 'parallel']]],
  ['quad', 'rhombus', [['equal'], ['equal', 'parallel'], ['equal', 'oneParallel']]],
  ['quad', 'rectangle', [['right'], ['right', 'parallel'], ['right', 'oneParallel']]],
  ['quad', 'square', [['equal', 'right'], ['equal', 'right', 'oneParallel'], ['equal', 'right', 'parallel']]],
  ['tri', 'triangle', [[]]],
  ['tri', 'isosceles triangle', [['twoAngles'], ['twoSides'], ['twoAngles', 'twoSides']]],
  ['tri', 'equilateral triangle', [['threeAngles'], ['threeSides'], ['threeAngles', 'threeSides'], ['twoAngles', 'threeSides'], ['twoSides', 'threeAngles']]],
];

// The family a lock set names. Pure: takes the shape and the lock flags.
export function familyOf(shape, jigs) {
  const triangleLock = jigs.threeAngles || jigs.threeSides ? 3 : jigs.twoAngles || jigs.twoSides ? 2 : 0;
  return shape === 'tri'
    ? triangleLock === 3 ? 'equilateral triangle' : triangleLock === 2 ? 'isosceles triangle' : 'triangle'
    : jigs.equal && jigs.right ? 'square' : jigs.equal ? 'rhombus' : jigs.right ? 'rectangle' : jigs.parallel ? 'parallelogram' : jigs.oneParallel ? 'trapezoid' : 'quadrilateral';
}

export function createJig({ rng = Math.random } = {}) {
  const saved = { quad: newShape('quad'), tri: newShape('tri') };
  const state = { ...saved.quad, shape: 'quad', names: false, dragging: -1 };
  let lastChallenge = '';
  const triangleLock = () => state.jigs.threeAngles || state.jigs.threeSides ? 3 : state.jigs.twoAngles || state.jigs.twoSides ? 2 : 0;
  const family = () => familyOf(state.shape, state.jigs);
  const derivedParallel = () => Boolean(state.jigs.parallel || state.jigs.equal || state.jigs.right);

  function moveOne(i, target) {
    const p = state.points.slice(), partner = i ^ 1;
    const axis = i < 2 ? unit(sub(p[2], p[3])) : unit(sub(p[1], p[0]));
    const orient = i === 0 || i === 3 ? -1 : 1;
    const width = Math.max(48, orient * dot(sub(target, p[partner]), axis));
    p[partner] = sub(target, mul(axis, orient * width));
    p[i] = target;
    return clampAll(p);
  }
  function moveTriangle(i, target, level) {
    if (!level) return moveFree(state.points, i, target);
    const p = state.points.slice();
    if (level === 3) {
      const next = (i + 1) % 3, third = (i + 2) % 3;
      p[i] = target;
      p[third] = add(target, rotate(sub(p[next], target), Math.PI / 3));
    } else {
      const height = dot(sub(p[0], mid(p[1], p[2])), perp(unit(sub(p[2], p[1]))));
      if (i === 0) apexFromBase(p, dot(sub(target, mid(p[1], p[2])), perp(unit(sub(p[2], p[1])))));
      else { p[i] = target; apexFromBase(p, height); }
    }
    return clampAll(p);
  }
  function projectTo(nextFamily) {
    const p = state.points, c = centroid(p);
    if (nextFamily === 'isosceles triangle' || nextFamily === 'equilateral triangle') {
      const length = len(sub(p[2], p[1])), axis = unit(sub(p[2], p[1]));
      const height = nextFamily === 'equilateral triangle' ? Math.sqrt(3) * length / 2 : dot(sub(p[0], mid(p[1], p[2])), perp(axis));
      state.points = clampAll(apexFromBase(p.slice(), height, nextFamily === 'equilateral triangle' ? 0 : 45));
    } else if (nextFamily === 'trapezoid') {
      state.points = projectOne(p);
    } else if (nextFamily === 'parallelogram') {
      let u = mul(add(sub(p[1], p[0]), sub(p[2], p[3])), .25), v = mul(add(sub(p[3], p[0]), sub(p[2], p[1])), .25);
      if (len(u) < 55) u = { x: 170, y: 0 }; if (len(v) < 55) v = { x: 0, y: 105 };
      state.points = clampAll([sub(sub(c, u), v), add(sub(c, v), u), add(add(c, u), v), add(sub(c, u), v)]);
    } else if (nextFamily === 'rhombus') {
      let d1 = mul(sub(p[2], p[0]), .5), d2 = mul(sub(p[3], p[1]), .5); if (len(d1) < 70) d1 = { x: 190, y: 0 };
      const e = unit(perp(d1)), sign = dot(d2, e) < 0 ? -1 : 1; d2 = mul(e, Math.max(70, len(d2)) * sign);
      state.points = clampAll([sub(c, d1), sub(c, d2), add(c, d1), add(c, d2)]);
    } else if (nextFamily === 'rectangle') {
      let u = mul(add(sub(p[1], p[0]), sub(p[2], p[3])), .25), v = mul(add(sub(p[3], p[0]), sub(p[2], p[1])), .25); if (len(u) < 70) u = { x: 180, y: 0 };
      const e = unit(perp(u)), sign = dot(v, e) < 0 ? -1 : 1; v = mul(e, Math.max(65, len(v)) * sign);
      state.points = clampAll([sub(sub(c, u), v), add(sub(c, v), u), add(add(c, u), v), add(sub(c, u), v)]);
    } else if (nextFamily === 'square') {
      let d = mul(sub(p[2], p[0]), .5); if (len(d) < 85) d = { x: 180, y: 120 }; const q = perp(d);
      state.points = clampAll([sub(c, d), sub(c, q), add(c, d), add(c, q)]);
    }
  }
  function moveParallelogram(i, target) { const p = state.points.map((v) => ({ ...v })), opp = (i + 2) % 4, a = (i + 1) % 4, b = (i + 3) % 4; p[i] = target; p[opp] = sub(add(p[a], p[b]), target); return clampAll(p); }
  function moveRhombus(i, target) { const p = state.points, opp = (i + 2) % 4, c = mid(target, p[opp]), d = mul(sub(p[opp], target), .5); let q = mul(sub(p[(i + 3) % 4], p[(i + 1) % 4]), .5); const e = unit(perp(d)), sign = dot(q, e) < 0 ? -1 : 1; q = mul(e, Math.max(55, len(q)) * sign); const out = []; out[i] = target; out[opp] = p[opp]; out[(i + 1) % 4] = sub(c, q); out[(i + 3) % 4] = add(c, q); return clampAll(out); }
  function moveRectangle(i, target) { const p = state.points, opp = (i + 2) % 4, c = mid(target, p[opp]), d = mul(sub(p[opp], target), .5), oldQ = mul(sub(p[(i + 3) % 4], p[(i + 1) % 4]), .5), q = mul(unit(oldQ, perp(d)), len(d)), out = []; out[i] = target; out[opp] = p[opp]; out[(i + 1) % 4] = sub(c, q); out[(i + 3) % 4] = add(c, q); return clampAll(out); }
  function moveSquare(i, target) { const p = state.points, opp = (i + 2) % 4, c = mid(target, p[opp]), d = mul(sub(p[opp], target), .5), oldQ = mul(sub(p[(i + 3) % 4], p[(i + 1) % 4]), .5); let q = perp(d); if (dot(q, oldQ) < 0) q = mul(q, -1); const out = []; out[i] = target; out[opp] = p[opp]; out[(i + 1) % 4] = sub(c, q); out[(i + 3) % 4] = add(c, q); return clampAll(out); }

  // Returns true if the point moved. A refused move leaves every point as it was.
  function movePoint(i, target) {
    if (!state.points[i] || !target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) return false;
    target = clampPoint(target); const f = family();
    const next = state.shape === 'tri' ? moveTriangle(i, target, triangleLock()) : f === 'quadrilateral' ? moveFree(state.points, i, target) : f === 'trapezoid' ? moveOne(i, target) : f === 'parallelogram' ? moveParallelogram(i, target) : f === 'rhombus' ? moveRhombus(i, target) : f === 'rectangle' ? moveRectangle(i, target) : moveSquare(i, target);
    if (!finite(next) || !(f === 'quadrilateral' ? validSimple(next) : validConvex(next))) return false;
    state.points = next; return true;
  }
  function setConstraint(key, value) {
    if (!Object.hasOwn(state.jigs, key)) throw new Error(`Unknown constraint: ${key}`);
    value = Boolean(value); if (state.jigs[key] === value) return false;
    const before = family(); state.jigs[key] = value; const after = family();
    if (value && before !== after) {
      if (!validConvex(state.points)) state.points = newShape(state.shape).points;
      projectTo(after);
      if (!validConvex(state.points)) { state.points = newShape(state.shape).points; projectTo(after); }
    }
    return true;
  }
  const toggleConstraint = (key) => setConstraint(key, !state.jigs[key]);
  function setShape(shape) {
    if (!Object.hasOwn(saved, shape) || state.shape === shape || state.dragging !== -1) return false;
    saved[state.shape] = { points: state.points, jigs: state.jigs };
    Object.assign(state, saved[shape], { shape }); return true;
  }
  function reset() { Object.assign(state, newShape(state.shape)); }

  const rand = (a, b) => a + (b - a) * rng();
  const pick = (xs) => xs[Math.floor(rng() * xs.length)];
  function challengePoints(name) {
    let w, h, k, xy;
    switch (name) {
      case 'quadrilateral': xy = [[-205, -115], [130 + rand(-15, 15), -162], [225, 29 + rand(-10, 10)], [48, 157]]; break;
      case 'trapezoid':
        w = rand(100, 139); h = rand(98, 135); k = rand(-32, 38);
        xy = [[-w + k, -h], [w + k, -h], [198, h], [-198, h]]; break;
      case 'parallelogram':
        w = rand(175, 205); h = rand(84, 110); k = rand(43, 73) * (rng() < .5 ? -1 : 1);
        xy = [[-w - k, -h], [w - k, -h], [w + k, h], [-w + k, h]]; break;
      case 'rhombus':
        w = rand(180, 216); h = rand(91, 124);
        xy = [[-w, 0], [0, -h], [w, 0], [0, h]]; break;
      case 'rectangle':
        w = rand(175, 205); h = rand(84, 117);
        xy = [[-w, -h], [w, -h], [w, h], [-w, h]]; break;
      case 'square':
        w = rand(105, 150); xy = [[-w, -w], [w, -w], [w, w], [-w, w]]; break;
      case 'triangle':
        w = rand(170, 205); h = rand(125, 142); k = (rng() < .5 ? -1 : 1) * rand(70, 93);
        xy = [[k, -h], [w, 46], [-w, 46]]; break;
      case 'isosceles triangle':
        w = rand(148, 187); h = w * (rng() < .5 ? rand(.8, 1.22) : rand(2.25, 2.55));
        xy = [[0, -h / 2], [w, h / 2], [-w, h / 2]]; break;
      case 'equilateral triangle':
        w = rand(137, 185); h = Math.sqrt(3) * w;
        xy = [[0, -2 * h / 3], [w, h / 3], [-w, h / 3]]; break;
      default: throw new Error(`Unknown challenge: ${name}`);
    }
    const angle = rand(-.52, .52) + (rng() < .29 ? Math.PI : 0);
    const center = { x: W / 2 + rand(-22, 22), y: H / 2 + rand(-14, 14) };
    return clampAll(xy.map(([x, y]) => add(center, rotate({ x, y }, angle))));
  }
  // A new challenge from the whole deck, quadrilaterals and triangles alike, never the same
  // category twice running. The names layer goes off so the class can name it aloud.
  function randomShape() {
    if (state.dragging !== -1) return null;
    const [shape, name, choices] = pick(challengeDeck.filter(([, n]) => n !== lastChallenge));
    lastChallenge = name;
    if (state.shape !== shape) saved[state.shape] = { points: state.points, jigs: state.jigs };
    Object.assign(state, newShape(shape), { shape, names: false, points: challengePoints(name) });
    for (const lock of pick(choices)) state.jigs[lock] = true;
    return { shape, name };
  }
  function announcement(prefix = '') {
    const imposed = Object.keys(state.jigs).filter((key) => state.jigs[key]).map((key) => labels[key]);
    let automatic = '';
    if (state.shape === 'tri' && triangleLock()) {
      const l = triangleLock(), size = l === 3 ? 'Three' : 'Two';
      if (!state.jigs[l === 3 ? 'threeSides' : 'twoSides']) automatic += ` ${size} equal sides follow automatically.`;
      if (!state.jigs[l === 3 ? 'threeAngles' : 'twoAngles']) automatic += ` ${size} equal angles follow automatically.`;
    } else if (derivedParallel() && !state.jigs.parallel) automatic = state.jigs.oneParallel ? ' The other pair is also parallel automatically.' : ' Both pairs of opposite sides are parallel automatically.';
    return `${prefix}${imposed.length ? `Imposed: ${imposed.join('; ')}.` : 'No constraints imposed.'}${automatic}`;
  }
  // What each mark should look like: 'imposed' (a lock the user set), 'automatic' (it follows) or 'hidden'.
  const parallelMode = (i) => state.shape === 'tri' ? 'hidden' : state.jigs.parallel || (!i && state.jigs.oneParallel) ? 'imposed' : derivedParallel() ? 'automatic' : 'hidden';
  function triangleMark(key, index) {
    const l = triangleLock(), angles = key === 'Angles', match = angles ? index !== 0 : index !== 1;
    const direct = state.jigs['three' + key] || match && state.jigs['two' + key];
    return direct ? 'imposed' : l === 3 || l === 2 && match ? 'automatic' : 'hidden';
  }
  const sideMode = (i) => state.shape === 'tri' ? triangleMark('Sides', i) : state.jigs.equal ? 'imposed' : 'hidden';
  const cornerMode = (i) => state.shape === 'tri' ? triangleMark('Angles', i) : state.jigs.right ? 'imposed' : 'hidden';
  // A plain, JSON-safe copy of everything the user has made, in either shape.
  const snapshot = () => {
    const copy = (s) => ({ points: s.points.map((p) => ({ ...p })), jigs: { ...s.jigs } });
    const other = state.shape === 'quad' ? 'tri' : 'quad';
    return { shape: state.shape, names: state.names, family: family(), ...copy(state), [other]: copy(saved[other]), lastChallenge };
  };
  function load(s) {
    const copy = (v) => ({ points: v.points.map((p) => ({ x: p.x, y: p.y })), jigs: { ...v.jigs } });
    const other = s.shape === 'quad' ? 'tri' : 'quad';
    saved[other] = copy(s[other]);
    Object.assign(state, copy(s), { shape: s.shape, names: Boolean(s.names), dragging: -1 });
    lastChallenge = s.lastChallenge || '';
  }
  return { state, saved, family, derivedParallel, triangleLock, movePoint, setConstraint, toggleConstraint, setShape, reset, challengePoints, randomShape, announcement, parallelMode, sideMode, cornerMode, snapshot, load };
}
