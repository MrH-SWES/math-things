// Math Things. — Multiplication Machine (Garden). Same pieces, glass, pucks and written record as the
// Addition and Subtraction Machines (algorithm-machine.js); the arithmetic lives in multiplication-model.js.
//
// a (up to 3 digits) × b (up to 2 digits), worked as on paper and shown as an OPEN AREA MODEL: one glass
// cell for each digit of a beside each digit of b. Cells are not to scale (234 cubes would not fit), but
// every piece is: one Garden unit is one, and "small things are small, zoom instead".
//
//   the factors   the open area model stands left of the machine: a's pieces on the rail over their
//                 column, b's beside their row
//   tap a cell    its pieces fall into the work bin of their place: tens × ones make tens,
//                 tens × hundreds make thousands, raw (6 × 3 tens = 18 tens, not 1 hundred 8 tens)
//   ten or more   the bin will not settle ("uh uh"); the puck under that place calls "pick me";
//                 each tap fuses ten into one piece of the next place, which rides into its bin
//   by itself     what is left settles onto the row's shelf and is written; what was carried into the
//                 next bin is written small above that digit of a
//   row 2         multiplies by tens: its 0 comes first, from the empty ones bin (tap it)
//   the sum       tap each place, ones first: the carry and both shelves slide under the line, as in the
//                 Addition Machine; ten or more fuse and ride up to the next place's bin
//
// Ones first; only what is due is open. Undo steps back one move. Screen-aligned: X right, Y up, Z toward
// you. A standing flat is ten deep; a thousand cube is ten; ten thousand cubes stack up into the
// ten-thousand, a tower 10 m tall.

import { installPlaceValue, placeInk, explodeAttrs } from './place-value.js';
import { CUBE_EDGE as CUBE, INSET as G, FLATS_VIEW } from './units.js';
import { machineParts } from './focus.js';
import * as M from './multiplication-model.js';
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

// ── PLACE VALUE ── ones red, tens blue, hundreds gold, thousands green, ten-thousands orange
const PLACE = [0xdc143c, 0x4169e1, 0xffd700, 0x4cbb17, 0xff7f00];
const PLACE_CSS = ['#DC143C', '#4169E1', '#FFD700', '#4CBB17', '#FF7F00'];
const NAME = [
  ['one', 'ones'],
  ['ten', 'tens'],
  ['hundred', 'hundreds'],
  ['thousand', 'thousands'],
  ['ten-thousand', 'ten-thousands'],
];
const nm = (p, n) => `${n} ${NAME[p][n === 1 ? 0 : 1]}`;
const { PW, PH, slot, extent, BIN_ACROSS } = M;

