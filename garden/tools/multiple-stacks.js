import { CUBE_EDGE as S, UNIT } from '../units.js';
// Adapted from apps/multiple-stacks/index.html @ d93c4eb. Coordinates are local to group.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mount(ctx) {
  const { group, canvas, camera, on, requestRender, MAX_ANISO } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="View">
<button class="tool active" id="digBtn" aria-label="Numerals on cubes" title="Numerals on cubes" aria-pressed="true">
<span class="digits" aria-hidden="true">123</span>
</button>
<button class="tool" id="resetBtn" aria-label="Clear" title="Clear">
<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
<path d="M4.6 10.4a5.6 5.6 0 1 0 1.7-4.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
<path d="M4.2 2.9v3.8H8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
</button>
</div>
</div>
<div class="dock" id="dock" role="group" aria-label="Factor cubes"></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    ``,
  );
  const V3 = THREE.Vector3;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FONT = 'Lexend, system-ui, sans-serif';
  // ── THE MATH ──
  const COLS = 10,
    ROWS = 5,
    N = COLS * ROWS;
  const cell = 1.8; // leave space in front of a full-sized block for its numeral
  const BACK = 0.12 * cell; // cubes sit toward the back of the cell; the numeral is printed in front
  const MAT_D = 0.14;
  const ZONE = ['#FFFFFF', '#D1D1D6']; // alternating decades, as on the Number Line

  // Factor colors for 2–10, in enamel
  const FACTORS = [
    { f: 2, c: '#D9363E', ink: '#FFFFFF' },
    { f: 3, c: '#2462E0', ink: '#FFFFFF' },
    { f: 4, c: '#F6C915', ink: '#1D1D1F' },
    { f: 5, c: '#177245', ink: '#FFFFFF' },
    { f: 6, c: '#F08A24', ink: '#1D1D1F' },
    { f: 7, c: '#9A4FD0', ink: '#FFFFFF' },
    { f: 8, c: '#8A5329', ink: '#FFFFFF' },
    { f: 9, c: '#7CC444', ink: '#1D1D1F' },
    { f: 10, c: '#2C2C31', ink: '#FFFFFF' },
  ];

  const state = { active: 2, digits: true, stacks: Array.from({ length: N + 1 }, () => []) };

  // cell n → world center of its cube footprint
  const cellX = (n) => (((n - 1) % COLS) + 0.5) * cell;
  const cellY = (n) => (ROWS - 1 - Math.floor((n - 1) / COLS) + 0.5) * cell;

  // ── DOCK ──
  const dock = ui.getElementById('dock');
  dock.innerHTML = FACTORS.map(
    (x) =>
      `<button class="cube-btn" data-f="${x.f}" style="--c:${x.c};--ink:${x.ink}" aria-label="${x.f}" aria-pressed="false">${x.f}</button>`,
  ).join('');
  const live = ui.getElementById('live');
  function setActive(f) {
    state.active = f;
    for (const b of dock.children) {
      const on = +b.dataset.f === f;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on);
    }
    updateHover();
  }
  dock.addEventListener('click', (e) => {
    const b = e.target.closest('.cube-btn');
    if (b) setActive(+b.dataset.f);
  });

  // ── MATERIALS ──
  function makeTex(w, h, draw) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = MAX_ANISO;
    return t;
  }
  const enamelProps = { roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12 };
  const plainMat = {},
    faceMat = {};
  for (const x of FACTORS) {
    plainMat[x.f] = new THREE.MeshPhysicalMaterial({ color: x.c, ...enamelProps });
    const tex = makeTex(256, 256, (g, w, h) => {
      g.fillStyle = x.c;
      g.fillRect(0, 0, w, h);
      g.fillStyle = x.ink;
      g.font = `800 ${x.f === 10 ? 120 : 150}px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(x.f), w / 2, h / 2 + 8);
    });
    faceMat[x.f] = new THREE.MeshPhysicalMaterial({ map: tex, ...enamelProps });
  }
  // RoundedBoxGeometry keeps BoxGeometry's face groups: +x, −x, +y, −y, +z, −z
  const matsFor = (f) =>
    state.digits ? [faceMat[f], faceMat[f], faceMat[f], faceMat[f], plainMat[f], plainMat[f]] : plainMat[f];
  const cubeGeo = new RoundedBoxGeometry(S, S, S, 3, 0.1);

  // ── THE MAT ──
  const PX = 128;
  const matTex = makeTex(COLS * PX, ROWS * PX, (g) => {
    for (let r = 0; r < ROWS; r++) {
      g.fillStyle = ZONE[r % 2];
      g.fillRect(0, r * PX, COLS * PX, PX);
      for (let c = 0; c < COLS; c++) {
        const n = r * COLS + c + 1;
        const x0 = c * PX,
          y0 = r * PX;
        // the cube's footprint, faintly pressed into the mat
        const fx = x0 + (0.5 - S / (2 * cell)) * PX,
          fy = y0 + (0.5 - (BACK + S / 2) / cell) * PX;
        g.fillStyle = 'rgba(0,0,0,0.045)';
        g.beginPath();
        g.roundRect(fx, fy, (S * PX) / cell, (S * PX) / cell, 10);
        g.fill();
        const tens = n % 10 === 0;
        g.fillStyle = tens ? '#1D1D1F' : '#3A3A3F';
        g.font = `${tens ? 800 : 600} ${0.27 * PX}px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(n), x0 + PX / 2, y0 + 0.83 * PX);
      }
    }
    g.fillStyle = 'rgba(0,0,0,0.16)';
    for (let c = 0; c <= COLS; c++)
      g.fillRect(Math.min(c * PX, COLS * PX - 2) - (c && c < COLS ? 1 : 0), 0, 2, ROWS * PX);
    for (let r = 0; r <= ROWS; r++)
      g.fillRect(0, Math.min(r * PX, ROWS * PX - 2) - (r && r < ROWS ? 1 : 0), COLS * PX, 2);
  });
  const matBody = new THREE.Mesh(
    new RoundedBoxGeometry(COLS * cell + 0.3, ROWS * cell + 0.3, MAT_D, 3, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xe5e5ea, roughness: 0.62 }),
  );
  matBody.position.set((COLS * cell) / 2, (ROWS * cell) / 2, -MAT_D / 2);
  matBody.receiveShadow = true;
  matBody.castShadow = true;
  const matTop = new THREE.Mesh(
    new THREE.PlaneGeometry(COLS * cell, ROWS * cell),
    new THREE.MeshStandardMaterial({
      map: matTex,
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
  );
  matTop.position.set((COLS * cell) / 2, (ROWS * cell) / 2, 0.001);
  matTop.receiveShadow = true;
  group.add(matBody, matTop);

  // hover footprint (mouse only)
  const hover = new THREE.Mesh(
    new THREE.PlaneGeometry(cell - 0.04, cell - 0.04),
    new THREE.MeshBasicMaterial({
      color: 0x007aff,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  hover.position.z = 0.004;
  hover.visible = false;
  group.add(hover);

  // ── CUBES ──
  const cubeGroup = new THREE.Group();
  group.add(cubeGroup);
  const restZ = (i) => UNIT * i + 0.5;
  const anims = [];

  function makeCube(f, n) {
    const m = new THREE.Mesh(cubeGeo, matsFor(f));
    m.castShadow = m.receiveShadow = true;
    m.userData = { f, n };
    m.position.set(cellX(n), cellY(n) + BACK, 0);
    return m;
  }

  function addCube(n, f) {
    const stack = state.stacks[n];
    const m = makeCube(f, n);
    const z1 = restZ(stack.length);
    stack.push(m);
    cubeGroup.add(m);
    if (REDUCED) {
      m.position.z = z1;
    } else {
      m.position.z = z1 + 5;
      anims.push({ kind: 'drop', m, z0: z1 + 5, z1, t0: performance.now(), dur: 360 });
    }
    buzz(12);
  }

  function removeCube(n, f) {
    const stack = state.stacks[n];
    const i = stack.findIndex((m) => m.userData.f === f);
    if (i < 0) return;
    const [m] = stack.splice(i, 1);
    m.material = cloneFading(m.material);
    anims.push({ kind: 'lift', m, z0: m.position.z, t0: performance.now(), dur: 380 });
    for (let j = i; j < stack.length; j++) {
      // everything above settles down
      const c = stack[j];
      if (REDUCED) c.position.z = restZ(j);
      else anims.push({ kind: 'settle', m: c, z0: c.position.z, z1: restZ(j), t0: performance.now() + 120, dur: 300 });
    }
    buzz(8);
  }

  // A cube that does not belong: it lands, then is pushed back off the stack
  function rejectCube(n, f) {
    const stack = state.stacks[n];
    const m = makeCube(f, n);
    m.material = cloneFading(m.material);
    const z1 = restZ(stack.length);
    cubeGroup.add(m);
    const side = Math.random() < 0.5 ? -1 : 1;
    if (REDUCED) {
      anims.push({ kind: 'lift', m, z0: z1, t0: performance.now(), dur: 200 });
    } else {
      m.position.z = z1 + 4;
      anims.push({ kind: 'reject', m, z0: z1 + 4, z1, side, t0: performance.now(), dur: 900 });
    }
    buzz([18, 50, 18]);
  }

  function cloneFading(mat) {
    const one = (x) => {
      const c = x.clone();
      c.transparent = true;
      return c;
    };
    return Array.isArray(mat) ? mat.map(one) : one(mat);
  }
  function setOpacity(m, o) {
    (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => (x.opacity = o));
  }
  function disposeFading(m) {
    (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose());
    cubeGroup.remove(m);
  }

  const easeIn = (t) => t * t;
  const easeOut = (t) => 1 - (1 - t) * (1 - t);
  function stepAnims(now) {
    if (!anims.length) return false;
    for (let k = anims.length - 1; k >= 0; k--) {
      const a = anims[k];
      const t = clamp((now - a.t0) / a.dur, 0, 1);
      const m = a.m;
      if (a.kind === 'drop') {
        // fall like something heavy, then a short thud
        const fall = 0.72;
        if (t < fall) {
          m.position.z = a.z0 + (a.z1 - a.z0) * easeIn(t / fall);
          m.scale.set(1, 1, 1);
        } else {
          const u = (t - fall) / (1 - fall),
            sq = Math.sin(u * Math.PI) * 0.09;
          m.scale.set(1 + sq * 0.5, 1 + sq * 0.5, 1 - sq);
          m.position.z = a.z1 - (S * sq) / 2;
        }
        if (t >= 1) {
          m.scale.set(1, 1, 1);
          m.position.z = a.z1;
          anims.splice(k, 1);
        }
      } else if (a.kind === 'settle') {
        if (t <= 0) continue;
        m.position.z = a.z0 + (a.z1 - a.z0) * easeIn(t);
        if (t >= 1) anims.splice(k, 1);
      } else if (a.kind === 'lift') {
        m.position.z = a.z0 + 1.6 * easeOut(t);
        setOpacity(m, 1 - t);
        if (t >= 1) {
          disposeFading(m);
          anims.splice(k, 1);
        }
      } else if (a.kind === 'reject') {
        const fall = 0.3;
        if (t < fall) m.position.z = a.z0 + (a.z1 - a.z0) * easeIn(t / fall);
        else {
          // bounce up and tip off the side
          const u = (t - fall) / (1 - fall);
          m.position.z = a.z1 + Math.sin(u * Math.PI) * 0.9 - u * 0.6;
          m.position.x = cellX(m.userData.n) + a.side * u * 0.9;
          m.rotation.y = a.side * u * 1.6;
          setOpacity(m, u < 0.45 ? 1 : 1 - (u - 0.45) / 0.55);
        }
        if (t >= 1) {
          disposeFading(m);
          anims.splice(k, 1);
        }
      }
    }
    return true;
  }

  function buzz(p) {
    try {
      if (!REDUCED && navigator.vibrate) navigator.vibrate(p);
    } catch (e) {}
  }

  // ── TAPPING THE MAT ──
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function cellAt(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects([matTop, ...cubeGroup.children], false);
    for (const h of hits) {
      if (h.object === matTop) {
        group.worldToLocal(h.point);
        const c = Math.floor(h.point.x / cell),
          rr = ROWS - 1 - Math.floor(h.point.y / cell);
        if (c < 0 || c >= COLS || rr < 0 || rr >= ROWS) return 0;
        return rr * COLS + c + 1;
      }
      if (h.object.material.transparent) continue; // ignore cubes on their way out
      return h.object.userData.n;
    }
    return 0;
  }

  function tapCell(n) {
    if (!n) return;
    const f = state.active;
    const stack = state.stacks[n];
    if (stack.some((m) => m.userData.f === f)) removeCube(n, f);
    else if (n % f === 0) addCube(n, f);
    else rejectCube(n, f);
    announce(n);
    requestRender();
  }
  function announce(n) {
    const fs = state.stacks[n].map((m) => m.userData.f);
    live.textContent = fs.length ? `${n}: ${fs.join(', ')}` : `${n}`;
  }

  let down = null,
    mouse = null;
  on('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, multi: !!down };
  });
  on('pointerup', (e) => {
    if (!down || down.id !== e.pointerId) {
      down = null;
      return;
    }
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (!down.multi && moved < 8 && performance.now() - down.t < 500) tapCell(cellAt(e.clientX, e.clientY));
    down = null;
  });
  on('pointercancel', () => {
    down = null;
  });
  on('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouse = { x: e.clientX, y: e.clientY };
    updateHover();
  });
  on('pointerleave', () => {
    mouse = null;
    updateHover();
  });
  function updateHover() {
    const n = mouse ? cellAt(mouse.x, mouse.y) : 0;
    hover.visible = !!n;
    if (n) hover.position.set(cellX(n), cellY(n), 0.004);
    canvas.style.cursor = n ? 'pointer' : 'grab';
    requestRender();
  }

  // ── HEADER TOOLS ──
  const digBtn = ui.getElementById('digBtn');
  digBtn.addEventListener('click', () => {
    state.digits = !state.digits;
    digBtn.classList.toggle('active', state.digits);
    digBtn.setAttribute('aria-pressed', state.digits);
    ui.host.classList.toggle('plain', !state.digits);
    for (const m of cubeGroup.children)
      if (!m.material.transparent && !(Array.isArray(m.material) && m.material[0].transparent))
        m.material = matsFor(m.userData.f);
    requestRender();
  });
  ui.getElementById('resetBtn').addEventListener('click', () => {
    for (let n = 1; n <= N; n++) {
      state.stacks[n].forEach((m, i) => {
        m.material = cloneFading(m.material);
        anims.push({ kind: 'lift', m, z0: m.position.z, t0: performance.now() + (n % 10) * 18 + i * 30, dur: 380 });
      });
      state.stacks[n] = [];
    }
    for (const a of anims) if (a.kind === 'lift' && a.t0 > performance.now()) a.m.position.z = a.z0;
    requestRender();
  });
  setActive(2);

  return {
    bounds: () =>
      new THREE.Box3(
        new V3(-0.15, -0.15, -MAT_D),
        new V3(COLS * cell + 0.15, ROWS * cell + 0.15, Math.max(1, ...state.stacks.map((a) => a.length))),
      ),
    save: () => ({
      active: state.active,
      digits: state.digits,
      stacks: state.stacks.map((a) => a.map((m) => m.userData.f)),
    }),
    targets: () => Object.fromEntries([6, 7].map((n) => [n, new V3(cellX(n), cellY(n), 0.01)])),
    tick: stepAnims,
    leave() {
      mouse = null;
      updateHover();
    },
  };
}
