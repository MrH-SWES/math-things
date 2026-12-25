// Real dice, tumbling: cubes, or anything whose sides come in opposite pairs, like the ten-sided one in ten.js.
// They have weight, spin, bounce, scrape, and knock each other about in a walled tray.
// A whole throw is worked out in one go, a few milliseconds, and then played back. So the dice always come
// to rest flat, the same throw looks the same on every machine, and a slow one can't change where they land.
//
// Fair: a cube looks the same whichever way up it starts, so giving each die one of the 24 ways up at random
// before the throw makes every number exactly as likely as the others, however it was thrown (fairStart).
import { Quaternion, Vector3 } from 'three';

const STEP = 1 / 240,
  KEEP = 4, // steps between saved frames: 60 a second
  G = 75; // units a second each second. One unit is 10 cm, so real gravity is 98; a little less reads as heavier
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const AXES = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)];

// The 24 ways a cube can sit square.
export const SQUARE = (() => {
  const out = [];
  for (const up of [[0, 0], [Math.PI / 2, 0], [Math.PI, 0], [-Math.PI / 2, 0], [0, Math.PI / 2], [0, -Math.PI / 2]]) {
    const tip = new Quaternion().setFromAxisAngle(AXES[0], up[0]).multiply(new Quaternion().setFromAxisAngle(AXES[1], up[1]));
    for (let k = 0; k < 4; k++) out.push(new Quaternion().setFromAxisAngle(AXES[2], (k * Math.PI) / 2).multiply(tip));
  }
  return out;
})();
export const fairStart = (q, random) => q.clone().multiply(SQUARE[Math.floor(random() * 24)]);

// Which face is up, as a direction in the die's own frame: [axis, sign].
export function faceUp(q) {
  const up = V(0, 0, 1).applyQuaternion(q.clone().invert());
  let a = 0;
  for (let i = 1; i < 3; i++) if (Math.abs(up.getComponent(i)) > Math.abs(up.getComponent(a))) a = i;
  return { axis: a, sign: Math.sign(up.getComponent(a)) || 1, flat: Math.abs(up.getComponent(a)) };
}
// The nearest way of lying perfectly flat.
export function flatten(q) {
  const { axis, sign } = faceUp(q);
  const now = AXES[axis].clone().multiplyScalar(sign).applyQuaternion(q);
  return new Quaternion().setFromUnitVectors(now, V(0, 0, 1)).multiply(q).normalize();
}

// Two cubes: do they overlap, along which direction, how deep, and where do they touch?
function touching(a, b, h) {
  const gap = b.p.clone().sub(a.p);
  if (gap.lengthSq() > 12 * h * h) return null;
  let deep = Infinity,
    normal = null;
  const test = (axis) => {
    const len = axis.length();
    if (len < 1e-5) return true;
    axis.divideScalar(len);
    let reach = 0;
    for (let i = 0; i < 3; i++) reach += h * (Math.abs(axis.dot(a.ax[i])) + Math.abs(axis.dot(b.ax[i])));
    const far = gap.dot(axis),
      over = reach - Math.abs(far);
    if (over <= 0) return false;
    if (over < deep) (deep = over), (normal = axis.clone().multiplyScalar(far < 0 ? -1 : 1));
    return true;
  };
  for (let i = 0; i < 3; i++) if (!test(a.ax[i].clone()) || !test(b.ax[i].clone())) return null;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (!test(a.ax[i].clone().cross(b.ax[j]))) return null;
  const points = [];
  const inside = (p, d) => AXES.every((_, i) => Math.abs(p.clone().sub(d.p).dot(d.ax[i])) <= h * 1.02);
  for (const c of corners(a, h)) if (inside(c, b)) points.push(c);
  for (const c of corners(b, h)) if (inside(c, a)) points.push(c);
  if (!points.length) points.push(a.p.clone().add(b.p).multiplyScalar(0.5)); // edge against edge
  return { normal, deep, points };
}
function corners(d, h) {
  const out = [];
  for (let i = 0; i < 8; i++) {
    const c = d.p.clone();
    for (let k = 0; k < 3; k++) c.addScaledVector(d.ax[k], i & (1 << k) ? h : -h);
    out.push(c);
  }
  return out;
}
const turnAxes = (d) => (d.ax = AXES.map((a) => a.clone().applyQuaternion(d.q)));

