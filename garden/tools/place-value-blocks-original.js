// Adapted from apps/place-value-blocks-original/index.html @ d93c4eb. Coordinates are local to group.
// One free-play actor. The blocks sit on the Garden floor beside the other instruments: a tray chooses
// a tier 10^-3 … 10^12, a tap on the floor places it, a drag moves it, a double tap removes it.
// Each block is one mesh with nine deterministic seams, so even 10^12 costs a few hundred vertices.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  MIN_POWER, MAX_POWER, powers, tier, radius, SEAMS,
  END_ZONE, QUARTER_TURN, isStick, isUpright, endOf, pose, rest, tipAngleAt, clampTip, magnetTip, restingUp,
} from '../place-value-geometry.js';

const V3 = THREE.Vector3;
const MAX_BLOCKS = 240;
const DOUBLE_TAP_MS = 450;
const TAP_SLOP = 8;

const CSS = `
.dock { flex-wrap: wrap; max-width: min(430px, 92vw); gap: 4px; }
.tier { width: 48px; min-width: 48px; height: 40px; display: flex; flex-direction: column; gap: 2px; font-size: 11px; font-weight: 700; padding: 3px 2px; }
.tier i { width: 30px; height: 12px; border-radius: 4px; display: block; box-shadow: inset 0 -2px 2px #0003; }
.tier[aria-pressed='true'] { background: #fff; box-shadow: 0 0 0 2px #1d1d1f55; color: #1d1d1f; }
.pv-status { font-size: 12px; font-weight: 600; padding: 0 6px; color: #505259; white-space: nowrap; }
`;

// The outline of a w by h block whose edges are rounded by r, a hair outside it: four steps to a corner, as the block has.
export function scoreRing(w, h, r) {
  const out = [],
    R = r * 1.03;
  for (const [sx, sy, from] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]])
    for (let i = 0; i <= 4; i++) {
      const a = ((from + i / 4) * Math.PI) / 2;
      out.push([sx * (w / 2 - r) + Math.cos(a) * R, sy * (h / 2 - r) + Math.sin(a) * R]);
    }
  return out;
}

