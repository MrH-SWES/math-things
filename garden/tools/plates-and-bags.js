// Garden-native Plates & Bags. Rebuilt from apps/plates-and-bags/index.html (the two meanings
// of division) as physical objects in the room. One counter is one unit cell wide:
// it is exactly as wide as a Volume Space cube (CUBE_EDGE) and sits on a UNIT pitch.
// Opaque materials throughout. Coordinates are local to group: X right, Y away, Z up.
import * as THREE from 'three';
import { CUBE_EDGE, UNIT } from '../units.js';
import { LIMITS, canPut, clampTo, containerCount, dealOne, fillOne, fresh, move, rebuild, summary, trayCount } from '../plates-bags-model.js';

export const GEOMETRY = {
  counterDiameter: CUBE_EDGE,
  counterHeight: 0.25,
  pitch: UNIT,
  trayColumns: 6,
  plateRadius: 1.8,
  platePitch: 4,
  plateColumns: 3,
  bagDepth: 1.5,
  bagPitch: 2,
  bagsPerColumn: 6,
};
const G = GEOMETRY;
const TOP = 0.12; // plates, bags and tray share one surface height

export function mount(ctx) {
  const { group, canvas, camera, on, requestRender } = ctx;
  const V3 = THREE.Vector3;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Meaning of division">
<button class="tool active" id="share" aria-pressed="true" aria-label="Share: fixed number of plates" title="Share: fixed number of plates"><span class="digits" aria-hidden="true">÷ plates</span></button>
<button class="tool" id="measure" aria-pressed="false" aria-label="Measure: fixed bag size" title="Measure: fixed bag size"><span class="digits" aria-hidden="true">÷ bags</span></button>
</div>
<div class="tools" role="group" aria-label="Counters">
<button class="tool" id="totalDown" aria-label="Fewer counters" title="Fewer counters"><span class="digits" aria-hidden="true">−</span></button>
<button class="tool" id="totalUp" aria-label="More counters" title="More counters"><span class="digits" aria-hidden="true">+</span></button>
<button class="tool" id="nDown" aria-label="Fewer plates" title="Fewer plates"><span class="digits" aria-hidden="true">−</span></button>
<button class="tool" id="nUp" aria-label="More plates" title="More plates"><span class="digits" aria-hidden="true">+</span></button>
<button class="tool" id="resetBtn" aria-label="Clear" title="Clear"><span class="digits" aria-hidden="true">↺</span></button>
</div>
</div>
<div class="sr-only" id="record" aria-live="polite"></div>`,
    ``,
  );
  const $ = (id) => ui.getElementById(id);
  let S = fresh('share', 12, 3);

  const mat = (color, rough = 0.55) => new THREE.MeshStandardMaterial({ color, roughness: rough });
  const M = { ones: mat('#DC143C', 0.35), plate: mat('#FBFAF7', 0.4), teal: mat('#0E8C80'), bag: mat('#F4F2EE', 0.6), well: mat('#DAD6CF', 0.8), orange: mat('#E8641E'), tray: mat('#D6D6D9', 0.7) };
  const fixed = new THREE.Group();
  group.add(fixed);
  const counterGeo = new THREE.CylinderGeometry(G.counterDiameter / 2, G.counterDiameter / 2, G.counterHeight, 40).rotateX(Math.PI / 2);
  let counters = new THREE.InstancedMesh(counterGeo, M.ones, LIMITS.total[1]);
  counters.castShadow = counters.receiveShadow = true;
  group.add(counters);

  // ── Layout: tray on the left, containers on the right ──
  const trayW = G.trayColumns * G.pitch,
    trayRows = Math.ceil(LIMITS.total[1] / G.trayColumns),
    trayH = trayRows * G.pitch;
  const originX = trayW + 1.2;
  const trayAt = (i) => new V3((i % G.trayColumns) + 0.5, trayH - (Math.floor(i / G.trayColumns) + 0.5) * G.pitch, TOP + G.counterHeight / 2);
  const plateAt = (i) => new V3(originX + G.plateRadius + (i % G.plateColumns) * G.platePitch, trayH - G.plateRadius - Math.floor(i / G.plateColumns) * G.platePitch, TOP);
  const bagLen = () => S.n * G.pitch + 0.4;
  const bagAt = (i) => new V3(originX + Math.floor(i / G.bagsPerColumn) * (bagLen() + 0.8), trayH - (i % G.bagsPerColumn) * G.bagPitch - G.bagDepth, TOP);
  // Where counter k of container i rests. Plates use a centre-and-ring pattern so
  // every counter lies inside the rim; bags use one well per counter, on the unit pitch.
  function slot(i, k) {
    if (S.mode === 'measure') {
      const b = bagAt(i);
      return new V3(b.x + 0.2 + (k + 0.5) * G.pitch, b.y + G.bagDepth / 2, TOP + G.counterHeight / 2);
    }
    const p = plateAt(i),
      layer = Math.floor(k / 7),
      j = k % 7;
    const a = ((j - 1) * Math.PI) / 3;
    return new V3(p.x + (j ? Math.cos(a) * G.pitch : 0), p.y + (j ? Math.sin(a) * G.pitch : 0), TOP + (layer + 0.5) * G.counterHeight);
  }

  function rebuildFixtures() {
    for (const c of [...fixed.children]) {
      fixed.remove(c);
      c.geometry?.dispose();
    }
    const add = (geo, m, x, y, z) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.castShadow = o.receiveShadow = true;
      fixed.add(o);
      return o;
    };
    add(new THREE.BoxGeometry(trayW + 0.4, trayH + 0.4, 0.08), M.tray, trayW / 2, trayH / 2, TOP - 0.06);
    const n = containerCount(S);
    for (let i = 0; i < n; i++) {
      if (S.mode === 'share') {
        const p = plateAt(i);
        add(new THREE.CylinderGeometry(G.plateRadius, G.plateRadius, TOP, 48).rotateX(Math.PI / 2), M.plate, p.x, p.y, TOP / 2);
        add(new THREE.TorusGeometry(G.plateRadius, 0.06, 8, 64), M.teal, p.x, p.y, TOP);
      } else {
        const b = bagAt(i);
        add(new THREE.BoxGeometry(bagLen(), G.bagDepth, TOP), M.bag, b.x + bagLen() / 2, b.y + G.bagDepth / 2, TOP / 2);
        add(new THREE.BoxGeometry(bagLen() + 0.12, 0.06, TOP + 0.04), M.teal, b.x + bagLen() / 2, b.y + G.bagDepth + 0.03, TOP / 2);
        for (let k = 0; k < S.n; k++) {
          const w = slot(i, k);
          add(new THREE.CylinderGeometry(G.counterDiameter / 2 + 0.05, G.counterDiameter / 2 + 0.05, 0.02, 32).rotateX(Math.PI / 2), M.well, w.x, w.y, TOP + 0.011);
        }
      }
    }
  }

  // Each counter has an identity so a dragged one keeps its place in the row.
  let items = []; // {where: -1 | container index, pos: V3}
  function settle() {
    items = [];
    const seen = new Array(S.holders.length).fill(0);
    S.holders.forEach((c, i) => {
      for (let k = 0; k < c; k++) items.push({ where: i, k: seen[i]++ });
    });
    for (let k = 0; k < trayCount(S); k++) items.push({ where: -1, k });
    items.forEach((it) => (it.pos = it.where < 0 ? trayAt(it.k) : slot(it.where, it.k)));
    paint();
  }
  const mtx = new THREE.Matrix4();
  function paint() {
    counters.count = items.length;
    items.forEach((it, i) => counters.setMatrixAt(i, mtx.makeTranslation(it.pos.x, it.pos.y, it.pos.z)));
    counters.instanceMatrix.needsUpdate = true;
    counters.computeBoundingSphere?.();
    const s = summary(S);
    $('record').textContent = s.text + (s.done ? '' : ` (${trayCount(S)} left)`);
    $('totalDown').title = $('totalDown').ariaLabel = 'Fewer counters';
    requestRender();
  }

  function rebuildAll() {
    rebuild(S);
    rebuildFixtures();
    settle();
  }
  function setMode(mode) {
    S = fresh(mode, S.total, mode === 'share' ? 3 : 4);
    $('share').classList.toggle('active', mode === 'share');
    $('measure').classList.toggle('active', mode === 'measure');
    $('share').setAttribute('aria-pressed', mode === 'share');
    $('measure').setAttribute('aria-pressed', mode === 'measure');
    const noun = mode === 'share' ? 'plates' : 'bag size';
    $('nDown').ariaLabel = $('nDown').title = 'Fewer ' + noun;
    $('nUp').ariaLabel = $('nUp').title = 'More ' + noun;
    rebuildAll();
  }
  const set = (patch) => {
    S = Object.assign(fresh(S.mode, S.total, S.n), patch);
    S.total = clampTo(S.total, LIMITS.total);
    S.n = clampTo(S.n, S.mode === 'share' ? LIMITS.groups : LIMITS.size);
    rebuildAll();
  };
  $('share').addEventListener('click', () => setMode('share'));
  $('measure').addEventListener('click', () => setMode('measure'));
  $('totalDown').addEventListener('click', () => set({ total: S.total - 1 }));
  $('totalUp').addEventListener('click', () => set({ total: S.total + 1 }));
  $('nDown').addEventListener('click', () => set({ n: S.n - 1 }));
  $('nUp').addEventListener('click', () => set({ n: S.n + 1 }));
  $('resetBtn').addEventListener('click', () => set({}));

  // ── Direct manipulation: pick a counter, carry it, drop it on a plate or a bag ──
  const caster = new THREE.Raycaster(),
    ndc = new THREE.Vector2(),
    plane = new THREE.Plane(new V3(0, 0, 1), -(TOP + 0.6));
  const aim = (x, y) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ctx.localRay(caster, ndc);
  };
  // A finger is wider than a counter. Accept a miss up to a quarter cell around the nearest centre.
  function pick(x, y) {
    aim(x, y);
    const [h] = ctx.hits(caster, [counters]);
    if (h?.instanceId != null) return h.instanceId;
    const p = caster.ray.intersectPlane(new THREE.Plane(new V3(0, 0, 1), -(TOP + G.counterHeight / 2)), new V3());
    if (!p) return -1;
    let best = -1,
      d = G.counterDiameter / 2 + 0.25;
    items.forEach((it, i) => {
      const e = Math.hypot(it.pos.x - p.x, it.pos.y - p.y);
      if (e < d) ((d = e), (best = i));
    });
    return best;
  }
  function dropTarget(p) {
    let best = -2,
      d = Infinity;
    for (let i = 0; i < S.holders.length; i++) {
      const c = S.mode === 'share' ? plateAt(i) : new V3(bagAt(i).x + bagLen() / 2, bagAt(i).y + G.bagDepth / 2, 0);
      const reach = S.mode === 'share' ? G.plateRadius + 0.2 : Math.max(bagLen() / 2, 0.8);
      const e = S.mode === 'share' ? Math.hypot(c.x - p.x, c.y - p.y) : Math.max(Math.abs(c.x - p.x) - bagLen() / 2 + G.pitch / 2, Math.abs(c.y - p.y) - G.bagDepth / 2 + G.pitch / 2, 0) + G.pitch / 2;
      if (e <= reach && e < d) ((d = e), (best = i));
    }
    if (best === -2 && p.x < trayW + 0.4) return -1;
    return best;
  }
  let held = null;
  on('pointerdown', (e) => {
    const i = pick(e.clientX, e.clientY);
    if (i >= 0) held = { i, origin: items[i].where, home: items[i].pos.clone(), id: e.pointerId };
  });
  on('pointermove', (e) => {
    if (!held || e.pointerId !== held.id) return;
    aim(e.clientX, e.clientY);
    const p = caster.ray.intersectPlane(plane, new V3());
    if (p) {
      items[held.i].pos.copy(p);
      paint();
    }
  });
  const finish = (e, cancel) => {
    if (!held || e.pointerId !== held.id) return;
    const h = held;
    held = null;
    const p = items[h.i].pos;
    const to = cancel ? h.origin : dropTarget(p);
    if (to !== -2 && to !== h.origin) move(S, h.origin, to);
    settle();
  };
  on('pointerup', (e) => finish(e, false));
  on('pointercancel', (e) => finish(e, true));
  // Tapping the tray deals one (sharing) or fills one (measuring), for a keyboard-free single tap.
  on('dblclick', () => {
    (S.mode === 'share' ? dealOne : fillOne)(S);
    settle();
  });

  setMode('share');
  const bounds = () => {
    const wide = S.mode === 'share' ? originX + G.plateColumns * G.platePitch - (G.platePitch - 2 * G.plateRadius) : originX + Math.ceil(containerCount(S) / G.bagsPerColumn) * (bagLen() + 0.8);
    return new THREE.Box3(new V3(-0.2, -0.2, -0.05), new V3(wide, trayH + 0.2, TOP + 2 * G.counterHeight + 1));
  };
  return {
    bounds,
    save: () => ({ mode: S.mode, total: S.total, n: S.n, holders: [...S.holders] }),
    unitMesh: () => counters,
    directTap: (x, y) => pick(x, y) >= 0,
    targets: () => ({ tray: trayAt(0), firstContainer: S.mode === 'share' ? plateAt(0) : slot(0, 0) }),
    leave() {},
    // Test and keyboard hooks: the same moves the pointer makes.
    model: () => S,
    items: () => items,
    deal() {
      (S.mode === 'share' ? dealOne : fillOne)(S);
      settle();
    },
    canPut: (i) => canPut(S, i),
  };
}
