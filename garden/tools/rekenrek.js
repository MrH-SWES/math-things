import { UNIT } from '../units.js';
// Adapted from apps/rekenrek/index.html @ d93c4eb. Coordinates are local to group.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const MAX_ROWS = 10; // the source's limit: ten rods, a hundred beads

export function mount(ctx) {
  const { group, canvas, on, requestRender } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Rows">
<button class="tool" id="addRowBtn" aria-label="Add row" title="Add row"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 8h20M2 15h11M18 12v8M14 16h8"/><circle cx="6" cy="8" r="2"/><circle cx="11" cy="8" r="2"/></svg></button>
<button class="tool" id="removeRowBtn" aria-label="Remove row" title="Remove row"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 8h20M2 15h11M14 16h8"/><circle cx="6" cy="8" r="2"/><circle cx="11" cy="8" r="2"/></svg></button>
</div>
<div class="tools" role="group" aria-label="Beads">
<button class="tool" id="resetBtn" aria-label="Reset all beads" title="Reset all beads"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 10a8 8 0 1 1 1 8M4 4v6h6"/></svg></button>
<button class="tool" id="shadeBtn" aria-label="Show shade" title="Show shade" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M13 4v16M16 9v6"/></svg></button>
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    '',
  );
  const V3 = THREE.Vector3;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── THE MATH ──
  // left[r] is how many of row r's ten beads are pushed to the left end. The beads are
  // always one contiguous group on each side, so a count is the whole state of a row.
  const state = { left: [0, 0], shade: { on: false, width: 5 } };
  const total = () => state.left.reduce((a, b) => a + b, 0);
  // The beads in a row move as a group. Touching bead b on the left side sends it and every
  // bead to its right, up to the gap, to the right end. Touching one on the right side
  // brings it and every bead to its left, up to the gap, to the left end.
  const sideOf = (r, b) => (b < state.left[r] ? 'left' : 'right');
  const afterTouch = (r, b) => (sideOf(r, b) === 'left' ? b : b + 1);
  const groupOf = (r, b) => {
    const n = state.left[r];
    return sideOf(r, b) === 'left' ? [b, n - 1] : [n, b]; // inclusive bead indices
  };

  // ── GEOMETRY ──
  // Every bead is a whole sphere of volume UNIT**3: radius cbrt(3/(4π))·UNIT, never squashed.
  // Beads sit one diameter plus a small clearance apart along the rod, and rods one diameter
  // plus clearance apart in the tray, so neither neighbours nor rows can touch.
  const SPHERE_LON = 64, SPHERE_LAT = 48;
  // Match the actual triangulated bead volume. Sum frusta between latitude rings.
  let unitMeshVolume = 0;
  const ringAreaFactor = (SPHERE_LON / 2) * Math.sin(2 * Math.PI / SPHERE_LON);
  for (let i = 0; i < SPHERE_LAT; i++) {
    const a = Math.PI * i / SPHERE_LAT, b = Math.PI * (i + 1) / SPHERE_LAT;
    const r1 = Math.sin(a), r2 = Math.sin(b);
    unitMeshVolume += ringAreaFactor * (Math.cos(a) - Math.cos(b)) * (r1*r1 + r1*r2 + r2*r2) / 3;
  }
  const R = UNIT / Math.cbrt(unitMeshVolume);
  const BEAD_PITCH = 2 * R + 0.04,
    PITCH = 2 * R + 0.3,
    L = 14 * BEAD_PITCH, // ten beads and a four-bead gap
    ROD_Z = R + 0.02,
    SHADE_H = ROD_Z + R + 0.1,
    SLAB = 0.3,
    EDGE = 0.8; // tray margin beyond the rod ends
  const GAP = L - 10 * BEAD_PITCH;
  const slotX = (i, n) => (i + 0.5) * BEAD_PITCH + (i < n ? 0 : GAP);
  const rowY = (r) => -r * PITCH;
  const TRAY_PAD = R + 0.2;
  const trackY = () => [TRAY_PAD, -(state.left.length - 1) * PITCH - TRAY_PAD]; // tray top and bottom edges
  const rowOf = (y) => Math.round(-y / PITCH);

  const trayMat = new THREE.MeshStandardMaterial({ color: 0xa3a7b0, roughness: 0.55, metalness: 0.2 });
  const rodMat = new THREE.MeshStandardMaterial({ color: 0x6e7078, roughness: 0.35, metalness: 0.7 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x5c5c60, roughness: 0.5, metalness: 0.5 });
  const beadMat = {
    red: new THREE.MeshPhysicalMaterial({ color: 0xdc143c, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.15 }),
    white: new THREE.MeshPhysicalMaterial({ color: 0xf5f5f7, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.15 }),
  };
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0xe5e5ea, roughness: 0.6 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x8e8e93, roughness: 0.7 });
  const beadGeo = new THREE.SphereGeometry(R, SPHERE_LON, SPHERE_LAT);
  const rodGeo = new THREE.CylinderGeometry(0.06, 0.06, L + 0.5, 16).rotateZ(Math.PI / 2);
  const capGeo = new RoundedBoxGeometry(0.3, 2 * R * 0.7, ROD_Z * 2, 2, 0.06);
  const shadeGeo = new RoundedBoxGeometry(1, 1, 1, 3, 0.12);
  const gripGeo = new THREE.BoxGeometry(0.08, 2 * R * 0.8, 0.04);

  const tray = new THREE.Mesh(new THREE.BufferGeometry(), trayMat);
  tray.castShadow = tray.receiveShadow = true;
  group.add(tray);
  const rowsGroup = new THREE.Group();
  group.add(rowsGroup);
  const rowParts = []; // per row: { holder, beads[] }
  const shade = new THREE.Mesh(shadeGeo, shadeMat);
  shade.castShadow = shade.receiveShadow = true;
  const grip = new THREE.Mesh(gripGeo, gripMat);
  group.add(shade, grip);

  function buildTray() {
    const [top, bottom] = trackY();
    tray.geometry.dispose();
    tray.geometry = new RoundedBoxGeometry(L + 2 * EDGE, top - bottom, SLAB, 3, 0.16);
    tray.position.set(L / 2, (top + bottom) / 2, -SLAB / 2);
  }
  function buildRow(r) {
    const holder = new THREE.Group();
    holder.position.y = rowY(r);
    const rod = new THREE.Mesh(rodGeo, rodMat);
    rod.position.set(L / 2, 0, ROD_Z);
    rod.castShadow = true;
    holder.add(rod);
    for (const x of [-0.25, L + 0.25]) {
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(x, 0, ROD_Z);
      cap.castShadow = true;
      holder.add(cap);
    }
    // Rows 6 to 10 swap the colours: five red then five white, or five white then five red.
    const beads = [];
    for (let i = 0; i < 10; i++) {
      const red = r < 5 ? i < 5 : i >= 5;
      const m = new THREE.Mesh(beadGeo, red ? beadMat.red : beadMat.white);
      m.castShadow = m.receiveShadow = true;
      m.userData.x = slotX(i, state.left[r]);
      m.position.set(m.userData.x, 0, ROD_Z);
      holder.add(m);
      beads.push(m);
    }
    rowsGroup.add(holder);
    rowParts[r] = { holder, beads };
  }
  function dropRow(r) {
    const { holder } = rowParts[r];
    rowsGroup.remove(holder);
    rowParts.length = r;
  }
  const shadeEdge = () => L + 0.4 - state.shade.width;
  function placeShade() {
    shade.visible = grip.visible = state.shade.on;
    const [, bottom] = trackY();
    const top = R + 0.1,
      b = bottom + 0.2;
    const w = state.shade.width;
    shade.scale.set(w, top - b, SHADE_H);
    shade.position.set(shadeEdge() + w / 2, (top + b) / 2, SHADE_H / 2 + 0.01);
    grip.position.set(shadeEdge() + 0.35, (top + b) / 2, SHADE_H + 0.02);
  }
  state.left.forEach((_, r) => buildRow(r));
  buildTray();
  placeShade();

  // ── MOTION ──
  // Beads ease to where the model says they belong. A bead held by a finger follows it exactly.
  const hold = new Map(); // bead mesh → x while dragged
  function tick(now, dt = 0.016) {
    let moving = false,
      moved = false;
    const k = 1 - Math.exp(-dt * 18);
    rowParts.forEach(({ beads }, r) =>
      beads.forEach((m, i) => {
        const held = hold.has(m);
        const goal = held ? hold.get(m) : slotX(i, state.left[r]);
        let x = m.userData.x;
        if (REDUCED || held || Math.abs(goal - x) < 0.002) x = goal;
        else (x += (goal - x) * k), (moving = true);
        if (x !== m.userData.x) {
          m.userData.x = x;
          m.position.x = x;
          moved = true;
        }
      }),
    );
    return moving || moved;
  }

  // ── CONTROLS ──
  const live = ui.getElementById('live');
  function refresh(say) {
    const n = state.left.length;
    ui.getElementById('addRowBtn').disabled = n >= MAX_ROWS;
    ui.getElementById('removeRowBtn').disabled = n <= 1;
    const sb = ui.getElementById('shadeBtn');
    sb.classList.toggle('active', state.shade.on);
    sb.setAttribute('aria-pressed', String(state.shade.on));
    const label = state.shade.on ? 'Hide shade' : 'Show shade';
    sb.setAttribute('aria-label', label);
    sb.title = label;
    if (say) live.textContent = say;
    placeShade();
    requestRender();
  }
  function addRow() {
    if (state.left.length >= MAX_ROWS) return;
    state.left.push(0);
    buildRow(state.left.length - 1);
    buildTray();
    refresh(`${state.left.length} rows`);
  }
  function removeRow() {
    if (state.left.length <= 1) return;
    release();
    dropRow(state.left.length - 1);
    state.left.pop();
    buildTray();
    refresh(`${state.left.length} rows, ${total()} on the left`);
  }
  function resetAll() {
    state.left = state.left.map(() => 0);
    refresh('All beads on the right');
  }
  function toggleShade() {
    state.shade.on = !state.shade.on;
    refresh(state.shade.on ? 'Shade on' : 'Shade off');
  }
  function commit(r, left) {
    state.left[r] = left;
    refresh(`Row ${r + 1}: ${left} on the left. ${total()} in all on the left`);
  }
  ui.getElementById('addRowBtn').addEventListener('click', addRow);
  ui.getElementById('removeRowBtn').addEventListener('click', removeRow);
  ui.getElementById('resetBtn').addEventListener('click', resetAll);
  ui.getElementById('shadeBtn').addEventListener('click', toggleShade);

  // ── TOUCHING THE BEADS AND THE SHADE ──
  const caster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const beadPlane = new THREE.Plane(new V3(0, 0, 1), -ROD_Z);
  const shadePlane = new THREE.Plane(new V3(0, 0, 1), -SHADE_H);
  function rayAt(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ctx.localRay(caster, ndc);
    return caster.ray;
  }
  const shadeBox = new THREE.Box3();
  const sphere = new THREE.Sphere(new V3(), R),
    tmp = new V3();
  // What is under a screen point: the shade (when it is on), a bead, or nothing.
  function pick(cx, cy) {
    const ray = rayAt(cx, cy);
    if (state.shade.on) {
      shadeBox.min.copy(shade.position).addScaledVector(shade.scale, -0.5);
      shadeBox.max.copy(shade.position).addScaledVector(shade.scale, 0.5);
      if (ray.intersectsBox(shadeBox)) {
        const p = ray.intersectPlane(shadePlane, new V3());
        return { kind: 'shade', x: p ? p.x : shadeEdge() };
      }
    }
    const p = ray.intersectPlane(beadPlane, new V3());
    if (!p) return null;
    const r = rowOf(p.y);
    if (r < 0 || r >= state.left.length) return null;
    // The bead is a real sphere: hit it where the ray meets it, nearest first.
    let best = -1,
      bestT = Infinity;
    rowParts[r].beads.forEach((m, i) => {
      if (state.shade.on && m.userData.x > shadeEdge()) return; // under the shade
      sphere.center.set(m.userData.x, rowY(r), ROD_Z);
      const hit = ray.intersectSphere(sphere, tmp);
      const t = hit ? hit.distanceTo(ray.origin) : Infinity;
      if (t < bestT) (bestT = t), (best = i);
    });
    return best < 0 ? null : { kind: 'bead', r, b: best, x: p.x };
  }

  let hand = null;
  function release() {
    hold.clear();
    hand = null;
  }
  function setHeld(h, d) {
    hold.clear();
    const [a, z] = groupOf(h.r, h.b);
    const shift = h.side === 'left' ? d : -d;
    for (let i = a; i <= z; i++) hold.set(rowParts[h.r].beads[i], slotX(i, state.left[h.r]) + shift);
  }
  on('pointerdown', (e) => {
    if (hand) return release();
    const hit = pick(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.kind === 'shade') hand = { kind: 'shade', id: e.pointerId, grab: hit.x - shadeEdge() };
    else hand = { kind: 'bead', id: e.pointerId, r: hit.r, b: hit.b, side: sideOf(hit.r, hit.b), x0: hit.x, d: 0, cx: e.clientX, cy: e.clientY, moved: false };
    requestRender();
  });
  on('pointermove', (e) => {
    if (e.pointerType === 'mouse' && !hand) canvas.style.cursor = pick(e.clientX, e.clientY) ? 'pointer' : 'grab';
    if (!hand || e.pointerId !== hand.id) return;
    if (hand.kind === 'shade') {
      const ray = rayAt(e.clientX, e.clientY);
      const p = ray.intersectPlane(shadePlane, new V3());
      if (!p) return;
      state.shade.width = clamp(L + 0.4 - (p.x - hand.grab), 0.75, L + 0.8);
      placeShade();
      requestRender();
      return;
    }
    if (!hand.moved && Math.hypot(e.clientX - hand.cx, e.clientY - hand.cy) < 8) return;
    hand.moved = true;
    const p = rayAt(e.clientX, e.clientY).intersectPlane(beadPlane, new V3());
    if (!p) return;
    // Moving a left-hand bead to the right carries the group with it, and the other way round.
    const dx = p.x - hand.x0;
    hand.d = clamp(hand.side === 'left' ? dx : -dx, 0, GAP);
    setHeld(hand, hand.d);
    requestRender();
  });
  on('pointerup', (e) => {
    const h = hand;
    if (!h || e.pointerId !== h.id) return;
    release();
    if (h.kind === 'bead') {
      // A tap always moves the group. A drag moves it once it has gone far enough to mean it.
      if (!h.moved || h.d >= Math.min(0.5, GAP / 2)) commit(h.r, afterTouch(h.r, h.b));
    }
    requestRender();
  });
  on('pointercancel', () => {
    release();
    requestRender();
  });

  refresh();

  return {
    bounds() {
      const [top, bottom] = trackY();
      return new THREE.Box3(new V3(-EDGE, bottom, -SLAB), new V3(L + EDGE, top, SHADE_H + 0.1));
    },
    directTap: (x, y) => !!pick(x, y),
    save: () => ({ rows: state.left.length, left: state.left.slice(), total: total(), shade: { ...state.shade } }),
    targets() {
      const out = {};
      rowParts.forEach(({ beads }, r) => beads.forEach((m, i) => (out[r + '.' + i] = new V3(m.userData.x, rowY(r), ROD_Z))));
      if (state.shade.on) out.shade = new V3(shadeEdge() + 0.35, shade.position.y, SHADE_H);
      return out;
    },
    tick,
    leave() {
      canvas.style.cursor = '';
    },
  };
}
