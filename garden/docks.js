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
// Navigation is standing.js's: from the standing view an arrow turns you to the next dock.
// If the viewer has made the view their own, it keeps their distance and elevation.
// Tools do not move when it runs.
import * as THREE from 'three';
import { floor } from './room.js';
import { footprint } from './placement.js';
import { relative, place, union } from './stack.js';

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
  const state = { on: false, initialized: false, yaw: 0, anchor: new V3(), radius: 0, seats: new Map(), dims: new Map(), pads: new Map(), stacks: new Map() };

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
    const u = extent(t);
    return [Math.max(DEFAULT[0], u.width + 2 * MARGIN), Math.max(DEFAULT[1], u.depth + 2 * MARGIN)];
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
  // A longer ruler or a second picture made in Focus must not move
  // anyone on return. Resume normal layout on the next change in the
  // room (another size change or seating a tool).
  const held = new Map();

  // Place a tool: yaw to the dock's heading and its footprint's centre on the pad.
  // A stack moves as one: the base turns to the dock, the tools laid against it keep their places
  // beside it, and the middle of the whole stack goes on the pad.
  function settle(t, k) {
    const { psi, pos } = frameAt(k);
    t.root.rotation.z = psi;
    t.root.updateMatrixWorld(true);
    carry(t);
    const c = centreOf(t);
    for (const m of members(t)) {
      m.root.position.x += pos.x - c.x;
      m.root.position.y += pos.y - c.y;
      m.root.updateMatrixWorld(true);
    }
  }
  const members = (t) => [t, ...(state.stacks.get(t) ?? []).map((r) => r.t)];
  const poseOf = (t) => ({ x: t.root.position.x, y: t.root.position.y, yaw: t.root.rotation.z });
  function carry(base) {
    for (const r of state.stacks.get(base) ?? []) {
      const p = place(poseOf(base), r.rel);
      r.t.root.position.x = p.x;
      r.t.root.position.y = p.y;
      r.t.root.rotation.z = p.yaw;
      r.t.root.updateMatrixWorld(true);
    }
  }
  // The floor the whole stack covers, along the base's heading.
  function extent(t) {
    const all = members(t);
    for (const m of all) m.root.updateMatrixWorld(true);
    return union(all.map((m) => footprint(m)), t.root.rotation.z);
  }
  function centreOf(t) {
    if (!state.stacks.get(t)?.length) {
      t.root.updateMatrixWorld(true);
      return t.api.bounds().getCenter(new V3()).applyMatrix4(t.group.matrixWorld);
    }
    const c = extent(t).centre;
    return new V3(c.x, c.y, floor);
  }
  function layout() {
    held.clear();
    const dims = allDims();
    state.radius = Math.max(state.radius, solve(dims));
    for (const [k, t] of state.seats) settle(t, k);
    state.dims = allDims();
    paint();
    invalidate();
    env.widened?.();
  }

  // --- the pads -----------------------------------------------------------
  // Flush machined plates: a dark seam cut into the floor, a brushed aluminium
  // plate, a polished radius where the plate meets the seam, and an engraved
  // groove inside the edge the tool's front looks out of. No plinth: the top
  // of the plate is the floor.
  const SEAM = 0.14, RADIUS = 0.08, GROOVE = 0.11;
  const brushed = (() => {
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 64;
    const g = cv.getContext('2d');
    g.fillStyle = '#c4c6ca';
    g.fillRect(0, 0, cv.width, cv.height);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2600; i++) {
      const y = rnd() * cv.height, x = rnd() * cv.width, len = 40 + rnd() * 520;
      const v = 150 + Math.round(rnd() * 105);
      g.strokeStyle = `rgba(${v},${v},${v + 3},${0.05 + rnd() * 0.12})`;
      g.lineWidth = 0.6 + rnd() * 0.8;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + len, y + (rnd() - 0.5) * 0.6);
      g.stroke();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1 / 9, 1 / 0.6);
    tex.anisotropy = 8;
    return tex;
  })();
  // The layers of a plate lie a hair apart, in real height. A polygon offset grows as the view
  // gets shallower: from the standing view it drew the plate over a thin tray lying on it.
  const offset = (m, n) => Object.assign(m, { userData: { layer: n + 1 } });
  let hair = 0.004;
  function lift(distance) {
    // Depth is coarser from farther away, so the hair widens with the distance.
    const next = Math.max(0.0015, distance * 6e-5);
    if (Math.abs(next / hair - 1) < 0.05) return;
    hair = next;
    for (const g of root.children) for (const m of g.children) m.position.z = m.material.userData.layer * hair;
  }
  const contact = (m) => {
    const A = env.architecture;
    if (!A) return m;
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, A.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vDockW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvDockW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vDockW;\n' + A.contactChunk)
        .replace(
          '#include <aomap_fragment>',
          `{ float cs = contactShade(vDockW);
  reflectedLight.directDiffuse *= 1.0 - cs; reflectedLight.indirectDiffuse *= 1.0 - cs;
  reflectedLight.directSpecular *= 1.0 - cs * 0.8; reflectedLight.indirectSpecular *= 1.0 - cs * 0.8; }
#include <aomap_fragment>`,
        );
    };
    m.customProgramCacheKey = () => 'garden-dock-' + m.name;
    return m;
  };
  const seamMat = offset(new THREE.MeshBasicMaterial({ color: 0x3e3830 }), 1);
  const plate = contact(
    offset(
      new THREE.MeshPhysicalMaterial({
        name: 'plate',
        // Part diffuse, so the plate reads as aluminium from every angle
        // instead of mirroring whatever is dark in the studio environment.
        color: 0xd9dce0,
        map: brushed,
        metalness: 0.35,
        roughness: 0.42,
        anisotropy: 0.85,
        anisotropyRotation: 0,
        envMapIntensity: 1.4,
        clearcoat: 0.12,
        clearcoatRoughness: 0.3,
      }),
      2,
    ),
  );
  // The radiused edge catches more light than the brushed face.
  const radius = contact(offset(new THREE.MeshPhysicalMaterial({ name: 'radius', color: 0xf4f5f7, metalness: 0.45, roughness: 0.18, envMapIntensity: 1.6 }), 3));
  const groove = offset(new THREE.MeshBasicMaterial({ color: 0x55575c }), 4);
  const root = new THREE.Group();
  root.name = 'Docks';
  root.visible = false;
  root.userData.roomFixture = true;
  scene.add(root);
  for (const k of SLOTS) {
    const g = new THREE.Group();
    g.userData.k = k;
    root.add(g);
    state.pads.set(k, g);
  }
  function ring(w, d, r, inset) {
    const outer = rounded(w, d, r);
    outer.holes.push(rounded(w - 2 * inset, d - 2 * inset, Math.max(0.05, r - inset)));
    return outer;
  }
  function build(g, [w, d]) {
    for (const m of [...g.children]) {
      g.remove(m);
      m.geometry.dispose();
    }
    const r = Math.min(1.6, w / 6, d / 6);
    const pw = w - 2 * SEAM, pd = d - 2 * SEAM, pr = Math.max(0.1, r - SEAM);
    const gl = Math.min(w * 0.4, 9);
    const parts = [
      [new THREE.ShapeGeometry(ring(w, d, r, SEAM), 24), seamMat, 0, true],
      [new THREE.ShapeGeometry(rounded(pw, pd, pr), 24), plate, 0, true],
      [new THREE.ShapeGeometry(ring(pw, pd, pr, RADIUS), 24), radius, 0, true],
      // Which side the seated tool's front looks out of.
      [new THREE.ShapeGeometry(rounded(gl, GROOVE, GROOVE / 2), 8), groove, -d / 2 + SEAM + 0.62, false],
    ];
    for (const [geo, mat, y, shade] of parts) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(0, y, mat.userData.layer * hair);
      m.receiveShadow = shade;
      g.add(m);
    }
    g.userData.dims = [w, d];
  }
  function setFinish(name) {
    const dark = name === 'terrazzo';
    seamMat.color.set(dark ? 0x08080a : 0x8d877c);
    groove.color.set(dark ? 0x3a3b40 : 0x7d7f84);
    // Mostly diffuse on the pale stone, or the plate reads as a black mat lying on it.
    plate.metalness = dark ? 0.35 : 0.08;
    if (dark) plate.color.set(0xd9dce0);
    else plate.color.setRGB(1.42, 1.45, 1.5);
    invalidate();
  }
  // The ring steps aside for a wall you stand at (the Zooming Number Line): a plate in front of it is
  // the first thing the eye meets, and nothing on the wall can be docked.
  const aside = () => live().some((t) => t.out && t.api.wall);
  const shown = () => state.on && !state.focused && !aside();
  function paint() {
    root.visible = shown();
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
  function at(x, y) {
    if (!shown()) return undefined;
    const point = atFloor(x, y, floor + LIFT);
    if (!point || point.distanceTo(camera.position) >= camera.far) return undefined;
    return SLOTS.find((k) => {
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

  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const lookingAlong = () => heading(camera.position.clone().sub(controls.target));
  // The dock you are facing, whether or not anything sits on it.
  const facing = (h = lookingAlong()) => [...SLOTS].sort((a, b) => Math.abs(wrap(h - frameAt(a).psi)) - Math.abs(wrap(h - frameAt(b).psi)))[0];
  // The free dock that most nearly faces the viewer, so a tool never lands with its back turned.
  function bestFree(h = env.facing?.() ?? lookingAlong()) {
    // Of two equally near, the one on the viewer's right.
    const off = (k) => wrap(h - frameAt(k).psi) - 1e-6;
    return SLOTS.filter((k) => !state.seats.has(k)).sort((a, b) => Math.abs(off(a)) - Math.abs(off(b)))[0];
  }
  // With nothing seated yet, the ring comes to the tool instead of the tool crossing the room.
  function bring(t) {
    const c = centreOf(t);
    state.yaw = lookingAlong();
    state.anchor.set(c.x, c.y, floor);
    state.initialized = true;
  }
  function seat(t, requested) {
    if (!state.on || !eligible(t) || state.seats.has(t.seat)) return false;
    const k = requested ?? bestFree();
    if (!available(k)) return false;
    state.seats.set(k, t);
    t.seat = k;
    layout();
    return true;
  }
  // Releasing only forgets the seat. Nothing moves, and the neighbours keep their spacing.
  function release(t) {
    if (t?.seat === undefined) return;
    held.delete(t);
    if (t.stackedOn) {
      // A tool taken off a stack leaves the others where they are.
      const rest = (state.stacks.get(t.stackedOn) ?? []).filter((r) => r.t !== t);
      if (rest.length) state.stacks.set(t.stackedOn, rest);
      else state.stacks.delete(t.stackedOn);
      delete t.stackedOn;
    } else if (state.stacks.get(t)?.length) {
      // The base leaves: the next tool in the stack holds the seat, and nobody moves.
      const [next, ...rest] = state.stacks.get(t).map((r) => r.t);
      state.stacks.delete(t);
      delete next.stackedOn;
      state.seats.set(t.seat, next);
      if (rest.length) state.stacks.set(next, rest.map((m) => ({ t: m, rel: relative(poseOf(next), poseOf(m)) })));
      for (const m of rest) m.stackedOn = next;
    } else if (state.seats.get(t.seat) === t) state.seats.delete(t.seat);
    delete t.seat;
    if (!state.seats.size) state.radius = solve(new Map(SLOTS.map((k) => [k, DEFAULT])));
    state.dims = allDims();
    paint();
    invalidate();
  }
  // Lay `t` on the dock `on` already holds (Will, Dec 19: machines never stack; anchors.js leaves
  // them out, and the loose Zooming Number Line and Place Value Blocks too).
  function stack(t, on) {
    const base = on?.stackedOn ?? on;
    if (!state.on || base?.seat === undefined || state.seats.get(base.seat) !== base || t === base || !eligible(t)) return false;
    if (t.seat !== undefined) release(t);
    const list = state.stacks.get(base) ?? [];
    list.push({ t, rel: relative(poseOf(base), poseOf(t)) });
    state.stacks.set(base, list);
    t.seat = base.seat;
    t.stackedOn = base;
    layout();
    return true;
  }
  function toggleSeat(t) {
    if (t.seat !== undefined) release(t);
    else if (eligible(t)) {
      if (!state.seats.size) bring(t);
      if (!seat(t, state.seats.size ? undefined : 0)) env.notice?.('All eight docks are taken');
    }
  }

  // --- turning the shared camera -------------------------------------------------
  const occupiedSlots = () => SLOTS.filter((k) => state.seats.has(k));
  // The occupied dock the camera is looking along now, by heading.
  function current() {
    const h = lookingAlong();
    const diff = (k) => Math.abs(wrap(h - frameAt(k).psi));
    return occupiedSlots().sort((a, b) => diff(a) - diff(b))[0];
  }
  // dir +1 turns toward the dock on the left of the screen, -1 toward the right.
  function neighbour(dir) {
    const here = env.standingAt?.() ?? facing();
    // An empty ring turns one dock at a time. Otherwise skip the vacant docks.
    if (!state.seats.size) return (here + dir + SLOTS.length) % SLOTS.length;
    for (let step = 1; step < SLOTS.length; step++) {
      const k = (here + dir * step + SLOTS.length) % SLOTS.length;
      if (state.seats.has(k)) return k;
    }
    // The only tool out: turn back to it, unless you are already standing there.
    return env.standingAt?.() === here ? undefined : here;
  }
  function go(dir) {
    if (busy() || controls.flight || !state.on) return false;
    const k = neighbour(dir);
    if (k === undefined) return false;
    if (env.standingAt?.() !== null && env.standingAt) {
      env.stand(k);
      invalidate();
      return true;
    }
    const t = state.seats.get(k);
    const eye = camera.position.clone().sub(controls.target);
    const pitch = Math.atan2(eye.z, Math.hypot(eye.x, eye.y));
    const c = t ? centreOf(t) : frameAt(k).pos;
    // Same distance and elevation. Only the heading and the point looked at change.
    controls.frame(new V3(c.x, c.y, controls.target.z), frameAt(k).psi, pitch, eye.length(), reduced.matches);
    env.face?.(frameAt(k).psi);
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
    '</button><button id="dockToggle" type="button" aria-pressed="false" title="Show floor docks">Docks</button>' +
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
    root.visible = shown();
    if (state.focused) return;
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
      let moved = false;
      for (const [k, t] of state.seats) {
        if (held.get(t)?.equals(t.api.bounds())) continue;
        if (!same(state.dims.get(k), dimsFor(k))) moved = true;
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
      return { id: t.id, half: [f.radius(f.x), f.radius(f.y)], centre: [c.x, c.y], yaw: t.root.rotation.z, stack: (state.stacks.get(t) ?? []).map((r) => r.t.id) };
    };
    return {
      on: state.on,
      visible: root.visible,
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

  function setFocused(focused, returning) {
    if (returning) held.set(returning, returning.api.bounds().clone());
    state.focused = focused;
    root.visible = shown();
    bar.inert = focused;
  }
  // What the standing view has to keep on screen at this dock: its pad and whatever sits on it.
  function points(k) {
    const { pos, psi } = frameAt(k);
    const [w, d] = state.dims.get(k) ?? DEFAULT;
    const out = [];
    for (const u of [-w / 2, w / 2]) for (const v of [-d / 2, d / 2])
      out.push(new V3(pos.x + Math.cos(psi) * u - Math.sin(psi) * v, pos.y + Math.sin(psi) * u + Math.cos(psi) * v, floor));
    if (state.seats.has(k)) for (const t of members(state.seats.get(k))) {
      const box = t.api.bounds();
      // Measured at rest, not partway through its rise.
      const rise = floor - t.root.position.z;
      for (let i = 0; i < 8; i++) {
        const p = new V3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(t.group.matrixWorld);
        p.z += rise;
        out.push(p);
      }
    }
    return out;
  }
  // The pads as floor bodies, so a loose tool is placed beside the docks and not on them.
  const bodies = () => !state.on ? [] : SLOTS.map((k) => {
    const { c, x, y, hx, hy } = box(frameAt(k).pos, frameAt(k).psi, state.dims.get(k) ?? DEFAULT);
    return { centre: c.setZ(0), x, y, low: 0, high: 0, radius: (a) => Math.abs(a.dot(x)) * hx + Math.abs(a.dot(y)) * hy };
  });
  return { enable, disable, lift, points, bodies, bestFree, facing, slots: SLOTS, heading: (k) => frameAt(k).psi, seat, release, stack, toggleSeat, go, sync, inspect, available, at,
    occupant: (k) => state.seats.get(k), toolsAt: (k) => state.seats.has(k) ? members(state.seats.get(k)) : [], setFocused, setFinish, get on() { return state.on; }, eligible, bar };
}
