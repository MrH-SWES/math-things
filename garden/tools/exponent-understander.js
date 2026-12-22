import { INSET as GAP } from '../units.js';
import { refuse } from '../kit.js';
// Adapted from apps/exponent-understander/index.html @ d93c4eb. Coordinates are local to group.
//
// Two beads to pull (Will asked for them; his app audit, Dec 22, found them missing). The one on the number
// line is the exponent, 0 to 12: pull it along and a new factor joins both sets of cubes. The one beside the
// front cubes is the base, 1 to 10: pull it toward you. The view backs off with the bead as it moves, a little
// at a time, and never jumps when a cube forms. Each equation stands by its own cubes, with a real raised
// exponent: 3⁴ over the ones behind the line, 3 × 4 beside the ones in front.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mount(ctx) {
  const { group, requestRender, MAX_ANISO } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="header-controls">
<div class="seg" role="group" aria-label="Change power">
<button class="seg-btn input-step" id="minusBtn" aria-label="Decrease exponent">−</button>
<button class="seg-btn input-step" id="plusBtn" aria-label="Increase exponent">+</button>
</div>
<div class="tools" role="group" aria-label="View">
<button class="tool" id="recBtn" aria-label="Reveal equations" title="Reveal equations" aria-pressed="false">
<svg width="22" height="20" viewBox="0 0 22 20" fill="none" aria-hidden="true"><path d="M2 10c3.8-6 14.2-6 18 0-3.8 6-14.2 6-18 0z" stroke="currentColor" stroke-width="1.7"/><circle cx="11" cy="10" r="3.3" stroke="currentColor" stroke-width="1.7"/></svg>
</button>
<button class="tool" id="sepBtn" aria-label="Expand equations" title="Expand equations" aria-pressed="false">
<svg width="22" height="20" viewBox="0 0 22 20" fill="none" aria-hidden="true">
<path d="M11 1.5l8.5 3.4L11 8.3 2.5 4.9zM2.5 10.2l8.5 3.4 8.5-3.4M2.5 15.1l8.5 3.4 8.5-3.4" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
</svg>
</button>


