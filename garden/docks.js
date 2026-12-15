// Optional floor docks: a private prototype.
//
// Eight inward-facing stations on one octagonal ring. A station is one 45°
// step; the navigation follows the ring rather than stopping at either end.
//
// A dock moves a tool by translation and yaw only, exactly like the grip and
// the turn handle do. It never scales a tool, touches its math or changes the
// camera by itself. Width adjusts spacing: the ring widens until neighbouring
// pads clear each other. One Garden unit stays one.
//
// Navigation reuses the room's existing explicit `controls.frame` command with
// the distance and elevation it already has. Tools do not move when it runs.
import * as THREE from 'three';
import { floor } from './room.js';
import { footprint } from './placement.js';

const V3 = THREE.Vector3;
export const STEP = Math.PI / 4; // one side of an octagon
export const SLOTS = Array.from({ length: Math.round(2 * Math.PI / STEP) }, (_, i) => i);
const DEFAULT = [16, 11]; // an empty dock, in Garden units
const MARGIN = 1.6; // pad beyond a tool's footprint
const GAP = 1; // clear floor between neighbouring pads
const RIM = 0.3; // outline width, in Garden units
const LIFT = 0.02;

const heading = (v) => Math.atan2(v.x, -v.y);

function rounded(w, d, r) {
  const x = -w / 2,
    y = -d / 2,
    s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + d - r);
  s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + d);
  s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, 1.5 * Math.PI);
  return s;
}

// Rectangles on the floor, from a centre, a yaw and two half sizes.
function box(c, psi, [w, d]) {
  return { c, x: new V3(Math.cos(psi), Math.sin(psi), 0), y: new V3(-Math.sin(psi), Math.cos(psi), 0), hx: w / 2, hy: d / 2 };
}
function touching(a, b, gap = GAP) {
  const delta = b.c.clone().sub(a.c);
  return [a.x, a.y, b.x, b.y].every((axis) => {
    const r = (o) => Math.abs(axis.dot(o.x)) * o.hx + Math.abs(axis.dot(o.y)) * o.hy;
    return Math.abs(delta.dot(axis)) < r(a) + r(b) + gap;
  });
}

