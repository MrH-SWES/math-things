import { UNIT, DISK_DEPTH, DISK_ARC, DISK_RADIUS, WELL_RADIUS, WELL_SEGMENTS } from '../units.js';
// Adapted from apps/ten-frame/index.html @ d93c4eb. Coordinates are local to group.
import * as THREE from 'three';

// The desk holds one five-frame, one ten-frame or two ten-frames, as in the source.
// A ten-frame is two rows of five. Counters already down stay down, filling the
// new frames in order, as long as they all fit. The second counter is teal, the Hundred Chart's chip: silver
// in a silver frame read as an empty seat (Will's app audit, Dec 22).
export const LAYOUTS = [[10, 10], [5], [10]];
const LAYOUT_NAMES = ['two ten-frames', 'one five-frame', 'one ten-frame'];

const CSS = `
.swatch { width: 22px; height: 22px; border-radius: 50%; display: block; }
.swatch.red { background: radial-gradient(circle at 33% 28%, #fff6, #fff0 60%), linear-gradient(135deg, #ff3b30, #dc143c 50%, #8b0000); box-shadow: inset 0 -1px 2px #0005; }
.swatch.teal { background: radial-gradient(circle at 33% 28%, #fff6, #fff0 60%), linear-gradient(135deg, #1fb5aa, #12948b 50%, #0a5f59); box-shadow: inset 0 -1px 2px #0005; }
.counter { min-width: 40px; }
.counter[aria-pressed='true'] { box-shadow: 0 0 0 2px #1d1d1f33, 0 1px 4px #30251b23; }
.record { padding: 3px 12px; border-radius: 16px; background: #f9f9f8db; border: 1px solid #fff9; box-shadow: 0 2px 6px #463f3210, 0 10px 27px #463f320c; backdrop-filter: blur(16px); pointer-events: auto; }
.rec-expr .r { color: #dc143c; }
.rec-expr .b { color: #0d7a72; }
.rec-expr .t { color: #1d1d1f; }
`;

