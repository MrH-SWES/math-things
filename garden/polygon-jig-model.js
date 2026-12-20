// The Polygon Jig's mathematics, with no DOM, SVG or Three.js, so it can be tested directly.
// A frame of 3 to 8 sides on the same 900 × 520 board plane as before (y runs down, 50 px = one unit).
//   - Triangles and quadrilaterals keep their own solver and locks, in quadrilateral-jig-model.js
//     (the kite, right and obtuse locks of Dec 15 included).
//   - Pentagons to octagons are solved here. They have two locks, all sides equal and all angles equal.
//     Both together make the regular polygon.
// Each side count keeps its own shape and locks while you visit the others.
import {
  createJig, challengeDeck, labels as shapeLabels, locks as shapeLocks,
  W, H, M, MIN_SIDE, add, sub, mul, len, dot, cross, unit, rotate, centroid, clampAll, clampPoint,
  validConvex, finite, segmentsCross,
} from './quadrilateral-jig-model.js';

export { W, H };
export const SIDES = [3, 4, 5, 6, 7, 8];
export const NAMES = { 3: 'triangle', 4: 'quadrilateral', 5: 'pentagon', 6: 'hexagon', 7: 'heptagon', 8: 'octagon' };
export const ngonLocks = ['sidesEqual', 'anglesEqual'];
export const labels = { ...shapeLabels, sidesEqual: 'all sides equal', anglesEqual: 'all angles equal' };
export const locksFor = (n) => n === 3 ? shapeLocks.tri : n === 4 ? shapeLocks.quad : ngonLocks;
// The middle of the board is the jig's anchor: the board's own origin in the Garden.
export const CENTER = { x: W / 2, y: H / 2 };
// The shortest side a locked pentagon-to-octagon may have, in board pixels (0.8 of a unit).
export const MIN_LEN = 40;
const TAU = 2 * Math.PI;

// ── GEOMETRY FOR ANY NUMBER OF SIDES ──
export const edges = (p) => p.map((a, i) => sub(p[(i + 1) % p.length], a));
export const signedArea = (p) => p.reduce((s, a, i) => s + cross(a, p[(i + 1) % p.length]), 0) / 2;
// How far a point is from a segment.
function segDist(q, a, b) {
  const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(q, a), ab) / (dot(ab, ab) || 1)));
  return len(sub(q, add(a, mul(ab, t))));
}
// A loose polygon may be concave, but not collapsed, crossed, pinched or flat.
export function validSimpleN(p) {
  if (!finite(p) || p.length < 3) return false;
  const n = p.length;
  for (let i = 0; i < n; i++) if (len(sub(p[(i + 1) % n], p[i])) < MIN_SIDE) return false;
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsCross(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n])) return false;
    }
  // No corner may sit on a side it does not belong to.
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (j === i || (j + 1) % n === i) continue;
      if (segDist(p[i], p[j], p[(j + 1) % n]) < 16) return false;
    }
  return Math.abs(signedArea(p)) > 400;
}
// The turn at each corner, walking around the frame: 2π/n at every corner of an equiangular polygon.
export const turns = (p) => { const e = edges(p); return e.map((a, i) => Math.atan2(cross(a, e[(i + 1) % e.length]), dot(a, e[(i + 1) % e.length]))); };

export function satisfiesN(p, set, tol = 1e-6) {
  const n = p.length;
  if (set.has('sidesEqual')) {
    const L = edges(p).map(len), top = Math.max(...L);
    if (L.some((x) => Math.abs(x - L[0]) > tol * top)) return false;
  }
  if (set.has('anglesEqual') && turns(p).some((t) => Math.abs(t - TAU / n) > tol)) return false;
  return true;
}
// Name a pentagon-to-octagon from its locks.
export function familyN(n, set) {
  const name = NAMES[n];
  if (set.has('sidesEqual') && set.has('anglesEqual')) return 'regular ' + name;
  if (set.has('sidesEqual')) return 'equilateral ' + name;
  if (set.has('anglesEqual')) return 'equiangular ' + name;
  return name;
}