export function createDocks(env) {
  const { scene, controls, camera, live, invalidate, busy, atFloor, occupied, reduced } = env;
  const state = { on: false, initialized: false, yaw: 0, anchor: new V3(), radius: 0, seats: new Map(), dims: new Map(), pads: new Map() };

  // --- the ring ---------------------------------------------------------
  function frameAt(k, R = state.radius) {
    const psi = state.yaw + k * STEP;
    const centre = state.anchor.clone().add(new V3(Math.sin(state.yaw), -Math.cos(state.yaw), 0).multiplyScalar(R));
    // The tool sits on the ring and its front looks back at the centre.
    const pos = centre.add(new V3(-Math.sin(psi), Math.cos(psi), 0).multiplyScalar(R));
    return { psi, pos };
  }
  function dimsFor(k) {
    const t = state.seats.get(k);
    if (!t) return DEFAULT;
    t.root.updateMatrixWorld(true);
    const f = footprint(t);
    return [Math.max(DEFAULT[0], 2 * f.radius(f.x) + 2 * MARGIN), Math.max(DEFAULT[1], 2 * f.radius(f.y) + 2 * MARGIN)];
  }
  // Smallest ring on which no two pads touch. Widths set the spacing.
  function solve(dims) {
    for (let R = 4; R < 900; R += 0.25) {
      const pads = SLOTS.map((k) => ({ k, ...frameAt(k, R) })).map((s) => box(s.pos, s.psi, dims.get(s.k)));
      if (!pads.some((a, i) => pads.slice(i + 1).some((b) => touching(a, b)))) return R;
    }
    return 900;
  }
  const allDims = () => new Map(SLOTS.map((k) => [k, dimsFor(k)]));
  const same = (a, b) => a && a.length === b.length && a.every((n, i) => Math.abs(n - b[i]) < 0.05);

  // Place a tool: yaw to the dock's heading and its footprint's centre on the pad.
  function settle(t, k) {
    const { psi, pos } = frameAt(k);
    t.root.rotation.z = psi;
    t.root.updateMatrixWorld(true);
    const c = centreOf(t);
    t.root.position.x += pos.x - c.x;
    t.root.position.y += pos.y - c.y;
    t.root.updateMatrixWorld(true);
  }
  function centreOf(t) {
    t.root.updateMatrixWorld(true);
    return t.api.bounds().getCenter(new V3()).applyMatrix4(t.group.matrixWorld);
  }
  function layout() {
    const dims = allDims();
    state.radius = Math.max(state.radius, solve(dims));
    for (const [k, t] of state.seats) settle(t, k);
    state.dims = allDims();
    paint();
    invalidate();
  }

  // --- the pads -----------------------------------------------------------
  const fill = new THREE.MeshBasicMaterial({ color: 0xeef2f3, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false });
  const rim = new THREE.MeshBasicMaterial({ color: 0x8e9297, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
  // Brushed silver, matching the Number Line and Volume Space control beads.
  const front = new THREE.MeshPhysicalMaterial({
    color: 0xd8d9dd,
    metalness: 1,
    roughness: 0.24,
    anisotropy: 0.8,
    clearcoat: 0.4,
    clearcoatRoughness: 0.2,
  });
  const root = new THREE.Group();
  root.name = 'Docks';
  root.visible = false;
  scene.add(root);
  for (const k of SLOTS) {
    const g = new THREE.Group();
    g.userData.k = k;
    root.add(g);
    state.pads.set(k, g);
  }
  function build(g, [w, d]) {
    for (const m of [...g.children]) {
      g.remove(m);
      m.geometry.dispose();
    }
    const r = Math.min(1.6, w / 6, d / 6);
    const hole = rounded(w - 2 * RIM, d - 2 * RIM, Math.max(0.1, r - RIM));
    const outline = rounded(w, d, r);
    outline.holes.push(hole);
    const parts = [
      [new THREE.ShapeGeometry(rounded(w, d, r), 12), fill, LIFT],
      [new THREE.ShapeGeometry(outline, 12), rim, LIFT + 0.01],
      // A bar inside the near edge says which side the tool's front looks out of.
      [new THREE.PlaneGeometry(Math.min(w * 0.4, 9), 0.9), front, LIFT + 0.02],
    ];
    for (const [geo, mat, z] of parts) {
      const m = new THREE.Mesh(geo, mat);
      m.position.z = z;
      m.renderOrder = -0.5;
      g.add(m);
    }
    g.children[2].position.y = -d / 2 + 0.45 + RIM / 2;
    g.userData.dims = [w, d];
  }
  function paint() {
    root.visible = state.on;
    if (!state.on) return;
    for (const k of SLOTS) {
      const g = state.pads.get(k);
      const dims = state.dims.get(k) ?? DEFAULT;
      if (!same(g.userData.dims, dims)) build(g, dims);
      const { psi, pos } = frameAt(k);
      g.position.set(pos.x, pos.y, floor);
      g.rotation.z = psi;
    }
  }

  // --- choosing and holding seats --------------------------------------------
  function enable() {
    state.on = true;
    if (state.initialized) {
      paint();
      invalidate();
      return;
    }
    state.initialized = true;
    const eye = camera.position.clone().sub(controls.target);
    state.yaw = heading(eye);
    state.radius = 0;
    const dims = new Map(SLOTS.map((k) => [k, DEFAULT]));
    state.radius = solve(dims);
    const others = occupied();
    // Put the centre dock where the eye already is, unless a tool is in the way.
    let best;
    for (const v of [0.6, 0.5, 0.7, 0.4, 0.8, 0.3]) {
      const p = atFloor(innerWidth / 2, innerHeight * v);
      if (!p) continue;
      state.anchor.set(p.x, p.y, floor);
      best ??= p;
      const pads = SLOTS.map((k) => ({ k, ...frameAt(k) })).map((s) => box(s.pos, s.psi, DEFAULT));
      if (!others.some((o) => pads.some((p) => touching(p, box(o.centre, Math.atan2(o.x.y, o.x.x), [2 * o.radius(o.x), 2 * o.radius(o.y)]), 0)))) {
        best = p;
        break;
      }
    }
    state.anchor.set((best ?? controls.target).x, (best ?? controls.target).y, floor);
    state.dims = dims;
    paint();
    invalidate();
  }
  function disable() {
    // Hiding the overlay is not a request to change the room layout.
    state.on = false;
    paint();
    invalidate();
  }
  const eligible = (t) => !!t.out && !t.animating && t.dockable !== false && !t.api.wall && !t.api.find;
  const available = (k) => state.on && SLOTS.includes(k) && !state.seats.has(k);
  function emptyAt(x, y) {
    if (!state.on) return undefined;
    const point = atFloor(x, y, floor + LIFT);
    if (!point || point.distanceTo(camera.position) >= camera.far) return undefined;
    return SLOTS.find((k) => {
      if (!available(k)) return false;
      const { pos, psi } = frameAt(k);
      const [w, d] = state.dims.get(k) ?? DEFAULT;
      const dx = point.x - pos.x, dy = point.y - pos.y;
      const u = Math.abs(Math.cos(psi) * dx + Math.sin(psi) * dy);
      const v = Math.abs(-Math.sin(psi) * dx + Math.cos(psi) * dy);
      const r = Math.min(1.6, w / 6, d / 6);
      if (u > w / 2 || v > d / 2) return false;
      return Math.hypot(Math.max(0, u - w / 2 + r), Math.max(0, v - d / 2 + r)) <= r;
    });
  }

  function nearestFree(t) {
    const c = centreOf(t);
    return SLOTS.filter((k) => !state.seats.has(k)).sort(
      (a, b) => frameAt(a).pos.distanceToSquared(c) - frameAt(b).pos.distanceToSquared(c),
    )[0];
  }
  function seat(t, requested) {
    if (!state.on || !eligible(t) || state.seats.has(t.seat)) return false;
    const k = requested ?? nearestFree(t);
    if (!available(k)) return false;
    state.seats.set(k, t);
    t.seat = k;
    layout();
    return true;
  }
  // Releasing only forgets the seat. Nothing moves, and the neighbours keep their spacing.
  function release(t) {
    if (t?.seat === undefined) return;
    if (state.seats.get(t.seat) === t) state.seats.delete(t.seat);
    delete t.seat;
    if (!state.seats.size) state.radius = solve(new Map(SLOTS.map((k) => [k, DEFAULT])));
    state.dims = allDims();
    paint();
    invalidate();
  }
  function toggleSeat(t) {
    if (t.seat !== undefined) release(t);
    else if (eligible(t) && !seat(t)) env.notice?.('All eight docks are taken');
  }

  // --- turning the shared camera -------------------------------------------------
  const occupiedSlots = () => SLOTS.filter((k) => state.seats.has(k));
  // The occupied dock the camera is looking along now, by heading.
  function current() {
    const h = heading(camera.position.clone().sub(controls.target));
    const diff = (k) => Math.abs(Math.atan2(Math.sin(h - frameAt(k).psi), Math.cos(h - frameAt(k).psi)));
    return occupiedSlots().sort((a, b) => diff(a) - diff(b))[0];
  }
  // dir +1 turns toward the dock on the left of the screen, -1 toward the right.
  function neighbour(dir) {
    const here = current();
    if (here === undefined || state.seats.size < 2) return undefined;
    for (let step = 1; step < SLOTS.length; step++) {
      const k = (here + dir * step + SLOTS.length) % SLOTS.length;
      if (state.seats.has(k)) return k;
    }
    return undefined;
  }
  function go(dir) {
    if (busy() || controls.flight || !state.on) return false;
    const k = neighbour(dir);
    if (k === undefined) return false;
    const t = state.seats.get(k);
    const eye = camera.position.clone().sub(controls.target);
    const pitch = Math.atan2(eye.z, Math.hypot(eye.x, eye.y));
    const c = centreOf(t);
    // Same distance and elevation. Only the heading and the point looked at change.
    controls.frame(new V3(c.x, c.y, controls.target.z), frameAt(k).psi, pitch, eye.length(), reduced.matches);
    invalidate();
    return true;
  }

  // --- small on-screen controls --------------------------------------------------
  const bar = document.createElement('div');
  bar.id = 'docks';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Docks');
  const arrow = (d) =>
    '<svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    d +
    '"/></svg>';
  bar.innerHTML =
    '<button id="dockLeft" type="button" title="Turn to the dock on the left" aria-label="Turn to the dock on the left" disabled>' +
    arrow('M12.5 4l-6 6 6 6') +
    '</button><button id="dockToggle" type="button" aria-pressed="false" title="Show floor docks" aria-label="Docks"><span class="bead" aria-hidden="true"></span></button>' +
    '<button id="dockRight" type="button" title="Turn to the dock on the right" aria-label="Turn to the dock on the right" disabled>' +
    arrow('M7.5 4l6 6-6 6') +
    '</button>';
  document.body.append(bar);
  const [left, toggle, right] = bar.children;
  left.onclick = () => go(1);
  right.onclick = () => go(-1);
  toggle.onclick = () => {
    if (busy()) return;
    if (state.on) disable();
    else enable();
    sync();
  };

  // Called every drawn frame. Cheap unless a seated tool's size changed.
  function sync() {
    toggle.setAttribute('aria-pressed', state.on);
    toggle.title = state.on ? 'Hide floor docks' : 'Show floor docks';
    for (const t of live()) {
      const b = t.seatButton;
      if (!b) continue;
      const can = state.on && t.dockable !== false && !t.api.wall && !t.api.find;
      b.hidden = !can;
      b.setAttribute('aria-pressed', t.seat !== undefined);
      b.title = (t.seat !== undefined ? 'Leave dock: ' : 'Seat in a dock: ') + t.name;
      b.setAttribute('aria-label', b.title);
    }
    if (state.seats.size && !busy()) {
      const now = allDims();
      let moved = [...now].some(([k, d]) => !same(state.dims.get(k), d));
      for (const [k, t] of state.seats) {
        const c = centreOf(t),
          p = frameAt(k).pos;
        if (Math.hypot(c.x - p.x, c.y - p.y) > 0.75) moved = true;
      }
      if (moved) layout();
    }
    left.disabled = !state.on || busy() || !!controls.flight || neighbour(1) === undefined;
    right.disabled = !state.on || busy() || !!controls.flight || neighbour(-1) === undefined;
  }

  function inspect() {
    const seated = (k) => {
      const t = state.seats.get(k);
      if (!t) return null;
      t.root.updateMatrixWorld(true);
      const f = footprint(t),
        c = centreOf(t);
      return { id: t.id, half: [f.radius(f.x), f.radius(f.y)], centre: [c.x, c.y], yaw: t.root.rotation.z };
    };
    return {
      on: state.on,
      yaw: state.yaw,
      radius: state.radius,
      sides: Math.round((2 * Math.PI) / STEP),
      slots: SLOTS.map((k) => {
        const { psi, pos } = frameAt(k);
        return { k, psi, pos: pos.toArray(), dims: state.dims.get(k) ?? DEFAULT, tool: seated(k) };
      }),
      here: current() ?? null,
      left: !left.disabled,
      right: !right.disabled,
    };
  }

  return { enable, disable, seat, release, toggleSeat, go, sync, inspect, available, emptyAt, get on() { return state.on; }, eligible, bar };
}
