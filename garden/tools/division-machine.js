// Native Garden rebuild of apps/division-machine/index.html. A floor machine:
// catalog row ['division-machine', 'Division Machine', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (5.NF.3): a fraction is a division. a ÷ b shares a wholes among b people. Pull the
// lever and the wholes go through the machine one at a time: each drops into the hopper, the cutter
// splits it into b equal pieces, and one piece rides down each chute to each person's tray. After all a
// wholes, every tray holds a pieces of 1/b: a/b each. Each b of them lie together as one whole's worth, so
// 5/2 is two full layers and a half. A gold rim and a hop say a tray can be tapped: every tray fuses b pieces
// back into a whole, 5 ÷ 2 = 5/2 = 2 1/2. The wholes that went in stay above the machine as ghost outlines, so
// what was shared is still in sight. Four kinds of whole, as in the original: slabs, pucks (whose pieces are
// wedges), rods and water (a litre jar poured out evenly into glass tanks). Pieces wear the Garden's fraction
// colours; wholes are red. Dividend 1–12, divisor 1–9.
//
// Water and fewer buckets (4.NF.1; Will asked for it, and his app audit of Dec 22 found it missing): 3 ÷ 9
// gives everyone 3/9, a ninth from each of the three litres. One person's share stands in front as three
// buckets with a ninth in each. Tap the gold one and it pours itself out evenly into the others: two buckets
// with a sixth in each, 2/6, then one with a third, 1/3. The same water, in fewer equal buckets.
//
// The answer (the share on the machine, on the trays and in the equation) stays covered until the eye shows it.
import * as THREE from 'three';
import { V3, buzz, refuse, reduced, phys, enamel, steel, darkSteel, matte, mesh, box, lathe, decal, relabel, pointer, RECORD_CSS, EYE, button, glyph, FONT } from '../kit.js';
import { fractionColorAny } from '../math-things-fractions.js';

export const LIMITS = { dividend: [1, 12], divisor: [1, 9] };
export const SHAPES = ['slab', 'puck', 'rod', 'water'];
const RED = '#DC143C',
  WATER = 0x3aa0e8;
// The pure machine: run every whole through, then regroup.
export function share(a, b) {
  return { shares: Array(b).fill(a), wholes: Array(b).fill(0) };
}
export const canRegroup = (s, b, shape) => shape !== 'water' && b > 1 && s.shares.some((k) => k >= b);
export function regroup(s, b) {
  return { shares: s.shares.map((k) => (k >= b ? k - b : k)), wholes: s.wholes.map((w, i) => (s.shares[i] >= b ? w + 1 : w)) };
}
export const gcd = (x, y) => (y ? gcd(y, x % y) : x);
// Fewer equal buckets: n of them, each holding 1/d, poured into the most that still leaves a whole number of
// equal parts in a litre. 3 of 1/9 become 2 of 1/6; 4 of 1/6 become 2 of 1/3. Null when no such pour is left.
export function fewer({ n, d }) {
  for (let m = n - 1; m >= 1; m--) if ((d * m) % n === 0) return { n: m, d: (d * m) / n };
  return null;
}
export function written(a, b) {
  const w = Math.floor(a / b),
    r = a % b;
  return { improper: `${a}/${b}`, mixed: r ? (w ? `${w} ${r}/${b}` : `${r}/${b}`) : String(w), whole: w, rest: r };
}

const PITCH = 1.35; // receiver spacing
const MZ = 1.35; // the housing's underside
const MH = 1.0; // housing height
const MD = 1.3; // housing depth
const BLADE_X = 0.7; // where the blade waits, either side of the window's middle
const RY = -1.9; // receivers' centre line
const TRAY_D = 1.75, // a tray: the pieces' floor, and a lip for its label in front
  FLOOR_Y = 0.24; // the middle of that floor, from the tray's middle
