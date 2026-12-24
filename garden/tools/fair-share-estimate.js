import { CUBE_EDGE as CUBE, INSET as G, FLATS_VIEW } from '../units.js';
import { machineParts } from '../focus.js';
import { installPlaceValue, placeInk, explodeAttrs } from '../place-value.js';
// Adapted from apps/fair-share-estimate/index.html @ d93c4eb. Coordinates are local to group.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mount(ctx) {
  const { group, canvas, camera, on, requestRender, MAX_ANISO } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="header-controls">
<div class="tools" role="group" aria-label="Supports">
<button class="tool" id="lock" aria-pressed="true" aria-label="Place lock: biggest place first" title="Place lock"><svg viewBox="0 0 24 24"><rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7a4 4 0 018 0v3.5"/></svg></button>
<button class="tool" id="eye" aria-pressed="true" aria-label="Show the written record" title="Written record"><svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button>
<button class="tool" id="pv" aria-pressed="false" aria-label="Place value colours" title="Place value colours"></button>
</div>
<div class="tools" role="group" aria-label="Steps">
<button class="tool" id="undo" aria-label="Undo" title="Undo"><svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/></svg></button>
<button class="tool" id="reset" aria-label="Start this problem over" title="Start over"><svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
</div>  </div>
</div>
<form class="problem" id="pform" autocomplete="off">
<input id="dividend" class="num-input" type="text" inputmode="numeric" pattern="[0-9]*" value="832" maxlength="4" spellcheck="false" aria-label="Amount to share, 10 through 9999">
<span class="op" aria-hidden="true">÷</span>
<input id="divisor" class="num-input" type="text" inputmode="numeric" pattern="[0-9]*" value="26" maxlength="2" spellcheck="false" aria-label="Number of plates, 2 through 99">
<button type="submit" hidden></button>
</form>
<form class="estimate" id="estimate" autocomplete="off">
<input id="rounds" class="num-input" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" spellcheck="false" aria-label="How many rounds to deal">
<span class="times" aria-hidden="true">× <span id="estD">26</span></span>
<button class="deal" id="dealBtn" type="submit" disabled aria-label="Deal that many rounds"><svg viewBox="0 0 24 24"><path d="M12 3v11M7 9.5l5 5 5-5"/><path d="M4 18.5h16" style="stroke-width:2.6"/></svg></button>
</form>
<div class="record" id="record"></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    `.estimate[hidden] { display: none; }
.estimate #rounds { width: 56px; }
.estimate .times { font: 700 24px 'Lexend', system-ui, sans-serif; color: var(--text-gray); white-space: nowrap; }
.deal {
    width: 50px; height: 46px; border: 0; border-radius: 13px; cursor: pointer; color: #fff;
    background: var(--c, #86868B); display: grid; place-items: center;
    box-shadow: inset 0 -3px 0 rgba(0,0,0,.18), 0 4px 10px rgba(0,0,0,.12);
    transition: opacity .2s, transform .3s var(--spring), background .3s;
}
.deal.dark { color: #3A2E00; }
.deal:active { transform: scale(.93); }
.deal:disabled { opacity: .3; cursor: default; }
.deal svg { width: 26px; height: 26px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.lad { display: grid; justify-content: center; position: relative; }
.lad span { padding: 3px 8px; text-align: center; min-width: 1.3ch; white-space: nowrap; position: relative; z-index: 1; }
/* The place being worked lights up, in the open bin's colour */
.lad .stripe { z-index: 0; padding: 0; border-radius: 0.3em; margin: -0.1em 0; background: color-mix(in srgb, var(--c) 16%, transparent); box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--c) 45%, transparent); transition: opacity .3s; }
.lad .new { animation: rec-pop .5s var(--spring) both; }
/* The flats' yellow, with a fine darker edge so it reads on the white slate */
.lad span[style*="color:#FFD700"] { text-shadow: 0 0 1px #9E7C00, 0 0 1px #9E7C00; }
/* The divisor again, at the door of the tier being worked */
.lad .dvg { color: var(--text-gray); text-align: right; padding-right: 10px; box-shadow: inset -2.5px 0 0 var(--text-main); border-top-right-radius: 10px; }
/* A count lifting off the pieces and flying to the slate */
.chip[style*="color:#FFD700"], .chip[style*="color: rgb(255, 215, 0)"] { text-shadow: 0 0 1px #9E7C00, 0 0 1px #9E7C00; }
.chip { position: fixed; z-index: 40; pointer-events: none; font-family: 'Lexend', system-ui, sans-serif; font-weight: 900; line-height: 1; padding: 0.08em 0.24em; border-radius: 0.24em; background: rgba(255,255,255,.88); box-shadow: 0 4px 14px rgba(0,0,0,.16); }
/* Bring down: the next digit pulses and a dashed arrow runs from it to where it lands */
.lad .hint { animation: rec-hint 1.15s ease-in-out infinite; }
@keyframes rec-hint { 50% { color: var(--c); } }
.lad .arrow { z-index: 2; padding: 0; pointer-events: none; }
.lad .arrow::before { content: ''; position: absolute; left: 50%; top: 0.1em; bottom: 0.62em; border-left: 0.09em dashed var(--c); transform: translateX(-50%); }
.lad .arrow::after { content: ''; position: absolute; left: 50%; bottom: 0.3em; transform: translateX(-50%); border: 0.22em solid transparent; border-top: 0.32em solid var(--c); border-bottom: 0; }
.lad .arrow { animation: rec-arrow 1.15s ease-in-out infinite; }
@keyframes rec-arrow { 0%, 100% { opacity: .45; } 50% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .lad .hint, .lad .arrow { animation: none; } }
@keyframes rec-pop { from { opacity: 0; transform: scale(.55); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .lad .new { animation: none; } }
.lad[data-pv-open] span { text-align: left; }
.lad .dv { color: var(--text-gray); text-align: right; padding-right: 8px; }
.lad .br { border-top: 2.5px solid var(--text-main); }
.lad .brl { border-left: 2.5px solid var(--text-main); border-top-left-radius: 10px; }
.lad .sub { color: var(--text-gray); }
.lad .ul { border-bottom: 2px solid var(--text-light); }
.lad .qd { font-weight: 900; }
.lad .rem { color: var(--text-gray); text-align: left; padding-left: 14px; }
.lad .rem.wait { visibility: hidden; }`,
  );
  on('pointerdown', onPointerDown);
  on('pointermove', onPointerMove);
  on('pointerup', onPointerUp);
  const { bindColorToggle, colorsOn } = installPlaceValue(ui);
  const V3 = THREE.Vector3;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const $ = (id) => ui.getElementById(id);

  // ── LAYOUT ── (screen-aligned: X right, Y up, Z toward the viewer; 1 unit = 1 unit cube's cell)
  // Three glass bins across the top (hundreds, tens, ones, in place order), plates below.
  // Ten rods stacked toward you make a standing flat; ten units stacked make a rod: ancestry shows.
  const PAD = 1,
    BIN_GAP = 3.2,
    PLATE_PAD = 1.2,
    PLATE_GAP = 2.2;
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NAME = [
    ['one', 'ones'],
    ['ten', 'tens'],
    ['hundred', 'hundreds'],
    ['thousand', 'thousands'],
  ];
  const PLACES = [0, 1, 2, 3];

  const S = {
    a: 832,
    d: 26,
    lock: true,
    rec: true,
    mul: [],
    sub: [],
    down: [],
    fly: null,
    bank: [[], [], [], []],
    plates: [],
    hist: [],
  };
  const bankN = (p) => S.bank[p].length;
  const digits = (n) => [n % 10, Math.floor(n / 10) % 10, Math.floor(n / 100) % 10, Math.floor(n / 1000)];
  const topPlace = () => String(S.a).length - 1;
  const freeActive = () => {
    for (let p = 3; p >= 0; p--) if (bankN(p) > 0) return p;
    return -1;
  };
  const freeDone = () => bankN(3) === 0 && bankN(2) === 0 && bankN(1) === 0 && bankN(0) < S.d;
  // With the lock on, the record is a scribe: the student only ever handles the pieces, and each thing they
  // do is written as it happens, the numbers flying to the slate from the pieces they count.
  //   deal a round (divide + multiply) → one plate's count goes on top; what went out goes under the dividend
  //   tap the bin when what is left can't go around → it wiggles "uh uh" (nothing is written)
  //   the regroup puck then calls "pick me"; tapping it breaks what is left into the next place → the line,
  //   what is left (now in the next place's colour), and the next digit floats down beside it
  //   in the ones, nothing is left to regroup: there the "uh uh" writes the line and the remainder
  // A place before the first quotient digit is only broken into the next place (no record).
  // A place before the first quotient digit is only broken into the next place (no record).
  const startedP = (p) => {
    const { q, T } = alg();
    for (let k = T; k >= p; k--) if (q[k] > 0) return true;
    return false;
  };
  const finished = (p) => (startedP(p) ? (p === 0 ? !!S.sub[0] : !!S.down[p]) : bankN(p) === 0);
  const work = () => {
    for (let p = topPlace(); p >= 0; p--) if (!finished(p)) return p;
    return -1;
  };
  function phase() {
    const W = work();
    if (W < 0) return 'done';
    if (!startedP(W)) return 'skip';
    if (bankN(W) >= S.d) return 'deal';
    if (W === 0) return 'sub';
    return 'down';
  }
  const active = () => (S.lock ? work() : freeActive());
  const done = () => (S.lock ? work() < 0 : freeDone());
  const canDeal = (p) => bankN(p) >= S.d && (!S.lock || (p === work() && phase() === 'deal'));
  const canTrade = (p) =>
    p > 0 && (!S.lock ? bankN(p) > 0 : p === work() && ((phase() === 'skip' && bankN(p) > 0) || phase() === 'down'));

  // ── MATERIALS ── Place-value palette (Volume Space): ones red, tens blue, hundreds gold.
  // Pieces keep their unit seams: fusion never erases ancestry.
  const PLACE = [0xdc143c, 0x4169e1, 0xffd700, 0x4cbb17];
  const PLACE_CSS = ['#DC143C', '#4169E1', '#FFD700', '#4CBB17'];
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
  const MAT = PLACE.map(enamelMaterial);
  const metalMat = new THREE.MeshPhysicalMaterial({ color: 0xc4c6cb, metalness: 1, roughness: 0.3, anisotropy: 0.6 });
  const ceramicMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbfaf7,
    roughness: 0.28,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
  });

  // Local origin at a piece's top-left cell corner, so seams fall on whole units
  function pieceGeo(w, h, d = CUBE) {
    return new RoundedBoxGeometry(w - 2 * G, h - 2 * G, d, 3, 0.1).translate(w / 2, -h / 2, d / 2);
  }
  // A flat stands on its edge (Will, Dec 20): one wide, ten tall, ten deep along Z: ten rods stacked toward
  // you, and ten flats side by side are exactly the cube.
  const FLAT_D = 10 - 2 * G;
  // A thousand is a real cube: ten standing flats side by side
  const cubeGeo = new RoundedBoxGeometry(10 - 2 * G, 10 - 2 * G, 10 - 2 * G, 3, 0.12).translate(
    5,
    -5,
    (10 - 2 * G) / 2,
  );
  const GEO = [pieceGeo(1, 1), pieceGeo(1, 10), pieceGeo(1, 10, FLAT_D), cubeGeo];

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

  // ── THE BINS (glass panes, like Division Architect's field) ──
  const glassMat = () =>
    new THREE.MeshPhysicalMaterial({
      color: 0xdceffc,
      roughness: 0.06,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });
  const bins = PLACES.map((p) => {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(new RoundedBoxGeometry(1, 1, 0.12, 2, 0.04), glassMat());
    slab.renderOrder = 1;
    slab.userData = { act: 'deal', p };
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 0.12)),
      new THREE.LineBasicMaterial({ color: 0x5aa9e6, transparent: true, opacity: 0.55, toneMapped: false }),
    );
    edges.renderOrder = 2;
    // A frosted veil in front of a bin the lock has closed
    const veil = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        color: 0xf6f4f0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    veil.position.z = 1.3;
    veil.renderOrder = 6;
    g.add(slab, edges, veil);
    group.add(g);
    return {
      g,
      slab,
      edges,
      veil,
      w: 10,
      h: 10,
      x: 0,
      cur: new V3(),
      to: new V3(),
      sc: new V3(1, 1, 1),
      scTo: new V3(1, 1, 1),
      veilTo: 0,
      shake: -1e9,
    };
  });

  // ── THE TRADE TOKENS (a metal puck under the hundreds and tens bins: one piece becomes ten) ──
  function tradeIcon(p) {
    if (p === 3)
      return makeTex('trade:3', 256, 256, (g) => {
        g.clearRect(0, 0, 256, 256);
        const r = (x, y, w, h, c) => {
          g.fillStyle = c;
          g.beginPath();
          g.roundRect(x, y, w, h, 4);
          g.fill();
        };
        r(34, 80, 70, 70, '#4CBB17');
        g.fillStyle = 'rgba(255,255,255,.35)';
        g.fillRect(34, 80, 70, 10);
        g.strokeStyle = 'rgba(0,0,0,0.45)';
        g.lineWidth = 9;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(112, 115);
        g.lineTo(142, 115);
        g.moveTo(132, 101);
        g.lineTo(146, 115);
        g.lineTo(132, 129);
        g.stroke();
        for (let i = 9; i >= 0; i--) {
          r(156 + i * 4, 76 + i * 4, 52, 52, '#FFD700');
          g.strokeStyle = 'rgba(0,0,0,.25)';
          g.lineWidth = 2;
          g.strokeRect(156 + i * 4, 76 + i * 4, 52, 52);
        }
      });
    return makeTex('trade:' + p, 256, 256, (g) => {
      g.clearRect(0, 0, 256, 256);
      const big = p === 2 ? '#FFD700' : '#4169E1',
        small = p === 2 ? '#4169E1' : '#DC143C';
      const r = (x, y, w, h, c) => {
        g.fillStyle = c;
        g.beginPath();
        g.roundRect(x, y, w, h, 4);
        g.fill();
      };
      if (p === 2) r(34, 80, 70, 70, big);
      else r(60, 62, 16, 106, big);
      g.strokeStyle = 'rgba(0,0,0,0.45)';
      g.lineWidth = 9;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(112, 115);
      g.lineTo(142, 115);
      g.moveTo(132, 101);
      g.lineTo(146, 115);
      g.lineTo(132, 129);
      g.stroke();
      for (let i = 0; i < 10; i++) {
        if (p === 2) r(158 + i * 7.2, 80, 5.6, 70, small);
        else r(176 + (i % 2) * 18, 62 + Math.floor(i / 2) * 22, 15, 17, small);
      }
    });
  }
  const tokens = [null, 1, 2, 3].map((p) => {
    if (p === null) return null;
    const g = new THREE.Group();
    const puck = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.5, 48), metalMat);
    puck.rotation.x = Math.PI / 2;
    puck.castShadow = true;
    puck.userData = { act: 'trade', p };
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(1.5, 48),
      new THREE.MeshBasicMaterial({ map: tradeIcon(p), transparent: true, toneMapped: false, depthWrite: false }),
    );
    face.position.z = 0.27;
    face.renderOrder = 5;
    g.add(puck, face);
    group.add(g);
    return { g, puck, cur: new V3(), to: new V3(), s: 1, sVel: 0, hover: false, shake: -1e9, dim: 0, dimTo: 0 };
  });

  // ── THE PLATES (glazed ceramic, one per person, each with a metal bead on top) ──
  const plateGeo = new RoundedBoxGeometry(1, 1, 0.35, 3, 0.16);
  const beadGeo = new THREE.SphereGeometry(0.5, 32, 20);
  const plates = []; // { g, slab, bead, cur, to, sc, scTo }
  function ensurePlates() {
    while (plates.length < S.d) {
      const g = new THREE.Group();
      const slab = new THREE.Mesh(plateGeo, ceramicMat);
      slab.castShadow = slab.receiveShadow = true;
      slab.position.z = -0.4;
      const bead = new THREE.Mesh(beadGeo, metalMat);
      bead.castShadow = true;
      g.add(slab, bead);
      group.add(g);
      plates.push({
        g,
        slab,
        bead,
        cur: new V3(),
        to: new V3(),
        sc: new V3(1, 1, 1),
        scTo: new V3(1, 1, 1),
        born: performance.now(),
      });
    }
    while (plates.length > S.d) {
      const pl = plates.pop();
      group.remove(pl.g);
    }
  }
  // For a two-digit divisor the plates stand in aluminum racks of ten: 26 plates are 2 racks and 6 loose plates
  const rackGeo = new RoundedBoxGeometry(1, 1, 0.3, 2, 0.02);
  const rackMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f2f4,
    metalness: 0.25,
    roughness: 0.4,
    anisotropy: 0.6,
    clearcoat: 0.4,
    clearcoatRoughness: 0.3,
  });
  const racks = []; // meshes; each glides like its plates, from where it is to .to and .scTo
  function ensureRacks(n) {
    while (racks.length < n) {
      const m = new THREE.Mesh(rackGeo, rackMat);
      m.receiveShadow = true;
      m.castShadow = true;
      m.visible = false;
      m.userData = { to: new V3(), scTo: new V3(1, 1, 1) };
      group.add(m);
      racks.push(m);
    }
  }

  // ── PIECES ── each remembers where it is and where it is going
  const pieces = new Set();
  const easeDeal = (t) => 1 - Math.pow(1 - t, 4);
  function newPiece(p, pos, born) {
    const mesh = new THREE.Mesh(GEO[p], MAT[p]);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.copy(pos);
    group.add(mesh);
    const pc = {
      p,
      mesh,
      cur: pos.clone(),
      from: pos.clone(),
      to: pos.clone(),
      t0: 0,
      delay: 0,
      dur: 1,
      arc: 0,
      born: born ? performance.now() : -1e9,
      dying: -1,
      nextDelay: null,
      binShake: -1,
    };
    pieces.add(pc);
    return pc;
  }
  function killPiece(pc) {
    group.remove(pc.mesh);
    pieces.delete(pc);
  }

  // Slots inside a bin: (x, y) offsets of a piece's top-left corner from the bin's inner top-left
  // Big counts stay countable: pieces always sit in tens (ten rods to a square, ten columns of units
  // to a hundred block, ten standing flats to a square), and the groups wrap into a roughly square bin.
  const perRow = (g) => (g <= 1 ? 1 : g <= 4 ? 2 : Math.ceil(Math.sqrt(g)));
  function binShape(p, n) {
    if (p === 3) {
      const c = n <= 4 ? 2 : 3,
        rows = Math.max(1, Math.ceil(n / c));
      return {
        w: Math.max(10, Math.min(Math.max(n, 1), c) * 11 - 1),
        h: Math.max(10, rows * 11 - 1),
        slot: (k) => [(k % c) * 11, -Math.floor(k / c) * 11, 0],
      };
    }
    // standing flats line up side by side in tens, like rods
    if (p === 1 || p === 2) {
      const groups = Math.max(1, Math.ceil(n / 10)),
        gpr = perRow(groups),
        rows = Math.ceil(groups / gpr);
      return {
        w: Math.max(10, gpr * 11.5 - 1.5),
        h: Math.max(10, rows * 11 - 1),
        slot: (k) => [(Math.floor(k / 10) % gpr) * 11.5 + (k % 10), -Math.floor(Math.floor(k / 10) / gpr) * 11, 0],
      };
    }
    const blocks = Math.max(1, Math.ceil(n / 100)),
      bpr = perRow(blocks),
      rows = Math.ceil(blocks / bpr);
    const cols = Math.max(1, Math.ceil(Math.min(n, 100) / 10));
    const w = blocks > 1 ? bpr * 17 - 1 : Math.max(5, cols * 1.6 - 0.6);
    return {
      w,
      h: Math.max(10, rows * 11 - 1),
      slot: (k) => {
        const b = Math.floor(k / 100),
          j = k % 100;
        return [(b % bpr) * 17 + Math.floor(j / 10) * 1.6, -Math.floor(b / bpr) * 11 - (j % 10), 0];
      },
    };
  }
  // A plate holds standing flats side by side, then rods side by side, then units stacked in tens
  function plateShape(nf, nr, nu, nk = 0) {
    const parts = [];
    if (nk) parts.push({ p: 3, w: nk * 11 - 1 });
    if (nf) parts.push({ p: 2, w: nf });
    if (nr) parts.push({ p: 1, w: nr });
    if (nu) parts.push({ p: 0, w: Math.ceil(nu / 10) * 1.6 - 0.6 });
    let x = 0;
    const off = {};
    parts.forEach((pt, i) => {
      off[pt.p] = x;
      x += pt.w + (i < parts.length - 1 ? 1.4 : 0);
    });
    return { w: x, off };
  }
  const plateSlot = (p, k) =>
    p === 3
      ? [11 * k, 0, 0]
      : p === 2 || p === 1
        ? [k, 0, 0]
          : [Math.floor(k / 10) * 1.6, -(k % 10), 0];

  let bounds = new THREE.Box3();
  function layout() {
    const now = performance.now();
    // Bins, left to right, tops level at y = 0
    let x = 0,
      bankH = 0;
    const shown = (p) => p <= Math.max(2, topPlace()); // the thousands bin only for four-digit amounts
    for (const p of [3, 2, 1, 0]) {
      const b = bins[p];
      b.g.visible = shown(p);
      if (tokens[p]) tokens[p].g.visible = shown(p);
      if (!shown(p)) continue;
      const sh = binShape(p, bankN(p));
      b.w = sh.w;
      b.h = sh.h;
      b.x = x;
      const W = sh.w + 2 * PAD,
        H = sh.h + 2 * PAD;
      b.to.set(x - PAD + W / 2, PAD - H / 2, -0.4);
      b.scTo.set(W, H, 1);
      S.bank[p].forEach((pc, k) => {
        const [sx, sy, sz] = sh.slot(k);
        retarget(pc, new V3(x + sx, sy, sz), now);
      });
      if (tokens[p]) tokens[p].to.set(x - PAD + W / 2, -sh.h - PAD - 2.9, 0.1);
      bankH = Math.max(bankH, sh.h + PAD);
      x += sh.w + 2 * PAD + BIN_GAP;
    }
    const bankW = x - BIN_GAP - 2 * PAD;
    // Plates: same width for all, sized to the fullest plate
    let pw = 10;
    const shapes = S.plates.map((pl) => plateShape(pl[2].length, pl[1].length, pl[0].length, pl[3].length));
    shapes.forEach((s) => {
      pw = Math.max(pw, s.w);
    });
    const pitch = pw + 2 * PLATE_PAD + PLATE_GAP,
      vpitch = 10 + 2 * PLATE_PAD + 4;
    const top0 = -(bankH + 7.4);
    // Where each plate's top-left goes. One-digit divisor: one or two rows, as before.
    // Two-digit divisor: racks of ten (5 across, 2 down), then the loose plates, two groups to a row.
    const spots = [];
    let minX = Infinity,
      maxX = -Infinity,
      minY = 0;
    const rackRects = [];
    if (S.d <= 9) {
      const per = S.d <= 5 ? S.d : Math.ceil(S.d / 2),
        rowW = per * pitch - PLATE_GAP,
        x0 = bankW / 2 - rowW / 2;
      for (let i = 0; i < S.d; i++) spots.push([x0 + (i % per) * pitch, top0 - Math.floor(i / per) * vpitch]);
    } else {
      const R = Math.floor(S.d / 10),
        L = S.d % 10,
        groups = R + (L ? 1 : 0),
        RP = 2.2;
      const gW = 5 * pitch - PLATE_GAP + 2 * RP,
        gH = 2 * vpitch - 4 + 2 * RP,
        GG = 5;
      const gpr = Math.min(2, groups),
        rowW = gpr * gW + (gpr - 1) * GG,
        x0 = bankW / 2 - rowW / 2;
      for (let gi = 0; gi < groups; gi++) {
        const gx = x0 + (gi % gpr) * (gW + GG),
          gy = top0 - Math.floor(gi / gpr) * (gH + GG);
        if (gi < R) rackRects.push([gx, gy, gW, gH]);
        const count = gi < R ? 10 : L;
        for (let j = 0; j < count; j++) spots.push([gx + RP + (j % 5) * pitch, gy - RP - Math.floor(j / 5) * vpitch]);
      }
    }
    ensureRacks(rackRects.length);
    rackRects.forEach(([gx, gy, gW, gH], i) => {
      const { to, scTo } = racks[i].userData;
      to.set(gx + gW / 2, gy - gH / 2, -0.75);
      scTo.set(gW, gH, 1);
      if (!racks[i].visible) {
        racks[i].position.copy(to);
        racks[i].scale.copy(scTo);
      }
    });
    racks.forEach((m, i) => (m.visible = i < rackRects.length));
    for (const [gx, gy, gW, gH] of rackRects) {
      minX = Math.min(minX, gx);
      maxX = Math.max(maxX, gx + gW);
      minY = Math.min(minY, gy - gH);
    }
    for (let i = 0; i < S.d; i++) {
      const [left, top] = spots[i];
      const pl = plates[i],
        W = pw + 2 * PLATE_PAD,
        H = 10 + 2 * PLATE_PAD;
      minX = Math.min(minX, left);
      maxX = Math.max(maxX, left + W);
      minY = Math.min(minY, top - H);
      pl.to.set(left + W / 2, top - H / 2 + PLATE_PAD, 0);
      pl.scTo.set(W, H, 1);
      const sh = shapes[i],
        inner = left + PLATE_PAD + (pw - sh.w) / 2;
      for (const p of [3, 2, 1, 0])
        S.plates[i][p].forEach((pc, k) => {
          const [sx, sy, sz] = plateSlot(p, k);
          retarget(pc, new V3(inner + sh.off[p] + sx, top + sy, sz), now);
        });
    }
    bounds = new THREE.Box3(
      new V3(Math.min(-PAD, minX) - 0.5, minY - 0.5, -0.5),
      new V3(Math.max(bankW + PAD, maxX) + 0.5, PAD + 0.5, S.a >= 100 ? FLAT_D + 0.2 : 1.2),
    );
    lockLook();
    requestRender();
  }
  function retarget(pc, to, now) {
    if (pc.to.distanceToSquared(to) < 1e-6 && pc.nextDelay === null) return;
    const far = pc.cur.distanceTo(to);
    pc.from.copy(pc.cur);
    pc.to.copy(to);
    pc.t0 = now;
    pc.delay = pc.nextDelay ?? 0;
    pc.nextDelay = null;
    pc.dur = REDUCED ? 1 : clamp(260 + far * 16, 300, 720);
    pc.arc = REDUCED ? 0 : Math.min(3.2, far * 0.12);
    if (REDUCED) {
      pc.cur.copy(to);
      pc.from.copy(to);
    }
  }
  // The lock: the open bin's edge takes its place colour; closed bins frost over
  function lockLook() {
    const P = active(),
      fin = done();
    for (const p of PLACES) {
      const ph = phase(),
        b = bins[p],
        next = ph === 'down' && p === P - 1,
        open = S.lock && !fin && ((p === P && ph !== 'down') || next),
        closed = S.lock && (fin || (p !== P && !next));
      b.edges.material.color.set(open ? PLACE[p] : 0x5aa9e6);
      b.edges.material.opacity = open ? 1 : 0.55;
      b.veilTo = closed ? 0.62 : 0;
      if (tokens[p]) tokens[p].dimTo = canTrade(p) ? 0 : 1;
    }
    $('undo').disabled = !S.hist.length;
    $('reset').disabled = !S.hist.length;
    drawEstimate();
  }

  // ── ACTIONS ──
  const live = $('live');
  const say = (t) => {
    live.textContent = t;
  };
  function vibrate(p) {
    if (!('vibrate' in navigator) || REDUCED) return;
    try {
      navigator.vibrate(p);
    } catch (_) {
      /* ignore */
    }
  }
  const snap = () =>
    S.hist.push({
      b: S.bank.map((l) => l.length),
      pl: S.plates.map((pl) => pl.map((l) => l.length)),
      mul: S.mul.slice(),
      sub: S.sub.slice(),
      down: S.down.slice(),
    });

  // Deal one or more rounds: each round puts one piece on every plate. Too many rounds: the bin refuses.
  function deal(p, rounds = 1) {
    // Under the lock, a tap on the open bin once what is left can't go around is the "uh uh": it writes the subtraction.
    // Once that is written, a tap on the next bin brings its digit down (as the trade puck does).
    if (S.lock && p === work() && (phase() === 'sub' || phase() === 'down')) {
      remainder();
      return false;
    }
    if (!canDeal(p) || rounds * S.d > bankN(p)) {
      bins[p].shake = performance.now();
      vibrate([8, 40, 8]);
      requestRender();
      return false;
    }
    snap();
    const take = S.bank[p].splice(-rounds * S.d, rounds * S.d),
      gap = Math.min(90, 1300 / take.length);
    take.forEach((pc, i) => {
      pc.nextDelay = i * gap;
      S.plates[i % S.d][p].push(pc);
    });
    if (S.lock) {
      S.mul[p] = true;
      S.fly = { kind: 'deal', p };
    }
    vibrate(14);
    say(rounds === 1 ? `Each plate gets one ${NAME[p][0]}.` : `Each plate gets ${rounds} ${NAME[p][1]}.`);
    after();
    return true;
  }
  function trade(p, mark) {
    if (!mark && S.lock && p === work() && phase() === 'down') {
      bringDown();
      return;
    }
    if (!canTrade(p)) {
      if (tokens[p]) tokens[p].shake = performance.now();
      if (S.lock && p === active() && bankN(p) >= S.d) bins[p].shake = performance.now();
      vibrate([8, 40, 8]);
      requestRender();
      return;
    }
    snap();
    // With the lock on, every piece left in the open bin has to be broken anyway (that is the bring-down),
    // so one tap breaks them all; without the lock, one at a time.
    const n = S.lock ? bankN(p) : 1,
      olds = S.bank[p].splice(-n, n),
      fresh = [];
    olds.forEach((old, o) => {
      const at = old.cur.clone();
      old.dying = performance.now() + (REDUCED ? 0 : Math.min(o * 40, 700));
      for (let i = 0; i < 10; i++) {
        // The ten new pieces start exactly where the old one was: a cube is ten standing flats side by side, a
        // standing flat ten rods stacked toward you, a rod ten units
        const pos = at.clone().add(p === 3 ? new V3(i, 0, 0) : p === 2 ? new V3(0, 0, i * 0.98) : new V3(0, -i, 0));
        const pc = newPiece(p - 1, pos, false);
        pc.nextDelay = REDUCED ? 0 : 260 + Math.min(o * 40, 700) + i * 35;
        fresh.push(pc);
      }
    });
    const list = S.bank[p - 1];
    list.push(...fresh);
    if (mark) S.mul[p] = S.sub[p] = S.down[p] = true;
    vibrate([10, 30, 10, 30, 10]);
    say(
      `${n === 1 ? 'One ' + NAME[p][0] : n + ' ' + NAME[p][1]} became ${n * 10} ${NAME[p - 1][1]}. ${bankN(p - 1)} ${NAME[p - 1][1]} now.`,
    );
    after();
  }
  // "Uh uh": what is left can't go around every plate. It wiggles, and the scribe writes the line under what
  // went out and the count still in the bin (it flies from the bin). After that, tapping again only wiggles.
  function remainder() {
    const W = work(),
      now = performance.now();
    for (const pc of S.bank[W]) pc.wig = now;
    if (!bankN(W)) bins[W].shake = now;
    vibrate([8, 40, 8]);
    if (W > 0 || S.sub[W]) {
      requestRender();
      return;
    } // above the ones the regroup puck does the writing
    snap();
    S.mul[W] = true;
    S.sub[W] = true;
    S.fly = { kind: 'sub', p: W };
    say(`${bankN(W)} ${NAME[W][bankN(W) === 1 ? 0 : 1]} left: not enough for every plate.`);
    after();
  }
  // Bring down: what is left breaks into the next place and joins it; the next digit comes down in the record
  function bringDown() {
    if (!S.lock || phase() !== 'down') return;
    const W = work();
    if (bankN(W) > 0) {
      trade(W, true);
      return;
    }
    snap();
    S.mul[W] = S.sub[W] = S.down[W] = true;
    vibrate(10);
    say(`${bankN(W - 1)} ${NAME[W - 1][1]}.`);
    after();
  }

  function after() {
    layout();
    drawRecord();
    requestRender();
    if (done()) {
      const q = S.plates[0];
      say(
        `Every plate got ${q[3].length ? q[3].length + ' thousands, ' : ''}${q[2].length} hundreds, ${q[1].length} tens and ${q[0].length} ones. ${bankN(0)} left over.`,
      );
    }
  }

  // Rebuild every piece from counts (start, undo)
  function rebuild(b, pl) {
    for (const pc of [...pieces]) killPiece(pc);
    ensurePlates();
    S.bank = PLACES.map((p) => Array.from({ length: b[p] }, () => newPiece(p, new V3(), false)));
    S.plates = Array.from({ length: S.d }, (_, i) =>
      PLACES.map((p) => Array.from({ length: pl ? pl[i][p] : 0 }, () => newPiece(p, new V3(), false))),
    );
    layout();
    for (const pc of pieces) {
      pc.cur.copy(pc.to);
      pc.from.copy(pc.to);
      pc.mesh.position.copy(pc.to);
    }
    for (const b2 of bins) {
      b2.cur.copy(b2.to);
      b2.sc.copy(b2.scTo);
    }
    for (const t of tokens) if (t) t.cur.copy(t.to);
    for (const p2 of plates) {
      p2.cur.copy(p2.to);
      p2.sc.copy(p2.scTo);
    }
    for (const m of racks) {
      m.position.copy(m.userData.to);
      m.scale.copy(m.userData.scTo);
    }
    drawRecord();
    requestRender();
  }
  function start(a, d) {
    S.a = a;
    S.d = d;
    S.hist = [];
    S.mul = [];
    S.sub = [];
    S.down = [];
    S.fly = null;
    $('dividend').value = a;
    $('divisor').value = d;
    recFresh = true;
    rebuild(digits(a), null);
  }

  // ── THE WRITTEN RECORD (as in 2D; the dividend expands in place when tapped) ──
  function alg() {
    const D = digits(S.a),
      T = topPlace(),
      N = [],
      q = [],
      r = [];
    let carry = 0;
    for (let p = T; p >= 0; p--) {
      N[p] = carry * 10 + D[p];
      q[p] = Math.floor(N[p] / S.d);
      r[p] = N[p] - q[p] * S.d;
      carry = r[p];
    }
    return { N, q, r, T };
  }
  function drawRecord() {
    const el = $('record');
    el.hidden = !S.rec;
    if (!S.rec) return;
    const { N, q, r: R, T } = alg(),
      P = active(),
      fin = done(),
      cols = T + 1;
    const started = (p) => {
      for (let k = T; k >= p; k--) if (q[k] > 0) return true;
      return false;
    };
    const placeDone = (p) => fin || p > P;
    const pl = (c) => T - (c - 2);
    // Every digit wears the colour of the blocks it counts (the yellow is exactly the flats' yellow)
    const tint = (pp) => `color:${PLACE_CSS[pp]};`;
    const cell = (row, c, v, cls = '', st = '', at = '') =>
      `<span class="${cls}" ${at} style="grid-row:${row};grid-column:${c};${st}">${v}</span>`;
    const pv = (c) => `data-pv-place="${pl(c)}"`,
      ink = (c) => `--pv-ink:${placeInk(pl(c))};`;
    const q0 = S.plates[0].map((l) => l.length);
    const qv = q0[3] * 1000 + q0[2] * 100 + q0[1] * 10 + q0[0];
    const qEx = fin && q0.every((v) => v < 10) && qv > 0 ? explodeAttrs(qv, 'quo') : '';
    let row = 1,
      h = '';
    // The slate is sized for the whole problem from the start: every line it will need, and room for R
    const firstP = (() => {
      for (let p = T; p >= 0; p--) if (q[p] > 0) return p;
      return -1;
    })();
    const rows = 2 + (S.lock && firstP >= 0 ? 2 * (firstP + 1) : 0);
    // Quotient above the bracket
    let any = false;
    for (let p = T; p >= 0; p--) {
      let v = '';
      if (S.lock) {
        if (started(p)) {
          if (placeDone(p)) v = q[p];
          else if (p === P && (q0[p] > 0 || S.sub[p])) v = q0[p];
        }
      } else {
        const hi = q0.some((x, k) => k > p && x > 0);
        v = q0[p] > 0 || (hi && fin) ? q0[p] : '';
      }
      if (v !== '') {
        any = true;
        h += cell(row, 2 + T - p, v, 'qd', `${tint(p)}--pv-ink:${placeInk(p)};`, `data-pv-place="${p}" ${qEx}`);
      }
    }
    h += fin ? cell(row, cols + 2, 'R ' + bankN(0), 'rem') : cell(row, cols + 2, S.d > 9 ? 'R 00' : 'R 0', 'rem wait');
    if (!any && !fin) h += cell(row, 2, '&nbsp;');
    row++;
    // divisor ) dividend: every digit cell carries the same group, so tapping any digit expands the whole number
    h +=
      cell(row, 1, S.d, 'dv') +
      String(S.a)
        .split('')
        .map((ch, i) =>
          cell(
            row,
            2 + i,
            ch,
            'br' + (i === 0 ? ' brl' : ''),
            ink(2 + i) + tint(pl(2 + i)),
            pv(2 + i) + ' ' + explodeAttrs(S.a, 'dividend'),
          ),
        )
        .join('');
    row++;
    // down: the number's last digit was brought down from the dividend
    // colour: the place whose blocks the whole number counts (15 tens is all blue); lead: keep a leading 0
    const numRow = (num, p, cls, down, role, colour, lead) => {
      const s = (lead ? '0' : '') + String(num);
      let o = '';
      for (let i = 0; i < s.length; i++) {
        const c = 2 + (T - p) - (s.length - 1 - i),
          dn = down && i === s.length - 1;
        o += cell(
          row,
          c,
          s[i],
          cls,
          ink(c) + tint(colour),
          pv(c) + (dn ? ' data-down="1"' : '') + (role && !dn ? ` data-role="${role}"` : ''),
        );
      }
      return o;
    };
    if (S.lock) {
      for (let p = T; p >= 0; p--) {
        if (!started(p)) continue;
        if (!S.mul[p] && !S.sub[p]) break;
        // What went out, written as it goes (the divisor times the rounds dealt so far); the line and
        // what is left arrive with the "uh uh"
        const subd = !!S.sub[p];
        h += cell(row, 1, '−', 'sub') + numRow(S.d * q0[p], p, 'sub' + (subd ? ' ul' : ''), false, `mul-${p}`, p);
        row++;
        if (!subd) break;
        if (S.down[p] && p > 0) {
          // Regrouped: what was left is now counted in the next place, and the next digit has come down beside it
          h += numRow(N[p - 1], p - 1, '', true, `rem-${p}`, p - 1, R[p] === 0);
          // While this tier is being worked, the same divisor stands at its door (slid down from the house)
          if (!finished(p - 1)) h += cell(row, 1, S.d, 'dvg', '', 'data-ghost="1"');
        } else h += numRow(R[p], p, '', false, `rem-${p}`, p);
        row++;
        if (!finished(p)) break;
      }
      // (no column stripe: the colours of the digits carry the place)
    }
    const steps = '';
    el.innerHTML = `<div class="lad" style="grid-template-columns:auto repeat(${cols},auto) auto;grid-template-rows:repeat(${rows}, calc(1.25em + 6px))" aria-label="Written record">${h}</div>${steps}`;
    fitRecord(el);
    animateRecord(el);
  }
  function fitRecord(el) {
    el.style.fontSize = '';
    let fs = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollHeight > el.clientHeight + 1 && fs > 18) {
      fs -= 2;
      el.style.fontSize = `${fs}px`;
    }
  }
  // What was just written arrives: a new or changed digit pops in, and a brought-down digit slides
  // down from its place in the dividend to the line where it is used.
  let recSeen = new Set(),
    recFresh = true;
  function animateRecord(el) {
    const now = new Set();
    const fly = S.fly;
    S.fly = null;
    const jobs = fly && !recFresh && !REDUCED ? flyJobs(el, fly) : [],
      flying = jobs.flatMap((j) => j.targets);
    el.querySelectorAll('.lad > span').forEach((c) => {
      const k = `${c.style.gridRow}|${c.style.gridColumn}|${c.textContent}|${c.className.replace(' ul', '')}`;
      if (flying.includes(c)) {
        now.add(k);
        return;
      }
      now.add(k);
      if (recFresh || recSeen.has(k) || REDUCED || !c.textContent.trim() || c.classList.contains('wait')) return;
      if (c.dataset.down || c.dataset.ghost) {
        // the brought-down digit drifts down from its place in the dividend, slowly enough to follow;
        // then the divisor slides down from the house's door to stand at the new tier
        const src = c.dataset.ghost
          ? el.querySelector('.lad > .dv')
          : el.querySelector(`.lad > .br[style*="grid-column:${c.style.gridColumn};"]`);
        const dy = src ? src.getBoundingClientRect().top - c.getBoundingClientRect().top : 0;
        c.animate(
          [
            { transform: `translateY(${dy}px)`, opacity: 0.5 },
            { transform: 'none', opacity: 1 },
          ],
          c.dataset.ghost
            ? { duration: 1000, easing: 'cubic-bezier(.3,.7,.2,1)', delay: 2300, fill: 'backwards' }
            : { duration: 1500, easing: 'cubic-bezier(.35,.1,.25,1)', delay: 750, fill: 'backwards' },
        );
      } else {
        c.style.animationDelay = c.dataset.role && c.dataset.role.startsWith('rem-') ? '250ms' : '';
        c.classList.add('new');
      }
    });
    recSeen = now;
    recFresh = false;
    // every round dealt is dealt by the divisor: it beats, at the house and at the tier's door
    if (fly && fly.kind === 'deal' && !REDUCED)
      el.querySelectorAll('.lad > .dv, .lad > .dvg').forEach((d) =>
        d.animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(1.25)', color: '#1D1D1F' }, { transform: 'scale(1)' }],
          { duration: 650, delay: 350 },
        ),
      );
    jobs.forEach((j) => {
      if (j.targets.length) flyChips(el, j);
    });
  }
  function flyJobs(el, fly) {
    const P = fly.p,
      per = S.plates[0][P].length,
      ink = PLACE_CSS[P];
    const find = (sel) => [...el.querySelectorAll(sel)];
    if (fly.kind === 'deal')
      return [
        // one share's count goes on top: each plate got this many
        {
          targets: find(`.lad > .qd[data-pv-place="${P}"]`),
          srcs: [plates[0]],
          text: String(per),
          color: ink,
          wait: 650,
        },
        // every plate's count comes together under the dividend: this many went out
        {
          targets: find(`.lad > [data-role="mul-${P}"]`),
          srcs: plates.slice(0, Math.min(plates.length, 40)),
          text: String(per),
          color: ink,
          wait: 1150,
        },
      ];
    // what is left: the count still in the bin
    return [
      {
        targets: find(`.lad > [data-role="rem-${P}"]`),
        srcs: [bins[P]],
        text: String(bankN(P)),
        color: PLACE_CSS[P],
        wait: 420,
      },
    ];
  }
  // Screen point of a plate's pieces, or of a bin
  function screenAt(v) {
    const r = canvas.getBoundingClientRect(),
      q = ctx.project(v);
    return { x: r.left + ((q.x + 1) / 2) * r.width, y: r.top + ((1 - q.y) / 2) * r.height };
  }
  function flyChips(el, job) {
    const { targets, srcs, text, color, wait } = job;
    const tr = targets
      .map((t) => t.getBoundingClientRect())
      .reduce((a, b) => ({
        left: Math.min(a.left, b.left),
        top: Math.min(a.top, b.top),
        right: Math.max(a.right, b.right),
        bottom: Math.max(a.bottom, b.bottom),
      }));
    const tx = (tr.left + tr.right) / 2,
      ty = (tr.top + tr.bottom) / 2,
      fs = getComputedStyle(el).fontSize;
    targets.forEach((t) => {
      t.style.visibility = 'hidden';
    });
    let left = srcs.length;
    srcs.forEach((src, i) => {
      const from = screenAt(src.g.position.clone().add(new V3(0, 0, 1.5)));
      const chip = document.createElement('div');
      chip.className = 'chip';
      chip.textContent = text;
      chip.style.cssText = `font-size:${fs};color:${color};left:${tx}px;top:${ty}px`;
      ui.append(chip);
      const a = chip.animate(
        [
          { transform: `translate(-50%,-50%) translate(${from.x - tx}px,${from.y - ty}px) scale(.8)`, opacity: 0 },
          {
            transform: `translate(-50%,-50%) translate(${from.x - tx}px,${from.y - ty - 30}px) scale(1)`,
            opacity: 1,
            offset: 0.22,
          },
          { transform: 'translate(-50%,-50%)', opacity: 1 },
        ],
        { duration: 900, delay: wait + Math.min(i * 45, 500), easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'both' },
      );
      a.onfinish = () => {
        chip.remove();
        if (--left === 0)
          targets.forEach((t) => {
            t.style.visibility = '';
            t.classList.remove('new');
            void t.offsetWidth;
            t.classList.add('new');
          });
      };
    });
  }

  // ── THE ESTIMATE ── how many rounds will go around? One digit, dealt from the open bin.
  const est = $('estimate'),
    roundsIn = $('rounds'),
    dealBtn = $('dealBtn');
  function drawEstimate() {
    const P = active(),
      fin = done();
    est.hidden = fin || P < 0;
    $('estD').textContent = S.d;
    const can = !fin && P >= 0 && canDeal(P);
    dealBtn.style.setProperty('--c', P >= 0 ? PLACE_CSS[P] : '#86868B');
    dealBtn.classList.toggle('dark', P === 2);
    roundsIn.disabled = !can;
    dealBtn.disabled = !can || !(parseInt(roundsIn.value, 10) > 0);
  }
  roundsIn.addEventListener('input', () => {
    roundsIn.value = roundsIn.value.replace(/\D/g, '');
    roundsIn.classList.remove('bad');
    drawEstimate();
  });
  roundsIn.addEventListener('focus', () => roundsIn.select());
  est.addEventListener('submit', (e) => {
    e.preventDefault();
    const n = parseInt(roundsIn.value, 10),
      P = active();
    if (!(n > 0) || P < 0) return;
    if (deal(P, n)) {
      roundsIn.value = '';
    } else {
      roundsIn.classList.remove('bad');
      void roundsIn.offsetWidth;
      roundsIn.classList.add('bad');
    }
    drawEstimate();
  });

  // ── PICKING ──
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitables = () => [
    ...bins.filter((b) => b.g.visible).map((b) => b.slab),
    ...[1, 2, 3].filter((p) => tokens[p].g.visible).map((p) => tokens[p].puck),
  ];
  function pick(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const controls = hitables();
    const hit = raycaster.intersectObjects(controls, false)[0];
    if (hit) return hit.object.userData;
    // Keep a usable touch margin when the hundreds table has to
    // accommodate many plates and the regroup pucks become tiny.
    return ctx.nearest(controls, cx, cy, 16)?.userData ?? null;
  }
  let downAt = null;
  function onPointerDown(e) {
    if (!e.isPrimary || e.button !== 0) return;
    downAt = { x: e.clientX, y: e.clientY, t: performance.now(), hit: pick(e.clientX, e.clientY) };
  }
  function onPointerUp(e) {
    const d0 = downAt;
    downAt = null;
    if (!d0 || !d0.hit || Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 12) return; // a pinch or drag is not a tap
    const hit = pick(e.clientX, e.clientY);
    // Claim the original part even if it settles a few pixels
    // between touchstart and touchend.
    if (hit && (hit.act !== d0.hit.act || hit.p !== d0.hit.p)) return;
    if (d0.hit.act === 'deal') deal(d0.hit.p);
    else trade(d0.hit.p);
  }
  function onPointerMove(e) {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const hit = pick(e.clientX, e.clientY);
    canvas.style.cursor = hit ? 'pointer' : '';
    for (const p of [1, 2, 3]) {
      const h = !!(hit && hit.act === 'trade' && hit.p === p);
      if (h !== tokens[p].hover) {
        tokens[p].hover = h;
        requestRender();
      }
    }
  }

  // ── KEYBOARD ── H, T, O deal a place; Shift+H, Shift+T break one piece into ten
  on('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, [data-pv-explode]')) return;
    const k = e.key.toLowerCase(),
      p = { k: 3, h: 2, t: 1, o: 0 }[k];
    let handled = true;
    if (p !== undefined) {
      e.shiftKey ? trade(p) : deal(p);
    } else if (k === 'z' && (e.metaKey || e.ctrlKey)) undo();
    else handled = false;
    if (handled) e.preventDefault();
  });

  // ── CONTROLS ──
  function undo() {
    const h = S.hist.pop();
    if (!h) return;
    S.mul = h.mul || [];
    S.sub = h.sub || [];
    S.down = h.down || [];
    S.fly = null;
    rebuild(h.b, h.pl);
    requestRender();
  }
  $('undo').addEventListener('click', undo);
  $('reset').addEventListener('click', () => start(S.a, S.d));
  $('lock').addEventListener('click', () => {
    S.lock = !S.lock;
    $('lock').setAttribute('aria-pressed', String(S.lock));
    lockLook();
    drawRecord();
    requestRender();
  });
  $('eye').addEventListener('click', () => {
    S.rec = !S.rec;
    $('eye').setAttribute('aria-pressed', String(S.rec));
    drawRecord();
    requestRender();
  });
  bindColorToggle($('pv'));
  $('pform').addEventListener('submit', (e) => {
    e.preventDefault();
    applyProblem();
  });
  function applyProblem() {
    const A = $('dividend'),
      D = $('divisor');
    const a = parseInt(A.value, 10),
      d = parseInt(D.value, 10);
    const bad = (el) => {
      el.classList.remove('bad');
      void el.offsetWidth;
      el.classList.add('bad');
      vibrate([8, 40, 8]);
    };
    [A, D].forEach((el) => el.classList.remove('bad'));
    if (!(a >= 10 && a <= 9999)) return bad(A);
    if (!(d >= 2 && d <= 99)) return bad(D);
    if (a < d) return bad(A);
    if (a === S.a && d === S.d) return;
    start(a, d);
  }
  for (const id of ['dividend', 'divisor']) {
    const el = $(id);
    el.addEventListener('focus', () => el.select());
    el.addEventListener('input', () => {
      el.value = el.value.replace(/\D/g, '');
      el.classList.remove('bad');
    });
    el.addEventListener('blur', () => {
      if (el.value) applyProblem();
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyProblem();
        el.blur();
      }
    });
  }
  const shakeX = (t0, now) => {
    const t = (now - t0) / 380;
    if (t < 0 || t >= 1) return 0;
    // with reduced motion a "no" is one slow nudge, never nothing
    return REDUCED ? 0.225 * Math.sin(t * Math.PI) : 0.45 * Math.sin(t * 34) * (1 - t);
  };

  let previousFrame;
  function stepWorld(now, dt) {
    let moving = false;
    // The spring integrator uses a bounded dt. Layout follows elapsed time
    // so a slow GPU does not leave the next regroup puck chasing the pieces.
    const elapsed = previousFrame === undefined ? dt : Math.max(0, (now - previousFrame) / 1000);
    previousFrame = now;
    const k = REDUCED ? 1 : 1 - Math.exp(-13 * elapsed);
    for (const p of PLACES) {
      const b = bins[p];
      if (b.cur.distanceToSquared(b.to) > 1e-6 || b.sc.distanceToSquared(b.scTo) > 1e-6) {
        b.cur.lerp(b.to, k);
        b.sc.lerp(b.scTo, k);
        moving = true;
      }
      const sx = shakeX(b.shake, now);
      if (sx) moving = true;
      b.g.position.set(b.cur.x + sx, b.cur.y, b.cur.z);
      b.slab.scale.copy(b.sc);
      b.edges.scale.copy(b.sc);
      b.veil.scale.set(b.sc.x + 0.2, b.sc.y + 0.2, 1);
      const vo = b.veil.material.opacity;
      if (Math.abs(vo - b.veilTo) > 0.003) {
        b.veil.material.opacity = vo + (b.veilTo - vo) * k;
        moving = true;
      } else b.veil.material.opacity = b.veilTo;
      b.veil.visible = b.veil.material.opacity > 0.003;
    }
    const callP = S.lock && phase() === 'down' ? work() : -1;
    for (const [tp, t] of tokens.entries()) {
      if (!t) continue;
      if (t.cur.distanceToSquared(t.to) > 1e-6) {
        t.cur.lerp(t.to, k);
        moving = true;
      }
      // "Pick me": every 1.6 s the due puck swells and wobbles
      const cyc = (now % 1600) / 1600,
        call = tp === callP && !REDUCED && cyc < 0.42 ? Math.sin((cyc / 0.42) * Math.PI) : 0;
      if (tp === callP) moving = true;
      t.g.rotation.z = call * 0.22 * Math.sin(cyc * 60);
      const st = t.hover ? 1.1 : 1,
        ka = 380,
        ca = 2 * Math.sqrt(ka) * 0.6;
      t.sVel += (ka * (st - t.s) - ca * t.sVel) * dt;
      t.s += t.sVel * dt;
      if (Math.abs(st - t.s) < 0.001 && Math.abs(t.sVel) < 0.01) {
        t.s = st;
        t.sVel = 0;
      } else moving = true;
      const sx = shakeX(t.shake, now);
      if (sx) moving = true;
      t.g.position.set(t.cur.x + sx, t.cur.y, t.cur.z);
      t.pulse = t.s * (1 + 0.14 * call);
      if (Math.abs(t.dim - t.dimTo) > 0.003) {
        t.dim += (t.dimTo - t.dim) * k;
        moving = true;
      } else t.dim = t.dimTo;
      t.g.children[1].material.opacity = 1 - 0.6 * t.dim;
    }
    for (const pl of plates) {
      if (pl.cur.distanceToSquared(pl.to) > 1e-6 || pl.sc.distanceToSquared(pl.scTo) > 1e-6) {
        pl.cur.lerp(pl.to, k);
        pl.sc.lerp(pl.scTo, k);
        moving = true;
      }
      pl.g.position.copy(pl.cur);
      pl.slab.scale.copy(pl.sc);
      pl.bead.position.set(0, pl.sc.y / 2 + 0.15, 0);
    }
    for (const m of racks) {
      const { to, scTo } = m.userData;
      if (!m.visible || (m.position.distanceToSquared(to) <= 1e-6 && m.scale.distanceToSquared(scTo) <= 1e-6)) continue;
      m.position.lerp(to, k);
      m.scale.lerp(scTo, k);
      moving = true;
    }
    // Which bin is each bank piece in (so a refusing bin shakes with its pieces)
    const inBin = new Map();
    for (const p of PLACES) for (const pc of S.bank[p]) inBin.set(pc, p);
    for (const pc of [...pieces]) {
      if (pc.dying >= 0) {
        const t = Math.max(0, (now - pc.dying) / 200);
        if (t >= 1 || REDUCED) {
          killPiece(pc);
          moving = true;
          continue;
        }
        pc.mesh.scale.setScalar(1 + 0.12 * Math.sin(t * Math.PI) - t * 0.9);
        moving = true;
        continue;
      }
      const t = (now - pc.t0 - pc.delay) / pc.dur;
      if (t >= 1) pc.cur.copy(pc.to);
      else if (t > 0) {
        const e = easeDeal(t);
        pc.cur.lerpVectors(pc.from, pc.to, e);
        pc.cur.z += Math.sin(Math.PI * e) * pc.arc;
        moving = true;
      } else moving = true;
      const b = inBin.get(pc),
        sx = b === undefined ? 0 : shakeX(bins[b].shake, now);
      const th = pc.hop === undefined ? 1 : (now - pc.hop) / 520;
      const hop = th >= 0 && th < 1 && !REDUCED ? 2.2 * Math.sin(Math.PI * th) : 0;
      if (th < 1) moving = true;
      const tw = pc.wig === undefined ? 1 : (now - pc.wig) / 650;
      const wig = tw >= 0 && tw < 1 && !REDUCED ? 0.5 * Math.sin(tw * Math.PI * 6) * (1 - tw) : 0;
      if (tw < 1) moving = true;
      pc.mesh.position.set(pc.cur.x + sx + wig, pc.cur.y + hop * 0.25, pc.cur.z + hop);
      pc.mesh.rotation.z = wig * 0.05;
    }
    return moving;
  }

  start(832, 26);

  return {
    bounds: () => bounds,
    ...FLATS_VIEW,
    focusParts: () => machineParts(bounds),
    prepare() {
      for (const t of tokens) if (t) ctx.sizeHandle(t.g, 3.5, 30, t.pulse);
    },
    bankAnchor: () => new V3((bounds.min.x + bounds.max.x) / 2, bounds.max.y, 0),
    save: () => ({
      a: S.a,
      d: S.d,
      lock: S.lock,
      rec: S.rec,
      phase: phase(),
      mul: S.mul,
      sub: S.sub,
      down: S.down,
      bank: S.bank.map((a) => a.length),
      plates: S.plates.map((a) => a.map((p) => p.length)),
      colors: colorsOn(),
    }),
    targets: () =>
      Object.fromEntries(
        hitables().map((o) => [o.userData.act + o.userData.p, group.worldToLocal(o.getWorldPosition(new V3()))]),
      ),
    tick: stepWorld,
  };
}
