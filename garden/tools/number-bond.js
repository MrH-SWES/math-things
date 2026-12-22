// Adapted from apps/number-bond/index.html ("Make 10") @ d93c4eb. Native Garden module.
// Coordinates are local to ctx.group: x across, y away from the viewer, z up. One counter is one unit,
// the same enamel counter as Plates & Bags, on a one-unit pitch.
//
// The teaching move: part, part, whole. Two part dishes hang from the whole on bond bars.
// Tap a part to put a counter in it (red on the left, silver on the right); tap a counter, or
// drag it out, to take it away. The whole always holds both parts together, reds first,
// in rows of five, over a faint 10 that the counters cover as the whole fills. When the
// whole is 10 the record a + b = 10 turns green. At most 15 counters in all; past that a part
// says "uh uh".
//
// The bond is symmetric about x = 0, the middle of the whole, so it stacks as a pivot (anchors.js).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CUBE_EDGE } from '../units.js';

export const TARGET = 10;
export const CAP = 15; // as in the original, to keep the dishes from overcrowding
const CH = 0.22; // counter thickness, as Plates & Bags
const CR = CUBE_EDGE / 2; // counter radius, as Plates & Bags; counters sit on a one-unit pitch
const RED = 0xdc143c;
const INK = 0x1d1d1f; // the whole's rim, as the original's dark whole circle
const BOND = 0xd1d1d6; // part rims and bond bars, as the original's --bond-line
const R_W = 3.6, // whole dish: room for 15 in rows of five
  R_P = 3.15; // part dish: the same rows of five, a little smaller
const WHOLE = new THREE.Vector3(0, 6.3, 0);
const PART = [new THREE.Vector3(-4.5, -0.8, 0), new THREE.Vector3(4.5, -0.8, 0)];
const FLOOR = 0.05; // dish floor height

