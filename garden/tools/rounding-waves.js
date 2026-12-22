// Native Garden rebuild of apps/rounding-waves/index.html. A floor tool:
// catalog row ['rounding-waves', 'Rounding Waves', 0].
// Coordinates are local to ctx.group: x along the track, y away from the viewer, z up.
//
// The teaching move (3.NBT.1, 4.NBT.3, 5.NBT.4): rounding as a ball rolling downhill. A brushed-metal
// track is shaped like a wave: its valleys sit on the multiples of the place you round to and its peaks
// halfway between. Type a number; a bead with the number on it hovers over its spot on the track. Drop it
// and it lands on the slope and rolls into the nearest valley, which is the rounded number. A number
// exactly halfway lands balanced on the peak, and a breeze pushes it forward, as the original's does:
// halfway rounds up. The track always shows one whole interval, from the valley below the number to
// the one above, with half a wave on each side.
import * as THREE from 'three';
import { V3, buzz, reduced, phys, steel, darkSteel, matte, mesh, box, decal, relabel, textTexture, pointer, RECORD_CSS, button, glyph, FONT } from '../kit.js';

export const PLACES = [
  { v: 1000, word: 'Thousands', color: '#4CBB17' },
  { v: 100, word: 'Hundreds', color: '#FFD700' },
  { v: 10, word: 'Tens', color: '#4169E1' },
  { v: 1, word: 'Ones', color: '#DC143C' },
  { v: 0.1, word: 'Tenths', color: '#64D2FF' },
  { v: 0.01, word: 'Hundredths', color: '#FF9F0A' },
];
// The original's palette gives tenths violet and thousandths light blue; the Garden's place-value
// palette (place-value.js) gives tenths light blue, so the track follows the room.
const P = 6; // one interval along the track, in units
const A = 1.1; // the wave's height, valley to peak
const W = 1.3; // the track's width
const LIFT = 0.45; // the track's valleys stand this high off the floor
const R_BALL = 0.32;

