// Math Things. — Algorithm Machines (shared engine for the Addition and Subtraction Machines).
//
// The student only ever handles the pieces. Every move writes its own notation:
//
//   ADDITION (up to 3 digits each)
//     tap a column's lane  → its pieces (any carried piece, the top number's, the bottom number's)
//                            slide below the line; under ten, the digit is written in the answer row
//     ten or more          → they will not settle ("uh uh"), and the puck under that column calls "pick me"
//     tap that puck        → ten fuse into one piece of the next place (seams kept), which rides up to the
//                            next column's carry pocket: the small 1 is written above that column, and what is
//                            left is written in the answer row
//
//   SUBTRACTION (up to 3 digits, top ≥ bottom)
//     the top number's pieces sit in the lanes; the bottom number is drawn as hollow outlines to fill
//     tap a column's lane  → that many pieces lift into the outlines (taken away, they turn to glass) and what
//                            is left drops below the line; its count is written in the answer row
//     not enough           → "uh uh"; the puck under the next column with pieces calls "pick me"
//     tap that puck        → one piece breaks into ten of the place to its right: that column's digit is crossed
//                            out and its new count written above it, and the receiving column's too
//
// Ones first; only the column being worked is open (the others frost over). Undo steps back one move.
// Same pieces, glass and pucks as Fair Share. 1 unit = one unit cube's cell. Screen-aligned: X right, Y up.

import { installPlaceValue, placeInk, explodeAttrs } from './place-value.js';
import { CUBE_EDGE as CUBE, INSET as G, FLATS_VIEW } from './units.js';
import { machineParts } from './focus.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const ICONS = {
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/></svg>',
  reset:
    '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
};

const CSS = `.col { display: grid; justify-content: center; position: relative; padding: 6px 12px; border-radius: 16px; background: #ffffff9c;
  font: 700 24px/1.15 Lexend, system-ui, sans-serif; font-variant-numeric: tabular-nums; }
.col span { padding: 0 7px; text-align: center; min-width: 1.1ch; white-space: nowrap; position: relative; align-self: end; }
.col .sm { font-size: .62em; line-height: 1; padding-bottom: 2px; }
.col .op { color: #86868b; font-weight: 500; padding-right: 4px; }
.col .ln { border-top: 2.5px solid #1d1d1f; align-self: stretch; padding-top: 2px; }
.col .x { opacity: .62; }
.col .x::after { content: ''; position: absolute; left: 2%; right: 2%; top: 52%; border-top: .11em solid #1d1d1f; transform: rotate(-28deg); }
.col .x.fresh::after { animation: strike .45s ease-out .25s both; }
@keyframes strike { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
.col .new { animation: rec-pop .5s var(--spring, cubic-bezier(.34,1.56,.64,1)) both; }
@keyframes rec-pop { from { opacity: 0; transform: scale(.55); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .col .new, .col .x.fresh::after { animation: none; } }
.col span[style*="color:#FFD700"] { text-shadow: 0 0 1px #9E7C00, 0 0 1px #9E7C00; }
.chip[style*="color:#FFD700"], .chip[style*="color: rgb(255, 215, 0)"] { text-shadow: 0 0 1px #9E7C00, 0 0 1px #9E7C00; }
.chip { position: fixed; z-index: 40; pointer-events: none; font-family: 'Lexend', system-ui, sans-serif; font-weight: 900; line-height: 1;
  padding: 0.08em 0.24em; border-radius: 0.24em; background: rgba(255,255,255,.88); box-shadow: 0 4px 14px rgba(0,0,0,.16); }
.slate .col { background: none; padding: 0; font-size: inherit; }
@media (max-width: 800px) { .col, .slate .col { font-size: 20px; } }`;

