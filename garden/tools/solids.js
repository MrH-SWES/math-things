// Native Garden rebuild of apps/solids/index.html. A floor tool: catalog row ['solids', 'Solids', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (K.G.2–4, 1.G.1, 2.G.1): solid shapes are told apart by what they do. Which ones
// stack, which ones roll, which ones slide? Six enamel solids wait in wells along the front of a
// ceramic mat: cube, box, sphere, cylinder, cone and square pyramid. The cube is a Garden unit cube, a
// litre, and the others are sized beside it as in the original. Tap a well and that shape comes out
// onto the mat. Drag a shape to move it; round shapes turn as they go (a sphere any way, a cylinder on
// its side only across its length). Tap a shape to tip it onto its side or stand it back up. A shape let
// go on a flat top stacks there, if its middle is held up (by one top, or by two level ones like a
// bridge); over a round or pointed top it slides off until the two stand side by side, touching. Two
// solids never share the same space. Pull a shape back over the wells to put it away.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V3, buzz, refuse, phys, porcelain, mesh, box, pointer, gestures, reduced, RECORD_CSS, CLEAR, button } from '../kit.js';

// Six solids, standing on z = 0 with their axis up. "flat" says whether the top can hold another shape, upright and lying down.
const up = (g) => g.rotateX(Math.PI / 2);
const SPHERE_R = 0.55;
export const SOLIDS = {
  cube: { name: 'cube', color: 0xdc143c, flat: [true, true], geo: () => new RoundedBoxGeometry(1, 1, 1, 3, 0.06) },
  box: { name: 'box', color: 0x4169e1, flat: [true, true], geo: () => new RoundedBoxGeometry(1.6, 0.8, 0.8, 3, 0.06) },
  sphere: { name: 'sphere', color: 0xff9f0a, flat: [false, false], geo: () => new THREE.SphereGeometry(SPHERE_R, 48, 32) },
  cylinder: { name: 'cylinder', color: 0x4cbb17, flat: [true, false], geo: () => up(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 48)) },
  cone: { name: 'cone', color: 0x7b00ff, flat: [false, false], geo: () => up(new THREE.ConeGeometry(0.55, 1.15, 48)) },
  pyramid: { name: 'pyramid', color: 0x00a3a3, flat: [false, false], geo: () => { const g = new THREE.ConeGeometry(0.75, 1.1, 4); g.rotateY(Math.PI / 4); return up(g); } },
};
export const KINDS = Object.keys(SOLIDS);
const MAX = 10;
const HALF = 4.6,
  DEPTH = 2.6; // where a shape's middle may go on the mat
const WELLS = { y: -DEPTH - 2.05, gap: 1.75, w: 1.6 };
const wellX = (k) => (k - 2.5) * WELLS.gap;

// ── FOOTPRINTS ── each shape seen from above, as a convex outline (counterclockwise [x, y] points)
export function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const chain = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length > 1 && turn(out.at(-2), out.at(-1), q) <= 1e-9) out.pop();
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return p.length < 3 ? p : [...chain(p), ...chain(p.reverse())];
}
export const inside = (poly, x, y, slack = 1e-6) =>
  poly.length > 2 && poly.every((a, i) => {
    const b = poly[(i + 1) % poly.length];
    return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) > -slack * Math.hypot(b[0] - a[0], b[1] - a[1]);
  });
