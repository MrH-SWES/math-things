// Garden candidate. Native 3D rebuild of apps/plates-and-bags/index.html @ d93c4eb.
// Coordinates are local to ctx.group: x across, y away from the viewer, z up. One counter is one unit.
//
// The teaching move: the same N counters, two meanings of division.
//   Plates fix the number of groups. All D plates are set out at once with open dishes;
//   the counters are dealt round by round and the plates fill evenly.
//   Bags fix how many go in each. The bags come already packed, D counters sealed in each,
//   and the tray shows the total as N empty spots. A bag goes onto the tray whole, so the
//   tray fills D at a time; a bag that would overflow it says "uh uh". The question is how
//   many bags it took. Nothing is ever dealt one counter at a time here: that is the plates.
// Teal is the number of groups, orange is how many in each, on the objects and in the record.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CUBE_EDGE } from '../units.js';

const PRESETS = [
  [12, 3],
  [15, 5],
  [18, 3],
  [20, 4],
  [24, 6],
  [16, 2],
  [21, 7],
  [14, 3],
  [30, 5],
  [27, 9],
];
const TEAL = 0x0e8c80,
  ORANGE = 0xe8641e,
  RED = 0xdc143c;
const CH = 0.22; // counter thickness
const CR = CUBE_EDGE / 2; // same inset as the other one-unit pieces
const TRAY_Y = -0.3; // back edge of the counter tray; containers stand behind it
const WORK_Y = 0.7; // front edge of the containers