export function mountMachine(ctx, kind) {
  const ADD = kind === 'add';
  const { group, canvas, camera, on, requestRender, MAX_ANISO } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="header-controls">
<div class="tools" role="group" aria-label="Supports">
<button class="tool" id="eye" aria-pressed="true" aria-label="Show the written record" title="Written record">${ICONS.eye}</button>
<button class="tool" id="pv" aria-pressed="false" aria-label="Place value colours" title="Place value colours"></button>
</div>
<div class="tools" role="group" aria-label="Steps">
<button class="tool" id="undo" aria-label="Undo" title="Undo">${ICONS.undo}</button>
<button class="tool" id="reset" aria-label="Start this problem over" title="Start over">${ICONS.reset}</button>
</div></div>
</div>
<form class="problem" id="pform" autocomplete="off">
<input id="na" class="num-input" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" spellcheck="false" aria-label="${ADD ? 'First number' : 'Starting number'}, 1 through 999">
<span class="op" aria-hidden="true">${ADD ? '+' : '−'}</span>
<input id="nb" class="num-input" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" spellcheck="false" aria-label="${ADD ? 'Second number, 1 through 999' : 'Number to take away, 1 through the starting number'}">
<button type="submit" hidden></button>
</form>
<div class="record" id="record"></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    CSS,
  );
  on('pointerdown', onPointerDown);
  on('pointermove', onPointerMove);
  on('pointerup', onPointerUp);
  const { bindColorToggle, colorsOn } = installPlaceValue(ui);
  const V3 = THREE.Vector3;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const $ = (id) => ui.getElementById(id);
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NAME = [
    ['one', 'ones'],
    ['ten', 'tens'],
    ['hundred', 'hundreds'],
    ['thousand', 'thousands'],
  ];
  const nm = (p, n) => `${n} ${NAME[p][n === 1 ? 0 : 1]}`;
  const digit = (n, p) => Math.floor(n / 10 ** p) % 10;
  const len = (n) => String(n).length;

  // ── LAYOUT CONSTANTS ──
  const PAD = 0.8,
    LANE_GAP = 2.4;
  // Rows, top down. Every row is 10 tall: a column of ten ones, a rod, a flat and a cube are all ten tall.
  const TOP = {};
  let y = 0;
  if (ADD) {
    TOP.c = y; // carry pocket
    y -= 10 + 2 * PAD + 1.0;
  }
  TOP.a = y;
  y -= 11.2;
  TOP.b = y;
  y -= 10 + PAD;
  const MAIN_BOT = y,
    LINE_Y = y - 1.5;
  y = LINE_Y - 1.5 - PAD;
  TOP.s = y;
  y -= 10 + PAD;
  const SUM_BOT = y;
  // The pucks sit along the front edge, under the answer row. A standing flat hides whatever is behind it,
  // so a puck behind the hundreds could not be found (Will's app audit, Dec 22).
  const PUCK_Y = SUM_BOT - 2.9;

  // ── MATERIALS ── ones red, tens blue, hundreds gold, thousands green (the place-value palette)
  const PLACE = [0xdc143c, 0x4169e1, 0xffd700, 0x4cbb17];
  const PLACE_CSS = ['#DC143C', '#4169E1', '#FFD700', '#4CBB17'];
  function enamelMaterial(color, ghost) {
    const m = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.4,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    });
    if (ghost) Object.assign(m, { transparent: true, opacity: 0.3, depthWrite: false });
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
  const MAT = PLACE.map((c) => enamelMaterial(c));
  const TAKEN = PLACE.map((c) => enamelMaterial(c, true));
  // The pieces in a waiting column stand up through the frost on its glass, so they go pale themselves: the same hue,
  // lighter and quieter, and still plainly red, blue, gold or green.
  const pale = (c) => {
    const k = new THREE.Color(c),
      { h, s, l } = k.getHSL({}, THREE.SRGBColorSpace);
    return k.setHSL(h, s * 0.8, l + 0.18, THREE.SRGBColorSpace);
  };
  const WAITING = PLACE.map((c) => enamelMaterial(pale(c)));
  const metalMat = new THREE.MeshPhysicalMaterial({ color: 0xc4c6cb, metalness: 1, roughness: 0.3, anisotropy: 0.6 });

  // Local origin at a piece's top-left cell corner, so seams fall on whole units
  function pieceGeo(w, h, d = CUBE) {
    return new RoundedBoxGeometry(w - 2 * G, h - 2 * G, d, 3, 0.09).translate(w / 2, -h / 2, d / 2);
  }
  // A flat stands on its edge (Will, Dec 20): one unit wide, ten tall, ten deep along Z, so it is ten rods
  // stacked toward you, and ten flats side by side are exactly the cube.
  const GEO = [pieceGeo(1, 1), pieceGeo(1, 10), pieceGeo(1, 10, 10 - 2 * G), pieceGeo(10, 10, 10 - 2 * G)];
  const SIZE = [
    [1, 1, CUBE],
    [1, 10, CUBE],
    [1, 10, 10 - 2 * G],
    [10, 10, 10 - 2 * G],
  ];
  // Hollow outlines (subtraction): the bottom number, waiting to be filled
  const OUTLINE = SIZE.map(([w, h, d]) =>
    new THREE.EdgesGeometry(new THREE.BoxGeometry(w - 2 * G, h - 2 * G, d)).translate(w / 2, -h / 2, d / 2),
  );
  const OUT_MAT = PLACE.map(
    (c) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.85, toneMapped: false }),
  );
  const OUT_FILL = PLACE.map(
    (c) =>
      new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false }),
  );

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

  // ── THE LANES (glass, one per place: a carry pocket, the two numbers, and the answer under the line) ──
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
  const slabGeo = new RoundedBoxGeometry(1, 1, 0.12, 2, 0.04);
  const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 0.12));
  function makeSlab(p, part) {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(slabGeo, glassMat());
    slab.renderOrder = 1;
    slab.userData = { act: 'lane', p, part };
    const edges = new THREE.LineSegments(
      edgeGeo,
      new THREE.LineBasicMaterial({ color: 0x5aa9e6, transparent: true, opacity: 0.55, toneMapped: false }),
    );
    edges.renderOrder = 2;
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
    veil.position.z = 0.3; // on its own glass, so it stays over its column from every side
    veil.renderOrder = 6;
    g.add(slab, edges, veil);
    g.visible = false;
    group.add(g);
    return {
      g,
      slab,
      edges,
      veil,
      cur: new V3(),
      to: new V3(),
      sc: new V3(1, 1, 1),
      scTo: new V3(1, 1, 1),
      veilTo: 0,
      shake: -1e9,
      shown: false,
    };
  }
  const PARTS = ADD ? ['c', 'm', 's'] : ['m', 's'];
  const lanes = [0, 1, 2, 3].map((p) => {
    const L = { p, x: 0, w: 10, present: false, slabs: {} };
    for (const part of PARTS) L.slabs[part] = makeSlab(p, part);
    return L;
  });
  const slabList = () =>
    lanes.flatMap((L) => (L.present ? Object.values(L.slabs).filter((s) => s.shown && !s.dormant) : []));

  // The line under the two numbers, and the sign beside the bottom number
  const bar = new THREE.Mesh(new RoundedBoxGeometry(1, 0.34, 0.3, 2, 0.12), metalMat);
  bar.castShadow = true;
  group.add(bar);
  const barS = { cur: new V3(), to: new V3(), w: 1, wTo: 1 };
  const signTex = makeTex('sign:' + kind, 128, 128, (g) => {
    g.strokeStyle = '#5c5c61';
    g.lineWidth = 18;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(24, 64);
    g.lineTo(104, 64);
    if (ADD) {
      g.moveTo(64, 24);
      g.lineTo(64, 104);
    }
    g.stroke();
  });
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 5),
    new THREE.MeshBasicMaterial({ map: signTex, transparent: true, depthWrite: false, toneMapped: false }),
  );
  group.add(sign);
  const signS = { cur: new V3(), to: new V3() };

  // ── THE PUCKS (metal; addition: ten become one; subtraction: one becomes ten) ──
  function puckIcon(p) {
    return makeTex(`puck:${kind}:${p}`, 256, 256, (g) => {
      g.clearRect(0, 0, 256, 256);
      // A white face in a metal rim, so the picture reads whatever the metal happens to reflect
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(128, 128, 126, 0, 7);
      g.fill();
      const r = (x, y2, w, h, c) => {
        g.fillStyle = c;
        g.beginPath();
        g.roundRect(x, y2, w, h, 4);
        g.fill();
      };
      // `one` is the single piece of place q, `ten` its ten pieces of place q-1
      const one = (x, q) => {
        if (q === 3) {
          r(x, 92, 56, 56, PLACE_CSS[3]);
          g.fillStyle = '#2F8A0E';
          g.beginPath();
          g.moveTo(x, 92);
          g.lineTo(x + 14, 78);
          g.lineTo(x + 70, 78);
          g.lineTo(x + 56, 92);
          g.closePath();
          g.fill();
          g.beginPath();
          g.moveTo(x + 56, 92);
          g.lineTo(x + 70, 78);
          g.lineTo(x + 70, 134);
          g.lineTo(x + 56, 148);
          g.closePath();
          g.fill();
        } else if (q === 2) r(x, 80, 70, 70, PLACE_CSS[2]);
        else r(x + 26, 62, 16, 106, PLACE_CSS[1]);
      };
      const ten = (x, q) => {
        for (let i = 0; i < 10; i++) {
          if (q === 3) r(x + i * 4.5, 80 + i * 4.5, 34, 34, PLACE_CSS[2]);
          else if (q === 2) r(x + i * 7.2, 80, 5.6, 70, PLACE_CSS[1]);
          else r(x + (i % 2) * 18, 62 + Math.floor(i / 2) * 22, 15, 17, PLACE_CSS[0]);
        }
      };
      const arrow = () => {
        g.strokeStyle = 'rgba(0,0,0,0.62)';
        g.lineWidth = 11;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(112, 115);
        g.lineTo(142, 115);
        g.moveTo(132, 101);
        g.lineTo(146, 115);
        g.lineTo(132, 129);
        g.stroke();
      };
      if (ADD) {
        // p: the place being fused, so ten of p become one of p+1
        ten(p === 0 ? 56 : p === 1 ? 34 : 40, p + 1);
        arrow();
        one(p === 0 ? 150 : 158, p + 1);
      } else {
        one(p === 1 ? 34 : 34, p);
        arrow();
        ten(p === 1 ? 176 : 158, p);
      }
    });
  }
  const PUCK_P = ADD ? [0, 1, 2] : [1, 2];
  const tokens = [];
  for (const p of PUCK_P) {
    const g = new THREE.Group();
    const puck = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.5, 48), metalMat);
    puck.rotation.x = Math.PI / 2;
    puck.castShadow = true;
    puck.userData = { act: 'puck', p };
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(1.5, 48),
      new THREE.MeshBasicMaterial({ map: puckIcon(p), transparent: true, toneMapped: false, depthWrite: false }),
    );
    face.position.z = 0.27;
    face.renderOrder = 5;
    g.add(puck, face);
    g.visible = false;
    group.add(g);
    tokens[p] = {
      p,
      g,
      puck,
      face,
      cur: new V3(),
      to: new V3(),
      s: 1,
      sVel: 0,
      hover: false,
      shake: -1e9,
      dim: 0,
      dimTo: 0,
      shown: false,
    };
  }
  const tokenList = () => tokens.filter((t) => t && t.shown);

  // ── PIECES ── each remembers where it is and where it is going
  const pieces = new Set();
  const easeMove = (t) => 1 - Math.pow(1 - t, 4);
  function newPiece(p, pos, taken = false) {
    const mesh = new THREE.Mesh(GEO[p], taken ? TAKEN[p] : MAT[p]);
    mesh.castShadow = !taken;
    mesh.receiveShadow = true;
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
      dying: -1,
      appear: -1,
      nextDelay: null,
      wig: undefined,
    };
    pieces.add(pc);
    return pc;
  }
  function killPiece(pc) {
    group.remove(pc.mesh);
    pieces.delete(pc);
  }
  function setTaken(pc, on) {
    pc.mesh.material = on ? TAKEN[pc.p] : MAT[pc.p];
    pc.mesh.castShadow = !on;
  }

  // Width of a row of n pieces of place p, and where the k-th sits (offset of its top-left corner)
  function rowW(p, n) {
    if (n <= 0) return 0;
    if (p === 0) return Math.ceil(n / 10) * 1.6 - 0.6;
    // rods and standing flats line up side by side, a break after ten
    if (p === 1 || p === 2) return n <= 10 ? n : 11.5 + (n - 10);
    return 10;
  }
  function slot(p, k) {
    if (p === 0) return [Math.floor(k / 10) * 1.6, -(k % 10), 0];
    if (p === 1 || p === 2) return [k < 10 ? k : 11.5 + (k - 10), 0, 0];
    return [0, 0, 0];
  }
  const MIN_W = [3, 10, 10, 10];
  // Each lane is as wide as it will ever need to be for this problem, so nothing jumps (and the room never
  // has to shrink the machine part way through). Addition keeps one more lane's room on the left for a last carry.
  let laneW = [3, 10, 10, 10];
  function planWidths() {
    laneW = MIN_W.slice();
    if (ADD) {
      let carry = 0;
      for (let p = 0; p <= 3; p++) {
        const n = (p <= S.T ? digit(S.a, p) + digit(S.b, p) : 0) + carry;
        laneW[p] = Math.max(MIN_W[p], rowW(p, n));
        carry = n >= 10 ? 1 : 0;
      }
    } else {
      const cur = [0, 1, 2].map((p) => digit(S.a, p)),
        most = cur.slice();
      for (let p = 0; p <= S.T; p++) {
        if (cur[p] < bd(p)) {
          let q = p + 1;
          while (q <= S.T && cur[q] === 0) q++;
          for (let r = q; r > p; r--) {
            cur[r] -= 1;
            cur[r - 1] += 10;
            most[r - 1] = Math.max(most[r - 1], cur[r - 1]);
          }
        }
      }
      for (let p = 0; p <= S.T; p++) laneW[p] = Math.max(MIN_W[p], rowW(p, most[p]), rowW(p, bd(p)));
    }
  }

  // ── STATE ──
  // R[p] rows of pieces: c carry pocket, a top number, b bottom number (subtraction: what was taken), s answer
  const R = [0, 1, 2, 3].map(() => ({ c: [], a: [], b: [], s: [] }));
  const outlines = [[], [], [], []]; // subtraction: hollow pieces of the bottom number
  const S = {
    a: ADD ? 457 : 432,
    b: ADD ? 268 : 157,
    T: 2,
    rec: true,
    hist: [],
    fly: null,
    done: [false, false, false, false],
    comb: [false, false, false, false],
    sumW: [null, null, null, null], // addition: the digit written under the line
    carryW: [false, false, false, false], // addition: a small 1 written above this column
    vals: [[], [], [], []], // subtraction: every count written for the top number's column (all but the last crossed)
    diffW: [null, null, null, null], // subtraction: '' for a leading zero left blank
    tried: -1, // subtraction: the column that has said "uh uh"
  };
  const bd = (p) => (p < len(S.b) ? digit(S.b, p) : 0);
  const present = (p) => p <= S.T || (ADD && (R[p].c.length > 0 || R[p].s.length > 0 || S.done[p]));
  const work = () => {
    for (let p = 0; p <= 3; p++) if (present(p) && !S.done[p]) return p;
    return -1;
  };
  // Addition: 'combine' → ('fuse') → done.  Subtraction: 'take' or 'short' → done.
  function phase() {
    const W = work();
    if (W < 0) return 'done';
    if (ADD) return S.comb[W] ? 'fuse' : 'combine';
    return R[W].a.length >= bd(W) ? 'take' : 'short';
  }
  // Subtraction: the nearest column to the left that still has pieces to break
  const dueBreak = () => {
    const W = work();
    if (ADD || W < 0 || phase() !== 'short') return -1;
    for (let q = W + 1; q <= S.T; q++) if (R[q].a.length > 0) return q;
    return -1;
  };
  const calling = () => {
    if (ADD) return phase() === 'fuse' ? work() : -1;
    return S.tried === work() ? dueBreak() : -1;
  };
  const answerLen = () => len(ADD ? S.a + S.b : S.a - S.b);

  // ── LAYOUT ──
  let bounds = new THREE.Box3();
  function layout() {
    const now = performance.now();
    let top = 0;
    for (let p = 3; p >= 0; p--)
      if (present(p)) {
        top = p;
        break;
      }
    const room = ADD ? Math.min(3, S.T + 1) : S.T;
    // Lanes right to left from the ones (which never move); each as wide as its fullest row
    let xr = 0;
    for (let p = 0; p <= top; p++) {
      const L = lanes[p];
      L.present = true;
      const rows = ADD ? ['c', 'a', 'b', 's'] : ['a', 'b', 's'];
      let w = laneW[p];
      for (const r of rows) w = Math.max(w, rowW(p, R[p][r].length));
      const W2 = w + 2 * PAD;
      L.w = w;
      L.x = xr - PAD - w;
      const cx = L.x + w / 2;
      const set = (part, t, b2, show) => {
        const s = L.slabs[part];
        if (!s) return;
        s.dormant = false;
        const was = s.shown;
        s.shown = show;
        s.g.visible = show;
        s.to.set(cx, (t + b2) / 2, -0.4);
        s.scTo.set(W2, t - b2, 1);
        if (!was && show) {
          s.cur.copy(s.to);
          s.sc.copy(s.scTo);
        }
      };
      if (ADD) set('c', TOP.c + PAD, TOP.c - 10 - PAD, p > 0);
      set('m', TOP.a + PAD, MAIN_BOT, true);
      set('s', TOP.s + PAD, SUM_BOT, true);
      for (const r of rows) {
        const list = R[p][r],
          x0 = cx - rowW(p, list.length) / 2;
        list.forEach((pc, k) => {
          const [sx, sy, sz] = slot(p, k);
          retarget(pc, new V3(x0 + sx, TOP[r] + sy, sz), now);
        });
      }
      if (!ADD) {
        const n = bd(p),
          x0 = cx - rowW(p, n) / 2;
        outlines[p].forEach((o, k) => {
          const [sx, sy, sz] = slot(p, k);
          o.to.set(x0 + sx, TOP.b + sy, sz);
        });
      }
      const t = tokens[p];
      if (t) {
        const show = present(p);
        if (show && !t.shown) t.cur.set(cx, PUCK_Y, 0.1);
        t.shown = show;
        t.g.visible = show;
        t.to.set(cx, PUCK_Y, 0.1);
      }
      xr -= W2 + LANE_GAP;
    }
    for (let p = room + 1; p <= 3; p++) {
      lanes[p].present = false;
      for (const s of Object.values(lanes[p].slabs)) {
        s.shown = false;
        s.g.visible = false;
      }
      if (tokens[p]) tokens[p].shown = tokens[p].g.visible = false;
    }
    for (let p = top + 1; p <= room; p++) {
      const L = lanes[p],
        w = laneW[p],
        cx = xr - PAD - w / 2;
      L.present = false;
      L.x = cx - w / 2;
      L.w = w;
      for (const [part, s2] of Object.entries(L.slabs)) {
        const t2 = part === 'c' ? TOP.c + PAD : part === 'm' ? TOP.a + PAD : TOP.s + PAD,
          b2 = part === 'c' ? TOP.c - 10 - PAD : part === 'm' ? MAIN_BOT : SUM_BOT;
        s2.shown = true;
        s2.g.visible = true;
        s2.dormant = true;
        s2.to.set(cx, (t2 + b2) / 2, -0.4);
        s2.scTo.set(w + 2 * PAD, t2 - b2, 1);
      }
      if (tokens[p]) tokens[p].shown = tokens[p].g.visible = false;
      xr -= w + 2 * PAD + LANE_GAP;
    }
    const left = xr + LANE_GAP;
    // The line runs under every lane and the sign; the sign stands left of the bottom number
    barS.to.set((left - 5.2) / 2, LINE_Y, 0.2);
    barS.wTo = 5.2 - left;
    signS.to.set(left - 3, TOP.b - 5, 0.4);
    const hiY = (ADD ? TOP.c : TOP.a) + PAD + 0.5;
    const loY = PUCK_Y - 2.3;
    const tall = S.T === 2 ? 10.2 : 9; // a standing flat (or a carried cube) is ten deep
    bounds = new THREE.Box3(new V3(left - 5.6, loY, -0.5), new V3(0.5, hiY, tall));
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
  // Only the column being worked is open: its glass takes its place colour, the others frost over.
  // While a subtraction column is short, the lanes it can borrow through open too.
  function lockLook() {
    const W = work(),
      due = calling();
    for (const L of lanes) {
      const p = L.p,
        open = W >= 0 && (p === W || (due > 0 && p > W && p <= due));
      for (const [part, s] of Object.entries(L.slabs)) {
        const lit = open && part !== 'c';
        s.edges.material.color.set(lit ? PLACE[p] : 0x5aa9e6);
        s.edges.material.opacity = lit ? 1 : s.dormant ? 0.22 : 0.55;
        s.slab.material.opacity = s.dormant ? 0.1 : 0.26;
        s.veilTo = part === 'm' && !open && !S.done[p] && W >= 0 ? 0.55 : 0;
      }
    }
    for (const p of [0, 1, 2, 3])
      for (const pc of ['c', 'a', 'b'].flatMap((r) => R[p][r]))
        if (pc.mesh.material === MAT[p] || pc.mesh.material === WAITING[p]) pc.mesh.material = lanes[p].slabs.m.veilTo ? WAITING[p] : MAT[p];
    for (const t of tokens) if (t) t.dimTo = canPuck(t.p) ? 0 : 1;
    $('undo').disabled = !S.hist.length;
    $('reset').disabled = !S.hist.length;
  }
  const canPuck = (p) => (ADD ? phase() === 'fuse' && p === work() : p === dueBreak());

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
  const counts = () => R.map((r) => ({ c: r.c.length, a: r.a.length, b: r.b.length, s: r.s.length }));
  const snap = () =>
    S.hist.push({
      n: counts(),
      done: S.done.slice(),
      comb: S.comb.slice(),
      sumW: S.sumW.slice(),
      carryW: S.carryW.slice(),
      vals: S.vals.map((v) => v.slice()),
      diffW: S.diffW.slice(),
      tried: S.tried,
    });
  const rowAt = (p, r) => {
    const L = lanes[p];
    return new V3(L.x + L.w / 2, TOP[r] - 5, 1.5);
  };
  function uhUh(list, p, at = 0) {
    const now = performance.now() + at;
    for (const pc of list) pc.wig = now;
    if (!list.length && lanes[p].slabs.m) lanes[p].slabs.m.shake = now;
    vibrate([8, 40, 8]);
    requestRender();
  }
  function refuse(p) {
    const s = lanes[p]?.slabs.m;
    if (s) s.shake = performance.now();
    vibrate([8, 40, 8]);
    requestRender();
  }

  function laneTap(p) {
    const W = work();
    if (W < 0 || p !== W) return refuse(p);
    if (ADD) return combine(p);
    return take(p);
  }
  function puckTap(p) {
    const t = tokens[p];
    if (!t || !canPuck(p)) {
      if (t) t.shake = performance.now();
      if (!ADD && work() >= 0 && p > work() && p < dueBreak()) uhUh(R[p].a, p); // an empty column has nothing to break
      vibrate([8, 40, 8]);
      requestRender();
      return;
    }
    if (ADD) fuse(p);
    else breakOne(p);
  }

  // Addition: everything in the column slides below the line
  function combine(p) {
    if (S.comb[p]) {
      uhUh(R[p].s, p);
      say(`${nm(p, R[p].s.length)}. Too many to write in one place.`);
      return;
    }
    snap();
    const moving = [...R[p].a, ...R[p].b, ...R[p].c];
    moving.forEach((pc, i) => {
      pc.nextDelay = REDUCED ? 0 : Math.min(i * 40, 600);
    });
    R[p].s.push(...moving);
    R[p].a = [];
    R[p].b = [];
    R[p].c = [];
    S.comb[p] = true;
    const n = R[p].s.length,
      land = REDUCED ? 0 : Math.min(moving.length * 40, 600) + 650;
    if (n < 10) {
      S.done[p] = true;
      S.sumW[p] = n;
      S.fly = [{ role: `s-${p}`, src: () => rowAt(p, 's'), text: String(n), color: PLACE_CSS[p], wait: land }];
      say(`${nm(p, n)}.`);
      vibrate(14);
    } else {
      for (const pc of R[p].s) pc.wig = performance.now() + land;
      say(`${nm(p, n)}. Too many to write in one place.`);
      setTimeout(() => vibrate([8, 40, 8]), land);
    }
    after();
  }
  // Addition: ten pieces fuse into one of the next place, which rides up to that column's carry pocket
  function fuse(p) {
    snap();
    const now = performance.now(),
      ten = R[p].s.splice(0, 10),
      at = ten[0].to.clone();
    const COLLAPSE = REDUCED ? 0 : 320;
    ten.forEach((pc, k) => {
      if (p === 2) {
        // ten standing flats close up side by side into the cube they become
        pc.nextDelay = 0;
        retarget(pc, new V3(at.x + k, at.y, 0), now);
      } else if (p === 1) {
        // ten rods stack up toward you into the standing flat they become
        pc.nextDelay = 0;
        retarget(pc, new V3(at.x, at.y, k * 0.98), now);
      }
      pc.dying = now + COLLAPSE;
    });
    const big = newPiece(p + 1, at);
    big.appear = now + COLLAPSE;
    big.nextDelay = REDUCED ? 0 : COLLAPSE + 220;
    R[p + 1].c.push(big);
    for (const pc of R[p].s) pc.nextDelay = REDUCED ? 0 : COLLAPSE + 150;
    S.done[p] = true;
    S.sumW[p] = R[p].s.length;
    S.carryW[p + 1] = true;
    S.fly = [
      {
        role: `c-${p + 1}`,
        src: () => rowAt(p + 1, 'c'),
        text: '1',
        color: PLACE_CSS[p + 1],
        wait: REDUCED ? 0 : 1050,
      },
      {
        role: `s-${p}`,
        src: () => rowAt(p, 's'),
        text: String(S.sumW[p]),
        color: PLACE_CSS[p],
        wait: REDUCED ? 0 : 1250,
      },
    ];
    after();
    vibrate([10, 30, 10, 30, 10]);
    say(`Ten ${NAME[p][1]} make one ${NAME[p + 1][0]}. It goes to the ${NAME[p + 1][1]}. ${nm(p, S.sumW[p])} left.`);
  }

  // Subtraction: take the bottom number's count into its outlines; what is left drops below the line
  function take(p) {
    const need = bd(p),
      have = R[p].a.length;
    if (have < need) {
      const first = S.tried !== p;
      S.tried = p;
      uhUh(R[p].a, p);
      for (const o of outlines[p]) o.flash = performance.now();
      say(`${nm(p, have)}. Not enough to take ${need}.`);
      if (first) {
        lockLook();
        requestRender();
      }
      return;
    }
    snap();
    const takenPcs = R[p].a.splice(have - need, need);
    takenPcs.forEach((pc, i) => {
      setTaken(pc, true);
      pc.nextDelay = REDUCED ? 0 : Math.min(i * 70, 560);
    });
    R[p].b.push(...takenPcs);
    const left = R[p].a.splice(0);
    const t2 = REDUCED ? 0 : Math.min(need * 70, 560) + 380;
    left.forEach((pc, i) => {
      pc.nextDelay = t2 + (REDUCED ? 0 : Math.min(i * 30, 400));
    });
    R[p].s.push(...left);
    const n = left.length,
      blank = n === 0 && p > 0 && p >= answerLen();
    S.done[p] = true;
    S.diffW[p] = blank ? '' : n;
    S.fly = blank
      ? null
      : [
          {
            role: `d-${p}`,
            src: () => rowAt(p, 's'),
            text: String(n),
            color: PLACE_CSS[p],
            wait: REDUCED ? 0 : t2 + 650,
          },
        ];
    vibrate(14);
    say(need ? `Took ${need}. ${nm(p, n)} left.` : `${nm(p, n)}.`);
    after();
  }
  // Subtraction: one piece breaks into ten of the place to its right
  function breakOne(q) {
    snap();
    const now = performance.now(),
      old = R[q].a.pop(),
      at = old.cur.clone();
    old.dying = now;
    const fresh = [];
    for (let i = 0; i < 10; i++) {
      // the ten start exactly where the one was: a standing flat is ten rods stacked toward you, a rod ten ones
      const pos = at.clone().add(q === 2 ? new V3(0, 0, i) : new V3(0, -i, 0));
      const pc = newPiece(q - 1, pos);
      pc.nextDelay = REDUCED ? 0 : 260 + i * 35;
      fresh.push(pc);
    }
    R[q - 1].a.push(...fresh);
    S.vals[q].push(R[q].a.length);
    S.vals[q - 1].push(R[q - 1].a.length);
    const kq = S.vals[q].length - 1,
      kr = S.vals[q - 1].length - 1;
    S.fly = [
      {
        role: `r-${q}-${kq}`,
        src: () => rowAt(q, 'a'),
        text: String(R[q].a.length),
        color: PLACE_CSS[q],
        wait: REDUCED ? 0 : 350,
      },
      {
        role: `r-${q - 1}-${kr}`,
        src: () => rowAt(q - 1, 'a'),
        text: String(R[q - 1].a.length),
        color: PLACE_CSS[q - 1],
        wait: REDUCED ? 0 : 1050,
      },
    ];
    after();
    vibrate([10, 30, 10, 30, 10]);
    say(`One ${NAME[q][0]} became ten ${NAME[q - 1][1]}. ${nm(q - 1, R[q - 1].a.length)} now.`);
  }

  function after() {
    layout();
    drawRecord();
    requestRender();
    if (work() < 0) {
      const ans = ADD ? S.a + S.b : S.a - S.b;
      say(`${S.a} ${ADD ? 'plus' : 'minus'} ${S.b} is ${ans}.`);
    }
  }

  // Rebuild every piece from counts (start, undo)
  function rebuild(n) {
    for (const pc of [...pieces]) killPiece(pc);
    for (let p = 0; p <= 3; p++)
      for (const r of ['c', 'a', 'b', 's'])
        R[p][r] = Array.from({ length: n[p][r] }, () => newPiece(p, new V3(), !ADD && r === 'b'));
    layout();
    for (const pc of pieces) {
      pc.cur.copy(pc.to);
      pc.from.copy(pc.to);
      pc.mesh.position.copy(pc.to);
    }
    for (const L of lanes)
      for (const s of Object.values(L.slabs)) {
        s.cur.copy(s.to);
        s.sc.copy(s.scTo);
      }
    for (const t of tokens) if (t) t.cur.copy(t.to);
    for (const o of outlines.flat()) o.cur.copy(o.to);
    barS.cur.copy(barS.to);
    barS.w = barS.wTo;
    signS.cur.copy(signS.to);
    stepWorld(performance.now(), 0);
    drawRecord();
    ctx.syncBounds(bounds);
    requestRender();
  }
  function makeOutlines() {
    for (const o of outlines.flat()) group.remove(o.g);
    for (let p = 0; p <= 3; p++) {
      outlines[p] = [];
      if (ADD) continue;
      for (let k = 0; k < bd(p); k++) {
        const g = new THREE.Group();
        const line = new THREE.LineSegments(OUTLINE[p], OUT_MAT[p]);
        const fill = new THREE.Mesh(GEO[p], OUT_FILL[p]);
        fill.renderOrder = 3;
        g.add(line, fill);
        group.add(g);
        outlines[p].push({ g, cur: new V3(), to: new V3(), flash: -1e9 });
      }
    }
  }
  function start(a, b) {
    S.a = a;
    S.b = b;
    S.T = Math.max(len(a), len(b)) - 1;
    S.hist = [];
    S.fly = null;
    S.done = [false, false, false, false];
    S.comb = [false, false, false, false];
    S.sumW = [null, null, null, null];
    S.carryW = [false, false, false, false];
    S.vals = [0, 1, 2, 3].map((p) => (p <= S.T && !ADD ? [digit(a, p)] : []));
    S.diffW = [null, null, null, null];
    S.tried = -1;
    $('na').value = a;
    $('nb').value = b;
    recFresh = true;
    makeOutlines();
    planWidths();
    rebuild(
      [0, 1, 2, 3].map((p) => ({ c: 0, a: p <= S.T ? digit(a, p) : 0, b: ADD && p <= S.T ? digit(b, p) : 0, s: 0 })),
    );
  }

  // ── THE WRITTEN RECORD ── written only by the pieces
  function drawRecord() {
    const el = $('record');
    el.hidden = !S.rec;
    if (!S.rec) return;
    const TT = ADD ? S.T + 1 : S.T,
      cols = TT + 2,
      col = (p) => 2 + (TT - p);
    const cell = (row, c, v, cls = '', st = '', at = '') =>
      `<span class="${cls}" ${at} style="grid-row:${row};grid-column:${c};${st}">${v}</span>`;
    const tint = (p) => `color:${PLACE_CSS[p]};--pv-ink:${placeInk(p)};`;
    const pv = (p) => `data-pv-place="${p}"`;
    const num = (n, row, group2, explode) => {
      let o = '';
      for (let p = 0; p < len(n); p++)
        o += cell(row, col(p), digit(n, p), '', tint(p), pv(p) + (explode ? ' ' + explodeAttrs(n, group2) : ''));
      return o;
    };
    let h = '';
    const SM = 'calc(.62em + 6px)',
      BIG = 'calc(1.25em + 6px)';
    let rows;
    if (ADD) {
      rows = `${SM} ${BIG} ${BIG} ${BIG}`;
      for (let p = 1; p <= TT; p++)
        if (S.carryW[p]) h += cell(1, col(p), '1', 'sm', tint(p), `${pv(p)} data-role="c-${p}"`);
      h += num(S.a, 2, 'a', true) + cell(3, 1, '+', 'op') + num(S.b, 3, 'b', true);
      h += cell(4, 1, '', 'ln');
      for (let p = TT; p >= 0; p--) {
        const v = S.sumW[p];
        h += cell(4, col(p), v === null ? '' : v, 'ln', v === null ? '' : tint(p), `${pv(p)} data-role="s-${p}"`);
      }
    } else {
      rows = `${SM} ${SM} ${BIG} ${BIG} ${BIG}`;
      const plain = S.vals.every((v) => v.length <= 1);
      for (let p = 0; p <= S.T; p++) {
        const v = S.vals[p];
        v.forEach((val, k) => {
          const row = k === 0 ? 3 : 3 - k,
            cls = (k > 0 ? 'sm' : '') + (k < v.length - 1 ? ' x' : '');
          const at = pv(p) + (k > 0 ? ` data-role="r-${p}-${k}"` : plain ? ' ' + explodeAttrs(S.a, 'a') : '');
          h += cell(row, col(p), val, cls.trim(), tint(p), at);
        });
      }
      h += cell(4, 1, '−', 'op') + num(S.b, 4, 'b', true);
      h += cell(5, 1, '', 'ln');
      for (let p = TT; p >= 0; p--) {
        const v = S.diffW[p];
        h += cell(
          5,
          col(p),
          v === null ? '' : v,
          'ln',
          v === null || v === '' ? '' : tint(p),
          `${pv(p)} data-role="d-${p}"`,
        );
      }
    }
    el.innerHTML = `<div class="col" style="grid-template-columns:repeat(${cols},auto);grid-template-rows:${rows}" aria-label="Written record">${h}</div>`;
    animateRecord(el);
  }
  // What was just written arrives: a new digit pops in (or flies in from the pieces); a crossed-out digit is struck
  let recSeen = new Set(),
    recFresh = true;
  function animateRecord(el) {
    const seen = new Set(),
      fly = S.fly;
    S.fly = null;
    const jobs =
      fly && !recFresh && !REDUCED
        ? fly.map((j) => ({
            ...j,
            targets: [...el.querySelectorAll(`[data-role="${j.role}"]`)].filter((t) => t.textContent.trim()),
          }))
        : [];
    const flying = jobs.flatMap((j) => j.targets);
    el.querySelectorAll('.col > span').forEach((c) => {
      const k = `${c.style.gridRow}|${c.style.gridColumn}|${c.textContent}|${c.className}`;
      seen.add(k);
      if (flying.includes(c) || recFresh || recSeen.has(k) || REDUCED || !c.textContent.trim()) return;
      c.classList.add(c.classList.contains('x') ? 'fresh' : 'new');
    });
    recSeen = seen;
    recFresh = false;
    for (const j of jobs) if (j.targets.length) flyChips(el, j);
  }
  function screenAt(v) {
    const r = canvas.getBoundingClientRect(),
      q = ctx.project(v);
    return { x: r.left + ((q.x + 1) / 2) * r.width, y: r.top + ((1 - q.y) / 2) * r.height };
  }
  function flyChips(el, job) {
    const { targets, src, text, color, wait } = job;
    const tr = targets[0].getBoundingClientRect();
    const tx = (tr.left + tr.right) / 2,
      ty = (tr.top + tr.bottom) / 2,
      fs = getComputedStyle(targets[0]).fontSize;
    targets.forEach((t) => {
      t.style.visibility = 'hidden';
    });
    const from = screenAt(src());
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
      { duration: 900, delay: wait, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'both' },
    );
    const land = () => {
      chip.remove();
      targets.forEach((t) => {
        t.style.visibility = '';
        t.classList.remove('new');
        void t.offsetWidth;
        t.classList.add('new');
      });
    };
    a.onfinish = land;
    a.oncancel = land;
  }

  // ── PICKING ──
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitables = () => [...slabList().map((s) => s.slab), ...tokenList().map((t) => t.puck)];
  function pick(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const controls = hitables();
    // pucks first: a puck sits on the glass's edge
    const hits = raycaster.intersectObjects(controls, false);
    const hit = hits.find((h2) => h2.object.userData.act === 'puck') || hits[0];
    if (hit) return hit.object.userData;
    return ctx.nearest(controls, cx, cy, 16)?.userData ?? null;
  }
  let downAt = null;
  function onPointerDown(e) {
    if (!e.isPrimary || e.button !== 0) return;
    downAt = { x: e.clientX, y: e.clientY, hit: pick(e.clientX, e.clientY) };
  }
  function onPointerUp(e) {
    const d0 = downAt;
    downAt = null;
    if (!d0 || !d0.hit || Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 12) return; // a pinch or drag is not a tap
    const hit = pick(e.clientX, e.clientY);
    if (hit && (hit.act !== d0.hit.act || hit.p !== d0.hit.p)) return;
    if (d0.hit.act === 'lane') laneTap(d0.hit.p);
    else puckTap(d0.hit.p);
  }
  function onPointerMove(e) {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const hit = pick(e.clientX, e.clientY);
    canvas.style.cursor = hit ? 'pointer' : '';
    for (const t of tokenList()) {
      const h2 = !!(hit && hit.act === 'puck' && hit.p === t.p);
      if (h2 !== t.hover) {
        t.hover = h2;
        requestRender();
      }
    }
  }

  // ── KEYBOARD ── O, T, H, K work a column; Shift + the letter taps that column's puck
  on('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, [data-pv-explode]')) return;
    const k = e.key.toLowerCase(),
      p = { o: 0, t: 1, h: 2, k: 3 }[k];
    let handled = true;
    if (p !== undefined) e.shiftKey ? puckTap(p) : laneTap(p);
    else if (k === 'z' && (e.metaKey || e.ctrlKey)) undo();
    else handled = false;
    if (handled) e.preventDefault();
  });

  // ── CONTROLS ──
  function undo() {
    const h = S.hist.pop();
    if (!h) return;
    Object.assign(S, {
      done: h.done,
      comb: h.comb,
      sumW: h.sumW,
      carryW: h.carryW,
      vals: h.vals,
      diffW: h.diffW,
      tried: h.tried,
      fly: null,
    });
    rebuild(h.n);
  }
  $('undo').addEventListener('click', undo);
  $('reset').addEventListener('click', () => start(S.a, S.b));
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
    const A = $('na'),
      B = $('nb');
    const a = parseInt(A.value, 10),
      b = parseInt(B.value, 10);
    const bad = (el) => {
      el.classList.remove('bad');
      void el.offsetWidth;
      el.classList.add('bad');
      vibrate([8, 40, 8]);
    };
    [A, B].forEach((el) => el.classList.remove('bad'));
    if (!(a >= 1 && a <= 999)) return bad(A);
    if (!(b >= 1 && b <= 999)) return bad(B);
    if (!ADD && b > a) return bad(B);
    if (a === S.a && b === S.b) return;
    start(a, b);
  }
  for (const id of ['na', 'nb']) {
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
    const elapsed = previousFrame === undefined ? dt : Math.max(0, (now - previousFrame) / 1000);
    previousFrame = now;
    const k = REDUCED ? 1 : 1 - Math.exp(-13 * elapsed);
    const ease = (s, to, sc, scTo) => {
      if (s.distanceToSquared(to) > 1e-6 || (sc && sc.distanceToSquared(scTo) > 1e-6)) {
        s.lerp(to, k);
        if (sc) sc.lerp(scTo, k);
        moving = true;
      }
    };
    for (const L of lanes)
      for (const s of Object.values(L.slabs)) {
        if (!s.shown) continue;
        ease(s.cur, s.to, s.sc, s.scTo);
        const sx = shakeX(s.shake, now);
        if (sx) moving = true;
        s.g.position.set(s.cur.x + sx, s.cur.y, s.cur.z);
        s.slab.scale.copy(s.sc);
        s.edges.scale.copy(s.sc);
        s.veil.scale.set(s.sc.x, s.sc.y, 1);
        const vo = s.veil.material.opacity;
        if (Math.abs(vo - s.veilTo) > 0.003) {
          s.veil.material.opacity = vo + (s.veilTo - vo) * k;
          moving = true;
        } else s.veil.material.opacity = s.veilTo;
        s.veil.visible = s.veil.material.opacity > 0.003;
      }
    ease(barS.cur, barS.to);
    if (Math.abs(barS.w - barS.wTo) > 1e-3) {
      barS.w += (barS.wTo - barS.w) * k;
      moving = true;
    } else barS.w = barS.wTo;
    bar.position.copy(barS.cur);
    bar.scale.set(barS.w, 1, 1);
    ease(signS.cur, signS.to);
    sign.position.copy(signS.cur);
    const callP = calling();
    for (const t of tokenList()) {
      ease(t.cur, t.to);
      // "Pick me": every 1.6 s the due puck swells and wobbles
      const cyc = (now % 1600) / 1600,
        call = t.p === callP && !REDUCED && cyc < 0.42 ? Math.sin((cyc / 0.42) * Math.PI) : 0;
      if (t.p === callP && !REDUCED) moving = true;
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
      t.face.material.opacity = 1 - 0.6 * t.dim;
    }
    for (const o of outlines.flat()) {
      ease(o.cur, o.to);
      const tf = (now - o.flash) / 650,
        fl = tf >= 0 && tf < 1 && !REDUCED ? Math.sin(tf * Math.PI * 3) * (1 - tf) : 0;
      if (tf < 1) moving = true;
      o.g.position.copy(o.cur);
      o.g.position.x += 0.35 * fl;
    }
    // Which lane each top-number piece is in (so a refusing lane shakes with its pieces)
    const inLane = new Map();
    for (const L of lanes) for (const r of ['a', 'b', 'c']) for (const pc of R[L.p][r]) inLane.set(pc, L.p);
    for (const pc of [...pieces]) {
      const t = (now - pc.t0 - pc.delay) / pc.dur;
      if (t >= 1) pc.cur.copy(pc.to);
      else if (t > 0) {
        const e = easeMove(t);
        pc.cur.lerpVectors(pc.from, pc.to, e);
        pc.cur.z += Math.sin(Math.PI * e) * pc.arc;
        moving = true;
      } else moving = true;
      if (pc.appear >= 0) {
        const ta = (now - pc.appear) / 260;
        pc.mesh.visible = ta >= 0;
        const s = ta >= 0 && ta < 1 && !REDUCED ? 0.7 + 0.3 * easeMove(ta) + 0.12 * Math.sin(ta * Math.PI) : 1;
        pc.mesh.scale.setScalar(s);
        if (ta < 1) moving = true;
      }
      if (pc.dying >= 0 && now >= pc.dying) {
        const td = (now - pc.dying) / 200;
        if (td >= 1 || REDUCED) {
          killPiece(pc);
          moving = true;
          continue;
        }
        pc.mesh.scale.setScalar(1 + 0.12 * Math.sin(td * Math.PI) - td * 0.9);
        moving = true;
      } else if (pc.dying >= 0) moving = true;
      const ln = inLane.get(pc),
        sx = ln === undefined ? 0 : shakeX(lanes[ln].slabs.m.shake, now);
      const tw = pc.wig === undefined ? 1 : (now - pc.wig) / 650;
      const wig = tw >= 0 && tw < 1 && !REDUCED ? 0.5 * Math.sin(tw * Math.PI * 6) * (1 - tw) : 0;
      if (tw < 1) moving = true;
      pc.mesh.position.set(pc.cur.x + sx + wig, pc.cur.y, pc.cur.z);
      pc.mesh.rotation.z = wig * 0.05;
    }
    return moving;
  }

  start(S.a, S.b);

  const writtenAnswer = () => {
    const w = ADD ? S.sumW : S.diffW;
    let s = '';
    for (let p = 3; p >= 0; p--) if (w[p] !== null && w[p] !== '') s += w[p];
    return s;
  };
  return {
    bounds: () => bounds,
    unitMeshes: () => R[0].a.map((pc) => pc.mesh),
    faceForward: true,
    ...FLATS_VIEW,
    focusParts: () => machineParts(bounds),
    // Largest tray including the final carry. Keep the room steady for
    // the entire problem sequence, even going from 7 + 5 to 999 + 999.
    launchBounds() {
      const columns = ADD ? 4 : 3;
      let span = 6.1 + (columns - 1) * LANE_GAP;
      for (let p = 0; p < columns; p++) {
        const most = !ADD && p === 2 ? 9 : 19;
        span += 2 * PAD + Math.max(MIN_W[p], rowW(p, most));
      }
      const b = bounds.clone(), mid = (b.min.x + b.max.x) / 2;
      b.min.x = mid - span / 2;
      b.max.x = mid + span / 2;
      return b;
    },
    prepare() {
      // big enough to read its picture on any screen, and never smaller than a fingertip
      for (const t of tokenList()) ctx.sizeHandle(t.g, 3.5, Math.max(46, 3.7 / ctx.unitsPerPixel(t.g.position)), t.pulse, true);
    },
    save: () => ({
      kind,
      a: S.a,
      b: S.b,
      rec: S.rec,
      work: work(),
      phase: phase(),
      calling: calling(),
      rows: counts().slice(0, 4),
      written: ADD
        ? { carry: S.carryW.slice(), sum: S.sumW.slice(), answer: writtenAnswer() }
        : { vals: S.vals.map((v) => v.slice()), diff: S.diffW.slice(), answer: writtenAnswer() },
      colors: colorsOn(),
    }),
    targets: () =>
      Object.fromEntries(
        hitables().map((o) => [
          o.userData.act + o.userData.p + (o.userData.part ? o.userData.part : ''),
          group.worldToLocal(o.getWorldPosition(new V3())),
        ]),
      ),
    tick: stepWorld,
  };
}
