import { INSET as GAP } from '../units.js';
import { FRACTION_DENOMINATORS, fractionColor } from '../math-things-fractions.js';
import {
  DECIMAL_UNIT_COLORS,
  decimalEnamelBounds,
  tenthPosition,
  hundredthPosition,
} from '../decimal-geometry.js';
// Adapted from apps/fraction-number-line/index.html @ d93c4eb. Coordinates are local to group.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mount(ctx) {
  const { group, canvas, camera, on, requestRender, MAX_ANISO } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="header-controls">
<div class="seg" role="group" aria-label="Number representation">
<button class="seg-btn mode-label active" id="fractionMode" type="button" aria-pressed="true">Fractions</button>
<button class="seg-btn mode-label" id="decimalMode" type="button" aria-pressed="false">Decimals</button>
</div>
<select id="partition" aria-label="Choose subdivision of the unit cube"></select>
<div class="pv-toggle-wrap" id="bundleBox" hidden>
<svg class="pv-icon" width="38" height="18" viewBox="0 0 38 18" fill="none" aria-hidden="true" focusable="false">
<rect x="0" y="4" width="7" height="10" rx="1.5" fill="#FF9F0A"/>
<rect x="9" y="4" width="7" height="10" rx="1.5" fill="#FF9F0A"/>
<polyline points="18,9 21,9" stroke="#86868B" stroke-width="1.5" stroke-linecap="round"/>
<polyline points="19.5,6.5 22,9 19.5,11.5" stroke="#86868B" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
<rect x="23" y="4" width="15" height="10" rx="1.5" fill="#64D2FF"/>
<line x1="28.5" y1="4" x2="28.5" y2="14" stroke="rgba(255,255,255,0.25)" stroke-width="0.8"/>
<line x1="33" y1="4" x2="33" y2="14" stroke="rgba(255,255,255,0.25)" stroke-width="0.8"/>
</svg>
<label class="pv-pill" title="Combine ten hundredths into one tenth">
<input type="checkbox" id="bundle" checked aria-label="Place-value grouping: combine ten hundredths into one tenth">
<span class="pv-pill-track"><span class="pv-pill-thumb"></span></span>
</label>
</div>
</div>
</div>
<div class="record" id="record">
<div class="rec-expr" id="recExpr">
<span class="rec-frac" id="recFrac">
<input class="f" id="numIn" inputmode="numeric" autocomplete="off" aria-label="Numerator: how many parts are filled">
<span class="bar" aria-hidden="true"></span>
<input class="f" id="denIn" inputmode="numeric" autocomplete="off" aria-label="Denominator: how many equal parts make one whole">
</span>
<input class="f" id="decIn" inputmode="decimal" autocomplete="off" aria-label="Decimal value" hidden>
<span class="op" id="recEq" hidden>=</span>
<span class="res" id="recRes" hidden></span>
</div>
</div>
<div class="tools steppers" role="group" aria-label="Add and remove slices">
<button class="tool" type="button" id="less" aria-label="Remove one slice">−</button>
<button class="tool" type="button" id="more" aria-label="Add one slice">+</button>
<button class="tool" type="button" id="clear" aria-label="Clear all slices">↺</button>
</div>
<div class="sr-only" id="announce" aria-live="polite" role="status" aria-atomic="true"></div>`,
    ``,
  );
  let dragging = false,
    dragId = null;
  const redraw = requestRender;
  const V3 = THREE.Vector3,
    clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const TRAY_D = 0.14,
    BAND = 1.9,
    LANE = 0.22;
  const FRACTIONS = FRACTION_DENOMINATORS,
    DECIMALS = [10, 100];
  const PAL = {
    ones: DECIMAL_UNIT_COLORS.one,
    tenths: DECIMAL_UNIT_COLORS.tenth,
    hundredths: DECIMAL_UNIT_COLORS.hundredth,
  };
  const state = { mode: 'fraction', fractionDen: 4, decimalDen: 10, numerator: 1, denominator: 4, bundle: true };
  const scale = () => (state.mode === 'fraction' ? state.fractionDen : state.decimalDen);
  const position = () => state.numerator / state.denominator;
  const parts = ui.getElementById('partition');
  const bundleInput = ui.getElementById('bundle'),
    bundleBox = ui.getElementById('bundleBox');
  const announce = ui.getElementById('announce');
  function enamelMaterial(color) {
    const m = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.4,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSeamP;\nvarying vec3 vSeamN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeamP = position;\nvSeamN = normal;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSeamP;\nvarying vec3 vSeamN;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
                        {
                            vec3 dist = abs(fract(vSeamP + 0.5) - 0.5);
                            vec3 aa = fwidth(vSeamP) * 1.25;
                            vec3 groove = 1.0 - smoothstep(vec3(0.02) - aa, vec3(0.02) + aa, dist);
                            vec3 along = 1.0 - step(vec3(0.55), abs(vSeamN));
                            float seam = max(max(groove.x * along.x, groove.y * along.y), groove.z * along.z);
                            diffuseColor.rgb *= 1.0 - 0.42 * seam;
                        }`,
        );
    };
    return m;
  }

  const ones = enamelMaterial(PAL.ones);
  const tenth = enamelMaterial(PAL.tenths),
    hundredth = enamelMaterial(PAL.hundredths);
  // A denominator has ONE enamel color everywhere: lines, bars, and circles.
  // Never tint by numerator or draw translucent overlapping faces.
  const fractionMaterials = new Map(FRACTIONS.map((d) => [d, enamelMaterial(fractionColor(d))]));
  const trayMat = new THREE.MeshStandardMaterial({ color: 0xe5e5ea, roughness: 0.62 });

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
  const TRACK_END = 2.45,
    LOCAL_LEFT = -0.25,
    LOCAL_RIGHT = 1.25;
  const bed = new THREE.Mesh(new RoundedBoxGeometry(TRACK_END + 0.6, BAND + 1.2, TRAY_D, 2, 0.035), trayMat);
  bed.position.set((TRACK_END - 0.6) / 2, (1.2 - BAND) / 2, -TRAY_D / 2);
  bed.castShadow = bed.receiveShadow = true;
  group.add(bed);
  const ZONE = ['#FFFFFF', '#D1D1D6']; // alternating ten-zones, as in Volume Space
  const zoneMats = ZONE.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.55 }));
  for (let i = 0; i < 3; i++) {
    const width = Math.min(10, TRACK_END - i * 10);
    if (width <= 0) continue;
    const zone = new THREE.Mesh(new THREE.PlaneGeometry(width, 1.15), zoneMats[i % 2]);
    zone.position.set(i * 10 + width / 2, 0.6, 0.002);
    zone.receiveShadow = true;
    group.add(zone);
  }
  // Printed bands are drawn at a fixed number of pixels per world unit, exactly as
  // Volume Space does, so numerals keep their true proportions on the 3D surface.
  // The magnified 0–1 piece gets far more pixels per unit than the receding tail.
  const NPX = 1024,
    TPX = 128,
    BAND_H = BAND - 0.035,
    FONT = 'Lexend, system-ui, sans-serif';
  const ROW = 0.6,
    WHOLE_SIZE = 0.3; // label row (units in from the track) and whole-number size
  const bandCanvas = document.createElement('canvas');
  bandCanvas.width = Math.round((LOCAL_RIGHT - LOCAL_LEFT) * NPX);
  bandCanvas.height = Math.round(BAND_H * NPX);
  const tex = new THREE.CanvasTexture(bandCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, MAX_ANISO);
  const bandMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.62,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const band = new THREE.Mesh(new THREE.PlaneGeometry(LOCAL_RIGHT - LOCAL_LEFT, BAND_H), bandMat);
  band.position.set((LOCAL_LEFT + LOCAL_RIGHT) / 2, -BAND_H / 2, 0.006);
  group.add(band);
  // The remainder of the same ruler is engraved at whole-unit spacing.
  const tailCanvas = document.createElement('canvas');
  tailCanvas.width = Math.round((TRACK_END - LOCAL_RIGHT) * TPX);
  tailCanvas.height = Math.round(BAND_H * TPX);
  const tailTex = new THREE.CanvasTexture(tailCanvas);
  tailTex.colorSpace = THREE.SRGBColorSpace;
  tailTex.anisotropy = Math.min(8, MAX_ANISO);
  const tailMaterial = new THREE.MeshStandardMaterial({
    map: tailTex,
    roughness: 0.62,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const tail = new THREE.Mesh(new THREE.PlaneGeometry(TRACK_END - LOCAL_RIGHT, BAND_H), tailMaterial);
  tail.position.set((LOCAL_RIGHT + TRACK_END) / 2, -BAND_H / 2, 0.006);
  group.add(tail);
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, TRACK_END + 0.22, 12), metal);
  rail.rotation.z = -Math.PI / 2;
  rail.position.set((TRACK_END - 0.22) / 2, -LANE, 0.03);
  rail.castShadow = rail.receiveShadow = true;
  group.add(rail);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), metal);
  hub.position.set(-LANE, -LANE, 0.04);
  hub.castShadow = true;
  group.add(hub);

  // Identical 1×1×1 geometry to the piece at Volume Space's origin.
  const oneBounds = decimalEnamelBounds('one');
  const unitGeometry = new RoundedBoxGeometry(oneBounds.x, oneBounds.y, oneBounds.z, 3, 0.1);
  unitGeometry.translate(oneBounds.cx, oneBounds.cy, oneBounds.cz);
  const fullCube = new THREE.Mesh(unitGeometry, ones);
  fullCube.userData.decimalKind = 'one';
  fullCube.castShadow = fullCube.receiveShadow = true;
  group.add(fullCube);
  // The faintest ghost of the whole cube, so a part-filled cube is always seen against its one.
  // Only its inside faces are drawn, so it never lays a film over the pieces; hairline edges trace it.
  const ghost = new THREE.Mesh(
    unitGeometry,
    new THREE.MeshStandardMaterial({
      color: 0x8e8e93,
      roughness: 0.3,
      transparent: true,
      opacity: 0.05,
      depthWrite: false,
      side: THREE.BackSide,
    }),
  );
  const ghostBox = new THREE.BoxGeometry(1 - 2 * GAP, 1 - 2 * GAP, 1 - 2 * GAP);
  ghostBox.translate(0.5, 0.5, 0.5);
  ghost.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(ghostBox),
      new THREE.LineBasicMaterial({ color: 0x1d1d1f, transparent: true, opacity: 0.06, depthWrite: false }),
    ),
  );
  ghost.renderOrder = 1;
  group.add(ghost);
  const pieces = new THREE.Group();
  group.add(pieces);
  const geos = new Map();
  function pieceGeometry(width) {
    const key = width.toFixed(7);
    if (geos.has(key)) return geos.get(key);
    const gap = Math.min(0.004, width * 0.14),
      size = Math.max(width - gap, 0.002),
      r = Math.min(0.045, size * 0.14);
    const g = new RoundedBoxGeometry(size, 0.9, 0.9, 2, r);
    g.translate(width / 2, 0.5, 0.5);
    geos.set(key, g);
    return g;
  }
  function addPiece(x, w, mat) {
    if (w < 1e-8) return;
    const obj = new THREE.Mesh(pieceGeometry(w), mat);
    obj.position.x = x;
    obj.castShadow = obj.receiveShadow = true;
    pieces.add(obj);
  }
  function makeDecimalGeometry(kind) {
    const b = decimalEnamelBounds(kind);
    const r = Math.min(0.045, Math.min(b.x, b.y, b.z) * 0.14);
    const g = new RoundedBoxGeometry(b.x, b.y, b.z, 2, r);
    g.translate(b.cx, b.cy, b.cz);
    return g;
  }
  const tenthGeo = makeDecimalGeometry('tenth');
  const hundredthGeo = makeDecimalGeometry('hundredth');
  function addDecimalPiece(geo, pos, mat, kind) {
    const obj = new THREE.Mesh(geo, mat);
    obj.position.set(pos.x, pos.y, pos.z);
    obj.userData.decimalKind = kind;
    obj.castShadow = obj.receiveShadow = true;
    pieces.add(obj);
  }
  const beadR = 0.105,
    bead = new THREE.Group();
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(beadR, 32, 24), chrome);
  sphere.castShadow = true;
  bead.add(sphere);
  for (const off of [-0.043, 0, 0.043]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(Math.sqrt(beadR * beadR - off * off) + 0.001, 0.005, 6, 32),
      groove,
    );
    ring.rotation.y = Math.PI / 2;
    ring.position.x = off;
    bead.add(ring);
  }
  group.add(bead);
  function format() {
    const p = position();
    if (p === 0) return '0';
    if (p === 1) return '1';
    if (state.mode === 'fraction') {
      const n = p * scale();
      return Math.abs(n - Math.round(n)) < 1e-8
        ? Math.round(n) + '/' + scale()
        : state.numerator + '/' + state.denominator;
    }
    if (Math.abs(p - Number(p.toFixed(2))) > 1e-8) return '≈' + p.toFixed(2);
    const aligned = Math.abs(p * scale() - Math.round(p * scale())) < 1e-8;
    return p.toFixed(aligned ? (scale() === 10 ? 1 : 2) : 2);
  }
  function updateChoices() {
    parts.replaceChildren();
    for (const d of state.mode === 'fraction' ? FRACTIONS : DECIMALS) {
      const option = document.createElement('option');
      option.value = String(d);
      option.textContent =
        state.mode === 'decimal'
          ? d === 10
            ? 'Tenths (0.1)'
            : 'Hundredths (0.01)'
          : {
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
            }[d];
      parts.appendChild(option);
    }
    parts.value = String(scale());
    bundleBox.hidden = scale() !== 100;
    for (const m of ['fraction', 'decimal']) {
      const button = ui.getElementById(m + 'Mode');
      const selected = m === state.mode;
      button.setAttribute('aria-pressed', String(selected));
      button.classList.toggle('active', selected);
    }
  }
  function renderBlocks() {
    pieces.clear();
    const p = position(),
      d = scale();
    bead.position.set(p, -LANE, beadR + 0.06);
    fullCube.visible = p >= 1 - 1e-10;
    ghost.visible = !fullCube.visible;
    let oneCount = fullCube.visible ? 1 : 0,
      tenthCount = 0,
      hundredthCount = 0;
    const setSummary = () => {
      ui.getElementById('record').dataset.decimalPieces = `${oneCount},${tenthCount},${hundredthCount}`;
    };
    if (p <= 1e-10 || fullCube.visible) {
      setSummary();
      return;
    }
    if (state.mode === 'fraction') {
      const n = Math.floor(p * d + 1e-8);
      const partMaterial = fractionMaterials.get(d);
      if (d === 100) {
        // Hundredths have their exact place-value colors in every reading mode.
        // When bundling is on, a full group of ten contiguous orange rods
        // becomes a single cyan tenth slab; remaining hundredths stack vertically as rods.
        let first = 0;
        if (state.bundle) {
          const groups = Math.floor(n / 10);
          for (let i = 0; i < groups; i++) {
            addDecimalPiece(tenthGeo, tenthPosition(i), tenth, 'tenth');
            tenthCount++;
          }
          first = groups * 10;
        }
        for (let i = first; i < n; i++) {
          addDecimalPiece(hundredthGeo, hundredthPosition(Math.floor(i / 10), i % 10), hundredth, 'hundredth');
          hundredthCount++;
        }
      } else {
        for (let i = 0; i < n; i++) addPiece(i / d, 1 / d, partMaterial);
      }
      const remainder = p - n / d;
      if (remainder > 1e-8) addPiece(n / d, remainder, partMaterial);
    } else if (d === 10) {
      const n = Math.floor(p * 10 + 1e-8);
      for (let i = 0; i < n; i++) {
        addDecimalPiece(tenthGeo, tenthPosition(i), tenth, 'tenth');
        tenthCount++;
      }
      if (p - n / 10 > 1e-8) addPiece(n / 10, p - n / 10, tenth);
    } else {
      const n = Math.floor(p * 100 + 1e-8);
      let start = 0;
      if (state.bundle) {
        const groups = Math.floor(n / 10);
        for (let i = 0; i < groups; i++) {
          addDecimalPiece(tenthGeo, tenthPosition(i), tenth, 'tenth');
          tenthCount++;
        }
        start = groups * 10;
      }
      for (let i = start; i < n; i++) {
        addDecimalPiece(hundredthGeo, hundredthPosition(Math.floor(i / 10), i % 10), hundredth, 'hundredth');
        hundredthCount++;
      }
      if (p - n / 100 > 1e-8) addPiece(n / 100, p - n / 100, hundredth);
    }
    setSummary();
  }
  // Text centred on its glyph box; shrinks to fit maxW (Volume Space's drawNumber).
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
  // A printed fraction is stacked, as students write it: numerator, bar, denominator.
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
  // Which ticks of the current partition carry a printed label.
  // Fine partitions print only their landmarks: thirds for ninths, quarters for
  // twelfths and sixteenths, tenths for hundredths. Every stop-mark is still engraved.
  function labelStep(d) {
    return d === 100 ? (state.mode === 'fraction' ? 20 : 10) : d === 16 ? 4 : d === 12 || d === 9 ? 3 : 1;
  }
  function labelFor(i, d) {
    return state.mode === 'fraction' ? { n: i, d } : { t: (i / d).toFixed(d === 100 && i % 10 ? 2 : 1) };
  }
  function renderRuler() {
    const g = bandCanvas.getContext('2d'),
      W = bandCanvas.width,
      H = bandCanvas.height,
      d = scale();
    const tx = (x) => (x - LOCAL_LEFT) * NPX,
      U = NPX;
    g.fillStyle = '#FFFFFF';
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.fillRect(0, 0, W, 3); // seam against the track
    // Bead stop-marks: wholes are longest, then labelled marks, then the rest.
    const step = labelStep(d);
    for (let i = 0; i <= d; i++) {
      const whole = i === 0 || i === d,
        labelled = i % step === 0;
      const w = (whole ? 0.014 : labelled ? 0.009 : 0.006) * U;
      g.fillStyle = whole ? 'rgba(0,0,0,0.30)' : labelled ? 'rgba(0,0,0,0.20)' : 'rgba(0,0,0,0.13)';
      g.fillRect(tx(i / d) - w / 2, 4, w, (whole ? 0.36 : labelled ? 0.26 : 0.17) * U);
    }
    // The label the bead rests on is printed dark; the record above shows the
    // exact value wherever the bead stops.
    const p = position(),
      pd = Math.round(p * d);
    const current = Math.abs(p * d - pd) < 1e-8 ? pd : -1;
    drawText(g, '0', tx(0), ROW * U, 800, WHOLE_SIZE * U, '#1D1D1F');
    drawText(g, '1', tx(1), ROW * U, 800, WHOLE_SIZE * U, '#1D1D1F');
    // Decimal labels are wide for their spacing, so alternate ones drop a row.
    const stagger = state.mode === 'decimal',
      maxW = (((stagger ? 1.5 : 0.86) * step) / d) * U;
    for (let i = step; i < d; i += step) {
      const hot = i === current,
        lab = labelFor(i, d);
      const color = hot ? '#1D1D1F' : '#6E6E73',
        weight = hot ? 800 : 600;
      if (lab.t)
        drawText(
          g,
          lab.t,
          tx(i / d),
          (ROW + (stagger && (i / step) % 2 ? 0.17 : -0.03)) * U,
          weight,
          0.13 * U,
          color,
          maxW,
        );
      else drawFraction(g, lab.n, lab.d, tx(i / d), ROW * U, weight, 0.13 * U, color, maxW);
    }
    tex.needsUpdate = true;
  }
  function renderTailRuler() {
    const g = tailCanvas.getContext('2d'),
      W = tailCanvas.width,
      H = tailCanvas.height,
      U = TPX;
    const tx = (x) => (x - LOCAL_RIGHT) * U;
    // Opaque porcelain in Volume Space's alternating ten-zones: a transparent
    // canvas texture produces a black slab on MeshStandardMaterial.
    for (let z = 0; z * 10 < TRACK_END; z++) {
      const a = Math.max(tx(z * 10), 0),
        b = Math.min(tx(z * 10 + 10), W);
      g.fillStyle = ZONE[z % 2];
      g.fillRect(a, 0, b - a, H);
    }
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.fillRect(0, 0, W, 3);
    for (let n = 2; n <= TRACK_END; n++) {
      const major = n % 10 === 0,
        w = major ? 4 : 2.5;
      g.fillStyle = major ? 'rgba(0,0,0,0.26)' : 'rgba(0,0,0,0.15)';
      g.fillRect(tx(n) - w / 2, 4, w, (major ? 0.6 : 0.42) * U);
      // Continuous count on the same row and scale as 0 and 1: decades are anchors.
      drawText(g, String(n), tx(n), ROW * U, major ? 800 : 500, WHOLE_SIZE * U, major ? '#1D1D1F' : '#4A4A4F', 0.9 * U);
    }
    tailTex.needsUpdate = true;
  }
  const numIn = ui.getElementById('numIn'),
    denIn = ui.getElementById('denIn'),
    decIn = ui.getElementById('decIn');
  const recFrac = ui.getElementById('recFrac'),
    recEq = ui.getElementById('recEq'),
    recRes = ui.getElementById('recRes');
  // Each typeable factor is sized to its digits, as in Volume Space's equation.
  const fitInput = (el) => {
    el.style.width = Math.max(1, el.value.length) * 0.64 + 0.14 + 'em';
  };
  function shownFraction() {
    const d = scale(),
      n = position() * d;
    return Math.abs(n - Math.round(n)) < 1e-8 ? { n: Math.round(n), d } : { n: state.numerator, d: state.denominator };
  }
  function decimalText() {
    const p = position();
    for (const places of state.mode === 'decimal' && scale() === 100 ? [2] : [1, 2])
      if (Math.abs(p * 10 ** places - Math.round(p * 10 ** places)) < 1e-8) return p.toFixed(places);
    return '≈' + p.toFixed(2);
  }
  function stacked(n, d) {
    return `<span class="rec-frac"><span>${n}</span><span class="bar"></span><span>${d}</span></span>`;
  }
  function renderRecord() {
    const fraction = state.mode === 'fraction';
    recFrac.hidden = !fraction;
    decIn.hidden = fraction;
    let equivalent = '';
    if (fraction) {
      const f = shownFraction();
      if (ui.activeElement !== numIn) {
        numIn.value = f.n;
        numIn.classList.remove('bad');
      }
      if (ui.activeElement !== denIn) {
        denIn.value = f.d;
        denIn.classList.remove('bad');
      }
      fitInput(numIn);
      fitInput(denIn);
      // Tenths and hundredths ARE place values: say so with the decimal.
      if (f.d === 10 || f.d === 100) equivalent = (f.n / f.d).toFixed(f.d === 10 ? 1 : 2);
    } else {
      if (ui.activeElement !== decIn) {
        decIn.value = decimalText();
        decIn.classList.remove('bad');
      }
      fitInput(decIn);
      const p = position();
      for (const d of [10, 100])
        if (Math.abs(p * d - Math.round(p * d)) < 1e-8) {
          equivalent = stacked(Math.round(p * d), d);
          break;
        }
    }
    recEq.hidden = recRes.hidden = !equivalent;
    recRes.innerHTML = equivalent;
  }
  function setFraction(n, d) {
    state.fractionDen = d;
    updateChoices();
    n = clamp(n, 0, d);
    state.anchor = n / d;
    show(n, d);
  }
  const whole = (s) => (/^\d{1,3}$/.test(s.trim()) ? Number(s) : NaN);
  numIn.addEventListener('input', () => {
    const n = whole(numIn.value),
      d = whole(denIn.value);
    const ok = n >= 0 && n <= d && FRACTIONS.includes(d);
    numIn.classList.toggle('bad', !ok);
    fitInput(numIn);
    if (ok) setFraction(n, d);
  });
  // Retyping a denominator passes through shorter ones (100 via 10), and each
  // live preview clamps the numerator. Every preview starts from the numerator
  // as it was when the denominator edit began, so 37/100 survives a retype.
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
    const m = decIn.value.trim().match(/^(0|1)?(?:\.(\d{0,2}))?$/);
    const v = m && (m[1] || m[2]) ? Number((m[1] || '0') + '.' + (m[2] || '0')) : NaN;
    const ok = v >= 0 && v <= 1;
    decIn.classList.toggle('bad', !ok);
    fitInput(decIn);
    if (!ok) return;
    // Typing hundredths moves to the hundredths partition; tenths keep whichever is showing.
    const d = (m[2] || '').length === 2 ? 100 : state.decimalDen;
    state.decimalDen = d;
    updateChoices();
    state.anchor = Math.round(v * d) / d;
    show(Math.round(v * d), d);
  });
  for (const el of [numIn, denIn, decIn]) {
    // Select after the click lands, so typing always replaces the number.
    el.addEventListener('focus', () => setTimeout(() => el.select()));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'Escape') el.blur();
    });
    el.addEventListener('blur', renderRecord); // an unfinished entry snaps back to the cube
  }
  function render() {
    renderBlocks();
    renderRuler();
    renderRecord();
    announce.textContent = 'The unit cube is filled to ' + format() + '.';
    redraw();
  }
  // ── THE WORKING NUMBER ──
  // `anchor` is the amount the student last chose: by dragging, stepping or
  // typing. Changing the partition or switching fractions ↔ decimals never moves
  // it; the cube shows the nearest whole number of the new pieces. Every toggle
  // snaps from the anchor, never from the previous snap, so a round trip
  // (2/3 → fourths → halves → thirds) always comes home to 2/3.
  state.anchor = state.numerator / state.denominator;
  function setValue(n, d) {
    n = clamp(Math.round(n), 0, d);
    state.anchor = n / d;
    if (state.numerator === n && state.denominator === d) return;
    state.numerator = n;
    state.denominator = d;
    render();
  }
  function show(n, d) {
    state.numerator = n;
    state.denominator = d;
    render();
  }
  // Nearest piece of a partition. A cube that has something in it never snaps
  // to empty, and a part-filled cube never snaps to full.
  function nearest(v, d) {
    const n = Math.round(v * d + 1e-9);
    return v > 0 && v < 1 ? clamp(n, 1, d - 1) : n;
  }
  // Decimals → fractions: the simplest fraction close to the decimal.
  // Exact matches win first (0.5 → 1/2, 0.4 → 2/5, 0.1 → 1/10, never 1/9);
  // otherwise 0.28 → 1/4, 0.33 → 1/3, 0.72 → 3/4. "Close" is within 0.03,
  // tightened near 0 and 1 so a small amount is never doubled (0.07 → 1/16,
  // not 1/10). Anything else stays exact in hundredths.
  const SNAP = 0.03,
    SNAP_REL = 0.12,
    SIMPLEST = FRACTIONS.filter((d) => d !== 100);
  function simplestFraction(v) {
    if (v <= 1e-9 || v >= 1 - 1e-9) return { n: Math.round(v) * state.fractionDen, d: state.fractionDen };
    const tol = Math.min(SNAP, SNAP_REL * v, SNAP_REL * (1 - v)) + 1e-9;
    for (const within of [1e-9, tol])
      for (const d of SIMPLEST) {
        const n = Math.round(v * d);
        if (n > 0 && n < d && Math.abs(n / d - v) <= within) return { n, d };
      }
    return { n: Math.round(v * 100), d: 100 };
  }
  // Fractions → decimals: stay on the decimal partition in use when the value
  // fits it exactly (1/2 → 0.5); otherwise round to hundredths (1/3 → 0.33).
  function nearestDecimal(v) {
    const d = Math.abs(v * state.decimalDen - Math.round(v * state.decimalDen)) < 1e-9 ? state.decimalDen : 100;
    return { n: nearest(v, d), d };
  }
  function setFromPosition(x) {
    setValue(Math.round(clamp(x, 0, 1) * scale()), scale());
  }
  function step(dir) {
    const d = scale(),
      p = position() * d;
    setValue(dir > 0 ? Math.floor(p + 1e-9) + 1 : Math.ceil(p - 1e-9) - 1, d);
  }
  parts.addEventListener('change', () => {
    const d = Number(parts.value);
    if (!(state.mode === 'fraction' ? FRACTIONS : DECIMALS).includes(d)) return;
    if (state.mode === 'fraction') state.fractionDen = d;
    else state.decimalDen = d;
    updateChoices();
    show(nearest(state.anchor, d), d);
  });
  function changeMode(next) {
    if (next === state.mode) return;
    state.mode = next;
    const f = next === 'fraction' ? simplestFraction(state.anchor) : nearestDecimal(state.anchor);
    if (next === 'fraction') state.fractionDen = f.d;
    else state.decimalDen = f.d;
    updateChoices();
    show(f.n, f.d);
  }
  ui.getElementById('fractionMode').addEventListener('click', () => changeMode('fraction'));
  ui.getElementById('decimalMode').addEventListener('click', () => changeMode('decimal'));
  bundleInput.addEventListener('change', () => {
    state.bundle = bundleInput.checked;
    render();
  });
  ui.getElementById('less').addEventListener('click', () => step(-1));
  ui.getElementById('more').addEventListener('click', () => step(1));
  ui.getElementById('clear').addEventListener('click', () => setValue(0, scale()));
  function projected(x) {
    const r = canvas.getBoundingClientRect(),
      v = ctx.project(new V3(x, -LANE, beadR + 0.06));
    return { x: r.left + ((v.x + 1) * r.width) / 2, y: r.top + ((1 - v.y) * r.height) / 2 };
  }
  function where(e) {
    const a = projected(0),
      b = projected(1),
      dx = b.x - a.x,
      dy = b.y - a.y;
    const t = clamp(((e.clientX - a.x) * dx + (e.clientY - a.y) * dy) / (dx * dx + dy * dy), 0, 1);
    return { t, dist: Math.hypot(e.clientX - a.x - t * dx, e.clientY - a.y - t * dy) };
  }
  // Bead receives the gesture before OrbitControls, as in the parent application.
  on('pointerdown', (e) => {
    camera.updateMatrixWorld();
    const hit = where(e);
    if (hit.dist > (e.pointerType === 'touch' ? 49 : 35)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    dragging = true;
    dragId = e.pointerId;
    canvas.focus({ preventScroll: true });
    setFromPosition(hit.t);
  });
  on('pointermove', (e) => {
    if (!dragging || dragId !== e.pointerId) return;
    e.preventDefault();
    setFromPosition(where(e).t);
  });
  function stop(e) {
    if (!dragging || dragId !== e.pointerId) return;
    dragging = false;
    dragId = null;
  }
  on('pointerup', stop);
  on('pointercancel', stop);
  on('keydown', (e) => {
    if (['ArrowLeft', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      step(-1);
    } else if (['ArrowRight', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      step(1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setValue(0, scale());
    } else if (e.key === 'End') {
      e.preventDefault();
      setValue(scale(), scale());
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      setValue(Math.ceil(position() * 10 - 1e-9) + 1, 10);
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      setValue(Math.floor(position() * 10 + 1e-9) - 1, 10);
    }
  });

  updateChoices();
  renderTailRuler();
  render();
  return {
    bounds: () => new THREE.Box3(new V3(-0.6, -BAND, -TRAY_D), new V3(TRACK_END, 1.2, 1)),
    save: () => ({ ...state }),
    targets: () => ({ bead: bead.position }),
  };
}