// ── THE REGULAR POLYGON ──
// Corner k sits at `phase + k·2π/n` around the centre: the frame runs the same way round as every other shape.
export const regularPoints = (n, c, R, phase) => Array.from({ length: n }, (_, k) => add(c, { x: R * Math.cos(phase + (TAU * k) / n), y: R * Math.sin(phase + (TAU * k) / n) }));
// Big enough that every side is a little over a unit; small enough to turn freely inside the board.
export const radiusRange = (n) => [Math.max(48, (MIN_LEN + 10) / (2 * Math.sin(Math.PI / n))), H / 2 - M];
const clampR = (n, R) => { const [lo, hi] = radiusRange(n); return Math.min(hi, Math.max(lo, R)); };
// Turn and size the regular frame about its own centre so corner i follows the pointer.
function moveRegular(p, i, target) {
  const n = p.length, c = centroid(p), v = sub(target, c);
  if (len(v) < 1) return null;
  return regularPoints(n, c, clampR(n, len(v)), Math.atan2(v.y, v.x) - (TAU * i) / n);
}
function projectRegular(p) {
  const n = p.length, c = centroid(p);
  const R = clampR(n, p.reduce((s, q) => s + len(sub(q, c)), 0) / n), v = sub(p[0], c);
  return clampAll(regularPoints(n, c, R, len(v) > 1 ? Math.atan2(v.y, v.x) : -Math.PI / 2));
}

// ── SMALL LINEAR ALGEBRA ──
// Solve A x = b (A square) by elimination with partial pivoting. Returns null if A is singular.
function solve(A, b) {
  const n = b.length, a = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[piv][c])) piv = r;
    if (Math.abs(a[piv][c]) < 1e-12) return null;
    [a[c], a[piv]] = [a[piv], a[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = a[r][c] / a[c][c];
      if (f) for (let k = c; k <= n; k++) a[r][k] -= f * a[c][k];
    }
  }
  return a.map((r, i) => r[n] / r[i]);
}
// The smallest weighted change to x0 that makes A x = b hold exactly.
function nearest(x0, A, b, wts) {
  const m = A.length, AW = A.map((r) => r.map((v, j) => v / wts[j]));
  const G = AW.map((r) => A.map((s) => r.reduce((t, v, j) => t + v * s[j], 0)));
  const res = b.map((v, k) => v - A[k].reduce((t, a, j) => t + a * x0[j], 0));
  const y = solve(G, res);
  if (!y) return null;
  return x0.map((v, j) => v + AW.reduce((t, r, k) => t + r[j] * y[k], 0));
}

// ── THE EQUIANGULAR POLYGON ──
// Every side keeps its direction (each turns 2π/n from the last), and only the side lengths and the
// frame's position change. Laid out from corner `from`, corner j is P + Σ L_k u_k over the sides between.
const directions = (n, theta) => Array.from({ length: n }, (_, k) => ({ x: Math.cos(theta + (TAU * k) / n), y: Math.sin(theta + (TAU * k) / n) }));
function layOut(n, from, P, L, u) {
  const out = [];
  out[from] = P;
  for (let s = 1; s < n; s++) { const j = (from + s) % n, k = (j + n - 1) % n; out[j] = add(out[k], mul(u[k], L[k])); }
  return out;
}
// Lengths and position, as little changed as possible, that close the frame and (if i ≥ 0) put corner i
// on target. No side gets shorter than MIN_LEN: a side that would is held there and the rest re-solve.
function solveEquiangular(p, theta, i = -1, target = null) {
  const n = p.length, u = directions(n, theta);
  const from = i >= 0 ? (i + Math.floor(n / 2)) % n : 0;
  const L0 = u.map((dir, k) => Math.max(MIN_LEN, dot(sub(p[(k + 1) % n], p[k]), dir)));
  const x0 = [p[from].x, p[from].y, ...L0];
  const wts = [8, 8, ...L0.map(() => 1)];
  const held = new Set();
  for (let round = 0; round <= n; round++) {
    const A = [], b = [];
    A.push([0, 0, ...u.map((d) => d.x)], [0, 0, ...u.map((d) => d.y)]); b.push(0, 0);
    if (i >= 0) {
      const rx = [1, 0, ...u.map(() => 0)], ry = [0, 1, ...u.map(() => 0)];
      for (let s = 0; s < (i - from + n) % n; s++) { const k = (from + s) % n; rx[2 + k] = u[k].x; ry[2 + k] = u[k].y; }
      A.push(rx, ry); b.push(target.x, target.y);
    }
    for (const k of held) { const r = new Array(n + 2).fill(0); r[2 + k] = 1; A.push(r); b.push(MIN_LEN); }
    const x = nearest(x0, A, b, wts);
    if (!x) return null;
    const L = x.slice(2), short = L.findIndex((v, k) => v < MIN_LEN - 1e-9 && !held.has(k));
    if (short < 0) return L.every((v) => v >= MIN_LEN - 1e-6) ? layOut(n, from, { x: x[0], y: x[1] }, L, u) : null;
    held.add(short);
  }
  return null;
}
const thetaOf = (p) => { const e = edges(p); return Math.atan2(e[0].y, e[0].x); };
const moveEquiangular = (p, i, target) => solveEquiangular(p, thetaOf(p), i, target);
function projectEquiangular(p) {
  const n = p.length, e = edges(p);
  // The best fit for the first side's direction: the average of every side's direction, turned back.
  let sx = 0, sy = 0;
  e.forEach((a, k) => { const t = Math.atan2(a.y, a.x) - (TAU * k) / n; sx += Math.cos(t) * len(a); sy += Math.sin(t) * len(a); });
  const q = solveEquiangular(p, Math.atan2(sy, sx));
  if (!q) return null;
  const shift = sub(centroid(p), centroid(q));
  return clampAll(q.map((v) => add(v, shift)));
}