export function mount(ctx) {
  const { group, on, requestRender, MAX_ANISO } = ctx;
  const V3 = THREE.Vector3;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const buzz = (n) => {
    try {
      if (!reduced() && navigator.vibrate) navigator.vibrate(n);
    } catch (_) {}
  };

  // ── CONTROLS ── the buttons go to the room's top-left panel; the record stays beside the tool
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Steps">
<button class="tool" id="bR" aria-label="Clear the desk" title="Clear the desk"><svg viewBox="0 0 24 24"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M18 2.5v4.6h-4.6"/></svg></button>
</div>
<div class="tools" role="group" aria-label="View">
<button class="tool" id="bRec" aria-pressed="true" aria-label="Number record" title="Number record"><span class="nbdig" aria-hidden="true">123</span></button>
</div>
</div>
<div class="record nb" id="record"><div class="nb-eq" id="eq"><span id="vA">0</span><span class="op">+</span><span id="vB">0</span><span class="op">=</span><span id="vW">0</span></div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    `.tools svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.nbdig { font-weight: 800; font-size: 12px; }
.record.nb { display: flex; justify-content: center; transition: opacity 0.25s; }
.record.nb.off { opacity: 0; pointer-events: none; }
.nb-eq { display: flex; align-items: center; white-space: nowrap; font-weight: 900; font-size: clamp(34px, 4.6vw, 54px); letter-spacing: -0.035em; line-height: 1.05; color: #1d1d1f; transition: color 0.3s, transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1); }
.nb-eq span { font-variant-numeric: tabular-nums; }
.nb-eq.solved { color: #34c759; transform: scale(1.1); }
.op { color: #66666c; font-weight: 400; margin: 0 0.25em; }
.nb-eq.solved .op { color: #66666c; }
@media (prefers-reduced-motion: reduce) { .nb-eq { transition: none; } .nb-eq.solved { transform: none; } }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let recordOn = true;

  // ── MATERIALS ──
  const enamel = (color) =>
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12 });
  const redMat = enamel(RED);
  // The original's second part is a silver bead: brushed and bright, not dark chrome.
  const silverMat = new THREE.MeshPhysicalMaterial({ color: 0xe8e8ec, metalness: 0.18, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
  const inkMat = enamel(INK);
  const bondMat = enamel(BOND);
  const ceramicMat = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, color: 0xfbfaf7, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1 });
  const porcelain = new THREE.MeshStandardMaterial({ color: 0xf6f6f5, roughness: 0.53 });
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const mesh = (geo, mat, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  };
  const lathe = (pts, seg = 64) =>
    new THREE.LatheGeometry(
      pts.map(([r, h]) => new THREE.Vector2(r, h)),
      seg,
    ).rotateX(Math.PI / 2);
  function canvasTex(w, h, draw) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = MAX_ANISO;
    return t;
  }

  // ── THE DESK ── a porcelain mat, two bond bars, the whole and two parts
  const extent = { x0: -8.3, x1: 8.3, y0: -5.2, y1: WHOLE.y + R_W + 0.6 };
  const base = mesh(new RoundedBoxGeometry(extent.x1 - extent.x0, extent.y1 - extent.y0, 0.14, 3, 0.05), porcelain, false);
  base.position.set((extent.x0 + extent.x1) / 2, (extent.y0 + extent.y1) / 2, -0.07);
  group.add(base);

  // Each bar spans only the gap from the whole's rim to a part's rim.
  for (const p of PART) {
    const dir = new V3().subVectors(p, WHOLE).normalize();
    const a = WHOLE.clone().addScaledVector(dir, R_W + 0.02),
      e = p.clone().addScaledVector(dir, -(R_P + 0.02));
    const bar = mesh(new RoundedBoxGeometry(0.24, a.distanceTo(e), 0.1, 2, 0.05), bondMat);
    bar.position.copy(a).add(e).multiplyScalar(0.5).setZ(0.05);
    bar.rotation.z = Math.atan2(dir.y, dir.x) - Math.PI / 2;
    group.add(bar);
  }

  function dish(R, rimMat, rimTube) {
    const g = new THREE.Group();
    const body = mesh(
      lathe([
        [0, FLOOR],
        [R - 0.42, FLOOR],
        [R - 0.2, 0.09],
        [R - 0.06, 0.2],
        [R + 0.04, 0.22],
        [R + 0.1, 0.14],
        [R - 0.02, 0.0],
      ]),
      ceramicMat,
    );
    const rim = mesh(new THREE.TorusGeometry(R - 0.01, rimTube, 10, 96), rimMat);
    rim.position.z = 0.2;
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.12, R + 0.12, 0.34, 40).rotateX(Math.PI / 2), hitMat);
    hit.position.z = 0.17;
    g.add(body, rim, hit);
    g.userData = { hit, shake: 0 };
    return g;
  }
  const whole = dish(R_W, inkMat, 0.075);
  whole.position.copy(WHOLE);
  // The faint 10 on the floor of the whole, as in the original. Counters cover it as it fills.
  const ghost = new THREE.Mesh(
    new THREE.CircleGeometry(R_W - 0.45, 64),
    new THREE.MeshStandardMaterial({
      transparent: true,
      depthWrite: false,
      roughness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      map: canvasTex(512, 512, (g, w, h) => {
        g.fillStyle = 'rgba(0,0,0,0.075)';
        g.font = '900 300px Lexend, system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(TARGET), w / 2, h / 2 + 18);
      }),
    }),
  );
  ghost.position.z = FLOOR + 0.002;
  ghost.receiveShadow = true;
  whole.add(ghost);
  const parts = PART.map((p) => {
    const d = dish(R_P, bondMat, 0.06);
    d.position.copy(p);
    return d;
  });
  group.add(whole, ...parts);

  // Count badges: a dark pill under each dish, tipped toward the viewer.
  const badgeGeo = new RoundedBoxGeometry(1.0, 0.62, 0.14, 3, 0.07);
  const ink = enamel(INK);
  const badgeFaces = new Map();
  function badgeFace(n) {
    if (!badgeFaces.has(n))
      badgeFaces.set(
        n,
        new THREE.MeshPhysicalMaterial({
          roughness: 0.4,
          clearcoat: 1,
          clearcoatRoughness: 0.12,
          map: canvasTex(200, 124, (g, w, h) => {
            g.fillStyle = '#1D1D1F';
            g.fillRect(0, 0, w, h);
            g.fillStyle = '#fff';
            g.font = '800 84px Lexend, system-ui, sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText(String(n), w / 2, h / 2 + 6);
          }),
        }),
      );
    return badgeFaces.get(n);
  }
  function badge(at, R) {
    const m = mesh(badgeGeo, [ink, ink, ink, ink, badgeFace(0), ink]);
    m.position.set(at.x, at.y - R - 0.18, 0.32);
    m.rotation.x = 0.55;
    m.userData.n = 0;
    group.add(m);
    return m;
  }
  const badges = [badge(PART[0], R_P), badge(PART[1], R_P), badge(WHOLE, R_W)];
  const setBadge = (m, n) => {
    m.userData.n = n;
    m.material = [ink, ink, ink, ink, badgeFace(n), ink];
  };

  // ── COUNTERS ── each one pops in, travels when the rows reflow, and pops out when taken
  const counterGeo = lathe([
    [0, 0],
    [CR - 0.05, 0],
    [CR, 0.04],
    [CR, CH - 0.04],
    [CR - 0.05, CH],
    [0, CH],
  ]);
  function makeCounter(mat, at) {
    const g = new THREE.Group();
    const body = mesh(counterGeo, mat);
    g.add(body);
    g.position.copy(at);
    g.scale.setScalar(reduced() ? 1 : 0.001);
    g.userData = { body, from: at.clone(), to: at.clone(), t0: 0, dur: 0, s: reduced() ? 1 : 0.001, sTo: 1, born: performance.now() };
    group.add(g);
    return g;
  }
  // Rows of five, left-aligned like a five-frame, centred on the dish.
  function slot(center, j, n) {
    const rows = Math.max(1, Math.ceil(n / 5)),
      r = Math.floor(j / 5),
      c = j % 5;
    return new V3(center.x + c - 2, center.y + (rows - 1) / 2 - r, FLOOR);
  }
  function travel(c, to) {
    const u = c.userData;
    if (u.to.distanceTo(to) < 1e-4) return;
    u.from.copy(c.position);
    u.to.copy(to);
    u.t0 = performance.now();
    u.dur = reduced() ? 0 : 0.34;
    if (!u.dur) c.position.copy(to);
  }

  // ── STATE ── the parts are the model; the whole is always both parts together
  const P = [[], []]; // counters in each part, in the order they went in
  const W = [[], []]; // the whole's reds and silvers
  const dying = [];
  let order = []; // which part each counter went into, for Backspace
  const mats = [redMat, silverMat];
  const total = () => P[0].length + P[1].length;

  function layout() {
    P.forEach((list, s) => list.forEach((c, j) => travel(c, slot(PART[s], j, list.length))));
    const all = [...W[0], ...W[1]];
    all.forEach((c, j) => travel(c, slot(WHOLE, j, all.length)));
    setBadge(badges[0], P[0].length);
    setBadge(badges[1], P[1].length);
    setBadge(badges[2], total());
    record();
    requestRender();
  }
  let wasSolved = false;
  function record() {
    const a = P[0].length,
      b = P[1].length,
      w = a + b;
    $('vA').textContent = a;
    $('vB').textContent = b;
    $('vW').textContent = w;
    const solved = w === TARGET;
    $('eq').classList.toggle('solved', solved);
    if (solved && !wasSolved) {
      buzz([10, 40, 16]);
      live.textContent = `${a} and ${b} make ${TARGET}.`;
    }
    wasSolved = solved;
  }

  function add(s) {
    if (total() >= CAP) {
      parts[s].userData.shake = performance.now(); // "uh uh": the desk is full
      buzz([4, 30, 4]);
      requestRender();
      return false;
    }
    const n = P[s].length + 1;
    P[s].push(makeCounter(mats[s], slot(PART[s], n - 1, n)));
    // its twin in the whole appears where it belongs: reds first, then silvers
    const j = s === 0 ? W[0].length : W[0].length + W[1].length;
    W[s].push(makeCounter(mats[s], slot(WHOLE, j, total())));
    order.push(s);
    buzz(6);
    layout();
    return true;
  }
  function retire(c) {
    c.userData.sTo = 0;
    if (reduced()) c.userData.s = 0;
    dying.push(c);
  }
  function take(s, i) {
    const [c] = P[s].splice(i, 1);
    if (!c) return;
    retire(c);
    retire(W[s].pop());
    const k = order.lastIndexOf(s);
    if (k >= 0) order.splice(k, 1);
    buzz(6);
    layout();
  }
  function clear() {
    for (const s of [0, 1]) {
      P[s].forEach(retire);
      W[s].forEach(retire);
      P[s] = [];
      W[s] = [];
    }
    order = [];
    layout();
  }

  // ── BUTTONS AND KEYS ──
  $('bR').onclick = clear;
  $('bRec').onclick = () => {
    recordOn = !recordOn;
    $('bRec').setAttribute('aria-pressed', recordOn);
    $('record').classList.toggle('off', !recordOn);
  };
  on('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft') add(0);
    else if (k === 'ArrowRight') add(1);
    else if (k === 'Backspace' && order.length) {
      const s = order[order.length - 1];
      take(s, P[s].length - 1);
    } else return;
    e.preventDefault();
  });

  // ── POINTER ── the Garden hands this tool every pointer that starts on it
  const caster = new THREE.Raycaster();
  const ndc = (e) => ({ x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 });
  function at(e, z) {
    ctx.localRay(caster, ndc(e));
    return caster.ray.intersectPlane(new THREE.Plane(new V3(0, 0, 1), -z), new V3());
  }
  function pick(e) {
    ctx.localRay(caster, ndc(e));
    const bodies = [...P[0], ...P[1]].map((c) => c.userData.body);
    const hit = ctx.hits(caster, bodies)[0];
    if (hit) {
      for (const s of [0, 1]) {
        const i = P[s].findIndex((c) => c.userData.body === hit.object);
        if (i >= 0) return { s, i };
      }
    }
    const d = ctx.hits(caster, parts.map((p) => p.userData.hit))[0];
    if (d) return { part: parts.findIndex((p) => p.userData.hit === d.object) };
    return {};
  }
  const inDish = (p, s) => p && Math.hypot(p.x - PART[s].x, p.y - PART[s].y) < R_P + 0.2;
  let drag = null;
  on('pointerdown', (e) => {
    drag = { ...pick(e), id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false };
  });
  on('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || drag.i === undefined) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
    drag.moved = true;
    const p = at(e, 0.9);
    const c = P[drag.s][drag.i];
    if (!p || !c) return;
    c.position.set(p.x, p.y, 0.9);
    c.userData.to.copy(c.position);
    c.userData.dur = 0;
    requestRender();
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (e.type === 'pointercancel') return layout();
    if (d.i !== undefined) {
      if (!d.moved) return take(d.s, d.i); // a tap on a counter takes it away
      if (inDish(at(e, 0.3), d.s)) return layout(); // put back where it was
      return take(d.s, d.i); // dragged out of its part: gone, and its twin leaves the whole
    }
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 8) return;
    if (d.part !== undefined) add(d.part);
  };
  on('pointerup', end);
  on('pointercancel', end);

  layout();

  // ── MOTION ──
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const spring = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2); // easeOutBack
  function tick(now, dt) {
    let busy = false;
    const all = [...P[0], ...P[1], ...W[0], ...W[1], ...dying];
    for (const c of all) {
      const u = c.userData;
      if (u.dur) {
        const t = Math.min(1, (now - u.t0) / (u.dur * 1000));
        c.position.lerpVectors(u.from, u.to, ease(t));
        if (t >= 1) {
          u.dur = 0;
          c.position.copy(u.to);
        }
        busy = true;
      }
      if (u.sTo === 1 && u.s < 1) {
        const t = Math.min(1, (now - u.born) / 300);
        u.s = reduced() ? 1 : Math.max(0.001, spring(t));
        if (t >= 1) u.s = 1;
        busy = true;
      } else if (u.sTo === 0) {
        u.s = reduced() ? 0 : u.s - dt * 6;
        busy = true;
      }
      c.scale.setScalar(Math.max(0.001, u.s));
    }
    for (let k = dying.length - 1; k >= 0; k--)
      if (dying[k].userData.s <= 0) {
        group.remove(dying[k]);
        dying.splice(k, 1);
      }
    for (const p of parts) {
      const u = p.userData;
      let x = 0;
      if (u.shake) {
        const t = (now - u.shake) / 400;
        x = t < 1 && !reduced() ? Math.sin(t * Math.PI * 4) * 0.12 * (1 - t) : 0;
        if (t >= 1) u.shake = 0;
        busy = true;
      }
      p.position.x = PART[parts.indexOf(p)].x + x;
    }
    return busy;
  }

  return {
    bounds: () => new THREE.Box3(new V3(extent.x0, extent.y0, -0.14), new V3(extent.x1, extent.y1, 1.0)),
    // The middle of the whole, on the bond's line of symmetry.
    pivot: () => new V3(0, 0, 0),
    save: () => ({
      a: P[0].length,
      b: P[1].length,
      whole: total(),
      solved: total() === TARGET,
      order: [...order],
      record: recordOn,
      badges: badges.map((m) => m.userData.n),
    }),
    targets: () => {
      const t = {
        whole: WHOLE.clone().setZ(0.1),
        partA: PART[0].clone().setY(PART[0].y - R_P + 0.6).setZ(0.1),
        partB: PART[1].clone().setY(PART[1].y - R_P + 0.6).setZ(0.1),
        // a clear spot on the desk outside every dish, to drag a counter out to
        off: new V3(0, extent.y0 + 0.6, 0.1),
      };
      P[0].forEach((c, i) => (t['a' + i] = c.userData.to.clone().setZ(FLOOR + CH)));
      P[1].forEach((c, i) => (t['b' + i] = c.userData.to.clone().setZ(FLOOR + CH)));
      [...W[0], ...W[1]].forEach((c, i) => (t['w' + i] = c.userData.to.clone().setZ(FLOOR + CH)));
      return t;
    },
    tick,
    leave() {},
  };
}