export function mount(ctx) {
  const { group, canvas, on, requestRender } = ctx;
  const tray = powers()
    .map((p) => {
      const t = tier(p);
      return `<button class="tier" id="tier${p}" data-p="${p}" aria-pressed="false" title="${t.name}, ${t.label}, ${t.shape}" aria-label="${t.name}, 10 to the ${p}, ${t.shape}"><i style="background:${t.color}"></i>${t.label}</button>`;
    })
    .join('');
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Blocks">
<button class="tool" id="resetBtn" aria-label="Reset the view to one" title="Reset the view to one"><svg width="22" height="22" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.6 6.2A5.6 5.6 0 1 1 2.4 9.6"/><path d="M2.2 2.6v3.8h3.8"/></svg></button>
<button class="tool" id="standBtn" aria-label="Stand the selected stick up" title="Select a stick, then stand it up" disabled><svg width="22" height="22" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 13h12"/><rect x="6.5" y="2.5" width="3" height="10.5" rx="1"/><path d="M12 5.5V3.2m0 0-1.5 1.5m1.5-1.5 1.5 1.5"/></svg></button>
<button class="tool" id="doneBtn" aria-label="Stop placing" title="Stop placing"><svg width="22" height="22" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.6"/></svg></button>
</div>
<span class="pv-status" id="status" role="status"></span>
</div>
<div class="dock" id="tray" role="group" aria-label="Choose a block, then tap the floor">${tray}</div>`,
    CSS,
  );

  // ── THE MATH ──
  // blocks[i] = { id, p, x, y }: tier and the middle of its footprint, in local floor coordinates.
  // selected is the tier being placed (or null). scale is the power the camera last framed.
  // It opens with a one in hand: an empty floor and nothing chosen gave no way to begin.
  const state = { blocks: [], next: 1, selected: 0, scale: 0 };
  const byId = (id) => state.blocks.find((b) => b.id === id);

  // ── GEOMETRY ── one shared geometry, material and seam set per tier.
  const cache = new Map();
  function kit(p) {
    if (cache.has(p)) return cache.get(p);
    const t = tier(p),
      { x, y, z } = t.dims;
    const round = Math.min(x, y, z) * 0.06;
    const geo = new RoundedBoxGeometry(x, y, z, 2, round);
    const mat = new THREE.MeshPhysicalMaterial({ color: t.color, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.12 });
    // Nine scores cut across the long axis: the ten pieces of the tier below. Each lies on the enamel all the way
    // round, turning with the block's rounded edges.
    const pts = [];
    const [len, u, v] = { x: [x, y, z], y: [y, x, z], z: [z, x, y] }[t.seamAxis];
    const ring = scoreRing(u, v, round);
    for (let i = 1; i <= SEAMS; i++) {
      const at = (i / (SEAMS + 1) - 0.5) * len;
      const spot = ([a, b]) => (t.seamAxis === 'x' ? [at, a, b] : t.seamAxis === 'y' ? [a, at, b] : [a, b, at]);
      ring.forEach((q, k) => pts.push(...spot(q), ...spot(ring[(k + 1) % ring.length])));
    }
    const seams = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const line = new THREE.Color(t.color).multiplyScalar(0.45);
    const lineMat = new THREE.LineBasicMaterial({ color: line, transparent: true, opacity: 0.55 });
    const k = { geo, mat, seams, lineMat, half: new V3(x / 2, y / 2, z / 2), dz: z };
    cache.set(p, k);
    return k;
  }
  const world = new THREE.Group();
  group.add(world);
  const meshes = new Map();
  function makeMesh(p, ghost = false) {
    const k = kit(p);
    const m = new THREE.Mesh(k.geo, ghost ? k.mat.clone() : k.mat);
    if (ghost) Object.assign(m.material, { transparent: true, opacity: 0.45, depthWrite: false });
    else m.castShadow = m.receiveShadow = true;
    const s = new THREE.LineSegments(k.seams, k.lineMat);
    m.add(s);
    return m;
  }
  const ghost = { mesh: null, p: null };
  function showGhost(at) {
    const p = state.selected;
    if (p === null || !at) return hideGhost();
    if (ghost.p !== p) {
      hideGhost();
      ghost.mesh = makeMesh(p, true);
      ghost.p = p;
      world.add(ghost.mesh);
    }
    ghost.mesh.position.set(at.x, at.y, kit(p).dz / 2);
    requestRender?.();
  }
  function hideGhost() {
    if (!ghost.mesh) return;
    world.remove(ghost.mesh);
    ghost.mesh.material.dispose();
    ghost.mesh = ghost.p = null;
    requestRender?.();
  }
  // The selected block, and a stick being tipped right now: id -> { base, theta }. Neither is saved.
  let sel = null;
  const tipping = new Map();
  const blockById = (id) => state.blocks.find((b) => b.id === id);
  // Where the block is this instant: its resting pose, or the one the hand is tipping it into.
  function poseOf(b) {
    const tip = tipping.get(b.id);
    return tip ? pose(tip.base, tip.theta) : pose(b);
  }
  const matrixOf = (b) => {
    const q = poseOf(b);
    return new THREE.Matrix4().compose(new V3(q.x, q.y, q.z), new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), q.rx), new V3(1, 1, 1));
  };
  function sync() {
    const seen = new Set();
    for (const b of state.blocks) {
      seen.add(b.id);
      let m = meshes.get(b.id);
      if (!m) {
        m = makeMesh(b.p);
        meshes.set(b.id, m);
        world.add(m);
      }
      const q = poseOf(b);
      m.position.set(q.x, q.y, q.z);
      m.rotation.set(q.rx, 0, 0);
    }
    for (const [id, m] of meshes)
      if (!seen.has(id)) {
        world.remove(m);
        meshes.delete(id);
      }
  }
  // The smallest axis-aligned box around the block as it is posed: floor footprint and height.
  const boxOf = (b) => {
    const h = kit(b.p).half;
    return new THREE.Box3(new V3(-h.x, -h.y, -h.z), new V3(h.x, h.y, h.z)).applyMatrix4(matrixOf(b));
  };
  const ANCHOR = new THREE.Box3(new V3(-1, -1, 0), new V3(1, 1, 0.2));
  const bounds = () => {
    if (!state.blocks.length) return ANCHOR.clone();
    return state.blocks.reduce((box, b) => box.union(boxOf(b)), new THREE.Box3());
  };

  // ── PICKING ── all against boxes: no raycast through geometry.
  const caster = new THREE.Raycaster(),
    ndc = new THREE.Vector2(),
    floorPlane = new THREE.Plane(new V3(0, 0, 1), 0);
  function localRay(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ctx.localRay(caster, ndc);
    return caster.ray;
  }
  // The ray meets each block's own box in the block's frame, so a stick standing up or mid-tip is
  // hit where it is, not where its flat footprint used to be. `s` is the hit along the long axis.
  function pick(ray) {
    let best = null;
    for (const b of state.blocks) {
      const h = kit(b.p).half;
      const local = ray.clone().applyMatrix4(matrixOf(b).invert());
      const p = local.intersectBox(new THREE.Box3(h.clone().negate(), h), new V3());
      const d = p && local.origin.distanceTo(p);
      if (p && (!best || d < best.d)) best = { b, d, s: p.y };
    }
    return best;
  }
  const blockOnRay = (ray) => pick(ray)?.b ?? null;
  // Which end of the selected stick a hit is on: the lift handle's side, or 0 for the body.
  // A flat stick lifts from either end. An upright one is held by its top.
  function endAt(hit) {
    if (!hit || hit.b.id !== sel || !isStick(hit.b.p)) return 0;
    const hl = kit(hit.b.p).half.y,
      zone = 2 * hl * END_ZONE;
    const side = Math.sign(hit.s);
    if (Math.abs(hit.s) < hl - zone || !side) return 0;
    return isUpright(hit.b) && side !== endOf(hit.b) ? 0 : side;
  }
  const reach = () => 1e7;
  function floorOnRay(ray) {
    const p = ray.intersectPlane(floorPlane, new V3());
    return p && Number.isFinite(p.x + p.y) && p.distanceTo(ray.origin) < reach() ? p : null;
  }
  const floorAt = (e) => floorOnRay(localRay(e.clientX, e.clientY));
  const armed = () => state.selected !== null && (ui.host?.hasAttribute?.('active') ?? true);

  // ── ACTIONS ── each successful one frames its own magnitude and place.
  function frame(b) {
    state.scale = b.p;
    group.updateWorldMatrix(true, false);
    // The middle of the block as it stands (the same size sphere, whatever its pose).
    const centre = group.localToWorld(boxOf(b).getCenter(new V3()));
    ctx.focus?.(centre, radius(b.p));
    status();
  }
  function place(p, x, y) {
    if (state.blocks.length >= MAX_BLOCKS || !Number.isFinite(x + y)) return null;
    const b = { id: state.next++, p, x, y };
    state.blocks.push(b);
    sel = b.id;
    sync();
    frame(b);
    requestRender?.();
    return b;
  }
  function move(b, x, y) {
    b.x = x;
    b.y = y;
    sync();
    requestRender?.();
  }
  // Stand a flat stick up (lifting `end`, the far end by default) or lay an upright one down.
  function setUp(b, up, end = 1) {
    if (!isStick(b.p) || isUpright(b) === up) return false;
    const next = rest(isUpright(b) ? b : { ...b, end }, up, end);
    delete b.up;
    delete b.end;
    Object.assign(b, next);
    sel = b.id;
    sync();
    frame(b);
    requestRender?.();
    return true;
  }
  function select(id) {
    sel = id;
    sync();
    status();
  }
  function remove(b) {
    state.blocks.splice(state.blocks.indexOf(b), 1);
    if (sel === b.id) sel = null;
    tipping.delete(b.id);
    sync();
    frame(b); // the camera goes to where it was, at its size
    requestRender?.();
  }

  // ── INPUT ──
  let drag = null,
    lastTap = null;
  const stamp = (e) => e.timeStamp ?? performance.now();
  function tapped(b, e) {
    const prev = lastTap;
    lastTap = b ? { id: b.id, x: e.clientX, y: e.clientY, at: stamp(e) } : null;
    if (prev && b && prev.id === b.id && stamp(e) - prev.at < DOUBLE_TAP_MS && Math.hypot(prev.x - e.clientX, prev.y - e.clientY) < 30) {
      lastTap = null;
      remove(b);
    }
  }
  // Where the ray meets the vertical plane through the stick's long axis, as a tip angle about the
  // planted floor edge. Null when the view is edge-on to that plane and the hand says nothing.
  const tipPlane = new THREE.Plane();
  function planeAngle(ray, base, q) {
    tipPlane.set(new V3(1, 0, 0), -base.x);
    if (Math.abs(ray.direction.x) < 0.03) return null;
    const p = ray.intersectPlane(tipPlane, new V3());
    return p && Number.isFinite(p.y + p.z) ? tipAngleAt(endOf(base), q.pivotY, p.y, p.z) : null;
  }
  function tipTo(d, e) {
    const a = planeAngle(localRay(e.clientX, e.clientY), d.base, pose(d.base));
    // Preserve the geometric arc when it is legible. A deliberate vertical
    // stroke on the collar also works when the tip plane is nearly edge-on.
    const dy = d.y - e.clientY, dx = d.x - e.clientX;
    let delta = a === null || d.a0 === null ? 0 : a - d.a0;
    if (Math.abs(dy) > 32 && Math.abs(dy) > Math.abs(dx) * 1.3) {
      const travel = Math.max(80, Math.min(220, canvas.getBoundingClientRect().height * 0.23));
      const lift = dy / travel * QUARTER_TURN;
      if (Math.sign(delta) !== Math.sign(lift) || Math.abs(delta) < Math.abs(lift)) delta = lift;
    }
    const theta = magnetTip(clampTip(d.theta0 + delta));
    tipping.set(d.b.id, { base: d.base, theta });
    sync();
    requestRender?.();
  }
  function endTip(d, commit) {
    const tip = tipping.get(d.b.id);
    tipping.delete(d.b.id);
    if (commit && tip) {
      const up = restingUp(tip.theta);
      const next = rest(d.base, up, d.end);
      delete d.b.up;
      delete d.b.end;
      Object.assign(d.b, next);
    }
    sync();
    standState();
  }
  on('pointerdown', (e) => {
    if (drag) return;
    const hit = pick(localRay(e.clientX, e.clientY));
    const b = hit?.b;
    const at = floorAt(e);
    if (b) {
      // The end grips of an already selected stick lift it. Anywhere else on any block drags it along the floor.
      const end = endAt(hit);
      if (b.id !== sel) select(b.id);
      if (end) {
        const base = isUpright(b) ? { ...b } : { ...b, end };
        const q = pose(base);
        const ray = localRay(e.clientX, e.clientY);
        const a0 = planeAngle(ray, base, q);
        drag = { kind: 'lift', b, base, end, a0, theta0: q.theta, id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
        canvas.style.cursor = 'grabbing';
        return;
      }
      drag = { kind: 'move', b, id: e.pointerId, x: e.clientX, y: e.clientY, from: { x: b.x, y: b.y }, grab: at && { x: b.x - at.x, y: b.y - at.y }, moved: false };
      canvas.style.cursor = 'grabbing';
    } else if (armed()) {
      drag = { kind: 'place', id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
      showGhost(at);
    }
  });
  on('pointermove', (e) => {
    if (!drag) {
      if (e.pointerType === 'mouse') {
        const ray = localRay(e.clientX, e.clientY);
        const hit = pick(ray);
        const over = hit?.b;
        canvas.style.cursor = endAt(hit) ? 'ns-resize' : over ? 'grab' : armed() ? 'copy' : '';
        if (over || !armed()) hideGhost();
        else showGhost(floorOnRay(ray));
      }
      return;
    }
    if (e.pointerId !== drag.id) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > TAP_SLOP) drag.moved = true;
    if (drag.kind === 'lift') return drag.moved && tipTo(drag, e);
    const at = floorAt(e);
    if (drag.kind === 'move' && drag.moved && drag.grab && at) move(drag.b, at.x + drag.grab.x, at.y + drag.grab.y);
    else if (drag.kind === 'place') showGhost(at);
  });
  on('pointerup', (e) => {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    drag = null;
    canvas.style.cursor = '';
    hideGhost();
    if (d.kind === 'place') {
      const at = floorAt(e);
      if (!d.moved && at && state.selected !== null) place(state.selected, at.x, at.y);
    } else if (d.kind === 'lift' && d.moved) {
      endTip(d, true);
      lastTap = null; // a lift is never half of a double tap
      frame(d.b);
      requestRender?.();
    } else if (d.moved) {
      frame(d.b);
    } else tapped(d.b, e);
  });
  on('pointercancel', () => {
    const d = drag;
    drag = null;
    canvas.style.cursor = '';
    hideGhost();
    if (d?.kind === 'move' && d.moved) move(d.b, d.from.x, d.from.y);
    if (d?.kind === 'lift') endTip(d, false);
  });

  // ── CHOOSER ──
  function status() {
    const t = tier(state.selected ?? state.scale);
    const el = ui.getElementById('status');
    if (el) el.textContent = (state.selected === null ? 'View ' : 'Place ') + t.name + ' ' + t.label;
    for (const p of powers()) ui.getElementById('tier' + p)?.setAttribute('aria-pressed', String(state.selected === p));
    standState();
  }
  function choose(p) {
    if (p !== null && !(p >= MIN_POWER && p <= MAX_POWER && Number.isInteger(p))) return;
    state.selected = state.selected === p ? null : p;
    if (state.selected === null) hideGhost();
    status();
    requestRender?.();
  }
  function reset() {
    state.selected = null;
    state.scale = 0;
    hideGhost();
    ctx.resetCamera?.();
    status();
    requestRender?.();
  }
  function stopPlacing() {
    state.selected = null;
    hideGhost();
    status();
    requestRender?.();
  }
  // The accessible way to stand or lay the selected stick, with no dragging.
  function standState() {
    const b = blockById(sel),
      btn = ui.getElementById('standBtn');
    if (!btn) return;
    const stick = !!b && isStick(b.p),
      up = stick && isUpright(b);
    btn.disabled = !stick;
    const label = !stick ? 'Select a stick, then stand it up' : up ? 'Lay the selected stick down' : 'Stand the selected stick up';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
    btn.setAttribute('aria-pressed', String(up));
  }
  function toggleStand() {
    const b = blockById(sel);
    if (b && setUp(b, !isUpright(b))) standState();
  }
  for (const p of powers()) ui.getElementById('tier' + p).addEventListener('click', () => choose(p));
  ui.getElementById('standBtn').addEventListener('click', toggleStand);
  ui.getElementById('resetBtn').addEventListener('click', reset);
  ui.getElementById('doneBtn').addEventListener('click', stopPlacing);
  status();

  return {
    bounds,
    // With no blocks on the floor there is nothing to tap to bring the tray back.
    empty: () => !state.blocks.length,
    keepControls: true, // The tray must stay reachable after removing the last block at a zoomed-in location.
    // Each block is its own working surface, so the Garden places other tools beside, not under, them.
    get surfaces() {
      return state.blocks.length ? state.blocks.map(boxOf) : [ANCHOR.clone()];
    },
    // A tap on a block is a pick. A tap on bare floor is a placement while a tier is chosen.
    includes: (ray) => !!blockOnRay(ray),
    floorClaim: (ray) => armed() && !!floorOnRay(ray),
    // The first tap of a double tap can be the one that shows the controls.
    revealTap(e) {
      const b = blockOnRay(localRay(e.clientX, e.clientY));
      if (b && b.id !== sel) select(b.id);
      tapped(b, e);
    },
    leave() {
      hideGhost();
      canvas.style.cursor = '';
    },
    save: () => ({ blocks: state.blocks.map((b) => ({ ...b })), next: state.next, selected: state.selected, scale: state.scale }),
    load(s) {
      // Older saves have no orientation: every block there is flat. Orientation that cannot apply is dropped.
      const clean = (b) => {
        const c = { ...b };
        if (!(c.up === 1 && isStick(c.p))) (delete c.up, delete c.end);
        else if (c.end !== -1) c.end = 1;
        return c;
      };
      tipping.clear();
      sel = null;
      Object.assign(state, { blocks: s.blocks.map(clean), next: s.next, selected: s.selected, scale: s.scale });
      sync();
      status();
      requestRender?.();
    },
    // Direct model actions (the pointer handlers call the same ones).
    choose,
    reset,
    select: (id) => select(id),
    selected: () => sel,
    stand: (id, end = 1) => !!blockById(id) && setUp(blockById(id), true, end),
    lay: (id) => !!blockById(id) && setUp(blockById(id), false),
    meshOf: (id) => meshes.get(id),
    place: (p, x, y) => place(p, x, y),
    remove: (id) => byId(id) && remove(byId(id)),
    blockBox: (id) => boxOf(byId(id)),
  };
}