export function info(n, p) {
  const lower = Math.floor(n / p + 1e-9) * p;
  const frac = Math.max(0, Math.min(1, (n - lower) / p));
  return { lower: fix(lower, p), upper: fix(lower + p, p), frac };
}
const decimals = (p) => (p >= 1 ? 0 : Math.round(-Math.log10(p)));
export const fix = (v, p) => +v.toFixed(decimals(p));
export const fmt = (v, p) => (p >= 1 ? Math.round(v).toLocaleString('en-US') : v.toFixed(decimals(p)));
export function rounded(n, p) {
  const r = info(n, p);
  if (Math.abs(r.frac) < 0.0005) return r.lower;
  if (Math.abs(r.frac - 1) < 0.0005) return r.upper;
  return r.frac >= 0.5 - 1e-9 ? r.upper : r.lower;
}
// the track's height at x (x = 0 the lower valley, x = P the upper)
export const height = (x) => LIFT + (A * (1 - Math.cos((2 * Math.PI * x) / P))) / 2;
export const slope = (x) => ((A * Math.PI) / P) * Math.sin((2 * Math.PI * x) / P);

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const swatch = (c) => `<svg viewBox="0 0 30 16" width="30" height="16" aria-hidden="true" style="stroke:${c};stroke-width:2.2;fill:none"><path d="M1 13 Q8 13 15 3 Q22 13 29 13"/></svg>`;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Round to the nearest">
${PLACES.map((p, i) => button('pv' + i, 'Round to the nearest ' + p.word.replace(/s$/, '').toLowerCase(), `<span class="rw-tab">${swatch(p.color)}<span>${p.word}</span></span>`, i === 2)).join('\n')}
</div>
<div class="tools" role="group" aria-label="Ball">
${button('dropBtn', 'Drop the ball', glyph('↓'))}
</div>
</div>
<div class="typer rw-typer"><input id="num" inputmode="decimal" autocomplete="off" placeholder="Type a number" aria-label="Type a number, then drop the ball"></div>
<div class="record kit" id="record"><div class="rec" id="rec"></div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS +
      `.rw-tab { display: inline-flex; flex-direction: column; align-items: center; gap: 1px; font: 700 9.5px/1 ${FONT}; }
.rw-typer input { font: 800 22px ${FONT}; width: 7.5em; padding: 8px 12px; border-radius: 14px; border: 1px solid #0001; background: #fffd; text-align: center; color: #1d1d1f; }
.record.kit .rec .sub { font-weight: 600; font-size: 0.6em; color: #86868b; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');

  const state = { n: null, pv: 2, phase: 'none', x: 0, result: null, breeze: false };

  // ── THE TRACK ── a wave of brushed metal on two legs, lower valley at x = 0, upper at x = P
  const metal = steel();
  const legMat = darkSteel();
  const trackGroup = new THREE.Group();
  group.add(trackGroup);
  const X0 = -P / 2,
    X1 = (3 * P) / 2;
  function buildTrack(color) {
    trackGroup.clear();
    const seg = 160;
    const pos = [],
      idx = [];
    const T = 0.08;
    for (let i = 0; i <= seg; i++) {
      const x = X0 + ((X1 - X0) * i) / seg,
        z = height(x);
      // a ribbon: top surface and underside, with the sides closed
      pos.push(x, -W / 2, z, x, W / 2, z, x, -W / 2, z - T, x, W / 2, z - T);
      if (i) {
        const a = (i - 1) * 4,
          b = i * 4;
        idx.push(a, b, a + 1, b, b + 1, a + 1); // top
        idx.push(a + 2, a + 3, b + 2, b + 2, a + 3, b + 3); // bottom
        idx.push(a, a + 2, b, b, a + 2, b + 2); // front
        idx.push(a + 1, b + 1, a + 3, b + 1, b + 3, a + 3); // back
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const ribbon = mesh(geo, metal);
    trackGroup.add(ribbon);
    // a coloured stripe down the middle in the place's colour
    const sp = [],
      si = [];
    for (let i = 0; i <= seg; i++) {
      const x = X0 + ((X1 - X0) * i) / seg,
        z = height(x) + 0.004;
      sp.push(x, -0.09, z, x, 0.09, z);
      if (i) si.push((i - 1) * 2, i * 2, (i - 1) * 2 + 1, i * 2, i * 2 + 1, (i - 1) * 2 + 1);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    sg.setIndex(si);
    sg.computeVertexNormals();
    trackGroup.add(mesh(sg, phys(color, { roughness: 0.35, clearcoat: 0.8 }), false));
    // legs under each peak and a base plate
    for (const x of [X0, P / 2, X1]) {
      const h = height(x) - 0.08;
      const leg = mesh(box(0.14, W * 0.7, h, 0.03), legMat);
      leg.position.set(x, 0, h / 2);
      trackGroup.add(leg);
    }
    const base = mesh(box(X1 - X0 + 0.4, W + 0.3, 0.06, 0.03), matte(0xe5e5ea), false);
    base.position.set(P / 2, 0, 0.03);
    trackGroup.add(base);
  }

  // Number plates at each valley (the rounding targets) and a smaller one at the peak (halfway).
  const marks = new THREE.Group();
  group.add(marks);
  function drawMarks() {
    marks.clear();
    if (state.n === null) return;
    const p = PLACES[state.pv].v;
    const r = info(state.n, p);
    const plate = (x, text, big) => {
      const w = big ? 1.5 : 1.1,
        h = big ? 0.42 : 0.3;
      const t = decal(text, big ? '#1d1d1f' : '#86868b', w, h, { weight: big ? 800 : 600 });
      t.position.set(x, -W / 2 - (big ? 0.42 : 0.3), 0.065);
      marks.add(t);
      const tick = mesh(box(0.04, 0.16, 0.02, 0.005), big ? legMat : matte(0xb8b8bd), false);
      tick.position.set(x, -W / 2 - 0.1, 0.07);
      marks.add(tick);
    };
    plate(0, fmt(r.lower, p), true);
    plate(P, fmt(r.upper, p), true);
    plate(P / 2, fmt(r.lower + p / 2, p / 10), false);
    if (r.lower - p >= 0) plate(-P / 2, fmt(r.lower - p / 2, p / 10), false);
    plate((3 * P) / 2, fmt(r.upper + p / 2, p / 10), false);
  }

  // ── THE BALL ── a brushed aluminium bead carrying its number
  const ball = new THREE.Group();
  const bead = mesh(new THREE.SphereGeometry(R_BALL, 40, 24), phys(0xd6d7da, { metalness: 0.85, roughness: 0.28 }));
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture(' ', '#1d1d1f', { w: 256, h: 96 }), transparent: true, depthTest: false }));
  tag.scale.set(1.3, 0.48, 1);
  tag.position.z = R_BALL + 0.38;
  tag.renderOrder = 10;
  ball.add(bead, tag);
  ball.visible = false;
  bead.userData.pick = { ball: true };
  group.add(ball);
  const gust = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const g = mesh(box(0.7, 0.03, 0.03, 0.01), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.8 }), false);
    g.position.set(-0.4 - i * 0.25, (i - 1.5) * 0.18, 0.1 + (i % 2) * 0.12);
    gust.add(g);
  }
  gust.visible = false;
  ball.add(gust);

  const hoverZ = height(P / 2) + 1.4;
  function placeBall() {
    if (state.phase === 'none') return (ball.visible = false);
    ball.visible = true;
    const x = state.x;
    if (state.phase === 'hover') ball.position.set(x, 0, hoverZ);
    else if (state.phase === 'fall') ball.position.set(x, 0, state.z);
    else {
      // on the track: the bead touches the surface along its normal
      const s = slope(x),
        nlen = Math.hypot(1, s);
      ball.position.set(x - (s / nlen) * R_BALL, 0, height(x) + R_BALL / nlen);
    }
    gust.visible = state.breeze && state.phase === 'roll';
  }
  function setTag(text) {
    tag.material.map = textTexture(text, '#1d1d1f', { w: 320, h: 120, weight: 800, bg: null });
    tag.material.needsUpdate = true;
  }

  // ── MOTION ──
  let motion = null; // { kind, t0, ... }
  function drop() {
    if (state.n === null || state.phase !== 'hover') return false;
    const p = PLACES[state.pv].v;
    const r = info(state.n, p);
    const target = rounded(state.n, p);
    if (Math.abs(r.frac) < 0.0005 || Math.abs(r.frac - 1) < 0.0005) {
      state.x = Math.abs(r.frac) < 0.0005 ? 0 : P;
      state.phase = 'settled';
      state.result = { to: target, note: 'Already resting in the valley.' };
      placeBall();
      changed();
      return true;
    }
    state.breeze = Math.abs(r.frac * 10 - 5) < 0.15;
    state.target = target === r.upper ? P : 0;
    state.result = null;
    buzz(6);
    if (reduced()) return finish(), true;
    motion = { kind: 'fall', t0: performance.now(), z0: hoverZ, z1: height(state.x) + R_BALL };
    state.phase = 'fall';
    state.z = hoverZ;
    placeBall();
    changed(false);
    return true;
  }
  function finish() {
    motion = null;
    state.x = state.target;
    state.phase = 'settled';
    const p = PLACES[state.pv].v;
    state.result = { to: rounded(state.n, p), note: state.breeze ? 'Pushed forward by the breeze.' : 'Fell to the closest valley.' };
    state.breeze = false;
    setTag(fmt(state.result.to, p));
    placeBall();
    buzz([6, 40, 10]);
    changed();
  }
  function tick(now) {
    if (!motion) return false;
    const t = now - motion.t0;
    if (motion.kind === 'fall') {
      const k = Math.min(1, t / 700);
      state.z = motion.z0 + (motion.z1 - motion.z0) * k * k;
      if (k >= 1) motion = { kind: 'roll', t0: now, x0: state.x }, (state.phase = 'roll');
    } else {
      const k = Math.min(1, t / 1900);
      const e = k * k * k * (k * (k * 6 - 15) + 10);
      state.x = motion.x0 + (state.target - motion.x0) * e;
      if (k >= 1) return finish(), true;
    }
    placeBall();
    requestRender();
    return true;
  }

  // ── INPUT ──
  function setNumber(raw) {
    const s = String(raw).trim().replace(/,/g, '');
    const v = parseFloat(s);
    motion = null;
    state.result = null;
    if (!s || isNaN(v) || v < 0 || v > 99999) {
      state.n = null;
      state.phase = 'none';
    } else {
      state.n = v;
      state.phase = 'hover';
      const p = PLACES[state.pv].v;
      state.x = info(v, p).frac * P;
      setTag(s.replace(/^0+(?=\d)/, ''));
    }
    drawMarks();
    placeBall();
    changed();
  }
  function choose(i) {
    if (state.phase === 'fall' || state.phase === 'roll') return;
    state.pv = i;
    buildTrack(PLACES[i].color);
    PLACES.forEach((_, k) => $('pv' + k).setAttribute('aria-pressed', String(k === i)));
    if (state.n !== null) {
      state.phase = 'hover';
      state.result = null;
      state.x = info(state.n, PLACES[i].v).frac * P;
      setTag(String(state.n));
    }
    drawMarks();
    placeBall();
    changed(false);
    live.textContent = 'Round to the nearest ' + PLACES[i].word.replace(/s$/, '').toLowerCase() + '.';
  }
  function changed(speak = true) {
    const p = PLACES[state.pv].v;
    const r = state.result;
    $('rec').innerHTML =
      state.n === null
        ? '<span class="sub">Type a number</span>'
        : r
          ? `<span style="color:#86868b">${state.n}</span><span style="color:${PLACES[state.pv].color}">→</span><span class="ok">${fmt(r.to, p)}</span><span class="sub">${r.note}</span>`
          : `<span>${state.n}</span><span class="sub">between ${fmt(info(state.n, p).lower, p)} and ${fmt(info(state.n, p).upper, p)}</span>`;
    $('dropBtn').disabled = state.phase !== 'hover';
    requestRender();
    if (speak && r) live.textContent = `${state.n} rounds to ${fmt(r.to, p)}. ${r.note}`;
  }
  PLACES.forEach((_, i) => ($('pv' + i).onclick = () => choose(i)));
  $('dropBtn').onclick = () => drop();
  const num = $('num');
  num.addEventListener('input', () => setNumber(num.value));
  num.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') drop();
  });

  const ptr = pointer(ctx);
  on('pointerup', (e) => {
    if (state.phase === 'hover' && ptr.pick(e.clientX, e.clientY, [bead])) drop();
  });
  on('keydown', (e) => {
    if (e.target?.tagName === 'INPUT') return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') drop();
    else if (e.key === 'ArrowLeft' && state.pv > 0) choose(state.pv - 1);
    else if (e.key === 'ArrowRight' && state.pv < PLACES.length - 1) choose(state.pv + 1);
    else return;
    e.preventDefault();
  });

  buildTrack(PLACES[state.pv].color);
  changed(false);

  return {
    bounds: () => new THREE.Box3(new V3(X0 - 0.2, -W / 2 - 0.75, 0), new V3(X1 + 0.2, W / 2 + 0.2, hoverZ + R_BALL + 0.9)),
    focusElevation: 0.25,
    faceForward: true,
    // The halfway peak is the track's middle: symmetric, so it stacks there.
    pivot: () => new V3(P / 2, 0, 0),
    directTap: (x, y) => !!ptr.pick(x, y, [bead]),
    save: () => ({
      n: state.n,
      place: PLACES[state.pv].v,
      phase: state.phase,
      x: state.x,
      result: state.result && state.result.to,
      note: state.result && state.result.note,
    }),
    targets: () => ({ ball: ball.position.clone(), lower: new V3(0, 0, height(0)), upper: new V3(P, 0, height(P)), peak: new V3(P / 2, 0, height(P / 2)) }),
    tick,
    setNumber,
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