export function mount(ctx) {
  const { group, canvas, on, requestRender } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Counter colour">
<button class="tool counter active" id="redBtn" data-color="red" aria-label="Red counters" title="Red counters" aria-pressed="true"><i class="swatch red"></i></button>
<button class="tool counter" id="tealBtn" data-color="teal" aria-label="Teal counters" title="Teal counters" aria-pressed="false"><i class="swatch teal"></i></button>
</div>
<div class="tools" role="group" aria-label="Frames and record">
<button class="tool" id="framesBtn" aria-label="Frames" title="Frames"><svg width="26" height="20" viewBox="0 0 26 20" aria-hidden="true"><g id="framesGlyph" fill="none" stroke="currentColor" stroke-width="1.5"></g></svg></button>
<button class="tool" id="recordBtn" aria-label="Show the numbers" title="Show the numbers" aria-pressed="false">
<svg width="22" height="22" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 8s2.6-4.6 7-4.6S15 8 15 8s-2.6 4.6-7 4.6S1 8 1 8z"/><circle cx="8" cy="8" r="2.3"/></svg>
</button>
<button class="tool" id="clearBtn" aria-label="Take all the counters off" title="Take all the counters off">
<svg width="22" height="22" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.6 6.2A5.6 5.6 0 1 1 2.4 9.6"/><path d="M2.2 2.6v3.8h3.8"/></svg>
</button>
</div>
</div>
<div class="record" id="record" hidden><div class="rec-expr" id="recExpr">0</div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    CSS,
  );
  const V3 = THREE.Vector3;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── THE MATH ──
  // spots[i] is null, 'red' or 'teal'. Spots run through the frames in order, row by row.
  const state = { layout: 0, color: 'red', record: false, spots: Array(20).fill(null) };
  const capacity = (layout) => LAYOUTS[layout].reduce((a, b) => a + b, 0);
  const counts = () => {
    const red = state.spots.filter((c) => c === 'red').length,
      teal = state.spots.filter((c) => c === 'teal').length;
    return { red, teal, total: red + teal };
  };

  // ── GEOMETRY ──
  const PAD = 0.4, // frame border around the dimples
    GAP = 0.5, // between two frames
    SLAB = DISK_DEPTH + 0.12 * UNIT,
    COLS = 5;
  const PITCH = 2 * WELL_RADIUS + 0.17 * UNIT;
  const frameW = COLS * PITCH + 2 * PAD;
  const frameH = (n) => (n / COLS) * PITCH + 2 * PAD;
  // spot index → local centre. Frame 0 is at the back (top); the next one is nearer the viewer.
  function spotCentres(layout) {
    const out = [];
    let y0 = 0;
    for (const n of LAYOUTS[layout]) {
      for (let k = 0; k < n; k++)
        out.push(new V3(PAD + (k % COLS) * PITCH + PITCH / 2, y0 - PAD - Math.floor(k / COLS) * PITCH - PITCH / 2, 0));
      y0 -= frameH(n) + GAP;
    }
    return out;
  }
  let centres = spotCentres(0);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0xe5e5ea, roughness: 0.62 });
  const dimpleMat = new THREE.MeshStandardMaterial({ color: 0xd1d1d6, roughness: 0.70 });
  const grooveMat = new THREE.MeshStandardMaterial({ color: 0x6c7079, roughness: 0.7 });
  const counterMat = {
    red: new THREE.MeshPhysicalMaterial({ color: 0xdc143c, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.15 }),
    teal: new THREE.MeshPhysicalMaterial({ color: 0x12948b, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.15 }),
  };
  const diskPoints = Array.from({length: DISK_ARC}, (_, i) => {
    const a = 2 * Math.PI * i / DISK_ARC;
    return new THREE.Vector2(DISK_RADIUS * Math.cos(a), DISK_RADIUS * Math.sin(a));
  });
  const coinGeo = new THREE.ExtrudeGeometry(new THREE.Shape(diskPoints), {depth: DISK_DEPTH, bevelEnabled: false});
  function trayOutline(y0, h) {
    const x0 = 0, x1 = frameW, y1 = y0 - h, r = 0.16;
    const s = new THREE.Shape();
    s.moveTo(x0 + r, y1);
    s.lineTo(x1 - r, y1); s.quadraticCurveTo(x1, y1, x1, y1 + r);
    s.lineTo(x1, y0 - r); s.quadraticCurveTo(x1, y0, x1 - r, y0);
    s.lineTo(x0 + r, y0); s.quadraticCurveTo(x0, y0, x0, y0 - r);
    s.lineTo(x0, y1 + r); s.quadraticCurveTo(x0, y1, x0 + r, y1);
    return s;
  }
  const grooveGeo = new THREE.PlaneGeometry(COLS * PITCH, 0.05);
  const frameParts = new THREE.Group();
  group.add(frameParts);
  const coins = new THREE.Group();
  group.add(coins);
  const meshes = Array(20).fill(null);
  const anims = [];

  function buildFrames() {
    for (const m of [...frameParts.children]) {
      frameParts.remove(m);
      if (m.userData.own) m.geometry.dispose();
    }
    let y0 = 0, offset = 0;
    for (const n of LAYOUTS[state.layout]) {
      const h = frameH(n);
      const top = trayOutline(y0, h);
      for (const c of centres.slice(offset, offset + n)) {
        const hole = new THREE.Path();
        hole.absarc(c.x, c.y, WELL_RADIUS, 0, 2 * Math.PI, true);
        top.holes.push(hole);
      }
      const body = new THREE.Mesh(new THREE.ExtrudeGeometry(top,
        {depth: DISK_DEPTH, bevelEnabled: false, curveSegments: WELL_SEGMENTS}), frameMat);
      body.position.z = -DISK_DEPTH;
      const base = new THREE.Mesh(new THREE.ExtrudeGeometry(trayOutline(y0, h),
        {depth: SLAB - DISK_DEPTH, bevelEnabled: false}), dimpleMat);
      base.position.z = -SLAB;
      for (const part of [body, base]) {
        part.userData.own = true;
        part.castShadow = part.receiveShadow = true;
        frameParts.add(part);
      }
      if (n > COLS) {
        const g = new THREE.Mesh(grooveGeo, grooveMat);
        g.position.set(frameW / 2, y0 - PAD - PITCH, 0.003);
        frameParts.add(g);
      }
      y0 -= h + GAP;
      offset += n;
    }
  }

  function makeCoin(i, color) {
    const m = new THREE.Mesh(coinGeo, counterMat[color]);
    m.castShadow = m.receiveShadow = true;
    m.position.set(centres[i].x, centres[i].y, -DISK_DEPTH + 0.002);
    m.userData = { i, color };
    coins.add(m);
    return m;
  }
  const spring = (t) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2); // easeOutBack
  function popIn(m) {
    if (REDUCED) return;
    m.scale.setScalar(0.3);
    anims.push({ m, kind: 'in', t0: performance.now(), dur: 300 });
  }
  function popOut(m) {
    meshes[m.userData.i] === m && (meshes[m.userData.i] = null);
    if (REDUCED) return coins.remove(m);
    anims.push({ m, kind: 'out', t0: performance.now(), dur: 150 });
  }
  function stepAnims(now) {
    if (!anims.length) return false;
    for (let k = anims.length - 1; k >= 0; k--) {
      const a = anims[k],
        t = Math.min(1, Math.max(0, (now - a.t0) / a.dur));
      a.m.scale.setScalar(a.kind === 'in' ? 0.3 + 0.7 * spring(t) : 1 - t);
      if (t >= 1) {
        if (a.kind === 'out') coins.remove(a.m);
        else a.m.scale.setScalar(1);
        anims.splice(k, 1);
      }
    }
    return true;
  }

  // ── MODEL OPERATIONS ──
  const live = ui.getElementById('live');
  function announce() {
    const c = counts();
    live.textContent = c.total
      ? `${c.red} red, ${c.teal} teal, ${c.total} in all`
      : 'No counters';
  }
  function refresh(speak = true) {
    const c = counts();
    const rec = ui.getElementById('recExpr');
    if (c.red && c.teal)
      rec.innerHTML = `<span class="r">${c.red}</span> <span class="op">+</span> <span class="b">${c.teal}</span> <span class="op">=</span> <span class="t">${c.total}</span>`;
    else if (c.red) rec.innerHTML = `<span class="r">${c.total}</span>`;
    else if (c.teal) rec.innerHTML = `<span class="b">${c.total}</span>`;
    else rec.textContent = '0';
    ui.getElementById('record').hidden = !state.record;
    const next = (state.layout + 1) % LAYOUTS.length;
    const fb = ui.getElementById('framesBtn');
    const label = `Frames: ${LAYOUT_NAMES[state.layout]}. Change to ${LAYOUT_NAMES[next]}.`;
    fb.setAttribute('aria-label', label);
    fb.title = label;
    fb.disabled = !LAYOUTS.some((_, i) => i !== state.layout && capacity(i) >= c.total);
    glyph();
    if (speak) announce();
    requestRender();
  }
  function glyph() {
    const frame = (y, rows) =>
      `<rect x="3" y="${y}" width="20" height="${rows * 4}" rx="1"/>` +
      [1, 2, 3, 4].map((i) => `<path d="M${3 + i * 4},${y}v${rows * 4}" stroke-width="0.8"/>`).join('') +
      (rows > 1 ? `<path d="M3,${y + 4}h20" stroke-width="0.8"/>` : '');
    ui.getElementById('framesGlyph').innerHTML =
      state.layout === 0 ? frame(1, 2) + frame(11, 2) : state.layout === 1 ? frame(8, 1) : frame(6, 2);
  }
  // Put one counter on spot i, or take the one there away. Returns what happened.
  function toggleSpot(i) {
    if (i < 0 || i >= capacity(state.layout)) return null;
    if (state.spots[i]) {
      state.spots[i] = null;
      if (meshes[i]) popOut(meshes[i]);
      refresh();
      return 'removed';
    }
    state.spots[i] = state.color;
    meshes[i] = makeCoin(i, state.color);
    popIn(meshes[i]);
    refresh();
    return 'placed';
  }
  function clearAll() {
    state.spots.fill(null);
    meshes.forEach((m) => m && popOut(m));
    refresh();
  }
  // The frames only change to a size that holds every counter already down.
  // Counters keep their colours and order and fill the new frames from the first spot.
  function changeFrames() {
    const kept = state.spots.filter(Boolean);
    for (let k = 1; k < LAYOUTS.length; k++) {
      const next = (state.layout + k) % LAYOUTS.length;
      if (capacity(next) >= kept.length) return setLayout(next, kept);
    }
  }
  function setLayout(layout, kept = state.spots.filter(Boolean)) {
    state.layout = layout;
    centres = spotCentres(layout);
    meshes.forEach((m) => m && coins.remove(m));
    for (const a of anims.splice(0)) coins.remove(a.m);
    meshes.fill(null);
    state.spots.fill(null);
    kept.slice(0, capacity(layout)).forEach((color, i) => {
      state.spots[i] = color;
      meshes[i] = makeCoin(i, color);
    });
    buildFrames();
    refresh();
  }
  function setColor(color) {
    state.color = color;
    for (const b of [ui.getElementById('redBtn'), ui.getElementById('tealBtn')]) {
      b.classList.toggle('active', b.dataset.color === color);
      b.setAttribute('aria-pressed', String(b.dataset.color === color));
    }
  }
  function setRecord(on) {
    state.record = on;
    const b = ui.getElementById('recordBtn');
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
    refresh(false);
  }

  ui.getElementById('redBtn').addEventListener('click', () => setColor('red'));
  ui.getElementById('tealBtn').addEventListener('click', () => setColor('teal'));
  ui.getElementById('framesBtn').addEventListener('click', changeFrames);
  ui.getElementById('recordBtn').addEventListener('click', () => setRecord(!state.record));
  ui.getElementById('clearBtn').addEventListener('click', clearAll);

  // ── TOUCHING THE FRAMES ──
  const caster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new V3(0, 0, 1), 0);
  // The spot under a screen point: the nearest dimple centre within just over a cell.
  function spotAt(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ctx.localRay(caster, ndc);
    const p = caster.ray.intersectPlane(plane, new V3());
    if (!p) return -1;
    let best = -1,
      bestD = Infinity;
    for (let i = 0; i < capacity(state.layout); i++) {
      const dx = Math.abs(p.x - centres[i].x),
        dy = Math.abs(p.y - centres[i].y);
      if (dx > PITCH * 0.52 || dy > PITCH * 0.52) continue;
      const d = dx * dx + dy * dy;
      if (d < bestD) (bestD = d), (best = i);
    }
    return best;
  }
  let down = null;
  on('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, multi: !!down, stroke: null };
  });
  on('pointerup', (e) => {
    const d = down;
    down = null;
    if (!d || d.id !== e.pointerId || d.multi || d.stroke) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8 && performance.now() - d.t < 600) toggleSpot(spotAt(e.clientX, e.clientY));
  });
  on('pointercancel', () => {
    // a second finger took the gesture for the room: put back what the swipe had changed
    for (const [i, was] of down?.stroke?.done ?? []) {
      const now = state.color;
      if (was) state.color = was;
      toggleSpot(i);
      state.color = now;
    }
    down = null;
  });
  // A swipe fills every empty seat it crosses, or clears each full one if it starts on a counter.
  function stroke(e) {
    if (!down || down.id !== e.pointerId || down.multi) return;
    if (!down.stroke) {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) return;
      const first = spotAt(down.x, down.y);
      down.stroke = { fill: first < 0 || !state.spots[first], done: [] };
      over(first);
    }
    over(spotAt(e.clientX, e.clientY));
  }
  const over = (i) => {
    if (i < 0 || !!state.spots[i] === down.stroke.fill) return;
    down.stroke.done.push([i, state.spots[i]]);
    toggleSpot(i);
  };
  on('pointermove', (e) => {
    stroke(e);
    if (e.pointerType === 'mouse') canvas.style.cursor = spotAt(e.clientX, e.clientY) >= 0 ? 'pointer' : 'grab';
  });
  // + puts a counter of the chosen colour on the first empty spot; − takes the last one off.
  on('keydown', (e) => {
    if (e.key === '+' || e.key === '=') {
      const i = state.spots.slice(0, capacity(state.layout)).indexOf(null);
      if (i >= 0) toggleSpot(i);
    } else if (e.key === '-' || e.key === '_') {
      const i = state.spots.map(Boolean).lastIndexOf(true);
      if (i >= 0) toggleSpot(i);
    } else return;
    e.preventDefault();
  });

  buildFrames();
  setColor('red');
  refresh(false);

  return {
    bounds() {
      const rows = LAYOUTS[state.layout].map(frameH);
      const h = rows.reduce((a, b) => a + b, 0) + GAP * (rows.length - 1);
      return new THREE.Box3(new V3(0, -h, -SLAB), new V3(frameW, 0, 0.5));
    },
    directTap: (x, y) => spotAt(x, y) >= 0,
    save: () => ({ layout: state.layout, color: state.color, record: state.record, spots: state.spots.slice(0, capacity(state.layout)), ...counts() }),
    targets: () => Object.fromEntries(centres.map((c, i) => [i, new V3(c.x, c.y, 0)])),
    tick: (now) => stepAnims(now),
    leave() {
      canvas.style.cursor = '';
    },
  };
}
