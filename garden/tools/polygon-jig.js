// The Polygon Jig: a frame of 3 to 8 sides on an upright board (was the Quadrilateral Jig, adapted from
// apps/quadrilateral-jig/index.html @ 6dcd709). The mathematics lives in ../polygon-jig-model.js, in the
// source's 900 × 520 plane. This module stands that plane up as a board: 50 source pixels are one world
// unit (one grid cell, 10 cm at the Garden's scale), x runs right, y runs up, and the board faces +z.
// The board's own origin, its anchor in the room, is the middle of the board (Will, Dec 19), and the
// grid lines cross there. A corner is dragged by intersecting the pointer ray with the board's own
// plane, so the math stays planar however the board is turned or viewed.
import * as THREE from 'three';
import { makePane } from '../glass.js';
import { add, sub, mul, unit, perp, mid } from '../quadrilateral-jig-model.js';
import { createPolygonJig, H, W, SIDES, NAMES, ngonLocks, locksFor } from '../polygon-jig-model.js';

const V3 = THREE.Vector3;
export const PX = 50; // source pixels per world unit
const BW = W / PX, BH = H / PX; // 18 × 10.4
const BEAM_Z = 0.26, JOINT_Z = 0.56, MARK_Z = 0.66, PLANE_Z = JOINT_Z;
const ENAMEL = 0x315f72, BRASS = 0xc4933f, CHALK = 0xf8e6b5;
// source pixel plane (y down) ↔ board plane (y up, origin at the middle of the board)
export const toBoard = (p) => new V3((p.x - W / 2) / PX, (H / 2 - p.y) / PX, 0);
export const fromBoard = (v) => ({ x: W / 2 + v.x * PX, y: H / 2 - v.y * PX });