export function mount(ctx) {
  const { group, on, requestRender, MAX_ANISO } = ctx;
  const V3 = THREE.Vector3;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const buzz = (n) => {
    try {
      if (!reduced() && navigator.vibrate) navigator.vibrate(n);
    } catch (_) {}
  };

  // ── CONTROLS ──
  const plateIcon =
    '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="13" rx="10" ry="6.5"/><ellipse cx="12" cy="12.6" rx="5" ry="3"/></svg>';
  const bagIcon =
    '<svg viewBox="0 0 24 24"><path d="M5.5 9h13l1.5 10.5a1.6 1.6 0 0 1-1.6 1.8H5.6A1.6 1.6 0 0 1 4 19.5z"/><path d="M9 9V7a3 3 0 0 1 6 0v2"/></svg>';
  const up = '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
    dn = '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Meaning">
<button class="tool" id="bP" aria-pressed="true" aria-label="Share onto plates" title="Share onto plates">${plateIcon}</button>
<button class="tool" id="bB" aria-pressed="false" aria-label="Add whole bags" title="Add whole bags">${bagIcon}</button>
</div>
<div class="tools" role="group" aria-label="Steps">
<button class="tool" id="bU" aria-label="Undo" title="Undo"><svg viewBox="0 0 24 24"><path d="M8.5 6L4 10.5 8.5 15"/><path d="M4 10.5h10.5a5 5 0 0 1 0 10H11"/></svg></button>
<button class="tool" id="bPl" aria-pressed="false" aria-label="Act it out" title="Act it out"><svg viewBox="0 0 24 24" id="plI"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg></button>
<button class="tool" id="bR" aria-label="Start over" title="Start over"><svg viewBox="0 0 24 24"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M18 2.5v4.6h-4.6"/></svg></button>
</div>
<div class="tools" role="group" aria-label="View">
<button class="tool" id="bRec" aria-pressed="true" aria-label="Number record" title="Number record"><span class="digits" aria-hidden="true">123</span></button>
<button class="tool" id="bC" aria-pressed="false" aria-label="Compare both pictures" title="Compare both pictures" disabled><svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="7.5" height="15" rx="2"/><rect x="13.5" y="4.5" width="7.5" height="15" rx="2"/></svg></button>
<button class="tool" id="bN" aria-label="Next problem" title="Next problem"><svg viewBox="0 0 24 24"><path d="M4.5 12h14.5"/><path d="M13.5 6.5L19 12l-5.5 5.5"/></svg></button>
</div>
</div>
<div class="record pb" id="record">
<div class="pb-eq" id="eqOne">
<div class="num"><button class="st" data-k="N" data-d="1" aria-label="Bigger total">${up}</button><span id="vN">12</span><button class="st" data-k="N" data-d="-1" aria-label="Smaller total">${dn}</button></div>
<span class="op">÷</span>
<div class="num"><button class="st" data-k="D" data-d="1" aria-label="Bigger divisor">${up}</button><span id="vD">3</span><button class="st" data-k="D" data-d="-1" aria-label="Smaller divisor">${dn}</button></div>
<span class="op">=</span>
<div class="ans" id="ans"><span id="vQ">?</span><small id="vR"></small></div>
</div>
<div class="pb-cmp" id="eqTwo" hidden>
<div class="pb-row"><span class="pi">${plateIcon}</span><span id="eP"></span></div>
<div class="pb-row"><span class="pi">${bagIcon}</span><span id="eB"></span></div>
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    `.tools svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.digits { font-weight: 800; font-size: 12px; }
#bC:not(:disabled) { color: #e8641e; }
.record.pb { display: flex; justify-content: center; transition: opacity 0.25s; }
.record.pb.off { opacity: 0; pointer-events: none; }
.pb-eq, .pb-row { display: flex; align-items: center; white-space: nowrap; font-weight: 900; font-size: clamp(30px, 4vw, 46px); letter-spacing: -0.035em; line-height: 1.05; color: #1d1d1f; }
.pb-cmp { display: flex; gap: 28px; }
.pb-cmp[hidden], .pb-eq[hidden] { display: none; }
.pb-row { font-size: clamp(24px, 3vw, 36px); gap: 8px; }
.pb-row .pi svg { width: 26px; height: 26px; fill: none; stroke: #86868b; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; display: block; }
.op { color: #66666c; font-weight: 600; margin: 0 0.2em; }
.num { display: flex; flex-direction: column; align-items: center; }
.num span { min-width: 1.15em; text-align: center; font-variant-numeric: tabular-nums; transition: color 0.3s; }
.st { width: 44px; min-width: 44px; height: 22px; color: #66666c; border-radius: 6px; padding: 0; }
.st svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
.ans { min-width: 1.5em; padding: 0 0.12em; display: flex; align-items: baseline; justify-content: center; gap: 0.18em; color: #66666c; border-bottom: 0.07em solid currentColor; }
.ans small { font-size: 0.45em; color: #86868b; font-weight: 800; }
.pop { animation: pop 0.3s cubic-bezier(0.34, 1.56, 0.64, 1); }
@keyframes pop { 50% { transform: scale(1.14); } }
.shake { animation: shake 0.4s cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes shake { 25% { translate: -6px 0; } 75% { translate: 6px 0; } }
@media (prefers-reduced-motion: reduce) { .pop, .shake { animation: none; } }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');

  // ── MATERIALS ──
  const enamel = (color) =>
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12 });
  const counterMat = enamel(RED);
  const tealMat = enamel(TEAL);
  const ceramicMat = new THREE.MeshPhysicalMaterial({
    side: THREE.DoubleSide,
    color: 0xfbfaf7,
    roughness: 0.28,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
  });
  const porcelain = new THREE.MeshStandardMaterial({ color: 0xf6f6f5, roughness: 0.53 });
  const satin = new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.62 });
  // The counter tray: brushed light gray, as the original's #ECECEE → #D6D6D9 well.
  const aluminum = new THREE.MeshStandardMaterial({ color: 0xdcdde1, metalness: 0.12, roughness: 0.5 });
  const lidMat = new THREE.MeshPhysicalMaterial({
    color: 0x9fd8d1,
    roughness: 0.18,
    clearcoat: 1,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const texCache = new Map();
  function tex(key, w, h, draw) {
    if (texCache.has(key)) return texCache.get(key);
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    draw(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = MAX_ANISO;
    texCache.set(key, t);
    return t;
  }
  const mesh = (geo, mat, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  };
  // Lathe profiles are drawn as (radius, height) and stood up on Z.
  const lathe = (pts, seg = 48) =>
    new THREE.LatheGeometry(
      pts.map(([r, h]) => new THREE.Vector2(r, h)),
      seg,
    ).rotateX(Math.PI / 2);

  // A counter: a thick enamel disc with a softened edge.
  const counterGeo = lathe([
    [0, 0],
    [CR - 0.05, 0],
    [CR, 0.04],
    [CR, CH - 0.04],
    [CR - 0.05, CH],
    [0, CH],
  ]);
  // A leftover counter wears a dashed aluminum ring, as the dashed outline in the original.
  const dashTex = tex('dash', 128, 4, (g, w, h) => {
    g.fillStyle = '#fff';
    for (let i = 0; i < 14; i++) g.fillRect((i * w) / 14, 0, w / 28, h);
  });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x86868b, roughness: 0.5, alphaMap: dashTex, alphaTest: 0.5 });
  const ringGeo = new THREE.TorusGeometry(CR + 0.025, 0.025, 6, 64);

  // ── THE BASE AND THE TRAY ──
  const base = mesh(new RoundedBoxGeometry(1, 1, 0.14, 3, 0.05), porcelain, false);
  const trayBody = mesh(new RoundedBoxGeometry(1, 1, 0.08, 3, 0.04), aluminum, false);
  // The bags' tray: the total, as N empty spots that whole bags fill.
  const trayB = mesh(new RoundedBoxGeometry(1, 1, 0.08, 3, 0.04), aluminum, false);
  const spotGroup = new THREE.Group();
  group.add(base, trayBody, trayB, spotGroup);

  // ── STATE ──
  // Plates: own[i] is -1 in the tray or a plate number; seq orders counters on a plate.
  // Bags: placed lists the packed bags on the tray, in the order they went on.
  let pi = 0,
    N = 12,
    D = 3,
    SUP = 6, // packed bags on the shelf: always more than fit, so the shelf never gives the answer away
    mode = 'P',
    S = null,
    tickNo = 0,
    ok = { P: false, B: false },
    compare = false,
    auto = null,
    autoAt = 0;
  const freshP = () => ({ own: Array(N).fill(-1), seq: Array.from({ length: N }, (_, i) => i), hist: [] });
  const freshB = () => ({ placed: [], hist: [] });
  const cnt = (st, g) => st.own.reduce((a, o) => a + (o === g ? 1 : 0), 0);
  const members = (st, g) =>
    st.own
      .map((o, i) => (o === g ? i : -1))
      .filter((i) => i >= 0)
      .sort((a, b) => st.seq[a] - st.seq[b]);
  const pileOf = (st) => members(st, -1);
  const fits = () => (S.B.placed.length + 1) * D <= N;
  const nextOnShelf = () => [...Array(SUP).keys()].find((id) => !S.B.placed.includes(id));
  function status(m) {
    if (m === 'P') {
      const st = S.P,
        pile = pileOf(st).length;
      const c = Array.from({ length: D }, (_, g) => cnt(st, g)),
        eq = c.every((x) => x === c[0]);
      return { done: eq && c[0] > 0 && pile < D, q: c[0], r: pile, c };
    }
    const k = S.B.placed.length,
      rem = N - k * D;
    return { done: rem < D && k > 0, q: k, r: rem };
  }

  // ── GEOMETRY OF ONE PROBLEM ──
  let G = null; // sizes for the current N and D
  function sizes() {
    const k = Math.ceil(Math.sqrt(Math.ceil(N / D))); // counters per row on a plate
    const R = k / 2 + 0.62;
    const perRow = D <= 5 ? D : Math.ceil(D / 2);
    // A bag is a sleeve of D wells in a row, one unit apart, so a bag laid on the tray
    // covers exactly D spots. Tray rows are a whole number of bags long.
    const bw = D - 0.08,
      bd = 0.92,
      bh = 0.42;
    const L = D * Math.max(1, Math.floor(10 / D));
    const bRows = Math.ceil(N / L);
    const sPitch = bw + 0.45;
    const sCols = Math.max(1, Math.min(SUP, Math.floor(11.6 / sPitch)));
    const rows = Math.ceil(N / 10);
    return {
      k,
      R,
      perRow,
      pRows: Math.ceil(D / perRow),
      pPitch: 2 * R + 0.5,
      bw,
      bd,
      bh,
      L,
      bRows,
      tBw: L + 0.8,
      tBd: bRows * SPOT_Y + 0.5,
      sPitch,
      sCols,
      sRows: Math.ceil(SUP / sCols),
      sRowPitch: bd + 0.7,
      trayW: 11.2,
      trayD: rows + 0.8,
    };
  }
  const SPOT_Y = 1.5; // row pitch of the spots on the bags' tray
  const plateAt = (g, ox) => {
    const { perRow, pRows, pPitch, R } = G;
    const row = Math.floor(g / perRow),
      col = g % perRow,
      inRow = row === pRows - 1 ? D - row * perRow : perRow;
    return new V3(ox + (col - (inRow - 1) / 2) * pPitch, WORK_Y + R + (pRows - 1 - row) * pPitch, 0);
  };
  // The bags' tray, by its back edge: spots in rows of L, filled left to right, back to front.
  const spotAt = (j, ox, top) => {
    const row = Math.floor(j / G.L),
      col = j % G.L;
    return new V3(ox + col - (G.L - 1) / 2, top - 1.0 - row * SPOT_Y, 0.09);
  };
  const runAt = (b, ox, top) => {
    const s = spotAt(b * D, ox, top);
    return new V3(s.x + (D - 1) / 2, s.y, 0.08);
  };
  // The shelf behind the tray, where the packed bags wait. Each bag keeps its own slot.
  const shelfAt = (id) => {
    const { sCols, sRows, sPitch, sRowPitch, bd } = G;
    const row = Math.floor(id / sCols),
      col = id % sCols,
      inRow = row === sRows - 1 ? SUP - row * sCols : sCols;
    return new V3((col - (inRow - 1) / 2) * sPitch, WORK_Y + 0.4 + bd / 2 + (sRows - 1 - row) * sRowPitch, 0);
  };
  const plateExtent = () => ({ w: G.perRow * G.pPitch, d: WORK_Y + G.pRows * G.pPitch });
  const shelfExtent = () => ({ w: Math.min(SUP, G.sCols) * G.sPitch, d: WORK_Y + 0.4 + G.sRows * G.sRowPitch });
  // Where the bags' tray sits: in front of the shelf when working, beside the plates when comparing.
  const trayTop = () => (compare ? WORK_Y + G.tBd : TRAY_Y);
  const pileAt = (j, ox = 0, front = false) => {
    const r = Math.floor(j / 10),
      c = j % 10;
    if (front) return new V3(ox + (j - 4.5) * 1.0, -1, 0.08);
    return new V3(ox - 5.2 + c + 0.5 + (c >= 5 ? 0.4 : 0), TRAY_Y - 0.4 - r - 0.5, 0.08);
  };

  // ── CONTAINERS ──
  // Plates: a glazed dish with a teal enamel rim (a plate is a group).
  let plates = [];
  // Bags: a packed sleeve, satin with a teal edge and handle, D counters in orange-ringed
  // wells under a frosted lid. Bags are indexed by id; each one carries its own counters.
  let bags = [];
  let spots = [];
  let badges = [];
  function plateMesh() {
    const { R } = G;
    const g = new THREE.Group();
    const dish = mesh(
      lathe([
        [0, 0.05],
        [R - 0.42, 0.05],
        [R - 0.2, 0.09],
        [R - 0.06, 0.2],
        [R + 0.04, 0.22],
        [R + 0.1, 0.14],
        [R - 0.02, 0.0],
      ]),
      ceramicMat,
    );
    const rim = mesh(new THREE.TorusGeometry(R - 0.01, 0.055, 10, 72), tealMat);
    rim.position.z = 0.2;
    // Picking uses a plain disc so a tap anywhere on the plate counts.
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.1, R + 0.1, 0.3, 32).rotateX(Math.PI / 2), hitMat);
    hit.position.z = 0.15;
    g.add(dish, rim, hit);
    g.userData.hit = hit;
    return g;
  }
  function wellsTex() {
    const { bw, bd } = G;
    return tex(`wells${D}`, Math.round(bw * 128), Math.round(bd * 128), (g, w, h) => {
      const u = 128;
      for (let j = 0; j < D; j++) {
        const x = w / 2 + (j - (D - 1) / 2) * u,
          y = h / 2;
        const grad = g.createRadialGradient(x, y + 6, 4, x, y, 0.46 * u);
        grad.addColorStop(0, '#e9e6e0');
        grad.addColorStop(1, '#d4d0c8');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(x, y, 0.46 * u, 0, Math.PI * 2);
        g.fill();
        g.lineWidth = 8;
        g.strokeStyle = '#E8641E';
        g.stroke();
      }
    });
  }
  const bagGeos = new Map();
  function bagGeo() {
    if (bagGeos.has(D)) return bagGeos.get(D);
    const { bw, bd, bh } = G;
    const geo = {
      body: new RoundedBoxGeometry(bw, bd, bh, 3, 0.12),
      edge: new RoundedBoxGeometry(bw + 0.06, bd + 0.06, 0.1, 3, 0.05),
      wells: new THREE.PlaneGeometry(bw - 0.02, bd - 0.02),
      wellsMat: new THREE.MeshStandardMaterial({ map: wellsTex(), roughness: 0.7, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }),
      handle: new THREE.TorusGeometry(Math.min(0.36, bw * 0.28), 0.045, 8, 28, Math.PI),
      lid: new RoundedBoxGeometry(bw + 0.02, bd + 0.02, 0.07, 2, 0.03),
      hit: new THREE.BoxGeometry(bw + 0.2, bd + 0.2, bh + CH + 0.3),
    };
    bagGeos.set(D, geo);
    return geo;
  }
  function bagMesh(id) {
    const { bd, bh } = G;
    const geo = bagGeo();
    const g = new THREE.Group();
    const inner = new THREE.Group(); // shakes as one piece, counters and all
    const body = mesh(geo.body, satin);
    body.position.z = bh / 2;
    const edge = mesh(geo.edge, tealMat);
    edge.position.z = bh - 0.07;
    const wells = new THREE.Mesh(geo.wells, geo.wellsMat);
    wells.position.z = bh + 0.002;
    wells.receiveShadow = true;
    const handle = mesh(geo.handle, tealMat);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, bd / 2 - 0.1, bh + CH + 0.1);
    for (let j = 0; j < D; j++) {
      const c = mesh(counterGeo, counterMat);
      c.position.set(j - (D - 1) / 2, 0, bh);
      inner.add(c);
    }
    const lid = mesh(geo.lid, lidMat, false);
    lid.position.z = bh + CH + 0.06;
    const hit = new THREE.Mesh(geo.hit, hitMat);
    hit.position.z = (bh + CH) / 2;
    inner.add(body, edge, wells, handle, lid);
    g.add(inner, hit);
    g.userData = { id, hit, inner, pos: new V3(), from: new V3(), to: new V3(), t0: 0, dur: 0 };
    return g;
  }
  function travelBag(m, to, instant) {
    const u = m.userData;
    if (u.to.distanceTo(to) < 1e-4 && !instant) return;
    u.from.copy(u.pos);
    u.to.copy(to);
    u.t0 = performance.now();
    u.dur = instant || reduced() ? 0 : Math.min(0.7, 0.32 + 0.035 * u.from.distanceTo(to));
    if (!u.dur) u.pos.copy(to);
    requestRender();
  }
  // A small enamel tag in front of a container: orange for how many in each (plates), teal for which bag.
  const tagGeo = new RoundedBoxGeometry(0.78, 0.56, 0.12, 2, 0.05);
  const tagMats = new Map(),
    orangeMat = enamel(ORANGE);
  function tagMesh(text, color) {
    const css = color === ORANGE ? '#E8641E' : '#0E8C80';
    const face = tex(`tag${css}${text}`, 160, 116, (g, w, h) => {
      g.fillStyle = css;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.font = `800 ${String(text).length > 1 ? 70 : 80}px Lexend, system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(text), w / 2, h / 2 + 5);
    });
    const key = css + text;
    if (!tagMats.has(key)) {
      const side = color === ORANGE ? orangeMat : tealMat;
      const top = new THREE.MeshPhysicalMaterial({ map: face, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.12 });
      tagMats.set(key, [side, side, side, side, top, side]);
    }
    const m = mesh(tagGeo, tagMats.get(key));
    m.rotation.x = 0.5; // tipped toward the viewer
    return m;
  }

  // ── COUNTERS ── each has a current pose and a travel toward its place
  let counters = [];
  const spotGeo = new THREE.TorusGeometry(CR + 0.02, 0.028, 6, 48);
  const spotMat = new THREE.MeshStandardMaterial({ color: 0xa9a9b0, roughness: 0.5 });
  function makeCounter() {
    const m = mesh(counterGeo, counterMat);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.z = 0.01;
    ring.visible = false;
    const g = new THREE.Group();
    g.add(m, ring);
    g.userData = { body: m, ring, to: new V3(), from: new V3(), t0: 0, dur: 0, wig: 0 };
    group.add(g);
    return g;
  }
  function travel(c, to, instant) {
    const u = c.userData;
    if (u.to.distanceTo(to) < 1e-4 && !instant) return;
    u.from.copy(c.position);
    u.to.copy(to);
    u.t0 = performance.now();
    u.dur = instant || reduced() ? 0 : Math.min(0.62, 0.3 + 0.03 * u.from.distanceTo(to));
    if (!u.dur) c.position.copy(to);
  }

  // ── LAYOUT ── every counter's place, and every container, follows the model
  function counterPlaces(st, ox, frontPile) {
    const pos = Array(N);
    const pile = pileOf(st);
    pile.forEach((i, j) => (pos[i] = pileAt(j, ox, frontPile)));
    const per = G.k * G.k;
    for (let g = 0; g < D; g++) {
      const p = plateAt(g, ox),
        ids = members(st, g);
      ids.forEach((i, j) => {
        const layer = Math.floor(j / per),
          jj = j % per,
          n = Math.min(per, ids.length - layer * per);
        const rows = Math.ceil(n / G.k),
          r = Math.floor(jj / G.k),
          c = jj % G.k,
          inRow = Math.min(G.k, n - r * G.k);
        pos[i] = new V3(p.x + (c - (inRow - 1) / 2), p.y - (r - (rows - 1) / 2), 0.05 + layer * CH);
      });
    }
    return pos;
  }
  let extent = { x0: -6, x1: 6, y0: -3, y1: 6 };
  let oxB = 0;
  function layout(instant) {
    const sP = status('P'),
      sB = status('B');
    const pe = plateExtent(),
      se = shelfExtent();
    // Side by side when comparing; otherwise one working mat with its tray in front.
    const oxP = compare ? -(pe.w / 2 + 0.6) : 0;
    oxB = compare ? G.tBw / 2 + 0.6 : 0;
    const showP = compare || mode === 'P',
      showB = compare || mode === 'B';
    const top = trayTop();

    // plates and their counters
    plates.forEach((p, g) => {
      p.position.copy(plateAt(g, oxP));
      p.userData.show = showP ? 1 : 0;
    });
    const placesP = counterPlaces(S.P, oxP, compare);
    counters.forEach((c, i) => {
      c.userData.show = showP ? 1 : 0;
      if (!(drag && drag.i === i && drag.moved)) travel(c, placesP[i], instant);
    });
    // leftovers on the plates side wear the dashed ring once the picture is finished
    counters.forEach((c, i) => (c.userData.ring.visible = sP.done && sP.r > 0 && S.P.own[i] < 0));

    // the bags' tray and its spots
    trayB.visible = showB;
    trayB.scale.set(G.tBw, G.tBd, 1);
    trayB.position.set(oxB, top - G.tBd / 2, 0.04);
    const filled = S.B.placed.length * D;
    spots.forEach((s, j) => {
      s.visible = showB && j >= filled;
      s.position.copy(spotAt(j, oxB, top));
      s.material = sB.done && sB.r > 0 ? ringMat : spotMat; // the spots no bag can fill
    });
    // bags: on the tray in the order they went on, otherwise on their shelf slot
    bags.forEach((m, id) => {
      const b = S.B.placed.indexOf(id);
      m.userData.show = showB && (b >= 0 || !compare) ? 1 : 0;
      if (drag && drag.bag === id && drag.moved) return;
      travelBag(m, b >= 0 ? runAt(b, oxB, top) : shelfAt(id), instant);
    });

    // tags: how many on each plate (orange), how many bags (teal)
    badges.forEach((b) => group.remove(b));
    badges = [];
    if (showP && sP.done)
      plates.forEach((p) => {
        const t = tagMesh(sP.q, ORANGE);
        t.position.set(p.position.x + G.R * 0.72, p.position.y - G.R * 0.72, 0.3);
        badges.push(t);
      });
    if (showB && sB.done)
      S.B.placed.forEach((id, b) => {
        const p = runAt(b, oxB, top),
          t = tagMesh(b + 1, TEAL);
        t.scale.setScalar(0.8);
        t.position.set(p.x + G.bw / 2 - 0.05, p.y - G.bd / 2 + 0.05, G.bh + CH + 0.35);
        badges.push(t);
      });
    badges.forEach((b) => group.add(b));

    // base and trays
    let w, back, front;
    if (compare) {
      w = pe.w + G.tBw + 1.8;
      back = Math.max(pe.d, WORK_Y + G.tBd);
      front = -2;
    } else if (mode === 'P') {
      w = Math.max(G.trayW, pe.w);
      back = pe.d;
      front = TRAY_Y - G.trayD;
    } else {
      w = Math.max(G.tBw, se.w);
      back = se.d;
      front = TRAY_Y - G.tBd;
    }
    extent = { x0: -w / 2 - 0.5, x1: w / 2 + 0.5, y0: front - 0.5, y1: back + 0.4 };
    base.scale.set(extent.x1 - extent.x0, extent.y1 - extent.y0, 1);
    base.position.set((extent.x0 + extent.x1) / 2, (extent.y0 + extent.y1) / 2, -0.07);
    trayBody.visible = !compare && mode === 'P';
    trayBody.scale.set(G.trayW, G.trayD, 1);
    trayBody.position.set(0, TRAY_Y - G.trayD / 2, 0.04);
    requestRender();
  }

  // ── THE RECORD ──
  const GROUPS_CSS = '#0E8C80',
    EACH_CSS = '#E8641E';
  function pop(el, cls = 'pop') {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }
  let overShown = '';
  function update(instant) {
    layout(instant);
    const s = status(mode),
      a = $('ans');
    const was = a.dataset.ok === '1' && a.dataset.m === mode;
    ok[mode] = s.done;
    a.dataset.m = mode;
    a.dataset.ok = s.done ? '1' : '0';
    $('vN').textContent = N;
    $('vD').textContent = D;
    $('vQ').textContent = s.done ? s.q : '?';
    $('vR').textContent = s.done && s.r ? 'R ' + s.r : '';
    a.style.color = s.done ? (mode === 'P' ? EACH_CSS : GROUPS_CSS) : '';
    $('vD').style.color = mode === 'P' ? GROUPS_CSS : EACH_CSS;
    if (s.done && !was && !instant) {
      pop(a);
      buzz([10, 40, 16]);
      live.textContent =
        mode === 'P'
          ? `${N} shared onto ${D} plates: ${s.q} on each plate${s.r ? `, ${s.r} left over` : ''}.`
          : `${s.q} bags of ${D} fill ${s.q * D} of ${N}${s.r ? `; ${s.r} too few for another bag` : ''}.`;
    }
    $('bC').disabled = !(ok.P && ok.B);
    if (compare && !(ok.P && ok.B)) setCompare(false);
    $('bP').setAttribute('aria-pressed', !compare && mode === 'P');
    $('bB').setAttribute('aria-pressed', !compare && mode === 'B');
    $('bC').setAttribute('aria-pressed', compare);
    // Plates that got ahead rock when the tray is empty and the shares are uneven.
    if (mode === 'P' && !compare && !s.done && !pileOf(S.P).length) {
      const mn = Math.min(...s.c),
        key = s.c.join();
      if (key !== overShown) {
        overShown = key;
        plates.forEach((p, g) => {
          if (s.c[g] > mn) p.userData.rock = performance.now();
        });
        requestRender();
      }
    } else overShown = '';
  }
  function setCompare(on) {
    compare = on;
    $('eqOne').hidden = on;
    $('eqTwo').hidden = !on;
    if (on) {
      const q = Math.floor(N / D),
        r = N % D;
      const eq = (dc, qc) =>
        `${N}<span class="op">÷</span><span style="color:${dc}">${D}</span><span class="op">=</span><span style="color:${qc}">${q}</span>${r ? `&nbsp;<small style="font-size:.45em;color:#86868b">R ${r}</small>` : ''}`;
      $('eP').innerHTML = eq(GROUPS_CSS, EACH_CSS);
      $('eB').innerHTML = eq(EACH_CSS, GROUPS_CSS);
    }
  }

  // ── PROBLEMS ──
  function newProblem() {
    stopAuto();
    setCompare(false);
    SUP = Math.floor(N / D) + (D >= 6 ? 1 : 2);
    S = { P: freshP(), B: freshB() };
    tickNo = N;
    ok = { P: false, B: false };
    G = sizes();
    plates.forEach((p) => group.remove(p));
    bags.forEach((b) => group.remove(b));
    spots.forEach((s) => spotGroup.remove(s));
    plates = Array.from({ length: D }, () => {
      const p = plateMesh();
      p.userData.cur = mode === 'P' ? 1 : 0;
      group.add(p);
      return p;
    });
    bags = Array.from({ length: SUP }, (_, id) => {
      const b = bagMesh(id);
      b.userData.cur = mode === 'B' ? 1 : 0;
      group.add(b);
      return b;
    });
    spots = Array.from({ length: N }, () => {
      const s = new THREE.Mesh(spotGeo, spotMat);
      s.receiveShadow = true;
      spotGroup.add(s);
      return s;
    });
    while (counters.length > N) group.remove(counters.pop());
    while (counters.length < N) counters.push(makeCounter());
    update(true);
    counters.forEach((c) => c.position.copy(c.userData.to));
  }
  const snap = (st) => JSON.stringify(mode === 'P' ? { own: st.own, seq: st.seq } : { placed: st.placed });
  function remember() {
    const st = S[mode];
    st.hist.push(snap(st));
    if (st.hist.length > 300) st.hist.shift();
  }
  function put(i, g) {
    S.P.own[i] = g;
    S.P.seq[i] = tickNo++;
  }
  function move(i, g) {
    remember();
    put(i, g);
    buzz(6);
    update();
  }
  // Bags go on and come off whole.
  function addBag(id) {
    if (S.B.placed.includes(id)) return;
    if (!fits()) {
      shake(bags[id]);
      buzz([4, 30, 4]);
      return false;
    }
    remember();
    S.B.placed.push(id);
    buzz(8);
    update();
    return true;
  }
  function takeBag(id) {
    if (!S.B.placed.includes(id)) return;
    remember();
    S.B.placed = S.B.placed.filter((x) => x !== id);
    buzz(6);
    update();
  }
  function shake(obj) {
    if (!obj) return;
    obj.userData.shake = performance.now();
    requestRender();
  }
  // "Uh uh": what cannot go around wiggles in place.
  function wiggle(ids) {
    const now = performance.now();
    ids.forEach((i) => (counters[i].userData.wig = now));
    buzz([4, 30, 4]);
    requestRender();
  }
  function addTo(g) {
    const p = pileOf(S.P);
    if (!p.length) return shake(plates[g]);
    move(p[p.length - 1], g);
  }
  // Tapping the tray is the meaning's own move: plates take one round, one counter each;
  // the bags' tray takes the next packed bag from the shelf. Can't do it whole: "uh uh".
  function trayAction() {
    if (compare) return;
    if (mode === 'B') return addBag(nextOnShelf());
    const p = pileOf(S.P);
    if (!p.length) return;
    if (p.length < D) return wiggle(p);
    remember();
    for (let g = 0; g < D; g++) put(p[p.length - 1 - g], g);
    buzz(8);
    update();
  }

  // ── ACT IT OUT ── plates: one counter at a time, round-robin; bags: one whole bag at a time
  function setPlay(on) {
    $('plI').innerHTML = on
      ? '<rect x="7" y="6" width="10" height="12" rx="1.5" fill="currentColor"/>'
      : '<path d="M8 5l11 7-11 7z" fill="currentColor"/>';
    $('bPl').setAttribute('aria-pressed', on);
  }
  function stopAuto() {
    if (auto) {
      auto = null;
      setPlay(false);
    }
  }
  function step() {
    if (mode === 'B') {
      if (!addBag(nextOnShelf())) stopAuto(); // the bag that won't fit says so, then it stops
      return;
    }
    const st = S.P,
      p = pileOf(st);
    const c = Array.from({ length: D }, (_, g) => cnt(st, g)),
      eq = c.every((x) => x === c[0]);
    if (!p.length || (eq && p.length < D)) return stopAuto();
    move(p[p.length - 1], c.indexOf(Math.min(...c)));
  }

  // ── BUTTONS ──
  $('bPl').onclick = () => {
    if (auto) return stopAuto();
    if (compare) setCompare(false);
    auto = true;
    autoAt = 0;
    setPlay(true);
    requestRender();
  };
  $('bU').onclick = () => {
    stopAuto();
    const st = S[mode],
      h = st.hist.pop();
    if (!h) return;
    Object.assign(st, JSON.parse(h));
    update();
  };
  $('bR').onclick = () => {
    stopAuto();
    S[mode] = mode === 'P' ? freshP() : freshB();
    update();
  };
  $('bN').onclick = () => {
    pi = (pi + 1) % PRESETS.length;
    [N, D] = PRESETS[pi];
    newProblem();
  };
  const setMode = (m) => {
    stopAuto();
    setCompare(false);
    mode = m;
    update();
  };
  $('bP').onclick = () => setMode('P');
  $('bB').onclick = () => setMode('B');
  $('bC').onclick = () => {
    stopAuto();
    setCompare(!compare);
    update();
  };
  $('bRec').onclick = () => {
    const on = $('bRec').getAttribute('aria-pressed') !== 'true';
    $('bRec').setAttribute('aria-pressed', on);
    $('record').classList.toggle('off', !on);
  };
  for (const b of ui.querySelectorAll('.st'))
    b.addEventListener('click', () => {
      const d = +b.dataset.d,
        n0 = N,
        d0 = D;
      if (b.dataset.k === 'N') N = Math.min(40, Math.max(D, N + d));
      else D = Math.min(9, Math.max(2, Math.min(N, D + d)));
      if (N !== n0 || D !== d0) newProblem();
      else pop(b.parentElement.querySelector('span'), 'shake');
    });

  // ── POINTER ── the Garden hands this tool every pointer that starts on it
  const caster = new THREE.Raycaster();
  const ndc = (e) => ({ x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 });
  function at(e, z) {
    ctx.localRay(caster, ndc(e));
    return caster.ray.intersectPlane(new THREE.Plane(new V3(0, 0, 1), -z), new V3());
  }
  const onTrayB = (p) =>
    p && Math.abs(p.x - oxB) < G.tBw / 2 + 0.2 && p.y < trayTop() + 0.2 && p.y > trayTop() - G.tBd - 0.2;
  function pick(e) {
    if (compare) return {};
    ctx.localRay(caster, ndc(e));
    if (mode === 'B') {
      const hit = ctx.hits(caster, bags.map((b) => b.userData.hit))[0];
      if (hit) return { bag: bags.findIndex((b) => b.userData.hit === hit.object) };
      return onTrayB(at(e, 0)) ? { tray: true } : {};
    }
    const hit = ctx.hits(caster, counters.map((c) => c.userData.body))[0];
    if (hit) return { i: counters.findIndex((c) => c.userData.body === hit.object) };
    const box = ctx.hits(caster, plates.map((m) => m.userData.hit))[0];
    if (box) return { g: plates.findIndex((m) => m.userData.hit === box.object) };
    const p = at(e, 0);
    if (p && Math.abs(p.x) < G.trayW / 2 && p.y < TRAY_Y && p.y > TRAY_Y - G.trayD) return { tray: true };
    return {};
  }
  // Where a dragged counter lands: the plate under the finger, else the tray.
  function dropTarget(e) {
    const p = at(e, 0.3);
    if (!p) return -1;
    for (const [g, m] of plates.entries()) {
      const q = m.position;
      if (Math.hypot(p.x - q.x, p.y - q.y) < G.R + 0.25) return g;
    }
    return -1;
  }
  let drag = null;
  on('pointerdown', (e) => {
    stopAuto();
    const hit = pick(e);
    drag = { ...hit, id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false };
  });
  on('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || compare) return;
    if (drag.i === undefined && drag.bag === undefined) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
    drag.moved = true;
    const p = at(e, 0.9);
    if (!p) return;
    if (drag.bag !== undefined) {
      // a bag is carried whole, its counters inside
      const u = bags[drag.bag].userData;
      u.pos.set(p.x, p.y, 0.9);
      u.to.copy(u.pos);
      u.dur = 0;
    } else {
      const c = counters[drag.i];
      c.position.set(p.x, p.y, 0.9);
      c.userData.to.copy(c.position);
      c.userData.dur = 0;
    }
    requestRender();
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (e.type === 'pointercancel') return update();
    if (compare) return;
    if (d.bag !== undefined) {
      const onTray = S.B.placed.includes(d.bag);
      // a tap on a shelf bag puts it on the tray; a tap on a bag already there is a tap on the tray
      if (!d.moved) return onTray ? trayAction() : addBag(d.bag);
      const there = onTrayB(at(e, 0.3));
      if (there && !onTray) {
        if (addBag(d.bag) === false) update(); // won't fit: it shakes and goes back to the shelf
        return;
      }
      if (!there && onTray) return takeBag(d.bag); // dragged off the tray: back to the shelf
      return update();
    }
    if (d.i !== undefined) {
      const o = S.P.own[d.i];
      if (!d.moved) return o >= 0 ? addTo(o) : trayAction(); // a tap on a counter is a tap on what holds it
      const t = dropTarget(e);
      if (t === o) return update();
      return move(d.i, t);
    }
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 8) return;
    if (d.g !== undefined) addTo(d.g);
    else if (d.tray) trayAction();
  };
  on('pointerup', end);
  on('pointercancel', end);
  on('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'p') setMode('P');
    else if (k === 'b') setMode('B');
    else if (k === ' ' || k === 'enter') trayAction();
    else if (k === 'backspace' || (k === 'z' && (e.ctrlKey || e.metaKey))) $('bU').click();
    else return;
    e.preventDefault();
  });

  newProblem();

  // ── MOTION ──
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  function tick(now, dt) {
    let busy = false;
    if (auto) {
      busy = true;
      if (now - autoAt > (reduced() ? 90 : mode === 'B' ? 650 : 300)) {
        autoAt = now;
        step();
      }
    }
    for (const c of counters) {
      const u = c.userData;
      c.visible = u.show !== 0;
      if (u.dur) {
        const t = Math.min(1, (now - u.t0) / (u.dur * 1000));
        const k = ease(t);
        c.position.lerpVectors(u.from, u.to, k);
        c.position.z += Math.sin(Math.PI * t) * Math.min(1.4, 0.25 + 0.12 * u.from.distanceTo(u.to));
        if (t >= 1) {
          u.dur = 0;
          c.position.copy(u.to);
        }
        busy = true;
      }
      if (u.wig) {
        const t = (now - u.wig) / 420;
        u.body.position.x = t < 1 && !reduced() ? Math.sin(t * Math.PI * 5) * 0.09 * (1 - t) : 0;
        if (t >= 1) u.wig = 0;
        busy = true;
      }
    }
    const reveal = (m) => {
      const u = m.userData,
        target = u.show ?? 1;
      u.cur ??= target;
      if (reduced()) u.cur = target;
      else u.cur += (target - u.cur) * (1 - Math.exp(-dt * 12));
      if (Math.abs(target - u.cur) < 0.003) u.cur = target;
      else busy = true;
      m.visible = u.cur > 0.01;
      m.position.z = (u.cur - 1) * 0.9;
      let x = 0,
        rock = 0;
      if (u.shake) {
        const t = (now - u.shake) / 400;
        x = t < 1 && !reduced() ? Math.sin(t * Math.PI * 4) * 0.12 * (1 - t) : 0;
        if (t >= 1) u.shake = 0;
        busy = true;
      }
      if (u.rock) {
        const t = (now - u.rock) / 1000;
        rock = t < 1 && !reduced() ? Math.sin(t * Math.PI * 4) * 0.07 : 0;
        if (t >= 1) u.rock = 0;
        busy = true;
      }
      if (u.inner) {
        // a bag: travel whole, in a low arc, then rise or sink with its reveal
        if (u.dur) {
          const t = Math.min(1, (now - u.t0) / (u.dur * 1000));
          u.pos.lerpVectors(u.from, u.to, ease(t));
          u.pos.z += Math.sin(Math.PI * t) * Math.min(1.6, 0.35 + 0.1 * u.from.distanceTo(u.to));
          if (t >= 1) {
            u.dur = 0;
            u.pos.copy(u.to);
          }
          busy = true;
        }
        m.position.copy(u.pos);
        m.position.z += (u.cur - 1) * 0.9;
        u.inner.position.x = x;
      } else {
        for (const child of m.children) child.position.x = x;
        m.rotation.y = rock;
      }
    };
    plates.forEach(reveal);
    bags.forEach(reveal);
    return busy;
  }

  return {
    bounds: () => new THREE.Box3(new V3(extent.x0, extent.y0, -0.14), new V3(extent.x1, extent.y1, 1.2)),
    unitMeshes: () => counters.map((c) => c.userData.body),
    save: () => ({
      N,
      D,
      mode,
      compare,
      P: { own: [...S.P.own], seq: [...S.P.seq] },
      B: { placed: [...S.B.placed], shelf: SUP },
      done: { P: status('P'), B: status('B') },
    }),
    targets: () => {
      const t = {
        tray: mode === 'B' ? new V3(oxB, trayTop() - G.tBd / 2, 0.1) : new V3(0, TRAY_Y - G.trayD / 2, 0.1),
        // a clear spot on the mat beyond the bags' tray, to drag a bag back to
        off: new V3(extent.x1 - 0.6, trayTop() - G.tBd - 0.4, 0.1),
      };
      plates.forEach((p, g) => (t['plate' + g] = p.position.clone().setZ(0.1)));
      bags.forEach((b, id) => (t['bag' + id] = b.userData.to.clone().setZ(G.bh + CH)));
      counters.forEach((c, i) => (t['counter' + i] = c.position.clone().setZ(c.position.z + CH)));
      return t;
    },
    tick,
    leave() {},
  };
}