// The part of A that lies over B.
export function shared(A, B) {
  let out = A;
  for (let i = 0; i < B.length && out.length; i++) {
    const a = B[i], b = B[(i + 1) % B.length];
    const side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const next = [];
    out.forEach((p, k) => {
      const q = out[(k + 1) % out.length], dp = side(p), dq = side(q);
      if (dp >= 0) next.push(p);
      if (dp >= 0 !== dq >= 0) {
        const t = dp / (dp - dq);
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    });
    out = next;
  }
  return out;
}
// The shortest slide that takes A off B, or null when they don't overlap.
export function slideOff(A, B) {
  const mid = (P) => P.reduce((m, p) => [m[0] + p[0] / P.length, m[1] + p[1] / P.length], [0, 0]);
  const [ax, ay] = mid(A), [bx, by] = mid(B);
  let best = null;
  for (const P of [A, B])
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1e-9) continue;
      let nx = (b[1] - a[1]) / len, ny = (a[0] - b[0]) / len;
      if (nx * (ax - bx) + ny * (ay - by) < 0) (nx = -nx), (ny = -ny);
      const lowest = Math.min(...A.map((p) => p[0] * nx + p[1] * ny)), highest = Math.max(...B.map((p) => p[0] * nx + p[1] * ny));
      const depth = highest - lowest;
      if (depth <= 0.004) return null;
      if (!best || depth < best.depth - 1e-9) best = { x: nx, y: ny, depth };
    }
  return best;
}