// ── THE EQUILATERAL POLYGON ──
// Newton steps that change the corners as little as possible until every side has the same length.
// Corner i is held on the target, if one is given. Returns null if it cannot settle.
function solveEquilateral(p, i = -1, target = null) {
  const n = p.length, pts = p.map((q) => ({ ...q }));
  if (i >= 0) pts[i] = { ...target };
  let s = edges(pts).reduce((t, a) => t + len(a), 0) / n;
  const free = []; // [corner, axis] for every coordinate that may move, then s
  for (let k = 0; k < n; k++) if (k !== i) free.push([k, 'x'], [k, 'y']);
  const m = free.length + 1;
  for (let it = 0; it < 60; it++) {
    const e = edges(pts), g = e.map((a) => dot(a, a) - s * s);
    if (Math.max(...g.map(Math.abs)) < 1e-10 * s * s) return pts;
    // ∂g_k: side k runs from corner k to corner k+1.
    const J = e.map((a, k) => {
      const row = new Array(m).fill(0);
      free.forEach(([c, ax], col) => {
        if (c === (k + 1) % n) row[col] += 2 * a[ax];
        if (c === k) row[col] -= 2 * a[ax];
      });
      row[m - 1] = -2 * s;
      return row;
    });
    const G = J.map((r) => J.map((q) => r.reduce((t, v, j) => t + v * q[j], 0)));
    G.forEach((r, k) => (r[k] += 1e-9 * s * s));
    const y = solve(G, g.map((v) => -v));
    if (!y) return null;
    const dx = new Array(m).fill(0).map((_, j) => J.reduce((t, r, k) => t + r[j] * y[k], 0));
    free.forEach(([c, ax], col) => (pts[c][ax] += dx[col]));
    s += dx[m - 1];
    if (!finite(pts) || !(s > 0)) return null;
  }
  return null;
}
const moveEquilateral = (p, i, target) => solveEquilateral(p, i, target);
function projectEquilateral(p) { const q = solveEquilateral(p); return q && clampAll(q); }

// ── STARTING SHAPES ──
// A loose, lopsided frame of n sides around the middle of the board.
const JITTER = { r: [1, 0.8, 1.06, 0.9, 0.98, 0.79, 1.04, 0.87], a: [0.1, -0.12, 0.09, -0.06, 0.13, -0.1, 0.05, -0.08] };
export function looseStart(n) {
  return Array.from({ length: n }, (_, k) => {
    const a = -Math.PI / 2 + (TAU * k) / n + JITTER.a[k] * (5 / n), r = 178 * JITTER.r[k];
    return { x: CENTER.x + 1.3 * r * Math.cos(a), y: CENTER.y + r * Math.sin(a) };
  });
}
const newNgon = (n) => ({ points: looseStart(n), order: [] });
// A locked frame is convex when its angles are equal, simple otherwise, keeps its locks, and never has a
// side shorter than MIN_LEN.
const onBoard = (q) => q.every((v) => v.x >= M - 1e-9 && v.x <= W - M + 1e-9 && v.y >= M - 1e-9 && v.y <= H - M + 1e-9);
const fits = (q, f) => Boolean(q) && finite(q) && (f.has('anglesEqual') ? validConvex(q) : validSimpleN(q)) && satisfiesN(q, f, 1e-6) && edges(q).every((e) => len(e) >= MIN_LEN - 1e-6);

