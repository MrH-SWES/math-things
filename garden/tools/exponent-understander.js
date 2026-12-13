import { INSET as GAP } from '../units.js';
// Adapted from apps/exponent-understander/index.html @ d93c4eb. Coordinates are local to group.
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
<span class="op power-mark" aria-hidden="true">^</span>
<input class="f" id="powerInput" type="text" inputmode="numeric" pattern="[0-9]*" value="3" aria-label="Exponent, 0 through 12" autocomplete="off" spellcheck="false">
</div></div>
<div id="equations" hidden><div id="expoLine" class="equation"><span id="expoEq"></span></div><div id="multLine" class="equation"><span id="multEq"></span></div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    ``,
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
    $('expoEq').textContent = state.expand
      ? expandedExp + ' = ' + comma(b ** n)
      : b + ' ^ ' + n + ' = ' + comma(b ** n);
    $('multEq').textContent = state.expand ? expandedMult + ' = ' + comma(b * n) : b + ' × ' + n + ' = ' + comma(b * n);
    $('expoLine').classList.toggle('expanded', state.expand);
    $('multLine').classList.toggle('expanded', state.expand);
    $('equations').hidden = !state.reveal;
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
  function sceneBounds() {
    const d = dimsOf(state.base, state.power);
    const nearY = -state.base - 4;
    const track = Math.min(60, Math.max(20, Math.ceil(Math.max(d[0], state.power) / 10) * 10 + 10));
    return new THREE.Box3(
      new V3(-1.45, nearY - 1, -TRAY_D),
      new V3(Math.max(d[0], state.power, track) + 0.4, farOffset + d[1] + 0.3, Math.max(d[2], 3) + 0.4),
    );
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
    renderMath();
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
  renderMath();

  return {
    bounds: sceneBounds,
    surfaces,
    includes: (ray) => surfaces.some((surface) => ray.intersectsBox(surface)),
    save: () => ({ ...state }),
    project: updateLabelOrient,
    tick(now) {
      if (!activeAnimations.length) return false;
      activeAnimations = activeAnimations.filter((a) => {
        const t = clamp((now - a.start) / 500, 0, 1);
        positionCubes(a.mesh, a.d, a.prior, a.axis, 1 - Math.pow(1 - t, 3));
        return t < 1;
      });
      return true;
    },
  };
}