const BENCH_Y = RY - TRAY_D / 2 - 1.7; // one share's buckets stand here, in front of the trays
const BUCKET = 1.12; // bucket spacing
const SHELF_Y = 1.6,
  SHELF_Z = MZ + MH + 0.35;

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const shapeIcon = {
    slab: '<svg viewBox="0 0 27 18" aria-hidden="true" style="stroke:none"><rect x="3" y="4" width="21" height="11" rx="4" fill="#DC143C" opacity="0.88"/></svg>',
    puck: '<svg viewBox="0 0 21 21" aria-hidden="true" style="stroke:none"><circle cx="10.5" cy="10.5" r="8.5" fill="#DC143C" opacity="0.88"/></svg>',
    rod: '<svg viewBox="0 0 32 14" aria-hidden="true" style="stroke:none"><rect x="3" y="5" width="26" height="5" rx="3" fill="#DC143C" opacity="0.88"/></svg>',
    water: '<svg viewBox="0 0 28 28" aria-hidden="true" style="stroke:none"><path d="M14 3 C14 3 6 12 6 18 Q6 25 14 25 Q22 25 22 18 C22 12 14 3 14 3 Z" fill="#3aa0e8" opacity="0.9"/></svg>',
  };
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Dividend">
${button('divDown', 'One whole fewer', glyph('−'))}
<span class="dm-n" id="divRead" aria-live="polite">5</span>
${button('divUp', 'One whole more', glyph('+'))}
</div>
<div class="tools" role="group" aria-label="Divisor">
${button('dsrDown', 'One person fewer', glyph('−'))}
<span class="dm-n dm-b" id="dsrRead" aria-live="polite">2</span>
${button('dsrUp', 'One person more', glyph('+'))}
</div>
<div class="tools" role="group" aria-label="Wholes">
${SHAPES.map((s) => button('shape-' + s, { slab: 'Slabs', puck: 'Pucks', rod: 'Rods', water: 'Water' }[s], shapeIcon[s], s === 'slab')).join('\n')}
</div>
<div class="tools" role="group" aria-label="Machine">
${button('runBtn', 'Pull the lever', glyph('▶'))}
</div>
<div class="tools" role="group" aria-label="Answer">
${button('eyeBtn', 'Show the answer', EYE, false)}
</div>
</div>
<div class="record kit" id="record"><div class="rec" id="rec"></div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.dm-n { align-self: center; font: 800 20px ${FONT}; min-width: 1.6em; text-align: center; color: #DC143C; font-variant-numeric: tabular-nums; } .dm-b { color: #4169E1; } .tools svg[viewBox] { width: 24px; height: 18px; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  const state = { a: 5, b: 2, shape: 'slab', running: false, done: false, logged: 0, processed: 0, shares: [], wholes: [], shown: false, buckets: null, trail: [] };

  // ── MATERIALS ──
  const metal = steel(),
    dark = darkSteel();
  const housing = enamel(0xf3f2ef);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  const red = enamel(RED);
  const pieceMats = new Map();
  const pieceMat = (b) => pieceMats.get(b) ?? pieceMats.set(b, enamel(fractionColorAny(b))).get(b);
  const gold = phys(0xf2b61c, { metalness: 0.35, roughness: 0.3 });
  const ghostLine = new THREE.LineBasicMaterial({ color: 0xa8102e, transparent: true, opacity: 0.6 });
  const ghostWater = new THREE.LineBasicMaterial({ color: 0x1f6fae, transparent: true, opacity: 0.7 });
  const water = new THREE.MeshPhysicalMaterial({ color: WATER, roughness: 0.1, transparent: true, opacity: 0.72 });
  // the top of the water is paler than its side, so a level reads from the front
  const surfaceMat = new THREE.MeshBasicMaterial({ color: 0xa9dcf8, transparent: true, opacity: 0.9, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const trayMat = matte(0xe5e5ea);

  const machine = new THREE.Group(),
    shelf = new THREE.Group(),
    trays = new THREE.Group(),
    pieces = new THREE.Group(),
    flying = new THREE.Group(),
    bench = new THREE.Group();
  group.add(machine, shelf, trays, pieces, flying, bench);
  let ledger = null,
    lever = null,
    blade = null;
  const width = () => Math.max(6.2, state.b * PITCH + 1.4);
  const rx = (i) => (i - (state.b - 1) / 2) * PITCH;

  // A glass tank, its edges drawn so it can be seen empty
  const glassEdge = new THREE.LineBasicMaterial({ color: 0x4f7f95, transparent: true, opacity: 0.75 });
  function jar(h, w = 1.02) {
    const g = new THREE.Group();
    const j = mesh(box(w, w, h, 0.04), glass, false);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, w, h)), glassEdge);
    j.position.z = e.position.z = h / 2;
    g.add(j, e);
    return g;
  }

  // Water a litre deep, to be scaled to its level
  const bodyGeo = new THREE.BoxGeometry(0.98, 0.98, 1).translate(0, 0, 0.5),
    topGeo = new THREE.PlaneGeometry(0.98, 0.98).translate(0, 0, 1.002);
  function body() {
    const m = mesh(bodyGeo, water, false);
    m.add(mesh(topGeo, surfaceMat, false));
    return m;
  }

  // ── WHOLES AND PIECES ── a whole is one unit across; its piece is 1/b of it
  function wholeModel(shape) {
    const g = new THREE.Group();
    if (shape === 'slab') {
      const m = mesh(box(1, 0.5, 0.2, 0.05), red);
      m.position.z = 0.1;
      g.add(m);
    } else if (shape === 'puck') {
      const m = mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.16, 48).rotateX(Math.PI / 2), red);
      m.position.z = 0.08;
      g.add(m);
    } else if (shape === 'rod') {
      const m = mesh(box(1, 0.16, 0.16, 0.05), red);
      m.position.z = 0.08;
      g.add(m);
    } else {
      // a litre jar: a glass cube one unit inside, full of water
      const j = jar(1.02);
      const w = mesh(box(0.98, 0.98, 0.98, 0.03), water, false);
      w.position.z = 0.5;
      g.add(j, w);
    }
    return g;
  }
  function pieceModel(shape, b, k = 0) {
    const g = new THREE.Group();
    if (shape === 'slab') {
      const m = mesh(box(1 / b - 0.012, 0.5, 0.2, Math.min(0.04, 0.3 / b)), pieceMat(b));
      m.position.z = 0.1;
      g.add(m);
      g.userData.w = 1 / b;
    } else if (shape === 'puck') {
      const span = (Math.PI * 2) / b;
      const m = mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.16, 48, 1, false, k * span + 0.01, span - 0.02).rotateX(Math.PI / 2), pieceMat(b));
      m.position.z = 0.08;
      g.add(m);
    } else {
      const m = mesh(box(1 / b - 0.012, 0.16, 0.16, Math.min(0.04, 0.3 / b)), pieceMat(b));
      m.position.z = 0.08;
      g.add(m);
      g.userData.w = 1 / b;
    }
    return g;
  }

  // The outline a whole leaves on the shelf when it has gone through
  function ghostModel(shape) {
    const g = new THREE.Group();
    const geo =
      shape === 'puck' ? new THREE.CylinderGeometry(0.45, 0.45, 0.16, 32).rotateX(Math.PI / 2) : shape === 'water' ? new THREE.BoxGeometry(1, 1, 1) : new THREE.BoxGeometry(1, shape === 'slab' ? 0.5 : 0.16, shape === 'slab' ? 0.2 : 0.16);
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), shape === 'water' ? ghostWater : ghostLine);
    l.position.z = { slab: 0.1, puck: 0.08, rod: 0.08, water: 0.5 }[shape];
    g.add(l);
    return g;
  }

  // ── THE MACHINE ──
  function build() {
    machine.clear();
    shelf.clear();
    trays.clear();
    const W = width();
    // legs and housing
    for (const sx of [-1, 1]) {
      const leg = mesh(box(0.18, MD * 0.8, MZ, 0.04), dark);
      leg.position.set((sx * W) / 2 - sx * 0.2, 0, MZ / 2);
      machine.add(leg);
    }
    const body = mesh(box(W, MD, MH, 0.12), housing);
    body.position.set(0, 0, MZ + MH / 2);
    machine.add(body);
    const trim = mesh(box(W + 0.04, MD + 0.04, 0.06, 0.02), metal);
    trim.position.set(0, 0, MZ + MH);
    machine.add(trim);
    // the hopper on top, and the cutter's window on the front
    const hop = mesh(lathe([[0.35, 0], [0.7, 0.5], [0.74, 0.5], [0.38, 0], [0.35, 0]], 4).rotateZ(Math.PI / 4), metal);
    hop.position.set(0, 0, MZ + MH);
    machine.add(hop);
    // a dark window in a metal frame: the steel blade waits at one side of it and crosses at each cut
    const frame = mesh(box(1.76, 0.06, 0.76, 0.03), metal, false);
    frame.position.set(0, -MD / 2 - 0.01, MZ + MH / 2);
    const dim = mesh(box(1.6, 0.02, 0.6, 0.008), matte(0x2b2d31, 0.8), false);
    dim.position.set(0, -MD / 2 - 0.035, MZ + MH / 2);
    blade = mesh(box(0.07, 0.03, 0.54, 0.012), matte(0xf4f5f7, 0.35), false);
    blade.position.set(-BLADE_X, -MD / 2 - 0.065, MZ + MH / 2);
    const win = mesh(box(1.6, 0.01, 0.6, 0.004), glass, false);
    win.position.set(0, -MD / 2 - 0.09, MZ + MH / 2);
    machine.add(frame, dim, blade, win);
    // the ledger: the share so far, a big fraction on the front
    ledger = decal(' ', RED, 1.7, 0.6, { weight: 900 });
    ledger.rotation.x = Math.PI / 2;
    ledger.position.set(W / 2 - 1.3, -MD / 2 - 0.012, MZ + MH / 2);
    machine.add(ledger);
    const sign = decal('÷', '#4169E1', 0.5, 0.5, { weight: 800 });
    sign.rotation.x = Math.PI / 2;
    sign.position.set(-W / 2 + 0.6, -MD / 2 - 0.012, MZ + MH / 2);
    machine.add(sign);
    // the lever on the right end: pull it down to run
    lever = new THREE.Group();
    const arm = mesh(box(0.08, 0.08, 0.9, 0.03), dark);
    arm.position.z = 0.45;
    const knob = mesh(new THREE.SphereGeometry(0.17, 24, 16), red);
    knob.position.z = 0.95;
    knob.userData.pick = { lever: true };
    arm.userData.pick = { lever: true };
    lever.add(arm, knob);
    lever.position.set(W / 2 + 0.12, 0, MZ + MH * 0.55);
    lever.rotation.y = 0.35;
    machine.add(lever);
    // chutes and receivers
    for (let i = 0; i < state.b; i++) {
      const x = rx(i);
      const chute = mesh(new THREE.CylinderGeometry(0.16, 0.16, 1, 20, 1, true), glass, false);
      const from = new V3(x * 0.5, -MD / 2 + 0.1, MZ),
        to = new V3(x, RY + 0.4, 0.55);
      chute.scale.y = from.distanceTo(to);
      chute.position.copy(from).add(to).multiplyScalar(0.5);
      chute.quaternion.setFromUnitVectors(new V3(0, 1, 0), to.clone().sub(from).normalize());
      machine.add(chute);
      const t = trayFor(i);
      trays.add(t);
    }
    // the wholes waiting on the shelf behind the hopper
    const sh = mesh(box(Math.max(4, state.a * 1.15 + 0.4), 0.9, 0.06, 0.02), metal);
    sh.position.set(0, SHELF_Y, SHELF_Z - 0.03);
    shelf.add(sh);
    shelfWholes = [];
    shelfGhosts = [];
    for (let k = 0; k < state.a; k++) {
      const w = wholeModel(state.shape);
      if (state.shape === 'water') w.scale.setScalar(0.85);
      w.position.copy(shelfSpot(k));
      shelf.add(w);
      shelfWholes.push(w);
      const gh = ghostModel(state.shape);
      gh.scale.copy(w.scale);
      gh.position.copy(shelfSpot(k));
      gh.visible = false;
      shelf.add(gh);
      shelfGhosts.push(gh);
    }
    ctx.syncBounds?.(bounds());
  }
  let shelfWholes = [],
    shelfGhosts = [];
  // A whole leaves its ghost behind the moment it sets off.
  const goneFrom = (n) => shelfGhosts.forEach((g, k) => (g.visible = k < n));
  const shelfSpot = (k) => new V3((k - (state.a - 1) / 2) * 1.15, SHELF_Y, SHELF_Z);
  function trayFor(i) {
    const g = new THREE.Group();
    if (state.shape === 'water') {
      // a glass tank one unit square, tall enough for the most it will hold
      const h = Math.max(1, Math.ceil(state.a / state.b));
      const tk = jar(h + 0.04, 1.04);
      tk.position.y = FLOOR_Y;
      g.add(tk);
      for (let l = 1; l <= h; l++) {
        const line = mesh(new THREE.BoxGeometry(0.3, 0.01, 0.012), dark, false);
        line.position.set(-0.36, FLOOR_Y - 0.525, l);
        g.add(line);
      }
    } else {
      const base = mesh(box(PITCH - 0.12, TRAY_D, 0.06, 0.03), trayMat, false);
      base.position.z = 0.03;
      g.add(base);
    }
    // a gold rim: this tray can be tapped
    const rim = new THREE.Group();
    for (const [w, d, x, y] of [[PITCH - 0.06, 0.06, 0, -TRAY_D / 2], [PITCH - 0.06, 0.06, 0, TRAY_D / 2], [0.06, TRAY_D, -(PITCH - 0.12) / 2, 0], [0.06, TRAY_D, (PITCH - 0.12) / 2, 0]]) {
      const e = mesh(box(w, d, 0.07, 0.02), gold, false);
      e.position.set(x, y, 0.06);
      rim.add(e);
    }
    rim.visible = false;
    g.add(rim);
    g.userData.rim = rim;
    // the label stands on the front lip, tipped back to face the viewer, clear of the pieces
    const lab = decal(' ', '#1D1D1F', 1.1, 0.36, { weight: 800 });
    lab.rotation.x = 0.95;
    lab.position.set(0, -TRAY_D / 2 + 0.2, 0.24);
    g.add(lab);
    g.userData.label = lab;
    g.userData.pick = { tray: i };
    g.position.set(rx(i), RY, 0);
    return g;
  }

  // ── WHAT EACH TRAY HOLDS ── one layer to each whole's worth: b pieces side by side, or the whole they fuse
  // into, lying in the same place
  function drawTrays() {
    pieces.clear();
    const ready = state.done && !state.running && canRegroup(state, state.b, state.shape);
    for (let i = 0; i < state.b; i++) {
      const x0 = rx(i),
        y0 = RY + FLOOR_Y,
        k = state.shares[i] || 0,
        w = state.wholes[i] || 0;
      if (state.shape === 'water') {
        const lit = k / state.b;
        if (lit > 0) {
          const m = body();
          m.scale.z = lit;
          m.position.set(x0, y0, 0.03);
          pieces.add(m);
        }
      } else {
        const seat = (layer) => {
          if (state.shape === 'puck') return [0, 0.06 + layer * 0.165];
          const [deep, pitch, high] = state.shape === 'slab' ? [2, 0.53, 0.205] : [5, 0.21, 0.165];
          return [((deep - 1) / 2 - (layer % deep)) * pitch, 0.06 + Math.floor(layer / deep) * high];
        };
        for (let j = 0; j < w; j++) {
          const m = wholeModel(state.shape),
            [dy, z] = seat(j);
          m.position.set(x0, y0 + dy, z);
          pieces.add(m);
        }
        for (let j = 0; j < k; j++) {
          const m = pieceModel(state.shape, state.b, j % state.b),
            [dy, z] = seat(w + Math.floor(j / state.b));
          m.position.set(state.shape === 'puck' ? x0 : x0 - 0.5 + ((j % state.b) + 0.5) / state.b, y0 + dy, z);
          pieces.add(m);
        }
      }
      const t = trays.children[i];
      if (!t) continue;
      t.userData.rim.visible = ready;
      const total = k + w * state.b;
      relabel(t.userData.label, total && state.shown ? written(total, state.b)[w ? 'mixed' : 'improper'] : ' ', '#1D1D1F', { weight: 800 });
    }
    goneFrom(state.processed + (motion ? 1 : 0));
    relabel(ledger, state.shown ? `${state.logged}/${state.b}` : '?', state.shape === 'water' ? '#1f6fae' : RED, { weight: 900 });
  }

  // ── ONE SHARE IN FEWER BUCKETS ── (water, when the share is less than a litre and can be written smaller)
  const canPour = () => state.shape === 'water' && state.a < state.b && !!fewer({ n: state.a, d: state.b });
  const bucketX = (i, n) => (i - (n - 1) / 2) * BUCKET;
  let pour = null; // a pour under way
  function drawBench() {
    bench.clear();
    if (!canPour()) return;
    const top = mesh(box(state.a * BUCKET + 0.4, 1.35, 0.06, 0.03), trayMat, false);
    top.position.set(0, BENCH_Y, 0.03);
    bench.add(top);
    const lab = decal(' ', '#1D1D1F', 1.4, 0.42, { weight: 800 });
    lab.rotation.x = 0.95;
    lab.position.set(0, BENCH_Y - 0.86, 0.2);
    bench.add(lab);
    const at = state.buckets;
    if (at && state.shown) relabel(lab, `${at.n}/${at.d}`, '#1f6fae', { weight: 800 });
    const n = at ? at.n : state.a;
    const next = at && fewer(at);
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      g.add(jar(1.02));
      const w = body();
      w.position.z = 0.01;
      w.visible = !!at;
      w.scale.z = at ? 1 / at.d : 0.001;
      g.add(w);
      // the litre marked in the parts it holds one of
      for (let k = 1; k < (at?.d ?? 0); k++) {
        const m = mesh(new THREE.BoxGeometry(0.34, 0.008, 0.01), dark, false);
        m.position.set(-0.32, -0.515, k / at.d);
        g.add(m);
      }
      g.userData.water = w;
      g.userData.pick = { bucket: i };
      // the ones that pour out are at the right end, and the first of them wears gold
      if (next && i >= next.n && !pour) {
        const rim = new THREE.Group();
        for (const [bw, bd, x, y] of [[1.12, 0.06, 0, -0.53], [1.12, 0.06, 0, 0.53], [0.06, 1.12, -0.53, 0], [0.06, 1.12, 0.53, 0]]) {
          const e = mesh(box(bw, bd, 0.07, 0.02), gold, false);
          e.position.set(x, y, 1.03);
          rim.add(e);
        }
        g.add(rim);
      }
      g.position.set(bucketX(i, n), BENCH_Y, 0.06);
      bench.add(g);
    }
  }
  const buckets = () => bench.children.filter((g) => g.userData.water);
  function startPour() {
    const next = state.buckets && fewer(state.buckets);
    if (!next || pour || state.running) return false;
    buzz(8);
    if (reduced()) return poured(next), true;
    pour = { from: state.buckets, to: next, t0: performance.now() };
    drawBench();
    requestRender();
    return true;
  }
  function poured(next) {
    pour = null;
    state.buckets = next;
    state.trail.push(`${next.n}/${next.d}`);
    drawBench();
    hint();
    changed();
  }
  const stream = mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 12).rotateX(Math.PI / 2).translate(0, 0, 0.5), water, false);
  stream.visible = false;
  group.add(stream);
  // Each bucket on its way out rises, goes over the ones that stay and gives each the same amount.
  function stepPour(now) {
    const { from, to, t0 } = pour,
      out = from.n - to.n,
      each = 420 + 520 * to.n + 260;
    const T = now - t0,
      k = Math.min(out - 1, Math.floor(T / each)),
      t = T - k * each;
    const all = buckets();
    const share = 1 / from.d / to.n; // what one leaving bucket gives each one that stays
    const e01 = (x) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
    const mover = all[to.n + k];
    const p = Math.max(0, Math.min(to.n, (t - 420) / 520)),
      over = Math.min(to.n - 1, Math.floor(p)),
      f = p - over;
    all.forEach((g, i) => {
      const w = g.userData.water;
      if (i < to.n) w.scale.z = 1 / from.d + share * (k + (p > i ? Math.min(1, p - i) : 0));
      else if (i < to.n + k) g.visible = false;
    });
    mover.userData.water.scale.z = Math.max(0.001, (1 / from.d) * (1 - p / to.n));
    mover.userData.water.visible = p < to.n;
    const home = bucketX(to.n + k, from.n),
      up = e01(t / 420);
    const xAt = (j) => bucketX(j, from.n) + 1.1; // its lip is then over the middle of the one it fills
    const ease = over ? xAt(over - 1) + (xAt(over) - xAt(over - 1)) * e01(f / 0.3) : xAt(0);
    mover.position.set(home + (ease - home) * up, BENCH_Y, 0.06 + 1.35 * up);
    mover.rotation.y = -0.85 * up * (t < 420 + 520 * to.n ? 1 : 0);
    stream.visible = p > 0 && p < to.n && f > 0.25 && f < 0.95;
    if (stream.visible) {
      const x = bucketX(over, from.n),
        z = 0.1 + all[over].userData.water.scale.z;
      stream.position.set(x, BENCH_Y, z);
      stream.scale.z = Math.max(0.05, 1.7 - z);
    }
    if (t > 420 + 520 * to.n) mover.visible = false;
    if (T >= each * out) {
      stream.visible = false;
      poured(to);
    }
  }

  // ── "TRY ME" ── no words: what can be tapped next gives two small hops, a little apart, then waits in gold
  let hops = null,
    hopTimers = [];
  function hint() {
    hopTimers.forEach(clearTimeout);
    hopTimers = [];
    hops = null;
    if (reduced() || state.running || !state.done) return;
    const things = () => (canRegroup(state, state.b, state.shape) ? trays.children : state.buckets && fewer(state.buckets) ? buckets().slice(fewer(state.buckets).n) : []);
    if (!things().length) return;
    for (const wait of [700, 2600]) hopTimers.push(setTimeout(() => ((hops = { t0: performance.now(), things: things() }), requestRender()), wait));
  }
  function stepHops(now) {
    const t = (now - hops.t0) / 420;
    const z = t < 1 ? 0.14 * Math.sin(Math.PI * t) : 0;
    for (const g of hops.things) g.position.z = (g.userData.water ? 0.06 : 0) + z;
    if (hops.things === trays.children) pieces.position.z = z;
    if (t >= 1) hops = null;
  }

  function reset() {
    hopTimers.forEach(clearTimeout);
    hops = pour = null;
    stream.visible = false;
    pieces.position.z = 0;
    state.buckets = null;
    state.trail = [];
    motion = null;
    state.running = false;
    state.done = false;
    state.logged = 0;
    state.processed = 0;
    state.shares = Array(state.b).fill(0);
    state.wholes = Array(state.b).fill(0);
    build();
    drawTrays();
    drawBench();
    changed(false);
  }

  // ── RUNNING ── each whole: slide to the hopper, fall in, the cutter flashes, b pieces ride the chutes
  let motion = null;
  function run() {
    if (state.running) return false;
    if (state.done) {
      if (canRegroup(state, state.b, state.shape)) return false;
      reset();
    }
    state.running = true;
    buzz(10);
    if (reduced()) {
      while (state.processed < state.a) stepWhole();
      finish();
      return true;
    }
    motion = { k: 0, phase: 'slide', t0: performance.now() };
    goneFrom(1);
    changed(false);
    return true;
  }
  function stepWhole() {
    state.logged += 1;
    state.processed += 1;
    for (let j = 0; j < state.b; j++) state.shares[j] += 1;
    if (shelfWholes[state.processed - 1]) shelfWholes[state.processed - 1].visible = false;
  }
  function finish() {
    motion = null;
    flying.clear();
    state.running = false;
    state.done = true;
    lever.rotation.y = 0.35;
    if (canPour()) {
      state.buckets = { n: state.a, d: state.b };
      state.trail = [`${state.a}/${state.b}`];
    }
    drawTrays();
    drawBench();
    hint();
    changed();
  }
  const chuteTop = (i) => new V3(rx(i) * 0.5, -MD / 2 + 0.1, MZ);
  const DUR = { slide: 380, fall: 300, chop: 360, drop: 520 };
  function tick(now) {
    if (pour) return stepPour(now), true;
    if (hops) return stepHops(now), true;
    if (!motion) return false;
    const m = motion;
    const t = Math.min(1, (now - m.t0) / DUR[m.phase]);
    const k = state.processed;
    lever.rotation.y = 0.35 + 1.1 * (m.phase === 'slide' && k === 0 ? Math.sin(t * Math.PI) : 0);
    const whole = shelfWholes[k];
    const hopper = new V3(0, 0, MZ + MH + 0.55);
    if (m.phase === 'slide' && whole) {
      whole.position.lerpVectors(shelfSpot(k), hopper, t * t * (3 - 2 * t));
    } else if (m.phase === 'fall' && whole) {
      whole.position.lerpVectors(hopper, new V3(0, 0, MZ + 0.2), t * t);
      if (t >= 1) whole.visible = false;
    } else if (m.phase === 'chop') {
      // across the window, and at the next cut back again
      blade.position.x = (k % 2 ? -1 : 1) * BLADE_X * (2 * t * t * (3 - 2 * t) - 1);
      if (t >= 1) {
        // the pieces set off down the chutes
        flying.clear();
        for (let i = 0; i < state.b; i++) {
          const p = state.shape === 'water' ? mesh(new THREE.SphereGeometry(0.12, 16, 10), water, false) : pieceModel(state.shape, state.b, i);
          p.userData.lane = i;
          p.position.copy(chuteTop(i));
          flying.add(p);
        }
      }
    } else if (m.phase === 'drop') {
      for (const p of flying.children) {
        const i = p.userData.lane;
        p.position.lerpVectors(chuteTop(i), new V3(rx(i), RY + FLOOR_Y, 0.4), t * t);
      }
    }
    if (t >= 1) {
      const next = { slide: 'fall', fall: 'chop', chop: 'drop', drop: 'slide' }[m.phase];
      if (m.phase === 'drop') {
        stepWhole();
        flying.clear();
        drawTrays();
        changed(false);
        buzz(4);
        if (state.processed >= state.a) return finish(), true;
      }
      motion = { k: state.processed, phase: next, t0: now };
    }
    requestRender();
    return true;
  }

  function tapTray() {
    if (!state.done || state.running || !canRegroup(state, state.b, state.shape)) return false;
    const r = regroup(state, state.b);
    state.shares = r.shares;
    state.wholes = r.wholes;
    drawTrays();
    buzz([6, 30, 10]);
    hint();
    changed();
    return true;
  }

  // ── RECORD AND CONTROLS ──
  function changed(speak = true) {
    $('divRead').textContent = String(state.a);
    $('dsrRead').textContent = String(state.b);
    for (const s of SHAPES) $('shape-' + s).setAttribute('aria-pressed', String(s === state.shape));
    for (const id of ['divDown', 'divUp', 'dsrDown', 'dsrUp', ...SHAPES.map((s) => 'shape-' + s)]) $(id).disabled = state.running;
    $('runBtn').disabled = state.running || (state.done && canRegroup(state, state.b, state.shape));
    $('runBtn').setAttribute('aria-label', state.done ? 'Clear the trays and run again' : 'Pull the lever');
    const w = written(state.a, state.b);
    const each = state.wholes.some((x) => x) ? w.mixed : w.improper;
    let html = `<span style="color:${state.shape === 'water' ? '#1f6fae' : RED}">${state.a}</span><span>÷</span><span style="color:#4169E1">${state.b}</span>`;
    if (state.done) {
      const sure = (t) => `<span>=</span><span class="ok">${t}</span>`;
      if (!state.shown) html += '<span>=</span><span>?</span>';
      else if (state.trail.length > 1) html += state.trail.map(sure).join('');
      else {
        html += sure(w.improper);
        if (state.wholes.some((x) => x)) html += sure(w.mixed);
      }
    }
    $('eyeBtn').setAttribute('aria-pressed', String(state.shown));
    $('eyeBtn').setAttribute('aria-label', state.shown ? 'Cover the answer' : 'Show the answer');
    $('eyeBtn').title = state.shown ? 'Cover the answer' : 'Show the answer';
    $('rec').innerHTML = html;
    requestRender();
    if (speak && state.done) live.textContent = state.shown ? `${state.a} shared by ${state.b}: each gets ${state.trail.at(-1) ?? each}${state.shape === 'water' ? ' of a litre' : ''}.` : `${state.a} shared by ${state.b}. Shared out evenly.`;
  }
  const change = (key, d) => {
    if (state.running) return;
    const [lo, hi] = LIMITS[key === 'a' ? 'dividend' : 'divisor'];
    const n = Math.max(lo, Math.min(hi, state[key] + d));
    if (n === state[key]) return refuse(ctx, $(key === 'a' ? 'divRead' : 'dsrRead'));
    state[key] = n;
    reset();
  };
  $('divDown').onclick = () => change('a', -1);
  $('divUp').onclick = () => change('a', 1);
  $('dsrDown').onclick = () => change('b', -1);
  $('dsrUp').onclick = () => change('b', 1);
  for (const s of SHAPES)
    $('shape-' + s).onclick = () => {
      if (state.running) return;
      state.shape = s;
      reset();
    };
  $('runBtn').onclick = () => run();
  $('eyeBtn').onclick = () => {
    state.shown = !state.shown;
    drawTrays();
    if (!pour) drawBench();
    changed();
  };

  const ptr = pointer(ctx);
  const pickables = () => [lever, ...trays.children, ...buckets()];
  on('pointerup', (e) => {
    const o = ptr.pick(e.clientX, e.clientY, pickables());
    if (!o) return;
    if (o.userData.pick.lever) run();
    else if (o.userData.pick.bucket !== undefined) startPour() || (state.buckets && !pour && refuse(ctx, bench.children[0]));
    else if (o.userData.pick.tray !== undefined) tapTray();
  });
  on('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') startPour() || run() || tapTray();
    else if (e.key === 'r' || e.key === 'R') tapTray();
    else return;
    e.preventDefault();
  });

  function bounds() {
    const W = Math.max(width(), state.a * 1.15 + 0.4);
    const tall = state.shape === 'water' ? Math.max(1, Math.ceil(state.a / state.b)) : 0.4;
    return new THREE.Box3(new V3(-W / 2 - 0.4, canPour() ? BENCH_Y - 1.1 : RY - 1.1, 0), new V3(W / 2 + 0.5, SHELF_Y + 0.6, Math.max(SHELF_Z + 1.1, tall + 0.2)));
  }
  reset();

  return {
    bounds,
    focusElevation: 0.45,
    faceForward: true,
    directTap: (x, y) => !!ptr.pick(x, y, pickables()),
    save: () => ({ a: state.a, b: state.b, shape: state.shape, running: state.running, done: state.done, logged: state.logged, shares: [...state.shares], wholes: [...state.wholes], shown: state.shown, ghosts: shelfGhosts.filter((g) => g.visible).length, trail: [...state.trail], pouring: !!pour, regroupable: canRegroup(state, state.b, state.shape) }),
    targets: () => {
      const t = { lever: lever.position.clone().add(new V3(Math.sin(lever.rotation.y) * 0.95, 0, Math.cos(lever.rotation.y) * 0.95)) };
      for (let i = 0; i < state.b; i++) t['tray' + i] = new V3(rx(i) + 0.4, RY - TRAY_D / 2 + 0.12, 0.08);
      buckets().forEach((g, i) => (t['bucket' + i] = g.position.clone().add(new V3(0, -0.5, 0.75))));
      return t;
    },
    tick,
    leave() {
      hopTimers.forEach(clearTimeout);
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
