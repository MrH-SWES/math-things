// Native Garden rebuild of apps/pan-balance/index.html. A floor instrument:
// catalog row ['pan-balance', 'Pan Balance', 0].
// Coordinates are local to ctx.group: x runs right, y away from the viewer, z up.
//
// Kept from the original: two pans on one beam; five things to weigh (a paper clip, a pencil, an apple,
// a book and a water bottle) whose masses are never shown; a brass set of 1, 2, 5, 10, 20, 50, 100, 200,
// 500 and 1000 grams, the small ones flat sheet weights and the rest knobbed cylinders;
// Every piece is its real size at one unit = 10 cm (Will, Dec 19: "one is one"): the brass is solid brass,
// and the bottle holds exactly one liter of water, so it weighs exactly 1 kg; each thing can be matched exactly by the brass; the beam leans toward the heavier
// pan, shows any difference at all, and swings and settles like a damped balance; the pans hang level;
// up to 14 pieces on a pan; the optional record reads only
// the brass on each pan, so an object's mass is found by balancing it.
//
// The drawers become a tray in front of the balance, with each brass piece's mass printed on the rail in front of it. Drag a piece from the tray onto either pan. A tap
// puts a thing to weigh on the left pan and a brass mass on the right, as in the original. Drag a piece
// from pan to pan, or back to the tray to put it away. Dropped anywhere else, it goes back where it was.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V3 = THREE.Vector3;
export const MASSES = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
export const OBJECTS = [
  { key: 'clip', name: 'paper clip', g: 1 },
  { key: 'pencil', name: 'pencil', g: 6 },
  { key: 'apple', name: 'apple', g: 180 },
  { key: 'book', name: 'book', g: 750 },
  { key: 'bottle', name: 'water bottle', g: 1000 }, // one liter of water: one kilogram
];
export const PAN_MAX = 14;
// One is one: a Garden unit is 10 cm, so a unit cube holds a liter. Every piece is its real size.
const CM = 0.1;
const BRASS_DENSITY = 8.5; // g per cubic centimetre
// Solid brass of mass g in this set's knobbed shape is 2r across (in units).
export const brassWidth = (g) => 2 * Math.cbrt(g / BRASS_DENSITY / 6.2) * CM;
// The bottle's water: 3.9 cm in radius, one liter tall. In units³ (a unit cube is a liter).
export const WATER_LITERS = Math.PI * (3.9 * CM) ** 2 * ((1000 / (Math.PI * 3.9 * 3.9)) * CM);
const A = 4; // half the beam
const PW = 0.86 * A; // pan width
const PIVOT_Z = 5.7;
const HANG = 3.7; // beam end to pan top
const PAN_DEPTH = 0.28;
const TRAY_Y = -2.75; // the tray's centre line, in front of the base
const label = (g) => (g >= 1000 ? (g % 1000 ? `${Math.floor(g / 1000)} kg ${g % 1000} g` : `${g / 1000} kg`) : `${g} g`);
const stamp = (g) => (g >= 1000 ? `${g / 1000}kg` : `${g}g`);

// The beam leans toward the heavier pan; any difference shows, and big ones lean all the way.
export function targetTilt(left, right) {
  const d = right - left;
  if (d === 0) return 0;
  const big = Math.max(left, right);
  const frac = Math.min(1, Math.abs(d) / Math.max(40, big * 0.25));
  return (Math.sign(d) * (2.6 + 9.4 * Math.sqrt(frac)) * Math.PI) / 180;
}

const CSS = `
.pb-icon { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
`;

