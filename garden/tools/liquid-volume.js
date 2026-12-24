// Native Garden rebuild of apps/liquid-volume/index.html. A floor instrument:
// catalog row ['liquid-volume', 'Liquid Volume', 0].
// Coordinates are local to ctx.group: x runs right, y away from the viewer, z up.
//
// One is one (Will, Dec 19): a Garden unit is 10 cm, so a unit cube holds exactly one liter. The
// liter measure here is that cube, in glass: 10 cm inside every way, full at its brim. Every other
// container is its real size and holds exactly what it says, so a liter poured from the measure
// rises to the same mark wherever it goes. The water bottle is the Pan Balance's bottle (one liter,
// one kilogram), so the two tools agree.
//
// The set follows i-Ready Classroom Mathematics, Grade 3, Lesson 28 "Liquid Volume" (3.MD.A.2),
// which works in whole liters with a 1-liter measuring container:
//   • fill the liter measure, pour it into containers of other shapes, see one liter at different
//     levels, and sort them into about a liter, less, more (the bottle, the mug, the vase, the jar,
//     the bowl);
//   • estimate how many liters the fish tank holds from how much of it one liter fills (an eighth),
//     then check by pouring liter after liter;
//   • fill three unmarked 2-liter containers (vase, jar, bowl) with the liter measure, then empty
//     them into the marked 6-liter jug: 2 L + 2 L + 2 L = 6 L, 3 × 2 L = 6 L.
//
// Kept from the original: a counter with a sink and a faucet (tap the lever to fill the container in
// the sink to its brim, hold it to run water); pick a container up and let it go over another and it
// tilts and pours from its lip until it is empty or the other is full, then goes back where it came from
// (held there it pours too, and stops when it is carried off); held over the empty sink it pours down
// the drain; printed marks only where a real container has them; an eye shows how much is in
// each container. The spoons and the 250 mL cup are grade 4 (milliliters); they are left out.
// What it pours into is whatever is under the finger on the screen, not what is under the container in the
// room: seen from the front the two are far apart, and pouring was close to luck (Will's app audit, Dec 22).
// The container hovers at that mouth, and a gold ring lights on its rim, before anything pours.
// Added: the record follows the pouring. The container last poured into writes what went in, as an
// equation: 1 L + 1 L + 1 L = 3 L, or 8 × 1 L = 8 L once there are many equal pours.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { UNIT } from '../units.js';
import { refuse } from '../kit.js';

const V3 = THREE.Vector3;
const CM = 0.1 * UNIT;
const CT = 0.3; // the counter top
const WALL = 0.3 * CM; // glass
const BASE = 0.5 * CM; // the glass floor under the water
const SINK_FLOOR = 0.06; // the sink's floor, below the counter top
const TILT = (58 * Math.PI) / 180; // a pouring container leans this far
const POURS_AT = (40 * Math.PI) / 180;
const DWELL = 420; // ms held over a container before it starts to lean
const HOVER = 0.35; // a carried container rides this far over the counter

// Radius as a function of t (0 at the floor, 1 at the brim), piecewise linear through [t, r] knots.
const piece = (knots) => (t) => {
  for (let i = 1; i < knots.length; i++) {
    const [t0, r0] = knots[i - 1],
      [t1, r1] = knots[i];
    if (t <= t1) return r0 + ((r1 - r0) * (t - t0)) / (t1 - t0 || 1);
  }
  return knots[knots.length - 1][1];
};
// The height that makes a round profile hold exactly cap liters at its brim.
function heightFor(r, cap) {
  let m = 0;
  const N = 400;
  for (let i = 0; i < N; i++) m += r((i + 0.5) / N) ** 2;
  return cap / ((Math.PI * m) / N);
}

// The containers. cap is in liters (unit³). Round ones are lathes of an inside radius profile; box
// ones are rectangular glass. Each sits at a home spot (x, y) on the counter, measured from the
// counter's left end; the tool is centred afterwards. Marks: ticks at every `tick` liters, a longer
// line and a number at every `major`.
export const VESSELS = [
  { key: 'liter', name: 'liter measure', cap: 1, kind: 'box', w: 1, d: 1, handle: true, tick: 0.1, major: 0.5, label: (v) => (v === 1 ? '1 L' : null), at: [4.55, -1.95] },
  { key: 'bottle', name: 'water bottle', cap: 1, kind: 'round', r: piece([[0, 0.39], [1, 0.39]]), bottle: true, at: [13.35, 1.75] },
  { key: 'mug', name: 'mug', cap: 0.3, kind: 'round', r: piece([[0, 0.37], [1, 0.4]]), handle: true, at: [6.75, -1.95] },
  { key: 'vase', name: 'tall vase', cap: 2, kind: 'round', r: piece([[0, 0.5], [0.3, 0.47], [0.75, 0.56], [1, 0.62]]), at: [10.95, -1.95] },
  { key: 'jar', name: 'square jar', cap: 2, kind: 'box', w: 1.2, d: 1.2, at: [8.8, -1.95] },
  { key: 'tank', name: 'fish tank', cap: 8, kind: 'box', w: 4, d: 1, frame: true, at: [5.6, 1.75] },
  { key: 'jug', name: '6-liter jug', cap: 6, kind: 'round', r: piece([[0, 0.82], [1, 0.95]]), handle: true, tick: 0.5, major: 1, label: (v) => (v === 6 ? '6 L' : String(v)), at: [8.95, 1.75] },
  { key: 'bowl', name: 'wide bowl', cap: 2, kind: 'round', r: piece([[0, 0.55], [0.5, 0.95], [1, 1.1]]), at: [11.5, 1.85] },
];
for (const v of VESSELS) {
  if (v.kind === 'round') v.h = heightFor(v.r, v.cap);
  else v.h = v.cap / (v.w * v.d);
}
// Volume below each of N steps of a round container's height, for finding a water level.
function volumeTable(v) {
  const N = 240,
    vol = [0];
  for (let i = 1; i <= N; i++) {
    const a = v.r((i - 0.5) / N);
    vol.push(vol[i - 1] + (Math.PI * a * a * v.h) / N);
  }
  const k = v.cap / vol[N]; // the last bit of rounding, so the brim is exactly cap
  return vol.map((x) => x * k);
}
for (const v of VESSELS) if (v.kind === 'round') v.table = volumeTable(v);
// Water height for an amount, measured from the water floor.
function level(v, liters) {
  if (liters <= 0) return 0;
  if (v.kind === 'box') return Math.min(v.h, liters / (v.w * v.d));
  if (liters >= v.cap) return v.h;
  const T = v.table,
    N = T.length - 1;
  let lo = 0,
    hi = N;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (T[m] < liters) lo = m;
    else hi = m;
  }
  return ((lo + (liters - T[lo]) / (T[hi] - T[lo])) / N) * v.h;
}
export const levelOf = (key, liters) => level(VESSELS.find((v) => v.key === key), liters);
// Two rows, far enough apart that nothing stands behind anything: the low ones in front, the big ones behind.
const COUNTER = { x0: 0, x1: 14.1, y0: -2.8, y1: 3.05 };
const OX = -(COUNTER.x0 + COUNTER.x1) / 2; // centre the counter on x = 0
const SINK = { x0: 0.3 + OX, x1: 3.0 + OX, y0: -1.4, y1: 1.3 };
const SINK_C = new V3((SINK.x0 + SINK.x1) / 2, (SINK.y0 + SINK.y1) / 2, 0);
const FAUCET = { x: SINK_C.x, y: 1.9, top: CT + 3.6, spoutZ: CT + 3.3 };