const TITLES = {
  oneParallel: 'Lock one pair of opposite sides parallel', parallel: 'Lock both pairs of opposite sides parallel', kite: 'Lock two pairs of adjacent sides equal',
  equal: 'Lock all four sides equal', right: 'Lock all four corners right angles',
  twoAngles: 'Lock two equal angles', threeAngles: 'Lock three equal angles', twoSides: 'Lock two equal sides', threeSides: 'Lock three equal sides',
  triRight: 'Lock one right angle', obtuse: 'Lock one obtuse angle',
  sidesEqual: 'Lock all sides equal', anglesEqual: 'Lock all angles equal',
};
// A regular n-gon in a w-wide box, sitting on a flat bottom side, as [x, y] corners (y down).
export const polygonCorners = (n, cx, cy, R) => Array.from({ length: n }, (_, k) => {
  const a = Math.PI / 2 - Math.PI / n + (2 * Math.PI * k) / n;
  return [cx + R * Math.cos(a), cy + R * Math.sin(a)];
});
const pathOf = (pts) => 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' ') + 'Z';
// The two locks of a pentagon to an octagon wear the n-gon itself, with a tick on every side or an arc
// in every corner: the same marks the lock puts on the frame.
function ngonIcon(key, n) {
  const pts = polygonCorners(n, 28, 30, 22);
  let marks = '';
  pts.forEach(([x, y], k) => {
    const [nx, ny] = pts[(k + 1) % n], [px, py] = pts[(k + n - 1) % n];
    if (key === 'sidesEqual') {
      const mx = (x + nx) / 2, my = (y + ny) / 2, l = Math.hypot(nx - x, ny - y), ux = (nx - x) / l, uy = (ny - y) / l;
      marks += `M${(mx - uy * 5).toFixed(1)} ${(my + ux * 5).toFixed(1)}L${(mx + uy * 5).toFixed(1)} ${(my - ux * 5).toFixed(1)}`;
    } else {
      const r = Math.min(7, 0.3 * Math.hypot(nx - x, ny - y));
      const a = [px - x, py - y], b = [nx - x, ny - y], la = Math.hypot(...a), lb = Math.hypot(...b);
      const s = [x + (a[0] / la) * r, y + (a[1] / la) * r], e = [x + (b[0] / lb) * r, y + (b[1] / lb) * r];
      const sweep = a[0] * b[1] - a[1] * b[0] > 0 ? 1 : 0;
      marks += `M${s[0].toFixed(1)} ${s[1].toFixed(1)}A${r} ${r} 0 0 ${sweep} ${e[0].toFixed(1)} ${e[1].toFixed(1)}`;
    }
  });
  return `<path d="${pathOf(pts)}"/><path d="${marks}"/>`;
}
const sideIcon = (n) => `<path d="${pathOf(polygonCorners(n, 12, 12.6, 9.6))}"/>`;
// Wordless: each button wears the same mark the lock puts on the shape.
const TRI = '<path d="M28 7 51 47H5Z"/>';
const ICONS = {
  oneParallel: '<path d="M13 17H43L52 39H4Z"/><path d="M23 11l6 6-6 6M23 33l6 6-6 6"/>',
  parallel: '<path d="M14 17H51L42 39H5Z"/><path d="M23 11l6 6-6 6M23 33l6 6-6 6"/><path d="M9 21l2 6 6-2M7 27l2 6 6-2M46 21l2 6 6-2M44 27l2 6 6-2"/>',
  kite: '<path d="M28 5 44 21 28 51 12 21Z"/><path d="M16.8 9.8 23.2 16.2M32.8 16.2 39.2 9.8M14.8 35.9 22.8 31.7M17.2 40.3 25.2 36.1M33.2 31.7 41.2 35.9M30.8 36.1 38.8 40.3"/>',
  equal: '<path d="M28 7L49 28 28 49 7 28Z"/><line x1="16" y1="15" x2="21" y2="20"/><line x1="35" y1="20" x2="40" y2="15"/><line x1="16" y1="41" x2="21" y2="36"/><line x1="35" y1="36" x2="40" y2="41"/>',
  right: '<path d="M6 13H50V43H6Z"/><path d="M6 21H14V13M42 13V21H50M50 35H42V43M14 43V35H6"/>',
  twoAngles: TRI + '<path d="M13 33Q21 37 21 47M43 33Q35 37 35 47"/>',
  threeAngles: TRI + '<path d="M13 33Q21 37 21 47M43 33Q35 37 35 47"/><path d="M20 21Q28 27 36 21"/>',
  twoSides: TRI + '<path d="M12 22l10 6M34 28l10-6"/>',
  threeSides: TRI + '<path d="M12 22l10 6M34 28l10-6"/><path d="M28 41v12"/>',
  triRight: '<path d="M9 8V47H48Z"/><path d="M9 36H20V47"/>',
  obtuse: '<path d="M4 41H52L19 26Z"/><path d="M19 26 13.3 31.7A8 8 0 0 0 26.3 29.3Z" fill="currentColor" stroke="none"/>',
  sidesEqual: ngonIcon('sidesEqual', 5),
  anglesEqual: ngonIcon('anglesEqual', 5),
};
const jigButton = (key, hidden) =>
  `<button class="tool jig" id="${key}Jig" aria-label="${TITLES[key]}" title="${TITLES[key]}" aria-pressed="false"${hidden ? ' hidden' : ''}><svg width="28" height="28" viewBox="0 0 56 56" aria-hidden="true">${ICONS[key]}</svg></button>`;
const CSS = `
.jig { min-width: 40px; height: 40px; padding: 0 4px; }
.jig[hidden] { display: none; }
.jig svg { fill: none; stroke: currentColor; stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; }
.jig[aria-pressed='true'], .tool[aria-pressed='true'] { box-shadow: 0 0 0 2px #315f7255, 0 1px 4px #30251b23; }
.jig.auto[aria-pressed='true'] { background: #ffffff70; box-shadow: inset 0 0 0 1.5px #315f7240; color: #4b4b51; }
#randomShape svg, #resetJigs svg { fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; }
#randomShape svg { stroke-width: 1.8; }
#resetJigs svg { stroke-width: 4.5; }
.glyph { font-family: Lexend, sans-serif; font-size: 16px; font-weight: 600; letter-spacing: -0.02em; }
/* The side picker: six small outlines, a triangle to an octagon. */
.sides .tool { min-width: 34px; padding: 0 3px; }
.sides svg { fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linejoin: round; }
@media (max-width: 550px) { .sides .tool { min-width: 31px; padding: 0 2px; } }
`;

