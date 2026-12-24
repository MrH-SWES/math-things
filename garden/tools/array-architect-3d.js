import { CUBE_EDGE } from '../units.js';
import { makePane } from '../glass.js';
// Adapted from apps/array-architect-3d/index.html @ d93c4eb. Coordinates are local to group.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mount(ctx) {
  const { group, canvas, camera, on, requestRender, MAX_ANISO } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="header-controls">
<div class="seg" role="group" aria-label="Notation">
<button class="seg-btn active" id="modeOff" aria-label="Notation off" title="Notation off" aria-pressed="true">
<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="7" stroke="currentColor" stroke-width="2.4"/></svg>
</button>
<button class="seg-btn" id="modeMul" aria-label="Multiplication" title="Multiplication" aria-pressed="false">×</button>
<button class="seg-btn" id="modeDiv" aria-label="Division" title="Division" aria-pressed="false">÷</button>
</div>
<div class="tools" role="group" aria-label="View">
<button class="tool" id="pivotBtn" aria-label="Turn the array" title="Turn the array">
<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
<path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
</button>
<button class="tool" id="maskBtn" aria-label="Show row and column filters" title="Show row and column filters" aria-expanded="false" aria-controls="maskPanel">
<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 5h16M4 12h16M4 19h16M5 4v16M12 4v16M19 4v16"/><path d="M5 12h14" stroke-width="4"/></svg>
</button>
</div>
</div>
<section id="maskPanel" aria-label="Rows and columns to show" hidden></section>
</div>
<div class="record off" id="record" aria-hidden="true">
<div class="rec-expr" id="recExpr"></div>
</div>
<button class="pin lock-btn hidden" id="lockX" aria-label="Lock the top factor" aria-pressed="false"><svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="10" rx="2"></rect><path d="M8 10V7a4 4 0 018 0v3"></path></svg></button>
<button class="pin lock-btn hidden" id="lockY" aria-label="Lock the side factor" aria-pressed="false"><svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="10" rx="2"></rect><path d="M8 10V7a4 4 0 018 0v3"></path></svg></button>
<button class="pin lock-btn hidden" id="lockTotal" aria-label="Lock the product" aria-pressed="false"><svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="10" rx="2"></rect><path d="M8 10V7a4 4 0 018 0v3"></path></svg></button>
<input class="pin dial-input hidden" id="dialNum" type="text" inputmode="numeric" pattern="[0-9]*" value="25" aria-label="Product" autocomplete="off" spellcheck="false" maxlength="3">
<div class="sr-only" id="live" aria-live="polite"></div>`,
    `
      #maskPanel {flex:1 0 100%;max-width:min(390px,90vw);padding:4px 8px}
      #maskPanel[hidden] {display:none}
      :host([active][mask-open]) {z-index:16}
      @media (max-height: 520px) and (min-width: 620px) {
        #maskPanel:not([hidden]) {display:grid;grid-template-columns:1fr 1fr;gap:10px;max-width:min(500px,88vw)}
      }
      .mask-head {display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px}
      .mask-actions {display:flex;gap:4px}
      .mask-actions button {font-size:12px;padding:0 7px;height:30px}
      .mask-values {display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:3px;margin-bottom:5px}
      .mask-values button {font-size:13px;min-width:30px;height:34px;border:1px solid #9d95883c;background:#eeeae6;color:#615d57}
      .mask-values button[aria-pressed="true"] {background:#fff;color:#25233c;border-color:#726bcb85;font-weight:750}
    `,
  );
  on('pointerdown', onPointerDown);
  on('pointermove', onPointerMove);
  on('pointerup', onPointerUp);

  const V3 = THREE.Vector3;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // ── LAYOUT ── (screen-aligned: X right, Y up, Z toward the viewer; 1 unit = 1 table cell)
  // Laid out like the 2D Array Architect: the times table is the main surface on the left,
  // with the enamel sliders on rails along its top and left; the dial and the array of
  // cubes stand side by side to its right, where the bead tray used to be.
  const COLS = 12;
  const FONT = 'Lexend, system-ui, sans-serif';
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Table cells: column c spans x ∈ [c−1, c]; row r spans y ∈ [−r−1, −r]
  const P = { x0: -2.0, x1: 12.35, y0: -13.35, y1: 1.1 }; // glass extent
  const PXP = 96; // texture pixels per unit
  const RAIL_X_Y = 1.95; // the top rail's height
  const RAIL_Y_X = -2.85; // the left rail's position
  const RAIL_Z = 0.35;
  // A full 12 by 12 array uses the same pitch as the table and the prism.
  const ARR = { x: 14.1, y: -1.85, z: -0.46 };
  const DIAL = { x: ARR.x + COLS / 2, y: 0.45, z: 0.25, r: 1.75 };
  const DIAL_STEP = 22; // degrees per product step
  const CONTENT = new THREE.Box3(new V3(-3.5, ARR.y - COLS - 0.75, -1.2), new V3(ARR.x + COLS + 1.3, 2.95, 1.2));

  // ── STATE ── (the same model as the 2D Array Architect)
  let currentX = 5,
    currentY = 5;
  let activeLock = null; // null | 'x' | 'y' | 'total'
  let notationMode = 'off'; // 'off' | 'mul' | 'div'
  let isPivoting = false;

  const factors = Array.from({ length: COLS }, (_, i) => i + 1);
  const mask = { row: new Set(factors), column: new Set(factors) };
  const filtered = () => mask.row.size !== COLS || mask.column.size !== COLS;
  const passes = (r, c) => (r === 0 || mask.row.has(r)) && (c === 0 || mask.column.has(c));
  const maskBtn = ui.getElementById('maskBtn');
  const maskPanel = ui.getElementById('maskPanel');
  for (const axis of ['row', 'column']) {
    const header = document.createElement('div');
    header.className = 'mask-head';
    const label = document.createElement('span');
    label.textContent = axis === 'row' ? 'Rows' : 'Columns';
    const actions = document.createElement('span');
    actions.className = 'mask-actions';
    const values = document.createElement('div');
    values.className = 'mask-values';
    values.setAttribute('role', 'group');
    values.setAttribute('aria-label', label.textContent + ' to show');
    const controls = new Map();
    const sync = () => {
      for (const [n, b] of controls) b.setAttribute('aria-pressed', String(mask[axis].has(n)));
      drawTable();
      requestRender();
    };
    for (const [title, all] of [['All', true], ['None', false]]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = title;
      b.setAttribute('aria-label', (all ? 'Show all ' : 'Hide all ') + label.textContent.toLowerCase());
      b.onclick = () => {
        mask[axis] = new Set(all ? factors : []);
        sync();
      };
      actions.append(b);
    }
    header.append(label, actions);
    for (const n of factors) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = n;
      b.setAttribute('aria-label', label.textContent.slice(0, -1) + ' ' + n);
      b.setAttribute('aria-pressed', 'true');
      b.onclick = () => {
        if (mask[axis].has(n)) mask[axis].delete(n);
        else mask[axis].add(n);
        sync();
      };
      controls.set(n, b);
      values.append(b);
    }
    const section=document.createElement('div');
    section.append(header,values);
    maskPanel.append(section);
  }
  maskBtn.onclick = () => {
    maskPanel.hidden = !maskPanel.hidden;
    const show = !maskPanel.hidden;
    ui.host.toggleAttribute('mask-open',show);
    maskBtn.setAttribute('aria-expanded', String(show));
    maskBtn.setAttribute('aria-label', (show ? 'Hide' : 'Show') + ' row and column filters');
    requestRender();
  };

  const VALID_PRODUCTS = [
    ...new Set(
      Array.from({ length: COLS }, (_, a) => a + 1).flatMap((a) => Array.from({ length: COLS }, (_, b) => a * (b + 1))),
    ),
  ].sort((a, b) => a - b);

  function factorPairs(total) {
    const pairs = [];
    for (let y = 1; y <= COLS; y++) for (let x = 1; x <= COLS; x++) if (x * y === total) pairs.push({ x, y });
    return pairs;
  }
  function widestPair(total) {
    const pairs = factorPairs(total);
    if (!pairs.length) return { x: 1, y: Math.min(COLS, total) };
    return pairs.reduce((best, p) => (p.x > best.x || (p.x === best.x && p.y < best.y) ? p : best), pairs[0]);
  }
  // Middle of the factor-pair list (ordered by the top factor): 12 → 3 × 4, 36 → 6 × 6.
  function medianPair(total) {
    const pairs = factorPairs(total).sort((a, b) => a.x - b.x);
    return pairs.length ? pairs[Math.floor((pairs.length - 1) / 2)] : null;
  }
  function nearestValidProduct(value, list = VALID_PRODUCTS) {
    return list.reduce((best, p) => (Math.abs(p - value) < Math.abs(best - value) ? p : best), list[0]);
  }
  function compatibleProducts() {
    if (activeLock === 'x') return Array.from({ length: COLS }, (_, i) => currentX * (i + 1));
    if (activeLock === 'y') return Array.from({ length: COLS }, (_, i) => currentY * (i + 1));
    return VALID_PRODUCTS;
  }
  function nearestPairFor(total, xT, yT) {
    const pairs = factorPairs(total);
    if (!pairs.length) return null;
    return pairs.reduce(
      (best, p) => ((p.x - xT) ** 2 + (p.y - yT) ** 2 < (best.x - xT) ** 2 + (best.y - yT) ** 2 ? p : best),
      pairs[0],
    );
  }

  // ── MATERIALS ──
  // Enameled cast iron (Volume Space). The cubes and the sliders share it.
  const enamel = new THREE.MeshPhysicalMaterial({
    color: 0xdc143c,
    roughness: 0.4,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
  });
  const enamelLocked = enamel.clone();
  enamelLocked.emissive = new THREE.Color(0xdc143c);
  enamelLocked.emissiveIntensity = 0.28;
  const metalMat = new THREE.MeshPhysicalMaterial({ color: 0xc4c6cb, metalness: 1, roughness: 0.3, anisotropy: 0.6 });
  const beadMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8d9dd,
    metalness: 1,
    roughness: 0.24,
    anisotropy: 0.8,
    clearcoat: 0.4,
    clearcoatRoughness: 0.2,
  });
  const faceMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7f7f8,
    roughness: 0.35,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
  });

  // ── TEXT ──
  const texCache = new Map();
  function makeTex(key, w, h, draw) {
    let t = texCache.get(key);
    if (t) return t;
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    draw(cv.getContext('2d'), w, h);
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = MAX_ANISO;
    texCache.set(key, t);
    return t;
  }
  function drawNumber(g, text, cx, cy, weight, size, color, maxW) {
    g.font = `${weight} ${size}px ${FONT}`;
    const w = g.measureText(text).width;
    if (w > maxW) g.font = `${weight} ${Math.floor((size * maxW) / w)}px ${FONT}`;
    const m = g.measureText(text);
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillText(text, cx, cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  }

  // ── THE ARRAY BOARD (the times table on an upright, floating pane of frosted glass) ──
  const PW = P.x1 - P.x0,
    PH = P.y1 - P.y0;
  const PC = new V3((P.x0 + P.x1) / 2, (P.y0 + P.y1) / 2, 0);
  {
    const pane = makePane();
    pane.resize(PW, PH);
    pane.group.position.set(PC.x, PC.y, -0.07);
    group.add(pane.group);
    // A second pane stands behind the cubes and the dial, so no block is seen through frost.
    const back = makePane();
    const bx0 = ARR.x - 1.2,
      bx1 = ARR.x + COLS + 1.2,
      by0 = ARR.y - COLS - 0.7,
      by1 = DIAL.y + DIAL.r + 0.7;
    back.resize(bx1 - bx0, by1 - by0);
    back.group.position.set((bx0 + bx1) / 2, (by0 + by1) / 2, ARR.z - 0.62);
    group.add(back.group);
  }

  // Crosshair strips (sky blue, as in 2D), sliding with the sliders
  const stripMat = new THREE.MeshBasicMaterial({
    color: 0x8f86e6,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    toneMapped: false,
  });
  const stripEdgeMat = new THREE.MeshBasicMaterial({
    color: 0x5d54c8,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    toneMapped: false,
  });
  function makeStrip(vertical) {
    const g = new THREE.Group();
    const w = vertical ? 1 : 13,
      h = vertical ? 13 : 1;
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(w, h), stripMat);
    fill.renderOrder = 3;
    g.add(fill);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.PlaneGeometry(vertical ? 0.05 : w, vertical ? h : 0.05), stripEdgeMat);
      if (vertical) e.position.x = s * 0.5;
      else e.position.y = s * 0.5;
      e.renderOrder = 4;
      g.add(e);
    }
    g.position.z = 0.006;
    group.add(g);
    return g;
  }
  const stripCol = makeStrip(true),
    stripRow = makeStrip(false);
  stripCol.position.y = -6.5;
  stripRow.position.x = 5.5;

  const tableCanvas = document.createElement('canvas');
  tableCanvas.width = Math.round(PW * PXP);
  tableCanvas.height = Math.round(PH * PXP);
  const tableTex = new THREE.CanvasTexture(tableCanvas);
  tableTex.colorSpace = THREE.SRGBColorSpace;
  tableTex.anisotropy = MAX_ANISO;
  const tablePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(PW, PH),
    new THREE.MeshBasicMaterial({ map: tableTex, transparent: true, depthWrite: false, toneMapped: false }),
  );
  tablePlane.position.set(PC.x, PC.y, 0.012);
  tablePlane.renderOrder = 5;
  group.add(tablePlane);

  const px = (lx) => (lx - P.x0) * PXP;
  const py = (ly) => (P.y1 - ly) * PXP;

  function drawTable() {
    const g = tableCanvas.getContext('2d');
    const W = tableCanvas.width,
      H = tableCanvas.height;
    g.clearRect(0, 0, W, H);
    const glow = g.createRadialGradient(W * 0.45, H * 0.4, 0, W * 0.45, H * 0.4, W * 0.75);
    glow.addColorStop(0, 'rgba(255,255,255,0.4)');
    glow.addColorStop(1, 'rgba(255,255,255,0.08)');
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);

    const C = PXP;
    const filtering = filtered();
    stripCol.visible = stripRow.visible = !filtering;
    marble.visible = passes(currentY, currentX);
    for (let r = 0; r <= COLS; r++) {
      for (let c = 0; c <= COLS; c++) {
        if (!passes(r, c) || (filtering && (r === 0 || c === 0))) continue;
        const x = px(c - 1),
          y = py(-r);
        const zero = r === 0 || c === 0;
        const ink = filtering || (c <= currentX && r <= currentY);
        if (zero) {
          g.fillStyle = ink ? 'rgba(92,84,200,0.2)' : 'rgba(92,84,200,0.09)';
          g.fillRect(x, y, C, C);
        } else if (r === c) {
          g.fillStyle = 'rgba(70,64,160,0.06)';
          g.fillRect(x, y, C, C);
        }
        g.fillStyle = 'rgba(70,64,160,0.2)';
        g.fillRect(x + C - 1.5, y, 1.5, C);
        g.fillRect(x, y + C - 1.5, C, 1.5);
        const color = zero ? (ink ? '#1E1A5C' : 'rgba(30,26,92,0.72)') : ink ? '#111114' : 'rgba(17,17,20,0.7)';
        drawNumber(g, String(r * c), x + C / 2, y + C / 2, ink ? 800 : 500, 0.45 * C, color, 0.86 * C);
      }
    }
    // Etched rulers: the factors, outside the table
    for (let i = 0; i <= COLS; i++) {
      const onX = i === currentX,
        onY = i === currentY;
      if ((!filtering || i) && passes(0, i)) drawNumber(
        g,
        String(i),
        px(i - 0.5),
        py(0.5),
        onX ? 800 : 600,
        0.38 * C,
        onX ? '#DC143C' : 'rgba(0,0,0,0.62)',
        0.9 * C,
      );
      if ((!filtering || i) && passes(i, 0)) drawNumber(
        g,
        String(i),
        px(-1.5),
        py(-i - 0.5),
        onY ? 800 : 600,
        0.38 * C,
        onY ? '#DC143C' : 'rgba(0,0,0,0.62)',
        0.9 * C,
      );
    }
    tableTex.needsUpdate = true;
  }

  // The product bead on the glass, carrying the product as in 2D
  const marble = new THREE.Group();
  {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.42, 48, 32), beadMat);
    s.scale.z = 0.55; // a flattened bead keeps its number centred from any zoom
    s.renderOrder = 7;
    marble.add(s);
    const label = new THREE.Sprite(
      new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false }),
    );
    label.scale.set(0.82, 0.82, 1);
    label.position.z = 0.25;
    label.renderOrder = 8;
    marble.add(label);
    marble.userData.label = label;
    group.add(marble);
  }
  function marbleTex(n) {
    // dark on a white inlay, so the number never competes with what the polished steel reflects
    return makeTex(`m:${n}`, 256, 256, (g) => {
      g.beginPath();
      g.arc(128, 128, 96, 0, Math.PI * 2);
      g.fillStyle = '#FBFAF7';
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = 'rgba(29,29,31,0.28)';
      g.stroke();
      g.font = `800 ${n >= 100 ? 88 : 112}px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#1D1D1F';
      g.fillText(String(n), 128, 134);
    });
  }

  // ── RAILS AND ENAMEL SLIDERS (the 2D margin stops, cast in the cubes' enamel) ──
  function rail(axis) {
    const len = COLS + 1.6;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 16), metalMat); // no shadow: thin lines behind the glass read as marks on the table
    if (axis === 'x') {
      m.rotation.z = Math.PI / 2;
      m.position.set(-1 + len / 2 - 0.3, RAIL_X_Y, RAIL_Z);
    } else m.position.set(RAIL_Y_X, -len / 2 + 0.3, RAIL_Z);
    for (const end of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), metalMat);
      cap.position.set(0, (end * len) / 2, 0);
      m.add(cap);
    }
    group.add(m);
  }
  rail('x');
  rail('y');

  function makeSlider(axis) {
    const g = new THREE.Group();
    // The body rides the rail; the point reaches toward the ruler
    const along = 0.62,
      across = 1.25,
      depth = 0.42;
    const body = new THREE.Mesh(
      new RoundedBoxGeometry(axis === 'x' ? along : across, axis === 'x' ? across : along, depth, 4, 0.1),
      enamel,
    );
    g.add(body);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.32, 4), enamel);
    tip.rotation.y = Math.PI / 4;
    if (axis === 'x') {
      tip.rotation.z = Math.PI;
      tip.position.y = -across / 2 - 0.12;
    } else {
      tip.rotation.z = -Math.PI / 2;
      tip.position.x = across / 2 + 0.12;
    }
    g.add(tip);
    group.add(g);
    return {
      axis,
      group: g,
      parts: [body, tip],
      pos: axis === 'x' ? currentX : currentY,
      vel: 0,
      scale: 1,
      scaleVel: 0,
      hover: false,
      dragging: false,
    };
  }
  const sliders = { x: makeSlider('x'), y: makeSlider('y') };
  function sliderWorld(axis, pos, out) {
    return axis === 'x' ? out.set(pos - 0.5, RAIL_X_Y, RAIL_Z) : out.set(RAIL_Y_X, -pos - 0.5, RAIL_Z);
  }

  // ── THE PRODUCT DIAL ──
  const dial = new THREE.Group();
  dial.position.set(DIAL.x, DIAL.y, DIAL.z);
  dial.rotation.x = Math.PI / 2; // cylinders stand along Y; turn them to face the viewer
  group.add(dial);
  const knob = new THREE.Group();
  dial.add(knob);
  {
    // Plain polished steel, with no brushed grain: a grain turns with the dial and flashes black and white as it goes.
    const ringMat = new THREE.MeshPhysicalMaterial({ color: 0xc4c6cb, metalness: 0.85, roughness: 0.36 });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(DIAL.r, DIAL.r, 0.36, 72), ringMat);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(DIAL.r * 0.84, DIAL.r * 0.84, 0.4, 72), faceMat);
    const well = new THREE.Mesh(
      new THREE.CylinderGeometry(DIAL.r * 0.55, DIAL.r * 0.55, 0.44, 64),
      new THREE.MeshPhysicalMaterial({ color: 0xededef, roughness: 0.5, clearcoat: 0.6 }),
    );
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 20, 14),
      new THREE.MeshStandardMaterial({ color: 0x8a8a90, roughness: 0.6 }),
    );
    dot.position.set(0, 0.22, -DIAL.r * 0.7); // local −Z is screen-up
    [ring, face, well].forEach((m) => {
      m.castShadow = true;
      knob.add(m);
    });
    knob.add(dot);
  }
  let dialShown = 0,
    dialVel = 0;
  // With the controls put away the product is printed on the dial. The
  // number follows the surface, even when the dial is tiny or occluded.
  const dialPrint = new THREE.Mesh(
    new THREE.PlaneGeometry(DIAL.r * 1.1, DIAL.r * 1.1),
    new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }),
  );
  dialPrint.position.copy(dial.position);
  dialPrint.position.z += 0.23;
  group.add(dialPrint);
  const dialTarget = () =>
    THREE.MathUtils.degToRad(DIAL_STEP * Math.max(0, VALID_PRODUCTS.indexOf(currentX * currentY)));

  // ── THE ARRAY (Volume Space's enamel unit cubes, in place of the bead tray) ──
  // The pivot flips the array over its diagonal, so the pivot group sits on that axis.
  const arrayRoot = new THREE.Group();
  arrayRoot.position.set(ARR.x, ARR.y, ARR.z);
  group.add(arrayRoot);
  const pivotGroup = new THREE.Group();
  pivotGroup.position.set(0, 0, 0.5);
  arrayRoot.add(pivotGroup);
  const cubeRoot = new THREE.Group();
  cubeRoot.position.set(0, 0, -0.5);
  pivotGroup.add(cubeRoot);
  const PIVOT_AXIS = new V3(1, -1, 0).normalize();

  const cubeGeo = new RoundedBoxGeometry(CUBE_EDGE, CUBE_EDGE, CUBE_EDGE, 3, 0.1).translate(0.5, 0.5, 0.5);
  const cubes = new THREE.InstancedMesh(cubeGeo, enamel, COLS * COLS * 2);
  cubes.castShadow = cubes.receiveShadow = true;
  cubes.frustumCulled = false;
  cubes.count = 0;
  cubeRoot.add(cubes);

  // Cell (i, j): column i (x ∈ [i, i+1]) and row j (y ∈ [−j−1, −j]), as on the table
  const born = new Map();
  const dying = [];
  let shown = { x: 0, y: 0 };
  const cellKey = (i, j) => i * 16 + j;

  let cubesAnimating = false;
  function syncCubes(animate) {
    const now = performance.now();
    const doAnim = animate && !REDUCED;
    for (let j = 0; j < Math.max(shown.y, currentY); j++) {
      for (let i = 0; i < Math.max(shown.x, currentX); i++) {
        const was = i < shown.x && j < shown.y,
          is = i < currentX && j < currentY;
        if (is && !was) born.set(cellKey(i, j), doAnim ? now : -1e9);
        if (was && !is) {
          born.delete(cellKey(i, j));
          if (doAnim) dying.push({ i, j, t0: now });
        }
      }
    }
    shown = { x: currentX, y: currentY };
    cubesAnimating = writeCubes(now);
  }

  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const popCurve = (t) => (t < 0.6 ? 0.65 + 0.49 * easeOutCubic(t / 0.6) : 1.14 - 0.14 * easeInOut((t - 0.6) / 0.4));
  const mtx = new THREE.Matrix4();

  function setCube(k, i, j, s) {
    const o = (1 - s) / 2;
    mtx.makeScale(s, s, s).setPosition(i + o, -j - 1 + o, o);
    cubes.setMatrixAt(k, mtx);
  }
  function writeCubes(now) {
    let k = 0,
      moving = false;
    for (let j = 0; j < currentY; j++) {
      for (let i = 0; i < currentX; i++) {
        const t = (now - (born.get(cellKey(i, j)) ?? -1e9)) / 210;
        let s = 1;
        if (t < 1) {
          s = popCurve(Math.max(0, t));
          moving = true;
        }
        setCube(k++, i, j, s);
      }
    }
    for (let d = dying.length - 1; d >= 0; d--) {
      const t = (now - dying[d].t0) / 170;
      if (t >= 1) {
        dying.splice(d, 1);
        continue;
      }
      setCube(k++, dying[d].i, dying[d].j, 1 - t * t);
      moving = true;
    }
    cubes.count = k;
    cubes.instanceMatrix.needsUpdate = true;
    return moving;
  }

  // ── PICKING ──
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function rayAt(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ctx.localRay(raycaster, ndc);
    return raycaster.ray;
  }
  function toScreen(p) {
    const r = canvas.getBoundingClientRect();
    const v = ctx.project(p);
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, behind: v.z > 1 };
  }
  function pxPerUnitAt(p) {
    const h = canvas.getBoundingClientRect().height;
    return h / 2 / (ctx.eye().distanceTo(p) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  }
  // Where the pointer meets a plane facing the viewer at depth z
  const plane = new THREE.Plane(new V3(0, 0, 1), 0);
  function pointAtDepth(ray, z) {
    plane.constant = -z;
    return ray.intersectPlane(plane, new V3());
  }
  // Sliders and the product bead are picked by screen distance, generous for fingers
  function pickHandle(cx, cy) {
    let best = null,
      bestD = Infinity;
    const cands = [
      { kind: 'x', p: sliders.x.group.position, r: 0.7 },
      { kind: 'y', p: sliders.y.group.position, r: 0.7 },
      { kind: 'cell', p: marble.position, r: 0.45 },
    ];
    for (const c of cands) {
      const s = toScreen(c.p);
      const d = Math.hypot(s.x - cx, s.y - cy);
      if (d < Math.max(16, c.r * pxPerUnitAt(c.p) * 1.3) && d < bestD) {
        best = c.kind;
        bestD = d;
      }
    }
    return best;
  }
  function cellAt(ray, interior = false) {
    const p = pointAtDepth(ray, tablePlane.position.z);
    if (!p || p.x < -1 || p.x > COLS || p.y < -(COLS + 1) || p.y > 0) return null; // only the table itself
    if (interior && (p.x < 0 || p.y > -1)) return null;
    const c = clamp(Math.floor(p.x) + 1, 1, COLS), r = clamp(Math.floor(-p.y), 1, COLS);
    return passes(r, c) ? { c, r } : null;
  }
  function onRail(ray, axis) {
    const p = pointAtDepth(ray, RAIL_Z);
    if (!p) return false;
    return axis === 'x'
      ? Math.abs(p.y - RAIL_X_Y) < 0.75 && p.x > -1.3 && p.x < COLS + 0.3
      : Math.abs(p.x - RAIL_Y_X) < 0.75 && p.y < 0.3 && p.y > -COLS - 1.3;
  }
  function dialHit(ray) {
    return ctx.hits(raycaster, [knob], true).length > 0;
  }

  // ── CHANGING THE ARRAY (lock rules from the 2D app) ──
  function moveTo(nx, ny) {
    if (isPivoting) return false;
    nx = clamp(Math.round(nx), 1, COLS);
    ny = clamp(Math.round(ny), 1, COLS);
    const ox = currentX,
      oy = currentY;
    if (activeLock === 'total') {
      const p = nearestPairFor(currentX * currentY, nx, ny);
      if (p) {
        currentX = p.x;
        currentY = p.y;
      }
    } else {
      if (activeLock !== 'x') currentX = nx;
      if (activeLock !== 'y') currentY = ny;
    }
    if (currentX === ox && currentY === oy) return false;
    changed(true, ox * oy);
    vibrate(10);
    return true;
  }
  function setProduct(total) {
    total = nearestValidProduct(total, compatibleProducts());
    const before = currentX * currentY;
    if (activeLock === 'x') currentY = clamp(total / currentX, 1, COLS);
    else if (activeLock === 'y') currentX = clamp(total / currentY, 1, COLS);
    else {
      const p = widestPair(total);
      currentX = p.x;
      currentY = p.y;
    }
    changed(true, before);
  }
  // A typed product locks the total and builds its median factor pair
  function enterProduct(total) {
    const pair = medianPair(total);
    if (!pair || isPivoting) return false;
    const before = currentX * currentY;
    currentX = pair.x;
    currentY = pair.y;
    activeLock = 'total';
    changed(true, before);
    vibrate(10);
    return true;
  }
  function setLock(name) {
    activeLock = activeLock === name ? null : name;
    vibrate(10);
    updateLockUI();
    requestRender();
  }
  function changed(animate, beforeProduct) {
    syncCubes(animate);
    drawTable();
    updateRecord(beforeProduct !== undefined && beforeProduct !== currentX * currentY);
    updateLockUI();
    if (covered) dialNum.value = '?';
    else if (ui.activeElement !== dialNum) dialNum.value = currentX * currentY;
    pivotBtn.disabled = currentX === currentY;
    announce();
    requestRender();
  }
  function vibrate(p) {
    if (!('vibrate' in navigator) || REDUCED) return;
    try {
      navigator.vibrate(p);
    } catch (_) {
      /* ignore */
    }
  }

  // ── PIVOT: the array flips over its diagonal, rows become columns ──
  let pivotAnim = null;
  function triggerPivot() {
    if (isPivoting || currentX === currentY || drag) return;
    isPivoting = true;
    vibrate(15);
    [currentX, currentY] = [currentY, currentX];
    // Sliders, strips and table follow the swap now; the cubes flip, then are rebuilt in place
    drawTable();
    updateRecord(false);
    updateLockUI();
    announce();
    pivotAnim = { t0: performance.now(), ms: REDUCED ? 1 : 600 };
    requestRender();
  }
  function stepPivot(now) {
    if (!pivotAnim) return false;
    const t = clamp((now - pivotAnim.t0) / pivotAnim.ms, 0, 1);
    pivotGroup.quaternion.setFromAxisAngle(PIVOT_AXIS, Math.PI * easeInOut(t));
    if (t >= 1) {
      pivotGroup.quaternion.identity();
      born.clear();
      for (let j = 0; j < currentY; j++) for (let i = 0; i < currentX; i++) born.set(cellKey(i, j), -1e9);
      shown = { x: currentX, y: currentY };
      writeCubes(now);
      pivotAnim = null;
      isPivoting = false;
      changed(false);
    }
    return true;
  }

  // ── DRAGGING ── (pressing on empty space does nothing: the view never tilts or pans)
  let covered = false;
  let drag = null,
    dialTap = null;
  function onPointerDown(e) {
    if (!e.isPrimary || e.button !== 0 || isPivoting) return;
    const ray = rayAt(e.clientX, e.clientY);
    // Hit the printed cell in the board's own plane before applying the
    // sliders' screen-space finger tolerance, which can span several cells.
    let kind = cellAt(ray, true) ? 'cell' : pickHandle(e.clientX, e.clientY);
    if (!kind && onRail(ray, 'x')) kind = 'x';
    if (!kind && onRail(ray, 'y')) kind = 'y';
    dialTap = null;
    if (!kind && dialHit(ray)) {
      dialTap = { x: e.clientX, y: e.clientY, id: e.pointerId };
      kind = activeLock === 'total' ? null : 'dial';
    }
    if (!kind && cellAt(ray)) kind = 'cell';
    if (!kind) return;
    e.preventDefault();
    e.stopImmediatePropagation();

    drag = { kind, pointerId: e.pointerId, x: e.clientX, y: e.clientY, angle: null, rem: 0 };
    if (kind === 'x' || kind === 'y') sliders[kind].dragging = true;
    if (kind === 'dial') drag.angle = dialAngleAt(e.clientX, e.clientY);
    canvas.style.cursor = 'grabbing';
    updateDrag(); // a tap on a rail or the table jumps there
    requestRender();
  }
  function dialAngleAt(cx, cy) {
    const c = toScreen(dial.position);
    return Math.atan2(cy - c.y, cx - c.x);
  }
  function updateDrag() {
    if (!drag) return;
    const ray = rayAt(drag.x, drag.y);
    if (drag.kind === 'x' || drag.kind === 'y') {
      const p = pointAtDepth(ray, RAIL_Z);
      if (!p) return;
      // Same snapping as 2D: the slider sits on the column (or row) the pointer is over
      if (drag.kind === 'x') moveTo(Math.floor(p.x) + 1, currentY);
      else moveTo(currentX, Math.floor(-p.y));
    } else if (drag.kind === 'cell') {
      const cell = cellAt(ray);
      if (cell) moveTo(cell.c, cell.r);
    } else if (drag.kind === 'dial') {
      const a = dialAngleAt(drag.x, drag.y);
      let d = a - drag.angle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      drag.angle = a;
      drag.rem += (d * 180) / Math.PI;
      const steps = Math.trunc(drag.rem / DIAL_STEP);
      if (steps !== 0) {
        drag.rem -= steps * DIAL_STEP;
        const list = compatibleProducts(),
          cur = currentX * currentY;
        let idx = list.indexOf(cur);
        if (idx < 0) idx = list.indexOf(nearestValidProduct(cur, list));
        setProduct(list[clamp(idx + steps, 0, list.length - 1)]);
        vibrate(6);
      }
    }
    requestRender();
  }
  function onPointerMove(e) {
    if (dialTap && Math.hypot(e.clientX - dialTap.x, e.clientY - dialTap.y) > 8) dialTap = null;
    if (drag) {
      if (e.pointerId !== drag.pointerId) return;
      drag.x = e.clientX;
      drag.y = e.clientY;
      updateDrag();
      return;
    }
    if (e.pointerType === 'mouse' && !e.buttons) updateHover(e.clientX, e.clientY);
  }
  function onPointerUp(e) {
    if (dialTap && e?.type === 'pointerup' && e.pointerId === dialTap.id) setCovered(!covered);
    dialTap = null;
    if (!drag || (e && e.pointerId !== drag.pointerId)) return;
    if (drag.kind === 'x' || drag.kind === 'y') sliders[drag.kind].dragging = false;
    drag = null;
    canvas.style.cursor = '';
    if (e && e.pointerType === 'mouse') updateHover(e.clientX, e.clientY);
    requestRender();
  }
  function updateHover(cx, cy) {
    const ray = rayAt(cx, cy);
    const kind = cellAt(ray, true) ? 'cell' : pickHandle(cx, cy);
    const hov =
      !!kind || onRail(ray, 'x') || onRail(ray, 'y') || !!cellAt(ray) || (activeLock !== 'total' && dialHit(ray));
    for (const ax of ['x', 'y']) {
      const h = kind === ax;
      if (sliders[ax].hover !== h) {
        sliders[ax].hover = h;
        requestRender();
      }
    }
    canvas.style.cursor = hov ? 'grab' : '';
  }

  // ── LOCKS, NOTATION, RECORD ──
  const lockX = ui.getElementById('lockX');
  const lockY = ui.getElementById('lockY');
  const lockTotal = ui.getElementById('lockTotal');
  const dialNum = ui.getElementById('dialNum');
  const pivotBtn = ui.getElementById('pivotBtn');
  const recordEl = ui.getElementById('record');
  const recExpr = ui.getElementById('recExpr');
  const live = ui.getElementById('live');

  function updateLockUI() {
    for (const [el, name] of [
      [lockX, 'x'],
      [lockY, 'y'],
      [lockTotal, 'total'],
    ]) {
      el.classList.toggle('active', activeLock === name);
      el.setAttribute('aria-pressed', activeLock === name);
    }
    // A locked slider glows, as the locked margin stop does in 2D
    for (const ax of ['x', 'y'])
      sliders[ax].parts.forEach((m) => {
        m.material = activeLock === ax ? enamelLocked : enamel;
      });
  }
  lockX.addEventListener('click', () => setLock('x'));
  lockY.addEventListener('click', () => setLock('y'));
  lockTotal.addEventListener('click', () => setLock('total'));

  function updateRecord(popProduct) {
    const x = currentX,
      y = currentY,
      p = x * y;
    recordEl.classList.toggle('off', notationMode === 'off');
    recordEl.setAttribute('aria-hidden', notationMode === 'off');
    if (notationMode === 'off') return;
    const prod = `<span class="${popProduct ? 'rec-pop' : ''}">${covered ? '?' : p}</span>`;
    recExpr.innerHTML =
      notationMode === 'mul'
        ? `<span>${x}</span><span class="op">×</span><span>${y}</span><span class="op">=</span>${prod}`
        : `${prod}<span class="op">÷</span><span>${x}</span><span class="op">=</span><span>${y}</span>`;
  }
  // A tap on the dial covers its number, on the dial, on the bead in the table and in the equation, so the
  // child counts or multiplies to find it. A second tap shows it again.
  function setCovered(on) {
    covered = on;
    dialNum.classList.toggle('covered', on);
    dialNum.readOnly = on;
    dialNum.value = on ? '?' : currentX * currentY;
    updateMarbleLabel();
    updateRecord(false);
    announce();
    vibrate(6);
    requestRender();
  }
  function setNotation(mode) {
    notationMode = mode;
    [
      ['modeOff', 'off'],
      ['modeMul', 'mul'],
      ['modeDiv', 'div'],
    ].forEach(([id, m]) => {
      const el = ui.getElementById(id);
      el.classList.toggle('active', m === mode);
      el.setAttribute('aria-pressed', m === mode);
    });
    updateRecord(false);
  }
  ui.getElementById('modeOff').addEventListener('click', () => setNotation('off'));
  ui.getElementById('modeMul').addEventListener('click', () => setNotation('mul'));
  ui.getElementById('modeDiv').addEventListener('click', () => setNotation('div'));
  pivotBtn.addEventListener('click', triggerPivot);

  let liveTimer = null;
  function announce() {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      live.textContent =
        `${currentX} by ${currentY} array.${covered ? '' : ` ${currentX * currentY} cubes.`}` +
        (activeLock === 'total' ? ' Product locked.' : '');
    }, 400);
  }

  // ── TYPED PRODUCT (the dial's center) ──
  {
    const restore = () => {
      dialNum.value = currentX * currentY;
    };
    const reject = () => {
      dialNum.classList.remove('reject');
      void dialNum.offsetWidth;
      dialNum.classList.add('reject');
      restore();
    };
    let typed = false;
    // covered, the middle of the dial is a tap to uncover it, not a place to type
    dialNum.addEventListener('pointerdown', (e) => {
      if (!covered) return;
      e.preventDefault();
      setCovered(false);
    });
    dialNum.addEventListener('focus', () => (covered ? dialNum.blur() : dialNum.select()));
    dialNum.addEventListener('mouseup', (e) => {
      e.preventDefault();
      dialNum.select();
    });
    dialNum.addEventListener('input', () => {
      const digits = dialNum.value.replace(/\D/g, '').slice(0, 3);
      if (digits !== dialNum.value) dialNum.value = digits;
      typed = true;
    });
    // Commit once typing is finished (Enter, keypad ✓, or tapping away), not on every digit.
    // Retyping the same product still counts: it locks and squares up the array.
    const commit = () => {
      if (!typed) return;
      typed = false;
      const digits = dialNum.value.replace(/\D/g, '');
      if (digits === '') {
        restore();
        return;
      }
      if (!enterProduct(Number(digits))) reject();
    };
    dialNum.addEventListener('change', commit);
    dialNum.addEventListener('blur', () => {
      commit();
      restore();
    });
    dialNum.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      commit();
      dialNum.blur();
    });
  }

  // ── KEYBOARD (as in 2D) ──
  on('keydown', (e) => {
    if (e.target && e.target.closest && e.target.closest('input')) return;
    let handled = true;
    switch (e.key) {
      case 'ArrowRight':
        moveTo(currentX + 1, currentY);
        break;
      case 'ArrowLeft':
        moveTo(currentX - 1, currentY);
        break;
      case 'ArrowDown':
        moveTo(currentX, currentY + 1);
        break;
      case 'ArrowUp':
        moveTo(currentX, currentY - 1);
        break;
      default:
        handled = false;
    }
    if (handled) e.preventDefault();
  });

  // ── OVERLAYS pinned to the 3D scene (as in 2D: locks at the rail ends and beside the dial) ──
  const pins = [
    { el: lockX, at: () => new V3(COLS + 1.15, RAIL_X_Y, RAIL_Z) },
    { el: lockY, at: () => new V3(RAIL_Y_X, -COLS - 1.6, RAIL_Z) },
    { el: lockTotal, at: () => new V3(DIAL.x + DIAL.r + 1.45, DIAL.y, DIAL.z + 0.3) },
    { el: dialNum, at: () => new V3(DIAL.x, DIAL.y, DIAL.z + 0.24), size: DIAL.r * 0.55 },
  ];
  function placePins() {
    for (const p of pins) {
      const w = p.at();
      const s = toScreen(w);
      p.el.classList.toggle('hidden', s.behind);
      p.el.style.left = s.x + 'px';
      p.el.style.top = s.y + 'px';
      if (p.size) {
        const d = Math.max(40, 2 * p.size * pxPerUnitAt(w));
        p.el.style.width = p.el.style.height = d + 'px';
        p.el.style.fontSize = Math.round(d * 0.4) + 'px';
      }
    }
  }
  // ── ANIMATION: springs for the sliders, strips, product bead and dial ──
  function stepSprings(dt) {
    let moving = false;
    for (const ax of ['x', 'y']) {
      const S = sliders[ax];
      const st = S.hover || S.dragging ? 1.1 : 1;
      const ka = 380,
        ca = 2 * Math.sqrt(ka) * 0.6;
      S.scaleVel += (ka * (st - S.scale) - ca * S.scaleVel) * dt;
      S.scale += S.scaleVel * dt;
      if (Math.abs(st - S.scale) < 0.001 && Math.abs(S.scaleVel) < 0.01) {
        S.scale = st;
        S.scaleVel = 0;
      } else moving = true;
      const target = ax === 'x' ? currentX : currentY,
        k = 420,
        c = 2 * Math.sqrt(k) * 0.7;
      S.vel += (k * (target - S.pos) - c * S.vel) * dt;
      S.pos += S.vel * dt;
      if (REDUCED || (Math.abs(target - S.pos) < 0.0005 && Math.abs(S.vel) < 0.005)) {
        S.pos = target;
        S.vel = 0;
      } else moving = true;
      S.group.scale.setScalar(S.scale);
      sliderWorld(ax, S.pos, S.group.position);
    }
    stripCol.position.x = sliders.x.pos - 0.5;
    stripRow.position.y = -(sliders.y.pos + 0.5);
    marble.position.set(sliders.x.pos - 0.5, -(sliders.y.pos + 0.5), 0.3);
    const dt2 = dialTarget(),
      kd = 260,
      cd = 2 * Math.sqrt(kd) * 0.7;
    dialVel += (kd * (dt2 - dialShown) - cd * dialVel) * dt;
    dialShown += dialVel * dt;
    if (REDUCED || (Math.abs(dt2 - dialShown) < 0.0005 && Math.abs(dialVel) < 0.005)) {
      dialShown = dt2;
      dialVel = 0;
    } else moving = true;
    knob.rotation.y = -dialShown; // clockwise, as seen from the front
    return moving;
  }

  let lastMarble = -1;
  function updateMarbleLabel() {
    const p = covered ? '?' : currentX * currentY;
    if (p === lastMarble) return;
    lastMarble = p;
    for (const label of [marble.userData.label, dialPrint]) {
      label.material.map = marbleTex(p);
      label.material.needsUpdate = true;
    }
  }
  syncCubes(false);
  changed(false);

  return {
    bounds: () => CONTENT,
    directTap: (x, y) => !!cellAt(rayAt(x, y), true),
    unitMesh: () => cubes,
    save: () => ({
      x: currentX, y: currentY, lock: activeLock, notation: notationMode, ...(covered && { covered }),
      ...(filtered() ? {
        visibleRows: factors.filter(n => mask.row.has(n)),
        visibleColumns: factors.filter(n => mask.column.has(n)),
      } : {}),
    }),
    targets: () => ({ x: sliders.x.group.position, y: sliders.y.group.position, marble: marble.position }),
    tick(now, dt) {
      let dirty = stepSprings(dt);
      if (stepPivot(now)) dirty = true;
      if (!pivotAnim && (cubesAnimating || dying.length)) {
        cubesAnimating = writeCubes(now);
        dirty = true;
      }
      updateMarbleLabel();
      return dirty;
    },
    prepare() {
      dialPrint.visible = !ui.host.hasAttribute('active');
    },
    project: placePins,
    leave() {
      sliders.x.hover = sliders.y.hover = false;
    },
  };
}