// The amount in words: milliliters below a liter, liters and milliliters from a liter up, to 10 mL.
export function amountText(liters) {
  const ml = Math.round(liters * 100) * 10;
  if (ml < 1000) return `${ml} mL`;
  const L = Math.floor(ml / 1000),
    m = ml % 1000;
  return m ? `${L} L ${m} mL` : `${L} L`;
}
// What went into a container since it was last empty, as an equation whose total is what it holds.
export function equation(terms, total) {
  const t = terms.map((a) => Math.round(a * 100) / 100).filter((a) => a !== 0);
  if (!t.length || total < 0.005) return '';
  if (t.length === 1) return amountText(total);
  if (t.length > 4 && t.every((a) => a === t[0] && a > 0)) return `${t.length} × ${amountText(t[0])} = ${amountText(total)}`;
  return t.map((a, i) => (i ? (a > 0 ? ' + ' : ' − ') : '') + amountText(Math.abs(a))).join('') + ` = ${amountText(total)}`;
}

const CSS = `
.lv-icon { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.record.lv { padding: 3px 14px; border-radius: 16px; background: #f9f9f8db; border: 1px solid #fff9; box-shadow: 0 2px 6px #463f3210, 0 10px 27px #463f320c; backdrop-filter: blur(16px); }
.lv-rec { font-weight: 800; font-size: clamp(20px, 2.6vw, 30px); color: #2f6f9a; font-variant-numeric: tabular-nums; min-height: 1.3em; white-space: nowrap; }
`;

