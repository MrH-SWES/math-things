// The Polygon Jig's triangles and quadrilaterals (the Quadrilateral Jig's mathematics), with no DOM, SVG or
// Three.js, so it can be tested directly. polygon-jig-model.js adds pentagons to octagons around this.
// Extracted from apps/quadrilateral-jig/index.html @ 6dcd709. The solver functions (project*, move*,
// family, validConvex, challengePoints and the challenge deck) are the source's own, in the
// source's own 900 × 520 plane with y running down. Only three things differ:
//   - they close over `state` made by createJig() instead of a page global;
//   - the random source is injectable (default Math.random) so a quiz can be replayed;
//   - a drag is also refused if it would leave a free quadrilateral degenerate: a non-finite
//     coordinate, a side shorter than MIN_SIDE, two crossing sides, or no area. The source
//     accepted any free-quadrilateral position. Concave quadrilaterals are still allowed.
export const W = 900, H = 520, M = 66, STEP = 8, MIN_SIDE = 32;
export const finite = (p) => p.every((v) => v && Number.isFinite(v.x) && Number.isFinite(v.y));
const initial = [{ x: 230, y: 145 }, { x: 650, y: 120 }, { x: 710, y: 385 }, { x: 185, y: 405 }];
const triangleInitial = [{ x: 348, y: 115 }, { x: 690, y: 390 }, { x: 218, y: 411 }];
const starts = { quad: initial, tri: triangleInitial };
export const locks = { quad: ['oneParallel', 'parallel', 'kite', 'equal', 'right'], tri: ['twoAngles', 'threeAngles', 'twoSides', 'threeSides', 'triRight', 'obtuse'] };
export const labels = {
  oneParallel: 'one pair of opposite sides parallel', parallel: 'both pairs of opposite sides parallel',
  kite: 'two pairs of adjacent sides equal', equal: 'all four sides equal', right: 'all four corners right angles',
  twoAngles: 'two equal angles', threeAngles: 'three equal angles', twoSides: 'two equal sides', threeSides: 'three equal sides',
  triRight: 'one right angle', obtuse: 'one obtuse angle',
};
export const newShape = (shape) => ({ points: starts[shape].map((p) => ({ ...p })), jigs: Object.fromEntries(locks[shape].map((key) => [key, false])), order: [] });

// ── WHAT A LOCK BRINGS WITH IT ──
// Each rule reads: when every lock on the left holds, the lock on the right holds too.
// A kite whose opposite sides are parallel is a rhombus, so kite + one parallel pair brings Equal.
const rules = {
  quad: [[['equal'], 'kite'], [['equal'], 'parallel'], [['right'], 'parallel'], [['parallel'], 'oneParallel'], [['kite', 'oneParallel'], 'equal']],
  tri: [[['twoSides'], 'twoAngles'], [['twoAngles'], 'twoSides'], [['threeSides'], 'threeAngles'], [['threeAngles'], 'threeSides'], [['threeSides'], 'twoSides']],
};
// Every lock that holds once these are imposed.
export function closure(shape, keys) {
  const out = new Set(keys);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [need, give] of rules[shape]) if (!out.has(give) && need.every((k) => out.has(k))) { out.add(give); grew = true; }
  }
  return out;
}
// A triangle has at most one angle of 90° or more, and an equilateral triangle has none.
export const impossible = (shape, set) => shape === 'tri' && ((set.has('triRight') && set.has('obtuse')) || ((set.has('triRight') || set.has('obtuse')) && set.has('threeSides')));
const imposedKeys = (jigs) => Object.keys(jigs).filter((k) => jigs[k]);