<button class="tool" id="resetBtn" aria-label="Reset" title="Reset">
<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4.6 10.4a5.6 5.6 0 1 0 1.7-4.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M4.2 2.9v3.8H8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
</button>
</div>
</div>
</div>
<div class="record" id="record"><div class="rec-expr" id="recExpr">
<input class="f" id="baseInput" type="text" inputmode="numeric" pattern="[0-9]*" value="3" aria-label="Base, 1 through 10" autocomplete="off" spellcheck="false">
<input class="f" id="powerInput" type="text" inputmode="numeric" pattern="[0-9]*" value="3" aria-label="Exponent, 0 through 12" autocomplete="off" spellcheck="false">
</div></div>
<div id="expoLine" class="pin equation" hidden></div><div id="multLine" class="pin equation" hidden></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    `.equation { padding: 4px 14px; border: 1px solid #fff9; border-radius: 16px; background: #f9f9f8e6; box-shadow: 0 2px 6px #463f3210, 0 10px 27px #463f320c; pointer-events: none;
  font: 800 clamp(21px, 2.3vw, 38px)/1.3 Lexend, system-ui, sans-serif; font-variant-numeric: tabular-nums; color: #1d1d1f; white-space: nowrap; }
.equation.expanded { font-size: clamp(15px, 1.5vw, 25px); }
.equation sup { font-size: 0.62em; line-height: 0; vertical-align: 0.62em; margin-left: 0.04em; }`,
  );
  const V3 = THREE.Vector3;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // The source scene, original hub, original x-axis tray, studio lighting,
  // enamel materials and SketchUp-style camera all come from Volume Space.
  // Coordinate conversion: Volume Space Y = depth (student's Z);
  // Volume Space Z = height (student's Y).
  const state = { base: 3, power: 3, reveal: false, expand: false };
  const TRAY_D = 0.14,
    BAND = 1.9,
    LANE = 0.22,
    PX = 128;
  const FONT = 'Lexend, system-ui, sans-serif';
  const ZONE = ['#FFFFFF', '#D1D1D6'],
    PLACE = [0xdc143c, 0x4169e1, 0xffd700, 0x4cbb17];
  // ── MATERIALS ──
  // Enameled cast iron. Pieces keep their unit seams (fusion never erases ancestry):
  // a groove is drawn wherever the piece crosses a whole-unit boundary.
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
  const enamel = PLACE.map(enamelMaterial);
  const trayMat = new THREE.MeshStandardMaterial({ color: 0xe5e5ea, roughness: 0.62 });
  const metalMat = new THREE.MeshPhysicalMaterial({ color: 0xc4c6cb, metalness: 1, roughness: 0.3, anisotropy: 0.6 });

  // ── LABEL TEXTURES ──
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

  function drawNumber(g, text, cx, cy, rot, weight, size, color, maxW) {
    g.save();
    g.translate(cx, cy);
    g.rotate(rot);
    g.font = `${weight} ${size}px ${FONT}`;
    const w = g.measureText(text).width;
    if (w > maxW) g.font = `${weight} ${Math.floor((size * maxW) / w)}px ${FONT}`;
    const m = g.measureText(text);
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillText(text, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    g.restore();
  }

  // Continuous count: decades are anchors, as on the Number Line
  function countStyle(num, scale = 1) {
    return num % 10 === 0
      ? { weight: 800, size: 0.56 * PX * scale, color: '#1D1D1F' }
      : { weight: 500, size: 0.48 * PX * scale, color: '#4A4A4F' };
  }

  const gridTex = makeTex('grid', 128, 128, (g) => {
    g.fillStyle = '#FFFFFF';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(0,0,0,0.14)';
    g.fillRect(0, 0, 128, 2);
    g.fillRect(0, 126, 128, 2);
    g.fillRect(0, 0, 2, 128);
    g.fillRect(126, 0, 2, 128);
  });
  gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping;

  // One printed band per decade: bead stop-marks, continuous count, local 1–10 count.
  // `o` is 0 (read from the front) or 2 (numerals turned to read from behind).
  function bandTex(d, o) {
    const H = Math.round((BAND - 0.035) * PX);
    return makeTex(`band:${d}:${o}`, 10 * PX, H, (g, W) => {
      g.fillStyle = ZONE[d % 2];
      g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(0,0,0,0.12)';
      g.fillRect(0, 0, W, 3); // seam against the track
      for (let i = 0; i <= 10; i++) {
        // where the bead can stop
        const major = i === 0 || i === 10;
        const w = major ? 4 : 2.5;
        g.fillStyle = major ? 'rgba(0,0,0,0.26)' : 'rgba(0,0,0,0.15)';
        g.fillRect(i * PX - w / 2, 4, w, major ? 0.6 * PX : 0.42 * PX);
      }
      const rot = (o * Math.PI) / 2;
      for (let i = 0; i < 10; i++) {
        const num = d * 10 + i + 1;
        const cx = (i + 0.5) * PX;
        const st = countStyle(num);
        drawNumber(g, String(num), cx, 0.85 * PX, rot, st.weight, st.size, st.color, 0.94 * PX);
        drawNumber(g, String(i + 1), cx, 1.5 * PX, rot, 600, 0.36 * PX, '#8E8E93', 0.9 * PX);
      }
    });
  }

  // ── INFRASTRUCTURE: number line (x), y scale, z column, origin hub ──
  const xGroup = new THREE.Group(),
    hubGroup = new THREE.Group();
  group.add(xGroup, hubGroup);
  const bandMeshes = [];
  let bandOrient = 0;

  const decalProps = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
  const trackMats = ZONE.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, map: gridTex, roughness: 0.55, ...decalProps }),
  );

  function disposeGroup(g) {
    g.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      if (o.userData.own) o.userData.own.forEach((m) => m.dispose());
    });
    g.clear();
  }

  function box(x0, x1, y0, y1, mat) {
    const m = new THREE.Mesh(new RoundedBoxGeometry(x1 - x0, y1 - y0, TRAY_D, 2, 0.035), mat);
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

  function rail(from, to) {
    const len = to - from;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 12), metalMat);
    m.castShadow = m.receiveShadow = true;
    m.rotation.z = -Math.PI / 2;
    m.position.set(from + len / 2, -LANE, 0.03);
    return m;
  }

  function buildHub() {
    hubGroup.add(box(-1.45, -0.02, -BAND, -0.02, trayMat));
    // The origin: where the three rails meet
    const node = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), metalMat);
    node.position.set(-LANE, -LANE, 0.04);
    node.castShadow = true;
    hubGroup.add(node);
  }

  function buildX(vx, R) {
    disposeGroup(xGroup);
    bandMeshes.length = 0;
    xGroup.add(box(-0.02, vx + 0.15, -BAND, R + 0.15, trayMat));
    gridTex.repeat.set(10, R);
    for (let d = 0; d < vx / 10; d++) {
      xGroup.add(plate(10, R, 10 * d + 5, R / 2, trackMats[d % 2]));
      const mat = new THREE.MeshStandardMaterial({ map: bandTex(d, bandOrient), roughness: 0.62, ...decalProps });
      const band = plate(10, BAND - 0.035, 10 * d + 5, -(BAND - 0.035) / 2, mat);
      band.userData = { own: [mat], d };
      xGroup.add(band);
      bandMeshes.push(band);
    }
    xGroup.add(rail(-LANE, vx + 0.05));
  }

  function updateLabelOrient() {
    const { x: hx, y: hy } = ctx.view();
    if (hx * hx + hy * hy < 1e-6) return;
    const phi = Math.atan2(hx, -hy);
    const angDist = (a1, a2) => Math.abs(Math.atan2(Math.sin(a1 - a2), Math.cos(a1 - a2)));
    if (angDist(phi, (bandOrient * Math.PI) / 2) > Math.PI / 2 + 0.08) {
      bandOrient = Math.cos(phi) >= 0 ? 0 : 2;
      bandMeshes.forEach((m) => {
        m.material.map = bandTex(m.userData.d, bandOrient);
      });
    }
  }

  // Structural rules: n=0 means one exponent cube but zero multiplication cubes.
  // Each new exponent factor multiplies one dimension, cycling depth, X, height.
  // The bottom comparison is a depth stick of 'base' repeated 'power' times on X.
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  const baseInput = $('baseInput'),
    powerInput = $('powerInput');
  const far = new THREE.Group(),
    near = new THREE.Group();
  group.add(far, near);
  const unitGeometry = new RoundedBoxGeometry(1 - 2 * GAP, 1 - 2 * GAP, 1 - 2 * GAP, 3, 0.1).translate(0.5, 0.5, 0.5);
  const farOffset = 4;
  const dimsOf = (b, p) => {
    const d = [1, 1, 1];
    for (let i = 0; i < p; i++) d[[1, 0, 2][i % 3]] *= b;
    return d;
  };
  const comma = (n) => n.toLocaleString('en-US');
  let prev = null,
    activeAnimations = [];
  function clearObjects(group) {
    while (group.children.length) {
      const o = group.children[group.children.length - 1];
      group.remove(o);
      if (o.geometry && o.geometry !== unitGeometry) o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m || m === enamel[0]) continue;
        if (m.userData && m.userData.ownMap) m.userData.ownMap.dispose();
        if (m.dispose) m.dispose();
      }
    }
  }

  // The same cube enamel as Volume Space with its own repeated unit grid
  // on each face. No custom GLSL: works on desktop and mobile GPUs.
  function largeEnamel(d) {
    const faces = [
      [d[2], d[1]],
      [d[2], d[1]],
      [d[0], d[2]],
      [d[0], d[2]],
      [d[0], d[1]],
      [d[0], d[1]],
    ];
    return faces.map(([u, v]) => {
      const texture = gridTex.clone();
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(u, v);
      texture.anisotropy = MAX_ANISO;
      texture.needsUpdate = true;
      const material = new THREE.MeshPhysicalMaterial({
        color: PLACE[0],
        map: texture,
        roughness: 0.4,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
      });
      material.userData.ownMap = texture;
      return material;
    });
  }
  function makeSolid(group, d, b, prior, axis) {
    const count = d[0] * d[1] * d[2];
    if (count <= 30000) {
      const mesh = new THREE.InstancedMesh(unitGeometry, enamel[0], count);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(mesh);
      const anim =
        !matchMedia('(prefers-reduced-motion:reduce)').matches && prior && axis >= 0 && d[axis] > prior[axis];
      if (anim) activeAnimations.push({ mesh, d, prior, axis, start: performance.now() });
      positionCubes(mesh, d, prior, axis, anim ? 0 : 1);
    } else {
      const geom = new THREE.BoxGeometry(d[0] - GAP * 2, d[1] - GAP * 2, d[2] - GAP * 2);
      const mesh = new THREE.Mesh(geom, largeEnamel(d));
      mesh.position.set(d[0] / 2, d[1] / 2, d[2] / 2);
      mesh.castShadow = count <= 2000000;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  function positionCubes(mesh, d, prior, axis, t) {
    const matrix = new THREE.Matrix4();
    let i = 0;
    for (let z = 0; z < d[2]; z++)
      for (let y = 0; y < d[1]; y++)
        for (let x = 0; x < d[0]; x++) {
          const p = [x, y, z],
            scale = [1, 1, 1];
          if (prior && axis >= 0 && p[axis] >= prior[axis]) {
            p[axis] = prior[axis] + (p[axis] - prior[axis]) * t;
            scale[axis] = Math.max(t, 0.00001);
          }
          matrix.makeScale(...scale);
          matrix.setPosition(...p);
          mesh.setMatrixAt(i++, matrix);
        }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
  function updateEquation() {
    const b = state.base,
      n = state.power;
    const expandedExp = n === 0 ? '1' : Array(n).fill(b).join(' × ');
    const expandedMult = n === 0 ? '0' : Array(n).fill(b).join(' + ');
    $('expoLine').innerHTML = `${state.expand ? expandedExp : `${b}<sup>${n}</sup>`} = ${comma(b ** n)}`;
    $('multLine').innerHTML = `${state.expand ? expandedMult : `${b} × ${n}`} = ${comma(b * n)}`;
    $('expoLine').classList.toggle('expanded', state.expand);
    $('multLine').classList.toggle('expanded', state.expand);
    $('expoLine').hidden = $('multLine').hidden = !state.reveal;
    $('recBtn').classList.toggle('active', state.reveal);
    $('recBtn').setAttribute('aria-pressed', String(state.reveal));
    $('sepBtn').classList.toggle('active', state.expand);
    $('sepBtn').setAttribute('aria-pressed', String(state.expand));
    live.textContent =
      'Exponent ' +
      b +
      ' to the power ' +
      n +
      ' equals ' +
      comma(b ** n) +
      '. Multiplication ' +
      b +
      ' times ' +
      n +
      ' equals ' +
      comma(b * n) +
      '.';
  }
  function updateRecord() {
    baseInput.value = state.base;
    powerInput.value = state.power;
    for (const el of [baseInput, powerInput]) {
      const px = parseFloat(getComputedStyle(el).fontSize);
      el.style.width = Math.max(34, px * (String(el.value).length * 0.67 + 0.22)) + 'px';
    }
  }
  function boundsOf(base, power) {
    const d = dimsOf(base, power);
    const nearY = -base - 4;
    const track = Math.min(60, Math.max(20, Math.ceil(Math.max(d[0], power) / 10) * 10 + 10));
    return new THREE.Box3(
      new V3(-1.45, nearY - 1.5, -TRAY_D),
      new V3(Math.max(d[0], power, track) + 0.4, farOffset + d[1] + 0.3, Math.max(d[2], 3) + 0.4),
    );
  }
  // Between two whole numbers the scene's size is between theirs, so the view follows the bead and not the cubes.
  function sceneBounds() {
    const { base, power } = pull;
    const lo = boundsOf(Math.floor(base), Math.floor(power)),
      hi = boundsOf(Math.ceil(base), Math.ceil(power));
    const t = Math.max(base - Math.floor(base), power - Math.floor(power));
    if (t) lo.min.lerp(hi.min, t), lo.max.lerp(hi.max, t);
    return lo;
  }

  // ── THE BEADS ── where each one is, in its own numbers; it rests on the whole number it stands for
  const pull = { base: state.base, power: state.power };
  const BEAD_R = 0.3;
  const beadGeo = new THREE.SphereGeometry(BEAD_R, 32, 20),
    beadMat = new THREE.MeshPhysicalMaterial({ color: 0xd9dade, metalness: 0.7, roughness: 0.26, clearcoat: 0.6 }),
    gripMat = new THREE.MeshStandardMaterial({ color: 0x6b6e75, metalness: 0.6, roughness: 0.4 });
  const beads = {};
  for (const axis of ['power', 'base']) {
    const g = new THREE.Group();
    const ball = new THREE.Mesh(beadGeo, beadMat);
    ball.castShadow = true;
    g.add(ball);
    for (const off of [-0.09, 0, 0.09]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.sqrt(BEAD_R * BEAD_R - off * off) + 0.001, 0.012, 8, 40), gripMat);
      if (axis === 'power') (ring.rotation.y = Math.PI / 2), (ring.position.x = off);
      else (ring.rotation.x = Math.PI / 2), (ring.position.y = off);
      g.add(ring);
    }
    g.userData.axis = axis;
    group.add(g);
    beads[axis] = g;
  }
  const BASE_X = -0.75; // the base bead's own short rail, beside the front cubes
  const baseRail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 12).translate(0, -0.5, 0), metalMat);
  baseRail.position.set(BASE_X, -4, 0.06);
  baseRail.castShadow = true;
  group.add(baseRail);
  const beadAt = (axis, v) => (axis === 'power' ? new V3(v, -LANE, BEAD_R) : new V3(BASE_X, -4 - v, BEAD_R));
  function placeBeads() {
    for (const axis of ['power', 'base']) beads[axis].position.copy(beadAt(axis, pull[axis]));
    baseRail.scale.y = pull.base + 0.6;
  }
  const surfaces = [];
  function renderMath() {
    activeAnimations = [];
    clearObjects(far);
    clearObjects(near);
    const b = state.base,
      n = state.power,
      d = dimsOf(b, n);
    const old = prev && prev.base === b && prev.power === n - 1 ? prev : null;
    const expPrior = old ? dimsOf(b, old.power) : null;
    const expAxis = (n - 1) % 3 === 0 ? 1 : (n - 1) % 3 === 1 ? 0 : 2;
    far.position.set(0, farOffset, 0);
    makeSolid(far, d, b, expPrior, old ? expAxis : -1);
    near.position.set(0, -b - 4, 0);
    if (n > 0) makeSolid(near, [n, b, 1], b, old ? [n - 1, b, 1] : null, 0);
    prev = { base: b, power: n };
    const trackLength = Math.min(60, Math.max(20, Math.ceil(Math.max(d[0], n) / 10) * 10 + 10));
    buildX(trackLength, 1);
    // The two solids stand apart from the ruler. Leave the floor between
    // them free for a tap or orbit, even when a power makes a tall stack.
    surfaces.length = 0;
    surfaces.push(
      new THREE.Box3(new V3(-1.45, -BAND, -TRAY_D), new V3(0, 0, 0.12)),
      new THREE.Box3(new V3(0, -BAND, -TRAY_D), new V3(trackLength + 0.15, 1.15, 0.06)),
      new THREE.Box3(far.position.clone(), far.position.clone().add(new V3(...d))),
    );
    if (n) surfaces.push(new THREE.Box3(near.position.clone(), near.position.clone().add(new V3(n, b, 1))));
    updateRecord();
    updateEquation();
    requestRender();
  }
  function setNumbers(b, n) {
    state.base = clamp(Math.round(Number(b) || 1), 1, 10);
    state.power = clamp(Math.round(Number(n) || 0), 0, 12);
    if (!drag) Object.assign(pull, { base: state.base, power: state.power });
    placeBeads();
    renderMath();
  }

  // ── PULLING ── the bead moves with the finger at the pace it had when it was picked up, because the view is
  // backing away under it all the while
  let drag = null;
  const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const beadNear = (x, y) => ctx.nearest(Object.values(beads), x, y, 30);
  ctx.on('pointerdown', (e) => {
    if (drag) return;
    const bead = beadNear(e.clientX, e.clientY);
    if (!bead) return;
    const axis = bead.userData.axis,
      a = ctx.screen(beadAt(axis, 0)),
      b = ctx.screen(beadAt(axis, 1));
    let ux = b.x - a.x,
      uy = b.y - a.y;
    const long = Math.hypot(ux, uy) || 1,
      px = clamp(long, 40, 90); // a whole number is never less than a fingertip's travel
    drag = { axis, id: e.pointerId, x: e.clientX, y: e.clientY, from: pull[axis], ux: ux / long / px, uy: uy / long / px };
    ui.activeElement?.blur?.();
  });
  ctx.on('pointermove', (e) => {
    if (!drag) {
      if (e.pointerType === 'mouse' && ctx.canvas) ctx.canvas.style.cursor = beadNear(e.clientX, e.clientY) ? 'grab' : '';
      return;
    }
    if (e.pointerId !== drag.id) return;
    const [lo, hi] = drag.axis === 'power' ? [0, 12] : [1, 10];
    const v = clamp(drag.from + (e.clientX - drag.x) * drag.ux + (e.clientY - drag.y) * drag.uy, lo, hi);
    pull[drag.axis] = still() ? Math.round(v) : v;
    placeBeads();
    const whole = Math.round(v);
    if (whole !== state[drag.axis]) {
      try {
        if (!still()) navigator.vibrate?.(4);
      } catch (_) {}
      drag.axis === 'power' ? setNumbers(state.base, whole) : setNumbers(whole, state.power);
    } else requestRender();
  });
  const letGo = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    if (still()) Object.assign(pull, { base: state.base, power: state.power });
    placeBeads();
    requestRender();
  };
  ctx.on('pointerup', letGo);
  ctx.on('pointercancel', letGo);
  ctx.on('keydown', (e) => {
    const d = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key];
    if (!d || e.target?.tagName === 'INPUT') return;
    e.preventDefault();
    const b = state.base + d[0],
      n = state.power + d[1];
    if (b < 1 || b > 10 || n < 0 || n > 12) return refuse(ctx, beads[d[0] ? 'base' : 'power']);
    setNumbers(b, n);
  });

  // ── EACH EQUATION BY ITS OWN CUBES ──
  function placePins() {
    if (!state.reveal) return;
    const d = dimsOf(state.base, state.power);
    const put = (el, p, dx, dy, ax, ay) => {
      const s = ctx.screen(p),
        w = el.offsetWidth,
        h = el.offsetHeight;
      const x = clamp(s.x + dx - ax * w, 8, Math.max(8, innerWidth - w - 8)),
        y = clamp(s.y + dy - ay * h, 118, Math.max(118, innerHeight - h - 8));
      el.style.transform = 'none';
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      return { x, y, w, h };
    };
    const over = put($('expoLine'), far.position.clone().add(new V3(d[0] / 2, d[1], d[2])), 0, -12, 0.5, 1);
    const beside = put($('multLine'), near.position.clone().add(new V3(state.power, state.base / 2, 0.5)), 18, 0, 0, 0.5);
    // far off, with a huge power, the two would meet
    if (beside.y < over.y + over.h + 6 && beside.x < over.x + over.w && over.x < beside.x + beside.w) $('multLine').style.top = over.y + over.h + 6 + 'px';
  }
  for (const [field, low, high] of [
    [baseInput, 1, 10],
    [powerInput, 0, 12],
  ]) {
    field.addEventListener('focus', () => field.select());
    field.addEventListener('mouseup', (e) => {
      e.preventDefault();
      field.select();
    });
    field.addEventListener('input', () => {
      const digits = field.value.replace(/\D/g, '');
      if (digits !== field.value) field.value = digits;
      if (digits === '') return;
      const v = clamp(Number(digits), low, high);
      if (field === baseInput) setNumbers(v, state.power);
      else setNumbers(state.base, v);
    });
    field.addEventListener('blur', updateRecord);
    field.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (field === baseInput) powerInput.focus();
      else field.blur();
    });
  }
  $('minusBtn').onclick = () => setNumbers(state.base, state.power - 1);
  $('plusBtn').onclick = () => setNumbers(state.base, state.power + 1);
  $('recBtn').onclick = () => {
    state.reveal = !state.reveal;
    updateEquation();
    requestRender();
  };
  $('sepBtn').onclick = () => {
    state.expand = !state.expand;
    if (state.expand) state.reveal = true;
    updateEquation();
    requestRender();
  };
  $('resetBtn').onclick = () => setNumbers(3, 3);
  buildHub();
  placeBeads();
  renderMath();

  return {
    bounds: sceneBounds,
    surfaces,
    // The whole footprint is the tool's: a tap between the two sets of cubes used to fall through and open the
    // room's menu. The air over it stays the room's, however tall a power stands.
    includes: (ray, x, y) => {
      const b = sceneBounds();
      b.max.z = 0.12;
      return ray.intersectsBox(b) || surfaces.some((surface) => ray.intersectsBox(surface)) || (x !== undefined && !!beadNear(x, y));
    },
    directTap: (x, y) => !!beadNear(x, y),
    prepare() {
      for (const b of Object.values(beads)) ctx.sizeHandle(b, 2 * BEAD_R, 26);
    },
    save: () => ({ ...state }),
    targets: () => ({ power: beads.power.position.clone(), base: beads.base.position.clone(), middle: new V3(3, -3, 0) }),
    leave() {
      drag = null;
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
    project() {
      updateLabelOrient();
      placePins();
    },
    tick(now, dt = 0.016) {
      let settling = false;
      if (!drag)
        for (const axis of ['base', 'power']) {
          const gap = state[axis] - pull[axis];
          if (!gap) continue;
          pull[axis] = Math.abs(gap) < 0.004 ? state[axis] : pull[axis] + gap * (1 - Math.exp(-Math.min(dt, 0.05) * 12));
          placeBeads();
          requestRender(); // the view settles with it
          settling = true;
        }
      if (!activeAnimations.length) return settling;
      activeAnimations = activeAnimations.filter((a) => {
        const t = clamp((now - a.start) / 500, 0, 1);
        positionCubes(a.mesh, a.d, a.prior, a.axis, 1 - Math.pow(1 - t, 3));
        return t < 1;
      });
      return true;
    },
  };
}