export function mount(ctx) {
  const { group, on, requestRender, MAX_ANISO = 1 } = ctx;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const buzz = (n) => {
    try {
      if (!reduced() && navigator.vibrate) navigator.vibrate(n);
    } catch (_) {}
  };
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Containers">
<button class="tool" id="recordBtn" aria-pressed="false" aria-label="Show how much is in each container" title="Show how much is in each container"><svg class="lv-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M1.5 12s3.9-6.9 10.5-6.9S22.5 12 22.5 12s-3.9 6.9-10.5 6.9S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3.4"/></svg></button>
<button class="tool" id="clearBtn" aria-label="Empty every container and put each back" title="Empty every container and put each back"><svg class="lv-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.9 9.3A8.4 8.4 0 1 1 3.6 14.4"/><path d="M3.3 3.9v5.7h5.7"/></svg></button>
</div>
</div>
<div class="record lv off" id="record"><div class="lv-rec" id="rec"></div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    CSS,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');

  // ── MATERIALS ──
  const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2, ...o });
  const steel = phys(0xd4d6da, { metalness: 0.8, roughness: 0.3 });
  const chrome = phys(0xdfe1e5, { metalness: 0.6, roughness: 0.22, clearcoat: 1 });
  const darkSteel = phys(0x5f636b, { metalness: 0.7, roughness: 0.38 });
  const counterMat = new THREE.MeshStandardMaterial({ color: 0xe5e5ea, roughness: 0.62 });
  const sinkMat = phys(0xb9bcc2, { metalness: 0.85, roughness: 0.35 });
  // Bottle-green glass with a darker edge, so a container's shape stands out from the counter and the water in
  // it stays the only blue thing.
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xa6d3bd, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  const edgeMat = new THREE.MeshPhysicalMaterial({ color: 0x3f7f69, roughness: 0.25, clearcoat: 1, transparent: true, opacity: 0.85 });
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xf2b61c, roughness: 0.3, metalness: 0.35, clearcoat: 1 });
  const waterMat = new THREE.MeshPhysicalMaterial({ color: 0x2b8ae0, roughness: 0.1, clearcoat: 0.6, transparent: true, opacity: 0.78, depthWrite: false });
  const inkMat = new THREE.MeshBasicMaterial({ color: 0x2f3338 });
  const mesh = (geo, mat, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  };
  const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg).rotateX(Math.PI / 2);
  const box = (w, d, h, mat, r = 0.01) => mesh(r ? new RoundedBoxGeometry(w, d, h, 2, Math.min(r, w / 2 - 1e-4, d / 2 - 1e-4, h / 2 - 1e-4)) : new THREE.BoxGeometry(w, d, h), mat);

  const texCache = new Map();
  function textTexture(text, color, w = 256, h = 128, weight = 800, plate = false) {
    const key = `${text}|${color}|${w}|${h}|${weight}|${plate}`;
    if (texCache.has(key)) return texCache.get(key);
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const g = cv.getContext('2d');
    g.clearRect(0, 0, w, h);
    let size = h * 0.7;
    g.font = `${weight} ${size}px Lexend, system-ui, sans-serif`;
    if (plate) {
      // a frosted plate behind the amount, sized to the words, so it reads on either floor
      size = h * 0.56;
      g.font = `${weight} ${size}px Lexend, system-ui, sans-serif`;
      const tw = Math.min(w - 8, (g.measureText?.(text)?.width || w * 0.5) + h * 0.6);
      g.fillStyle = 'rgba(249,249,248,0.92)';
      g.beginPath?.();
      g.roundRect?.((w - tw) / 2, h * 0.08, tw, h * 0.84, h * 0.42);
      g.fill?.();
    }
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    while (size > 8 && g.measureText?.(text)?.width > w * 0.92) g.font = `${weight} ${(size *= 0.9)}px Lexend, system-ui, sans-serif`;
    g.fillText(text, w / 2, h / 2);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = MAX_ANISO;
    texCache.set(key, t);
    return t;
  }
  const decal = (text, color, w, h, tw = 256, th = 128) =>
    new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTexture(text, color, tw, th), transparent: true, depthWrite: false, toneMapped: false }));

  const rMax = (v) => (v.kind === 'round' ? Math.max(v.r(0), v.r(0.5), v.r(1)) + WALL : 0);
  // Footprint half sizes (with a handle on the right) and the mouth a pour lands in.
  function footprint(v) {
    const hx = v.kind === 'box' ? v.w / 2 + WALL : rMax(v);
    const hy = v.kind === 'box' ? v.d / 2 + WALL : rMax(v);
    return { hx, hy, right: v.handle ? 0.32 + 0.12 : 0 };
  }
  const mouthR = (v) => (v.bottle ? 1.5 * CM : v.kind === 'box' ? Math.min(v.w, v.d) / 2 : v.r(1));
  const topZ = (v) => (v.bottle ? BASE + v.h + 7.4 * CM : BASE + v.h);

  function shell(v) {
    const g = new THREE.Group();
    if (v.kind === 'round') {
      const pts = [];
      const N = 24;
      // outside up, rim, inside down
      pts.push([0, 0], [v.r(0) + WALL - 0.01, 0], [v.r(0) + WALL, 0.012]);
      for (let i = 0; i <= N; i++) pts.push([v.r(i / N) + WALL, BASE + (v.h * i) / N]);
      if (!v.bottle) {
        pts.push([v.r(1) + WALL / 2, BASE + v.h + WALL * 0.6], [v.r(1), BASE + v.h]);
        for (let i = N; i >= 0; i--) pts.push([v.r(i / N), BASE + (v.h * i) / N]);
        pts.push([0, BASE]);
      } else {
        // the Pan Balance's bottle: a shoulder and a neck above the liter, and a blue cap
        const r = v.r(1) + WALL,
          top = BASE + v.h + 1.2 * CM;
        pts.push([r, top], [r * 0.62, top + 3.2 * CM], [r * 0.36, top + 4 * CM], [r * 0.36, top + 6.2 * CM], [r * 0.3, top + 6.2 * CM], [r * 0.3, top + 4 * CM], [0, top + 4 * CM]);
      }
      const m = mesh(lathe(pts, 56), glass, false);
      m.renderOrder = 3;
      g.add(m);
      const lip = (t, z) => {
        const e = mesh(new THREE.TorusGeometry(v.r(t) + WALL / 2, 0.022, 8, 56), edgeMat, false);
        e.position.z = z;
        e.renderOrder = 3;
        g.add(e);
      };
      lip(0, 0.022);
      if (!v.bottle) lip(1, BASE + v.h);
      if (v.bottle) {
        const band = mesh(new THREE.CylinderGeometry(v.r(1) + WALL + 0.004, v.r(1) + WALL + 0.004, 6 * CM, 40, 1, true).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf4f4f6, roughness: 0.6, side: THREE.DoubleSide }));
        band.position.z = BASE + v.h * 0.5;
        band.castShadow = false;
        g.add(band);
      }
    } else {
      const W = v.w + 2 * WALL,
        D = v.d + 2 * WALL,
        H = BASE + v.h;
      const panes = [
        [W, D, BASE, 0, 0, BASE / 2],
        [W, WALL, H, 0, -(v.d + WALL) / 2, H / 2],
        [W, WALL, H, 0, (v.d + WALL) / 2, H / 2],
        [WALL, v.d, H, -(v.w + WALL) / 2, 0, H / 2],
        [WALL, v.d, H, (v.w + WALL) / 2, 0, H / 2],
      ];
      for (const [w, d, h, x, y, z] of panes) {
        const p = box(w, d, h, glass, 0.004);
        p.castShadow = false;
        p.renderOrder = 3;
        p.position.set(x, y, z);
        g.add(p);
      }
      if (!v.frame)
        for (const z of [0.02, H])
          for (const [w, d, x, y] of [
            [W + 0.02, 0.035, 0, -D / 2],
            [W + 0.02, 0.035, 0, D / 2],
            [0.035, D + 0.02, -W / 2, 0],
            [0.035, D + 0.02, W / 2, 0],
          ]) {
            const e = box(w, d, 0.035, edgeMat, 0);
            e.castShadow = false;
            e.renderOrder = 3;
            e.position.set(x, y, z);
            g.add(e);
          }
      if (v.frame) {
        // a fish tank's dark frame: rails round the top and the bottom
        const t = 1.4 * CM;
        for (const z of [t / 2, H - t / 2])
          for (const [w, d, x, y] of [
            [W + 0.02, t, 0, -D / 2],
            [W + 0.02, t, 0, D / 2],
            [t, D + 0.02, -W / 2, 0],
            [t, D + 0.02, W / 2, 0],
          ]) {
            const r = box(w, d, t, darkSteel, 0.004);
            r.position.set(x, y, z);
            g.add(r);
          }
      }
    }
    if (v.handle) {
      const R = Math.min(0.32, (BASE + v.h) * 0.3),
        x = (v.kind === 'box' ? v.w / 2 + WALL : v.r(0.55) + WALL) - 0.02;
      const hgeo = new THREE.TorusGeometry(R, 0.06, 10, 28, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI / 2);
      const h = mesh(hgeo, edgeMat, false);
      h.renderOrder = 3;
      h.position.set(x, 0, BASE + v.h * 0.55);
      g.add(h);
    }
    // printed marks on the front of the glass, where a real measuring container has them
    if (v.tick) {
      const front = (t) => -((v.kind === 'box' ? v.d / 2 : v.r(t)) + WALL + 0.003);
      for (let k = 1; k <= Math.round(v.cap / v.tick); k++) {
        const amt = Math.round(k * v.tick * 1000) / 1000;
        const z = BASE + level(v, amt);
        const major = Math.abs(amt / v.major - Math.round(amt / v.major)) < 1e-6;
        const len = major ? 0.26 : 0.13;
        const x0 = v.kind === 'box' ? -v.w / 2 + 0.06 : -mouthR(v) * 0.6;
        const tk = new THREE.Mesh(new THREE.PlaneGeometry(len, major ? 0.018 : 0.012), inkMat);
        tk.rotation.x = Math.PI / 2;
        tk.position.set(x0 + len / 2, front(z / (BASE + v.h)) - 0.001, z);
        g.add(tk);
        const lab = major && v.label?.(amt);
        if (lab) {
          const d = decal(lab, '#2F3338', 0.36, 0.18);
          d.rotation.x = Math.PI / 2;
          d.position.set(x0 + len + 0.22, front(z / (BASE + v.h)) - 0.002, z);
          g.add(d);
        }
      }
    }
    // an invisible pad a fingertip big, so a small container is easy to pick up
    const fp = footprint(v);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(Math.max(2 * fp.hx + fp.right, 0.6), Math.max(2 * fp.hy, 0.6), Math.max(topZ(v), 0.5)), padMat);
    pad.position.set(fp.right / 2, 0, Math.max(topZ(v), 0.5) / 2);
    g.add(pad);
    return g;
  }
  const padMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });

  function waterGeometry(v, h) {
    if (v.kind === 'box') return new THREE.BoxGeometry(v.w - 0.008, v.d - 0.008, 1).translate(0, 0, 0.5);
    const pts = [[0, 0]];
    const N = 24,
      e = 0.004;
    for (let i = 0; i <= N; i++) {
      const z = (v.h * i) / N;
      if (z >= h) break;
      pts.push([v.r(i / N) - e, z]);
    }
    pts.push([v.r(h / v.h) - e, h], [0, h]);
    return lathe(pts, 48);
  }

  // Each container is built standing on z = 0 (the outside of its glass floor), centred on x and y.
  // Its water floor is at z = BASE; its brim at BASE + h.
  // ── THE COUNTER ── a counter with a steel sink at the left and a faucet behind it
  const CW = COUNTER.x1 - COUNTER.x0,
    CD = COUNTER.y1 - COUNTER.y0,
    cx = (COUNTER.x0 + COUNTER.x1) / 2 + OX,
    cy = (COUNTER.y0 + COUNTER.y1) / 2;
  // four slabs round the sink opening
  for (const [x0, x1, y0, y1] of [
    [COUNTER.x0 + OX, SINK.x0, COUNTER.y0, COUNTER.y1],
    [SINK.x1, COUNTER.x1 + OX, COUNTER.y0, COUNTER.y1],
    [SINK.x0, SINK.x1, COUNTER.y0, SINK.y0],
    [SINK.x0, SINK.x1, SINK.y1, COUNTER.y1],
  ]) {
    const s = box(x1 - x0, y1 - y0, CT, counterMat, 0.03);
    s.position.set((x0 + x1) / 2, (y0 + y1) / 2, CT / 2);
    group.add(s);
  }
  const sinkFloor = box(SINK.x1 - SINK.x0, SINK.y1 - SINK.y0, SINK_FLOOR, sinkMat, 0.01);
  sinkFloor.position.set(SINK_C.x, SINK_C.y, SINK_FLOOR / 2);
  group.add(sinkFloor);
  const drain = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.01, 32).rotateX(Math.PI / 2), darkSteel, false);
  drain.position.set(SINK_C.x + 0.7, SINK_C.y - 0.6, SINK_FLOOR + 0.004);
  group.add(drain);
  // the faucet: a column, an arm out over the sink, a lever on top
  const colH = FAUCET.top - CT;
  const column = mesh(new THREE.CylinderGeometry(0.13, 0.16, colH, 28).rotateX(Math.PI / 2), chrome);
  column.position.set(FAUCET.x, FAUCET.y, CT + colH / 2);
  const armLen = FAUCET.y - SINK_C.y;
  const arm = mesh(new THREE.CylinderGeometry(0.09, 0.09, armLen, 20), chrome);
  arm.position.set(FAUCET.x, FAUCET.y - armLen / 2, FAUCET.top - 0.18);
  const spout = mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.32, 20).rotateX(Math.PI / 2), chrome);
  spout.position.set(FAUCET.x, SINK_C.y, FAUCET.spoutZ + 0.05);
  const lever = new THREE.Group();
  const leverBar = box(0.9, 0.16, 0.12, chrome, 0.05);
  leverBar.position.set(0.32, 0, 0);
  const leverHub = mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.2, 24).rotateX(Math.PI / 2), chrome);
  const leverPad = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.8, 0.8), padMat);
  leverPad.position.set(0.3, 0, 0);
  lever.add(leverBar, leverHub, leverPad);
  lever.position.set(FAUCET.x, FAUCET.y, FAUCET.top + 0.12);
  lever.traverse((o) => (o.userData.lever = true));
  group.add(column, arm, spout, lever);

  // ── THE CONTAINERS ──
  const vessels = VESSELS.map((spec, i) => {
    const g = new THREE.Group();
    const s = shell(spec);
    g.add(s);
    const water = mesh(new THREE.BufferGeometry(), waterMat, false);
    water.position.z = BASE;
    water.renderOrder = 2;
    water.visible = false;
    g.add(water);
    const tag = decal(' ', '#2F3338', 1.8, 0.45, 512, 128);
    tag.visible = false;
    group.add(tag);
    const home = new V3(spec.at[0] + OX, spec.at[1], 0);
    const v = { ...spec, i, g, water, tag, amt: 0, shownH: -1, still: null, since: 0, auto: null, glide: null, want: null, ledger: [], run: null, home, spot: home.clone(), inSink: false, held: false, tilt: 0, dir: new V3(1, 0, 0), target: null };
    g.traverse((o) => (o.userData.vessel = v));
    group.add(g);
    return v;
  });
  // The gold ring on the mouth a held container would pour into.
  const aimRing = new THREE.Group();
  aimRing.visible = false;
  group.add(aimRing);
  function drawAim(o) {
    aimRing.visible = !!o;
    if (!o) return;
    if (aimRing.userData.of !== o) {
      aimRing.userData.of = o;
      aimRing.clear();
      if (o.kind === 'box') {
        const w = o.w + 2 * WALL,
          d = o.d + 2 * WALL;
        for (const [a, b, x, y] of [[w + 0.1, 0.09, 0, -d / 2], [w + 0.1, 0.09, 0, d / 2], [0.09, d + 0.1, -w / 2, 0], [0.09, d + 0.1, w / 2, 0]]) {
          const e = box(a, b, 0.09, gold, 0.03);
          e.position.set(x, y, 0);
          aimRing.add(e);
        }
      } else aimRing.add(mesh(new THREE.TorusGeometry((o.bottle ? 0.36 * (o.r(1) + WALL) : o.r(1) + WALL / 2) + 0.02, 0.05, 12, 56), gold, false));
    }
    aimRing.position.set(o.g.position.x, o.g.position.y, o.g.position.z + topZ(o));
  }

  function place(v) {
    if (v.held) return; // the pointer moves it
    v.g.position.set(v.spot.x, v.spot.y, v.inSink ? SINK_FLOOR : CT);
    if (v.glide) v.g.position.addScaledVector(v.glide.by, v.glide.left);
    v.g.quaternion.identity();
  }
  function drawWater(v) {
    const h = level(v, v.amt);
    v.water.visible = h > 0.0005;
    if (Math.abs(h - v.shownH) < 0.0004) return;
    v.shownH = h;
    if (v.kind === 'box') {
      if (!v.water.geometry.parameters) {
        v.water.geometry.dispose();
        v.water.geometry = waterGeometry(v, h);
      }
      v.water.scale.z = Math.max(h, 1e-4);
    } else {
      v.water.geometry.dispose();
      v.water.geometry = waterGeometry(v, Math.max(h, 1e-4));
    }
  }
  function drawTag(v) {
    v.tag.visible = state.record && !v.held && v.amt > 0.004;
    if (!v.tag.visible) return;
    // the amount floats just over the container, where it can't hide behind another
    v.tag.rotation.set(Math.PI / 2, 0, 0);
    v.tag.position.set(v.g.position.x, v.g.position.y, v.g.position.z + topZ(v) + 0.38);
    const text = amountText(v.amt);
    if (v.tag.userData.text !== text) {
      v.tag.userData.text = text;
      v.tag.material.map = textTexture(text, '#1F5B85', 512, 128, 800, true);
      v.tag.material.needsUpdate = true;
    }
  }

  // ── STATE ──
  const state = { record: false, faucet: null, last: null, sel: 0, tgt: 5 };
  const inSink = () => vessels.find((v) => v.inSink);
  const fitsSink = (v) => {
    const fp = footprint(v);
    return 2 * fp.hx + fp.right <= SINK.x1 - SINK.x0 - 0.1 && 2 * fp.hy <= SINK.y1 - SINK.y0 - 0.1;
  };
  // Every liter that goes in or out is written down until the container is empty again. A pour that
  // keeps running from the same place adds to its own line.
  const touched = new Set();
  function credit(v, amt, from) {
    if (v.run && v.run.from === from && v.run.open) v.run.amt += amt;
    else v.ledger.push((v.run = { amt, from, open: true }));
    touched.add(v);
  }
  function settleLedger() {
    for (const v of vessels) {
      if (v.run && !touched.has(v)) v.run.open = false;
      if (v.amt < 1e-6) {
        v.amt = 0;
        v.ledger = [];
        v.run = null;
      }
    }
    touched.clear();
  }
  // The record follows the container last poured into. Refilling at the faucet doesn't take it away
  // from a container that is still holding water, so liter after liter into the tank keeps the
  // tank's equation in view.
  function follow(v) {
    if (!state.last || state.last === v || state.last.amt < 0.004) state.last = v;
  }
  function move(from, to, amt) {
    if (amt <= 0) return 0;
    from.amt -= amt;
    if (from.amt < 1e-6) from.amt = 0;
    credit(from, -amt, to ? to.key : 'drain');
    if (to) {
      to.amt = Math.min(to.cap, to.amt + amt);
      if (to.cap - to.amt < 1e-6) to.amt = to.cap;
      credit(to, amt, from.key);
      state.last = to;
    } else state.last = from;
    return amt;
  }

  function changed(say = true) {
    for (const v of vessels) {
      place(v);
      drawWater(v);
      drawTag(v);
    }
    $('recordBtn').setAttribute('aria-pressed', String(state.record));
    const eq = state.last ? equation(state.last.ledger.map((e) => e.amt), state.last.amt) : '';
    $('record').classList.toggle('off', !state.record || !eq);
    $('rec').textContent = eq;
    requestRender();
    if (say) announce();
  }
  let liveTimer = 0;
  function announce() {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      const full = vessels.filter((v) => v.amt > 0.004);
      const where = inSink();
      live.textContent =
        (where ? `The ${where.name} is in the sink. ` : '') +
        (full.length ? full.map((v) => `The ${v.name} ${v.amt >= v.cap - 1e-6 ? 'is full' : 'has water'}` + (state.record ? `, ${amountText(v.amt)}` : '')).join('. ') + '.' : 'Every container is empty.');
    }, 500);
  }

  function toSink(v) {
    if (v.inSink || inSink() || !fitsSink(v)) return false;
    v.inSink = true;
    v.spot = SINK_C.clone();
    state.sel = v.i;
    buzz(6);
    return true;
  }
  function toCounter(v) {
    if (!v.inSink) return false;
    v.inSink = false;
    v.spot = free(v, v.home) ? v.home.clone() : anyFree(v) || v.home.clone();
    buzz(6);
    return true;
  }
  // Is there room for v with its centre at p? Inside the counter, off the sink and the faucet, and
  // clear of every other container.
  function free(v, p) {
    const fp = footprint(v),
      a = { x0: p.x - fp.hx - 0.03, x1: p.x + fp.hx + fp.right + 0.03, y0: p.y - fp.hy - 0.03, y1: p.y + fp.hy + 0.03 };
    if (a.x0 < COUNTER.x0 + OX || a.x1 > COUNTER.x1 + OX || a.y0 < COUNTER.y0 || a.y1 > COUNTER.y1) return false;
    const hit = (b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
    if (hit({ x0: SINK.x0 - 0.05, x1: SINK.x1 + 0.05, y0: SINK.y0 - 0.05, y1: COUNTER.y1 })) return false;
    for (const o of vessels) {
      if (o === v || o.held || o.inSink) continue;
      const f = footprint(o);
      if (hit({ x0: o.spot.x - f.hx, x1: o.spot.x + f.hx + f.right, y0: o.spot.y - f.hy, y1: o.spot.y + f.hy })) return false;
    }
    return true;
  }
  function anyFree(v) {
    for (let y = COUNTER.y0 + 0.6; y <= COUNTER.y1 - 0.4; y += 0.25)
      for (let x = SINK.x1 + 0.5; x <= COUNTER.x1 + OX - 0.4; x += 0.25) if (free(v, { x, y })) return new V3(x, y, 0);
    return null;
  }

  // ── POURING ── a held container leans toward the mouth it is aimed at and pours from its lip
  // What a finger at this ray is pointing at: a container (its body, or the air just over its mouth, as the
  // screen shows it), the empty sink, or the counter.
  function aimAt(v) {
    const { origin: O, direction: D } = caster.ray;
    const flat = Math.hypot(D.x, D.y) || 1,
      n = new V3(D.x / flat, D.y / flat, 0), // toward the back, along the view
      rx = -n.y,
      ry = n.x; // across the view
    let best = null;
    for (const o of vessels) {
      if (o === v || o.held) continue;
      const c = o.g.position,
        t = ((c.x - O.x) * n.x + (c.y - O.y) * n.y) / flat;
      if (!(t > 0) || flat < 1e-3) continue;
      const fp = footprint(o),
        side = Math.abs((O.x + D.x * t - c.x) * rx + (O.y + D.y * t - c.y) * ry),
        half = Math.abs(rx) * fp.hx + Math.abs(ry) * fp.hy;
      const over = O.z + D.z * t - (c.z + topZ(o)); // how far above its mouth the finger is
      const out = Math.max(0, side - half);
      if (out > 0.35 || over > 1.3 || over < -topZ(o) - 0.3) continue;
      // A child holds the container just over the mouth, so the air close above one counts nearly as much as the
      // glass itself, and more than the foot of whatever is drawn behind it.
      const cost = 2 * out + (over > 0.5 ? 0.15 + 1.2 * (over - 0.5) : over > 0 ? 0.3 * over : -0.35 * over);
      if (!best || cost < best.cost) best = { o, cost };
    }
    if (best) return best.o;
    const p = caster.ray.intersectPlane(new THREE.Plane(new V3(0, 0, 1), -CT), new V3());
    return p && overSink(p) && !inSink() ? 'drain' : null;
  }
  function overSink(p) {
    return p.x > SINK.x0 && p.x < SINK.x1 && p.y > SINK.y0 && p.y < SINK.y1;
  }
  const canPour = (v, o) => v.amt > 1e-6 && (o === 'drain' || o.cap - o.amt > 1e-6);
  // Where a held container rides: over the counter under the finger, or beside the mouth it is aimed at,
  // drawing in as it leans so that its lip stays over the middle of that mouth.
  const spin = new THREE.Quaternion();
  function pose(v) {
    const tg = v.target;
    if (!tg || tg === 'drain') return tg ? new V3(SINK_C.x - 0.5 * v.dir.x * v.tilt, SINK_C.y, CT + HOVER) : v.want.clone();
    const c = tg.g.position,
      top = c.z + topZ(tg),
      r = mouthR(v),
      h = topZ(v);
    const lip = new V3(v.dir.x * r, v.dir.y * r, h).applyQuaternion(spin.setFromAxisAngle(new V3(-v.dir.y, v.dir.x, 0), TILT));
    const pour = new V3(c.x - lip.x, c.y - lip.y, top + 0.22 - lip.z);
    const wait = new V3(c.x - lip.x * 0.55, c.y - lip.y * 0.55, Math.max(top + 0.2, pour.z));
    return wait.lerp(pour, v.tilt / TILT);
  }
  function lipPoint(v) {
    const r = mouthR(v),
      l = new V3(v.dir.x * r, v.dir.y * r, topZ(v));
    v.g.updateMatrix();
    return l.applyMatrix4(v.g.matrix);
  }
  const surfaceZ = (o) => o.g.position.z + BASE + level(o, o.amt);
  // A stream is a tube that bends from the lip down into the water.
  const streams = [0, 1].map(() => {
    const m = mesh(new THREE.BufferGeometry(), waterMat, false);
    m.visible = false;
    m.renderOrder = 4;
    group.add(m);
    return m;
  });
  function drawStream(m, a, b, r) {
    m.visible = true;
    m.geometry.dispose();
    const mid = new V3(b.x, b.y, a.z);
    m.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid.lerp(a, 0.4), b), 16, r, 8);
  }

  // ── THE FAUCET ── tap the lever to fill the container in the sink to its brim; hold it to run
  const FAUCET_HOLD = 0.35,
    FAUCET_FILL = 0.9; // liters a second
  function faucetFill() {
    const v = inSink();
    if (reduced() && v) {
      state.faucet = null;
      const add = v.cap - v.amt;
      if (add > 0) {
        v.amt = v.cap;
        credit(v, add, 'faucet');
        follow(v);
        buzz(10);
      }
      settleLedger();
      return changed();
    }
    state.faucet = { mode: 'fill', t0: performance.now() };
    requestRender();
  }

  $('recordBtn').onclick = () => {
    state.record = !state.record;
    changed();
  };
  function clearAll() {
    for (const v of vessels) {
      v.amt = 0;
      v.inSink = false;
      v.held = v.auto = false;
      v.glide = null;
      v.spot = v.home.clone();
    }
    drawAim(null);
    drag = null;
    state.faucet = null;
    state.last = null;
    settleLedger();
    buzz(8);
    changed();
  }
  $('clearBtn').onclick = clearAll;

  // ── POINTER ──
  const caster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function toRay(x, y) {
    const r = ctx.canvas?.getBoundingClientRect?.() ?? { left: 0, top: 0, width: innerWidth, height: innerHeight };
    ndc.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2);
    ctx.localRay(caster, ndc);
  }
  function thingAt(x, y) {
    group.updateMatrixWorld(true);
    toRay(x, y);
    for (const h of ctx.hits(caster, [lever, ...vessels.filter((v) => !v.held).map((v) => v.g)], true)) {
      if (h.object.userData.lever) return { lever: true };
      if (h.object.userData.vessel) return { vessel: h.object.userData.vessel };
    }
    return null;
  }
  // Out in the open, a held container rides low over the counter, its middle under the finger, so it is drawn
  // where it will stand.
  function carryAt(v) {
    const z = CT + HOVER + topZ(v) / 2;
    const p = caster.ray.intersectPlane(new THREE.Plane(new V3(0, 0, 1), -z), new V3());
    if (!p) return null;
    const fp = footprint(v);
    p.x = Math.max(COUNTER.x0 + OX + fp.hx, Math.min(COUNTER.x1 + OX - fp.hx - fp.right, p.x));
    p.y = Math.max(COUNTER.y0 + fp.hy, Math.min(COUNTER.y1 - fp.hy, p.y));
    return p.setZ(CT + HOVER);
  }
  function aim(v, x, y) {
    toRay(x, y);
    v.want = carryAt(v) ?? v.want;
    const tg = v.want ? aimAt(v) : null;
    if (tg !== v.target) {
      v.target = tg;
      v.since = performance.now();
      // lean toward the mouth from the side the container came from
      // but never over its own handle, which is on its right: it goes round to that side and pours to the left
      if (v.handle) v.dir.set(-1, 0, 0);
      else if (tg && tg !== 'drain') v.dir.set(tg.g.position.x >= drag.from.spot.x ? 1 : -1, 0, 0);
      else v.dir.set(1, 0, 0);
      if (tg && tg !== 'drain') buzz(3);
    }
    if (!v.still || (v.want && v.want.distanceTo(v.still) > 0.15)) (v.still = v.want?.clone()), (v.since = performance.now());
    drawAim(tg && tg !== 'drain' ? tg : null);
    if (reduced() && v.want) v.g.position.copy(pose(v));
  }
  let drag = null;
  on('pointerdown', (e) => {
    if (drag) return;
    const h = thingAt(e.clientX, e.clientY);
    if (!h) return;
    if (h.lever) {
      state.faucet = { mode: 'hold', t0: performance.now() };
      drag = { lever: true, id: e.pointerId, t0: performance.now() };
      requestRender();
      return;
    }
    drag = { v: h.vessel, id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    state.sel = h.vessel.i;
  });
  on('pointermove', (e) => {
    if (!drag) {
      if (e.pointerType === 'mouse' && ctx.canvas) ctx.canvas.style.cursor = thingAt(e.clientX, e.clientY) ? 'grab' : '';
      return;
    }
    if (e.pointerId !== drag.id || drag.lever) return;
    const v = drag.v;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
      drag.moved = true;
      drag.from = { spot: v.spot.clone(), inSink: v.inSink };
      v.glide = null;
      v.target = v.still = null;
      v.want = v.g.position.clone();
      v.held = true;
      v.inSink = false;
      buzz(4);
    }
    aim(v, e.clientX, e.clientY);
    changed(false);
  });
  function endDrag(e, cancelled = false) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (d.lever) {
      // a quick tap fills to the brim; a press that was held lets go of the water
      if (!cancelled && performance.now() - d.t0 < 280) faucetFill();
      else if (state.faucet?.mode === 'hold') state.faucet = null;
      settleLedger();
      return changed();
    }
    const v = d.v;
    if (!d.moved) {
      if (cancelled) return;
      if (v.inSink) toCounter(v);
      else if (!toSink(v)) shake(v);
      return changed();
    }
    drawAim(null);
    const tg = v.target;
    if (cancelled) return setDown(v, d.from);
    if (tg && tg !== 'drain') {
      if (!canPour(v, tg)) {
        // nothing to pour, or no room for it
        setDown(v, d.from);
        return refuse(ctx, v.amt > 1e-6 ? tg.g : v.g);
      }
      v.auto = d.from; // let go over a mouth: it pours there, then goes home
      if (reduced()) for (let k = 0; k < 2; k++) tick(performance.now(), 0.05);
      return requestRender();
    }
    if (tg === 'drain' && !fitsSink(v)) {
      if (!canPour(v, tg)) return setDown(v, d.from);
      v.auto = d.from;
      if (reduced()) for (let k = 0; k < 2; k++) tick(performance.now(), 0.05);
      return requestRender();
    }
    if (tg === 'drain') return setDown(v, { spot: SINK_C.clone(), inSink: true });
    const at = near(v, v.want);
    setDown(v, at ? { spot: at, inSink: false } : d.from);
  }
  // Put a held container down, gliding there from wherever it is in the air.
  function setDown(v, { spot, inSink: sink }) {
    const from = v.g.position.clone();
    v.held = false;
    v.auto = null;
    v.tilt = 0;
    v.target = null;
    v.inSink = sink && !inSink();
    v.spot = v.inSink ? SINK_C.clone() : sink ? v.home.clone() : spot.clone();
    if (!v.inSink && !free(v, v.spot)) v.spot = anyFree(v) || v.home.clone();
    v.glide = null;
    place(v);
    if (!reduced()) {
      v.glide = { by: from.sub(v.g.position), left: 1, t0: performance.now() };
      place(v);
    }
    for (const m of streams) m.visible = false;
    settleLedger();
    buzz(6);
    changed();
  }
  // The nearest bare counter to p that a container fits on, within a hand's width.
  function near(v, p) {
    for (let r = 0; r <= 1.2; r += 0.15)
      for (let k = 0; k < (r ? 16 : 1); k++) {
        const q = new V3(p.x + r * Math.cos((k * Math.PI) / 8), p.y + r * Math.sin((k * Math.PI) / 8), 0);
        if (free(v, q)) return q;
      }
    return null;
  }
  on('pointerup', (e) => endDrag(e));
  on('pointercancel', (e) => endDrag(e, true));
  on('pointerleave', () => {
    if (ctx.canvas) ctx.canvas.style.cursor = '';
  });
  const shake = (v) => refuse(ctx, v.g);

  // ── KEYBOARD ── ←/→ choose a container, Shift+←/→ choose where it pours, P pours, D pours it down the
  // drain, Enter puts it in the sink or back, F fills what is in the sink.
  const cycle = (k, d) => (k + d + vessels.length) % vessels.length;
  on('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const v = vessels[state.sel];
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const d = e.key === 'ArrowRight' ? 1 : -1;
      if (e.shiftKey) {
        state.tgt = cycle(state.tgt, d);
        if (state.tgt === state.sel) state.tgt = cycle(state.tgt, d);
        live.textContent = `Pour into the ${vessels[state.tgt].name}.`;
      } else {
        state.sel = cycle(state.sel, d);
        const s = vessels[state.sel];
        live.textContent = `The ${s.name}, ${s.amt > 0.004 ? amountText(s.amt) : 'empty'}.`;
      }
    } else if (e.key === 'Enter') {
      if (v.inSink) toCounter(v);
      else if (!toSink(v)) shake(v);
      changed();
    } else if (e.key === 'f' || e.key === 'F') faucetFill();
    else if (e.key === 'p' || e.key === 'P') {
      const o = vessels[state.tgt];
      if (o === v) return;
      move(v, o, Math.min(v.amt, o.cap - o.amt));
      settleLedger();
      changed();
    } else if (e.key === 'd' || e.key === 'D') {
      move(v, null, v.amt);
      settleLedger();
      changed();
    } else return;
    e.preventDefault();
  });

  // ── MOTION ── tilting, pouring, the faucet's stream
  function tick(now, dt = 0.016) {
    dt = Math.min(0.05, dt || 0.016);
    let busy = false,
      s = 0;
    for (const m of streams) m.visible = false;
    for (const v of vessels) {
      if (!v.held) continue;
      busy = true;
      const tg = v.target;
      // a container only leans once it is held still over a mouth for a moment, so one carried across the
      // counter doesn't spill into everything it passes; let go there, it leans at once
      const settled = tg && canPour(v, tg) && (v.auto || now - v.since >= (tg === 'drain' ? 2 : 1) * DWELL);
      const want = settled ? TILT : 0;
      v.tilt = reduced() ? want : v.tilt + Math.sign(want - v.tilt) * Math.min(Math.abs(want - v.tilt), 3.6 * dt);
      const to = pose(v);
      if (reduced()) v.g.position.copy(to);
      else v.g.position.lerp(to, 1 - Math.exp(-dt * 16));
      v.g.quaternion.setFromAxisAngle(new V3(-v.dir.y, v.dir.x, 0), v.tilt);
      const there = reduced() || v.g.position.distanceTo(to) < 0.25;
      if (v.auto && (!settled || (tg !== 'drain' && tg.held)) && v.tilt < 0.05) {
        // poured out, or the other is full: home again
        setDown(v, v.auto);
        continue;
      }
      if (settled && there && v.tilt >= POURS_AT && v.amt > 0) {
        const room = tg === 'drain' ? Infinity : tg.cap - tg.amt;
        const rate = reduced() ? Infinity : Math.max(v.cap * 1.1, 0.6) * dt;
        const moved = move(v, tg === 'drain' ? null : tg, Math.min(rate, v.amt, room));
        if (moved > 0) {
          const lip = lipPoint(v);
          const end = tg === 'drain' ? new V3(lip.x, lip.y, SINK_FLOOR) : new V3(lip.x, lip.y, surfaceZ(tg));
          if (tg !== 'drain') {
            // land inside the mouth
            const c = tg.g.position,
              r = mouthR(tg) * 0.8;
            const off = new V3(end.x - c.x, end.y - c.y, 0);
            if (off.length() > r) off.setLength(r);
            end.set(c.x + off.x, c.y + off.y, end.z);
          }
          if (!reduced()) drawStream(streams[s++ % 2], lip, end, v.kind === 'box' && v.cap > 2 ? 0.07 : 0.045);
          if (tg !== 'drain' && tg.amt >= tg.cap) buzz(10);
        }
      }
    }
    if (state.faucet) {
      busy = true;
      const v = inSink();
      const rate = (state.faucet.mode === 'fill' ? FAUCET_FILL : FAUCET_HOLD) * dt;
      const from = new V3(FAUCET.x, SINK_C.y, FAUCET.spoutZ - 0.1);
      if (v) {
        const add = Math.min(rate, v.cap - v.amt);
        if (add > 0) {
          v.amt += add;
          if (v.cap - v.amt < 1e-6) v.amt = v.cap;
          credit(v, add, 'faucet');
          follow(v);
          drawStream(streams[s++ % 2], from, new V3(from.x, from.y, surfaceZ(v)), 0.05);
        }
        if (v.amt >= v.cap) {
          buzz(10);
          if (state.faucet.mode === 'fill') state.faucet = null;
        }
      } else {
        drawStream(streams[s++ % 2], from, new V3(from.x, from.y, SINK_FLOOR), 0.05);
        if (state.faucet.mode === 'fill' && now - state.faucet.t0 > 700) state.faucet = null;
      }
    }
    for (const v of vessels)
      if (v.glide) {
        const t = Math.min(1, (now - v.glide.t0) / 320);
        v.glide.left = (1 - t) ** 3;
        if (t >= 1) v.glide = null;
        busy = true;
        place(v);
      }
    if (busy) {
      settleLedger();
      for (const v of vessels) drawWater(v), drawTag(v);
      const eq = state.last ? equation(state.last.ledger.map((e) => e.amt), state.last.amt) : '';
      $('record').classList.toggle('off', !state.record || !eq);
      $('rec').textContent = eq;
    }
    return busy;
  }

  changed(false);

  const bounds = new THREE.Box3(new V3(COUNTER.x0 + OX, COUNTER.y0, 0), new V3(COUNTER.x1 + OX, COUNTER.y1, FAUCET.top + 0.3));
  return {
    bounds: () => bounds,
    // The set is read from the front and a little above, like the Pan Balance.
    focusElevation: 0.6,
    faceForward: true,
    directTap: (x, y) => !!thingAt(x, y),
    save: () => ({
      vessels: Object.fromEntries(vessels.map((v) => [v.key, Math.round(v.amt * 1000) / 1000])),
      sink: inSink()?.key ?? null,
      record: state.record,
      faucet: state.faucet?.mode ?? null,
      equation: state.last ? equation(state.last.ledger.map((e) => e.amt), state.last.amt) : '',
      last: state.last?.key ?? null,
    }),
    inspect: () => ({
      caps: Object.fromEntries(vessels.map((v) => [v.key, v.cap])),
      heights: Object.fromEntries(vessels.map((v) => [v.key, v.h])),
      levels: Object.fromEntries(vessels.map((v) => [v.key, level(v, v.amt)])),
      spots: Object.fromEntries(vessels.map((v) => [v.key, [v.spot.x, v.spot.y]])),
      // the height a held container is carried at (its middle), for aiming a drag
      carry: Object.fromEntries(vessels.map((v) => [v.key, CT + HOVER + topZ(v) / 2])),
    }),
    // Each container's upper body (key), clear of the short ones in front, and the middle of its mouth (key + 'Mouth'), the lever and the sink.
    targets: () => {
      const t = { lever: lever.position.clone().add(new V3(0.35, 0, 0)), sink: new V3(SINK_C.x, SINK_C.y, SINK_FLOOR + 0.05) };
      for (const v of vessels) {
        const p = v.g.position;
        t[v.key] = new V3(p.x, p.y, p.z + topZ(v) * 0.75);
        t[v.key + 'Mouth'] = new V3(p.x, p.y, p.z + topZ(v));
      }
      return t;
    },
    tick,
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