// A thin flat ribbon along a polyline, drawn with round-ish overlap at each joint.
function ribbon(points, width) {
  const pos = [], idx = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1];
    const d = new V3().subVectors(b, a);
    if (d.length() < 1e-6) continue;
    d.normalize();
    const n = new V3(-d.y, d.x, 0).multiplyScalar(width / 2), e = d.clone().multiplyScalar(width / 2);
    const A = a.clone().sub(e), B = b.clone().add(e), base = pos.length / 3;
    for (const p of [A.clone().add(n), A.clone().sub(n), B.clone().sub(n), B.clone().add(n)]) pos.push(p.x, p.y, p.z);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export function mount(ctx) {
  const { group, canvas, on, requestRender } = ctx;
  const quadOnly = locksFor(4), triOnly = locksFor(3), ngonOnly = ngonLocks;
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools sides" role="group" aria-label="Number of sides">
${SIDES.map((n) => `<button class="tool${n === 4 ? ' active' : ''}" id="sides${n}" aria-pressed="${n === 4}" aria-label="${cap(NAMES[n])}, ${n} sides" title="${cap(NAMES[n])}"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">${sideIcon(n)}</svg></button>`).join('\n')}
</div>
<div class="tools" role="group" aria-label="Physical constraints">
${quadOnly.map((k) => jigButton(k, false)).join('')}${triOnly.map((k) => jigButton(k, true)).join('')}${ngonOnly.map((k) => jigButton(k, true)).join('')}
</div>
<div class="tools" role="group" aria-label="Quiz">
<button class="tool" id="randomShape" aria-label="Random shape" title="Random shape (quiz). The name stays hidden." ><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" transform="rotate(-10 12 12)"/><circle cx="7.5" cy="8.5" r="1.45" fill="currentColor"/><circle cx="12" cy="12" r="1.45" fill="currentColor"/><circle cx="16.5" cy="15.5" r="1.45" fill="currentColor"/></svg></button>
<button class="tool" id="namesToggle" aria-label="Show the shape's name" title="Show the shape's name" aria-pressed="false"><span class="glyph" aria-hidden="true">Aa</span></button>
<button class="tool" id="resetJigs" aria-label="Remove all constraints and restore the loose shape" title="Remove all"><svg width="22" height="22" viewBox="0 0 56 56" aria-hidden="true"><path d="M15 19A17 17 0 1 1 13 33"/><polyline points="8,12 15,19 23,12"/></svg></button>
</div>
</div>
<div class="sr-only" id="status" aria-live="polite"></div>`,
    CSS,
  );
  const jig = createPolygonJig(ctx.rng ? { rng: ctx.rng } : {});
  const state = jig.state;
  const status = ui.getElementById('status');
  const say = (prefix = '') => { status.textContent = jig.announcement(prefix); };

  // ── THE BOARD: frosted pane, one-unit grid, in the board plane ──
  const pane = makePane();
  pane.group.position.set(0, 0, -0.2);
  pane.resize(BW + 1.2, BH + 1.2);
  group.add(pane.group);
  // Grid lines one unit apart, crossing at the middle of the board.
  const gridPts = [];
  for (let x = Math.ceil(-BW / 2 + 0.01); x < BW / 2; x++) gridPts.push(x, -BH / 2, 0.01, x, BH / 2, 0.01);
  for (let y = Math.ceil(-BH / 2 + 0.01); y < BH / 2; y++) gridPts.push(-BW / 2, y, 0.01, BW / 2, y, 0.01);
  const gridGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(gridPts, 3));
  const grid = new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ color: 0x493d2a, transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false }));
  grid.renderOrder = 2;
  group.add(grid);

  // ── THE SHAPE ──
  const beamMat = new THREE.MeshPhysicalMaterial({ color: ENAMEL, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xaeb4b9, metalness: 0.75, roughness: 0.35 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x7e858a, metalness: 0.5, roughness: 0.5 });
  const brassMat = new THREE.MeshStandardMaterial({ color: BRASS, metalness: 0.6, roughness: 0.35 });
  const fillMat = new THREE.MeshBasicMaterial({ color: ENAMEL, transparent: true, opacity: 0.11, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const beamGeo = new THREE.CylinderGeometry(0.24, 0.24, 1, 20);
  const ringGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.16, 32).rotateX(Math.PI / 2);
  const dotGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.2, 20).rotateX(Math.PI / 2);
  const haloGeo = new THREE.TorusGeometry(0.5, 0.05, 8, 40);
  const fill = new THREE.Mesh(new THREE.BufferGeometry(), fillMat);
  fill.position.z = 0.02;
  fill.renderOrder = 2;
  const beams = [], joints = [], halos = [];
  const marks = new THREE.Group();
  group.add(fill, marks);
  function ensureParts(n) {
    while (beams.length < n) {
      const b = new THREE.Mesh(beamGeo, beamMat);
      b.castShadow = true;
      b.receiveShadow = true;
      group.add(b);
      beams.push(b);
      const j = new THREE.Group();
      const ring = new THREE.Mesh(ringGeo, steel), cap = new THREE.Mesh(dotGeo, capMat);
      ring.castShadow = true;
      const halo = new THREE.Mesh(haloGeo, brassMat);
      halo.position.z = 0.1;
      halo.visible = false;
      j.add(ring, cap, halo);
      group.add(j);
      joints.push(j);
      halos.push(halo);
    }
    beams.forEach((b, i) => (b.visible = i < n));
    joints.forEach((j, i) => (j.visible = i < n));
  }

  const markMats = {
    imposed: new THREE.MeshBasicMaterial({ color: CHALK, transparent: true, opacity: 1, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    automatic: new THREE.MeshBasicMaterial({ color: CHALK, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    guideImposed: new THREE.MeshBasicMaterial({ color: CHALK, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    guideAutomatic: new THREE.MeshBasicMaterial({ color: CHALK, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    wedgeImposed: new THREE.MeshBasicMaterial({ color: CHALK, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    wedgeAutomatic: new THREE.MeshBasicMaterial({ color: CHALK, transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
  };
  const widths = { imposed: 0.09, automatic: 0.055, guideImposed: 0.06, guideAutomatic: 0.04 };
  // Source mark shapes, in source pixels (y down), then moved onto the board.
  const markPath = (a, b, count = 1) => { const e = unit(sub(b, a)), n = perp(e), out = []; for (let k = 0; k < count; k++) { const m = add(mid(a, b), mul(e, (k - (count - 1) / 2) * 9)); out.push([add(m, mul(n, 8)), sub(m, mul(n, 8))]); } return out; };
  const parallelPath = (a, b, count) => {
    const e = unit(sub(b, a)), n = perp(e), m = mid(a, b), out = [];
    for (let k = 0; k < count; k++) { const q = add(m, mul(e, (k - (count - 1) / 2) * 18)), back = sub(q, mul(e, 7)); out.push([add(back, mul(n, 7)), q, sub(back, mul(n, 7))]); }
    return out;
  };
  // Corner marks shrink on short sides, so two marks never meet in the middle of one side.
  const reach = (prev, p, next, r) => Math.min(r, 0.34 * Math.min(Math.hypot(prev.x - p.x, prev.y - p.y), Math.hypot(next.x - p.x, next.y - p.y)));
  const cornerPath = (prev, p, next) => { const a = unit(sub(prev, p)), b = unit(sub(next, p)), r = reach(prev, p, next, 31), A = add(p, mul(a, r)), B = add(A, mul(b, r)), C = add(p, mul(b, r)); return [[A, B, C]]; };
  const anglePath = (prev, p, next) => {
    const u = unit(sub(prev, p)), v = unit(sub(next, p)), r = reach(prev, p, next, 37);
    const a0 = Math.atan2(u.y, u.x);
    let d = Math.atan2(v.y, v.x) - a0;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const pts = [];
    for (let k = 0; k <= 14; k++) pts.push(add(p, { x: Math.cos(a0 + (d * k) / 14) * r, y: Math.sin(a0 + (d * k) / 14) * r }));
    return [pts];
  };
  function addMark(paths, mode, guide = false) {
    if (mode === 'hidden') return;
    const kind = guide ? (mode === 'imposed' ? 'guideImposed' : 'guideAutomatic') : mode;
    for (const path of paths) {
      const m = new THREE.Mesh(ribbon(path.map((p) => toBoard(p).setZ(guide ? MARK_Z - 0.2 : MARK_Z)), widths[kind]), markMats[kind]);
      m.renderOrder = 4;
      marks.add(m);
    }
  }
  // The obtuse angle is shaded in, so it reads apart from the arcs that mark equal angles.
  function addWedge(prev, p, next, mode) {
    if (mode === 'hidden') return;
    const [arc] = anglePath(prev, p, next);
    const shape = new THREE.Shape([p, ...arc].map((q) => { const v = toBoard(q); return new THREE.Vector2(v.x, v.y); }));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), markMats[mode === 'imposed' ? 'wedgeImposed' : 'wedgeAutomatic']);
    m.position.z = MARK_Z - 0.1;
    m.renderOrder = 4;
    marks.add(m);
    addMark([arc], mode);
  }
  function clearMarks() {
    for (const m of [...marks.children]) { marks.remove(m); m.geometry.dispose(); }
  }

  // The name plate. Off by default and off after every Random Shape: the teacher reveals it.
  const plateW = 7.4, plateH = 0.84;
  const plateCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  let plateTex = null, plateText = '';
  if (plateCanvas) {
    plateCanvas.width = 1184;
    plateCanvas.height = 136;
    plateTex = new THREE.CanvasTexture(plateCanvas);
    plateTex.colorSpace = THREE.SRGBColorSpace;
  }
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(plateW, plateH), new THREE.MeshBasicMaterial({ map: plateTex, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  plate.position.set(0, BH / 2 - 0.62, MARK_Z + 0.05);
  plate.renderOrder = 6;
  plate.visible = false;
  group.add(plate);
  // Lexend may still be loading the first time the name shows; draw again once it has.
  if (plateCanvas && document.fonts?.load) document.fonts.load('600 68px Lexend').then(() => { const t = plateText; plateText = ''; if (t) { drawPlate(t); requestRender(); } }, () => {});
  function drawPlate(text) {
    if (!plateCanvas || text === plateText) return;
    plateText = text;
    const g = plateCanvas.getContext('2d');
    if (!g) return;
    const w = plateCanvas.width, h = plateCanvas.height, r = 18;
    g.clearRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(247,248,246,0.97)');
    grad.addColorStop(1, 'rgba(188,193,193,0.94)');
    g.fillStyle = grad;
    g.strokeStyle = 'rgba(69,64,55,0.4)';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(r + 4, 4); g.arcTo(w - 4, 4, w - 4, h - 4, r); g.arcTo(w - 4, h - 4, 4, h - 4, r); g.arcTo(4, h - 4, 4, 4, r); g.arcTo(4, 4, w - 4, 4, r);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#2f3538';
    g.font = '600 68px Lexend, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4, w - 60);
    plateTex.needsUpdate = true;
  }

  // ── DRAWING THE MODEL ──
  // When a lock reshapes the board, the frame settles into its new shape (heavy, no bounce) and the
  // lock's marks appear once it has. Reduced motion jumps straight there.
  const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SETTLE_MS = 420;
  let drawn = null, settle = null;
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  function shownPoints(now = performance.now()) {
    if (!settle) return state.points;
    const t = Math.min(1, (now - settle.start) / SETTLE_MS), k = ease(t);
    if (t >= 1) { settle = null; return state.points; }
    return state.points.map((q, i) => add(settle.from[i], mul(sub(q, settle.from[i]), k)));
  }
  function render(now) {
    const p = shownPoints(now), n = p.length, settling = Boolean(settle);
    drawn = p;
    ensureParts(n);
    clearMarks();
    const shape = new THREE.Shape(p.map((v) => { const b = toBoard(v); return new THREE.Vector2(b.x, b.y); }));
    fill.geometry.dispose();
    fill.geometry = new THREE.ShapeGeometry(shape);
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n], prev = p[(i + n - 1) % n];
      const A = toBoard(a), B = toBoard(b), d = new V3().subVectors(B, A);
      beams[i].position.copy(A).add(B).multiplyScalar(0.5).setZ(BEAM_Z);
      beams[i].rotation.set(0, 0, Math.atan2(d.y, d.x) - Math.PI / 2);
      beams[i].scale.set(1, d.length(), 1);
      joints[i].position.copy(A).setZ(JOINT_Z);
      if (settling) continue;
      const e = unit(sub(b, a));
      const pm = n === 4 ? jig.parallelMode(i % 2) : 'hidden', side = jig.sideMark(i), corner = jig.cornerMark(i);
      addMark(parallelPathGuide(a, b, e), pm, true);
      addMark(parallelPath(i < 2 ? a : b, i < 2 ? b : a, i % 2 === 0 ? 1 : 2), pm);
      // Slide the tick marks off the middle when parallel arrows sit there too.
      const tick = pm !== 'hidden' && side.mode !== 'hidden' ? mul(sub(b, a), 0.19) : { x: 0, y: 0 };
      addMark(markPath(sub(a, tick), sub(b, tick), side.count), side.mode);
      if (corner.kind === 'wedge') addWedge(prev, a, b, corner.mode);
      else addMark(corner.kind === 'arc' ? anglePath(prev, a, b) : cornerPath(prev, a, b), corner.mode);
    }
    const force = jig.inForce(), here = jig.locks();
    if (iconSides !== n && n > 4) {
      iconSides = n;
      for (const key of ngonOnly) buttons[key].querySelector('svg').innerHTML = ngonIcon(key, n);
    }
    for (const [key, el] of Object.entries(buttons)) {
      const mode = here.includes(key) ? jig.lockMode(key) : 'hidden';
      el.hidden = !here.includes(key);
      el.classList.toggle('active', force.has(key));
      el.classList.toggle('auto', mode === 'automatic');
      el.setAttribute('aria-pressed', String(force.has(key)));
    }
    for (const k of SIDES) {
      const el = ui.getElementById('sides' + k), on = k === state.sides;
      el.classList.toggle('active', on);
      el.setAttribute('aria-pressed', String(on));
    }
    const names = ui.getElementById('namesToggle');
    names.classList.toggle('active', state.names);
    names.setAttribute('aria-pressed', String(state.names));
    plate.visible = state.names;
    if (state.names) drawPlate(jig.family());
    requestRender();
  }
  const parallelPathGuide = (a, b, e) => [[sub(a, mul(e, 34)), add(b, mul(e, 34))]];

  const buttons = Object.fromEntries([...quadOnly, ...triOnly, ...ngonOnly].map((k) => [k, ui.getElementById(k + 'Jig')]));
  let iconSides = 5;
  // Settle from what is on screen now to the model's new shape, if the corners can be matched up.
  function afterEdit(prefix, motion = true) {
    const from = drawn;
    settle = null;
    if (motion && !REDUCED && from && from.length === state.points.length && from.some((q, i) => Math.hypot(q.x - state.points[i].x, q.y - state.points[i].y) > 0.5))
      settle = { from: from.map((q) => ({ ...q })), start: performance.now() };
    render();
    say(prefix);
  }
  function setConstraint(key, value) { if (jig.setConstraint(key, value)) afterEdit(); }
  function toggleConstraint(key) { setConstraint(key, !jig.inForce().has(key)); }
  function setSides(n) { if (jig.setSides(n)) afterEdit(`${cap(NAMES[n])}. `, false); }
  function reset() { jig.reset(); afterEdit('All constraints removed. '); }
  function randomShape() { if (jig.randomShape()) afterEdit('New shape challenge. ', false); }
  function setNames(on) {
    state.names = on;
    render();
    status.textContent = on ? `Names layer on. ${jig.family()}.` : 'Names layer off.';
  }
  for (const [key, el] of Object.entries(buttons)) el.addEventListener('click', () => toggleConstraint(key));
  for (const n of SIDES) ui.getElementById('sides' + n).addEventListener('click', () => setSides(n));
  ui.getElementById('resetJigs').addEventListener('click', reset);
  ui.getElementById('randomShape').addEventListener('click', randomShape);
  ui.getElementById('namesToggle').addEventListener('click', () => setNames(!state.names));

  // ── DRAGGING A VERTEX, IN THE BOARD'S OWN PLANE ──
  const caster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new V3(0, 0, 1), -PLANE_Z);
  const rectOf = () => canvas.getBoundingClientRect();
  const toNdc = (cx, cy) => { const r = rectOf(); return ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); };
  function planePoint(cx, cy) {
    toNdc(cx, cy);
    ctx.localRay(caster, ndc);
    return caster.ray.intersectPlane(plane, new V3());
  }
  const screenOf = (local) => {
    const r = rectOf(), v = local.clone().applyMatrix4(group.matrixWorld).project(ctx.camera);
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  };
  // The vertex nearest the pointer on screen, within about a unit of the board or 30 px.
  function vertexAt(cx, cy) {
    let best = -1, bestD = Infinity;
    state.points.forEach((pt, i) => {
      const c = toBoard(pt).setZ(PLANE_Z), s = screenOf(c);
      const reach = Math.max(30, 0.9 * Math.hypot(screenOf(c.clone().setX(c.x + 1)).x - s.x, screenOf(c.clone().setX(c.x + 1)).y - s.y));
      const d = Math.hypot(cx - s.x, cy - s.y);
      if (d <= reach && d < bestD) { bestD = d; best = i; }
    });
    return best;
  }
  let drag = null;
  const setHalo = (i, on) => halos.forEach((h, k) => (h.visible = on && k === i));
  function endDrag() {
    if (!drag) return;
    setHalo(-1, false);
    drag = null;
    state.dragging = -1;
    requestRender();
  }
  on('pointerdown', (e) => {
    if (drag) return;
    const i = vertexAt(e.clientX, e.clientY);
    if (i < 0) return;
    const p = planePoint(e.clientX, e.clientY);
    const v = toBoard(state.points[i]);
    drag = { i, id: e.pointerId, grab: p ? new V3(v.x - p.x, v.y - p.y, 0) : new V3() };
    if (settle) { settle = null; render(); }
    state.dragging = i;
    setHalo(i, true);
    requestRender();
  });
  on('pointermove', (e) => {
    if (!drag) {
      if (e.pointerType === 'mouse') canvas.style.cursor = vertexAt(e.clientX, e.clientY) >= 0 ? 'grab' : '';
      return;
    }
    if (e.pointerId !== drag.id) return;
    const p = planePoint(e.clientX, e.clientY);
    if (!p) return;
    if (jig.movePoint(drag.i, fromBoard(new V3(p.x + drag.grab.x, p.y + drag.grab.y, 0)))) render();
  });
  on('pointerup', (e) => { if (!drag || e.pointerId === drag.id) endDrag(); });
  on('pointercancel', (e) => { if (!drag || e.pointerId === drag.id) endDrag(); });
  on('pointerleave', () => { canvas.style.cursor = ''; });
  // The source's keys: 1–4 toggle the first four locks of the current shape (5 the kite, 5–6 the triangle's
  // right and obtuse; 1–2 the two locks of a pentagon to an octagon), R removes them, N the name.
  // − and + take a side away or add one.
  on('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const n = state.sides;
    const key = (n === 4 ? ['parallel', 'equal', 'right', 'oneParallel', 'kite'] : n === 3 ? triOnly : ngonOnly)[Number(e.key) - 1];
    const k = e.key.toLowerCase();
    if (key) toggleConstraint(key);
    else if (k === '-' || k === '_') setSides(Math.max(3, n - 1));
    else if (k === '+' || k === '=') setSides(Math.min(8, n + 1));
    else if (k === 'r') reset();
    else if (k === 'n') setNames(!state.names);
    else return;
    e.preventDefault();
  });

  render();
  const box = new THREE.Box3(new V3(-BW / 2 - 0.6, -BH / 2 - 0.6, -0.5), new V3(BW / 2 + 0.6, BH / 2 + 0.6, 1.0));
  return {
    bounds: () => box,
    directTap: (x, y) => vertexAt(x, y) >= 0,
    // A pane's empty glass must not eat a visible cell tap on a board behind it.
    bareGlass: (ray, x, y) => !drag && vertexAt(x, y) < 0,
    tick(now) {
      if (!settle) return false;
      render(now);
      return true;
    },
    save: () => jig.snapshot(),
    targets: () => Object.fromEntries((drawn || state.points).map((p, i) => [i, toBoard(p).setZ(PLANE_Z)])),
    leave() { canvas.style.cursor = ''; },
  };
}