// Dice that aren't cubes knock against each other like balls: at the sizes and speeds here nobody can tell.
function balls(a, b, r) {
  const n = b.p.clone().sub(a.p),
    far = n.length();
  if (far >= r * 2 || !far) return null;
  n.divideScalar(far);
  return { normal: n, deep: r * 2 - far, points: [a.p.clone().add(b.p).multiplyScalar(0.5)] };
}
// Which way a die of some other shape lies: the side most nearly up, and how flat it is.
export function sideUp(q, sides) {
  const up = V(0, 0, 1).applyQuaternion(q.clone().invert());
  let side = 0;
  sides.forEach((n, i) => n.dot(up) > sides[side].dot(up) && (side = i));
  return { side, flat: sides[side].dot(up) };
}
const layFlat = (q, sides) => new Quaternion().setFromUnitVectors(sides[sideUp(q, sides).side].clone().applyQuaternion(q), V(0, 0, 1)).multiply(q).normalize();

// dice: [{ p, q, v, w }] at the moment of letting go. walls: { x0, x1, y0, y1 } and the felt at z = 0.
// shape, if they aren't cubes: { points: its corners, sides: which way each faces, rest: how high its middle is when it
// lies flat, ball: how close two may come, spin: one over how hard it is to turn }
export function throwDice(dice, { size, walls, most = 4.5, shape = null }) {
  const h = shape ? shape.rest : size / 2,
    spin = shape ? shape.spin : 6 / (size * size), // one over how hard a cube of weight 1 is to turn
    flatOf = shape ? (q) => sideUp(q, shape.sides).flat : (q) => faceUp(q).flat,
    cornersOf = shape ? (d) => shape.points.map((p) => p.clone().applyQuaternion(d.q).add(d.p)) : (d) => corners(d, h),
    meet = shape ? (a, b) => balls(a, b, shape.ball) : (a, b) => touching(a, b, h),
    apart = shape ? shape.ball * 2 : size * 0.98,
    all = dice.map((d) => ({ p: d.p.clone(), q: d.q.clone().normalize(), v: d.v.clone(), w: d.w.clone(), still: 0 }));
  const frames = all.map(() => []),
    hits = [];
  const planes = [
    { n: V(0, 0, 1), d: 0, felt: true },
    { n: V(1, 0, 0), d: walls.x0 },
    { n: V(-1, 0, 0), d: -walls.x1 },
    { n: V(0, 1, 0), d: walls.y0 },
    { n: V(0, -1, 0), d: -walls.y1 },
  ];
  const rel = V(),
    tan = V(),
    arm = V(),
    arm2 = V(),
    cr = V();
  // Push two things apart where they touch, and scrape. `b` is null for the tray.
  function bump(a, b, at, n, bounce, grip) {
    arm.copy(at).sub(a.p);
    rel.copy(a.w).cross(arm).add(a.v);
    if (b) {
      arm2.copy(at).sub(b.p);
      rel.sub(cr.copy(b.w).cross(arm2)).sub(b.v);
    }
    const into = -rel.dot(n);
    if (into <= 0) return 0;
    const heft = (dir) => 1 + spin * cr.copy(arm).cross(dir).lengthSq() + (b ? 1 + spin * cr.copy(arm2).cross(dir).lengthSq() : 0);
    const push = ((1 + (into > 2.2 ? bounce : 0)) * into) / heft(n);
    const apply = (dir, j) => {
      a.v.addScaledVector(dir, j);
      a.w.addScaledVector(cr.copy(arm).cross(dir), j * spin);
      if (!b) return;
      b.v.addScaledVector(dir, -j);
      b.w.addScaledVector(cr.copy(arm2).cross(dir), -j * spin);
    };
    tan.copy(rel).addScaledVector(n, into);
    const slide = tan.length();
    apply(n, push);
    if (slide > 1e-4) {
      tan.divideScalar(slide);
      apply(tan, -Math.min(grip * push, slide / heft(tan)));
    }
    return into;
  }
  const save = () => all.forEach((d, i) => frames[i].push([d.p.x, d.p.y, d.p.z, d.q.x, d.q.y, d.q.z, d.q.w]));
  save();
  const dq = new Quaternion();
  let steps = 0;
  const limit = most / STEP;
  while (steps < limit) {
    steps++;
    for (const d of all) {
      d.v.z -= G * STEP;
      d.w.multiplyScalar(0.9985);
      turnAxes(d);
      d.c = cornersOf(d);
      d.hit = 0;
    }
    const pairs = [];
    for (let i = 0; i < all.length; i++)
      for (let j = 0; j < i; j++) {
        const t = meet(all[i], all[j]);
        if (t) pairs.push([all[i], all[j], t]);
      }
    for (let round = 0; round < 5; round++) {
      for (const [a, b, t] of pairs) {
        const n = tan.copy(t.normal).negate().clone();
        for (const at of t.points) {
          const hard = bump(a, b, at, n, 0.35, 0.25);
          if (!round && hard > 3) hits.push({ t: steps * STEP * 1000, hard: Math.min(1, hard / 28), kind: 'die' });
        }
      }
      for (const d of all)
        for (const w of planes)
          for (const c of d.c) {
            if (c.dot(w.n) - w.d > 0) continue;
            const hard = bump(d, null, c, w.n, w.felt ? 0.32 : 0.5, w.felt ? 0.42 : 0.2);
            d.hit++;
            if (!round && hard > 4) hits.push({ t: steps * STEP * 1000, hard: Math.min(1, hard / 34), kind: w.felt ? 'felt' : 'wall' });
          }
    }
    // Ease apart whatever still overlaps, a little each step, so nothing pops.
    for (const [a, b, t] of pairs) {
      const by = Math.max(0, t.deep - 0.004) * 0.2;
      a.p.addScaledVector(t.normal, -by);
      b.p.addScaledVector(t.normal, by);
    }
    for (const d of all) {
      for (const w of planes) {
        let low = 0;
        for (const c of d.c) low = Math.min(low, c.dot(w.n) - w.d);
        if (low < -0.002) d.p.addScaledVector(w.n, -low * 0.3);
      }
      d.p.addScaledVector(d.v, STEP);
      const turn = d.w.length();
      if (turn > 1e-6) d.q.premultiply(dq.setFromAxisAngle(tan.copy(d.w).divideScalar(turn), turn * STEP)).normalize();
      // Lying flat and hardly moving: the felt holds it.
      const calm = d.hit >= 4 && d.v.lengthSq() < 0.35 && d.w.lengthSq() < 0.6 && flatOf(d.q) > 0.995;
      d.still = calm ? d.still + 1 : 0;
      if (d.still > 6) d.v.multiplyScalar(0.8), d.w.multiplyScalar(0.8);
    }
    if (steps % KEEP === 0) save();
    if (all.every((d) => d.still > 26)) break;
  }
  // At rest: exactly flat, exactly on the felt. The last few frames ease into it.
  const rest = all.map((d) => ({ p: V(d.p.x, d.p.y, h), q: shape ? layFlat(d.q, shape.sides) : flatten(d.q) }));
  const good =
    all.every((d) => d.still > 6 && Math.abs(d.p.z - h) < 0.06 && flatOf(d.q) > 0.99) &&
    rest.every((r, i) => rest.every((s, j) => j <= i || r.p.distanceTo(s.p) > apart * 0.99));
  const q = new Quaternion();
  frames.forEach((f, i) => {
    const n = Math.min(10, f.length - 1);
    for (let k = 1; k <= n; k++) {
      const g = f[f.length - 1 - n + k],
        e = (k / n) ** 2;
      const p = V(g[0], g[1], g[2]).lerp(rest[i].p, e);
      q.set(g[3], g[4], g[5], g[6]).slerp(rest[i].q, e);
      f[f.length - 1 - n + k] = [p.x, p.y, p.z, q.x, q.y, q.z, q.w];
    }
  });
  return { frames, hits, rest, good, ms: (frames[0].length - 1) * KEEP * STEP * 1000 };
}
// Where a die is `t` milliseconds into its throw.
const qa = new Quaternion(),
  qb = new Quaternion();
export function poseAt(frames, t, p, q) {
  const at = Math.max(0, Math.min(frames.length - 1, t / (KEEP * STEP * 1000))),
    i = Math.min(frames.length - 2, Math.floor(at)),
    k = at - i,
    a = frames[Math.max(0, i)],
    b = frames[Math.max(0, i) + 1] ?? a;
  p.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
  q.copy(qa.set(a[3], a[4], a[5], a[6])).slerp(qb.set(b[3], b[4], b[5], b[6]), k);
}
