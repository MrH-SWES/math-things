// Native Garden rebuild of apps/coordinate-grid/index.html. A floor tool: catalog row ['coordinate-grid', 'Coordinate Grid', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (5.G.1–2, 6.NS.6, 6.NS.8): an ordered pair names one crossing of two number lines.
// A ceramic tile lies on the floor, ruled one Garden unit (10 cm) to a square, with two dark axes that
// meet at 0. Tap a crossing to set a crimson bead there; tap a bead to take it off; drag a bead to move
// it. The bead in hand drops dashed lines to each axis, so its pair can be read off them. The eye labels
// every bead with its pair, (3, 4). The join threads the beads left to right, so a pattern reads as a
// path. The grid can grow to 0–20, or open to four quadrants, −10 to 10 on both axes.
import * as THREE from 'three';
import { V3, buzz, refuse, phys, mesh, box, decal, pointer, gestures, RECORD_CSS, EYE, CLEAR, button, glyph } from '../kit.js';

export const MAX_POINTS = 30;
const num = (v) => (v < 0 ? '−' + -v : String(v));
export const pair = (p) => `(${num(p.x)}, ${num(p.y)})`;

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const JOIN = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 12l4-5 4 3 4-7"/><circle cx="2" cy="12" r="1.2"/><circle cx="6" cy="7" r="1.2"/><circle cx="10" cy="10" r="1.2"/><circle cx="14" cy="3" r="1.2"/></svg>';
  const QUAD = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5v13M1.5 8h13"/><rect x="2" y="2" width="12" height="12" rx="1.5"/></svg>';
  const SIZE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 13.5V2.5M2.5 13.5h11"/><path d="M9 3h4v4M13 3L7.5 8.5"/></svg>';
  const ui = ctx.controls(
    `<div class="strip"><div class="tools" role="group" aria-label="Grid">
${button('recordBtn', 'Show each point’s pair', EYE, false)}
${button('joinBtn', 'Join the points left to right', JOIN, false)}
${button('sizeBtn', 'Bigger grid: 0 to 20', SIZE, false)}
${button('quadBtn', 'Four quadrants: −10 to 10', QUAD, false)}
${button('clearBtn', 'Take every point off', CLEAR)}
</div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let N = 10,
    LO = 0,
    record = false,
    joinOn = false;
  const pts = []; // { x, y } in the order they were put down
  let active = null,
    cur = { x: 0, y: 0 };
  const at = (x, y) => pts.find((p) => p.x === x && p.y === y);

  // ── THE TILE ──
  const tileG = new THREE.Group(),
    marks = new THREE.Group(),
    beadsG = new THREE.Group(),
    pairsG = new THREE.Group();
  group.add(tileG, marks, beadsG, pairsG);
  const unitPlane = new THREE.PlaneGeometry(1, 1);
  // many thin flat strips in one draw: each [x0, y0, x1, y1]
  function strips(list, w, color, z, opacity = 1) {
    const m = new THREE.InstancedMesh(unitPlane, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 }), list.length);
    const o = new THREE.Object3D();
    list.forEach(([x0, y0, x1, y1], i) => {
      o.position.set((x0 + x1) / 2, (y0 + y1) / 2, z);
      o.rotation.set(0, 0, Math.atan2(y1 - y0, x1 - x0));
      o.scale.set(Math.hypot(x1 - x0, y1 - y0) + (opacity === 1 ? w : 0), w, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    return m;
  }
  const beadMat = phys(0xdc143c, { roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 });
  const beadGeo = new THREE.SphereGeometry(0.24, 28, 18);
  const padGeo = new THREE.SphereGeometry(0.42, 10, 8);
  const pad = new THREE.MeshBasicMaterial({ visible: false });
  const cursorRing = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.44, 40), new THREE.MeshBasicMaterial({ color: 0x007aff, transparent: true, opacity: 0.55 }));
  cursorRing.position.z = 0.03;
  group.add(cursorRing);
  function buildTile() {
    tileG.traverse((o) => o !== tileG && o.geometry && o.geometry !== unitPlane && o.geometry.dispose());
    tileG.clear();
    const span = N - LO;
    const slab = mesh(box(span + 1.2, span + 1.2, 0.14, 0.12), phys(0xf6f1e8, { roughness: 0.55, clearcoat: 0.5 }), false);
    slab.position.set((LO + N) / 2, (LO + N) / 2, -0.07);
    slab.receiveShadow = true;
    tileG.add(slab);
    const fine = [],
      bold = [];
    for (let k = LO; k <= N; k++) {
      if (!k) continue;
      const list = k % 5 === 0 ? bold : fine;
      list.push([k, LO, k, N], [LO, k, N, k]);
    }
    tileG.add(strips(fine, 0.022, 0xc9bfae, 0.002), strips(bold, 0.04, 0xa89a85, 0.003));
    // the axes: the two number lines that meet at 0
    const ext = LO ? 0.35 : 0;
    const axisMat = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.4, metalness: 0.2 });
    for (const [a, b] of [[new V3(LO - ext, 0, 0), new V3(N + 0.35, 0, 0)], [new V3(0, LO - ext, 0), new V3(0, N + 0.35, 0)]]) {
      const len = a.distanceTo(b);
      const rod = mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 12), axisMat, false);
      rod.position.copy(a).add(b).multiplyScalar(0.5).setZ(0.05);
      rod.rotation.z = a.y === b.y ? Math.PI / 2 : 0;
      tileG.add(rod);
    }
    // the numbers sit beside the axes; in four quadrants they ride inside the grid
    const every = span > 10 ? 2 : 1;
    for (let k = LO; k <= N; k++) {
      if (k % every) continue;
      const t = decal(num(k), '#5A5D63', 0.62, 0.42, { weight: k ? 600 : 800 });
      t.position.set(k - (LO && !k ? 0.3 : 0), -0.45, 0.01);
      tileG.add(t);
      if (k) {
        const u = decal(num(k), '#5A5D63', 0.62, 0.42, { weight: 600 });
        u.position.set(-0.5, k, 0.01);
        tileG.add(u);
      }
    }
    ctx.syncBounds?.(bounds());
  }
  function draw() {
    beadsG.clear();
    for (const p of pts) {
      const b = mesh(beadGeo, beadMat);
      b.position.set(p.x, p.y, 0.2);
      const h = new THREE.Mesh(padGeo, pad);
      h.userData.pick = { point: p };
      b.add(h);
      beadsG.add(b);
    }
    marks.traverse((o) => o !== marks && o.geometry && o.geometry !== unitPlane && o.geometry.dispose());
    marks.clear();
    // the join runs left to right, so a pattern reads as a path
    if (joinOn && pts.length > 1) {
      const order = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
      const rodMat = new THREE.MeshStandardMaterial({ color: 0x4169e1, roughness: 0.35 });
      for (let i = 1; i < order.length; i++) {
        const a = new V3(order[i - 1].x, order[i - 1].y, 0.2),
          b = new V3(order[i].x, order[i].y, 0.2);
        const r = mesh(new THREE.CylinderGeometry(0.05, 0.05, a.distanceTo(b), 10), rodMat, false);
        r.position.copy(a).add(b).multiplyScalar(0.5);
        r.quaternion.setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize());
        marks.add(r);
      }
    }
    // dashed drop lines from the point in hand to each axis
    if (active) {
      const dash = [];
      const run = (x0, y0, x1, y1) => {
        const len = Math.hypot(x1 - x0, y1 - y0),
          n = Math.floor(len / 0.2);
        for (let k = 0; k < n; k += 2) dash.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, x0 + ((x1 - x0) * (k + 1)) / n, y0 + ((y1 - y0) * (k + 1)) / n]);
      };
      run(active.x, active.y, active.x, 0);
      run(active.x, active.y, 0, active.y);
      if (dash.length) marks.add(strips(dash, 0.05, 0xdc143c, 0.012, 0.75));
    }
    pairsG.clear();
    if (record)
      for (const p of pts) {
        const right = p.x < N - 2;
        const text = pair(p);
        const t = decal(text, '#1D1D1F', 0.27 * text.length + 0.3, 0.5, { weight: 800 });
        t.position.set(p.x + (right ? 1 : -1) * (0.36 + (0.27 * text.length + 0.3) / 2), Math.min(p.y + 0.45, N + 0.3), 0.32);
        pairsG.add(t);
      }
    cursorRing.position.set(cur.x, cur.y, 0.03);
    for (const [id, onOff] of [['recordBtn', record], ['joinBtn', joinOn], ['sizeBtn', N === 20], ['quadBtn', !!LO]]) $(id).setAttribute('aria-pressed', String(onOff));
    $('sizeBtn').disabled = !!LO;
    $('sizeBtn').setAttribute('aria-label', N === 20 ? 'Smaller grid: 0 to 10' : 'Bigger grid: 0 to 20');
    requestRender();
  }
  let liveTimer = 0;
  const say = (t) => (clearTimeout(liveTimer), (liveTimer = setTimeout(() => (live.textContent = t), 250)));
  function toggleAt(x, y) {
    const p = at(x, y);
    if (p) {
      pts.splice(pts.indexOf(p), 1);
      if (active === p) active = null;
      buzz(3);
      say(`${pair(p)} taken off. ${pts.length} points.`);
    } else if (pts.length >= MAX_POINTS) return refuse(ctx, beadsG);
    else {
      const q = { x, y };
      pts.push(q);
      active = q;
      buzz(5);
      say(`Point at ${pair(q)}. ${pts.length} points.`);
    }
    draw();
  }
  // the points a smaller grid would lose shake where they are
  const inTheWay = (lost) => refuse(ctx, ...pts.flatMap((p, i) => (lost(p) ? [beadsG.children[i]] : [])));
  $('recordBtn').onclick = () => ((record = !record), draw());
  $('joinBtn').onclick = () => ((joinOn = !joinOn), draw());
  $('quadBtn').onclick = () => {
    // −10 to 10 on both axes; going back to one quadrant can't drop points with a negative coordinate
    if (LO) {
      if (pts.some((p) => p.x < 0 || p.y < 0)) return inTheWay((p) => p.x < 0 || p.y < 0);
      LO = 0;
    } else {
      if (pts.some((p) => p.x > 10 || p.y > 10)) return inTheWay((p) => p.x > 10 || p.y > 10);
      LO = -10;
      N = 10;
    }
    cur = { x: Math.max(LO, Math.min(N, cur.x)), y: Math.max(LO, Math.min(N, cur.y)) };
    buildTile();
    draw();
    buzz(6);
  };
  $('sizeBtn').onclick = () => {
    // the grid can't shrink out from under a point
    if (LO) return refuse(ctx, $('sizeBtn'));
    if (N === 20 && pts.some((p) => p.x > 10 || p.y > 10)) return inTheWay((p) => p.x > 10 || p.y > 10);
    N = N === 10 ? 20 : 10;
    cur = { x: Math.min(cur.x, N), y: Math.min(cur.y, N) };
    buildTile();
    draw();
    buzz(6);
  };
  $('clearBtn').onclick = () => {
    pts.length = 0;
    active = null;
    draw();
    say('No points.');
    buzz(8);
  };

  // ── POINTER ── tap a crossing to put a point there; tap a point to take it off; drag a point to move it
  const ptr = pointer(ctx);
  function lattice(x, y) {
    const p = ptr.onZ(x, y, 0);
    if (!p) return null;
    const c = { x: Math.round(p.x), y: Math.round(p.y) };
    if (c.x < LO || c.y < LO || c.x > N || c.y > N) return null;
    return Math.hypot(p.x - c.x, p.y - c.y) <= 0.45 ? c : null;
  }
  function grabAt(x, y) {
    const o = ptr.pick(x, y, beadsG.children);
    if (o) return { p: o.userData.pick.point };
    const c = lattice(x, y);
    if (!c) return null;
    return at(c.x, c.y) ? { p: at(c.x, c.y) } : { c };
  }
  gestures(ctx, {
    slop: 6,
    grab: (e) => {
      const g = grabAt(e.clientX, e.clientY);
      if (g?.p) (active = g.p), (cur = { x: g.p.x, y: g.p.y }), draw();
      return g;
    },
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: (g) => (g.p ? undefined : false),
    move: (g, e) => {
      const p = ptr.onZ(e.clientX, e.clientY, 0.2);
      if (!p) return;
      const x = Math.max(LO, Math.min(N, Math.round(p.x))),
        y = Math.max(LO, Math.min(N, Math.round(p.y)));
      if ((x !== g.p.x || y !== g.p.y) && !at(x, y)) (g.p.x = x), (g.p.y = y), (cur = { x, y }), buzz(2), draw();
    },
    drop: (g) => (say(`Point at ${pair(g.p)}.`), draw()),
    tap: (g) => {
      const c = g.p ? { x: g.p.x, y: g.p.y } : g.c;
      cur = { ...c };
      toggleAt(c.x, c.y);
    },
  });
  // arrows move the blue ring; Space or Enter puts a point there or takes it off
  on('keydown', (e) => {
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (mv) {
      e.preventDefault?.();
      cur = { x: Math.max(LO, Math.min(N, cur.x + mv[0])), y: Math.max(LO, Math.min(N, cur.y + mv[1])) };
      draw();
      say(`${pair(cur)}${at(cur.x, cur.y) ? ', a point' : ''}.`);
    } else if (e.key === ' ' || e.key === 'Enter') e.preventDefault?.(), toggleAt(cur.x, cur.y);
    else if ((e.key === 'Backspace' || e.key === 'Delete') && at(cur.x, cur.y)) e.preventDefault?.(), toggleAt(cur.x, cur.y);
  });

  const bounds = () => new THREE.Box3(new V3(LO - 1.1, LO - 1.1, -0.14), new V3(N + 0.9, N + 0.9, 0.6));
  buildTile();
  draw();

  return {
    bounds,
    focusElevation: 1.15,
    // the origin, where the axes meet
    zero: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    save: () => ({ N, LO, record, join: joinOn, points: pts.map((p) => [p.x, p.y]), active: active ? [active.x, active.y] : null, cursor: [cur.x, cur.y] }),
    targets: () => {
      const t = {};
      for (let x = LO; x <= N; x++) for (let y = LO; y <= N; y++) t[`c${x}_${y}`] = new V3(x, y, 0);
      return t;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
