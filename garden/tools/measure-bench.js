// Native Garden Measure Bench, rebuilt from apps/measure-bench/index.html with real instruments (Will, Dec 19).
// A floor instrument: catalog row ['measure-bench', 'Measure Bench', 0].
// Coordinates are local to ctx.group: x runs right, y away from the viewer, z up.
//
// Scale: one Garden unit is one decimetre, 10 cm, so the Garden's unit cube is one litre (Will, Dec 19).
// A 12 in ruler is 3.048 units, a yardstick 9.144, a meter stick 10, and the tape pulls out to 3 m,
// 30 units. The model below works in centimetres; the bench group scales it to Garden units, and the
// pointer, bounds and targets convert back.
//
// Anchor: every instrument's zero sits at the local origin, the front-left corner (Will's stacking
// rule: rulers anchor front-left, and that is their zero). The front instrument lies along x from 0,
// its graduated edge toward the back. The things to measure, enamel bars as in the original
// (A crimson, B royal blue, C amber), lie behind it, starting at zero. An optional second instrument
// lies behind the bars, its graduated edge toward them, as the original's top ruler did.
//
// Kept from the original: one to three bars; drag a bar's end to stretch it, or its middle to slide
// it off zero; ends stop on the instrument's finest mark; a second instrument reads the same bars in
// another unit; the measure stays hidden until the eye is pressed. The unit dial becomes the choice of
// instrument: inches and feet on the ruler, yardstick and tape; centimetres and millimetres on the
// ruler, meter stick and tape; metres on the meter stick and tape; paper clips on a row of thirty
// clips laid end to end. The ruler and the tape carry both
// systems, one on each edge; the turn button puts the other edge against the bars.
import * as THREE from 'three';

const V3 = THREE.Vector3;
export const IN = 2.54; // centimetres in an inch
export const CM = 0.1; // Garden units in a centimetre: one unit is a decimetre
export const CLIP = 3.2; // a standard paper clip, end to end
export const TAPE_MIN = 30,
  TAPE_MAX = 300;
// Each instrument: its length, width (y), thickness (z), the scales it carries (the first faces the
// bars until the instrument is turned), and the finest inch mark it prints.
export const INSTRUMENTS = {
  ruler: { len: 12 * IN, w: 3.2, h: 0.22, scales: ['in', 'cm'], inStep: 1 / 16, name: 'ruler' },
  yardstick: { len: 36 * IN, w: 3.2, h: 0.6, scales: ['in'], inStep: 1 / 8, name: 'yardstick' },
  meter: { len: 100, w: 3.2, h: 0.7, scales: ['cm'], name: 'meter stick' },
  tape: { len: null, w: 2.5, h: 0.06, scales: ['in', 'cm'], inStep: 1 / 16, name: 'tape measure' },
  // a non-standard unit (Will, Dec 19): thirty paper clips laid end to end, no gaps, no overlaps
  clips: { len: 30 * CLIP, w: 0.8, h: 0.1, scales: ['clip'], name: 'paper clips' },
};
export const KINDS = Object.keys(INSTRUMENTS);
export const MAX_BARS = 3;
const BAR_W = 1.6, // across (y)
  BAR_H = 1.0, // tall (z)
  GAP = 0.7, // between an instrument's edge and the first bar
  PITCH = 2.4, // bar to bar
  MIN_LEN = 0.5;
const CASE = { x: 7.2, y: 4.2, z: 7.0 }; // the tape's case, which sits past the end of the blade
const BAR_COLOURS = [0xdc143c, 0x4169e1, 0xe8a02e];
const BAR_NAMES = ['A', 'B', 'C'];

// The finest mark of a scale, in centimetres.
export const markOf = (scale, inst) => (scale === 'cm' ? 0.1 : scale === 'clip' ? CLIP : (INSTRUMENTS[inst].inStep || 1 / 8) * IN);
// One whole unit of a scale: a centimetre, an inch or a clip.
const wholeOf = (scale) => (scale === 'cm' ? 1 : scale === 'clip' ? CLIP : IN);
export const snapTo = (x, mark) => Math.round(x / mark) * mark;

// A length read against a scale's marks: the nearest mark, with ≈ when the bar ends between marks.
const VULGAR = { '1/2': '½', '1/4': '¼', '3/4': '¾', '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞' };
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
export function reading(cm, scale, inst) {
  const mark = markOf(scale, inst);
  const n = Math.round(cm / mark + 1e-9);
  const exact = Math.abs(cm - n * mark) < 1e-6;
  let text;
  if (scale === 'clip') text = `${n} ${n === 1 ? 'clip' : 'clips'}`;
  else if (scale === 'cm') {
    const mm = n; // mark is a millimetre
    text = (mm % 10 === 0 ? String(mm / 10) : (mm / 10).toFixed(1)) + ' cm';
  } else {
    const den = Math.round(1 / (INSTRUMENTS[inst].inStep || 1 / 8));
    const whole = Math.floor(n / den),
      rem = n % den;
    if (!rem) text = `${whole} in`;
    else {
      const g = gcd(rem, den),
        f = `${rem / g}/${den / g}`;
      const fr = VULGAR[f] || ` ${f}`;
      text = whole ? `${whole}${fr} in` : `${fr.trim()} in`;
    }
  }
  return { text: (exact ? '' : '≈ ') + text, exact, marks: n };
}

