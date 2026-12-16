import { INSET as GAP, CUBE_EDGE } from '../units.js';
import { FRACTION_DENOMINATORS, fractionColor } from '../math-things-fractions.js';
import { DECIMAL_UNIT_COLORS, decimalEnamelBounds } from '../decimal-geometry.js';
// Fraction & Decimal Tabletop. Several one-cubes from Fraction & Decimal Space
// share one table, each with its own bead and ruler, so a sum or a product is
// something students build: 0.6 and 0.7 sit side by side and the record reads
// 0.6 + 0.7 = 1.3. Place-value pieces nest physically: a tenth is a slice of
// the cube, a hundredth is a stick broken from that slice, and a thousandth is
// a small cube broken from that stick. Coordinates are local to group.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const BUNDLE_ICON = `<svg class="pv-icon" width="38" height="18" viewBox="0 0 38 18" fill="none" aria-hidden="true" focusable="false">
<rect x="0" y="4" width="7" height="10" rx="1.5" fill="#FF9F0A"/><rect x="9" y="4" width="7" height="10" rx="1.5" fill="#FF9F0A"/>
<polyline points="18,9 21,9" stroke="#86868B" stroke-width="1.5" stroke-linecap="round"/>
<polyline points="19.5,6.5 22,9 19.5,11.5" stroke="#86868B" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
<rect x="23" y="4" width="15" height="10" rx="1.5" fill="#64D2FF"/>
<line x1="28.5" y1="4" x2="28.5" y2="14" stroke="rgba(255,255,255,0.25)" stroke-width="0.8"/>
<line x1="33" y1="4" x2="33" y2="14" stroke="rgba(255,255,255,0.25)" stroke-width="0.8"/></svg>`;
const CUBE = '<path d="M10 3.5l6 3v7l-6 3-6-3v-7z"/><path d="M4 6.5l6 3 6-3M10 9.5v7"/>';
const icon = (extra) =>
  `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${CUBE}${extra}</svg>`;

const MARKUP = `<div class="strip">
<div class="header-controls">
<div class="seg" role="group" aria-label="Number representation for the selected cube">
<button class="seg-btn mode-label active" id="fractionMode" type="button" aria-pressed="true">Fractions</button>
<button class="seg-btn mode-label" id="decimalMode" type="button" aria-pressed="false">Decimals</button>
</div>
<select id="partition" aria-label="Choose how to slice the selected cube"></select>
<div class="pv-toggle-wrap" id="bundleBox" hidden>${BUNDLE_ICON}
<label class="pv-pill" title="Group by place value: ten thousandths make a hundredth, ten hundredths make a tenth">
<input type="checkbox" id="bundle" checked aria-label="Place-value grouping: ten small pieces join into the next larger piece">
<span class="pv-pill-track"><span class="pv-pill-thumb"></span></span>
</label>
</div>
<div class="tools" role="group" aria-label="Cubes on the table">
<button class="tool" type="button" id="addCube" title="Put another one cube on the table" aria-label="Put another one cube on the table">${icon('<path d="M19.5 14.5v7M16 18h7"/>')}</button>
<button class="tool" type="button" id="dropCube" title="Take the selected cube off the table" aria-label="Take the selected cube off the table">${icon('<path d="M16 18h7"/>')}</button>
</div>
</div>
</div>
<div class="record" id="record">
<div class="rec-expr" id="sumExpr"></div>
<div class="rec-expr prod" id="prod" hidden></div>
</div>
<div class="tools steppers" role="group" aria-label="Add and remove pieces in the selected cube">
<button class="tool" type="button" id="less" aria-label="Remove one piece">−</button>
<button class="tool" type="button" id="more" aria-label="Add one piece">+</button>
<button class="tool" type="button" id="clear" aria-label="Empty the selected cube">↺</button>
</div>
<div id="labels"></div>
<div class="sr-only" id="announce" aria-live="polite" role="status" aria-atomic="true"></div>`;

const CSS = `.record{flex-direction:column;gap:0}
#sumExpr{flex-wrap:wrap;max-width:min(94vw,860px);row-gap:2px}
.term,.total{font:inherit;font-weight:700;height:auto;min-height:44px;min-width:0;padding:2px 7px;font-size:1em;line-height:1}
.term{color:#86868b}
.term:hover{color:#1d1d1f}
.total{color:#1d1d1f}
.total.veiled{color:#aeaeb2}
.edit{display:inline-flex;align-items:center;gap:2px;padding:2px 5px;border-radius:12px;background:#fff;box-shadow:0 1px 4px #30251b23;color:#dc143c}
.edit input{color:#dc143c}
.edit .rec-frac{font-size:.8em}
.prod{font-size:18px;color:#66666c;padding-top:0}
.mixed{display:inline-flex;align-items:center;gap:.14em}
#labels{position:absolute;inset:0;pointer-events:none}
.tag{position:absolute;left:0;top:0;transform:translate(-50%,-100%);pointer-events:auto;display:flex;align-items:center;gap:.32em;height:auto;min-height:34px;padding:3px 10px;border-radius:13px;border:1px solid #fff;background:#ffffffd6;color:#55555a;font:700 17px Lexend,system-ui,sans-serif;font-variant-numeric:tabular-nums;box-shadow:0 2px 8px #463f321c;white-space:nowrap}
.tag .rec-frac{font-size:.8em}
.tag .eq{color:#97979b;font-weight:500}
.tag .alt{color:#86868b}
.tag.sel{color:#1d1d1f;background:#fff;box-shadow:0 0 0 2px #1d1d1f1f,0 5px 14px #463f322a}
#addCube:disabled,#dropCube:disabled{opacity:.3}`;

const TRAY_D = 0.14,
  BAND = 0.9,
  BAND_H = BAND - 0.035,
  LANE = 0.22,
  LEFT = -0.25,
  RIGHT = 1.25,
  NPX = 1024,
  ROW = 0.6,
  WHOLE_SIZE = 0.3,
  BEAD_R = 0.105,
  BEAD_Z = BEAD_R + 0.06;
// Each cube's tray. Cubes step right, five to a row, then a new row nearer the viewer.
const FX0 = -0.45,
  FX1 = 1.45,
  FY0 = -BAND - 0.12,
  FY1 = 1.15,
  PITCH_X = FX1 - FX0 + 0.32,
  PITCH_Y = FY1 - FY0 + 0.4,
  PER_ROW = 5,
  MOST = 10;
const FRACTIONS = FRACTION_DENOMINATORS,
  DECIMALS = [10, 100, 1000];
const PV = {
  ones: DECIMAL_UNIT_COLORS.one,
  tenths: DECIMAL_UNIT_COLORS.tenth,
  hundredths: DECIMAL_UNIT_COLORS.hundredth,
  thousandths: '#7B00FF', // canonical place-value thousandths violet
};
const NAMES = {
  2: 'Halves',
  3: 'Thirds',
  4: 'Fourths',
  5: 'Fifths',
  6: 'Sixths',
  8: 'Eighths',
  9: 'Ninths',
  10: 'Tenths',
  12: 'Twelfths',
  16: 'Sixteenths',
  100: 'Hundredths',
};
const DEC_NAMES = { 10: 'Tenths (0.1)', 100: 'Hundredths (0.01)', 1000: 'Thousandths (0.001)' };
const FONT = 'Lexend, system-ui, sans-serif';
const places = (d) => Math.round(Math.log10(d));
const gcd = (a, b) => {
  while (b) [a, b] = [b, a % b];
  return a;
};
const lcm = (a, b) => (a / gcd(a, b)) * b;
const exact = (v, d) => Math.abs(v * d - Math.round(v * d)) < 1e-9;

export function mount(ctx) {
  const { group, canvas, camera, on, requestRender, MAX_ANISO } = ctx;
  const ui = ctx.controls(MARKUP, CSS);
  const $ = (id) => ui.getElementById(id);
  const V3 = THREE.Vector3,
    clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // ── Materials and shared geometry ──
  const enamels = new Map();
  function enamel(color) {
    if (!enamels.has(color))
      enamels.set(
        color,
        new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12 }),
      );
    return enamels.get(color);
  }
  const trayMat = new THREE.MeshStandardMaterial({ color: 0xe5e5ea, roughness: 0.62 });
  const trayChosen = new THREE.MeshStandardMaterial({ color: 0xd2d7de, roughness: 0.58 });
  const zoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
  const metal = new THREE.MeshPhysicalMaterial({ color: 0xc4c6cb, metalness: 1, roughness: 0.3, anisotropy: 0.6 });
  const chrome = new THREE.MeshPhysicalMaterial({
    color: 0xd8d9dd,
    metalness: 1,
    roughness: 0.24,
    anisotropy: 0.8,
    clearcoat: 0.4,
    clearcoatRoughness: 0.2,
  });
  const groove = new THREE.MeshStandardMaterial({ color: 0x3a3a3f, metalness: 0.6, roughness: 0.5 });
  const ghostMat = new THREE.MeshStandardMaterial({
    color: 0x8e8e93,
    roughness: 0.3,
    transparent: true,
    opacity: 0.05,
    depthWrite: false,
    side: THREE.BackSide,
  });
  const ghostLine = new THREE.LineBasicMaterial({ color: 0x1d1d1f, transparent: true, opacity: 0.06, depthWrite: false });

  // Identical 1×1×1 geometry to the piece at Volume Space's origin.
  const oneBounds = decimalEnamelBounds('one');
  const unitGeometry = new RoundedBoxGeometry(oneBounds.x, oneBounds.y, oneBounds.z, 3, 0.1);
  unitGeometry.translate(oneBounds.cx, oneBounds.cy, oneBounds.cz);
  const ghostEdges = new THREE.BoxGeometry(1 - 2 * GAP, 1 - 2 * GAP, 1 - 2 * GAP);
  ghostEdges.translate(0.5, 0.5, 0.5);
  const ghostLines = new THREE.EdgesGeometry(ghostEdges);
  const bedGeometry = new RoundedBoxGeometry(FX1 - FX0, FY1 - FY0, TRAY_D, 2, 0.035);
  const zoneGeometry = new THREE.PlaneGeometry(RIGHT - LEFT, 1.1);
  const bandGeometry = new THREE.PlaneGeometry(RIGHT - LEFT, BAND_H);
  const railGeometry = new THREE.CylinderGeometry(0.03, 0.03, 1.44, 12);
  const hubGeometry = new THREE.SphereGeometry(0.075, 24, 16);
  const beadGeometry = new THREE.SphereGeometry(BEAD_R, 32, 24);
  const ringGeometries = [-0.043, 0, 0.043].map(
    (off) => new THREE.TorusGeometry(Math.sqrt(BEAD_R * BEAD_R - off * off) + 0.001, 0.005, 6, 32),
  );

  // Place-value pieces from the shared decimal geometry. A tenth is a slab a
  // tenth of the cube's length; a hundredth is a rod, a tenth of that slab's
  // height; a thousandth is a small cube, a tenth of that rod's depth. Each
  // geometry sits in its cell, so an instance is placed at the cell's corner.
  const SLICE = 0.1,
    CELL = CUBE_EDGE / 10;
  function decimalGeometry(b) {
    const g = new RoundedBoxGeometry(b.x, b.y, b.z, 2, Math.min(0.045, Math.min(b.x, b.y, b.z) * 0.14));
    g.translate(b.cx, b.cy, b.cz);
    return g;
  }
  const tenthGeometry = decimalGeometry(decimalEnamelBounds('tenth'));
  const stickGeometry = decimalGeometry(decimalEnamelBounds('hundredth'));
  const rod = decimalEnamelBounds('hundredth');
  const smallGeometry = decimalGeometry({ x: rod.x, y: rod.z, z: rod.z, cx: rod.cx, cy: CELL / 2, cz: rod.cz });
  const slices = new Map();
  function sliceGeometry(width) {
    const key = width.toFixed(7);
    if (!slices.has(key)) {
      const gap = Math.min(0.004, width * 0.14),
        size = Math.max(width - gap, 0.002);
      const g = new RoundedBoxGeometry(size, 1 - 2 * GAP, 1 - 2 * GAP, 2, Math.min(0.045, size * 0.14));
      g.translate(width / 2, 0.5, 0.5);
      slices.set(key, g);
    }
    return slices.get(key);
  }

  // ── Stations: one cube, its bead, its ruler, its tray ──
  const stations = [];
  let chosen = null,
    showTotal = true;
  const scale = (s) => (s.mode === 'fraction' ? s.fractionDen : s.decimalDen);
  const value = (s) => s.n / scale(s);

  function makeStation(from = {}) {
    const s = {
      mode: from.mode ?? 'decimal',
      fractionDen: from.fractionDen ?? 4,
      decimalDen: from.decimalDen ?? 10,
      n: from.n ?? 0,
      bundle: from.bundle ?? true,
    };
    s.anchor = from.anchor ?? value(s);
    const g = (s.group = new THREE.Group());
    g.userData.station = s;
    const bed = (s.bed = new THREE.Mesh(bedGeometry, trayMat));
    bed.position.set((FX0 + FX1) / 2, (FY0 + FY1) / 2, -TRAY_D / 2);
    bed.castShadow = bed.receiveShadow = true;
    const zone = new THREE.Mesh(zoneGeometry, zoneMat);
    zone.position.set((LEFT + RIGHT) / 2, 0.55, 0.002);
    zone.receiveShadow = true;
    s.canvas = document.createElement('canvas');
    s.canvas.width = Math.round((RIGHT - LEFT) * NPX);
    s.canvas.height = Math.round(BAND_H * NPX);
    s.tex = new THREE.CanvasTexture(s.canvas);
    s.tex.colorSpace = THREE.SRGBColorSpace;
    s.tex.anisotropy = Math.min(8, MAX_ANISO);
    s.bandMat = new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -1 });
    const band = new THREE.Mesh(bandGeometry, s.bandMat);
    band.position.set((LEFT + RIGHT) / 2, -BAND_H / 2, 0.006);
    const rail = new THREE.Mesh(railGeometry, metal);
    rail.rotation.z = -Math.PI / 2;
    rail.position.set(0.5, -LANE, 0.03);
    rail.castShadow = rail.receiveShadow = true;
    const hub = new THREE.Mesh(hubGeometry, metal);
    hub.position.set(-LANE, -LANE, 0.04);
    hub.castShadow = true;
    s.full = new THREE.Mesh(unitGeometry, enamel(PV.ones));
    s.full.castShadow = s.full.receiveShadow = true;
    s.ghost = new THREE.Mesh(unitGeometry, ghostMat);
    s.ghost.add(new THREE.LineSegments(ghostLines, ghostLine));
    s.ghost.renderOrder = 1;
    s.pieces = new THREE.Group();
    s.bead = new THREE.Group();
    const sphere = new THREE.Mesh(beadGeometry, chrome);
    sphere.castShadow = true;
    s.bead.add(sphere);
    [-0.043, 0, 0.043].forEach((off, i) => {
      const ring = new THREE.Mesh(ringGeometries[i], groove);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = off;
      s.bead.add(ring);
    });
    g.add(bed, zone, band, rail, hub, s.full, s.ghost, s.pieces, s.bead);
    group.add(g);
    s.tag = document.createElement('button');
    s.tag.type = 'button';
    s.tag.className = 'tag';
    s.tag.addEventListener('click', () => choose(s));
    $('labels').append(s.tag);
    return s;
  }
  function layout() {
    stations.forEach((s, i) => {
      s.ox = (i % PER_ROW) * PITCH_X;
      s.oy = -Math.floor(i / PER_ROW) * PITCH_Y;
      s.group.position.set(s.ox, s.oy, 0);
    });
  }

  // ── Pieces ──
  function buildPieces(s) {
    for (const m of s.pieces.children) m.dispose();
    s.pieces.clear();
    const d = scale(s),
      n = s.n;
    s.bead.position.set(n / d, -LANE, BEAD_Z);
    s.full.visible = n >= d;
    s.ghost.visible = !s.full.visible;
    if (n <= 0 || n >= d) return;
    const sets = new Map();
    const put = (geometry, color, x, y, z) => {
      const key = geometry.uuid + color;
      if (!sets.has(key)) sets.set(key, { geometry, color, at: [] });
      sets.get(key).at.push(x, y, z);
    };
    if (d === 10 || d === 100 || d === 1000) {
      // Decimal place values, in either reading mode.
      const per = d / 10,
        whole = Math.floor(n / per),
        rest = n % per;
      const sx = (i) => i * SLICE,
        lay = (j) => GAP + CELL * j;
      const smalls = (i, j, count) => {
        for (let k = 0; k < count; k++) put(smallGeometry, PV.thousandths, sx(i), lay(k), lay(j));
      };
      const sticks = (i, count) => {
        for (let j = 0; j < count; j++)
          if (d === 1000 && !s.bundle) smalls(i, j, 10);
          else put(stickGeometry, PV.hundredths, sx(i), 0, lay(j));
      };
      for (let i = 0; i < whole; i++)
        if (d === 10 || s.bundle) put(tenthGeometry, PV.tenths, sx(i), 0, 0);
        else sticks(i, 10);
      if (d === 100) sticks(whole, rest);
      if (d === 1000) {
        sticks(whole, Math.floor(rest / 10));
        smalls(whole, Math.floor(rest / 10), rest % 10);
      }
    } else {
      for (let i = 0; i < n; i++) put(sliceGeometry(1 / d), fractionColor(d), i / d, 0, 0);
    }
    const m4 = new THREE.Matrix4();
    for (const { geometry, color, at } of sets.values()) {
      const mesh = new THREE.InstancedMesh(geometry, enamel(color), at.length / 3);
      for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, m4.makeTranslation(at[3 * i], at[3 * i + 1], at[3 * i + 2]));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = mesh.receiveShadow = true;
      s.pieces.add(mesh);
    }
  }

  // ── The printed ruler under each cube ──
  function drawText(g, text, cx, cy, weight, size, color, maxW) {
    g.font = `${weight} ${size}px ${FONT}`;
    const w = g.measureText(text).width;
    if (maxW && w > maxW) g.font = `${weight} ${Math.floor((size * maxW) / w)}px ${FONT}`;
    const m = g.measureText(text);
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillText(text, cx, cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    return m.width;
  }
  function drawFraction(g, n, d, cx, cy, weight, size, color, maxW) {
    g.font = `${weight} ${size}px ${FONT}`;
    const widest = Math.max(g.measureText(String(n)).width, g.measureText(String(d)).width);
    if (maxW && widest > maxW) size = Math.floor((size * maxW) / widest);
    const off = size * 0.6;
    const w = Math.max(
      drawText(g, String(n), cx, cy - off, weight, size, color),
      drawText(g, String(d), cx, cy + off, weight, size, color),
    );
    g.fillRect(cx - w / 2 - size * 0.08, cy - size * 0.045, w + size * 0.16, Math.max(2, size * 0.09));
  }
  // Fine partitions print only their landmarks; hundredths and thousandths
  // print tenths. Thousandths are too close to engrave: the pieces show them.
  function labelStep(s) {
    const d = scale(s);
    return d === 1000 ? 100 : d === 100 ? (s.mode === 'fraction' ? 20 : 10) : d === 16 ? 4 : d === 12 || d === 9 ? 3 : 1;
  }
  function drawRuler(s) {
    const g = s.canvas.getContext('2d'),
      W = s.canvas.width,
      H = s.canvas.height,
      d = scale(s),
      U = NPX;
    const tx = (x) => (x - LEFT) * NPX;
    g.fillStyle = '#FFFFFF';
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.fillRect(0, 0, W, 3);
    const step = labelStep(s);
    for (let i = 0; i <= d; i++) {
      if (d === 1000 && i % 10) continue;
      const whole = i === 0 || i === d,
        labelled = i % step === 0;
      const w = (whole ? 0.014 : labelled ? 0.009 : 0.006) * U;
      g.fillStyle = whole ? 'rgba(0,0,0,0.30)' : labelled ? 'rgba(0,0,0,0.20)' : 'rgba(0,0,0,0.13)';
      g.fillRect(tx(i / d) - w / 2, 4, w, (whole ? 0.36 : labelled ? 0.26 : 0.17) * U);
    }
    const current = s.n % step === 0 ? s.n : -1;
    drawText(g, '0', tx(0), ROW * U, 800, WHOLE_SIZE * U, '#1D1D1F');
    drawText(g, '1', tx(1), ROW * U, 800, WHOLE_SIZE * U, '#1D1D1F');
    const stagger = s.mode === 'decimal',
      maxW = (((stagger ? 1.5 : 0.86) * step) / d) * U;
    for (let i = step; i < d; i += step) {
      const hot = i === current,
        color = hot ? '#1D1D1F' : '#6E6E73',
        weight = hot ? 800 : 600;
      if (s.mode === 'decimal')
        drawText(g, (i / d).toFixed(1), tx(i / d), (ROW + ((i / step) % 2 ? 0.17 : -0.03)) * U, weight, 0.13 * U, color, maxW);
      else drawFraction(g, i, d, tx(i / d), ROW * U, weight, 0.13 * U, color, maxW);
    }
    s.tex.needsUpdate = true;
  }

  // ── Notation: each cube's number, and the table's sum ──
  const frac = (n, d) => `<span class="rec-frac"><span>${n}</span><span class="bar"></span><span>${d}</span></span>`;
  const mixed = (w, r, d) => `<span class="mixed"><span>${w}</span>${frac(r, d)}</span>`;
  function decimalText(s) {
    const d = scale(s);
    return s.n === 0 ? '0' : s.n === d ? '1' : (s.n / d).toFixed(places(d));
  }
  const termHTML = (s) => (s.mode === 'fraction' ? frac(s.n, scale(s)) : `<span>${decimalText(s)}</span>`);
  const termWords = (s) => (s.mode === 'fraction' ? s.n + '/' + scale(s) : decimalText(s));
  // Tenths, hundredths and thousandths ARE place values: each cube says so.
  function equivalentHTML(s) {
    const d = scale(s),
      v = value(s);
    if (s.n === 0 || s.n === d) return '';
    if (s.mode === 'fraction') return d === 10 || d === 100 ? (s.n / d).toFixed(places(d)) : '';
    for (const e of DECIMALS) if (exact(v, e)) return frac(Math.round(v * e), e);
    return '';
  }
  // The exact total. All decimals: a decimal with as many places as the most
  // precise cube. All fractions: over the common denominator, then as a mixed
  // number. A mix: a decimal when it ends by thousandths, else a simplest fraction.
  function total() {
    const L = stations.reduce((l, s) => lcm(l, scale(s)), 1);
    const T = stations.reduce((t, s) => t + s.n * (L / scale(s)), 0);
    const fracs = stations.filter((s) => s.mode === 'fraction'),
      decs = stations.filter((s) => s.mode === 'decimal');
    const FL = fracs.reduce((l, s) => lcm(l, scale(s)), 1);
    if (!fracs.length || (decs.length && 1000 % FL === 0)) {
      let p = Math.max(...decs.map((s) => places(scale(s))));
      while (p < 3 && (T * 10 ** p) % L) p++;
      const text = ((T * 10 ** p) / L / 10 ** p).toFixed(p);
      return { html: `<span>${text}</span>`, words: text };
    }
    let n = T,
      d = L;
    if (decs.length) {
      const g = gcd(n, d) || 1;
      n /= g;
      d /= g;
    }
    if (n === 0) return { html: '<span>0</span>', words: '0' };
    let html = frac(n, d),
      words = n + '/' + d;
    if (n >= d) {
      const w = Math.floor(n / d),
        r = n % d;
      if (!decs.length) {
        html += '<span class="op">=</span>';
        words += ' = ';
      } else html = words = '';
      html += r ? mixed(w, r, d) : `<span>${w}</span>`;
      words += r ? `${w} and ${r}/${d}` : w;
    }
    return { html, words };
  }

  // The selected cube's number is typed in place inside the sum.
  const edit = document.createElement('span');
  edit.className = 'edit';
  edit.innerHTML = `<span class="rec-frac" data-k="frac"><input class="f" data-k="num" inputmode="numeric" autocomplete="off" aria-label="Numerator: how many parts are filled"><span class="bar" aria-hidden="true"></span><input class="f" data-k="den" inputmode="numeric" autocomplete="off" aria-label="Denominator: how many equal parts make one whole"></span><input class="f" data-k="dec" inputmode="decimal" autocomplete="off" aria-label="Decimal value of the selected cube" hidden>`;
  const pick = (k) => edit.querySelector(`[data-k="${k}"]`);
  const numIn = pick('num'),
    denIn = pick('den'),
    decIn = pick('dec'),
    recFrac = pick('frac');
  const sumExpr = $('sumExpr'),
    prod = $('prod');
  const totalBtn = document.createElement('button');
  totalBtn.type = 'button';
  totalBtn.className = 'total';
  totalBtn.title = 'Tap to hide or show the total';
  totalBtn.addEventListener('click', () => {
    showTotal = !showTotal;
    renderRecord();
  });
  const fitInput = (el) => {
    el.style.width = Math.max(1, el.value.length) * 0.64 + 0.14 + 'em';
  };
  let shape = '';
  function renderRecord() {
    const want = stations.length + ':' + stations.indexOf(chosen);
    if (want !== shape) {
      shape = want;
      const nodes = [];
      stations.forEach((s, i) => {
        if (i) {
          const op = document.createElement('span');
          op.className = 'op';
          op.textContent = '+';
          nodes.push(op);
        }
        if (s === chosen) nodes.push(edit);
        else {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'term';
          b.addEventListener('click', () => choose(s));
          s.termBtn = b;
          nodes.push(b);
        }
      });
      const eq = document.createElement('span');
      eq.className = 'op';
      eq.textContent = '=';
      nodes.push(eq, totalBtn);
      sumExpr.replaceChildren(...nodes);
    }
    stations.forEach((s, i) => {
      if (s !== chosen) {
        s.termBtn.innerHTML = termHTML(s);
        s.termBtn.setAttribute('aria-label', `Cube ${i + 1}: ${termWords(s)}. Select this cube`);
      }
    });
    const fraction = chosen.mode === 'fraction',
      d = scale(chosen);
    recFrac.hidden = !fraction;
    decIn.hidden = fraction;
    if (fraction) {
      if (ui.activeElement !== numIn) {
        numIn.value = chosen.n;
        numIn.classList.remove('bad');
      }
      if (ui.activeElement !== denIn) {
        denIn.value = d;
        denIn.classList.remove('bad');
      }
      fitInput(numIn);
      fitInput(denIn);
    } else {
      if (ui.activeElement !== decIn) {
        decIn.value = decimalText(chosen);
        decIn.classList.remove('bad');
      }
      fitInput(decIn);
    }
    const t = total();
    totalBtn.innerHTML = showTotal ? t.html : '<span>?</span>';
    totalBtn.classList.toggle('veiled', !showTotal);
    totalBtn.setAttribute('aria-label', showTotal ? `Total ${t.words}. Hide the total` : 'Total hidden. Show the total');
    // Equal groups: when every cube holds the same amount, the sum is also a product.
    const first = stations[0];
    const same =
      stations.length > 1 &&
      first.n > 0 &&
      stations.every((s) => s.mode === first.mode && scale(s) === scale(first) && s.n === first.n);
    prod.hidden = !same;
    if (same)
      prod.innerHTML = `<span>${stations.length}</span><span class="op">×</span>${termHTML(first)}<span class="op">=</span>${
        showTotal ? t.html : '<span>?</span>'
      }`;
    for (const s of stations) {
      const alt = s === chosen ? equivalentHTML(s) : '';
      s.tag.innerHTML = termHTML(s) + (alt ? `<span class="eq">=</span><span class="alt">${alt}</span>` : '');
      s.tag.classList.toggle('sel', s === chosen);
      s.tag.setAttribute('aria-label', `Cube ${stations.indexOf(s) + 1}: ${termWords(s)}`);
      s.bed.material = s === chosen ? trayChosen : trayMat;
    }
    return t;
  }

  // ── Controls for the selected cube ──
  const parts = $('partition'),
    bundleInput = $('bundle'),
    bundleBox = $('bundleBox');
  function updateChoices() {
    const s = chosen;
    parts.replaceChildren();
    for (const d of s.mode === 'fraction' ? FRACTIONS : DECIMALS) {
      const option = document.createElement('option');
      option.value = String(d);
      option.textContent = s.mode === 'decimal' ? DEC_NAMES[d] : NAMES[d];
      parts.appendChild(option);
    }
    parts.value = String(scale(s));
    bundleBox.hidden = scale(s) < 100;
    bundleInput.checked = s.bundle;
    for (const m of ['fraction', 'decimal']) {
      const button = $(m + 'Mode'),
        on = m === s.mode;
      button.setAttribute('aria-pressed', String(on));
      button.classList.toggle('active', on);
    }
    $('addCube').disabled = stations.length >= MOST;
    $('dropCube').disabled = stations.length <= 1;
  }
  const announce = $('announce');
  function render(s, ruler = true) {
    buildPieces(s);
    if (ruler) drawRuler(s);
    const t = renderRecord();
    announce.textContent = `Cube ${stations.indexOf(s) + 1} holds ${termWords(s)}. Total ${showTotal ? t.words : 'hidden'}.`;
    requestRender();
  }
  function choose(s) {
    if (chosen === s) return;
    chosen = s;
    updateChoices();
    renderRecord();
    requestRender();
  }

  // ── The working number (from Fraction & Decimal Space) ──
  // `anchor` is the amount last chosen by dragging, stepping or typing. Changing
  // the partition or the reading never moves it, so a round trip comes home.
  function setValue(s, n) {
    const d = scale(s);
    n = clamp(Math.round(n), 0, d);
    s.anchor = n / d;
    if (s.n === n) return;
    s.n = n;
    render(s);
  }
  function show(s, n) {
    s.n = n;
    render(s);
  }
  function nearest(v, d) {
    const n = Math.round(v * d + 1e-9);
    return v > 0 && v < 1 ? clamp(n, 1, d - 1) : n;
  }
  const SNAP = 0.03,
    SNAP_REL = 0.12,
    SIMPLEST = FRACTIONS.filter((d) => d !== 100);
  function simplestFraction(v, s) {
    if (v <= 1e-9 || v >= 1 - 1e-9) return { n: Math.round(v) * s.fractionDen, d: s.fractionDen };
    const tol = Math.min(SNAP, SNAP_REL * v, SNAP_REL * (1 - v)) + 1e-9;
    for (const within of [1e-9, tol])
      for (const d of SIMPLEST) {
        const n = Math.round(v * d);
        if (n > 0 && n < d && Math.abs(n / d - v) <= within) return { n, d };
      }
    return { n: Math.round(v * 100), d: 100 };
  }
  // Fractions → decimals: keep the decimal partition when the value fits it,
  // else the first of hundredths or thousandths that is exact (1/8 → 0.125).
  function nearestDecimal(v, s) {
    const d = exact(v, s.decimalDen) ? s.decimalDen : exact(v, 100) ? 100 : exact(v, 1000) ? 1000 : Math.max(100, s.decimalDen);
    return { n: nearest(v, d), d };
  }
  function step(s, dir) {
    setValue(s, s.n + dir);
  }
  parts.addEventListener('change', () => {
    const s = chosen,
      d = Number(parts.value);
    if (!(s.mode === 'fraction' ? FRACTIONS : DECIMALS).includes(d)) return;
    if (s.mode === 'fraction') s.fractionDen = d;
    else s.decimalDen = d;
    updateChoices();
    show(s, nearest(s.anchor, d));
  });
  function changeMode(next) {
    const s = chosen;
    if (next === s.mode) return;
    s.mode = next;
    const f = next === 'fraction' ? simplestFraction(s.anchor, s) : nearestDecimal(s.anchor, s);
    if (next === 'fraction') s.fractionDen = f.d;
    else s.decimalDen = f.d;
    updateChoices();
    show(s, f.n);
  }
  $('fractionMode').addEventListener('click', () => changeMode('fraction'));
  $('decimalMode').addEventListener('click', () => changeMode('decimal'));
  bundleInput.addEventListener('change', () => {
    chosen.bundle = bundleInput.checked;
    render(chosen, false);
  });

  // Typing: the cube refills to match.
  const whole = (str) => (/^\d{1,3}$/.test(str.trim()) ? Number(str) : NaN);
  function setFraction(n, d) {
    const s = chosen;
    s.fractionDen = d;
    updateChoices();
    n = clamp(n, 0, d);
    s.anchor = n / d;
    show(s, n);
  }
  numIn.addEventListener('input', () => {
    const n = whole(numIn.value),
      d = whole(denIn.value);
    const ok = n >= 0 && n <= d && FRACTIONS.includes(d);
    numIn.classList.toggle('bad', !ok);
    fitInput(numIn);
    if (ok) setFraction(n, d);
  });
  let denEditNum = null;
  denIn.addEventListener('focus', () => {
    denEditNum = whole(numIn.value);
  });
  denIn.addEventListener('blur', () => {
    denEditNum = null;
  });
  denIn.addEventListener('input', () => {
    const n = denEditNum ?? whole(numIn.value),
      d = whole(denIn.value);
    const ok = FRACTIONS.includes(d);
    denIn.classList.toggle('bad', !ok);
    fitInput(denIn);
    if (ok) setFraction(Number.isNaN(n) ? 0 : Math.min(n, d), d);
  });
  decIn.addEventListener('input', () => {
    const m = decIn.value.trim().match(/^(0|1)?(?:\.(\d{0,3}))?$/);
    const v = m && (m[1] || m[2]) ? Number((m[1] || '0') + '.' + (m[2] || '0')) : NaN;
    const ok = v >= 0 && v <= 1;
    decIn.classList.toggle('bad', !ok);
    fitInput(decIn);
    if (!ok) return;
    // Typing more places moves to the finer partition; fewer keep the one showing.
    const s = chosen,
      typed = (m[2] || '').length;
    const d = typed === 3 ? 1000 : typed === 2 ? Math.max(100, s.decimalDen) : s.decimalDen;
    s.decimalDen = d;
    updateChoices();
    s.anchor = Math.round(v * d) / d;
    show(s, Math.round(v * d));
  });
  for (const el of [numIn, denIn, decIn]) {
    el.addEventListener('focus', () => setTimeout(() => el.select()));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'Escape') el.blur();
    });
    el.addEventListener('blur', renderRecord);
  }

  // Steppers repeat while held: thousandths are many small steps.
  function holdable(button, fn) {
    let wait, again, pressed = 0;
    const stop = () => {
      clearTimeout(wait);
      clearTimeout(again);
    };
    button.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      pressed = performance.now();
      fn();
      stop();
      wait = setTimeout(function repeat() {
        fn();
        again = setTimeout(repeat, 55);
      }, 420);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, stop);
    // Keyboard presses arrive as clicks with no pointer before them.
    button.addEventListener('click', () => {
      if (performance.now() - pressed > 900) fn();
    });
  }
  holdable($('less'), () => step(chosen, -1));
  holdable($('more'), () => step(chosen, 1));
  $('clear').addEventListener('click', () => setValue(chosen, 0));

  // ── Cubes on and off the table ──
  function addCube() {
    if (stations.length >= MOST) return;
    const like = chosen;
    const s = makeStation({ mode: like.mode, fractionDen: like.fractionDen, decimalDen: like.decimalDen, bundle: like.bundle });
    stations.push(s);
    layout();
    chosen = s;
    updateChoices();
    render(s);
  }
  function dropCube() {
    if (stations.length <= 1) return;
    const s = chosen,
      i = stations.indexOf(s);
    stations.splice(i, 1);
    for (const m of s.pieces.children) m.dispose();
    group.remove(s.group);
    s.tex.dispose();
    s.bandMat.dispose();
    s.tag.remove();
    layout();
    chosen = stations[Math.min(i, stations.length - 1)];
    updateChoices();
    render(chosen, false);
  }
  $('addCube').addEventListener('click', addCube);
  $('dropCube').addEventListener('click', dropCube);

  // ── Hands on the beads ──
  function projected(s, x) {
    const r = canvas.getBoundingClientRect(),
      v = ctx.project(new V3(s.ox + x, s.oy - LANE, BEAD_Z));
    return { x: r.left + ((v.x + 1) * r.width) / 2, y: r.top + ((1 - v.y) * r.height) / 2 };
  }
  const caster = new THREE.Raycaster();
  function aim(e) {
    const r = canvas.getBoundingClientRect();
    caster.setFromCamera(
      { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 },
      camera,
    );
    return caster.ray;
  }
  // Reach is measured on screen; the value is where the finger's ray passes the
  // rail in 3D, so the bead stays under the finger despite perspective. That
  // matters at thousandths, where a screen-space reading drifts by several.
  function where(e, s) {
    const a = projected(s, 0),
      b = projected(s, 1),
      dx = b.x - a.x,
      dy = b.y - a.y;
    const k = clamp(((e.clientX - a.x) * dx + (e.clientY - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const dist = Math.hypot(e.clientX - a.x - k * dx, e.clientY - a.y - k * dy);
    const ray = aim(e);
    const A = group.localToWorld(new V3(s.ox, s.oy - LANE, BEAD_Z)),
      u = group.localToWorld(new V3(s.ox + 1, s.oy - LANE, BEAD_Z)).sub(A);
    const v = ray.direction,
      w = A.clone().sub(ray.origin);
    const uu = u.dot(u),
      uv = u.dot(v),
      vv = v.dot(v),
      den = uu * vv - uv * uv;
    // `along` is not clamped: past the end of the rail a geared drag keeps counting.
    const along = den > 1e-12 ? (uv * v.dot(w) - vv * u.dot(w)) / den : k;
    return { t: clamp(along, 0, 1), along, dist };
  }
  function stationAt(e) {
    aim(e);
    for (const hit of caster.intersectObjects(
      stations.map((s) => s.group),
      true,
    )) {
      let o = hit.object;
      while (o && !o.userData.station) o = o.parent;
      if (o) return o.userData.station;
    }
    return null;
  }
  // Hundredths and thousandths are geared. Every piece takes the same pull a
  // tenth takes, a tenth of the rail, whatever its size, so one or two
  // thousandths can be placed exactly. A geared grab never jumps: it counts
  // on from where the cube already is, and lifting and grabbing again carries
  // on. Build 0.347 as 3 tenths, switch to hundredths for 4, then thousandths
  // for 7: each switch keeps the amount. Coarser partitions follow the finger.
  const PULL = 0.1;
  const geared = (s) => scale(s) >= 100;
  let drag = null;
  const fromT = (s, t) => setValue(s, t * scale(s));
  function pull(e) {
    const { s } = drag,
      d = scale(s),
      { along } = where(e, s);
    const want = drag.n0 + Math.round((along - drag.t0) / PULL);
    setValue(s, want);
    // Pulling past empty or full re-anchors, so turning back answers at once.
    if (want < 0 || want > d) {
      drag.n0 = clamp(want, 0, d);
      drag.t0 = along;
    }
  }
  on('pointerdown', (e) => {
    camera.updateMatrixWorld();
    let best = null;
    for (const s of stations) {
      const h = where(e, s);
      if (!best || h.dist < best.dist) best = { s, ...h };
    }
    if (best && best.dist <= (e.pointerType === 'touch' ? 49 : 35)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      drag = { s: best.s, id: e.pointerId, geared: geared(best.s), t0: best.along, n0: best.s.n };
      canvas.focus?.({ preventScroll: true });
      choose(best.s);
      if (!drag.geared) fromT(best.s, best.t);
      return;
    }
    const s = stationAt(e);
    if (s) {
      e.preventDefault();
      e.stopImmediatePropagation();
      choose(s);
    }
  });
  on('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    e.preventDefault();
    if (drag.geared) pull(e);
    else fromT(drag.s, where(e, drag.s).t);
  });
  function release(e) {
    if (drag?.id === e.pointerId) drag = null;
  }
  on('pointerup', release);
  on('pointercancel', release);
  on('keydown', (e) => {
    const s = chosen,
      d = scale(s);
    const keys = {
      ArrowLeft: () => step(s, -1),
      ArrowDown: () => step(s, -1),
      ArrowRight: () => step(s, 1),
      ArrowUp: () => step(s, 1),
      Home: () => setValue(s, 0),
      End: () => setValue(s, d),
      PageUp: () => setValue(s, (Math.floor(value(s) * 10 + 1e-9) + 1) * (d / 10)),
      PageDown: () => setValue(s, (Math.ceil(value(s) * 10 - 1e-9) - 1) * (d / 10)),
      '[': () => choose(stations[(stations.indexOf(s) + stations.length - 1) % stations.length]),
      ']': () => choose(stations[(stations.indexOf(s) + 1) % stations.length]),
    };
    if (!keys[e.key] || ((e.key === 'PageUp' || e.key === 'PageDown') && d % 10)) return;
    e.preventDefault();
    keys[e.key]();
  });

  // ── Start: two cubes, mid-sum ──
  for (const n of [6, 7]) stations.push(makeStation({ mode: 'decimal', decimalDen: 10, n }));
  layout();
  chosen = stations[0];
  updateChoices();
  for (const s of stations) render(s);
  // Rulers are printed in Lexend; reprint once the face has arrived.
  document.fonts?.load(`800 100px ${FONT}`).then(() => {
    for (const s of stations) drawRuler(s);
    requestRender();
  });

  const tagPoint = new V3();
  return {
    bounds() {
      const last = stations[stations.length - 1];
      const cols = Math.min(stations.length, PER_ROW);
      return new THREE.Box3(
        new V3(FX0, last.oy + FY0, -TRAY_D),
        new V3((cols - 1) * PITCH_X + FX1, FY1, 1),
      );
    },
    project() {
      for (const s of stations) {
        // Number tags only once a cube is big enough on screen to carry one.
        const a = ctx.screen(tagPoint.set(s.ox, s.oy, 0)),
          b = ctx.screen(tagPoint.set(s.ox + 1, s.oy, 0));
        const p = ctx.screen(tagPoint.set(s.ox + 0.5, s.oy + 0.55, 1.16));
        s.tag.hidden = p.behind || Math.hypot(b.x - a.x, b.y - a.y) < 64;
        s.tag.style.left = p.x + 'px';
        s.tag.style.top = p.y + 'px';
      }
    },
    save: () => ({
      chosen: stations.indexOf(chosen),
      showTotal,
      cubes: stations.map(({ mode, fractionDen, decimalDen, n, bundle, anchor }) => ({
        mode,
        fractionDen,
        decimalDen,
        n,
        bundle,
        anchor,
      })),
    }),
    targets: () =>
      Object.fromEntries(stations.map((s, i) => ['bead' + i, s.bead.position.clone().add(s.group.position)])),
  };
}