// The newest tap wins. Turning a lock on drops whatever it contradicts, keeping the weaker locks the
// dropped one brought with it (an equilateral triangle that gets a right angle keeps two equal sides).
// Turning a lock off also drops whatever brings it back (Equal goes when a parallel pair goes).
// `order` lists the imposed locks oldest first. Returns the new imposed list.
export function resolveLocks(shape, order, key, on) {
  let out = order.filter((k) => k !== key);
  const has = (list) => closure(shape, list);
  if (on) {
    for (const x of [...out]) {
      if (!impossible(shape, has([key, x]))) continue;
      const at = out.indexOf(x);
      out.splice(at, 1);
      const keep = [];
      const kind = x.replace(/^(two|three)/, '');
      for (const y of [...locks[shape]].sort((a, b) => b.endsWith(kind) - a.endsWith(kind))) {
        if (!has([x]).has(y) || impossible(shape, has([...out, ...keep, key, y])) || has([...out, ...keep, key]).has(y)) continue;
        keep.push(y);
      }
      out.splice(at, 0, ...keep);
    }
    out.push(key);
  } else {
    while (has(out).has(key)) {
      const drop = [...out].reverse().find((x) => !has(out.filter((k) => k !== x)).has(key)) ?? out[out.length - 1];
      out = out.filter((k) => k !== drop);
    }
  }
  return out;
}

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
export const segmentsCross = (a, b, c, d) => {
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

// ── TRIANGLE GEOMETRY ──
// In a triangle the special angle always sits at p[0], the apex: the right angle, the obtuse angle,
// or the angle between the two equal sides. The equal angles of an isosceles triangle sit at p[1], p[2].
export const cosAt = (p, i) => { const n = p.length, a = sub(p[(i + n - 1) % n], p[i]), b = sub(p[(i + 1) % n], p[i]); return dot(a, b) / (len(a) * len(b)); };
export const OBTUSE_MIN = -0.17, OBTUSE_MAX = -0.985; // cos 100° and cos 170°: clearly obtuse, never flat
const obtuseOk = (c) => c <= OBTUSE_MIN && c >= OBTUSE_MAX;
const orient = (p) => Math.sign(cross(sub(p[1], p[0]), sub(p[2], p[1])));
// Which side of the base p1p2 the apex is on, as a unit normal.
const apexSide = (p) => { const b = unit(sub(p[2], p[1])), n = perp(b); return dot(sub(p[0], mid(p[1], p[2])), n) < 0 ? mul(n, -1) : n; };
function placeApex(p, height, side) { p[0] = add(mid(p[1], p[2]), mul(side, height)); return p; }
// Keep a direction on the apex's side of the base, at least a little way off it.
function sameSide(dir, side, base) {
  const lift = dot(dir, side);
  if (lift >= 0.15) return dir;
  const along = Math.sign(dot(dir, base)) || 1;
  return unit(add(mul(base, along * Math.sqrt(1 - 0.15 * 0.15)), mul(side, 0.15)));
}
// Turn the leg ending at p[i] about the apex so the other leg stays square to it and keeps its length.
function squareLeg(p, i, target) {
  const j = 3 - i, s = orient(p), u = unit(sub(target, p[0]));
  const L = len(sub(p[j], p[0]));
  p[i] = target;
  // cross(p1 - p0, p2 - p0) keeps its sign s
  p[j] = i === 1 ? add(p[0], mul(perp(u), s * L)) : sub(p[0], mul(perp(u), s * L));
  return p;
}
// The obtuse angle can only open between 100° and 170°. A base corner dragged out of that wedge
// stops at its edge, at the distance the pointer asked for.
function obtuseWedge(p, i, target) {
  const j = 3 - i, ref = unit(sub(p[j], p[0])), want = sub(target, p[0]);
  const sign = Math.sign(cross(ref, sub(p[i], p[0]))) || 1;
  let phi = Math.atan2(cross(ref, want), dot(ref, want));
  const lo = Math.acos(OBTUSE_MIN) + 1e-3, hi = Math.acos(OBTUSE_MAX) - 1e-3;
  if (Math.sign(phi) !== sign) phi = sign * (Math.abs(phi) < Math.PI / 2 ? lo : hi);
  else phi = sign * Math.min(hi, Math.max(lo, Math.abs(phi)));
  p[i] = add(p[0], mul(rotate(ref, phi), len(want)));
  return p;
}
// The apex of an obtuse triangle lives inside the circle on the base (Thales): pull it in until it does.
function obtuseApex(p, target) {
  const m = mid(p[1], p[2]), r = len(sub(p[2], p[1])) / 2, side = apexSide(p);
  const safe = add(m, mul(side, r * 0.45));
  const at = (t) => { const q = p.slice(); q[0] = add(safe, mul(sub(target, safe), t)); return q; };
  if (obtuseOk(cosAt(at(1), 0))) return at(1);
  let ok = 0;
  for (let k = 20; k >= 0; k--) if (obtuseOk(cosAt(at(k / 20), 0))) { ok = k / 20; break; }
  let bad = Math.min(1, ok + 0.05);
  for (let k = 0; k < 16; k++) { const t = (ok + bad) / 2; if (obtuseOk(cosAt(at(t), 0))) ok = t; else bad = t; }
  return at(ok);
}
// Isosceles apex height range for each angle lock, as a fraction of half the base.
const heightRange = (set) => set.has('triRight') ? [1, 1] : set.has('obtuse') ? [1.002 / Math.tan(Math.acos(OBTUSE_MAX) / 2), 0.998 / Math.tan(Math.acos(OBTUSE_MIN) / 2)] : [0, Infinity];

// Does a set of points satisfy every lock in a set? Used to decide whether a new lock must reshape it.
export function satisfies(shape, p, set, tol = 1e-6) {
  const L = (a, b) => len(sub(p[b], p[a]));
  const same = (x, y) => Math.abs(x - y) <= tol * Math.max(x, y);
  const par = (a, b, c, d) => { const u = sub(p[b], p[a]), v = sub(p[d], p[c]); return Math.abs(cross(u, v)) <= tol * len(u) * len(v); };
  if (shape === 'quad') {
    if (set.has('oneParallel') && !par(0, 1, 3, 2)) return false;
    if (set.has('parallel') && !(par(0, 1, 3, 2) && par(1, 2, 0, 3))) return false;
    if (set.has('kite') && !(same(L(0, 1), L(0, 3)) && same(L(2, 1), L(2, 3)))) return false;
    if (set.has('equal') && ![L(1, 2), L(2, 3), L(3, 0)].every((x) => same(x, L(0, 1)))) return false;
    if (set.has('right') && ![0, 1, 2, 3].every((i) => Math.abs(cosAt(p, i)) <= tol)) return false;
    return true;
  }
  if (set.has('twoSides') && !same(L(0, 1), L(0, 2))) return false;
  if (set.has('threeSides') && !(same(L(0, 1), L(1, 2)) && same(L(1, 2), L(2, 0)))) return false;
  if (set.has('triRight') && Math.abs(cosAt(p, 0)) > tol) return false;
  if (set.has('obtuse') && !obtuseOk(cosAt(p, 0))) return false;
  return true;
}

// Deal categories evenly, then vary which compatible locks are applied.
// Several lock combinations imply the same category, e.g. three equal angles
// and three equal sides. Sampling raw lock combinations would skew the quiz.
export const challengeDeck = [
  ['quad', 'quadrilateral', [[]]],
  ['quad', 'trapezoid', [['oneParallel']]],
  ['quad', 'parallelogram', [['parallel'], ['oneParallel', 'parallel']]],
  ['quad', 'kite', [['kite']]],
  ['quad', 'rhombus', [['equal'], ['equal', 'parallel'], ['equal', 'oneParallel'], ['kite', 'oneParallel'], ['kite', 'parallel']]],
  ['quad', 'rectangle', [['right'], ['right', 'parallel'], ['right', 'oneParallel']]],
  ['quad', 'square', [['equal', 'right'], ['equal', 'right', 'oneParallel'], ['equal', 'right', 'parallel'], ['kite', 'right']]],
  ['tri', 'triangle', [[]]],
  ['tri', 'isosceles triangle', [['twoAngles'], ['twoSides'], ['twoAngles', 'twoSides']]],
  ['tri', 'equilateral triangle', [['threeAngles'], ['threeSides'], ['threeAngles', 'threeSides'], ['twoAngles', 'threeSides'], ['twoSides', 'threeAngles']]],
  ['tri', 'right triangle', [['triRight']]],
  ['tri', 'obtuse triangle', [['obtuse']]],
  ['tri', 'isosceles right triangle', [['triRight', 'twoSides'], ['triRight', 'twoAngles']]],
];

// The family a lock set names. Pure: takes the shape and the lock flags.
export function familyOf(shape, jigs) {
  const f = closure(shape, Object.keys(jigs).filter((k) => jigs[k]));
  if (shape === 'tri') {
    const sides = f.has('threeSides') ? 'equilateral ' : f.has('twoSides') ? 'isosceles ' : '';
    const angle = f.has('triRight') ? 'right ' : f.has('obtuse') ? 'obtuse ' : '';
    return sides + angle + 'triangle';
  }
  return f.has('equal') && f.has('right') ? 'square' : f.has('equal') ? 'rhombus' : f.has('right') ? 'rectangle' : f.has('parallel') ? 'parallelogram' : f.has('kite') ? 'kite' : f.has('oneParallel') ? 'trapezoid' : 'quadrilateral';
}

export function createJig({ rng = Math.random } = {}) {
  const saved = { quad: newShape('quad'), tri: newShape('tri') };
  const state = { ...saved.quad, shape: 'quad', names: false, dragging: -1 };
  let lastChallenge = '';
  // Locks in force: the ones imposed plus every lock they bring with them.
  const inForce = () => closure(state.shape, state.order);
  const syncFlags = () => { for (const k of Object.keys(state.jigs)) state.jigs[k] = state.order.includes(k); };
  const triangleLock = () => { const f = inForce(); return f.has('threeSides') ? 3 : f.has('twoSides') ? 2 : 0; };
  const family = () => familyOf(state.shape, state.jigs);
  const derivedParallel = () => inForce().has('parallel');

  function moveOne(i, target) {
    const p = state.points.slice(), partner = i ^ 1;
    const axis = i < 2 ? unit(sub(p[2], p[3])) : unit(sub(p[1], p[0]));
    const orient = i === 0 || i === 3 ? -1 : 1;
    const width = Math.max(48, orient * dot(sub(target, p[partner]), axis));
    p[partner] = sub(target, mul(axis, orient * width));
    p[i] = target;
    return clampAll(p);
  }
  // A kite folds about the diagonal p0–p2. Dragging a corner on the fold moves the fold and carries the
  // wings with it, at the same place along it and the same span. Dragging a wing mirrors it across the fold.
  function moveKite(i, target) {
    const p = state.points.map((v) => ({ ...v }));
    if (i === 0 || i === 2) {
      const ac = sub(p[2], p[0]), u = unit(ac), along = dot(sub(p[1], p[0]), u) / len(ac), span = cross(u, sub(p[1], p[0]));
      p[i] = target;
      const ac2 = sub(p[2], p[0]), u2 = unit(ac2), foot = add(p[0], mul(ac2, along));
      p[1] = add(foot, mul(perp(u2), span));
      p[3] = sub(foot, mul(perp(u2), span));
    } else {
      const u = unit(sub(p[2], p[0])), rel = sub(target, p[0]);
      p[i] = target;
      p[i ^ 2] = add(p[0], sub(mul(u, dot(rel, u)), mul(perp(u), cross(u, rel))));
    }
    return clampAll(p);
  }
  function projectKite(p) {
    const ac = sub(p[2], p[0]);
    if (len(ac) < 90) return null;
    const u = unit(ac), n = perp(u), r1 = sub(p[1], p[0]), r3 = sub(p[3], p[0]);
    let along = (dot(r1, u) + dot(r3, u)) / 2, span = (cross(u, r1) - cross(u, r3)) / 2;
    along = Math.min(0.8 * len(ac), Math.max(0.2 * len(ac), along));
    if (Math.abs(span) < 45) span = (Math.sign(span) || 1) * 90;
    const foot = add(p[0], mul(u, along));
    return clampAll([p[0], add(foot, mul(n, span)), p[2], sub(foot, mul(n, span))]);
  }

  function moveTriangle(i, target) {
    const f = inForce(), p = state.points.slice(), level = triangleLock();
    if (level === 3) {
      const next = (i + 1) % 3, third = (i + 2) % 3;
      p[i] = target;
      p[third] = add(target, rotate(sub(p[next], target), Math.PI / 3));
      return clampAll(p);
    }
    if (level === 2) {
      if (f.has('triRight')) {
        if (i === 0) {
          // Turn and scale the whole triangle about the middle of its base.
          const m = mid(p[1], p[2]), hv = sub(target, m), s = orient(p);
          const q = [target, add(m, mul(perp(hv), s)), sub(m, mul(perp(hv), s))];
          return clampAll(orient(q) === s ? q : [target, q[2], q[1]]);
        }
        // Turn a leg about the right angle; the other leg turns with it and matches its length.
        const q = squareLeg(p, i, target), j = 3 - i;
        q[j] = add(q[0], mul(unit(sub(q[j], q[0])), len(sub(target, q[0]))));
        return clampAll(q);
      }
      // The apex rides the line of symmetry, as high as the angle lock allows.
      const side = apexSide(p), [lo, hi] = heightRange(f);
      let h = dot(sub(i === 0 ? target : p[0], mid(p[1], p[2])), side);
      if (i !== 0) p[i] = target;
      const half = len(sub(p[2], p[1])) / 2, n = perp(unit(sub(p[2], p[1])));
      h = Math.min(hi * half, Math.max(f.has('obtuse') ? lo * half : 45, h));
      return clampAll(placeApex(p, h, dot(n, side) < 0 ? mul(n, -1) : n));
    }
    if (f.has('triRight')) {
      if (i === 0) {
        const m = mid(p[1], p[2]), r = len(sub(p[2], p[1])) / 2, b = unit(sub(p[2], p[1]));
        p[0] = add(m, mul(sameSide(unit(sub(target, m), apexSide(p)), apexSide(p), b), r));
        return clampAll(p);
      }
      return clampAll(squareLeg(p, i, target));
    }
    if (f.has('obtuse')) return clampAll(i === 0 ? obtuseApex(p, target) : obtuseWedge(p, i, target));
    return moveFree(state.points, i, target);
  }

  // Reshape as little as possible so every lock in force holds.
  function project() {
    const f = inForce(), p = state.points.map((v) => ({ ...v })), fam = family();
    if (state.shape === 'tri') {
      const level = triangleLock();
      if (level === 3) {
        const length = len(sub(p[2], p[1]));
        state.points = clampAll(placeApex(p, Math.sqrt(3) * length / 2, apexSide(p)));
        return;
      }
      if (level === 0 && (f.has('triRight') || f.has('obtuse'))) {
        // Name the largest angle the apex first, so a near-right triangle keeps its corner where it is.
        const big = [0, 1, 2].reduce((a, k) => (cosAt(p, k) < cosAt(p, a) ? k : a), 0);
        const q = [0, 1, 2].map((k) => p[(k + big) % 3]);
        if (f.has('triRight')) {
          const m = mid(q[1], q[2]), r = len(sub(q[2], q[1])) / 2, b = unit(sub(q[2], q[1]));
          q[0] = add(m, mul(sameSide(unit(sub(q[0], m), apexSide(q)), apexSide(q), b), r));
        } else {
          const t = obtuseApex(q, q[0]);
          q[0] = t[0];
        }
        state.points = clampAll(q);
        return;
      }
      if (level === 2) {
        const side = apexSide(p), half = len(sub(p[2], p[1])) / 2, [lo, hi] = heightRange(f);
        let h = dot(sub(p[0], mid(p[1], p[2])), side);
        h = Math.min(hi * half, Math.max(f.has('obtuse') ? lo * half : 45, h));
        state.points = clampAll(placeApex(p, h, side));
      }
      return;
    }
    const c = centroid(p);
    if (fam === 'trapezoid') state.points = projectOne(p);
    else if (fam === 'kite') state.points = projectKite(p) || p;
    else if (fam === 'parallelogram') {
      let u = mul(add(sub(p[1], p[0]), sub(p[2], p[3])), .25), v = mul(add(sub(p[3], p[0]), sub(p[2], p[1])), .25);
      if (len(u) < 55) u = { x: 170, y: 0 }; if (len(v) < 55) v = { x: 0, y: 105 };
      state.points = clampAll([sub(sub(c, u), v), add(sub(c, v), u), add(add(c, u), v), add(sub(c, u), v)]);
    } else if (fam === 'rhombus') {
      let d1 = mul(sub(p[2], p[0]), .5), d2 = mul(sub(p[3], p[1]), .5); if (len(d1) < 70) d1 = { x: 190, y: 0 };
      const e = unit(perp(d1)), sign = dot(d2, e) < 0 ? -1 : 1; d2 = mul(e, Math.max(70, len(d2)) * sign);
      state.points = clampAll([sub(c, d1), sub(c, d2), add(c, d1), add(c, d2)]);
    } else if (fam === 'rectangle') {
      let u = mul(add(sub(p[1], p[0]), sub(p[2], p[3])), .25), v = mul(add(sub(p[3], p[0]), sub(p[2], p[1])), .25); if (len(u) < 70) u = { x: 180, y: 0 };
      const e = unit(perp(u)), sign = dot(v, e) < 0 ? -1 : 1; v = mul(e, Math.max(65, len(v)) * sign);
      state.points = clampAll([sub(sub(c, u), v), add(sub(c, v), u), add(add(c, u), v), add(sub(c, u), v)]);
    } else if (fam === 'square') {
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
    const loose = f === 'quadrilateral' || f === 'triangle';
    const next = state.shape === 'tri' ? moveTriangle(i, target) : f === 'quadrilateral' ? moveFree(state.points, i, target) : f === 'trapezoid' ? moveOne(i, target) : f === 'kite' ? moveKite(i, target) : f === 'parallelogram' ? moveParallelogram(i, target) : f === 'rhombus' ? moveRhombus(i, target) : f === 'rectangle' ? moveRectangle(i, target) : moveSquare(i, target);
    if (!finite(next) || !(loose ? validSimple(next) : validConvex(next))) return false;
    if (!satisfies(state.shape, next, inForce(), 1e-6)) return false;
    state.points = next; return true;
  }
  // The newest tap wins: see resolveLocks. Returns true if anything changed.
  function setConstraint(key, value) {
    if (!Object.hasOwn(state.jigs, key)) throw new Error(`Unknown constraint: ${key}`);
    value = Boolean(value);
    if (inForce().has(key) === value && (!value || state.order.includes(key))) return false;
    state.order = resolveLocks(state.shape, state.order, key, value);
    syncFlags();
    const f = inForce();
    if (!satisfies(state.shape, state.points, f)) {
      const before = state.points;
      if (!validConvex(state.points)) state.points = newShape(state.shape).points;
      project();
      if (!validConvex(state.points) || !satisfies(state.shape, state.points, f)) { state.points = newShape(state.shape).points; project(); }
      if (!validConvex(state.points) || !satisfies(state.shape, state.points, f)) state.points = before;
    }
    return true;
  }
  // A tap on a lit lock turns it off, whether it was imposed or followed from another.
  const toggleConstraint = (key) => setConstraint(key, !inForce().has(key));
  function setShape(shape) {
    if (!Object.hasOwn(saved, shape) || state.shape === shape || state.dragging !== -1) return false;
    saved[state.shape] = { points: state.points, jigs: state.jigs, order: state.order };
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
      case 'kite':
        w = rand(115, 150); h = rand(62, 92); k = rand(150, 185);
        xy = [[0, -h], [w, 0], [0, k], [-w, 0]]; break;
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
      case 'right triangle':
        w = rand(150, 205); h = rand(88, 125);
        xy = [[-w, -h], [w, -h], [-w, h]]; break;
      case 'obtuse triangle':
        w = rand(190, 215); h = rand(52, 74); k = rand(-55, 55);
        xy = [[k, -h / 2], [w, h / 2], [-w, h / 2]]; break;
      case 'isosceles right triangle':
        w = rand(130, 175);
        xy = [[0, -w / 2], [w, w / 2], [-w, w / 2]]; break;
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
    return deal(shape, name, pick(choices));
  }
  // Put one dealt challenge on the board: its shape, its points and the locks chosen for it.
  // The Polygon Jig deals triangles and quadrilaterals through this.
  function deal(shape, name, chosen) {
    if (state.dragging !== -1) return null;
    lastChallenge = name;
    if (state.shape !== shape) saved[state.shape] = { points: state.points, jigs: state.jigs, order: state.order };
    Object.assign(state, newShape(shape), { shape, names: false, points: challengePoints(name) });
    state.order = [...chosen];
    syncFlags();
    return { shape, name };
  }
  function announcement(prefix = '') {
    const f = inForce(), imposed = state.order.map((key) => labels[key]);
    const follow = locks[state.shape].filter((k) => f.has(k) && !state.order.includes(k)).map((k) => labels[k]);
    const automatic = follow.length ? ` Also holding: ${follow.join('; ')}.` : '';
    return `${prefix}${imposed.length ? `Imposed: ${imposed.join('; ')}.` : 'No constraints imposed.'}${automatic}`;
  }
  // How each lock shows: 'imposed' (tapped), 'automatic' (it follows from another) or 'hidden'.
  const lockMode = (key) => state.order.includes(key) ? 'imposed' : inForce().has(key) ? 'automatic' : 'hidden';
  const parallelMode = (i) => state.shape === 'tri' ? 'hidden' : state.order.includes('parallel') || (!i && state.order.includes('oneParallel')) ? 'imposed' : inForce().has(i ? 'parallel' : 'oneParallel') ? 'automatic' : 'hidden';
  function triangleMark(key, index) {
    const angles = key === 'Angles', match = angles ? index !== 0 : index !== 1;
    const three = lockMode('three' + key), two = lockMode('two' + key);
    if (three !== 'hidden') return three;
    return match ? two : 'hidden';
  }
  // Side marks: how many ticks, and how they show. Equal sides of a kite pair up as one tick and two.
  function sideMark(i) {
    if (state.shape === 'tri') return { mode: triangleMark('Sides', i), count: 1 };
    if (inForce().has('equal')) return { mode: lockMode('equal'), count: 1 };
    return { mode: lockMode('kite'), count: i === 0 || i === 3 ? 1 : 2 };
  }
  const sideMode = (i) => sideMark(i).mode;
  // Corner marks: 'box' for a right angle, 'arc' for equal angles, 'wedge' for the obtuse angle.
  function cornerMark(i) {
    if (state.shape === 'quad') return { kind: 'box', mode: lockMode('right') };
    if (i === 0 && inForce().has('triRight')) return { kind: 'box', mode: lockMode('triRight') };
    if (i === 0 && inForce().has('obtuse')) return { kind: 'wedge', mode: lockMode('obtuse') };
    return { kind: 'arc', mode: triangleMark('Angles', i) };
  }
  const cornerMode = (i) => cornerMark(i).mode;
  // A plain, JSON-safe copy of everything the user has made, in either shape.
  const snapshot = () => {
    const copy = (s) => ({ points: s.points.map((p) => ({ ...p })), jigs: { ...s.jigs }, order: [...(s.order || [])] });
    const other = state.shape === 'quad' ? 'tri' : 'quad';
    return { shape: state.shape, names: state.names, family: family(), ...copy(state), [other]: copy(saved[other]), lastChallenge };
  };
  function load(s) {
    const copy = (v, shape) => {
      const jigs = { ...newShape(shape).jigs, ...v.jigs };
      const order = (v.order || Object.keys(jigs).filter((k) => jigs[k])).filter((k) => Object.hasOwn(jigs, k));
      return { points: v.points.map((p) => ({ x: p.x, y: p.y })), jigs: Object.fromEntries(Object.keys(jigs).map((k) => [k, order.includes(k)])), order };
    };
    const other = s.shape === 'quad' ? 'tri' : 'quad';
    saved[other] = copy(s[other], other);
    Object.assign(state, copy(s, s.shape), { shape: s.shape, names: Boolean(s.names), dragging: -1 });
    lastChallenge = s.lastChallenge || '';
  }
  return { state, saved, family, inForce, lockMode, derivedParallel, triangleLock, movePoint, setConstraint, toggleConstraint, setShape, reset, challengePoints, randomShape, deal, announcement, parallelMode, sideMode, sideMark, cornerMode, cornerMark, snapshot, load };
}
