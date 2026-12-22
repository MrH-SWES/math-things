// Native Garden rebuild of apps/solids/index.html. A floor tool: catalog row ['solids', 'Solids', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (K.G.2–4, 1.G.1, 2.G.1): solid shapes are told apart by what they do. Which ones
// stack, which ones roll, which ones slide? Six enamel solids wait in wells along the front of a
// ceramic mat: cube, box, sphere, cylinder, cone and square pyramid. The cube is a Garden unit cube, a
// litre, and the others are sized beside it as in the original. Tap a well and that shape comes out
// onto the mat. Drag a shape to move it; round shapes turn as they go (a sphere any way, a cylinder on
// its side only across its length). Tap a shape to tip it onto its side or stand it back up. A shape let
// go on a flat top stacks there; over a round or pointed top it slides off beside it. Pull a shape back
// over the wells to put it away.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V3, buzz, phys, porcelain, mesh, box, pointer, gestures, reduced, RECORD_CSS, CLEAR, button } from '../kit.js';

// Six solids, standing on z = 0 with their axis up. "flat" says whether the top can hold another shape, upright and lying down.
const up = (g) => g.rotateX(Math.PI / 2);
export const SOLIDS = {
  cube: { name: 'cube', color: 0xdc143c, flat: [true, true], geo: () => new RoundedBoxGeometry(1, 1, 1, 3, 0.06) },
  box: { name: 'box', color: 0x4169e1, flat: [true, true], geo: () => new RoundedBoxGeometry(1.6, 0.8, 0.8, 3, 0.06) },
  sphere: { name: 'sphere', color: 0xff9f0a, flat: [false, false], geo: () => new THREE.SphereGeometry(0.55, 48, 32) },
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
  const pads = KINDS.map((kind, k) => {
    const well = mesh(box(WELLS.w, WELLS.w, 0.04, 0.2), phys(0xcfd3d9, { metalness: 0.3, roughness: 0.55 }), false);
    well.position.set(wellX(k), WELLS.y, 0.0);
    well.receiveShadow = true;
    group.add(well);
    // a sample of each shape sits in its well; the box lies corner to corner so it fits
    const sample = new THREE.Mesh(SOLIDS[kind].geo(), material(kind));
    sample.castShadow = true;
    sample.geometry.computeBoundingBox();
    sample.position.set(wellX(k), WELLS.y, 0.02 - sample.geometry.boundingBox.min.z);
    if (kind === 'box') sample.rotation.z = Math.PI / 4;
    group.add(sample);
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
    if (solids.length >= MAX) return buzz([4, 30, 4]), null;
    const m = new THREE.Mesh(SOLIDS[kind].geo(), material(kind));
    m.castShadow = m.receiveShadow = true;
    const s = { kind, m, lying: false, x, y, z: 0, hop: null, spin: new THREE.Quaternion(), roll: new THREE.Quaternion() };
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
    s.m.position.set(0, 0, 0);
    s.m.updateMatrix();
    const b = s.m.geometry.boundingBox ?? (s.m.geometry.computeBoundingBox(), s.m.geometry.boundingBox);
    const bb = b.clone().applyMatrix4(s.m.matrix);
    s.h = bb.max.z - bb.min.z;
    s.r = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y) / 2;
    s.lift = -bb.min.z;
    place(s);
  }
  const place = (s) => s.m.position.set(s.x, s.y, s.z + s.lift + (s.hopZ ?? 0) + (s.held ? 0.25 : 0));
  const flatTop = (s) => SOLIDS[s.kind].flat[s.lying ? 1 : 0] && s.roll.w > 0.999;
  const overlaps = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < (a.r + b.r) * 0.62;
  // Every shape rests on the mat or on a flat top beneath it. A shape over a round or pointed top slides off beside it.
  function settle(moved) {
    const order = [...solids].sort((a, b) => (a === moved) - (b === moved) || a.z - b.z);
    const placed = [];
    for (const s of order) {
      for (let tries = 0; tries < 6; tries++) {
        const under = placed.filter((p) => overlaps(s, p));
        const round = under.find((p) => !flatTop(p));
        if (round) {
          const dx = s.x - round.x || 0.01,
            dy = s.y - round.y,
            d = Math.hypot(dx, dy) || 1,
            need = (s.r + round.r) * 0.66;
          s.x = round.x + (dx / d) * need;
          s.y = round.y + (dy / d) * need;
          if (s === moved) buzz(6);
          continue;
        }
        s.z = under.length ? Math.max(...under.map((p) => p.z + p.h)) : 0;
        break;
      }
      s.x = Math.max(-HALF, Math.min(HALF, s.x));
      s.y = Math.max(-DEPTH, Math.min(DEPTH, s.y));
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
    // a new shape lands in the first open spot along the front of the mat
    const spots = [0, -1.8, 1.8, -3.6, 3.6].flatMap((x) => [[x, -1.2], [x, 0.8]]);
    const spot = spots.find(([x, y]) => solids.every((o) => Math.hypot(o.x - x, o.y - y) > 1.3)) || [0, 0];
    const s = make(kind, spot[0], spot[1]);
    if (!s) return null;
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
    const o = ptr.pick(x, y, [...solids.map((s) => s.m), ...pads]);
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
      s.held = true;
      place(s);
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
    },
    drop: (g, e, cancelled) => {
      const s = g.solid;
      s.held = false;
      if (!cancelled && overWells(g.at)) return remove(s);
      settle(s);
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

  for (const [k, x, y] of [['cube', -1.8, -0.6], ['cylinder', 0, -0.6], ['cone', 1.8, -0.6]]) settle(make(k, x, y));

  return {
    bounds: () => new THREE.Box3(new V3(-HALF - 0.8, WELLS.y - WELLS.w / 2 - 0.3, -0.16), new V3(HALF + 0.8, DEPTH + 0.8, 2.4)),
    focusElevation: 0.9,
    // the middle of the mat
    pivot: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    tick(now) {
      let busy = false;
      for (const s of solids) {
        if (s.hop == null) continue;
        const t = (now - s.hop) / 220;
        s.hopZ = t >= 1 ? 0 : Math.sin(t * Math.PI) * 0.35;
        if (t >= 1) s.hop = null;
        place(s);
        busy = true;
      }
      return busy;
    },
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
