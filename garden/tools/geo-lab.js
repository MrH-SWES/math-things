// Native Garden rebuild of apps/geo-lab/index.html. A floor tool: catalog row ['geo-lab', 'Geo Lab', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (4.G.1–2, 4.MD.5–7, 5.G.3–4): four free workbenches on one porcelain drafting card,
// grid points one Garden unit (10 cm) apart, no tiers, no locks, no collection.
//   Lines: tap a grid spot for a point; tap a point, then another, for a segment; with an end picked, tap
//     the arrow beyond it and that end runs on forever, a ray, and both ends, a line. Crossings glow green.
//   Angles: tap the protractor's vertex, then its arc, for a ray (to the nearest 5°); a second ray makes an
//     angle, read in degrees. Drag a ray's bead (or tap it, then the arc) to move it.
//   Triangles: a fixed base AB. Tap A, then the protractor's arc, for the angle at A; the same at B. Where
//     the rays meet is C. The angles at each corner are marked, and the third always makes 180°.
//   Quadrilaterals: a grid whose rows alternate, so both rectangles and 60° rhombuses fit. Place four corners,
//     join them, and the closed shape is named: square, rectangle, rhombus, parallelogram, trapezoid, kite.
// The eye shows the names and the marks: acute, right or obtuse; the triangle's names and its sum; the
// quadrilateral's name with its right angles and parallel sides.
import * as THREE from 'three';
import { V3, buzz, porcelain, mesh, box, decal, pointer, gestures, RECORD_CSS, EYE, CLEAR, button, FONT } from '../kit.js';

export const BENCHES = [
  ['t1', 'Lines', 'Points, segments, rays and lines'],
  ['t2', 'Angles', 'Angles'],
  ['t3', 'Triangles', 'Triangles'],
  ['t4', 'Quadrilaterals', 'Quadrilaterals'],
];
// Bench 1: a dot grid 11 by 7
const G = { cols: 11, rows: 7 };
// Bench 2: a protractor, 0° on the left
const PROT = { v: { x: 5, y: 0.7 }, R: 4.6 };
// Bench 3: a base of five and a half units
const TRI = { A: { x: 2.25, y: 0.9 }, B: { x: 7.75, y: 0.9 }, R: 3 };
// Bench 4: rows that alternate by half a unit, √3/2 apart
const RH_V = Math.sqrt(3) / 2;
export function rhombille() {
  const pts = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 10; c++) pts.push({ x: c + (r % 2 ? 0.5 : 0), y: r * RH_V, r, c });
  return pts;
}
const INK = 0x1d1d1f,
  BLUE = 0x007aff,
  RED = 0xff3b30,
  GREEN = 0x34c759,
  PURPLE = 0xaf52de,
  ORANGE = 0xff9500,
  GREY = 0xc7c7cc;
const BACK = 7.4; // where the record's readout sits, along the card's back edge