export function mountMultiplication(ctx) {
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
<input id="na" class="num-input" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" spellcheck="false" aria-label="First factor, 1 through 999">
<span class="op" aria-hidden="true">×</span>
<input id="nb" class="num-input" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" spellcheck="false" aria-label="Second factor, 1 through 99">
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
  const PAD = 0.8,
    LANE_GAP = 2.4;

  // ── MATERIALS ──
  function enamelMaterial(color, ghost) {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12 });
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
  const metalMat = new THREE.MeshPhysicalMaterial({ color: 0xc4c6cb, metalness: 1, roughness: 0.3, anisotropy: 0.6 });
  // Local origin at a piece's top-left cell corner, so seams fall on whole units
  function pieceGeo(w, h, d = CUBE) {
    return new RoundedBoxGeometry(w - 2 * G, h - 2 * G, d, 3, 0.09).translate(w / 2, -h / 2, d / 2);
  }
  // A flat stands on its edge: one wide, ten tall, ten deep. The ten-thousand is ten thousand cubes stacked up.
  const GEO = [pieceGeo(1, 1), pieceGeo(1, 10), pieceGeo(1, 10, 10 - 2 * G), pieceGeo(10, 10, 10 - 2 * G), pieceGeo(10, 10, 100 - 2 * G)];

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
  // A number printed on the board, `height` units tall; one colour, or one ink per place
  function label(text, height, color) {
    const aspect = 0.62 * text.length + 0.3;
    const tex = makeTex(`lbl:${text}:${color}`, Math.round(128 * aspect), 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.font = '700 104px Lexend, system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = color;
      g.fillText(text, w / 2, h / 2 + 6);
    });
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(height * aspect, height),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }),
    );
    m.renderOrder = 7;
    return m;
  }

  // ── GLASS ──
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
  function makeSlab(data, parent = group) {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(slabGeo, glassMat());
    slab.renderOrder = 1;
    slab.userData = data;
    const edges = new THREE.LineSegments(
      edgeGeo,
      new THREE.LineBasicMaterial({ color: 0x5aa9e6, transparent: true, opacity: 0.55, toneMapped: false }),
    );
    edges.renderOrder = 2;
    const veil = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0xf6f4f0, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
    );
    veil.position.z = 0.3;
    veil.renderOrder = 6;
    g.add(slab, edges, veil);
    parent.add(g);
    return { g, slab, edges, veil, cur: new V3(), to: new V3(), sc: new V3(1, 1, 1), scTo: new V3(1, 1, 1), veilTo: 0, shake: -1e9 };
  }
  function placeSlab(s, x0, y0, x1, y1, snap) {
    s.to.set((x0 + x1) / 2, (y0 + y1) / 2, -0.4);
    s.scTo.set(x1 - x0, y1 - y0, 1);
    if (snap) {
      s.cur.copy(s.to);
      s.sc.copy(s.scTo);
    }
  }

  // ── PUCKS ── ten of a place become one of the next
  function puckIcon(p) {
    return makeTex(`puck:mul:${p}`, 256, 256, (g) => {
      g.clearRect(0, 0, 256, 256);
      const r = (x, y2, w, h, c) => {
        g.fillStyle = c;
        g.beginPath();
        g.roundRect(x, y2, w, h, 4);
        g.fill();
      };
      const cube = (x, y2, s, c, dark) => {
        r(x, y2, s, s, c);
        g.fillStyle = dark;
        g.beginPath();
        g.moveTo(x, y2);
        g.lineTo(x + s / 4, y2 - s / 4);
        g.lineTo(x + s * 1.25, y2 - s / 4);
        g.lineTo(x + s, y2);
        g.closePath();
        g.fill();
        g.beginPath();
        g.moveTo(x + s, y2);
        g.lineTo(x + s * 1.25, y2 - s / 4);
        g.lineTo(x + s * 1.25, y2 + s * 0.75);
        g.lineTo(x + s, y2 + s);
        g.closePath();
        g.fill();
      };
      const one = (x, q) => {
        if (q === 4) {
          r(x + 8, 46, 34, 124, PLACE_CSS[4]);
          g.fillStyle = '#C25E00';
          g.fillRect(x + 8, 46, 34, 10);
        } else if (q === 3) cube(x, 92, 56, PLACE_CSS[3], '#2F8A0E');
        else if (q === 2) r(x, 80, 70, 70, PLACE_CSS[2]);
        else r(x + 26, 62, 16, 106, PLACE_CSS[1]);
      };
      const ten = (x, q) => {
        for (let i = 0; i < 10; i++) {
          if (q === 4) r(x + 10, 160 - i * 11, 30, 10, PLACE_CSS[3]);
          else if (q === 3) r(x + i * 4.5, 80 + i * 4.5, 34, 34, PLACE_CSS[2]);
          else if (q === 2) r(x + i * 7.2, 80, 5.6, 70, PLACE_CSS[1]);
          else r(x + (i % 2) * 18, 62 + Math.floor(i / 2) * 22, 15, 17, PLACE_CSS[0]);
        }
      };
      ten(p === 0 ? 56 : p === 1 ? 34 : p === 2 ? 40 : 60, p + 1);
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
      one(p === 0 ? 150 : p === 3 ? 168 : 158, p + 1);
    });
  }
  const tokens = [];
  for (const p of [0, 1, 2, 3]) {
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
    tokens[p] = { p, g, puck, face, cur: new V3(), to: new V3(), s: 1, sVel: 0, hover: false, shake: -1e9, dim: 0, dimTo: 0, shown: false };
  }
  const tokenList = () => tokens.filter((t) => t && t.shown);

  // The line over the answer, and the sign beside the second shelf
  const bar = new THREE.Mesh(new RoundedBoxGeometry(1, 0.34, 0.3, 2, 0.12), metalMat);
  bar.castShadow = true;
  group.add(bar);
  const signTex = makeTex('sign:mul+', 128, 128, (g) => {
    g.strokeStyle = '#5c5c61';
    g.lineWidth = 18;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(24, 64);
    g.lineTo(104, 64);
    g.moveTo(64, 24);
    g.lineTo(64, 104);
    g.stroke();
  });
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 5),
    new THREE.MeshBasicMaterial({ map: signTex, transparent: true, depthWrite: false, toneMapped: false }),
  );
  group.add(sign);

  // ── PIECES ──
  const pieces = new Set();
  const easeMove = (t) => 1 - Math.pow(1 - t, 4);
  function newPiece(p, pos) {
    const mesh = new THREE.Mesh(GEO[p], MAT[p]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.copy(pos);
    group.add(mesh);
    const pc = { p, mesh, cur: pos.clone(), from: pos.clone(), to: pos.clone(), t0: 0, delay: 0, dur: 1, arc: 0, dying: -1, appear: -1, nextDelay: null, wig: undefined };
    pieces.add(pc);
    return pc;
  }
  function killPiece(pc) {
    group.remove(pc.mesh);
    pieces.delete(pc);
  }
  function retarget(pc, to, now) {
    if (pc.to.distanceToSquared(to) < 1e-6 && pc.nextDelay === null) return;
    const far = pc.cur.distanceTo(to);
    pc.from.copy(pc.cur);
    pc.to.copy(to);
    pc.t0 = now;
    pc.delay = pc.nextDelay ?? 0;
    pc.nextDelay = null;
    pc.dur = REDUCED ? 1 : clamp(260 + far * 16, 300, 760);
    pc.arc = REDUCED ? 0 : Math.min(3.2, far * 0.12);
    if (REDUCED) {
      pc.cur.copy(to);
      pc.from.copy(to);
    }
  }

  // ── STATE ──
  let S = M.createProblem(134, 26);
  let hist = [];
  let showRec = true;
  // Piece lists, by band and place: w work bins (and the sum's carry pockets), p0 p1 the shelves, a the answer
  const BANDS = ['w', 'p0', 'p1', 'a'];
  const R = Object.fromEntries(BANDS.map((b) => [b, [[], [], [], [], [], []]]));
  const count = (S2) => ({ w: S2.W, p0: S2.P[0], p1: S2.P[1], a: S2.A });

  // ── LAYOUT (planned once per problem, for its biggest moment, so nothing ever jumps) ──
  let LY = null;
  const lanes = [0, 1, 2, 3, 4].map((p) => ({ p, x: 0, w: 10, present: false, slabs: {} }));
  for (const L of lanes) for (const part of ['w', 'm', 'a']) L.slabs[part] = makeSlab({ act: 'lane', p: L.p, part });
  const board = new THREE.Group();
  group.add(board);
  let cellSlabs = []; // { r, j, q, slab, text }
  let railPieces = [];
  let bounds = new THREE.Box3();

  function planLayout() {
    const most = M.plan(S.a, S.b);
    const TWO = S.Tb === 1;
    const top = S.L - 1;
    // lane widths and the work band's height
    let wH = 10,
      maxZ = 1.5;
    const laneW = [];
    for (let q = 0; q <= top; q++) {
      const ew = extent(q, most.W[q], BIN_ACROSS[q]);
      let w = Math.max(q === 0 ? 3 : 10, ew.w);
      wH = Math.max(wH, ew.h);
      maxZ = Math.max(maxZ, ew.z);
      for (const n of [most.P[0][q], most.P[1][q], most.A[q]]) {
        const e = extent(q, n);
        w = Math.max(w, e.w);
        maxZ = Math.max(maxZ, e.z);
      }
      laneW[q] = w;
    }
    const TOP = { w: 0 };
    let y = -wH - 2 * PAD - 1.4;
    let LINE_Y, BOT;
    if (TWO) {
      TOP.p0 = y;
      y -= 11.2;
      TOP.p1 = y;
      y -= 10 + PAD;
      const MAIN_BOT = y;
      LINE_Y = y - 1.5;
      TOP.a = LINE_Y - 1.5 - PAD;
      BOT = TOP.a - 10 - PAD;
      Object.assign(TOP, { MAIN_BOT });
    } else {
      LINE_Y = y + PAD + 0.2;
      TOP.p0 = LINE_Y - 1.5 - PAD;
      BOT = TOP.p0 - 10 - PAD;
    }
    const PUCK_Y = BOT - 2.9;
    // lanes, right to left from the ones
    let xr = 0;
    for (let q = 0; q <= 4; q++) {
      const L = lanes[q];
      L.present = q <= top;
      for (const s of Object.values(L.slabs)) s.g.visible = false;
      if (tokens[q]) tokens[q].shown = tokens[q].g.visible = false;
      if (!L.present) continue;
      const w = laneW[q];
      L.w = w;
      L.x = xr - PAD - w;
      const x0 = xr - 2 * PAD - w;
      placeSlab(L.slabs.w, x0, -wH - PAD, xr, TOP.w + PAD, true);
      L.slabs.w.g.visible = true;
      if (TWO) {
        placeSlab(L.slabs.m, x0, TOP.MAIN_BOT, xr, TOP.p0 + PAD, true);
        placeSlab(L.slabs.a, x0, BOT, xr, TOP.a + PAD, true);
        L.slabs.a.g.visible = true;
      } else placeSlab(L.slabs.m, x0, BOT, xr, TOP.p0 + PAD, true);
      L.slabs.m.g.visible = true;
      const t = tokens[q];
      if (t && q < top) {
        t.shown = t.g.visible = true;
        t.to.set(L.x + w / 2, PUCK_Y, 0.1);
        t.cur.copy(t.to);
      }
      xr -= w + 2 * PAD + LANE_GAP;
    }
    const left = xr + LANE_GAP;
    bar.position.set((left - 5.2) / 2, LINE_Y, 0.2);
    bar.scale.set(5.2 - left, 1, 1);
    sign.visible = TWO;
    if (TWO) sign.position.set(left - 3, TOP.p1 - 5, 0.4);
    LY = { TOP, wH, LINE_Y, BOT, PUCK_Y, left, maxZ };
    // The open area model stands to the left of the machine, its top level with the bins'
    buildBoard();
    board.position.set(left - 7, TOP.w + PAD + 2 - LY.boardTop, 0);
    for (const c of cellSlabs) c.at.add(board.position);
    const bTop = TOP.w + PAD + 2,
      bLeft = board.position.x + LY.boardLeft,
      bBot = Math.min(PUCK_Y - 2.3, board.position.y - 0.5);
    bounds = new THREE.Box3(new V3(bLeft, bBot, -0.5), new V3(0.5, bTop, Math.max(maxZ, 10.2)));
  }

  // ── THE OPEN AREA MODEL ── a's digits across, b's down; a cell for each pair of nonzero digits.
  // Not to scale (the cells are all about the same size), but its pieces are.
  const CW = [12, 12.5, 13],
    RH = 11.5,
    GAP = 0.5,
    RAIL = 11.5;
  function clearBoard() {
    for (const o of [...board.children]) board.remove(o);
    cellSlabs = [];
    railPieces = [];
  }
  function buildBoard() {
    clearBoard();
    const cols = [0, 1, 2].filter((j) => j <= S.Ta && S.da[j] > 0);
    const rows = [0, 1].filter((r) => r <= S.Tb && S.db[r] > 0);
    const yB = 0; // built with its right edge at x = 0 and its bottom at y = 0, then moved beside the machine
    const colX = {},
      rowY = {};
    let x = 0;
    for (const j of cols) {
      colX[j] = [x - CW[j], x];
      x -= CW[j] + GAP;
    }
    const cellsLeft = x + GAP;
    let y = yB;
    for (const r of rows) {
      rowY[r] = [y, y + RH];
      y += RH + GAP;
    }
    const cellsTop = y - GAP;
    // rails: a metal plate under each factor's pieces
    const plate = (x0, y0, x1, y1) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(x1 - x0, y1 - y0, 0.3, 2, 0.1), metalMat);
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, -0.35);
      m.receiveShadow = true;
      board.add(m);
    };
    const railTop = [cellsTop + GAP, cellsTop + GAP + RAIL];
    const railLeft = [cellsLeft - GAP - RAIL, cellsLeft - GAP];
    plate(cellsLeft, railTop[0], 0, railTop[1]);
    plate(railLeft[0], yB, railLeft[1], cellsTop);
    // a's pieces stand on the top rail over their column, side by side; b's lie beside their row
    const put = (q, n, cx, cyTop) => {
      const w = n * PW[q] + (q === 0 ? 0 : 0);
      for (let k = 0; k < n; k++) {
        const mesh = new THREE.Mesh(GEO[q], MAT[q]);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.position.set(cx - w / 2 + k, cyTop, 0);
        board.add(mesh);
        railPieces.push({ q, mesh });
      }
    };
    for (const j of cols) {
      const [x0, x1] = colX[j],
        cx = (x0 + x1) / 2;
      put(j, S.da[j], cx, j === 0 ? railTop[0] + 1.6 : railTop[0] + 10.6);
      const lb = label(String(S.da[j] * 10 ** j), 2.6, placeInk(j));
      lb.position.set(cx, railTop[1] + (j === 0 ? 1.9 : 6.5), 0.2);
      board.add(lb);
    }
    for (const r of rows) {
      const [y0, y1] = rowY[r],
        cx = (railLeft[0] + railLeft[1]) / 2;
      put(r, S.db[r], cx, r === 0 ? (y0 + y1) / 2 + 0.5 : (y0 + y1) / 2 + 5);
      const text = String(S.db[r] * 10 ** r);
      const lb = label(text, 2.6, placeInk(r));
      lb.position.set(railLeft[0] - 1 - (0.62 * text.length + 0.3) * 1.3, (y0 + y1) / 2, 0.2);
      board.add(lb);
    }
    // the cells
    for (const r of rows)
      for (const j of cols) {
        const s = makeSlab({ act: 'cell', r, j }, board);
        const [x0, x1] = colX[j],
          [y0, y1] = rowY[r];
        placeSlab(s, x0, y0, x1, y1, true);
        const value = M.cellValue(S, r, j);
        const text = label(String(value), String(value).length > 4 ? 2.4 : 2.9, '#1d1d1f');
        text.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0.3);
        text.visible = false;
        board.add(text);
        const ask = label('?', 2.9, '#a2a5ab');
        ask.position.copy(text.position);
        ask.visible = false;
        board.add(ask);
        cellSlabs.push({ r, j, q: r + j, s, text, ask, at: new V3((x0 + x1) / 2, (y0 + y1) / 2, 0) });
      }
    LY.boardTop = railTop[1] + 8.5;
    LY.boardLeft = Math.min(railLeft[0] - 2 - 4.5, cellsLeft);
  }

  // ── WHERE PIECES GO ──
  function bandOrigin(band, q) {
    const L = lanes[q];
    const top = band === 'w' ? LY.TOP.w : band === 'p0' ? LY.TOP.p0 : band === 'p1' ? LY.TOP.p1 : LY.TOP.a;
    return { x: L.x, top, w: L.w };
  }
  function layoutBand(band, q, now) {
    const list = R[band][q];
    if (!list.length) return;
    const across = band === 'w' ? BIN_ACROSS[q] : 99;
    const o = bandOrigin(band, q);
    const e = extent(q, list.length, across);
    const x0 = o.x + (o.w - e.w) / 2;
    list.forEach((pc, k) => {
      const [sx, sy, sz] = slot(q, k, across);
      retarget(pc, new V3(x0 + sx, o.top + sy, sz), now);
    });
  }
  function layoutAll(now = performance.now()) {
    for (const band of BANDS) for (let q = 0; q < 6; q++) if (q < S.L) layoutBand(band, q, now);
  }
  const bandAt = (band, q) => {
    const o = bandOrigin(band, q);
    return new V3(o.x + o.w / 2, o.top - 5, 1.5);
  };

  // The boxes whose numbers have been asked for
  const asked = new Set();

  // ── LOOK: only what is due is open ──
  function lockLook() {
    const d = S.due;
    for (const c of cellSlabs) {
      const due = d.act === 'cell' && d.r === c.r && d.j === c.j,
        done = S.cells[c.r][c.j];
      c.s.edges.material.color.set(due || done ? PLACE[c.q] : 0x5aa9e6);
      c.s.edges.material.opacity = due ? 1 : done ? 0.7 : 0.45;
      c.s.veilTo = due || done ? 0 : 0.45;
      // A box's own answer waits behind a question mark until it is tapped for, and goes away with the eye.
      const key = `${c.r},${c.j}`;
      c.text.visible = done && showRec && asked.has(key);
      c.ask.visible = done && showRec && !asked.has(key);
      c.due = due;
    }
    for (const L of lanes) {
      if (!L.present) continue;
      const p = L.p;
      const into = (d.act === 'cell' && d.q === p) || (d.act === 'puck' && d.band === 'w' && d.q === p);
      const laneDue = d.act === 'lane' && d.q === p;
      const sumDue = laneDue && d.why === 'sum';
      for (const [part, s] of Object.entries(L.slabs)) {
        const lit = (part === 'w' && (into || laneDue)) || (sumDue && part !== 'w') || (d.act === 'puck' && d.band === 'a' && d.q === p && part === 'a');
        s.edges.material.color.set(lit ? PLACE[p] : 0x5aa9e6);
        s.edges.material.opacity = lit ? 1 : 0.55;
        // Row 2 makes nothing loose: its empty ones bin closes once its 0 is written
        s.veilTo = part === 'w' && p === 0 && S.zero[1] && S.phase === 'rows' ? 0.55 : 0;
      }
    }
    for (const t of tokens) if (t) t.dimTo = d.act === 'puck' && d.q === t.p ? 0 : 1;
    $('undo').disabled = !hist.length;
    $('reset').disabled = !hist.length;
  }

  // ── MOVES ──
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
  let fly = [];
  function refuse(s) {
    if (s) s.shake = performance.now();
    vibrate([8, 40, 8]);
    requestRender();
  }
  function move(m, shake) {
    const before = M.clone(S);
    const res = M.act(S, m);
    if (!res.ok) {
      // a bin that is too full says so again
      if (S.due.act === 'puck') wiggle(S.due.band === 'w' ? 'w' : 'a', S.due.q, 0);
      if (shake) shake.shake = performance.now();
      return refuse(null);
    }
    hist.push(before);
    play(res.events);
  }
  function wiggle(band, q, at) {
    const now = performance.now() + at;
    for (const pc of R[band][q]) pc.wig = now;
  }

  // Replay the model's events as pieces moving, in order, on one clock
  function play(events) {
    const now = performance.now();
    let t = 0;
    const T = (ms) => (REDUCED ? 0 : ms);
    for (const e of events) {
      if (e.type === 'harvest') {
        const c = cellSlabs.find((c2) => c2.r === e.r && c2.j === e.j);
        const st = Math.min(40, 600 / Math.max(1, e.n));
        const from = c.at.clone();
        for (let i = 0; i < e.n; i++) {
          const pc = newPiece(e.q, new V3(from.x - PW[e.q] / 2, from.y + PH[e.q] / 2, 2));
          pc.appear = now + T(t + i * st);
          pc.nextDelay = T(t + i * st + 260);
          R.w[e.q].push(pc);
        }
        layoutBand('w', e.q, now);
        t += T(Math.min(e.n * 40, 600) + 760);
        say(`${nm(e.r, S.db[e.r])} times ${nm(e.j, S.da[e.j])}: ${nm(e.q, e.n)}.`);
        vibrate(14);
      } else if (e.type === 'tooMany') {
        wiggle(e.band, e.q, t);
        say(`${nm(e.q, e.n)}. Too many to write in one place.`);
        setTimeout(() => vibrate([8, 40, 8]), t);
      } else if (e.type === 'fuse') {
        const band = e.band === 'w' ? 'w' : 'a';
        const list = R[band][e.q],
          ten = list.splice(0, 10),
          at = ten[0].to.clone();
        const COLLAPSE = T(320);
        ten.forEach((pc, k) => {
          pc.nextDelay = T(t);
          if (e.q === 1) retarget(pc, new V3(at.x, at.y, k * 0.98), now); // ten rods stack toward you: a standing flat
          pc.dying = now + T(t) + COLLAPSE;
        });
        const big = newPiece(e.q + 1, at);
        big.appear = now + T(t) + COLLAPSE;
        big.nextDelay = T(t) + COLLAPSE + T(220);
        R.w[e.q + 1].push(big);
        for (const pc of list) pc.nextDelay = T(t) + COLLAPSE + T(150);
        layoutBand(band, e.q, now);
        layoutBand('w', e.q + 1, now);
        t += T(1000);
        vibrate([10, 30, 10, 30, 10]);
        say(`Ten ${NAME[e.q][1]} make one ${NAME[e.q + 1][0]}.`);
      } else if (e.type === 'settle') {
        const band = 'p' + e.r;
        const moving = R.w[e.q].splice(0);
        moving.forEach((pc, i) => {
          pc.nextDelay = T(t + Math.min(i * 30, 400));
        });
        R[band][e.q].push(...moving);
        layoutBand(band, e.q, now);
        fly.push({ role: `p-${e.r}-${e.q}`, src: () => bandAt(band, e.q), text: String(e.n), color: PLACE_CSS[e.q], wait: T(t + 520) });
        t += T(Math.min(moving.length * 30, 400) + 700);
      } else if (e.type === 'carry') {
        fly.push({ role: `c-${e.r}-${e.j}`, src: () => bandAt('w', e.q), text: String(e.n), color: PLACE_CSS[e.q], wait: T(t) });
        t += T(350);
      } else if (e.type === 'zero') {
        fly.push({ role: `p-${e.r}-0`, src: () => bandAt('w', 0), text: '0', color: PLACE_CSS[0], wait: T(t + 150) });
        t += T(500);
        say(e.r === 1 ? 'Times tens, nothing is left over as a one: zero ones.' : 'Times zero ones: zero.');
        vibrate(14);
      } else if (e.type === 'combine') {
        const moving = [...R.w[e.q].splice(0), ...R.p0[e.q].splice(0), ...R.p1[e.q].splice(0)];
        moving.forEach((pc, i) => {
          pc.nextDelay = T(t + Math.min(i * 40, 600));
        });
        R.a[e.q].push(...moving);
        layoutBand('a', e.q, now);
        t += T(Math.min(moving.length * 40, 600) + 650);
        say(`${nm(e.q, e.n)}.`);
      } else if (e.type === 'sumCarry') {
        fly.push({ role: `sc-${e.q}`, src: () => bandAt('w', e.q), text: '1', color: PLACE_CSS[e.q], wait: T(t) });
        t += T(300);
      } else if (e.type === 'sum') {
        fly.push({ role: `t-${e.q}`, src: () => bandAt('a', e.q), text: String(e.n), color: PLACE_CSS[e.q], wait: T(t) });
        t += T(400);
      } else if (e.type === 'done') {
        setTimeout(() => say(`${S.a} times ${S.b} is ${e.answer}.`), t);
      }
    }
    lockLook();
    drawRecord();
    requestRender();
  }

  // Rebuild every piece from counts (start, undo)
  function rebuild() {
    for (const pc of [...pieces]) killPiece(pc);
    const n = count(S);
    for (const band of BANDS)
      for (let q = 0; q < 6; q++) R[band][q] = Array.from({ length: q < S.L ? n[band][q] : 0 }, () => newPiece(q, new V3()));
    layoutAll();
    for (const pc of pieces) {
      pc.cur.copy(pc.to);
      pc.from.copy(pc.to);
      pc.mesh.position.copy(pc.to);
    }
    for (const L of lanes) for (const s of Object.values(L.slabs)) {
      s.cur.copy(s.to);
      s.sc.copy(s.scTo);
    }
    fly = [];
    lockLook();
    stepWorld(performance.now(), 0);
    recFresh = true;
    drawRecord();
    ctx.syncBounds(bounds);
    requestRender();
  }
  function start(a, b) {
    S = M.createProblem(a, b);
    hist = [];
    asked.clear();
    $('na').value = a;
    $('nb').value = b;
    planLayout();
    rebuild();
  }

  // ── THE WRITTEN RECORD ── written only by the pieces
  function drawRecord() {
    const el = $('record');
    el.hidden = !showRec;
    if (!showRec) return;
    const TWO = S.Tb === 1,
      W = Math.max(S.L, M.len(S.a), M.len(S.b) + 1),
      cols = W + 1,
      col = (p) => 2 + (W - 1 - p);
    const cell = (row, c, v, cls = '', st = '', at = '') => `<span class="${cls}" ${at} style="grid-row:${row};grid-column:${c};${st}">${v}</span>`;
    const tint = (p) => `color:${PLACE_CSS[p]};--pv-ink:${placeInk(p)};`;
    const pv = (p) => `data-pv-place="${p}"`;
    const num = (n, row, grp, cls = '') => {
      let o = '';
      for (let p = 0; p < M.len(n); p++) o += cell(row, col(p), M.digit(n, p), cls, tint(p), pv(p) + ' ' + explodeAttrs(n, grp));
      return o;
    };
    const SM = 'calc(.62em + 6px)',
      BIG = 'calc(1.25em + 6px)';
    let h = '',
      rows;
    const rec = S.rec;
    // carries over a: row 2's on top, row 1's under them (struck once row 2 starts)
    const carries = (row, r, struck) => {
      for (let j = 1; j <= S.Ta; j++) {
        const v = rec.carry[r][j];
        if (v !== null) h += cell(row, col(j), v, 'sm' + (struck ? ' x' : ''), tint(j + r), `${pv(j + r)} data-role="c-${r}-${j}"`);
      }
    };
    const partialRow = (row, r, lineAbove) => {
      for (let p = W - 1; p >= 0; p--) {
        const v = rec.rows[r][p];
        h += cell(row, col(p), v === null ? '' : v, lineAbove ? 'ln' : '', v === null ? '' : tint(p), `${pv(p)} data-role="p-${r}-${p}"`);
      }
    };
    if (TWO) {
      rows = `${SM} ${SM} ${BIG} ${BIG} ${SM} ${BIG} ${BIG} ${BIG}`;
      carries(1, 1, false);
      carries(2, 0, rec.spent);
      h += num(S.a, 3, 'a') + cell(4, 1, '×', 'op') + num(S.b, 4, 'b');
      h += cell(5, 1, '', 'ln');
      for (let p = W - 1; p >= 0; p--) {
        const v = rec.sumCarry[p];
        h += cell(5, col(p), v === null ? '' : v, 'ln sm', v === null ? '' : tint(p), `${pv(p)} data-role="sc-${p}"`);
      }
      partialRow(6, 0, false);
      h += cell(7, 1, '+', 'op');
      partialRow(7, 1, false);
      h += cell(8, 1, '', 'ln');
      for (let p = W - 1; p >= 0; p--) {
        const v = rec.sum[p];
        h += cell(8, col(p), v === null ? '' : v, 'ln', v === null ? '' : tint(p), `${pv(p)} data-role="t-${p}"`);
      }
    } else {
      rows = `${SM} ${BIG} ${BIG} ${BIG}`;
      carries(1, 0, false);
      h += num(S.a, 2, 'a') + cell(3, 1, '×', 'op') + num(S.b, 3, 'b');
      h += cell(4, 1, '', 'ln');
      partialRow(4, 0, true);
    }
    el.innerHTML = `<div class="col" style="grid-template-columns:repeat(${cols},auto);grid-template-rows:${rows}" aria-label="Written record">${h}</div>`;
    animateRecord(el);
  }
  let recSeen = new Set(),
    recFresh = true;
  function animateRecord(el) {
    const seen = new Set(),
      jobs0 = fly;
    fly = [];
    const jobs =
      !recFresh && !REDUCED
        ? jobs0.map((j) => ({ ...j, targets: [...el.querySelectorAll(`[data-role="${j.role}"]`)].filter((t) => t.textContent.trim()) }))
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
    for (const j of jobs) if (j.targets.length) flyChips(j);
  }
  function screenAt(v) {
    const r = canvas.getBoundingClientRect(),
      q = ctx.project(v);
    return { x: r.left + ((q.x + 1) / 2) * r.width, y: r.top + ((1 - q.y) / 2) * r.height };
  }
  function flyChips(job) {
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
        { transform: `translate(-50%,-50%) translate(${from.x - tx}px,${from.y - ty - 30}px) scale(1)`, opacity: 1, offset: 0.22 },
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
  const laneSlabList = () => lanes.flatMap((L) => (L.present ? Object.values(L.slabs).filter((s) => s.g.visible) : []));
  const hitables = () => [...cellSlabs.map((c) => c.s.slab), ...laneSlabList().map((s) => s.slab), ...tokenList().map((t) => t.puck)];
  function pick(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const controls = hitables();
    const hits = raycaster.intersectObjects(controls, false);
    const hit = hits.find((h2) => h2.object.userData.act === 'puck') || hits[0];
    if (hit) return hit.object.userData;
    return ctx.nearest(controls, cx, cy, 16)?.userData ?? null;
  }
  const same = (a, b) => a && b && a.act === b.act && a.p === b.p && a.r === b.r && a.j === b.j;
  function tapCell(r, j) {
    const c = cellSlabs.find((c2) => c2.r === r && c2.j === j);
    if (S.cells[r][j] && showRec) {
      // a finished box: show what it comes to, or put the question mark back
      const key = `${r},${j}`;
      asked.has(key) ? asked.delete(key) : asked.add(key);
      vibrate(5);
      say(asked.has(key) ? `${M.cellValue(S, r, j)}.` : 'Covered.');
      lockLook();
      return requestRender();
    }
    move({ act: 'cell', r, j }, c?.s);
  }
  function tapLane(q, part = 'w') {
    move({ act: 'lane', q }, lanes[q]?.slabs[part]);
  }
  function tapPuck(q) {
    move({ act: 'puck', q }, tokens[q]);
  }
  function tap(hit) {
    if (hit.act === 'cell') tapCell(hit.r, hit.j);
    else if (hit.act === 'lane') tapLane(hit.p, hit.part);
    else tapPuck(hit.p);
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
    if (!same(hit, d0.hit)) return;
    tap(d0.hit);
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

  // ── KEYBOARD ── C taps the cell that is due; O T H K M work a place; Shift + the letter taps its puck
  on('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, [data-pv-explode]')) return;
    const k = e.key.toLowerCase(),
      p = { o: 0, t: 1, h: 2, k: 3, m: 4 }[k];
    let handled = true;
    if (p !== undefined) e.shiftKey ? tapPuck(p) : tapLane(p);
    else if (k === 'c') {
      if (S.due.act === 'cell') tapCell(S.due.r, S.due.j);
      else refuse(null);
    } else if (k === 'z' && (e.metaKey || e.ctrlKey)) undo();
    else handled = false;
    if (handled) e.preventDefault();
  });

  // ── CONTROLS ──
  function undo() {
    const h = hist.pop();
    if (!h) return;
    S = h;
    rebuild();
  }
  $('undo').addEventListener('click', undo);
  $('reset').addEventListener('click', () => start(S.a, S.b));
  $('eye').addEventListener('click', () => {
    showRec = !showRec;
    $('eye').setAttribute('aria-pressed', String(showRec));
    drawRecord();
    lockLook();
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
    if (!(a >= 1 && a <= M.MAX_A)) return bad(A);
    if (!(b >= 1 && b <= M.MAX_B)) return bad(B);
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

  // ── ANIMATION ──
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
    const slabStep = (s, pulse = 0) => {
      if (s.cur.distanceToSquared(s.to) > 1e-6 || s.sc.distanceToSquared(s.scTo) > 1e-6) {
        s.cur.lerp(s.to, k);
        s.sc.lerp(s.scTo, k);
        moving = true;
      }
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
      if (pulse) s.slab.material.opacity = 0.26 + 0.2 * pulse;
      else s.slab.material.opacity = 0.26;
    };
    for (const L of lanes) for (const s of Object.values(L.slabs)) if (s.g.visible) slabStep(s);
    // "Pick me": the due cell breathes every 1.6 s
    const cyc = (now % 1600) / 1600,
      breathe = !REDUCED && cyc < 0.5 ? Math.sin((cyc / 0.5) * Math.PI) : 0;
    for (const c of cellSlabs) {
      slabStep(c.s, c.due ? breathe : 0);
      if (c.due && !REDUCED) moving = true;
    }
    const callP = S.due.act === 'puck' ? S.due.q : -1;
    for (const t of tokenList()) {
      if (t.cur.distanceToSquared(t.to) > 1e-6) {
        t.cur.lerp(t.to, k);
        moving = true;
      }
      const call = t.p === callP && !REDUCED && cyc < 0.42 ? Math.sin((cyc / 0.42) * Math.PI) : 0;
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
      const tw = pc.wig === undefined ? 1 : (now - pc.wig) / 650;
      const wig = tw >= 0 && tw < 1 && !REDUCED ? 0.5 * Math.sin(tw * Math.PI * 6) * (1 - tw) : 0;
      if (tw < 1) moving = true;
      pc.mesh.position.set(pc.cur.x + wig, pc.cur.y, pc.cur.z);
      pc.mesh.rotation.z = wig * 0.05;
    }
    return moving;
  }

  start(S.a, S.b);

  return {
    bounds: () => bounds,
    // The factor's ones on the rail are the tool's unit cubes
    unitMeshes: () => railPieces.filter((r) => r.q === 0).map((r) => r.mesh),
    faceForward: true,
    ...FLATS_VIEW,
    focusParts: () => machineParts(bounds),
    launchBounds: () => bounds.clone(),
    prepare() {
      for (const t of tokenList()) ctx.sizeHandle(t.g, 3.5, 30, t.pulse, true);
    },
    save: () => ({
      kind: 'mul',
      a: S.a,
      b: S.b,
      rec: showRec,
      asked: [...asked].sort(),
      due: { ...S.due },
      phase: S.phase,
      bins: { w: S.W.slice(), p0: S.P[0].slice(), p1: S.P[1].slice(), a: S.A.slice() },
      pieces: Object.fromEntries(BANDS.map((b) => [b, R[b].map((l) => l.length)])),
      written: M.written(S),
      colors: colorsOn(),
    }),
    targets() {
      const out = {};
      for (const c of cellSlabs) out[`cell${c.r}${c.j}`] = group.worldToLocal(c.s.slab.getWorldPosition(new V3()));
      for (const L of lanes)
        if (L.present) for (const [part, s] of Object.entries(L.slabs)) if (s.g.visible) out[`lane${L.p}${part}`] = group.worldToLocal(s.slab.getWorldPosition(new V3()));
      for (const t of tokenList()) out[`puck${t.p}`] = group.worldToLocal(t.puck.getWorldPosition(new V3()));
      return out;
    },
    tick: stepWorld,
  };
}
