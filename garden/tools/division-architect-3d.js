import { CUBE_EDGE as CUBE, INSET as G } from '../units.js';
// Adapted from apps/division-architect-3d/index.html @ d93c4eb. Coordinates are local to group.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mount(ctx) {
  const { group, canvas, camera, on, requestRender, MAX_ANISO } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="header-controls">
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
</label>  </div>
</div>
</div><div class="quantity">
<input id="quantity" class="quantity-input" type="text" inputmode="numeric" pattern="[0-9]*" value="16" maxlength="3" autocomplete="off" spellcheck="false" aria-label="Starting quantity, 1 through 256">
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    ``,
  );
  on('pointerdown', onPointerDown);
  on('pointermove', onPointerMove);
  on('pointerup', onPointerUp);

  const V3 = THREE.Vector3;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // ── LAYOUT ── (screen-aligned: X right, Y up, Z toward the viewer; 1 unit = 1 cell)
  // Cube i deals into row i mod rows, column ⌊i / rows⌋, exactly as the 2D beads do.
  const MAX_QUANTITY = 256;
  const CANONICAL = 16; // the 16 × 16 field is 100% scale, as in 2D
  const FONT = 'Lexend, system-ui, sans-serif';
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const AXIS_TOP = 0.75,
    AXIS_LEFT = -0.75; // ruler lines just outside the array
  const RAIL_X = -3.0,
    RAIL_Z = 0.4; // the row slider's rail, left of the ruler numbers

  const state = { n: 16, rows: 1 };
  const quotient = () => Math.floor(state.n / state.rows);
  const remainder = () => state.n % state.rows;
  const colsUsed = () => quotient() + (remainder() ? 1 : 0);
  const scaleRows = () => Math.min(state.n, Math.max(CANONICAL, state.rows)); // as in 2D
  // ── MATERIALS ──
  // Place-value palette (Volume Space): ones red, tens blue, hundreds gold.
  // Fused pieces keep their unit seams: fusion never erases ancestry.
  const PLACE = [0xdc143c, 0x4169e1, 0xffd700];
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
  // Units and the slider stay plain (a cube centred on its own origin would show a seam down its middle)
  const enamel = new THREE.MeshPhysicalMaterial({
    color: PLACE[0],
    roughness: 0.4,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
  });
  const tenMat = enamelMaterial(PLACE[1]),
    hundredMat = enamelMaterial(PLACE[2]);
  const metalMat = new THREE.MeshPhysicalMaterial({ color: 0xc4c6cb, metalness: 1, roughness: 0.3, anisotropy: 0.6 });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.14, depthWrite: false });
  const markerMat = new THREE.MeshBasicMaterial({ color: 0xdc143c, toneMapped: false });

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
  // Ruler numbers: as large as a two-digit number can be and still fit over one column.
  // Wide canvases so three-digit row numbers fit; `side` numbers are right-aligned to the ruler.
  const LABEL_H = 0.9; // sprite height in cells (the glyphs are about half of it)
  const labelMats = new Map();
  function labelMaterial(n, on, side, maxPx) {
    const key = [n, on, side, maxPx].join(':');
    let m = labelMats.get(key);
    if (m) return m;
    const tex = makeTex('l:' + key, 256, 128, (g) => {
      let size = on ? 96 : 84;
      g.font = `${on ? 900 : 700} ${size}px ${FONT}`;
      const w = g.measureText(String(n)).width;
      if (w > maxPx) {
        size = Math.floor((size * maxPx) / w);
        g.font = `${on ? 900 : 700} ${size}px ${FONT}`;
      }
      g.textAlign = side ? 'right' : 'center';
      g.textBaseline = 'middle';
      g.fillStyle = on ? '#DC143C' : 'rgba(0,0,0,0.42)';
      g.fillText(String(n), side ? 250 : 128, 70);
    });
    m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
    labelMats.set(key, m);
    return m;
  }

  // ── THE GLASS FIELD (the 2D grid workspace, as a floating pane) ──
  const glass = new THREE.Group();
  group.add(glass);
  const glassSlab = new THREE.Mesh(
    new RoundedBoxGeometry(1, 1, 0.12, 2, 0.04),
    new THREE.MeshPhysicalMaterial({
      color: 0xdceffc,
      roughness: 0.06,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    }),
  );
  glassSlab.renderOrder = 1;
  glass.add(glassSlab);
  const glassEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 0.12)),
    new THREE.LineBasicMaterial({ color: 0x5aa9e6, transparent: true, opacity: 0.7, toneMapped: false }),
  );
  glassEdges.renderOrder = 2;
  glass.add(glassEdges);
  let field = { w: 0, h: 0 };
  function setField(w, h) {
    field = { w, h };
    // From the ruler labels to one cell past the field, both ways
    const x0 = -2.4,
      x1 = w + 0.6,
      y1 = AXIS_TOP + 1.3,
      y0 = -h - 0.6;
    glass.position.set((x0 + x1) / 2, (y0 + y1) / 2, -0.4);
    glass.scale.set(x1 - x0, y1 - y0, 1);
  }

  // ── HARMONY GLOW (an even share lights up; a square glows gold) ──
  const glowTex = (gold) =>
    makeTex('glow:' + gold, 256, 256, (g) => {
      const r = g.createRadialGradient(128, 116, 0, 128, 128, 128);
      if (gold) {
        r.addColorStop(0, 'rgba(255,232,163,0.85)');
        r.addColorStop(0.48, 'rgba(247,207,103,0.34)');
      } else {
        r.addColorStop(0, 'rgba(255,254,247,0.98)');
        r.addColorStop(0.55, 'rgba(255,253,242,0.42)');
      }
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 256, 256);
    });
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: glowTex(false),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  glow.position.z = -0.3;
  glow.renderOrder = 3;
  group.add(glow);
  let glowTarget = 0;

  // ── RULERS (as in 2D: count across the top, rows down the left, red where you are) ──
  const rulers = new THREE.Group();
  group.add(rulers);
  function smartStep(max) {
    if (max <= 20) return 1;
    if (max <= 50) return 5;
    if (max <= 100) return 10;
    if (max <= 180) return 20;
    return 25;
  }
  function bar(x, y, w, h, mat = lineMat) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, 0);
    m.renderOrder = 4;
    rulers.add(m);
    return m;
  }
  function label(n, on, x, y, side, maxPx) {
    const s = new THREE.Sprite(labelMaterial(n, on, side, maxPx));
    s.scale.set(LABEL_H * 2, LABEL_H, 1);
    // Top numbers centre over their column; side numbers end just left of the ruler
    s.position.set(side ? x - LABEL_H : x, y, 0.05);
    s.renderOrder = 5;
    rulers.add(s);
  }
  function drawRulers() {
    rulers.children.forEach((o) => {
      if (o.isMesh) o.geometry.dispose();
    });
    rulers.clear();
    const q = quotient(),
      cols = Math.max(1, colsUsed()),
      sr = scaleRows();
    bar(cols / 2, AXIS_TOP, cols, 0.035);
    bar(AXIS_LEFT, -sr / 2, 0.035, sr);
    const xs = smartStep(q);
    for (let x = 1; x <= q; x++) {
      if (x === 1 || x === q || x % xs === 0) {
        bar(x - 0.5, AXIS_TOP, 0.03, 0.18);
        label(x, x === q, x - 0.5, AXIS_TOP + 0.5, false, xs === 1 ? 128 : 236); // one column ≈ 142 px
      }
    }
    const ys = smartStep(sr);
    for (let y = 1; y <= sr; y++) {
      if (y === 1 || y === state.rows || y % ys === 0) {
        bar(AXIS_LEFT, -(y - 0.5), 0.18, 0.03);
        label(y, y === state.rows, AXIS_LEFT - 0.2, -(y - 0.5), true, 236);
      }
    }
    // The red marker over the end of the last full column, as in 2D
    if (q >= 1) {
      const tri = new THREE.Mesh(new THREE.CircleGeometry(0.17, 3), markerMat);
      tri.rotation.z = -Math.PI / 2;
      tri.position.set(q, AXIS_TOP + 1.12, 0.05);
      tri.renderOrder = 5;
      rulers.add(tri);
    }
  }

  // ── THE ROW SLIDER (an enamel margin stop on a metal rail) ──
  const railMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 16), metalMat);
  railMesh.position.set(RAIL_X, 0, RAIL_Z);
  group.add(railMesh);
  const railCaps = [0, 1].map(() => {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), metalMat);
    group.add(c);
    return c;
  });
  function setRail(len) {
    railMesh.scale.y = len + 1.2;
    railMesh.position.y = -len / 2;
    railCaps[0].position.set(RAIL_X, 0.6, RAIL_Z);
    railCaps[1].position.set(RAIL_X, -len - 0.6, RAIL_Z);
  }
  const slider = { group: new THREE.Group(), pos: 1, vel: 0, scale: 1, scaleVel: 0, hover: false, dragging: false };
  {
    const body = new THREE.Mesh(new RoundedBoxGeometry(1.25, 0.62, 0.42, 4, 0.1), enamel);
    body.castShadow = true;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.32, 4), enamel);
    tip.rotation.set(0, Math.PI / 4, -Math.PI / 2);
    tip.position.x = 0.62 + 0.12;
    slider.group.add(body, tip);
    group.add(slider.group);
  }

  // ── THE CUBES ──
  const cubeGeo = new RoundedBoxGeometry(CUBE, CUBE, CUBE, 3, 0.1);
  const cubes = new THREE.InstancedMesh(cubeGeo, enamel, MAX_QUANTITY * 2);
  cubes.castShadow = cubes.receiveShadow = true;
  cubes.frustumCulled = false;
  cubes.count = 0;
  group.add(cubes);

  // ── PLACE VALUE: full tens fuse into bars, full ten-by-tens into flats ──
  // Only the full-share block fuses (q columns × rows); leftover cubes stay loose and restless.
  // Pieces fuse once the deal has settled, and come apart again the moment it's re-dealt.
  function pieceGeo(w, h) {
    // Local origin at the piece's top-left cell corner, so seams fall on whole units
    return new RoundedBoxGeometry(w - 2 * G, h - 2 * G, CUBE, 3, 0.1).translate(w / 2, -h / 2, CUBE / 2);
  }
  const PIECES = {
    h: { geo: pieceGeo(10, 1), mat: tenMat, c: new V3(5, -0.5, CUBE / 2) }, // ten across a row
    v: { geo: pieceGeo(1, 10), mat: tenMat, c: new V3(0.5, -5, CUBE / 2) }, // ten down a column
    f: { geo: pieceGeo(10, 10), mat: hundredMat, c: new V3(5, -5, CUBE / 2) }, // a hundred
  };
  for (const k in PIECES) {
    const m = new THREE.InstancedMesh(PIECES[k].geo, PIECES[k].mat, 300);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    group.add(m);
    PIECES[k].mesh = m;
  }
  const pv = { on: false, shown: false, t0: 0, list: [] }; // list: { k, x, y } top-left cell corners
  function splitTens(n) {
    const out = [];
    let s0 = 0;
    while (n - s0 >= 10) {
      out.push([s0, 10]);
      s0 += 10;
    }
    if (n > s0) out.push([s0, n - s0]);
    return out;
  }
  // Which cells of the full block a fused piece covers (by column, row)
  function fusedCell(c, r) {
    const q = quotient();
    if (c >= q) return false;
    const lx = Math.min(10, q - Math.floor(c / 10) * 10),
      ly = Math.min(10, state.rows - Math.floor(r / 10) * 10);
    return lx === 10 || ly === 10;
  }
  function buildPieces() {
    const list = [],
      q = quotient();
    for (const [y0, ly] of splitTens(state.rows))
      for (const [x0, lx] of splitTens(q)) {
        if (lx === 10 && ly === 10) list.push({ k: 'f', x: x0, y: y0 });
        else if (lx === 10) for (let t = 0; t < ly; t++) list.push({ k: 'h', x: x0, y: y0 + t });
        else if (ly === 10) for (let t = 0; t < lx; t++) list.push({ k: 'v', x: x0 + t, y: y0 });
      }
    pv.list = list;
  }
  // Heavier thud and settle than a unit's pop (Volume Space's merge)
  function mergeCurve(t) {
    if (t < 0.5) return 0.88 + 0.17 * (1 - Math.pow(1 - t / 0.5, 3));
    if (t < 0.78) return 1.05 - 0.08 * ((t - 0.5) / 0.28);
    return 0.97 + 0.03 * ((t - 0.78) / 0.22);
  }
  const pm = new THREE.Matrix4(),
    pp = new V3(),
    pq = new THREE.Quaternion(),
    ps = new V3();
  function writePieces(now) {
    const counts = { h: 0, v: 0, f: 0 };
    let moving = false;
    if (pv.shown) {
      const t = REDUCED ? 1 : (now - pv.t0) / 380;
      const s = t >= 1 ? 1 : mergeCurve(Math.max(0, t));
      if (t < 1) moving = true;
      for (const it of pv.list) {
        const P = PIECES[it.k];
        // Scale about the piece's centre; its origin is a corner
        pp.set(it.x, -it.y, 0).addScaledVector(P.c, 1 - s);
        pm.compose(pp, pq, ps.setScalar(s));
        P.mesh.setMatrixAt(counts[it.k]++, pm);
      }
    }
    for (const k in PIECES) {
      PIECES[k].mesh.count = counts[k];
      PIECES[k].mesh.instanceMatrix.needsUpdate = true;
    }
    return moving;
  }

  // Each cube remembers where it is and where it is going
  const units = []; // { from, to, cur, t0, delay, born }
  const leaving = []; // { pos, t0 }
  const easeDeal = (t) => 1 - Math.pow(1 - t, 4); // ≈ cubic-bezier(.22,1,.36,1)
  const popCurve = (t) => (t < 0.6 ? 0.25 + 0.89 * (1 - Math.pow(1 - t / 0.6, 3)) : 1.14 - 0.14 * ((t - 0.6) / 0.4));
  const DEAL_MS = 330;

  function cellPos(i, out = new V3()) {
    const r = i % state.rows,
      c = Math.floor(i / state.rows);
    return out.set(c + 0.5, -(r + 0.5), CUBE / 2);
  }

  function syncUnits(animate) {
    const now = performance.now();
    while (units.length < state.n) {
      const p = cellPos(units.length);
      units.push({
        from: p.clone(),
        to: p.clone(),
        cur: p.clone(),
        t0: now,
        delay: 0,
        born: animate && !REDUCED ? now : -1e9,
      });
    }
    if (units.length > state.n) {
      for (const u of units.splice(state.n)) if (animate && !REDUCED) leaving.push({ pos: u.cur.clone(), t0: now });
    }
  }

  // Deal every cube to its row and column. A short stagger reads as dealing, not teleporting.
  function dealUnits(cascade) {
    const now = performance.now();
    units.forEach((u, i) => {
      const r = i % state.rows,
        c = Math.floor(i / state.rows);
      const to = cellPos(i);
      if (to.equals(u.to)) return;
      u.from.copy(u.cur);
      u.to.copy(to);
      u.t0 = now;
      u.delay = cascade && !REDUCED ? Math.min(130, r * 11 + (c % 5) * 5) : 0;
      if (REDUCED) {
        u.cur.copy(to);
        u.from.copy(to);
      }
    });
  }

  const q4 = new THREE.Quaternion(),
    s3 = new V3(),
    p3 = new V3(),
    e3 = new THREE.Euler(),
    m4 = new THREE.Matrix4();
  // Returns true while anything moves (a remainder never sits still)
  function writeCubes(now) {
    let k = 0,
      moving = false,
      dealing = false;
    const q = quotient(),
      rem = remainder();
    for (const u of units)
      if (now - u.t0 - u.delay < DEAL_MS || now - u.born < 260) {
        dealing = true;
        break;
      }
    // Fuse once everything has landed; come apart while anything is being dealt
    const fuse = pv.on && !dealing && pv.list.length > 0;
    if (fuse && !pv.shown) {
      pv.shown = true;
      pv.t0 = now;
      vibrate([18]);
    }
    if (!fuse) pv.shown = false;
    if (writePieces(now)) moving = true;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (pv.shown && fusedCell(Math.floor(i / state.rows), i % state.rows)) {
        u.cur.copy(u.to);
        continue;
      }
      const t = (now - u.t0 - u.delay) / DEAL_MS;
      if (t >= 1) u.cur.copy(u.to);
      else {
        u.cur.lerpVectors(u.from, u.to, easeDeal(clamp(t, 0, 1)));
        moving = true;
      }
      let s = 1;
      const tb = (now - u.born) / 260;
      if (tb < 1) {
        s = popCurve(clamp(tb, 0, 1));
        moving = true;
      }
      p3.copy(u.cur);
      e3.set(0, 0, 0);
      // Restless: cubes that can't make a full row won't settle
      const col = Math.floor(i / state.rows);
      if (rem > 0 && col === q && !REDUCED) {
        const ph = (i % state.rows) * 1.7;
        const ts = now / 1000;
        p3.x += 0.045 * Math.sin(ts * 11.2 + ph);
        p3.y += 0.06 * Math.sin(ts * 8.9 + ph * 1.3);
        e3.z = 0.03 * Math.sin(ts * 10.1 + ph * 0.7);
        moving = true;
      }
      m4.compose(p3, q4.setFromEuler(e3), s3.setScalar(s));
      cubes.setMatrixAt(k++, m4);
    }
    for (let d = leaving.length - 1; d >= 0; d--) {
      const t = (now - leaving[d].t0) / 170;
      if (t >= 1) {
        leaving.splice(d, 1);
        continue;
      }
      m4.compose(leaving[d].pos, q4.identity(), s3.setScalar(1 - 0.75 * t));
      cubes.setMatrixAt(k++, m4);
      moving = true;
    }
    cubes.count = k;
    cubes.instanceMatrix.needsUpdate = true;
    return moving;
  }

  // ── CHANGING THE DIVISION ──
  const live = ui.getElementById('live');
  let liveTimer = null;
  function announce() {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      const q = quotient(),
        r = remainder();
      live.textContent =
        `${state.n} in ${state.rows} equal ${state.rows === 1 ? 'row' : 'rows'}: ${q} in each` +
        (r ? `, ${r} left over.` : '.');
    }, 400);
  }

  function layout({ cascade = true, reframe = true } = {}) {
    dealUnits(cascade);
    buildPieces();
    drawRulers();
    setRail(scaleRows());
    const q = quotient(),
      rem = remainder();
    glowTarget = rem === 0 && q >= 1 ? 1 : 0;
    if (glowTarget) {
      const pad = 1.35;
      glow.scale.set(q + pad * 2, state.rows + pad * 2, 1);
      glow.position.set(q / 2, -state.rows / 2, -0.3);
      const gold = q === state.rows;
      glow.material.map = glowTex(gold);
      glow.material.needsUpdate = true;
    }
    if (reframe) reframeIfNeeded();
    announce();
    requestRender();
  }

  function setRows(v, opts) {
    const next = clamp(Math.round(v), 1, state.n);
    if (next === state.rows) return;
    state.rows = next;
    vibrate(8);
    layout(opts);
  }

  function vibrate(p) {
    if (!('vibrate' in navigator) || REDUCED) return;
    try {
      navigator.vibrate(p);
    } catch (_) {
      /* ignore */
    }
  }

  // ── PLACE VALUE TOGGLE ──
  const pvToggle = ui.getElementById('pvToggle');
  pvToggle.addEventListener('change', () => {
    pv.on = pvToggle.checked;
    requestRender();
  });

  // ── QUANTITY (typed, 1–256; a new quantity starts in one row, as in 2D) ──
  const quantityInput = ui.getElementById('quantity');
  function applyQuantity() {
    let v = parseInt(quantityInput.value.replace(/\D/g, ''), 10);
    if (!Number.isFinite(v)) v = state.n;
    v = clamp(v, 1, MAX_QUANTITY);
    quantityInput.value = String(v);
    if (v === state.n) return;
    state.n = v;
    state.rows = 1;
    syncUnits(true);
    layout({ cascade: true, reframe: false });
    resizeField(); // a new problem starts from the whole view
  }
  quantityInput.addEventListener('focus', () => quantityInput.select());
  quantityInput.addEventListener('input', () => {
    const d = quantityInput.value.replace(/\D/g, '').slice(0, 3);
    if (d !== quantityInput.value) quantityInput.value = d;
  });
  quantityInput.addEventListener('change', applyQuantity);
  quantityInput.addEventListener('blur', applyQuantity);
  quantityInput.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    applyQuantity();
    quantityInput.blur();
  });

  // ── PICKING / DRAGGING ──
  function toScreen(p) {
    const r = canvas.getBoundingClientRect();
    const v = ctx.project(p);
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }
  function pxPerUnitAt(p) {
    const h = canvas.getBoundingClientRect().height;
    return h / 2 / (ctx.eye().distanceTo(p) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  }
  function onSlider(cx, cy) {
    const s = toScreen(slider.group.position);
    const ppu = pxPerUnitAt(slider.group.position);
    return Math.abs(s.x - cx) < Math.max(30, 0.8 * ppu) && Math.abs(s.y - cy) < Math.max(26, 0.55 * ppu);
  }

  let drag = null;
  function onPointerDown(e) {
    if (!e.isPrimary || e.button !== 0 || !onSlider(e.clientX, e.clientY)) return; // empty space: nothing moves
    e.preventDefault();
    e.stopImmediatePropagation();

    // As in 2D: the view freezes for the whole gesture, and one row takes a deliberate
    // move a little larger than the rendered row spacing
    drag = {
      pointerId: e.pointerId,
      y0: e.clientY,
      rows0: state.rows,
      ppr: Math.max(36, pxPerUnitAt(slider.group.position) * 1.08),
    };
    slider.dragging = true;
    canvas.style.cursor = 'grabbing';
    requestRender();
  }
  function onPointerMove(e) {
    if (drag) {
      if (e.pointerId !== drag.pointerId) return;
      const dy = e.clientY - drag.y0;
      const steps = dy >= 0 ? Math.floor(dy / drag.ppr) : Math.ceil(dy / drag.ppr);
      setRows(drag.rows0 + steps, { cascade: true, reframe: false });
      return;
    }
    if (e.pointerType === 'mouse' && !e.buttons) {
      const h = onSlider(e.clientX, e.clientY);
      if (h !== slider.hover) {
        slider.hover = h;
        requestRender();
      }
      canvas.style.cursor = h ? 'grab' : '';
    }
  }
  function onPointerUp(e) {
    if (!drag || (e && e.pointerId !== drag.pointerId)) return;
    drag = null;
    slider.dragging = false;
    canvas.style.cursor = '';
    reframeIfNeeded();
    requestRender();
  }

  // ── KEYBOARD (as in 2D) ──
  on('keydown', (e) => {
    if (e.target === quantityInput) return;
    let handled = true;
    switch (e.key) {
      case 'ArrowUp':
      case 'ArrowRight':
        setRows(state.rows + 1);
        break;
      case 'ArrowDown':
      case 'ArrowLeft':
        setRows(state.rows - 1);
        break;
      case 'Home':
        setRows(1);
        break;
      case 'End':
        setRows(state.n);
        break;
      case '0':
      case 'f':
      case 'F':
        resizeField();
        break;
      default:
        handled = false;
    }
    if (handled) e.preventDefault();
  });

  function fieldNow() {
    return { w: Math.max(CANONICAL, colsUsed()), h: Math.max(CANONICAL, state.rows) };
  }
  function contentBox(f) {
    return new THREE.Box3(new V3(RAIL_X - 0.75, -f.h - 0.7, -0.2), new V3(f.w + 0.7, AXIS_TOP + 1.45, 0.9));
  }
  function reframeIfNeeded() {
    const f = fieldNow();
    if (f.w !== field.w || f.h !== field.h) resizeField();
  }
  function stepSlider(dt) {
    let moving = false;
    const st = slider.hover || slider.dragging ? 1.1 : 1;
    const ka = 380,
      ca = 2 * Math.sqrt(ka) * 0.6;
    slider.scaleVel += (ka * (st - slider.scale) - ca * slider.scaleVel) * dt;
    slider.scale += slider.scaleVel * dt;
    if (Math.abs(st - slider.scale) < 0.001 && Math.abs(slider.scaleVel) < 0.01) {
      slider.scale = st;
      slider.scaleVel = 0;
    } else moving = true;
    const target = state.rows,
      k = 420,
      c = 2 * Math.sqrt(k) * 0.7;
    slider.vel += (k * (target - slider.pos) - c * slider.vel) * dt;
    slider.pos += slider.vel * dt;
    if (Math.abs(target - slider.pos) < 0.0005 && Math.abs(slider.vel) < 0.005) {
      slider.pos = target;
      slider.vel = 0;
    } else moving = true;
    slider.group.scale.setScalar(slider.scale);
    slider.group.position.set(RAIL_X, -(slider.pos - 0.5), RAIL_Z);
    // Glow fades in when the share comes out even
    const go = glow.material.opacity,
      gt = glowTarget * 0.92;
    if (Math.abs(go - gt) > 0.004) {
      glow.material.opacity = go + (gt - go) * Math.min(1, dt * 7);
      moving = true;
    } else glow.material.opacity = gt;
    glow.visible = glow.material.opacity > 0.004;
    return moving;
  }

  syncUnits(false);
  layout({ cascade: false, reframe: false });
  resizeField();

  let cubesMoving = true;
  function resizeField() {
    const f = fieldNow();
    setField(f.w, f.h);
    requestRender();
  }
  return {
    bounds: () => contentBox(fieldNow()),
    save: () => ({ ...state, pv: pv.on, quotient: quotient(), remainder: remainder() }),
    targets: () => ({ slider: slider.group.position }),
    tick(now, dt, dirty) {
      if (stepSlider(dt)) dirty = true;
      if (cubesMoving || dirty || leaving.length) {
        cubesMoving = writeCubes(now);
        dirty = true;
      }
      return dirty;
    },
  };
}