// How far apart two outlines are along the direction that parts them most; zero or less when they overlap.
export function apart(A, B) {
  let best = -Infinity;
  for (const [P, Q] of [[A, B], [B, A]])
    P.forEach((a, i) => {
      const b = P[(i + 1) % P.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1e-9) return;
      const nx = (b[1] - a[1]) / len, ny = (a[0] - b[0]) / len;
      best = Math.max(best, Math.min(...Q.map((p) => p[0] * nx + p[1] * ny)) - (a[0] * nx + a[1] * ny));
    });
  return best;
}

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ui = ctx.controls(`<div class="strip"><div class="tools" role="group" aria-label="Mat">${button('clearBtn', 'Put every shape away', CLEAR)}</div></div><div class="sr-only" id="live" aria-live="polite"></div>`, RECORD_CSS);
  const $ = (id) => ui.getElementById(id);
  const live = $('live');

  // ── THE MAT AND THE WELLS ──
  const matMesh = mesh(box(2 * HALF + 1.6, 2 * DEPTH + 1.6, 0.12, 0.1), porcelain(), false);
  matMesh.position.z = -0.06;
  matMesh.receiveShadow = true;
  group.add(matMesh);
  const shelf = mesh(box(6 * WELLS.gap + 0.4, WELLS.w + 0.5, 0.16, 0.08), phys(0xdcdfe4, { metalness: 0.4, roughness: 0.45 }), false);
  shelf.position.set(0, WELLS.y, -0.08);
  shelf.receiveShadow = true;
  group.add(shelf);
  const samples = [];
  const pads = KINDS.map((kind, k) => {
    const well = mesh(box(WELLS.w, WELLS.w, 0.04, 0.2), phys(0xcfd3d9, { metalness: 0.3, roughness: 0.55 }), false);
    well.position.set(wellX(k), WELLS.y, 0.0);
    well.receiveShadow = true;
    group.add(well);
    // a sample of each shape sits in its well; the box lies corner to corner so it fits
    const sample = new THREE.Mesh(SOLIDS[kind].geo(), material(kind));
    sample.castShadow = true;
    sample.userData.pick = { well: kind };
    sample.geometry.computeBoundingBox();
    sample.position.set(wellX(k), WELLS.y, 0.02 - sample.geometry.boundingBox.min.z);
    if (kind === 'box') sample.rotation.z = Math.PI / 4;
    group.add(sample);
    samples.push(sample);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(WELLS.w, WELLS.w, 1.4), new THREE.MeshBasicMaterial({ visible: false }));
    pad.position.set(wellX(k), WELLS.y, 0.7);
    pad.userData.pick = { well: kind };
    group.add(pad);
    return pad;
  });
  function material(kind) {
    return phys(SOLIDS[kind].color, { roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  }

  // ── SOLIDS ──
  const solids = [];
  let last = null;
  const AX = { x: new V3(1, 0, 0), y: new V3(0, 1, 0), z: new V3(0, 0, 1) };
  function make(kind, x = 0, y = 0) {
    if (solids.length >= MAX) return refuse(ctx, samples[KINDS.indexOf(kind)]), null;
    const m = new THREE.Mesh(SOLIDS[kind].geo(), material(kind));
    m.castShadow = m.receiveShadow = true;
    const s = { kind, m, lying: false, x, y, z: 0, on: [], hop: null, slip: null, spin: new THREE.Quaternion(), roll: new THREE.Quaternion() };
    m.userData.pick = { solid: s };
    group.add(m);
    solids.push(s);
    pose(s);
    return s;
  }
  // orientation: upright, or tipped onto its side; the sphere and rolled shapes carry an extra roll
  function pose(s) {
    const q = new THREE.Quaternion();
    if (s.lying) q.setFromAxisAngle(AX.y, Math.PI / 2);
    s.m.quaternion.copy(s.roll).multiply(q).multiply(s.spin);
    if (s.kind === 'sphere') {
      // a ball is the same whichever way it has turned
      const R = SPHERE_R;
      s.outline ??= Array.from({ length: 48 }, (_, i) => [R * Math.cos((i * Math.PI) / 24), R * Math.sin((i * Math.PI) / 24)]);
      (s.h = 2 * R), (s.r = R), (s.lift = R);
      return place(s);
    }
    // the real solid, not its box: its height, and its outline seen from above
    const at = s.m.geometry.attributes.position,
      v = new V3(),
      points = [];
    let low = Infinity,
      high = -Infinity;
    for (let i = 0; i < at.count; i++) {
      v.fromBufferAttribute(at, i).applyQuaternion(s.m.quaternion);
      points.push([v.x, v.y]);
      low = Math.min(low, v.z);
      high = Math.max(high, v.z);
    }
    s.outline = hull(points);
    s.h = high - low;
    s.r = Math.max(...s.outline.map((p) => Math.abs(p[0])), ...s.outline.map((p) => Math.abs(p[1])));
    s.lift = -low;
    place(s);
  }
  const smooth = (t) => ((t = Math.max(0, Math.min(1, t))), t * t * (3 - 2 * t));
  // A shape in the hand rides a little above its place, and rises over whatever it is carried across: it starts up
  // half a unit before the two would touch.
  function riding(s) {
    if (!s.held) return s.lifted ?? 0;
    let up = 0;
    const mine = outlineAt(s);
    for (const p of solids) {
      if (p === s) continue;
      if (s.held.under.has(p)) continue;
      const gap = apart(mine, outlineAt(p));
      // one it has just been drawn out from under starts close by: it has that much room to rise in, coming back
      let room = 0.5;
      if (s.held.left.has(p)) s.held.left.set(p, (room = Math.max(0.05, Math.min(0.5, Math.max(gap, s.held.left.get(p))))));
      up = Math.max(up, (p.z + p.h - s.z) * (1 - smooth(gap / room)));
    }
    return 0.25 + up * smooth(s.held.k * 2);
  }
  // What stands on the shape in the hand rides up with it, and comes down once that shape is clear of it.
  function carryStack(s) {
    const stack = [...s.held.under].filter((o) => o !== s);
    if (!stack.length) return;
    const mine = outlineAt(s),
      lift = riding(s);
    const clear = stack.every((o) => apart(mine, outlineAt(o)) > 0);
    for (const o of stack) {
      o.lifted = lift;
      place(o);
    }
    if (!clear) return;
    s.held.under = new Set([s]);
    for (const o of stack) s.held.left.set(o, 0);
    comeDown(stack, solids.filter((o) => o !== s && !stack.includes(o)));
  }
  // Each of these finds its place among the placed ones, from the lowest up, and is seen to go there.
  function comeDown(list, placed) {
    for (const o of [...list].sort((a, b) => a.z - b.z)) {
      const from = { x: o.x, y: o.y, z: o.z + riding(o) };
      rest(o, placed);
      o.lifted = 0;
      slideFrom(o, from);
      place(o);
      placed.push(o);
    }
    requestRender();
  }
  function slideFrom(s, from) {
    const slid = Math.hypot(s.x - from.x, s.y - from.y);
    if (reduced() || slid + Math.abs(s.z - from.z) <= 0.03) return slid;
    s.slip = { x: from.x - s.x, y: from.y - s.y, z: from.z - s.z, t0: performance.now(), k: 1, kz: 1, wait: slid > 0.03 ? 0.45 : 0 };
    return slid;
  }
  const place = (s) => {
    let { x = 0, y = 0, z = 0, k = 0, kz = 0 } = s.slip ?? {};
    // picked up from beside another shape, it goes up before it goes along
    if (s.held?.beside) (x = s.held.x - s.x), (y = s.held.y - s.y), (k = 1 - smooth((s.held.k - 0.5) / 0.5));
    s.m.position.set(s.x + k * x, s.y + k * y, s.z + kz * z + s.lift + (s.hopZ ?? 0) + riding(s));
  };
  const flatTop = (s) => SOLIDS[s.kind].flat[s.lying ? 1 : 0] && s.roll.w > 0.999;
  const outlineAt = (s, x = s.x, y = s.y) => s.outline.map((p) => [p[0] + x, p[1] + y]);
  const keepOn = (s) => ((s.x = Math.max(-HALF, Math.min(HALF, s.x))), (s.y = Math.max(-DEPTH, Math.min(DEPTH, s.y))));
  // The highest level tops that hold up the middle of s: one, or two side by side like a bridge.
  function heldBy(s, placed) {
    const mine = outlineAt(s);
    const over = placed.filter(flatTop).map((p) => ({ p, top: p.z + p.h, part: shared(mine, outlineAt(p)) })).filter((o) => o.part.length > 2);
    for (const top of [...new Set(over.map((o) => +o.top.toFixed(3)))].sort((a, b) => b - a)) {
      const level = over.filter((o) => Math.abs(o.top - top) < 0.01);
      if (inside(hull(level.flatMap((o) => o.part)), s.x, s.y)) return { top: level[0].top, on: level.map((o) => o.p) };
    }
    return { top: 0, on: [] };
  }
  const clash = (s, z, placed) => placed.find((p) => p.z < z + s.h - 0.01 && p.z + p.h > z + 0.01 && slideOff(outlineAt(s), outlineAt(p)));
  // The nearest open spot on the mat, for a shape hemmed in where it was let go.
  function openSpot(s, placed) {
    const { x, y } = s;
    for (let r = 0; r < 60; r++)
      for (let k = 0; k < Math.max(1, r * 6); k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / (r * 3 || 1);
        s.x = x + Math.cos(a) * r * 0.15;
        s.y = y + Math.sin(a) * r * 0.15;
        if (Math.abs(s.x) <= HALF && Math.abs(s.y) <= DEPTH && !clash(s, 0, placed)) return true;
      }
    (s.x = x), (s.y = y);
    return false;
  }
  function rest(s, placed) {
    keepOn(s);
    for (let tries = 0; tries < 24; tries++) {
      const { top, on } = heldBy(s, placed);
      const hit = clash(s, top, placed);
      if (!hit) return (s.z = top), (s.on = on);
      const off = slideOff(outlineAt(s), outlineAt(hit));
      s.x += off.x * (off.depth + 0.001);
      s.y += off.y * (off.depth + 0.001);
      keepOn(s);
    }
    openSpot(s, placed);
    (s.z = 0), (s.on = []);
  }
  // Every shape rests on the mat or on a flat top. The one just moved finds its place among the others;
  // whatever stood on it comes down after it.
  function settle(moved) {
    const above = new Set(moved ? [moved] : []);
    for (let grew = true; grew; ) {
      grew = false;
      for (const s of solids) if (!above.has(s) && s.on.some((p) => above.has(p))) above.add(s), (grew = true);
    }
    const order = [...solids].sort((a, b) => above.has(a) - above.has(b) || (b === moved) - (a === moved) || a.z - b.z);
    const placed = [];
    for (const s of order) {
      const from = { x: s.x, y: s.y, z: s.z + riding(s) };
      rest(s, placed);
      s.lifted = 0;
      const wasHeld = s.held;
      if (slideFrom(s, from) > 0.05 && s === moved) buzz(6);
      if (s.slip && wasHeld) s.held = null;
      place(s);
      placed.push(s);
    }
    requestRender();
  }
  // round shapes turn as they move: a sphere any way, a cylinder on its side only across its length
  function rollBy(s, dx, dy) {
    if (s.kind === 'sphere') {
      const d = Math.hypot(dx, dy);
      if (d < 1e-6) return;
      s.roll.premultiply(new THREE.Quaternion().setFromAxisAngle(new V3(-dy, dx, 0).normalize(), d / s.r));
      s.roll.normalize();
      pose(s);
    } else if (s.kind === 'cylinder' && s.lying) {
      s.spin.premultiply(new THREE.Quaternion().setFromAxisAngle(AX.z, -dy / 0.45));
      pose(s);
    }
  }
  // a tap tips a shape onto its side, or stands it back up (a sphere just turns)
  function tip(s) {
    if (s.kind === 'sphere') return rollBy(s, 0.4, -0.2), requestRender();
    s.lying = !s.lying;
    s.spin.identity();
    s.roll.identity();
    pose(s);
    settle(s);
    buzz(8);
    if (!reduced()) s.hop = performance.now();
  }
  function remove(s) {
    group.remove(s.m);
    s.m.geometry.dispose();
    solids.splice(solids.indexOf(s), 1);
    if (last === s) last = null;
    settle();
    buzz(6);
  }
  function add(kind) {
    const s = make(kind, 0, -DEPTH);
    if (!s) return null;
    // a new shape comes out in the first open spot, from the front of the mat to the back, with a little room around it
    const others = solids.filter((o) => o !== s);
    const roomy = ([x, y]) => others.every((o) => !slideOff(outlineAt(s, x, y).map((p) => [x + (p[0] - x) * 1.2, y + (p[1] - y) * 1.2]), outlineAt(o)));
    const spots = [-2.1, -0.6, 0.9, 2.2].flatMap((y) => [0, -1.7, 1.7, -3.4, 3.4, -4.5, 4.5].map((x) => [x, y]));
    const spot = spots.find(roomy);
    if (spot) (s.x = spot[0]), (s.y = spot[1]);
    else openSpot(s, others);
    last = s;
    settle(s);
    buzz(8);
    live.textContent = `A ${SOLIDS[kind].name}.`;
    return s;
  }
  const tell = (s) => (live.textContent = `The ${SOLIDS[s.kind].name}${s.z > 0.01 ? ' is stacked' : ''}${s.lying ? ', on its side' : ''}.`);
  $('clearBtn').onclick = () => {
    while (solids.length) remove(solids[0]);
  };

  // ── POINTER ──
  const ptr = pointer(ctx);
  const overWells = (p) => p && p.y < WELLS.y + WELLS.w / 2 + 0.25 && Math.abs(p.x) < 3 * WELLS.gap + 0.2;
  function grabAt(x, y) {
    // a shape that can be seen comes before the room around another one's well
    const o = ptr.pick(x, y, [...solids.map((s) => s.m), ...samples]) ?? ptr.pick(x, y, pads);
    return o ? { ...o.userData.pick } : null;
  }
  gestures(ctx, {
    slop: 6,
    grab: (e) => {
      const g = grabAt(e.clientX, e.clientY);
      if (g?.solid) last = g.solid;
      return g;
    },
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: (g, e) => {
      if (g.well) return false;
      const s = g.solid,
        p = ptr.onZ(e.clientX, e.clientY, s.z);
      if (!p) return false;
      g.off = { x: s.x - p.x, y: s.y - p.y };
      // what stands on it is above it until it has been drawn out from under
      const under = new Set([s]);
      for (let grew = true; grew; ) {
        grew = false;
        for (const o of solids) if (!under.has(o) && o.on.some((q) => under.has(q))) under.add(o), (grew = true);
      }
      s.slip = null;
      const mine = outlineAt(s);
      const beside = solids.some((o) => !under.has(o) && o.z + o.h > s.z + 0.2 && apart(mine, outlineAt(o)) < 0.5);
      s.held = { under, left: new Map(), beside, x: s.x, y: s.y, t0: performance.now(), k: reduced() ? 1 : 0 };
      place(s);
      carryStack(s);
    },
    move: (g, e) => {
      const s = g.solid,
        p = ptr.onZ(e.clientX, e.clientY, s.z + 0.25);
      if (!p) return;
      g.at = p;
      const nx = Math.max(-HALF - 1, Math.min(HALF + 1, p.x + g.off.x)),
        ny = Math.max(WELLS.y, Math.min(DEPTH, p.y + g.off.y));
      rollBy(s, nx - s.x, ny - s.y);
      s.x = nx;
      s.y = ny;
      place(s);
      carryStack(s);
    },
    drop: (g, e, cancelled) => {
      const s = g.solid;
      if (!cancelled && overWells(g.at)) return (s.held = null), remove(s);
      settle(s);
      s.held = null;
      place(s);
      buzz(4);
      tell(s);
    },
    tap: (g) => {
      if (g.well) return add(g.well);
      tip(g.solid);
      tell(g.solid);
    },
  });
  // the shape touched last: arrows slide it, Space tips it, Delete puts it away; 1–6 take a shape out
  on('keydown', (e) => {
    const k = '123456'.indexOf(e.key);
    if (k >= 0) return add(KINDS[k]);
    const s = last || solids[solids.length - 1];
    if (!s) return;
    const mv = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, 0.25], ArrowDown: [0, -0.25] }[e.key];
    if (mv) {
      e.preventDefault?.();
      rollBy(s, mv[0], mv[1]);
      s.x += mv[0];
      s.y += mv[1];
      s.z += 0.5;
      settle(s);
    } else if (e.key === ' ' || e.key === 'Enter') e.preventDefault?.(), tip(s);
    else if (e.key === 'Backspace' || e.key === 'Delete') e.preventDefault?.(), remove(s);
    else return;
    tell(s);
  });

  for (const [k, x, y] of [['cube', -1.8, -0.6], ['cylinder', 0, -0.6], ['cone', 1.8, -0.6]]) make(k, x, y);

  return {
    bounds: () => new THREE.Box3(new V3(-HALF - 0.8, WELLS.y - WELLS.w / 2 - 0.3, -0.16), new V3(HALF + 0.8, DEPTH + 0.8, 2.4)),
    focusElevation: 0.9,
    // the middle of the mat
    pivot: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    tick(now) {
      let busy = false;
      for (const s of solids) {
        if (s.held && s.held.k < 1) {
          s.held.k = Math.min(1, (now - s.held.t0) / 140);
          place(s);
          carryStack(s);
          busy = true;
        }
        if (s.slip) {
          // off to the side first, then down
          const t = Math.min(1, (now - s.slip.t0) / 280);
          s.slip.k = 1 - smooth(t / 0.55);
          s.slip.kz = 1 - smooth((t - s.slip.wait) / (1 - s.slip.wait));
          if (t >= 1) s.slip = null;
          place(s);
          busy = true;
        }
        if (s.hop == null) continue;
        const t = (now - s.hop) / 220;
        s.hopZ = t >= 1 ? 0 : Math.sin(t * Math.PI) * 0.35;
        if (t >= 1) s.hop = null;
        place(s);
        busy = true;
      }
      return busy;
    },
    // for tests: every pair of solids that share the same space (there should be none)
    clashes: () => solids.flatMap((a, i) => solids.slice(i + 1).filter((b) => clash(a, a.z, [b])).map((b) => [a.kind, b.kind])),
    save: () => ({ solids: solids.map((s) => ({ kind: s.kind, x: +s.x.toFixed(3), y: +s.y.toFixed(3), z: +s.z.toFixed(3), lying: s.lying })) }),
    targets: () => {
      const t = {};
      KINDS.forEach((k, i) => (t['w_' + k] = new V3(wellX(i), WELLS.y, 0.5)));
      solids.forEach((s, i) => (t['s' + i] = new V3(s.x, s.y, s.z + s.h * 0.6)));
      for (const [k, x, y] of [['mid', 0, 0], ['left', -3, 1.5], ['right', 3, 1.5], ['back', 0, 2]]) t[k] = new V3(x, y, 0);
      return t;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
