import { UNIT, INSET, CUBE_EDGE } from '../units.js';
// Native port of the regular whole-number Number Line, apps/number-line/index.html @ 1577d42.
// Ported: the pull bead and its one-cube notches, the red unit-cube rail, alternating
// ten-zones, numbered labels, the place-value toggle (ten-sticks and hundred-flats), the
// quantity entry, and Grid mode with the y bead, rows and the "n × rows = total" record.
// Not ported: pinch/ctrl-wheel zoom of the cell size (the Garden camera zooms instead, and
// a cell is always one world UNIT), the second row of ones-digit labels beneath the line
// (a ones row is printed in the band), numeral stamps on the blocks, and the cube pop on
// grid-mode edits. Coordinates are local to group: X along the line, Y back, Z up.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mount(ctx) {
  const { group, canvas, on, requestRender, MAX_ANISO } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="header-controls">
<div class="seg" role="group" aria-label="Builder mode">
<button class="seg-btn active" id="modeLine" type="button" aria-label="Line mode" title="Line mode" aria-pressed="true">
<svg width="20" height="14" viewBox="0 0 20 14" fill="none" aria-hidden="true" focusable="false">
<line x1="1" y1="7" x2="19" y2="7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
<line x1="1" y1="4" x2="1" y2="10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
<line x1="19" y1="4" x2="19" y2="10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
<circle cx="13" cy="7" r="2.5" fill="currentColor"/>
</svg>
</button>
<button class="seg-btn" id="modeGrid" type="button" aria-label="Grid mode" title="Grid mode" aria-pressed="false">
<svg width="20" height="16" viewBox="0 0 20 16" fill="none" aria-hidden="true" focusable="false">
<rect x="1" y="1" width="5" height="6" rx="1" stroke="currentColor" stroke-width="1.5"/>
<rect x="8" y="1" width="5" height="6" rx="1" stroke="currentColor" stroke-width="1.5"/>
<rect x="14" y="1" width="5" height="6" rx="1" stroke="currentColor" stroke-width="1.5"/>
<rect x="1" y="9" width="5" height="6" rx="1" stroke="currentColor" stroke-width="1.5"/>
<rect x="8" y="9" width="5" height="6" rx="1" stroke="currentColor" stroke-width="1.5"/>
<rect x="14" y="9" width="5" height="6" rx="1" stroke="currentColor" stroke-width="1.5"/>
</svg>
</button>
</div>
<div class="pv-toggle-wrap">
<svg class="pv-icon" width="38" height="18" viewBox="0 0 38 18" fill="none" aria-hidden="true" focusable="false">
<rect x="0" y="4" width="7" height="10" rx="1.5" fill="#DC143C"/>
<rect x="9" y="4" width="7" height="10" rx="1.5" fill="#DC143C"/>
<polyline points="18,9 21,9" stroke="#86868B" stroke-width="1.5" stroke-linecap="round"/>
<polyline points="19.5,6.5 22,9 19.5,11.5" stroke="#86868B" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
<rect x="23" y="4" width="15" height="10" rx="1.5" fill="#4169E1"/>
<line x1="28.5" y1="4" x2="28.5" y2="14" stroke="rgba(255,255,255,0.25)" stroke-width="0.8"/>
<line x1="33" y1="4" x2="33" y2="14" stroke="rgba(255,255,255,0.25)" stroke-width="0.8"/>
</svg>
<label class="pv-pill" title="Place value grouping">
<input type="checkbox" id="pvToggle" aria-label="Place value grouping">
<span class="pv-pill-track"><span class="pv-pill-thumb"></span></span>
</label>
</div>
<div class="tools" role="group" aria-label="View">
<button class="tool" id="labelsBtn" type="button" aria-label="Numbers on the line" title="Numbers on the line" aria-pressed="true"><span class="digits" aria-hidden="true">123</span></button>
<button class="tool" id="resetBtn" type="button" aria-label="Clear" title="Clear">
<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true" focusable="false">
<path d="M4.6 10.4a5.6 5.6 0 1 0 1.7-4.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
<path d="M4.2 2.9v3.8H8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
</button>
</div>
</div>
</div>
<div class="record" id="record">
<div class="rec-expr">
<input class="f" id="fx" type="text" inputmode="numeric" pattern="[0-9]*" value="3" aria-label="Quantity. Type a number to jump there." autocomplete="off" spellcheck="false">
<span class="op" id="opY" aria-hidden="true" hidden>×</span>
<input class="f" id="fy" type="text" inputmode="numeric" pattern="[0-9]*" value="1" aria-label="Rows" autocomplete="off" spellcheck="false" hidden>
<span class="op" id="opEq" aria-hidden="true" hidden>=</span>
<span class="res" id="recRes" hidden>3</span>
</div>
</div>
<div class="tools steppers" role="group" aria-label="One cube at a time">
<button class="tool" type="button" id="lessX" aria-label="Take one cube away" title="Take one cube away">−</button>
<button class="tool" type="button" id="moreX" aria-label="Add one cube" title="Add one cube">+</button>
<span id="yStep" class="tools" hidden>
<button class="tool" type="button" id="lessY" aria-label="Take one row away" title="Take one row away">↓</button>
<button class="tool" type="button" id="moreY" aria-label="Add one row" title="Add one row">↑</button>
</span>
</div>
<div class="sr-only" id="live" aria-live="polite" role="status" aria-atomic="true"></div>`,
    ``,
  );
  const V3 = THREE.Vector3;
  const $ = (id) => ui.getElementById(id);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FONT = 'Lexend, system-ui, sans-serif';

  // ── CONSTANTS ── one world unit is one cell; nothing is scaled locally.
  const MAX = 150; // the source's MAX_CAPACITY for both the line and the rows
  const TRAY_D = 0.14;
  const BAND = 1.5; // the printed number band in front of the line
  const LANE = 0.22; // the bead rails, as in Volume Space
  const BEAD_R = 0.25;
  const Y_PLATE_W = 1.2;
  const PX = 96; // label texture pixels per unit
  const RED = 0xdc143c; // the source's --ones
  const BLUE = 0x4169e1; // the source's --tens
  const YELLOW = 0xffd700; // hundreds, as everywhere in the Garden
  const ZONE = ['#FFFFFF', '#D1D1D6']; // alternating ten-zones
  const GAP = INSET;
  const DEFAULT_N = 3;

  // ── STATE ──
  const state = { n: DEFAULT_N, rows: 1, mode: 'line', pv: false, labels: true };
  const inGrid = () => state.mode === 'grid';
  const rowsNow = () => (inGrid() ? state.rows : 1);
  const visX = () => Math.min(MAX, Math.max(20, Math.ceil(state.n / 10) * 10 + 10));

  // ── MATERIALS ── enamel with unit seams, as Volume Space draws its pieces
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
  const trayMat = new THREE.MeshStandardMaterial({ color: 0xe5e5ea, roughness: 0.62 });
  const metalMat = new THREE.MeshPhysicalMaterial({ color: 0xc4c6cb, metalness: 1, roughness: 0.3, anisotropy: 0.6 });
  const beadMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8d9dd,
    metalness: 1,
    roughness: 0.24,
    anisotropy: 0.8,
    clearcoat: 0.4,
    clearcoatRoughness: 0.2,
  });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3f, metalness: 0.6, roughness: 0.5 });
  const decal = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
  const zoneMats = ZONE.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...decal }));

  // ── LABEL TEXTURES ── one per decade, so a 150-cell line never needs a giant canvas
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
  function text(g, str, cx, cy, weight, size, color, maxW) {
    g.font = `${weight} ${size}px ${FONT}`;
    const w = g.measureText(str).width;
    if (w > maxW) g.font = `${weight} ${Math.floor((size * maxW) / w)}px ${FONT}`;
    const m = g.measureText(str);
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillText(str, cx, cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  }
  const anchor = (num) =>
    num % 10 === 0
      ? { weight: 800, size: 0.56 * PX, color: '#1D1D1F' }
      : { weight: 500, size: 0.48 * PX, color: '#4A4A4F' };
  function bandTex(d, labels) {
    const H = Math.round(BAND * PX);
    return makeTex(`band:${d}:${labels}`, 10 * PX, H, (g, W) => {
      g.fillStyle = ZONE[d % 2];
      g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(0,0,0,0.12)';
      g.fillRect(0, 0, W, 3);
      for (let i = 0; i <= 10; i++) {
        const major = i === 0 || i === 10;
        const w = major ? 4 : 2.5;
        g.fillStyle = major ? 'rgba(0,0,0,0.26)' : 'rgba(0,0,0,0.15)';
        g.fillRect(i * PX - w / 2, 4, w, major ? 0.5 * PX : 0.36 * PX);
      }
      if (!labels) return;
      for (let i = 0; i < 10; i++) {
        const num = d * 10 + i + 1,
          st = anchor(num);
        text(g, String(num), (i + 0.5) * PX, 0.85 * PX, st.weight, st.size, st.color, 0.94 * PX);
        text(g, String(i + 1), (i + 0.5) * PX, 1.25 * PX, 600, 0.3 * PX, '#8E8E93', 0.9 * PX);
      }
    });
  }
  function yTex(e, count, labels) {
    const W = Math.round(Y_PLATE_W * PX),
      H = count * PX;
    return makeTex(`y:${e}:${count}:${labels}`, W, H, (g) => {
      g.fillStyle = ZONE[e % 2];
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < count; i++) {
        const num = e * 10 + i + 1;
        g.fillStyle = 'rgba(0,0,0,0.12)';
        g.fillRect(0, i * PX, W, 2);
        if (labels) {
          const st = anchor(num);
          text(g, String(num), 0.45 * PX, (i + 0.5) * PX, st.weight, st.size * 0.9, st.color, 0.8 * PX);
        }
      }
    });
  }

  // ── THE LINE'S BED ── tray, ten-zones, numbered band, rails
  const infra = new THREE.Group();
  group.add(infra);
  function disposeInfra() {
    infra.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      o.userData.own?.forEach((m) => m.dispose());
    });
    infra.clear();
  }
  function slab(x0, x1, y0, y1) {
    const m = new THREE.Mesh(new RoundedBoxGeometry(x1 - x0, y1 - y0, TRAY_D, 2, 0.035), trayMat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, -TRAY_D / 2);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
  function plate(w, h, cx, cy, mat) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(cx, cy, 0.0015);
    m.receiveShadow = true;
    return m;
  }
  function rail(axis, from, to) {
    const len = to - from;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 12), metalMat);
    m.castShadow = m.receiveShadow = true;
    if (axis === 'x') {
      m.rotation.z = -Math.PI / 2;
      m.position.set(from + len / 2, -LANE, 0.03);
    } else m.position.set(-LANE, from + len / 2, 0.03);
    return m;
  }
  let infraSig = '';
  function updateInfra() {
    const vx = visX(),
      R = rowsNow(),
      grid = inGrid();
    const sig = `${vx}|${R}|${grid}|${state.labels}`;
    if (sig === infraSig) return;
    infraSig = sig;
    disposeInfra();
    const left = grid ? -Y_PLATE_W - 0.02 : -0.02;
    infra.add(slab(left, vx + 0.15, -BAND, R + 0.15));
    for (let d = 0; d < vx / 10; d++) {
      infra.add(plate(10, R, 10 * d + 5, R / 2, zoneMats[d % 2]));
      const mat = new THREE.MeshStandardMaterial({ map: bandTex(d, state.labels), roughness: 0.62, ...decal });
      const band = plate(10, BAND - 0.035, 10 * d + 5, -(BAND - 0.035) / 2, mat);
      band.userData.own = [mat];
      infra.add(band);
    }
    infra.add(rail('x', -LANE, vx + 0.05));
    if (grid) {
      for (let e = 0; e * 10 < R; e++) {
        const count = Math.min(10, R - e * 10);
        const mat = new THREE.MeshStandardMaterial({ map: yTex(e, count, state.labels), roughness: 0.62, ...decal });
        const p = plate(Y_PLATE_W, count, -0.02 - Y_PLATE_W / 2, 10 * e + count / 2, mat);
        p.userData.own = [mat];
        infra.add(p);
      }
      infra.add(rail('y', -LANE, R + 0.05));
      const node = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), metalMat);
      node.position.set(-LANE, -LANE, 0.04);
      node.castShadow = true;
      infra.add(node);
    }
  }

  // ── PIECES ── real red unit cubes; at tens, with grouping on, ten-sticks and hundred-flats.
  // Every piece is UNIT tall; its enamel sits GAP inside each cell face, so a cube measures CUBE_EDGE.
  const SHAPES = { unit: [1, 1], h: [10, 1], v: [1, 10], flat: [10, 10] };
  const COLORS = { unit: RED, h: BLUE, v: BLUE, flat: YELLOW };
  const enamel = Object.fromEntries(Object.entries(COLORS).map(([k, c]) => [k, enamelMaterial(c)]));
  const slots = Object.fromEntries(
    Object.keys(SHAPES).map((k) => [k, { mesh: null, detail: -1, cap: 0, count: 0 }]),
  );
  const pieces = new THREE.Group();
  group.add(pieces);
  const geoCache = new Map();
  function geometry(kind, detail) {
    const key = kind + detail;
    let g = geoCache.get(key);
    if (!g) {
      const [dx, dy] = SHAPES[kind];
      // One cell is CUBE_EDGE across; a ten spans ten cells less the same inset at both ends.
      const sx = dx === 1 ? CUBE_EDGE : dx * UNIT - 2 * GAP,
        sy = dy === 1 ? CUBE_EDGE : dy * UNIT - 2 * GAP,
        sz = CUBE_EDGE;
      g = detail === 0 ? new THREE.BoxGeometry(sx, sy, sz) : new RoundedBoxGeometry(sx, sy, sz, detail, 0.1);
      g.translate((dx * UNIT) / 2, (dy * UNIT) / 2, UNIT / 2);
      geoCache.set(key, g);
    }
    return g;
  }
  const detailFor = (count) => (count <= 1500 ? 3 : count <= 6000 ? 2 : count <= 20000 ? 1 : 0);

  // Which pieces stand where. Cell (x, y) is the piece's minimum corner.
  function layout(n, rows, pv) {
    const out = { unit: [], h: [], v: [], flat: [] };
    if (!pv) {
      for (let y = 0; y < rows; y++) for (let x = 0; x < n; x++) out.unit.push(x, y);
      return out;
    }
    const fx = Math.floor(n / 10),
      fy = Math.floor(rows / 10),
      ones = n % 10;
    for (let ty = 0; ty < fy; ty++) for (let tx = 0; tx < fx; tx++) out.flat.push(tx * 10, ty * 10);
    for (let y = fy * 10; y < rows; y++) {
      for (let tx = 0; tx < fx; tx++) out.h.push(tx * 10, y);
      for (let o = 0; o < ones; o++) out.unit.push(fx * 10 + o, y);
    }
    for (let o = 0; o < ones; o++) for (let ty = 0; ty < fy; ty++) out.v.push(fx * 10 + o, ty * 10);
    return out;
  }
  const M = new THREE.Matrix4();
  function fill(kind, cells) {
    const s = slots[kind],
      k = cells.length / 2;
    const detail = kind === 'unit' ? detailFor(k) : 3;
    if (k && (!s.mesh || s.detail !== detail || s.cap < k)) {
      if (s.mesh) {
        pieces.remove(s.mesh);
        s.mesh.dispose();
      }
      s.cap = Math.max(k, 64);
      s.detail = detail;
      s.mesh = new THREE.InstancedMesh(geometry(kind, detail), enamel[kind], s.cap);
      s.mesh.castShadow = s.mesh.receiveShadow = true;
      s.mesh.frustumCulled = false;
      pieces.add(s.mesh);
    }
    s.count = k;
    if (!s.mesh) return;
    s.mesh.count = k;
    s.mesh.visible = k > 0;
    for (let i = 0; i < k; i++) s.mesh.setMatrixAt(i, M.makeTranslation(cells[2 * i], cells[2 * i + 1], 0));
    s.mesh.instanceMatrix.needsUpdate = true;
  }
  let cellsNow = layout(0, 1, false);
  // A small pop on the cube or stick that was just added (the source's unit-snap / ten-merge)
  let pop = null;
  function rebuildPieces(prev) {
    cellsNow = layout(state.n, rowsNow(), state.pv);
    for (const k of Object.keys(SHAPES)) fill(k, cellsNow[k]);
    pop = null;
    if (REDUCED || inGrid() || !prev || state.n <= prev.n) return;
    const kind = state.pv && state.n % 10 === 0 ? 'h' : 'unit';
    const list = cellsNow[kind];
    if (list.length) pop = { kind, i: list.length / 2 - 1, t0: performance.now() };
  }
  function stepPop(now) {
    if (!pop) return false;
    const s = slots[pop.kind];
    const t = clamp((now - pop.t0) / (pop.kind === 'h' ? 350 : 180), 0, 1);
    const sc = t < 0.6 ? 0.65 + (1.14 - 0.65) * (t / 0.6) : 1.14 - 0.14 * ((t - 0.6) / 0.4);
    const [dx, dy] = SHAPES[pop.kind];
    const x = cellsNow[pop.kind][2 * pop.i],
      y = cellsNow[pop.kind][2 * pop.i + 1];
    const k = t >= 1 ? 1 : sc;
    // grow about the piece's centre
    M.makeTranslation(x + dx / 2, y + dy / 2, UNIT / 2)
      .multiply(new THREE.Matrix4().makeScale(k, k, k))
      .multiply(new THREE.Matrix4().makeTranslation(-dx / 2, -dy / 2, -UNIT / 2));
    s.mesh.setMatrixAt(pop.i, M);
    s.mesh.instanceMatrix.needsUpdate = true;
    if (t >= 1) pop = null;
    return true;
  }

  // ── BEADS ── brushed aluminium pulls, one along the line and one down the rows
  const beadGeo = new THREE.SphereGeometry(BEAD_R, 48, 32);
  function makeBead(axis) {
    const g = new THREE.Group();
    const sphere = new THREE.Mesh(beadGeo, beadMat);
    sphere.castShadow = true;
    g.add(sphere);
    for (const off of [-0.075, 0, 0.075]) {
      const r = Math.sqrt(BEAD_R * BEAD_R - off * off) + 0.001;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.009, 8, 48), gripMat);
      if (axis === 'x') {
        ring.rotation.y = Math.PI / 2;
        ring.position.x = off;
      } else {
        ring.rotation.x = Math.PI / 2;
        ring.position.y = off;
      }
      g.add(ring);
    }
    g.visible = false;
    group.add(g);
    return { axis, group: g, pos: 0, vel: 0, scale: 0, scaleVel: 0, hover: false, dragging: false };
  }
  const beads = { x: makeBead('x'), y: makeBead('y') };
  beads.x.pos = state.n;
  beads.y.pos = 1;
  const valueOf = (ax) => (ax === 'x' ? state.n : state.rows);
  const beadActive = (ax) => (ax === 'x' ? true : inGrid() && state.n > 0);
  const beadPlace = (ax, pos, out) => (ax === 'x' ? out.set(pos, -LANE, BEAD_R) : out.set(-LANE, pos, BEAD_R));
  // The bead clings to whole numbers and moves quickly between them
  const detent = (raw) => {
    const r = Math.round(raw),
      f = raw - r;
    return r + 4 * f * f * f;
  };
  let drag = null;
  function stepBeads(dt) {
    let moving = false;
    for (const ax of ['x', 'y']) {
      const B = beads[ax];
      const st = beadActive(ax) ? (B.hover || B.dragging ? 1.22 : 1) : 0;
      const ka = 380,
        ca = 2 * Math.sqrt(ka) * 0.6;
      B.scaleVel += (ka * (st - B.scale) - ca * B.scaleVel) * dt;
      B.scale += B.scaleVel * dt;
      if (Math.abs(st - B.scale) < 0.001 && Math.abs(B.scaleVel) < 0.01) {
        B.scale = st;
        B.scaleVel = 0;
      } else moving = true;
      if (B.dragging && drag) {
        const p = detent(drag.raw);
        if (p !== B.pos) moving = true;
        B.pos = p;
        B.vel = 0;
      } else if (REDUCED) {
        B.pos = valueOf(ax);
        B.vel = 0;
      } else {
        const target = valueOf(ax),
          k = 420,
          c = 2 * Math.sqrt(k) * 0.62;
        B.vel += (k * (target - B.pos) - c * B.vel) * dt;
        B.pos += B.vel * dt;
        if (Math.abs(target - B.pos) < 0.0005 && Math.abs(B.vel) < 0.005) {
          B.pos = target;
          B.vel = 0;
        } else moving = true;
      }
      B.group.visible = B.scale > 0.01;
      B.group.scale.setScalar(Math.max(0.0001, B.scale));
      beadPlace(ax, B.pos, B.group.position);
    }
    return moving;
  }
  function settleBeads() {
    for (const ax of ['x', 'y']) {
      const B = beads[ax];
      B.pos = valueOf(ax);
      B.vel = 0;
      const on = beadActive(ax);
      B.scale = on ? 1 : 0;
      B.group.visible = on;
      B.group.scale.setScalar(on ? 1 : 0.0001);
      beadPlace(ax, B.pos, B.group.position);
    }
  }

  // ── EDITING ──
  const live = $('live');
  function announce() {
    live.textContent = inGrid() ? `${state.n} by ${state.rows}, ${state.n * state.rows}` : String(state.n);
  }
  function syncControls() {
    const grid = inGrid();
    $('modeLine').classList.toggle('active', !grid);
    $('modeGrid').classList.toggle('active', grid);
    $('modeLine').setAttribute('aria-pressed', String(!grid));
    $('modeGrid').setAttribute('aria-pressed', String(grid));
    $('pvToggle').checked = state.pv;
    $('labelsBtn').classList.toggle('active', state.labels);
    $('labelsBtn').setAttribute('aria-pressed', String(state.labels));
    if (ui.activeElement !== $('fx')) $('fx').value = state.n;
    if (ui.activeElement !== $('fy')) $('fy').value = state.rows;
    const showRows = grid && state.n > 0;
    for (const id of ['opY', 'fy', 'opEq', 'recRes']) $(id).hidden = !showRows;
    $('yStep').hidden = !grid;
    $('recRes').textContent = state.n * state.rows;
    $('fx').setAttribute('aria-label', grid ? 'Length, in cubes' : 'Quantity. Type a number to jump there.');
    $('lessX').disabled = state.n <= 0;
    $('moreX').disabled = state.n >= MAX;
    $('lessY').disabled = state.rows <= 1;
    $('moreY').disabled = state.rows >= MAX;
  }
  function apply(prev) {
    updateInfra();
    rebuildPieces(prev);
    syncControls();
    announce();
    requestRender();
  }
  function setValue(ax, v) {
    v = clamp(Math.round(v), ax === 'x' ? 0 : 1, MAX);
    if (v === valueOf(ax)) return false;
    const prev = { ...state };
    if (ax === 'x') state.n = v;
    else state.rows = v;
    apply(prev);
    return true;
  }
  function setState(patch) {
    const prev = { ...state };
    Object.assign(state, patch);
    apply(prev);
  }

  // ── POINTER ── a bead moves a whole cell for each world unit it is pulled
  const caster = new THREE.Raycaster();
  const PLANE = new THREE.Plane(new V3(0, 0, 1), -BEAD_R);
  function planePoint(x, y) {
    ctx.localRay(caster, { x: (2 * x) / innerWidth - 1, y: 1 - (2 * y) / innerHeight });
    return caster.ray.intersectPlane(PLANE, new V3());
  }
  function pickBead(x, y, type) {
    const list = Object.values(beads).filter((b) => b.group.visible && beadActive(b.axis));
    const hit = ctx.nearest(
      list.map((b) => b.group),
      x,
      y,
      type === 'touch' ? 36 : 22,
    );
    return list.find((b) => b.group === hit);
  }
  function onPointerDown(e) {
    if (!e.isPrimary || e.button !== 0) return;
    const bead = pickBead(e.clientX, e.clientY, e.pointerType);
    if (!bead) return;
    const p = planePoint(e.clientX, e.clientY);
    if (!p) return;
    e.preventDefault();
    e.stopImmediatePropagation(); // OrbitControls never sees this gesture
    const ax = bead.axis;
    drag = { axis: ax, pointerId: e.pointerId, t0: p[ax], start: valueOf(ax), raw: valueOf(ax), x: e.clientX, y: e.clientY };
    bead.dragging = true;
    canvas.style.cursor = 'grabbing';
    requestRender();
  }
  function updateDrag() {
    const p = planePoint(drag.x, drag.y);
    if (!p) return;
    drag.raw = clamp(drag.start + (p[drag.axis] - drag.t0), drag.axis === 'x' ? 0 : 1, MAX);
    setValue(drag.axis, drag.raw);
    requestRender();
  }
  function onPointerMove(e) {
    if (drag) {
      if (e.pointerId !== drag.pointerId) return;
      drag.x = e.clientX;
      drag.y = e.clientY;
      updateDrag();
      return;
    }
    if (e.pointerType === 'mouse' && !e.buttons) hover(e.clientX, e.clientY);
  }
  function onPointerUp(e) {
    if (!drag || (e && e.pointerId !== drag.pointerId)) return;
    beads[drag.axis].dragging = false;
    drag = null;
    canvas.style.cursor = '';
    requestRender();
  }
  function hover(x, y) {
    const b = pickBead(x, y, 'mouse');
    for (const k of Object.values(beads)) k.hover = k === b;
    canvas.style.cursor = b ? 'grab' : '';
    requestRender();
  }
  function clearHover() {
    for (const k of Object.values(beads)) k.hover = false;
    if (!drag) canvas.style.cursor = '';
    requestRender();
  }
  on('pointerdown', onPointerDown);
  on('pointermove', onPointerMove);
  on('pointerup', onPointerUp);
  on('pointerleave', clearHover);

  // ── KEYBOARD ── one notch per press; Shift or Page keys move a ten
  on('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const big = e.shiftKey || e.key === 'PageUp' || e.key === 'PageDown';
    const step = big ? 10 : 1;
    const moves = {
      ArrowRight: ['x', step],
      ArrowLeft: ['x', -step],
      PageUp: ['x', step],
      PageDown: ['x', -step],
      ArrowUp: ['y', step],
      ArrowDown: ['y', -step],
    };
    const mv = moves[e.key];
    if (!mv || (mv[0] === 'y' && !(inGrid() && state.n > 0))) return;
    e.preventDefault();
    setValue(mv[0], valueOf(mv[0]) + mv[1]);
  });

  // ── CONTROLS ──
  $('modeLine').addEventListener('click', () => state.mode !== 'line' && setState({ mode: 'line' }));
  $('modeGrid').addEventListener('click', () => state.mode !== 'grid' && setState({ mode: 'grid' }));
  $('pvToggle').addEventListener('change', (e) => setState({ pv: e.target.checked }));
  $('labelsBtn').addEventListener('click', () => setState({ labels: !state.labels }));
  $('resetBtn').addEventListener('click', () => setState({ n: 0, rows: 1 }));
  $('lessX').addEventListener('click', () => setValue('x', state.n - 1));
  $('moreX').addEventListener('click', () => setValue('x', state.n + 1));
  $('lessY').addEventListener('click', () => setValue('y', state.rows - 1));
  $('moreY').addEventListener('click', () => setValue('y', state.rows + 1));
  for (const [id, ax] of [['fx', 'x'], ['fy', 'y']]) {
    const el = $(id);
    el.addEventListener('focus', () => el.select());
    el.addEventListener('input', () => {
      const digits = el.value.replace(/\D/g, '');
      if (digits !== el.value) el.value = digits;
      if (digits === '') return;
      const v = clamp(Number(digits), ax === 'x' ? 0 : 1, MAX);
      if (String(v) !== digits) el.value = v;
      setValue(ax, v);
    });
    el.addEventListener('blur', () => syncControls());
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        el.blur();
      }
    });
  }

  // ── BOUNDS ──
  function contentBox() {
    const R = rowsNow();
    return new THREE.Box3(
      new V3(inGrid() ? -Y_PLATE_W - 0.02 : -0.4, -BAND, -TRAY_D),
      new V3(visX() + 0.15, R + 0.15, UNIT + 0.1),
    );
  }

  updateInfra();
  rebuildPieces(null);
  syncControls();
  announce();
  settleBeads();

  return {
    bounds: contentBox,
    unitMesh: () => slots.unit.mesh,
    // The bed is a low tray; the open floor beside it still belongs to the room.
    solids() {
      const { min, max } = contentBox();
      return [new THREE.Box3(min, new V3(max.x, max.y, 0.5))];
    },
    includes(ray, x, y) {
      if (pickBead(x, y, 'touch')) return true;
      const { min, max } = contentBox();
      return ray.intersectsBox(new THREE.Box3(min, new V3(max.x, max.y, UNIT)));
    },
    top() {
      const { min, max } = contentBox();
      const spots = [new V3(min.x, -BAND, 0), new V3(max.x, -BAND, 0), new V3(min.x, max.y, UNIT), new V3(max.x, max.y, UNIT)];
      return Math.min(...spots.map((p) => ctx.screen(p).y));
    },
    save: () => ({ ...state }),
    targets: () => ({ x: beads.x.group.position, y: beads.y.group.position }),
    tick(now, dt) {
      return [stepBeads(dt), stepPop(now)].some(Boolean);
    },
    leave: clearHover,
  };
}