export function createPolygonJig({ rng = Math.random } = {}) {
  const inner = createJig({ rng });
  const ngons = Object.fromEntries(SIDES.filter((n) => n > 4).map((n) => [n, newNgon(n)]));
  let sides = 4, lastChallenge = '';
  const small = () => sides < 5;
  const here = () => ngons[sides];
  const state = {
    names: false,
    get sides() { return sides; },
    get points() { return small() ? inner.state.points : here().points; },
    get order() { return small() ? inner.state.order : here().order; },
    get dragging() { return inner.state.dragging; },
    set dragging(v) { inner.state.dragging = v; },
  };
  const locks = () => locksFor(sides);
  const inForce = () => small() ? inner.inForce() : new Set(here().order);
  const family = () => small() ? inner.family() : familyN(sides, inForce());
  const lockMode = (key) => small() ? inner.lockMode(key) : here().order.includes(key) ? 'imposed' : 'hidden';

  // Returns true if the corner moved. A refused move leaves every corner as it was. When the pointer
  // asks for more than a locked frame can give, the corner goes as far along the way as it can.
  function movePoint(i, target) {
    if (small()) return inner.movePoint(i, target);
    const g = here(), p = g.points;
    if (!p[i] || !target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) return false;
    target = clampPoint(target);
    const f = inForce();
    const attempt = (t) => {
      let q;
      if (f.has('sidesEqual') && f.has('anglesEqual')) q = moveRegular(p, i, t);
      else if (f.has('anglesEqual')) q = moveEquiangular(p, i, t);
      else if (f.has('sidesEqual')) q = moveEquilateral(p, i, t);
      else { q = p.map((v) => ({ ...v })); q[i] = t; }
      // A locked frame stops at the edge of the board rather than sliding along it.
      return f.size ? (fits(q, f) && onBoard(q) ? q : null) : q && validSimpleN(q) ? q : null;
    };
    let next = attempt(target);
    if (!next && f.size) {
      // Find the furthest point along the way that still works.
      let lo = 0, hi = 1, best = null;
      for (let k = 0; k < 10; k++) {
        const t = (lo + hi) / 2, q = attempt(add(p[i], mul(sub(target, p[i]), t)));
        if (q) { lo = t; best = q; } else hi = t;
      }
      next = lo > 0.02 ? best : null;
    }
    if (!next) return false;
    g.points = next;
    return true;
  }
  // Reshape a pentagon-to-octagon as little as possible so its locks hold.
  function projectN(p, f) {
    if (f.has('sidesEqual') && f.has('anglesEqual')) return projectRegular(p);
    if (f.has('anglesEqual')) return projectEquiangular(p);
    if (f.has('sidesEqual')) return projectEquilateral(p);
    return p;
  }
  function setConstraint(key, value) {
    if (small()) return inner.setConstraint(key, value);
    if (!ngonLocks.includes(key)) throw new Error(`Unknown constraint: ${key}`);
    const g = here(), on = g.order.includes(key);
    value = Boolean(value);
    if (on === value) return false;
    g.order = value ? [...g.order, key] : g.order.filter((k) => k !== key);
    const f = inForce();
    if (value && !satisfiesN(g.points, f)) {
      let q = projectN(g.points, f);
      // The regular polygon has every lock there is: it is the fallback for a frame that will not settle.
      if (!fits(q, f)) q = projectRegular(g.points);
      if (!fits(q, f)) q = projectRegular(looseStart(sides));
      g.points = q;
    }
    return true;
  }
  const toggleConstraint = (key) => setConstraint(key, !inForce().has(key));
  function setSides(n) {
    if (!SIDES.includes(n) || n === sides || state.dragging !== -1) return false;
    if (n < 5) inner.setShape(n === 3 ? 'tri' : 'quad');
    sides = n;
    return true;
  }
  function reset() { if (small()) inner.reset(); else ngons[sides] = newNgon(sides); }

  // ── RANDOM SHAPE (QUIZ) ──
  const rand = (a, b) => a + (b - a) * rng();
  const pick = (xs) => xs[Math.floor(rng() * xs.length)];
  const ngonDeck = (n) => [['loose', NAMES[n]], ['regular', 'regular ' + NAMES[n]], ['sidesEqual', 'equilateral ' + NAMES[n]], ['anglesEqual', 'equiangular ' + NAMES[n]]];
  function ngonChallenge(n, kind) {
    const phase = rand(0, TAU), R = rand(130, 180), c = { x: CENTER.x + rand(-20, 20), y: CENTER.y + rand(-12, 12) };
    let q;
    if (kind === 'loose') {
      // Corners in order around the middle at uneven distances: never crossed.
      const turn = rand(0, TAU);
      q = Array.from({ length: n }, (_, k) => {
        const a = turn + (TAU * k) / n + rand(-0.3, 0.3) * (Math.PI / n), r = R * rand(0.72, 1.08);
        return add(c, { x: 1.25 * r * Math.cos(a), y: r * Math.sin(a) });
      });
    } else if (kind === 'regular') q = regularPoints(n, c, R, phase);
    else if (kind === 'sidesEqual') {
      // Push one corner of a regular frame in or out; the sides stay equal and the angles stop matching.
      const base = regularPoints(n, c, R, phase), k = Math.floor(rng() * n), out = sub(base[k], c);
      q = solveEquilateral(base, k, add(base[k], mul(unit(out), rand(28, 46) * (rng() < 0.5 ? -1 : 1))));
    } else {
      // Uneven side lengths, every turn the same.
      const base = regularPoints(n, c, R * 0.9, phase), u = directions(n, Math.atan2(base[1].y - base[0].y, base[1].x - base[0].x));
      const L = u.map(() => 2 * R * 0.9 * Math.sin(Math.PI / n) * rand(0.6, 1.45));
      q = solveEquiangular(layOut(n, 0, base[0], L, u), Math.atan2(u[0].y, u[0].x));
    }
    q = q && clampAll(q);
    const f = new Set(kind === 'regular' ? ngonLocks : kind === 'loose' ? [] : [kind]);
    return fits(q, f) && (kind === 'loose' || kind === 'regular' || !satisfiesN(q, new Set(ngonLocks), 1e-3)) ? q : null;
  }
  // A new challenge: first a number of sides, evenly, then a kind of that polygon. Never the same name
  // twice running. The names layer goes off so the class can name it aloud.
  function randomShape() {
    if (state.dragging !== -1) return null;
    for (let tries = 0; tries < 40; tries++) {
      const n = pick(SIDES);
      if (n < 5) {
        const shape = n === 3 ? 'tri' : 'quad', deck = challengeDeck.filter(([s, name]) => s === shape && name !== lastChallenge);
        const [, name, choices] = pick(deck);
        inner.deal(shape, name, pick(choices));
        sides = n; lastChallenge = name; state.names = false;
        return { sides: n, name };
      }
      const [kind, name] = pick(ngonDeck(n).filter(([, nm]) => nm !== lastChallenge));
      const q = ngonChallenge(n, kind);
      if (!q) continue;
      ngons[n] = { points: q, order: kind === 'regular' ? [...ngonLocks] : kind === 'loose' ? [] : [kind] };
      sides = n; lastChallenge = name; state.names = false;
      return { sides: n, name };
    }
    return null;
  }

  function announcement(prefix = '') {
    if (small()) return inner.announcement(prefix);
    const order = here().order, f = inForce();
    const imposed = order.length ? `Imposed: ${order.map((k) => labels[k]).join('; ')}.` : 'No constraints imposed.';
    return `${prefix}${imposed}${f.size === 2 ? ` Together they make a regular ${NAMES[sides]}.` : ''}`;
  }
  // How the marks show, in the same words as the shape model: 'imposed', 'automatic' or 'hidden'.
  const parallelMode = (i) => small() ? inner.parallelMode(i) : 'hidden';
  const sideMark = (i) => small() ? inner.sideMark(i) : { mode: lockMode('sidesEqual'), count: 1 };
  const cornerMark = (i) => small() ? inner.cornerMark(i) : { kind: 'arc', mode: lockMode('anglesEqual') };

  // A plain, JSON-safe copy of everything the user has made, at every side count.
  function snapshot() {
    const copy = (g) => ({ points: g.points.map((p) => ({ ...p })), order: [...g.order] });
    return {
      sides, names: state.names, family: family(), points: state.points.map((p) => ({ ...p })), order: [...state.order],
      shapes: inner.snapshot(), ngons: Object.fromEntries(Object.entries(ngons).map(([n, g]) => [n, copy(g)])), lastChallenge,
    };
  }
  function load(s) {
    inner.load(s.shapes);
    for (const [n, g] of Object.entries(s.ngons || {})) if (ngons[n]) ngons[n] = { points: g.points.map((p) => ({ x: p.x, y: p.y })), order: g.order.filter((k) => ngonLocks.includes(k)) };
    sides = SIDES.includes(s.sides) ? s.sides : 4;
    if (sides < 5) inner.state.shape !== (sides === 3 ? 'tri' : 'quad') && inner.setShape(sides === 3 ? 'tri' : 'quad');
    state.names = Boolean(s.names);
    state.dragging = -1;
    lastChallenge = s.lastChallenge || '';
  }
  return {
    state, inner, locks, inForce, family, lockMode, movePoint, setConstraint, toggleConstraint, setSides, reset,
    randomShape, announcement, parallelMode, sideMark, cornerMark, snapshot, load,
  };
}

// Exposed for the tests.
export const _internal = { moveRegular, projectRegular, solveEquiangular, projectEquiangular, solveEquilateral, projectEquilateral, directions, layOut, rotate };