const ICON = (body, w = 24) =>
  `<svg width="${w}" height="24" viewBox="0 0 ${w} 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
// Pictures of the four instruments, at their true lengths relative to each other where they fit.
const PICS = {
  ruler: '<rect x="6" y="9" width="12" height="6" rx="0.6"/><path d="M9 9v2.4M12 9v3.4M15 9v2.4" stroke-width="1.2"/>',
  yardstick: '<rect x="1.5" y="9" width="21" height="6" rx="0.6"/><path d="M5 9v2.4M8.5 9v2.4M12 9v3.4M15.5 9v2.4M19 9v2.4" stroke-width="1.2"/><path d="M8.5 15v-1.6M15.5 15v-1.6" stroke-width="1.2"/>',
  meter: '<rect x="1" y="9" width="22" height="6" rx="0.6"/><path d="M3.2 9v2.4M5.4 9v2.4M7.6 9v2.4M9.8 9v2.4M12 9v3.4M14.2 9v2.4M16.4 9v2.4M18.6 9v2.4M20.8 9v2.4" stroke-width="1.1"/><path d="M1 9v6M23 9v6" stroke-width="2.4"/>',
  clips: '<path d="M7 9.5h12.2a2.3 2.3 0 0 1 0 4.6H4.6a2.3 2.3 0 0 1 0-4.6H16" stroke-width="1.3"/><path d="M8.5 11.8h8" stroke-width="1.3"/>',
  tape: '<rect x="13" y="5" width="9.5" height="11" rx="2.6"/><circle cx="17.75" cy="10.5" r="2.2"/><path d="M13 14.6H2.5v-1.6" stroke-width="2"/><path d="M5.5 14.6v-1.4M8.5 14.6v-1.4" stroke-width="1"/>',
};
const instButtons = (slot) =>
  KINDS.map(
    (k) =>
      `<button class="tool" id="${slot}-${k}" aria-pressed="false" aria-label="${INSTRUMENTS[k].name}" title="${INSTRUMENTS[k].name}">${ICON(PICS[k])}</button>`,
  ).join('');
const BAR = '<rect x="3" y="9.5" width="13" height="5" rx="1.2" fill="currentColor"/>';
const CSS = `
.mb-record { padding: 4px 14px; border-radius: 16px; background: #f9f9f8e0; border: 1px solid #fff9; box-shadow: 0 2px 6px #463f3210, 0 10px 27px #463f320c; backdrop-filter: blur(16px); font-size: 19px; font-weight: 900; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; display: grid; gap: 2px; }
.mb-record .row { display: flex; gap: 0.5em; align-items: center; white-space: nowrap; }
.mb-record .sw { width: 7px; height: 18px; border-radius: 2px; }
.mb-record .op { color: #aeaeb2; font-weight: 400; }
#back[hidden] { display: none; }
`;

export function mount(ctx) {
  const { group: room, canvas, on, requestRender, MAX_ANISO = 1 } = ctx;
  // Everything below is built and moved in centimetres inside this group, which shows it at Garden scale.
  const group = new THREE.Group();
  group.scale.setScalar(CM);
  room.add(group);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const buzz = (n) => {
    try {
      if (!reduced() && navigator.vibrate) navigator.vibrate(n);
    } catch (_) {}
  };

  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Instrument">${instButtons('front')}</div>
<div class="tools" role="group" aria-label="Second instrument">
<button class="tool" id="twoBtn" aria-pressed="false" aria-label="A second instrument" title="A second instrument">${ICON('<rect x="2" y="4" width="20" height="5" rx="0.6"/><rect x="2" y="15" width="20" height="5" rx="0.6"/><path d="M5 9v-1.8M9 9v-1.8M13 9v-1.8M17 9v-1.8M5 15v1.8M9 15v1.8M13 15v1.8M17 15v1.8" stroke-width="1.1"/>')}</button>
<button class="tool" id="turnBtn" aria-label="Turn to the other edge" title="Turn to the other edge">${ICON('<rect x="3" y="8" width="13" height="8" rx="0.6"/><path d="M6 8v2.2M9.5 8v2.2M13 8v2.2M6 16v-1.4M8.2 16v-1.4M10.4 16v-1.4M12.6 16v-1.4" stroke-width="1.1"/><path d="M19.5 7.5v9M17.5 9.5l2-2 2 2M17.5 14.5l2 2 2-2"/>')}</button>
</div>
<div class="tools" id="back" role="group" aria-label="Instrument behind" hidden>${instButtons('back')}</div>
<div class="tools" role="group" aria-label="Bars">
<button class="tool" id="addBar" aria-label="Add a bar" title="Add a bar">${ICON(BAR + '<path d="M19 9v6M16 12h6" stroke-width="2"/>')}</button>
<button class="tool" id="dropBar" aria-label="Take away a bar" title="Take away a bar">${ICON(BAR + '<path d="M16 12h6" stroke-width="2"/>')}</button>
</div>
<div class="tools" role="group" aria-label="Measure">
<button class="tool" id="recordBtn" aria-pressed="false" aria-label="Show the measure" title="Show the measure">${ICON('<path d="M1.5 12s3.9-6.9 10.5-6.9S22.5 12 22.5 12s-3.9 6.9-10.5 6.9S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3.4"/>')}</button>
<button class="tool" id="resetBtn" aria-label="Start again" title="Start again">${ICON('<path d="M3.9 9.3A8.4 8.4 0 1 1 3.6 14.4"/><path d="M3.3 3.9v5.7h5.7"/>')}</button>
</div>
</div>
<div class="record mb-record" id="record" hidden></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    CSS,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');

  // ── MATERIALS ── steel, birch, maple, brass, yellow tape steel, black rubber, cube enamel
  const grain = (base, line) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 64);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 46; i++) {
      g.strokeStyle = line;
      g.globalAlpha = 0.05 + rnd() * 0.12;
      g.lineWidth = 0.6 + rnd() * 1.8;
      const y = rnd() * 64,
        a = (rnd() - 0.5) * 3;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(170, y + a, 340, y - a, 512, y);
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = MAX_ANISO;
    return t;
  };
  const wood = (base, line, colour) =>
    new THREE.MeshPhysicalMaterial({ color: colour, map: grain(base, line), roughness: 0.62, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const MATS = {
    // Part matte, so its numbers read along the whole edge from any angle.
    ruler: new THREE.MeshPhysicalMaterial({ color: 0xd9dce1, metalness: 0.35, roughness: 0.42, anisotropy: 0.8, clearcoat: 0.3, clearcoatRoughness: 0.25 }),
    yardstick: wood('#efd9b0', '#9c6b34', 0xffffff),
    meter: wood('#e8c28a', '#8a5522', 0xffffff),
    tape: new THREE.MeshPhysicalMaterial({ color: 0xf4c21b, metalness: 0.25, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.15 }),
  };
  const brass = new THREE.MeshPhysicalMaterial({ color: 0xc9a24a, metalness: 0.9, roughness: 0.3, clearcoat: 0.4 });
  const chrome = new THREE.MeshPhysicalMaterial({ color: 0xe6e8ec, metalness: 1, roughness: 0.14 });
  const rubber = new THREE.MeshPhysicalMaterial({ color: 0x222224, roughness: 0.82, metalness: 0 });
  const barMats = BAR_COLOURS.map(
    (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12, emissive: 0xffffff, emissiveIntensity: 0 }),
  );
  const mesh = (geo, mat, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  };

  // ── PRINTED SCALES ── tiles of at most TILE cm, PX pixels to the centimetre, so a millimetre mark
  // stays crisp close up and a 3 m tape never needs one huge texture.
  const TILE = 32,
    PX = 64;
  const INK = 'rgba(22,24,28,0.9)',
    RED = 'rgb(196,22,40)';
  // Draw one scale along one edge of a tile covering [x0, x0 + span] of an instrument w wide.
  function drawScale(g, inst, scale, edgeTop, x0, span, w, len) {
    const H = w * PX;
    const X = (x) => (x - x0) * PX;
    const tick = (x, frac, wide) => {
      if (x < x0 - 0.2 || x > x0 + span + 0.2) return;
      const L = frac * w * PX;
      g.lineWidth = (wide ? 0.026 : 0.013) * PX;
      g.beginPath();
      g.moveTo(X(x), edgeTop ? 0 : H);
      g.lineTo(X(x), edgeTop ? L : H - L);
      g.stroke();
    };
    const number = (x, text, size, colour, depth) => {
      const half = text.length * 0.3 * size;
      const cx = Math.min(len - half - 0.05, Math.max(half + 0.05, x));
      if (cx + half < x0 - 1 || cx - half > x0 + span + 1) return;
      g.fillStyle = colour;
      g.font = `800 ${size * PX}px Lexend, system-ui, sans-serif`;
      g.fillText(text, X(cx), edgeTop ? depth * PX : H - depth * PX);
    };
    g.strokeStyle = INK;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // A dual instrument shares its width: each scale uses its own half.
    const dual = INSTRUMENTS[inst].scales.length > 1;
    const reach = dual ? 0.5 : 0.95;
    const major = dual ? 0.5 : 0.62;
    if (scale === 'cm') {
      const n = Math.round(len * 10);
      for (let mm = 0; mm <= n; mm++) {
        const x = mm / 10;
        tick(x, reach * (mm % 10 === 0 ? major : mm % 5 === 0 ? major * 0.7 : major * 0.48), mm % 10 === 0);
      }
      const cmSize = dual ? 0.5 : 0.62;
      for (let c = 1; c <= Math.floor(len + 1e-6); c++) {
        const tens = c % 10 === 0;
        const red = tens && inst !== 'ruler';
        number(c, String(c), tens && inst === 'meter' ? cmSize * 1.25 : cmSize, red ? RED : INK, reach * w * major + cmSize * 0.62);
      }
    } else {
      const den = Math.round(1 / INSTRUMENTS[inst].inStep);
      const n = Math.round((len / IN) * den);
      for (let k = 0; k <= n; k++) {
        const x = (k / den) * IN;
        const f = major * (k % den === 0 ? 1 : k % (den / 2) === 0 ? 0.8 : k % (den / 4) === 0 ? 0.64 : den >= 16 && k % (den / 8) === 0 ? 0.48 : 0.36);
        tick(x, reach * f, k % den === 0);
      }
      const inSize = dual ? 0.55 : 0.8;
      for (let i = 1; i <= Math.floor(len / IN + 1e-6); i++) {
        const foot = i % 12 === 0;
        number(i * IN, String(i), inSize, foot ? RED : INK, reach * w * major + inSize * 0.62);
      }
    }
  }
  const tiles = new Map(); // key -> { tex, canvas }
  function tileTexture(inst, facing, faceTop, i) {
    const key = [inst, facing, faceTop, i].join(':');
    if (tiles.has(key)) return tiles.get(key);
    const I = INSTRUMENTS[inst];
    const len = inst === 'tape' ? TAPE_MAX : I.len;
    const x0 = i * TILE,
      span = Math.min(TILE, len - x0);
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(TILE * PX);
    cv.height = Math.round(I.w * PX);
    const g = cv.getContext('2d');
    const other = I.scales.find((s) => s !== facing);
    const paint = () => {
      g.clearRect(0, 0, cv.width, cv.height);
      drawScale(g, inst, facing, faceTop, x0, span, I.w, len);
      if (other) drawScale(g, inst, other, !faceTop, x0, span, I.w, len);
      tex.needsUpdate = true;
      requestRender();
    };
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = MAX_ANISO;
    tex.generateMipmaps = true;
    paint();
    document.fonts?.ready.then(paint);
    const t = { tex, paint };
    tiles.set(key, t);
    return t;
  }

  // ── AN INSTRUMENT ── built on demand for one slot; the tape is rebuilt as it is pulled out
  // One Gem paper clip, lying flat: in at the middle, round the small loop, back along the top,
  // round the far end, along the bottom and round the big loop.
  const clipGeo = (() => {
    const L = CLIP - 0.1,
      Wd = 0.8,
      r = 0.045;
    const pts = [
      [0.26, -0.16], [0.8, -0.16], [0.88, 0.06], [0.79, 0.3], [0.12, 0.3], [0.02, 0.02], [0.11, -0.44],
      [0.9, -0.44], [0.99, 0.0], [0.9, 0.46], [0.32, 0.46],
    ].map(([x, y]) => new V3(0.05 + x * L, y * Wd + Wd / 2, r));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, r, 8);
  })();
  const clipMats = [
    new THREE.MeshPhysicalMaterial({ color: 0xc9ced6, metalness: 1, roughness: 0.22 }),
    new THREE.MeshPhysicalMaterial({ color: 0xaab1bb, metalness: 1, roughness: 0.3 }),
  ];
  function buildInstrument(inst, slot) {
    const I = INSTRUMENTS[inst];
    const root = new THREE.Group();
    if (inst === 'clips') {
      // alternate shades so the clips can be counted; nothing printed, nothing to read but the clips
      const n = Math.round(I.len / CLIP);
      for (let i = 0; i < n; i++) {
        const c = mesh(clipGeo, clipMats[i % 2]);
        c.position.x = i * CLIP;
        root.add(c);
      }
      return { root, body: new THREE.Object3D(), prints: [], inst, slot };
    }
    const body = mesh(new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5), MATS[inst]);
    root.add(body);
    const prints = [];
    for (let i = 0; i * TILE < (inst === 'tape' ? TAPE_MAX : I.len); i++) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0),
        new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      );
      m.renderOrder = 2;
      m.userData.i = i;
      root.add(m);
      prints.push(m);
    }
    const parts = { root, body, prints, inst, slot };
    if (inst === 'meter') {
      // brass end caps, flush with the ends: the scale starts at the cap
      const cap = () => mesh(new THREE.BoxGeometry(1.2, I.w + 0.06, I.h + 0.06).translate(0, I.w / 2, I.h / 2), brass);
      parts.caps = [cap(), cap()];
      parts.caps[0].position.x = 0.6;
      parts.caps[1].position.x = I.len - 0.6;
      root.add(...parts.caps);
    }
    if (inst === 'tape') {
      // the hook stands up at zero; the case sits past the end of the blade
      const hook = mesh(new THREE.BoxGeometry(0.1, I.w + 0.3, 0.9).translate(-0.05, I.w / 2, 0.45), chrome);
      const cs = new THREE.Group();
      const shell = mesh(new THREE.BoxGeometry(CASE.x, CASE.y, CASE.z).translate(CASE.x / 2, 0, CASE.z / 2), rubber);
      const plate = mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.2, 48).translate(0, 0, 0), chrome);
      plate.position.set(CASE.x / 2 + 0.3, -CASE.y / 2 - 0.08, CASE.z / 2 + 0.2);
      const lock = mesh(new THREE.BoxGeometry(1.6, 1.4, 0.6).translate(0, 0, 0.3), MATS.tape);
      lock.position.set(1.6, 0, CASE.z);
      cs.add(shell, plate, lock);
      cs.position.y = I.w / 2;
      root.add(hook, cs);
      parts.case = cs;
      parts.caseHit = shell;
    }
    return parts;
  }

  // ── STATE ──
  let front = 'ruler',
    back = 'meter',
    two = false,
    turned = false, // the front instrument shows its second scale against the bars
    tapeLen = 120,
    recordOn = false,
    touched = false,
    bars = [], // { l, r } in cm, as last dragged; shown clamped to the instruments
    lastEnd = null, // { bar, end }
    pulseFrom = performance.now();
  const slots = { front: null, back: null };
  const barMeshes = barMats.map((m) => {
    const b = mesh(new THREE.BoxGeometry(1, BAR_W, BAR_H).translate(0.5, 0, BAR_H / 2), m);
    b.visible = false;
    group.add(b);
    return b;
  });

  const lengthOf = (inst) => (inst === 'tape' ? tapeLen : INSTRUMENTS[inst].len);
  const facingOf = (slot) => {
    const inst = slot === 'front' ? front : back;
    const sc = INSTRUMENTS[inst].scales;
    if (slot === 'front') return sc.length > 1 && turned ? sc[1] : sc[0];
    // the instrument behind shows the other system when it can, as the original's top ruler did
    const f = facingOf('front');
    return sc.includes(f === 'in' ? 'cm' : 'in') ? (f === 'in' ? 'cm' : 'in') : sc[0];
  };
  const reachOf = () => Math.max(lengthOf(front), two ? lengthOf(back) : 0);
  const rowY = (i) => INSTRUMENTS[front].w + GAP + BAR_W / 2 + i * PITCH;
  const backY = () => rowY(bars.length - 1) + BAR_W / 2 + GAP;
  // A bar as shown: what was dragged, kept inside the longest instrument on the floor.
  const shown = (b) => {
    const max = reachOf();
    const r = Math.min(b.r, max);
    const l = Math.min(b.l, r - MIN_LEN);
    return { l: Math.max(0, l), r };
  };
  const snapMark = () => markOf(facingOf('front'), front);

  function placeInstrument(slot) {
    const inst = slot === 'front' ? front : back;
    const want = slot === 'front' || two;
    let p = slots[slot];
    if (p && (!want || p.inst !== inst)) {
      group.remove(p.root);
      p = slots[slot] = null;
    }
    if (!want) return;
    if (!p) {
      p = slots[slot] = buildInstrument(inst, slot);
      group.add(p.root);
    }
    const I = INSTRUMENTS[inst];
    const len = lengthOf(inst);
    p.body.scale.set(len, I.w, I.h || 1);
    p.root.position.y = slot === 'front' ? 0 : backY();
    const facing = facingOf(slot);
    const faceTop = slot === 'front'; // the graduated edge faces the bars
    for (const m of p.prints) {
      const i = m.userData.i,
        x0 = i * TILE;
      const vis = Math.max(0, Math.min(TILE, len - x0));
      m.visible = vis > 0;
      if (!m.visible) continue;
      const t = tileTexture(inst, facing, faceTop, i);
      if (m.material.map !== t.tex) (m.material.map = t.tex), (m.material.needsUpdate = true);
      t.tex.repeat.set(vis / TILE, 1);
      m.scale.set(vis, I.w, 1);
      m.position.set(x0, 0, I.h + 0.004);
    }
    if (p.case) p.case.position.x = len;
  }

  // The record shows a paper clip, not the word.
  const CLIP_PIC = `<svg width="30" height="16" viewBox="0 0 30 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-label="paper clips" style="vertical-align:-2px">${PICS.clips.replace(/<path d="/g, '<path transform="translate(2 -4) scale(1.1)" d="')}</svg>`;
  const pic = (t) => t.replace(/ clips?$/, ' ' + CLIP_PIC);
  const box = new THREE.Box3();
  function show() {
    placeInstrument('front');
    placeInstrument('back');
    bars.forEach((b, i) => {
      const s = shown(b),
        m = barMeshes[i];
      m.visible = true;
      m.position.set(s.l, rowY(i), 0);
      m.scale.x = s.r - s.l;
    });
    for (let i = bars.length; i < MAX_BARS; i++) barMeshes[i].visible = false;
    // the box: everything on the floor, the tape's case included
    let maxX = reachOf();
    if (front === 'tape' || (two && back === 'tape')) maxX += CASE.x;
    const top = two ? backY() + INSTRUMENTS[back].w : rowY(bars.length - 1) + BAR_W / 2;
    const tall = front === 'tape' || (two && back === 'tape') ? CASE.z + 0.6 : BAR_H + 0.2;
    box.min.set(-0.4, -0.4, 0).multiplyScalar(CM);
    box.max.set(maxX + 0.4, top + 0.4 + (front === 'tape' || (two && back === 'tape') ? CASE.y / 2 : 0), tall).multiplyScalar(CM);
    // the record
    const rec = $('record');
    rec.hidden = !recordOn;
    rec.innerHTML = readings()
      .map(
        (r) =>
          `<div class="row"><span class="sw" style="background:#${BAR_COLOURS[r.i].toString(16).padStart(6, '0')}"></span><span>${pic(r.front)}</span>${r.back ? `<span class="op">·</span><span>${pic(r.back)}</span>` : ''}</div>`,
      )
      .join('');
    for (const k of KINDS) {
      $('front-' + k).setAttribute('aria-pressed', String(front === k));
      $('back-' + k).setAttribute('aria-pressed', String(back === k));
    }
    $('back').hidden = !two;
    $('twoBtn').setAttribute('aria-pressed', String(two));
    $('turnBtn').disabled = INSTRUMENTS[front].scales.length < 2;
    $('addBar').disabled = bars.length >= MAX_BARS;
    $('dropBar').disabled = bars.length <= 1;
    $('recordBtn').setAttribute('aria-pressed', String(recordOn));
    requestRender();
  }
  // A bar that runs past the end of an instrument can't be read on it: it reads "more than" its last number.
  function readOn(slot, s) {
    const inst = slot === 'front' ? front : back,
      scale = facingOf(slot),
      len = lengthOf(inst);
    if (s.r > len + 1e-6) return '> ' + (scale === 'cm' ? Math.floor(len + 1e-9) + ' cm' : scale === 'clip' ? Math.round(len / CLIP) + ' clips' : Math.floor(len / IN + 1e-9) + ' in');
    return reading(s.r - s.l, scale, inst).text;
  }
  function readings() {
    return bars.map((b, i) => {
      const s = shown(b);
      return { i, front: readOn('front', s), back: two ? readOn('back', s) : null };
    });
  }
  let liveTimer = 0;
  function changed() {
    show();
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      let s = `${INSTRUMENTS[front].name}${two ? ' and ' + INSTRUMENTS[back].name : ''}. ${bars.length} ${bars.length === 1 ? 'bar' : 'bars'}.`;
      if (recordOn) s += ' ' + readings().map((r) => `${BAR_NAMES[r.i]}: ${r.front}${r.back ? ', ' + r.back : ''}`).join('. ') + '.';
      live.textContent = s;
    }, 400);
  }

  // ── ACTIONS ──
  const defaults = () => [
    { l: 0, r: 4 * IN },
    { l: 0, r: 7 * IN },
    { l: 0, r: 5.5 * IN },
  ];
  function setFront(k) {
    if (!INSTRUMENTS[k]) return;
    front = k;
    if (back === k) back = k === 'meter' ? 'yardstick' : 'meter';
    turned = false;
    buzz(6);
    changed();
  }
  function setBack(k) {
    if (!INSTRUMENTS[k]) return;
    back = k;
    if (front === k) front = k === 'meter' ? 'yardstick' : 'meter';
    buzz(6);
    changed();
  }
  function setTwo(on) {
    two = on;
    if (two && back === front) back = front === 'meter' ? 'yardstick' : 'meter';
    changed();
  }
  function addBar() {
    if (bars.length >= MAX_BARS) return;
    bars.push(defaults()[bars.length]);
    lastEnd = { bar: bars[bars.length - 1], end: 'r' };
    buzz(6);
    changed();
  }
  function dropBar() {
    if (bars.length <= 1) return;
    const b = bars.pop();
    if (lastEnd?.bar === b) lastEnd = { bar: bars[bars.length - 1], end: 'r' };
    changed();
  }
  function reset() {
    front = 'ruler';
    back = 'meter';
    two = false;
    turned = false;
    tapeLen = 120;
    bars = defaults().slice(0, 2);
    lastEnd = { bar: bars[0], end: 'r' };
    changed();
  }
  for (const k of KINDS) {
    $('front-' + k).addEventListener('click', () => setFront(k));
    $('back-' + k).addEventListener('click', () => setBack(k));
  }
  $('twoBtn').addEventListener('click', () => setTwo(!two));
  $('turnBtn').addEventListener('click', () => {
    if (INSTRUMENTS[front].scales.length < 2) return;
    turned = !turned;
    buzz(6);
    changed();
  });
  $('addBar').addEventListener('click', addBar);
  $('dropBar').addEventListener('click', dropBar);
  $('recordBtn').addEventListener('click', () => {
    recordOn = !recordOn;
    changed();
  });
  $('resetBtn').addEventListener('click', reset);

  // ── POINTER ── bars are caught by an end (stretch) or the middle (slide); the tape by its case
  const caster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const barPlane = new THREE.Plane(new V3(0, 0, 1), -BAR_H * CM);
  function toRay(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ctx.localRay(caster, ndc);
  }
  // A point on a level plane (in Garden units), returned in centimetres.
  function floorPoint(cx, cy, plane = barPlane) {
    toRay(cx, cy);
    const p = caster.ray.intersectPlane(plane, new V3());
    return p && p.multiplyScalar(1 / CM);
  }
  // Centimetres per screen pixel near a point (in centimetres), for fingertip-sized tolerances.
  function perPixel(p) {
    const r = canvas.getBoundingClientRect();
    const a = p.clone().applyMatrix4(group.matrixWorld).project(ctx.camera),
      b = p.clone().add(new V3(1, 0, 0)).applyMatrix4(group.matrixWorld).project(ctx.camera);
    const px = Math.hypot(((b.x - a.x) / 2) * r.width, ((b.y - a.y) / 2) * r.height);
    return 1 / Math.max(1e-6, px);
  }
  function tapeCaseAt(cx, cy) {
    const p = slots.front?.inst === 'tape' ? slots.front : slots.back?.inst === 'tape' ? slots.back : null;
    if (!p) return null;
    room.updateMatrixWorld(true);
    toRay(cx, cy);
    const hit = ctx.hits(caster, [p.caseHit], false)[0];
    return hit ? { slot: p, z: room.worldToLocal(hit.point.clone()).z } : null;
  }
  function barAt(cx, cy) {
    room.updateMatrixWorld(true);
    const p = floorPoint(cx, cy);
    if (!p) return null;
    const tol = 22 * perPixel(p);
    let best = null,
      bestD = Infinity;
    bars.forEach((b, i) => {
      const s = shown(b),
        y = rowY(i);
      const dy = Math.abs(p.y - y) - BAR_W / 2;
      if (dy > Math.min(tol, PITCH / 2 - BAR_W / 2 + 0.05)) return;
      if (p.x < s.l - tol || p.x > s.r + tol) return;
      const len = s.r - s.l;
      const endTol = Math.min(Math.max(tol, 0.5), len / 3);
      let end = 'body';
      if (Math.abs(p.x - s.r) <= endTol) end = 'r';
      else if (Math.abs(p.x - s.l) <= endTol) end = 'l';
      const d = Math.max(0, dy);
      if (d < bestD) (bestD = d), (best = { bar: b, i, end, p });
    });
    return best;
  }

  let drag = null;
  on('pointerdown', (e) => {
    if (drag) return;
    const c = tapeCaseAt(e.clientX, e.clientY);
    if (c) {
      const plane = new THREE.Plane(new V3(0, 0, 1), -c.z);
      const p = floorPoint(e.clientX, e.clientY, plane);
      drag = { kind: 'tape', id: e.pointerId, plane, grab: (p?.x ?? tapeLen) - tapeLen };
      touched = true;
      return;
    }
    const h = barAt(e.clientX, e.clientY);
    if (!h) return;
    const s = shown(h.bar);
    // a dragged bar starts from where it is shown
    h.bar.l = s.l;
    h.bar.r = s.r;
    drag = { kind: 'bar', id: e.pointerId, bar: h.bar, end: h.end, x0: h.p.x, l0: s.l, r0: s.r };
    lastEnd = { bar: h.bar, end: h.end === 'l' ? 'l' : 'r' };
    touched = true;
    barMats.forEach((m) => (m.emissiveIntensity = 0));
    ui.activeElement?.blur?.();
  });
  on('pointermove', (e) => {
    if (!drag) {
      if (e.pointerType === 'mouse') {
        const h = barAt(e.clientX, e.clientY);
        canvas.style.cursor = tapeCaseAt(e.clientX, e.clientY) || (h && h.end !== 'body') ? 'ew-resize' : h ? 'grab' : '';
      }
      return;
    }
    if (e.pointerId !== drag.id) return;
    if (drag.kind === 'tape') {
      const p = floorPoint(e.clientX, e.clientY, drag.plane);
      if (!p) return;
      // the blade never pulls in past a bar that reaches beyond the other instruments
      // the blade never pulls in past a bar that only the tape is long enough to measure
      const farthest = Math.max(...bars.map((b) => b.r));
      const other = two ? lengthOf(front === 'tape' ? back : front) : 0;
      const need = farthest > other ? Math.max(TAPE_MIN, farthest) : TAPE_MIN;
      const len = Math.max(Math.ceil(need - 1e-9), Math.min(TAPE_MAX, Math.round(p.x - drag.grab)));
      if (len !== tapeLen) {
        if (Math.floor(len / 10) !== Math.floor(tapeLen / 10)) buzz(3);
        tapeLen = len;
        changed();
      }
      return;
    }
    const p = floorPoint(e.clientX, e.clientY);
    if (!p) return;
    const mark = snapMark(),
      max = reachOf(),
      b = drag.bar;
    const dx = p.x - drag.x0;
    const before = [b.l, b.r];
    if (drag.end === 'r') b.r = Math.min(max, Math.max(b.l + MIN_LEN, snapTo(drag.r0 + dx, mark)));
    else if (drag.end === 'l') b.l = Math.max(0, Math.min(b.r - MIN_LEN, snapTo(drag.l0 + dx, mark)));
    else {
      const len = drag.r0 - drag.l0;
      const l = Math.max(0, Math.min(max - len, snapTo(drag.l0 + dx, mark)));
      b.l = l;
      b.r = l + len;
    }
    if (b.l !== before[0] || b.r !== before[1]) {
      const whole = wholeOf(facingOf('front'));
      if (Math.abs((b.r - b.l) / whole - Math.round((b.r - b.l) / whole)) < 1e-6) buzz(4);
      changed();
    }
  });
  const end = (e) => {
    if (drag && e.pointerId === drag.id) drag = null;
  };
  on('pointerup', end);
  on('pointercancel', end);
  on('pointerleave', () => {
    canvas.style.cursor = '';
  });
  // Arrows move the last end touched one mark (Shift: a whole centimetre or inch); + and − add and
  // take away bars; T turns the instrument to its other edge.
  on('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (dir && lastEnd && bars.includes(lastEnd.bar)) {
      const b = lastEnd.bar,
        s = shown(b);
      b.l = s.l;
      b.r = s.r;
      const step = e.shiftKey ? wholeOf(facingOf('front')) : snapMark();
      if (lastEnd.end === 'r') b.r = Math.min(reachOf(), Math.max(b.l + MIN_LEN, snapTo(b.r + dir * step, snapMark())));
      else b.l = Math.max(0, Math.min(b.r - MIN_LEN, snapTo(b.l + dir * step, snapMark())));
      touched = true;
      changed();
    } else if (e.key === '+' || e.key === '=') addBar();
    else if (e.key === '-' || e.key === '_') dropBar();
    else if ((e.key === 't' || e.key === 'T') && INSTRUMENTS[front].scales.length > 1) (turned = !turned), changed();
    else return;
    e.preventDefault();
  });

  reset();

  // Until a bar is first touched, the bars glow softly three times to say "pull me".
  function tick(now) {
    if (touched || reduced()) return false;
    const t = (now - pulseFrom) / 2500;
    const k = t < 3 ? Math.sin(Math.PI * (t % 1)) ** 2 : 0;
    barMats.forEach((m) => (m.emissiveIntensity = 0.18 * k));
    return t < 3;
  }

  return {
    bounds: () => box,
    // Every instrument's 0 end, at the front-left: laid against the Number Line, 0 meets 0.
    zero: () => new V3(0, 0, 0),
    directTap: (x, y) => !!barAt(x, y) || !!tapeCaseAt(x, y),
    save: () => ({
      front,
      back: two ? back : null,
      frontScale: facingOf('front'),
      backScale: two ? facingOf('back') : null,
      tape: tapeLen,
      bars: bars.map((b) => {
        const s = shown(b);
        return { left: +s.l.toFixed(6), right: +s.r.toFixed(6), length: +(s.r - s.l).toFixed(6) };
      }),
      readings: readings().map((r) => (r.back ? [r.front, r.back] : [r.front])),
      record: recordOn,
    }),
    targets: () => {
      const t = { origin: new V3(0, 0, 0) };
      bars.forEach((b, i) => {
        const s = shown(b),
          y = rowY(i);
        t[BAR_NAMES[i] + 'r'] = new V3(s.r, y, BAR_H);
        t[BAR_NAMES[i] + 'l'] = new V3(s.l, y, BAR_H);
        t[BAR_NAMES[i] + 'mid'] = new V3((s.l + s.r) / 2, y, BAR_H);
        t[BAR_NAMES[i] + 'row'] = new V3(0, y, BAR_H);
      });
      const tp = slots.front?.inst === 'tape' ? slots.front : slots.back?.inst === 'tape' ? slots.back : null;
      if (tp) t.tapeCase = new V3(tapeLen + CASE.x * 0.7, tp.root.position.y + INSTRUMENTS.tape.w / 2, CASE.z);
      for (const k in t) t[k].multiplyScalar(CM); // targets are in Garden units, like every tool's
      return t;
    },
    tick,
    leave() {
      drag = null;
      canvas.style.cursor = '';
    },
  };
}