export function mount(ctx) {
  const { group, canvas, on, requestRender, MAX_ANISO = 1 } = ctx;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const buzz = (n) => {
    try {
      if (!reduced() && navigator.vibrate) navigator.vibrate(n);
    } catch (_) {}
  };
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Pans">
<button class="tool" id="recordBtn" aria-pressed="false" aria-label="Show the brass on each pan" title="Show the brass on each pan"><svg class="pb-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M1.5 12s3.9-6.9 10.5-6.9S22.5 12 22.5 12s-3.9 6.9-10.5 6.9S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3.4"/></svg></button>
<button class="tool" id="clearBtn" aria-label="Empty both pans" title="Empty both pans"><svg class="pb-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.9 9.3A8.4 8.4 0 1 1 3.6 14.4"/><path d="M3.3 3.9v5.7h5.7"/></svg></button>
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    CSS,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');

  // ── MATERIALS ──
  const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2, ...o });
  const steel = phys(0xd4d6da, { metalness: 0.8, roughness: 0.3 });
  const darkSteel = phys(0x8e9198, { metalness: 0.7, roughness: 0.38 });
  const dish = phys(0xc9ccd1, { metalness: 0.85, roughness: 0.26 });
  const brass = phys(0xd2a43c, { metalness: 0.9, roughness: 0.3, clearcoat: 0.5 });
  const trayMat = new THREE.MeshStandardMaterial({ color: 0xe5e5ea, roughness: 0.62 });
  const wellMat = new THREE.MeshStandardMaterial({ color: 0xd1d1d6, roughness: 0.7 });
  const mesh = (geo, mat, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  };
  const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg).rotateX(Math.PI / 2);

  // A short stamp or tag, printed on a transparent plane.
  const texCache = new Map();
  function textTexture(text, color, w = 256, h = 128, weight = 800) {
    const key = `${text}|${color}|${w}|${h}|${weight}`;
    if (texCache.has(key)) return texCache.get(key);
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const g = cv.getContext('2d');
    g.clearRect(0, 0, w, h);
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = h * 0.7;
    g.font = `${weight} ${size}px Lexend, system-ui, sans-serif`;
    while (size > 8 && g.measureText?.(text)?.width > w * 0.92) g.font = `${weight} ${(size *= 0.9)}px Lexend, system-ui, sans-serif`;
    g.fillText(text, w / 2, h / 2);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = MAX_ANISO;
    texCache.set(key, t);
    return t;
  }
  const decal = (text, color, w, h) =>
    new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTexture(text, color), transparent: true, depthWrite: false, toneMapped: false }));

  // ── PIECES ── each built standing on z = 0, centred on x and y; w is its width along x, h its height
  function massModel(g) {
    const m = new THREE.Group();
    if (g <= 5) {
      // sheet weights: thin brass plates with a folded tab
      // 1 mm brass sheet, 0.7 as deep as it is wide
      const t = 0.1 * CM,
        w = Math.sqrt(g / BRASS_DENSITY / 0.1 / 0.7) * CM,
        d = w * 0.7;
      const plate = mesh(new RoundedBoxGeometry(w, d, t, 2, 0.01), brass);
      plate.position.z = t / 2;
      const tab = mesh(new THREE.BoxGeometry(w * 0.22, 0.02, w * 0.22), brass);
      tab.position.set(w * 0.3, d / 2 - 0.01, t + w * 0.11);
      const st = decal(stamp(g), '#5A4110', w * 0.66, w * 0.33);
      st.position.set(-w * 0.08, 0, t + 0.002);
      m.add(plate, tab, st);
      return { model: m, w, h: t + w * 0.22, d };
    }
    // knobbed cylinders of solid brass: this profile holds about 6.2 r³ of metal
    const r = Math.cbrt(g / BRASS_DENSITY / 6.2) * CM,
      w = 2 * r,
      h = w * 0.95,
      kr = w * 0.21,
      kh = w * 0.32;
    m.add(
      mesh(
        lathe([
          [0, 0],
          [r * 0.96, 0],
          [r, r * 0.06],
          [r, h - r * 0.06],
          [r * 0.94, h],
          [kr * 0.6, h],
          [kr * 0.55, h + kh * 0.4],
          [kr, h + kh * 0.55],
          [kr * 0.92, h + kh * 0.9],
          [0, h + kh],
        ]),
        brass,
      ),
    );
    const st = decal(stamp(g), '#5A4110', w * 0.86, w * 0.43);
    st.rotation.x = Math.PI / 2;
    st.position.set(0, -r - 0.004, h * 0.5);
    m.add(st);
    return { model: m, w, h: h + kh, d: w };
  }
  function objectModel(key) {
    const m = new THREE.Group();
    if (key === 'clip') {
      // a bent wire lying flat: three nested runs
      const w = 3.3 * CM,
        pts = [
          [-0.5, -0.06],
          [0.36, -0.06],
          [0.42, 0],
          [0.36, 0.08],
          [-0.42, 0.08],
          [-0.47, 0.01],
          [-0.42, -0.03],
          [0.28, -0.03],
          [0.32, 0.02],
          [0.28, 0.05],
          [-0.3, 0.05],
        ].map(([x, y]) => new V3(x * w, y * w * 3, 0.05 * CM));
      m.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.05 * CM, 6), phys(0x8e949c, { metalness: 0.9, roughness: 0.25 })));
      return { model: m, w, h: 0.03, d: w * 0.5 };
    }
    if (key === 'pencil') {
      const L = 19 * CM,
        r = 0.37 * CM;
      const body = mesh(new THREE.CylinderGeometry(r, r, L * 0.75, 6).rotateZ(Math.PI / 2), phys(0xf2b705));
      body.position.set(-L * 0.03, 0, r);
      const wood = mesh(new THREE.ConeGeometry(r, L * 0.14, 6).rotateZ(-Math.PI / 2), phys(0xe8c9a0, { clearcoat: 0 }));
      wood.position.set(L * 0.415, 0, r);
      const lead = mesh(new THREE.ConeGeometry(r * 0.32, L * 0.045, 12).rotateZ(-Math.PI / 2), phys(0x3a3d42));
      lead.position.set(L * 0.5 - L * 0.02, 0, r);
      const ferrule = mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.02, L * 0.08, 16).rotateZ(Math.PI / 2), steel);
      ferrule.position.set(-L * 0.445, 0, r);
      const eraser = mesh(new THREE.CylinderGeometry(r * 0.98, r * 0.98, L * 0.06, 16).rotateZ(Math.PI / 2), phys(0xe79aa5, { clearcoat: 0 }));
      eraser.position.set(-L * 0.515, 0, r);
      m.add(body, wood, lead, ferrule, eraser);
      return { model: m, w: L * 1.03, h: 2 * r, d: 2 * r };
    }
    if (key === 'apple') {
      const s = 8 * CM;
      const prof = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16,
          a = Math.PI * t;
        prof.push([s * 0.5 * Math.sin(a) * (1 - 0.1 * Math.cos(a)), s * 0.5 * (1 - Math.cos(a)) * 0.98 - (t > 0.92 ? (t - 0.92) * s * 0.6 : 0)]);
      }
      prof[0] = [0, s * 0.06];
      prof[16] = [0, s * 0.88];
      const fruit = mesh(lathe(prof, 40), phys(0xc8282e, { clearcoat: 1, clearcoatRoughness: 0.15 }));
      const stalk = mesh(new THREE.CylinderGeometry(0.012, 0.016, s * 0.18, 8).rotateX(Math.PI / 2), phys(0x5b3a1e, { clearcoat: 0 }));
      stalk.position.set(0.01, 0, s * 0.95);
      stalk.rotation.y = 0.25;
      const leaf = mesh(new THREE.SphereGeometry(s * 0.1, 12, 8), phys(0x4e8c2f));
      leaf.scale.set(1.4, 0.6, 0.25);
      leaf.position.set(s * 0.12, 0, s * 0.98);
      leaf.rotation.y = -0.4;
      m.add(fruit, stalk, leaf);
      return { model: m, w: s, h: s * 1.04, d: s };
    }
    if (key === 'book') {
      const w = 23 * CM,
        h = 2.5 * CM,
        d = 15.5 * CM;
      const cover = mesh(new RoundedBoxGeometry(w, d, h, 2, 0.02), phys(0x2b5bb8, { clearcoat: 0.8 }));
      cover.position.z = h / 2;
      const pages = mesh(new THREE.BoxGeometry(w * 0.95, d * 0.97, h * 0.7), new THREE.MeshStandardMaterial({ color: 0xf7f3ea, roughness: 0.85 }));
      pages.position.set(w * 0.025, 0, h / 2);
      m.add(cover, pages);
      return { model: m, w, h, d };
    }
    // the water bottle: exactly one liter of water in clear plastic, a cap and a label band
    const rw = 3.9 * CM, // the water's radius
      hw = 1000 / (Math.PI * 3.9 * 3.9) * CM, // one liter of it stands this high
      r = 4 * CM,
      floor = 0.2 * CM,
      body = floor + hw + 1.2 * CM,
      top = body + 6 * CM;
    const shell = mesh(
      lathe([
        [0, 0],
        [r * 0.92, 0],
        [r, r * 0.12],
        [r, body],
        [r * 0.62, body + 3.2 * CM],
        [r * 0.36, top - 2 * CM],
        [r * 0.36, top],
        [0, top],
      ]),
      new THREE.MeshPhysicalMaterial({ color: 0x9fd3ee, roughness: 0.06, clearcoat: 1, transparent: true, opacity: 0.42, depthWrite: false }),
    );
    shell.renderOrder = 2;
    const water = mesh(new THREE.CylinderGeometry(rw, rw, hw, 32).rotateX(Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x4fa3d6, roughness: 0.1, transparent: true, opacity: 0.55 }), false);
    water.position.z = floor + hw / 2;
    const cap = mesh(new THREE.CylinderGeometry(r * 0.42, r * 0.42, 2 * CM, 24).rotateX(Math.PI / 2), phys(0x2b4c8c));
    cap.position.z = top + 1 * CM;
    const band = mesh(new THREE.CylinderGeometry(r * 1.01, r * 1.01, 6 * CM, 32, 1, true).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf4f4f6, roughness: 0.6, side: THREE.DoubleSide }));
    band.position.z = body * 0.45;
    m.add(water, shell, cap, band);
    return { model: m, w: 2 * r, h: top + 2 * CM, d: 2 * r, water: Math.PI * rw * rw * hw };
  }
  const OBJECT_BY_KEY = Object.fromEntries(OBJECTS.map((o) => [o.key, o]));
  const specOf = (stock) => (stock.kind === 'mass' ? { kind: 'mass', g: stock.g } : { kind: 'object', key: stock.key, g: OBJECT_BY_KEY[stock.key].g });
  const nameOf = (it) => (it.kind === 'mass' ? `${label(it.g)} brass mass` : OBJECT_BY_KEY[it.key].name);
  // Real-size pieces can be a centimetre across. Each carries an invisible pad at least a fingertip
  // big in the room, so a 1 g sheet is as easy to pick up as a kilogram.
  const padMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
  function build(spec) {
    const b = spec.kind === 'mass' ? massModel(spec.g) : objectModel(spec.key);
    const pw = Math.max(b.w, 0.5),
      pd = Math.max(b.d, 0.5),
      ph = Math.max(b.h, 0.35);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(pw, pd, ph), padMat);
    pad.position.z = ph / 2;
    b.model.add(pad);
    b.model.traverse((o) => (o.userData.piece = b.model));
    return b;
  }

  // ── THE BALANCE ──
  const base = mesh(new RoundedBoxGeometry(A * 1.5, 1.9, 0.32, 3, 0.12), steel);
  base.position.z = 0.16;
  const column = mesh(new THREE.CylinderGeometry(0.17, 0.22, PIVOT_Z - 0.3, 28).rotateX(Math.PI / 2), steel);
  column.position.set(0, 0.2, (PIVOT_Z - 0.3) / 2 + 0.3);
  const head = mesh(new RoundedBoxGeometry(0.62, 0.5, 0.5, 3, 0.08), darkSteel);
  head.position.set(0, 0.2, PIVOT_Z - 0.1);
  group.add(base, column, head);
  // the level scale: a small arc behind the pointer, its middle mark longest
  const scaleR = 1.05;
  const arcPts = [];
  for (let i = 0; i <= 24; i++) {
    const a = -0.35 + (0.7 * i) / 24;
    arcPts.push(new V3(scaleR * Math.sin(a), 0.48, PIVOT_Z + scaleR * Math.cos(a)));
  }
  group.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts), 40, 0.018, 6), darkSteel, false));
  for (let k = -3; k <= 3; k++) {
    const a = k * 0.1,
      l = k ? 0.1 : 0.2;
    const tick = mesh(new THREE.BoxGeometry(k ? 0.02 : 0.035, 0.02, l), darkSteel, false);
    tick.position.set((scaleR + l / 2) * Math.sin(a), 0.48, PIVOT_Z + (scaleR + l / 2) * Math.cos(a));
    tick.rotation.y = a;
    group.add(tick);
  }
  // the beam, with a pointer standing up from the pivot
  const beam = new THREE.Group();
  beam.position.set(0, 0, PIVOT_Z);
  group.add(beam);
  beam.add(mesh(new RoundedBoxGeometry(2 * A + 0.3, 0.2, 0.26, 3, 0.09), steel));
  const pointer = mesh(new THREE.CylinderGeometry(0.02, 0.035, scaleR - 0.08, 10).rotateX(Math.PI / 2), phys(0x3a3d42));
  pointer.position.set(0, 0.3, (scaleR - 0.08) / 2);
  beam.add(pointer);
  const pivot = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.62, 24), phys(0xc8c9cd, { metalness: 0.75, roughness: 0.3 }));
  pivot.position.y = 0.05;
  beam.add(pivot);
  for (const sx of [-1, 1]) {
    const cap = mesh(new THREE.SphereGeometry(0.1, 16, 10), darkSteel);
    cap.position.x = sx * A;
    beam.add(cap);
  }
  // pans and their hangers hang straight down from the beam ends, whatever the tilt
  const pans = {};
  for (const side of ['L', 'R']) {
    const p = new THREE.Group();
    group.add(p);
    const bowl = mesh(
      lathe([
        [0, -PAN_DEPTH],
        [PW * 0.32, -PAN_DEPTH],
        [PW * 0.45, -PAN_DEPTH * 0.6],
        [PW * 0.5, 0],
        [PW * 0.5 - 0.03, 0.02],
        [PW * 0.45, -PAN_DEPTH * 0.45],
        [PW * 0.3, -PAN_DEPTH + 0.05],
        [0, -PAN_DEPTH + 0.05],
      ], 64),
      dish,
    );
    p.add(bowl);
    // a ring hangs from the beam end on a short rod; three straight wires drop from it to the rim,
    // so the space over the pan is clear for a pile
    const ringZ = HANG - 0.35,
      ringR = PW * 0.48;
    const ring = mesh(new THREE.TorusGeometry(ringR, 0.025, 8, 64), darkSteel, false);
    ring.position.z = ringZ;
    const rod = mesh(new THREE.CylinderGeometry(0.03, 0.03, HANG - ringZ, 8).rotateX(Math.PI / 2), darkSteel, false);
    rod.position.z = (HANG + ringZ) / 2;
    p.add(ring, rod);
    for (let k = 0; k < 3; k++) {
      const a = (k * 2 * Math.PI) / 3 - Math.PI / 2;
      const spoke = mesh(new THREE.CylinderGeometry(0.015, 0.015, ringR, 6).rotateZ(Math.PI / 2).translate(ringR / 2, 0, 0), darkSteel, false);
      spoke.position.z = ringZ;
      spoke.rotation.z = a;
      const wire = mesh(new THREE.CylinderGeometry(0.012, 0.012, ringZ, 6).rotateX(Math.PI / 2), darkSteel, false);
      wire.position.set(Math.cos(a) * ringR, Math.sin(a) * ringR, ringZ / 2);
      p.add(spoke, wire);
    }
    const items = new THREE.Group();
    items.position.z = -PAN_DEPTH + 0.05;
    p.add(items);
    // the brass on this pan, printed under it when the record is on
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
    tag.rotation.x = Math.PI / 2;
    tag.position.set(0, -0.2, -PAN_DEPTH - 0.5);
    tag.visible = false;
    p.add(tag);
    pans[side] = { group: p, items, tag, list: [] };
  }

  // ── THE TRAY ── a shelf of things to weigh behind a row of brass, in front of the balance
  const trayW = 2 * A + 1.6,
    trayD = 2.6;
  const tray = mesh(new RoundedBoxGeometry(trayW, trayD, 0.22, 3, 0.08), trayMat);
  tray.position.set(0, TRAY_Y, 0.11);
  group.add(tray);
  // A rail along the tray's front, tipped back like a shelf edge, prints each brass piece's mass in front of
  // it. The stamp on the brass itself is true to size and too small to read from a seat.
  const RAIL_Y = TRAY_Y - trayD / 2 - 0.1,
    LEAN = 1.12;
  const rail = mesh(new RoundedBoxGeometry(trayW, 0.46, 0.06, 2, 0.025), phys(0xfbfaf7, { roughness: 0.45 }));
  rail.rotation.x = LEAN;
  rail.position.set(0, RAIL_Y, 0.24);
  group.add(rail);
  const stocks = [];
  const objRow = TRAY_Y + 0.4,
    massRow = TRAY_Y - 0.8;
  // things to weigh sit side by side at their real widths, evenly spaced across the tray
  // (all but the water bottle: it is taller than the pans are high, and in the tray it hid the brass, so it
  // waits at the back left, on the balance's own base)
  const objs = OBJECTS.map((o) => build({ kind: 'object', key: o.key }));
  const inTray = objs.filter((b, i) => OBJECTS[i].key !== 'bottle');
  const gap = (trayW - 1.6 - inTray.reduce((a, b) => a + b.w, 0)) / (inTray.length - 1);
  let ox = -trayW / 2 + 0.8;
  OBJECTS.forEach((o, i) => {
    const b = objs[i];
    if (o.key === 'bottle') b.model.position.set(-1.45, 0.3, 0.32);
    else {
      b.model.position.set(ox + b.w / 2, objRow, 0.22);
      ox += b.w + gap;
    }
    b.model.userData.stock = { kind: 'object', key: o.key };
    b.model.userData.h = b.h;
    group.add(b.model);
    stocks.push(b.model);
  });
  MASSES.forEach((g, i) => {
    const well = mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.02, 32).rotateX(Math.PI / 2), wellMat, false);
    const x = -trayW / 2 + 0.6 + (i * (trayW - 1.2)) / 9;
    well.position.set(x, massRow, 0.225);
    group.add(well);
    const b = build({ kind: 'mass', g });
    b.model.position.set(x, massRow, 0.235);
    const print = decal(label(g), '#1D1D1F', 0.84, 0.42);
    print.rotation.x = LEAN;
    print.position.set(x, RAIL_Y - 0.036, 0.255);
    group.add(print);
    b.model.userData.stock = { kind: 'mass', g };
    b.model.userData.h = b.h;
    group.add(b.model);
    stocks.push(b.model);
  });

  // ── STATE ──
  let nextId = 1,
    recordOn = false,
    theta = 0,
    omega = 0,
    lastItem = null;
  const total = (side) => pans[side].list.reduce((a, it) => a + it.g, 0);
  const brassOn = (side) => pans[side].list.filter((it) => it.kind === 'mass').reduce((a, it) => a + it.g, 0);

  function makeItem(spec) {
    const it = { id: nextId++, ...spec };
    Object.assign(it, build(spec));
    it.model.userData.item = it;
    return it;
  }
  // Pieces sit in rows across the pan's floor, rows from front to back; when the floor is full the next
  // layer rests on top of the last. A pan is full at PAN_MAX pieces, or when a pile would reach the hangers.
  const FLOOR = PW * 0.39, // half the side of the square that fits inside the dish
    PILE = HANG - 0.55; // just under the hanger ring
  function arrange(list) {
    const at = [];
    let i = 0,
      base = 0;
    while (i < list.length) {
      const rows = [];
      let depth = 0;
      while (i < list.length) {
        const row = [];
        let w = 0,
          d = 0;
        while (i < list.length && (!row.length || w + 0.05 + list[i].w <= 2 * FLOOR)) {
          w += (row.length ? 0.05 : 0) + list[i].w;
          d = Math.max(d, list[i].d);
          row.push(list[i++]);
        }
        if (rows.length && depth + 0.05 + d > 2 * FLOOR) {
          i -= row.length;
          break;
        }
        rows.push({ row, w, d });
        depth += (rows.length > 1 ? 0.05 : 0) + d;
      }
      let y = depth / 2,
        top = base;
      for (const { row, w, d } of rows) {
        let x = -w / 2;
        for (const it of row) {
          at.push([it, x + it.w / 2, y - d / 2, base]);
          top = Math.max(top, base + it.h);
          x += it.w + 0.05;
        }
        y -= d + 0.05;
      }
      base = top;
    }
    return { at, top: base };
  }
  function layout(side) {
    const p = pans[side];
    for (const [it, x, y, z] of arrange(p.list).at) {
      it.model.position.set(x, y, z);
      if (it.model.parent !== p.items) p.items.add(it.model);
    }
  }
  function addTo(side, it) {
    if (pans[side].list.length >= PAN_MAX || arrange([...pans[side].list, it]).top > PILE) return false;
    pans[side].list.push(it);
    layout(side);
    return true;
  }
  function takeOut(it) {
    for (const side of ['L', 'R']) {
      const i = pans[side].list.indexOf(it);
      if (i >= 0) {
        pans[side].list.splice(i, 1);
        it.model.parent?.remove(it.model);
        layout(side);
        return side;
      }
    }
    return null;
  }
  const sideOf = (it) => (pans.L.list.includes(it) ? 'L' : pans.R.list.includes(it) ? 'R' : null);
  function putAway(it) {
    takeOut(it);
    it.model.parent?.remove(it.model);
    if (lastItem === it) lastItem = null;
  }

  function placePans() {
    beam.rotation.y = theta;
    for (const [side, sx] of [
      ['L', -1],
      ['R', 1],
    ]) {
      // the beam end, then straight down to the pan
      pans[side].group.position.set(sx * A * Math.cos(theta), 0, PIVOT_Z - sx * A * Math.sin(theta) - HANG);
    }
  }
  function drawTags() {
    for (const side of ['L', 'R']) {
      const g = brassOn(side),
        tag = pans[side].tag;
      tag.visible = recordOn && g > 0;
      if (tag.visible) {
        tag.material.map = textTexture(g >= 1000 && g % 1000 ? `${label(g)} · ${g} g` : label(g), '#3A3D42', 512, 128);
        tag.material.needsUpdate = true;
      }
    }
  }
  let liveTimer = 0;
  function changed() {
    if (reduced()) {
      theta = targetTilt(total('L'), total('R'));
      omega = 0;
    }
    placePans();
    drawTags();
    $('recordBtn').setAttribute('aria-pressed', String(recordOn));
    requestRender();
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      const d = total('R') - total('L');
      const what = (side) => (pans[side].list.length ? pans[side].list.map(nameOf).join(', ') : 'nothing');
      live.textContent =
        (d === 0 ? (total('L') ? 'Level. ' : 'Both pans empty. ') : d > 0 ? 'The right pan is heavier. ' : 'The left pan is heavier. ') +
        `Left pan: ${what('L')}. Right pan: ${what('R')}.` +
        (recordOn ? ` Brass on the left ${label(brassOn('L'))}, on the right ${label(brassOn('R'))}.` : '');
    }, 500);
  }
  // A tap on the tray sets a thing to weigh on the left pan and a brass mass on the right.
  function tapStock(stock) {
    const spec = specOf(stock),
      side = spec.kind === 'mass' ? 'R' : 'L';
    const it = makeItem(spec);
    if (!addTo(side, it)) return null;
    lastItem = it;
    buzz(6);
    changed();
    return it;
  }
  function clearAll() {
    for (const it of [...pans.L.list, ...pans.R.list]) putAway(it);
    buzz(8);
    changed();
  }
  $('recordBtn').addEventListener('click', () => {
    recordOn = !recordOn;
    changed();
  });
  $('clearBtn').addEventListener('click', clearAll);

  // ── POINTER ──
  const caster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function toRay(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ctx.localRay(caster, ndc);
  }
  // The piece under a point: anything on a pan, or a piece in the tray. ctx.hits takes the local ray
  // back into the room, where the meshes are.
  function pieceAt(cx, cy) {
    group.updateMatrixWorld(true);
    toRay(cx, cy);
    const targets = [...pans.L.list, ...pans.R.list].map((it) => it.model).concat(stocks);
    for (const h of ctx.hits(caster, targets, true)) {
      const m = h.object.userData.piece;
      if (m?.userData.item && sideOf(m.userData.item)) return { item: m.userData.item };
      if (m?.userData.stock) return { stock: m.userData.stock };
    }
    return null;
  }
  // Where a held piece is, in the upright plane through the pans.
  const panPlane = new THREE.Plane(new V3(0, 1, 0), 0);
  function planeAt(cx, cy) {
    toRay(cx, cy);
    return caster.ray.intersectPlane(panPlane, new V3());
  }
  // The pan a point is over: near it across, and between the pan and most of the way up its hangers.
  function sideAt(p) {
    if (!p) return null;
    for (const side of ['L', 'R']) {
      const c = pans[side].group.position;
      if (Math.abs(p.x - c.x) < PW * 0.62 && p.z > c.z - 0.9 && p.z < c.z + HANG * 0.9) return side;
    }
    return null;
  }
  function overTray(cx, cy) {
    toRay(cx, cy);
    const p = caster.ray.intersectPlane(new THREE.Plane(new V3(0, 0, 1), -0.22), new V3());
    return !!p && Math.abs(p.x) < trayW / 2 + 0.3 && Math.abs(p.y - TRAY_Y) < trayD / 2 + 0.4;
  }

  let drag = null;
  on('pointerdown', (e) => {
    if (drag) return;
    const h = pieceAt(e.clientX, e.clientY);
    if (!h) return;
    drag = { ...h, id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  });
  on('pointermove', (e) => {
    if (!drag) {
      if (e.pointerType === 'mouse') canvas.style.cursor = pieceAt(e.clientX, e.clientY) ? 'grab' : '';
      return;
    }
    if (e.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
      drag.moved = true;
      // a piece pulled out of the tray comes up under the finger
      if (drag.stock) {
        drag.it = makeItem(specOf(drag.stock));
        drag.fresh = true;
      } else {
        drag.it = drag.item;
        drag.from = takeOut(drag.it);
      }
      group.add(drag.it.model);
      changed();
    }
    const p = planeAt(e.clientX, e.clientY);
    if (p) drag.it.model.position.set(p.x, 0, p.z - drag.it.h / 2);
    requestRender();
  });
  function endDrag(e, cancelled = false) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.moved) {
      if (d.stock && !cancelled) tapStock(d.stock);
      return;
    }
    const it = d.it;
    group.remove(it.model);
    const side = cancelled ? null : sideAt(planeAt(e.clientX, e.clientY));
    if (!cancelled && overTray(e.clientX, e.clientY)) putAway(it), buzz(6);
    else if (side && addTo(side, it)) (lastItem = it), buzz(8);
    else if (!d.fresh && d.from && addTo(d.from, it)) lastItem = it;
    else putAway(it);
    changed();
  }
  on('pointerup', (e) => endDrag(e));
  on('pointercancel', (e) => endDrag(e, true));
  on('pointerleave', () => {
    canvas.style.cursor = '';
  });
  // Left and right arrows move the last piece touched to that pan; Delete puts it back in the tray.
  on('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const to = { ArrowLeft: 'L', ArrowRight: 'R' }[e.key];
    if (to && lastItem && sideOf(lastItem)) {
      const from = takeOut(lastItem);
      if (!addTo(to, lastItem)) addTo(from, lastItem);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && lastItem && sideOf(lastItem)) putAway(lastItem);
    else return;
    e.preventDefault();
    changed();
  });

  changed();

  // A damped swing toward the target: heavy pans take their time and settle.
  function tick(now, dt) {
    const target = targetTilt(total('L'), total('R'));
    if (reduced() || (Math.abs(theta - target) < 0.0004 && Math.abs(omega) < 0.002)) {
      if (theta !== target) (theta = target), (omega = 0), placePans();
      return false;
    }
    const step = Math.min(0.035, dt || 0.016);
    omega += (-(theta - target) * 16 - omega * 5.2) * step;
    theta += omega * step;
    placePans();
    return true;
  }

  const box = new THREE.Box3(new V3(-A - PW / 2 - 0.2, TRAY_Y - trayD / 2 - 0.4, 0), new V3(A + PW / 2 + 0.2, 1.0, PIVOT_Z + scaleR + 0.4));
  return {
    bounds: () => box,
    // Look at it from the front and a little above, the way it is read.
    focusElevation: 0.32,
    faceForward: true,
    directTap: (x, y) => !!pieceAt(x, y),
    save: () => ({
      left: pans.L.list.map(nameOf),
      right: pans.R.list.map(nameOf),
      leftGrams: total('L'),
      rightGrams: total('R'),
      brassLeft: brassOn('L'),
      brassRight: brassOn('R'),
      level: total('L') === total('R'),
      tilt: targetTilt(total('L'), total('R')),
      record: recordOn,
    }),
    targets: () => {
      const t = {};
      stocks.forEach((m) => {
        const s = m.userData.stock;
        t[s.kind === 'mass' ? 'g' + s.g : s.key] = m.position.clone().setZ(m.position.z + Math.max(0.03, m.userData.h * 0.6));
      });
      for (const side of ['L', 'R']) {
        const c = pans[side].group.position;
        t['pan' + side] = new V3(c.x, 0, c.z + 0.5);
        const inv = group.matrixWorld.clone().invert();
        pans[side].list.forEach((it, i) => {
          const c = it.model.getWorldPosition(new V3()).applyMatrix4(inv);
          t[side + i] = c.setZ(c.z + it.h * 0.6);
        });
      }
      t.tray = new V3(0, TRAY_Y, 0.25);
      return t;
    },
    tick,
    leave() {
      drag = null;
      canvas.style.cursor = '';
    },
  };
}