// ── PURE GEOMETRY (shared with the tests) ──
const same = (a, b) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;
export function crossPoint(s1, s2) {
  const x1 = s1.a.x, y1 = s1.a.y, x2 = s1.b.x, y2 = s1.b.y;
  const x3 = s2.a.x, y3 = s2.a.y, x4 = s2.b.x, y4 = s2.b.y;
  const d = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(d) < 1e-6) return null;
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / d;
  const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / d;
  return t > 0.01 && t < 0.99 && u > 0.01 && u < 0.99 ? { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) } : null;
}
export const angleType = (deg) => (deg < 88 ? 'acute' : deg <= 92 ? 'right' : 'obtuse');
// the base angles at A and B make a triangle only when they leave room for a third
export function triangle(a, b) {
  if (a == null || b == null) return null;
  const c = 180 - a - b;
  if (c <= 0) return { sum: a + b };
  const { A, B } = TRI;
  const ra = (a * Math.PI) / 180,
    rb = (b * Math.PI) / 180;
  const dA = { x: Math.cos(ra), y: Math.sin(ra) },
    dB = { x: -Math.cos(rb), y: Math.sin(rb) };
  const det = dA.x * dB.y - dA.y * dB.x;
  const t = ((B.x - A.x) * dB.y) / det;
  const C = { x: A.x + t * dA.x, y: A.y + t * dA.y };
  const sides = [B.x - A.x, Math.hypot(C.x - A.x, C.y - A.y), Math.hypot(C.x - B.x, C.y - B.y)];
  const eq = (p, q) => Math.abs(p - q) < 0.05;
  const bySides = eq(sides[0], sides[1]) && eq(sides[1], sides[2]) ? 'equilateral' : eq(sides[0], sides[1]) || eq(sides[1], sides[2]) || eq(sides[0], sides[2]) ? 'isosceles' : 'scalene';
  const mx = Math.max(a, b, c);
  const byAngles = mx >= 88 && mx <= 92 ? 'right' : mx > 92 ? 'obtuse' : 'acute';
  return { C, angles: [a, b, Math.round(c * 10) / 10], sides, bySides, byAngles };
}
export function ordered(segs) {
  if (segs.length < 4) return null;
  const verts = [],
    start = segs[0].a,
    used = new Set();
  let cur = start;
  for (let i = 0; i < 4; i++) {
    verts.push(cur);
    let found = false;
    for (let j = 0; j < segs.length; j++) {
      if (used.has(j)) continue;
      if (same(segs[j].a, cur)) (used.add(j), (cur = segs[j].b), (found = true));
      else if (same(segs[j].b, cur)) (used.add(j), (cur = segs[j].a), (found = true));
      if (found) break;
    }
    if (!found) return null;
  }
  return same(cur, start) ? verts : null;
}
export function classifyQuad(verts) {
  const sides = verts.map((v, i) => ({ a: v, b: verts[(i + 1) % 4] }));
  const dir = (s) => { const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l }; };
  const parallel = (s, t) => { const p = dir(s), q = dir(t); return Math.abs(p.x * q.y - p.y * q.x) < 0.01; };
  const perpendicular = (s, t) => { const p = dir(s), q = dir(t); return Math.abs(p.x * q.x + p.y * q.y) < 0.05; };
  const lens = sides.map((s) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y));
  const eq = (p, q) => Math.abs(p - q) < 0.075;
  const pairs = [parallel(sides[0], sides[2]), parallel(sides[1], sides[3])];
  const n = pairs.filter(Boolean).length;
  const rightAngles = [0, 1, 2, 3].filter((i) => perpendicular(sides[(i + 3) % 4], sides[i]));
  const allRight = rightAngles.length === 4;
  const allEq = eq(lens[0], lens[1]) && eq(lens[1], lens[2]) && eq(lens[2], lens[3]);
  const kite = (eq(lens[0], lens[1]) && eq(lens[2], lens[3]) && !eq(lens[0], lens[2])) || (eq(lens[0], lens[3]) && eq(lens[1], lens[2]) && !eq(lens[0], lens[1]));
  const is = { quadrilateral: true, trapezoid: n === 1, kite, parallelogram: n === 2, rectangle: n === 2 && allRight, rhombus: n === 2 && allEq, square: n === 2 && allRight && allEq };
  const name = is.square ? 'Square' : is.rectangle ? 'Rectangle' : is.rhombus ? 'Rhombus' : is.parallelogram ? 'Parallelogram' : is.trapezoid ? 'Trapezoid' : is.kite ? 'Kite' : 'Quadrilateral';
  return { name, is, pairs, rightAngles, lens };
}

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Workbench">
${BENCHES.map(([id, short, long]) => `<button class="gl-b" id="b_${id}" aria-label="${long}" aria-pressed="${id === 't1'}">${short}</button>`).join('')}
</div>
<div class="tools" role="group" aria-label="View">
${button('recordBtn', 'Show the names and marks', EYE, false)}
${button('clearBtn', 'Clear the workbench', CLEAR)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS +
      `.gl-b { font: 700 13px ${FONT}; padding: 0 10px; min-width: 44px; height: 44px; border-radius: 12px; border: 0; background: transparent; color: #6e6e73; cursor: pointer; }
.gl-b[aria-pressed="true"] { background: rgba(0,0,0,0.07); color: #1d1d1f; }
@media (max-width: 520px) { .gl-b { font-size: 11px; padding: 0 6px; } }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let bench = 't1',
    record = false;
  // bench state, kept while you switch benches
  const t1 = { pts: [], segs: [], sel: -1 };
  const t2 = { rays: [], vertex: false, waiting: false, sel: -1 };
  const t3 = { a: null, b: null, sel: null };
  const t4 = { pts: [], segs: [], sel: -1, complete: false };

  // ── THE CARD ──
  const card = mesh(box(12.4, 9.2, 0.12, 0.08), porcelain(), false);
  card.position.set(5, 3.45, -0.06);
  card.receiveShadow = true;
  group.add(card);
  const ink = new THREE.Group();
  group.add(ink);
  const mats = new Map();
  const mat = (c, o = 1) => {
    const k = c + ':' + o;
    if (!mats.has(k)) mats.set(k, o < 1 ? new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false }) : new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
    return mats.get(k);
  };
  const Z = 0.004;
  // a flat inked strip from a to b
  function strip(a, b, w, c, z = Z, o = 1) {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-6) return null;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, w), mat(c, o));
    m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, z);
    m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
    ink.add(m);
    return m;
  }
  // a raised rod: what you have drawn stands proud of the card
  function rod(a, b, c = INK, r = 0.045) {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-6) return;
    const m = mesh(new THREE.CylinderGeometry(r, r, len, 10), mat(c), false);
    m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, r);
    m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2;
    ink.add(m);
  }
  function dot(p, r, c, z = Z + 0.001) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), mat(c));
    m.position.set(p.x, p.y, z);
    ink.add(m);
    return m;
  }
  function bead(p, r, c) {
    const m = mesh(new THREE.SphereGeometry(r, 20, 14), new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.3, clearcoat: 0.8 }));
    m.position.set(p.x, p.y, r * 0.8);
    ink.add(m);
    return m;
  }
  function arrowhead(p, d, c = INK, s = 0.32) {
    const shape = new THREE.Shape([new THREE.Vector2(s, 0), new THREE.Vector2(-s * 0.5, s * 0.6), new THREE.Vector2(-s * 0.5, -s * 0.6)]);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(c));
    m.position.set(p.x, p.y, 0.05);
    m.rotation.z = Math.atan2(d.y, d.x);
    ink.add(m);
    return m;
  }
  function label(text, p, color = '#1D1D1F', h = 0.42, z = 0.02) {
    const t = decal(text, color, Math.max(0.6, 0.3 * text.length * (h / 0.42) + 0.3), h, { weight: 800 });
    t.position.set(p.x, p.y, z);
    ink.add(t);
    return t;
  }
  function arc(c, r, a0, a1, color, w = 0.04, n = 32) {
    let prev = null;
    for (let k = 0; k <= n; k++) {
      const t = a0 + ((a1 - a0) * k) / n,
        p = { x: c.x + Math.cos(t) * r, y: c.y + Math.sin(t) * r };
      if (prev) strip(prev, p, w, color, Z + 0.002);
      prev = p;
    }
  }
  function wedge(c, r, a0, a1, color, o) {
    const g = new THREE.CircleGeometry(r, 40, a0, a1 - a0);
    const m = new THREE.Mesh(g, mat(color, o));
    m.position.set(c.x, c.y, Z + 0.0005);
    ink.add(m);
  }
  // a protractor engraved around c: 0° along d0, sweeping a half turn toward up
  function protractor(c, R, toDir, big = true) {
    for (let d = 0; d <= 180; d += 5) {
      const u = toDir(d),
        is90 = d % 90 === 0,
        is45 = d % 45 === 0,
        is30 = d % 30 === 0;
      const t = is90 ? 0.45 : is45 ? 0.34 : is30 ? 0.26 : 0.18;
      strip({ x: c.x + u.x * R, y: c.y + u.y * R }, { x: c.x + u.x * (R - t), y: c.y + u.y * (R - t) }, is90 ? 0.06 : is45 ? 0.045 : 0.03, is90 ? INK : is45 ? 0x6e6e73 : 0x9a9aa0);
      if (is90 || is45) label(String(d), { x: c.x + u.x * (R - (big ? 0.75 : 0.62)), y: c.y + u.y * (R - (big ? 0.75 : 0.62)) }, is90 ? '#1D1D1F' : '#8E8E93', is90 ? 0.34 : 0.28);
    }
    // the arc runs through 90°, the way the scale reads
    for (let d = 0; d < 180; d += 2.5) {
      const u = toDir(d),
        w = toDir(d + 2.5);
      strip({ x: c.x + u.x * R, y: c.y + u.y * R }, { x: c.x + w.x * R, y: c.y + w.y * R }, 0.025, 0xc9c9cf);
    }
  }
  const readout = (text, color = '#1D1D1F') => text && label(text, { x: 5, y: BACK }, color, 0.55);

  // ── DRAWING EACH BENCH ──
  const protDir = (deg) => ({ x: -Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });
  const triDir = (v, deg) => (v === 'A' ? { x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) } : { x: -Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });
  const unit = (s) => { const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l }; };
  // where a ray from p along d leaves the grid's frame
  function toEdge(p, d) {
    const lo = { x: -0.6, y: -0.6 },
      hi = { x: G.cols - 1 + 0.6, y: G.rows - 1 + 0.6 };
    let t = Infinity;
    if (d.x > 1e-9) t = Math.min(t, (hi.x - p.x) / d.x);
    if (d.x < -1e-9) t = Math.min(t, (lo.x - p.x) / d.x);
    if (d.y > 1e-9) t = Math.min(t, (hi.y - p.y) / d.y);
    if (d.y < -1e-9) t = Math.min(t, (lo.y - p.y) / d.y);
    return { x: p.x + d.x * t, y: p.y + d.y * t };
  }
  function extArrows() {
    const out = [];
    t1.segs.forEach((s, i) => {
      const u = unit(s);
      if (!s.extA) out.push({ at: { x: s.a.x - u.x * 0.75, y: s.a.y - u.y * 0.75 }, end: s.a, d: { x: -u.x, y: -u.y }, seg: i, which: 'A' });
      if (!s.extB) out.push({ at: { x: s.b.x + u.x * 0.75, y: s.b.y + u.y * 0.75 }, end: s.b, d: u, seg: i, which: 'B' });
    });
    const p = t1.pts[t1.sel];
    return p ? out.filter((a) => same(a.end, p)) : [];
  }
  const kindOf = (s) => (s.extA && s.extB ? 'line' : s.extA || s.extB ? 'ray' : 'segment');
  function drawT1() {
    for (let c = 0; c < G.cols; c++) strip({ x: c, y: 0 }, { x: c, y: G.rows - 1 }, 0.012, 0xe8e8ed);
    for (let r = 0; r < G.rows; r++) strip({ x: 0, y: r }, { x: G.cols - 1, y: r }, 0.012, 0xe8e8ed);
    for (let c = 0; c < G.cols; c++) for (let r = 0; r < G.rows; r++) dot({ x: c, y: r }, 0.06, 0xc4c4ca);
    t1.segs.forEach((s) => {
      const u = unit(s);
      if (s.extA) {
        const e = toEdge(s.a, { x: -u.x, y: -u.y });
        rod(s.a, e, 0x8e8e93, 0.03);
        arrowhead(e, { x: -u.x, y: -u.y }, 0x8e8e93, 0.26);
      }
      if (s.extB) {
        const e = toEdge(s.b, u);
        rod(s.b, e, 0x8e8e93, 0.03);
        arrowhead(e, u, 0x8e8e93, 0.26);
      }
      rod(s.a, s.b);
      if (record) {
        // a third of the way along, so two figures crossing at their middles keep their names apart
        const m = { x: s.a.x + (s.b.x - s.a.x) / 3 - u.y * 0.45, y: s.a.y + (s.b.y - s.a.y) / 3 + u.x * 0.45 };
        label(kindOf(s), m, '#3A3D42', 0.36, 0.12);
      }
    });
    t1.pts.forEach((p, i) => bead(p, i === t1.sel ? 0.2 : 0.14, i === t1.sel ? BLUE : RED));
    for (let i = 0; i < t1.segs.length; i++)
      for (let j = i + 1; j < t1.segs.length; j++) {
        const c = crossPoint(t1.segs[i], t1.segs[j]);
        if (c && !t1.pts.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 0.08)) bead(c, 0.13, GREEN);
      }
    for (const a of extArrows()) {
      dot(a.at, 0.3, BLUE, Z + 0.001).material = mat(BLUE, 0.12);
      arrowhead(a.at, a.d, BLUE, 0.22);
    }
  }
  function drawT2() {
    const { v, R } = PROT;
    protractor(v, R, protDir);
    strip({ x: v.x - R - 0.25, y: v.y }, { x: v.x + R + 0.25, y: v.y }, 0.015, 0xe5e5ea);
    if (t2.rays.length === 2) {
      const [d0, d1] = [Math.min(...t2.rays), Math.max(...t2.rays)];
      const deg = d1 - d0,
        type = angleType(deg),
        col = { acute: BLUE, right: PURPLE, obtuse: GREEN }[type];
      // in floor angles, protDir(d) points at π − d
      const a0 = Math.PI - (d1 * Math.PI) / 180,
        a1 = Math.PI - (d0 * Math.PI) / 180;
      wedge(v, R * 0.3, a0, a1, col, 0.12);
      arc(v, R * 0.3, a0, a1, col, 0.025);
      if (type === 'right') {
        const p = protDir(d0),
          q = protDir(d1),
          s = 0.35;
        strip({ x: v.x + p.x * s, y: v.y + p.y * s }, { x: v.x + (p.x + q.x) * s, y: v.y + (p.y + q.y) * s }, 0.04, PURPLE, Z + 0.003);
        strip({ x: v.x + q.x * s, y: v.y + q.y * s }, { x: v.x + (p.x + q.x) * s, y: v.y + (p.y + q.y) * s }, 0.04, PURPLE, Z + 0.003);
      }
    }
    t2.rays.forEach((deg, i) => {
      const d = protDir(deg),
        tip = { x: v.x + d.x * R * 0.92, y: v.y + d.y * R * 0.92 };
      rod(v, tip);
      arrowhead(tip, d);
      bead({ x: v.x + d.x * R, y: v.y + d.y * R }, i === t2.sel ? 0.24 : 0.2, i === t2.sel ? ORANGE : BLUE);
    });
    bead(v, t2.vertex ? 0.17 : 0.22, t2.vertex ? RED : 0xffb3ae);
    if (t2.waiting) dot(v, 0.42, RED).material = mat(RED, 0.18);
    // the degrees always read; the name of the angle comes with the eye
    if (t2.rays.length === 2) {
      const deg = Math.abs(t2.rays[1] - t2.rays[0]);
      const type = angleType(deg);
      readout(`${deg}°` + (record ? `   ${type === 'right' ? 'Right angle' : type[0].toUpperCase() + type.slice(1)}` : ''), { acute: '#007AFF', right: '#AF52DE', obtuse: '#34C759' }[type]);
    } else readout('—', '#AEAEB2');
  }
  function drawT3() {
    const { A, B, R } = TRI;
    strip({ x: A.x - 0.75, y: A.y }, { x: B.x + 0.75, y: B.y }, 0.02, 0xe5e5ea);
    if (t3.sel) protractor(t3.sel === 'A' ? A : B, R, (d) => triDir(t3.sel, d), false);
    const tri = triangle(t3.a, t3.b);
    const C = tri?.C;
    for (const [P, ang, vtx] of [[A, t3.a, 'A'], [B, t3.b, 'B']]) {
      if (ang == null) continue;
      const d = triDir(vtx, ang),
        L = C ? Math.hypot(C.x - P.x, C.y - P.y) + 0.5 : R * 1.5;
      const tip = { x: P.x + d.x * L, y: P.y + d.y * L };
      rod(P, tip, INK, 0.035);
      arrowhead(tip, d, INK, 0.24);
    }
    rod(A, B, INK, 0.05);
    if (C) {
      const shape = new THREE.Shape([A, B, C].map((p) => new THREE.Vector2(p.x, p.y)));
      const fill = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(BLUE, 0.08));
      fill.position.z = Z;
      ink.add(fill);
      [[A, B], [B, C], [C, A]].forEach(([p, q]) => strip(p, q, 0.035, BLUE, Z + 0.001));
      bead(C, 0.15, BLUE);
      // each corner's angle, marked inside the corner
      const corner = (P, Q1, Q2, deg) => {
        const u1 = Math.atan2(Q1.y - P.y, Q1.x - P.x),
          u2 = Math.atan2(Q2.y - P.y, Q2.x - P.x);
        let d = u2 - u1;
        while (d <= -Math.PI) d += 2 * Math.PI;
        while (d > Math.PI) d -= 2 * Math.PI;
        arc(P, 0.7, u1, u1 + d, BLUE, 0.03, 20);
        const mid = u1 + d / 2;
        label(`${Math.round(deg)}°`, { x: P.x + Math.cos(mid) * 1.15, y: P.y + Math.sin(mid) * 1.15 }, '#007AFF', 0.34);
        if (Math.abs(deg - 90) <= 2) {
          const s = 0.3,
            p1 = { x: P.x + Math.cos(u1) * s, y: P.y + Math.sin(u1) * s },
            p2 = { x: P.x + Math.cos(u2) * s, y: P.y + Math.sin(u2) * s },
            pc = { x: p1.x + Math.cos(u2) * s, y: p1.y + Math.sin(u2) * s };
          strip(p1, pc, 0.035, PURPLE, Z + 0.003);
          strip(p2, pc, 0.035, PURPLE, Z + 0.003);
        }
      };
      corner(A, B, C, tri.angles[0]);
      corner(B, C, A, tri.angles[1]);
      corner(C, A, B, tri.angles[2]);
      label('C', { x: C.x, y: C.y + 0.45 }, '#007AFF', 0.34);
    }
    bead(A, t3.sel === 'A' ? 0.22 : 0.17, t3.sel === 'A' ? ORANGE : BLUE);
    bead(B, t3.sel === 'B' ? 0.22 : 0.17, t3.sel === 'B' ? ORANGE : BLUE);
    label('A', { x: A.x, y: A.y - 0.5 }, '#007AFF', 0.34);
    label('B', { x: B.x, y: B.y - 0.5 }, '#007AFF', 0.34);
    if (record && t3.a != null && t3.b != null) {
      if (!C) readout(`${t3.a}° + ${t3.b}° = ${t3.a + t3.b}°`, '#8E8E93');
      else {
        const [a, b, c] = tri.angles;
        const cap = (s) => s[0].toUpperCase() + s.slice(1);
        readout(`${cap(tri.bySides)} ${cap(tri.byAngles)}:  ${Math.round(a)}° + ${Math.round(b)}° + ${Math.round(c)}° = 180°`, { acute: '#007AFF', right: '#AF52DE', obtuse: '#34C759' }[tri.byAngles]);
      }
    }
  }
  function drawT4() {
    const pts = rhombille();
    const rows = {};
    pts.forEach((p) => (rows[p.r] ??= []).push(p));
    Object.values(rows).forEach((row) => row.forEach((p, i) => row[i + 1] && strip(p, row[i + 1], 0.01, 0xe8e8ed)));
    // verticals where rows two apart line up, and the 60° diagonals between neighbouring rows
    for (const p of pts) {
      const up2 = pts.find((q) => q.r === p.r + 2 && Math.abs(q.x - p.x) < 1e-6);
      if (up2) strip(p, up2, 0.01, 0xe8e8ed);
      for (const q of pts) if (q.r === p.r + 1 && Math.abs(Math.hypot(q.x - p.x, q.y - p.y) - 1) < 1e-6) strip(p, q, 0.008, 0xdddddd);
    }
    pts.forEach((p) => dot(p, 0.06, p.r % 2 ? 0xc0ab96 : 0xc4c4ca));
    t4.segs.forEach((s) => rod(s.a, s.b));
    const verts = t4.complete ? ordered(t4.segs) : null;
    if (verts) {
      const fill = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(verts.map((v) => new THREE.Vector2(v.x, v.y)))), mat(BLUE, 0.08));
      fill.position.z = Z;
      ink.add(fill);
      const cls = classifyQuad(verts);
      const sides = verts.map((v, i) => [v, verts[(i + 1) % 4]]);
      if (record) {
        for (const i of cls.rightAngles) {
          const v = verts[i],
            p = verts[(i + 3) % 4],
            n = verts[(i + 1) % 4];
          const l1 = Math.hypot(p.x - v.x, p.y - v.y),
            l2 = Math.hypot(n.x - v.x, n.y - v.y),
            s = 0.25;
          const p1 = { x: v.x + ((p.x - v.x) / l1) * s, y: v.y + ((p.y - v.y) / l1) * s },
            p2 = { x: v.x + ((n.x - v.x) / l2) * s, y: v.y + ((n.y - v.y) / l2) * s };
          const pc = { x: p1.x + ((n.x - v.x) / l2) * s, y: p1.y + ((n.y - v.y) / l2) * s };
          strip(p1, pc, 0.035, PURPLE, Z + 0.003);
          strip(p2, pc, 0.035, PURPLE, Z + 0.003);
        }
        cls.pairs.forEach((par, pi) => {
          if (!par) return;
          for (const [a, b] of [sides[pi], sides[pi + 2]]) {
            const d = { x: b.x - a.x, y: b.y - a.y },
              l = Math.hypot(d.x, d.y),
              u = { x: d.x / l, y: d.y / l },
              nrm = { x: -u.y * 0.15, y: u.x * 0.15 };
            const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            for (const off of [-0.08, 0.08]) {
              const c = { x: m.x + u.x * off, y: m.y + u.y * off };
              strip({ x: c.x - nrm.x, y: c.y - nrm.y }, { x: c.x + nrm.x, y: c.y + nrm.y }, 0.04, pi === 0 ? GREEN : ORANGE, 0.1);
            }
          }
        });
        readout(cls.name, '#007AFF');
      }
      // equal sides carry the same number of ticks
      const groups = {};
      cls.lens.forEach((l, i) => (groups[Math.round(l * 40)] ??= []).push(i));
      Object.values(groups)
        .filter((g) => g.length >= 2)
        .forEach((g, gi) =>
          g.forEach((i) => {
            const [a, b] = sides[i],
              l = Math.hypot(b.x - a.x, b.y - a.y),
              u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l },
              nrm = { x: -u.y * 0.13, y: u.x * 0.13 },
              m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            for (let t = 0; t <= gi; t++) {
              const off = (t - gi / 2) * 0.1,
                c = { x: m.x + u.x * off, y: m.y + u.y * off };
              strip({ x: c.x - nrm.x, y: c.y - nrm.y }, { x: c.x + nrm.x, y: c.y + nrm.y }, 0.035, BLUE, 0.1);
            }
          }),
        );
    }
    t4.pts.forEach((p, i) => {
      bead(p, i === t4.sel ? 0.2 : 0.14, i === t4.sel ? BLUE : RED);
      label('ABCD'[i], { x: p.x + 0.32, y: p.y + 0.3 }, '#007AFF', 0.32, 0.12);
    });
  }
  // a very tall triangle runs off the card; the tool's bounds grow to hold its apex
  function bounds() {
    const b = new THREE.Box3(new V3(-1.2, -1.15, -0.12), new V3(11.2, 8.05, 0.5));
    const C = bench === 't3' && triangle(t3.a, t3.b)?.C;
    if (C) b.expandByPoint(new V3(C.x, C.y + 1, 0.5));
    return b;
  }
  function draw() {
    ink.traverse((o) => o !== ink && o.geometry?.dispose?.());
    ink.clear();
    ({ t1: drawT1, t2: drawT2, t3: drawT3, t4: drawT4 })[bench]();
    BENCHES.forEach(([id]) => $('b_' + id).setAttribute('aria-pressed', String(id === bench)));
    $('recordBtn').setAttribute('aria-pressed', String(record));
    ctx.syncBounds?.(bounds());
    requestRender();
  }
  let liveTimer = 0;
  function changed() {
    draw();
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => (live.textContent = describe()), 400);
  }
  function describe() {
    if (bench === 't1') return `${t1.pts.length} point${t1.pts.length === 1 ? '' : 's'}, ${t1.segs.length} segment${t1.segs.length === 1 ? '' : 's'}.` + (record && t1.segs.length ? ' ' + t1.segs.map(kindOf).join(', ') + '.' : '');
    if (bench === 't2') return t2.rays.length >= 2 ? `Angle ${Math.abs(t2.rays[1] - t2.rays[0])} degrees.` : `${t2.rays.length} ray${t2.rays.length === 1 ? '' : 's'}.`;
    if (bench === 't3') {
      if (t3.a == null || t3.b == null) return t3.sel ? `Vertex ${t3.sel} picked. Tap the protractor.` : '';
      const tri = triangle(t3.a, t3.b);
      return `Angles at A and B: ${t3.a} and ${t3.b} degrees.` + (tri?.C ? ` The angle at C is ${Math.round(tri.angles[2])} degrees.` + (record ? ` ${tri.bySides} ${tri.byAngles} triangle.` : '') : ' The rays never meet.');
    }
    const v = t4.complete && ordered(t4.segs);
    return `${t4.pts.length} corner${t4.pts.length === 1 ? '' : 's'}, ${t4.segs.length} side${t4.segs.length === 1 ? '' : 's'}.` + (record && v ? ' ' + classifyQuad(v).name + '.' : '');
  }
  BENCHES.forEach(([id]) => ($('b_' + id).onclick = () => ((bench = id), buzz(4), changed())));
  $('recordBtn').onclick = () => ((record = !record), changed());
  $('clearBtn').onclick = () => {
    if (bench === 't1') Object.assign(t1, { pts: [], segs: [], sel: -1 });
    if (bench === 't2') Object.assign(t2, { rays: [], vertex: false, waiting: false, sel: -1 });
    if (bench === 't3') Object.assign(t3, { a: null, b: null, sel: null });
    if (bench === 't4') Object.assign(t4, { pts: [], segs: [], sel: -1, complete: false });
    buzz(6);
    changed();
  };

  // ── TAPS ──
  const hasSeg = (segs, a, b) => segs.some((s) => (same(s.a, a) && same(s.b, b)) || (same(s.a, b) && same(s.b, a)));
  function tapT1(p) {
    if (t1.sel >= 0) {
      const hit = extArrows().find((a) => Math.hypot(a.at.x - p.x, a.at.y - p.y) < 0.6);
      if (hit) {
        t1.segs[hit.seg][hit.which === 'A' ? 'extA' : 'extB'] = true;
        t1.sel = -1;
        return buzz(8);
      }
    }
    let i = t1.pts.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.35);
    if (i < 0) {
      const g = { x: Math.round(p.x), y: Math.round(p.y) };
      if (g.x < 0 || g.x > G.cols - 1 || g.y < 0 || g.y > G.rows - 1 || Math.hypot(g.x - p.x, g.y - p.y) > 0.6) return;
      i = t1.pts.findIndex((q) => same(q, g));
      if (i < 0) {
        t1.pts.push(g);
        t1.sel = -1;
        return buzz(4);
      }
    }
    if (t1.sel === -1) t1.sel = i;
    else if (t1.sel === i) t1.sel = -1;
    else {
      if (!hasSeg(t1.segs, t1.pts[t1.sel], t1.pts[i])) t1.segs.push({ a: { ...t1.pts[t1.sel] }, b: { ...t1.pts[i] }, extA: false, extB: false }), buzz(6);
      t1.sel = -1;
    }
  }
  const protDeg = (p) => {
    const { v } = PROT;
    let d = (Math.atan2(p.y - v.y, -(p.x - v.x)) * 180) / Math.PI;
    if (d < -90) d += 360;
    return Math.max(0, Math.min(180, Math.round(d / 5) * 5));
  };
  const onProtArc = (p) => Math.hypot(p.x - PROT.v.x, p.y - PROT.v.y) > PROT.R * 0.3 && p.y - PROT.v.y > -0.75;
  const protHandle = (p) => t2.rays.findIndex((deg) => { const d = protDir(deg); return Math.hypot(PROT.v.x + d.x * PROT.R - p.x, PROT.v.y + d.y * PROT.R - p.y) < 0.55; });
  function tapT2(p) {
    if (t2.rays.length && !t2.waiting) {
      const h = protHandle(p);
      if (h >= 0) return void (t2.sel = t2.sel === h ? -1 : h);
    }
    if (t2.sel >= 0 && onProtArc(p)) {
      t2.rays[t2.sel] = protDeg(p);
      t2.sel = -1;
      return buzz(6);
    }
    if (Math.hypot(p.x - PROT.v.x, p.y - PROT.v.y) < 0.6) {
      if (!t2.vertex) (t2.vertex = true), (t2.waiting = true);
      else if (t2.rays.length < 2) (t2.waiting = true), (t2.sel = -1);
      return buzz(4);
    }
    if (t2.waiting && onProtArc(p)) {
      t2.rays.push(protDeg(p));
      t2.waiting = false;
      buzz(6);
    }
  }
  const triDeg = (v, p) => {
    const P = TRI[v];
    let d = (Math.atan2(p.y - P.y, v === 'A' ? p.x - P.x : -(p.x - P.x)) * 180) / Math.PI;
    if (d < -90) d += 360;
    return Math.max(5, Math.min(175, Math.round(d / 5) * 5));
  };
  const onTriArc = (p) => t3.sel && Math.hypot(p.x - TRI[t3.sel].x, p.y - TRI[t3.sel].y) > TRI.R * 0.3 && p.y - TRI.A.y > -0.6;
  function tapT3(p) {
    for (const v of ['A', 'B'])
      if (Math.hypot(p.x - TRI[v].x, p.y - TRI[v].y) < 0.55) {
        t3.sel = t3.sel === v ? null : v;
        return buzz(4);
      }
    if (onTriArc(p)) {
      t3[t3.sel === 'A' ? 'a' : 'b'] = triDeg(t3.sel, p);
      t3.sel = null;
      buzz(6);
    }
  }
  function tapT4(p) {
    const grid = rhombille();
    let i = t4.pts.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.35);
    if (i < 0) {
      let best = null,
        bd = Infinity;
      for (const q of grid) {
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < bd) (bd = d), (best = q);
      }
      if (!best || bd > 0.7) return;
      i = t4.pts.findIndex((q) => same(q, best));
      if (i < 0) {
        if (t4.pts.length < 4) t4.pts.push({ x: best.x, y: best.y }), buzz(4);
        t4.sel = -1;
        return;
      }
    }
    if (t4.sel === -1) return void (t4.sel = i);
    if (t4.sel === i) return void (t4.sel = -1);
    if (!hasSeg(t4.segs, t4.pts[t4.sel], t4.pts[i]) && t4.segs.length < 4) {
      t4.segs.push({ a: { ...t4.pts[t4.sel] }, b: { ...t4.pts[i] } });
      if (t4.segs.length === 4) {
        if (ordered(t4.segs)) (t4.complete = true), buzz(12);
        else t4.segs.pop(), buzz([4, 30, 4]);
      } else buzz(6);
    }
    t4.sel = -1;
  }

  // ── POINTER ── taps do almost everything; a ray's bead or a protractor's arc can also be dragged
  const ptr = pointer(ctx);
  const onCard = (p) => p && p.x > -1.3 && p.x < 11.3 && p.y > -1.2 && p.y < 8.1;
  gestures(ctx, {
    slop: 6,
    grab: (e) => {
      const p = ptr.onZ(e.clientX, e.clientY, 0);
      if (!onCard(p)) return null;
      const g = { p };
      if (bench === 't2' && !t2.waiting) g.ray = protHandle(p);
      if (bench === 't3' && onTriArc(p)) g.tri = t3.sel;
      return g;
    },
    hover: (e) => onCard(ptr.onZ(e.clientX, e.clientY, 0)),
    start: (g) => (g.ray >= 0 || g.tri ? undefined : false),
    move: (g, e) => {
      const p = ptr.onZ(e.clientX, e.clientY, 0);
      if (!p) return;
      if (g.ray >= 0 && onProtArc(p)) {
        const d = protDeg(p);
        if (d !== t2.rays[g.ray]) (t2.rays[g.ray] = d), buzz(2), draw();
      } else if (g.tri && onTriArc(p)) {
        const key = g.tri === 'A' ? 'a' : 'b',
          d = triDeg(g.tri, p);
        if (d !== t3[key]) (t3[key] = d), buzz(2), draw();
      }
    },
    drop: (g) => {
      if (g.tri) t3.sel = null;
      t2.sel = -1;
      changed();
    },
    tap: (g) => {
      ({ t1: tapT1, t2: tapT2, t3: tapT3, t4: tapT4 })[bench](g.p);
      changed();
    },
  });
  // 1–4 switch benches
  on('keydown', (e) => {
    const k = '1234'.indexOf(e.key);
    if (k >= 0) (bench = BENCHES[k][0]), changed();
  });

  changed();

  return {
    bounds,
    focusElevation: 1.15,
    // the front-left grid point
    zero: () => new V3(0, 0, 0),
    directTap: (x, y) => onCard(ptr.onZ(x, y, 0)),
    save: () => ({
      bench,
      record,
      t1: { pts: t1.pts.map((p) => [p.x, p.y]), segs: t1.segs.map((s) => kindOf(s)), sel: t1.sel },
      t2: { rays: [...t2.rays], vertex: t2.vertex, angle: t2.rays.length === 2 ? Math.abs(t2.rays[1] - t2.rays[0]) : null },
      t3: { a: t3.a, b: t3.b, sel: t3.sel, c: (() => { const t = triangle(t3.a, t3.b); return t?.C ? t.angles[2] : null; })(), name: (() => { const t = triangle(t3.a, t3.b); return t?.C ? `${t.bySides} ${t.byAngles}` : null; })() },
      t4: { pts: t4.pts.map((p) => [p.x, p.y]), sides: t4.segs.length, name: t4.complete ? classifyQuad(ordered(t4.segs)).name : null },
    }),
    targets: () => {
      const t = {};
      for (let c = 0; c < G.cols; c++) for (let r = 0; r < G.rows; r++) t[`g${c}_${r}`] = new V3(c, r, 0);
      extArrows().forEach((a, i) => (t['arrow' + i] = new V3(a.at.x, a.at.y, 0)));
      t.vertex = new V3(PROT.v.x, PROT.v.y, 0);
      for (let d = 0; d <= 180; d += 15) { const u = protDir(d); t['deg' + d] = new V3(PROT.v.x + u.x * PROT.R * 0.8, PROT.v.y + u.y * PROT.R * 0.8, 0); }
      t2.rays.forEach((deg, i) => { const u = protDir(deg); t['ray' + i] = new V3(PROT.v.x + u.x * PROT.R, PROT.v.y + u.y * PROT.R, 0.2); });
      t.A = new V3(TRI.A.x, TRI.A.y, 0);
      t.B = new V3(TRI.B.x, TRI.B.y, 0);
      for (const v of ['A', 'B']) for (let d = 15; d <= 165; d += 15) { const u = triDir(v, d); t[`${v}${d}`] = new V3(TRI[v].x + u.x * TRI.R * 0.85, TRI[v].y + u.y * TRI.R * 0.85, 0); }
      rhombille().forEach((p) => (t[`q${p.c}_${p.r}`] = new V3(p.x, p.y, 0)));
      return t;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
