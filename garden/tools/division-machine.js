// Native Garden rebuild of apps/division-machine/index.html. A floor machine:
// catalog row ['division-machine', 'Division Machine', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (5.NF.3): a fraction is a division. a ÷ b shares a wholes among b people. Pull the
// lever and the wholes go through the machine one at a time: each drops into the hopper, the cutter
// splits it into b equal pieces, and one piece rides down each chute to each person's tray. After all a
// wholes, every tray holds a pieces of 1/b: a/b each. The big ledger on the machine counts the wholes
// as they go (1/b, 2/b … a/b). When a tray holds b pieces or more, tap it and every tray fuses b pieces
// back into a whole: 5 ÷ 2 = 5/2 = 2 1/2. Four kinds of whole, as in the original: slabs, pucks (whose
// pieces are wedges), rods and water (a litre jar poured out evenly into glass tanks). Dividend 1–12,
// divisor 1–9.
import * as THREE from 'three';
import { V3, buzz, refuse, reduced, phys, enamel, steel, darkSteel, matte, mesh, box, lathe, decal, relabel, pointer, RECORD_CSS, button, glyph, FONT } from '../kit.js';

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
export function written(a, b) {
  const w = Math.floor(a / b),
    r = a % b;
  return { improper: `${a}/${b}`, mixed: r ? (w ? `${w} ${r}/${b}` : `${r}/${b}`) : String(w), whole: w, rest: r };
}

const PITCH = 1.35; // receiver spacing
const MZ = 1.35; // the housing's underside
const MH = 1.0; // housing height
const MD = 1.3; // housing depth
const RY = -1.9; // receivers' centre line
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
</div>
<div class="record kit" id="record"><div class="rec" id="rec"></div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.dm-n { align-self: center; font: 800 20px ${FONT}; min-width: 1.6em; text-align: center; color: #DC143C; font-variant-numeric: tabular-nums; } .dm-b { color: #4169E1; } .tools svg[viewBox] { width: 24px; height: 18px; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  const state = { a: 5, b: 2, shape: 'slab', running: false, done: false, logged: 0, processed: 0, shares: [], wholes: [] };

  // ── MATERIALS ──
  const metal = steel(),
    dark = darkSteel();
  const housing = enamel(0xf3f2ef);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  const red = enamel(RED);
  const water = new THREE.MeshPhysicalMaterial({ color: WATER, roughness: 0.1, transparent: true, opacity: 0.72 });
  const trayMat = matte(0xe5e5ea);

  const machine = new THREE.Group(),
    shelf = new THREE.Group(),
    trays = new THREE.Group(),
    pieces = new THREE.Group(),
    flying = new THREE.Group();
  group.add(machine, shelf, trays, pieces, flying);
  let ledger = null,
    lever = null,
    blade = null;
  const width = () => Math.max(6.2, state.b * PITCH + 1.4);
  const rx = (i) => (i - (state.b - 1) / 2) * PITCH;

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
      const j = mesh(box(1.02, 1.02, 1.02, 0.04), glass, false);
      j.position.z = 0.51;
      const w = mesh(box(0.98, 0.98, 0.98, 0.03), water, false);
      w.position.z = 0.5;
      g.add(j, w);
    }
    return g;
  }
  function pieceModel(shape, b, k = 0) {
    const g = new THREE.Group();
    if (shape === 'slab') {
      const m = mesh(box(1 / b - 0.012, 0.5, 0.2, Math.min(0.04, 0.3 / b)), red);
      m.position.z = 0.1;
      g.add(m);
      g.userData.w = 1 / b;
    } else if (shape === 'puck') {
      const span = (Math.PI * 2) / b;
      const m = mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.16, 48, 1, false, k * span + 0.01, span - 0.02).rotateX(Math.PI / 2), red);
      m.position.z = 0.08;
      g.add(m);
    } else {
      const m = mesh(box(1 / b - 0.012, 0.16, 0.16, Math.min(0.04, 0.3 / b)), red);
      m.position.z = 0.08;
      g.add(m);
      g.userData.w = 1 / b;
    }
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
    const win = mesh(box(1.6, 0.02, 0.6, 0.05), glass, false);
    win.position.set(0, -MD / 2 - 0.01, MZ + MH / 2);
    machine.add(win);
    blade = mesh(box(0.03, 0.4, 0.62, 0.01), metal);
    blade.position.set(0, -MD / 2 + 0.25, MZ + MH / 2);
    blade.visible = false;
    machine.add(blade);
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
    for (let k = 0; k < state.a; k++) {
      const w = wholeModel(state.shape);
      if (state.shape === 'water') w.scale.setScalar(0.85);
      w.position.copy(shelfSpot(k));
      shelf.add(w);
      shelfWholes.push(w);
    }
    ctx.syncBounds?.(bounds());
  }
  let shelfWholes = [];
  const shelfSpot = (k) => new V3((k - (state.a - 1) / 2) * 1.15, SHELF_Y, SHELF_Z);
  function trayFor(i) {
    const g = new THREE.Group();
    if (state.shape === 'water') {
      // a glass tank one unit square, tall enough for the most it will hold
      const h = Math.max(1, Math.ceil(state.a / state.b));
      const tk = mesh(box(1.04, 1.04, h + 0.04, 0.04), glass, false);
      tk.position.z = h / 2 + 0.02;
      g.add(tk);
      for (let l = 1; l <= h; l++) {
        const line = mesh(new THREE.BoxGeometry(0.3, 0.01, 0.012), dark, false);
        line.position.set(-0.36, -0.52, l);
        g.add(line);
      }
    } else {
      const base = mesh(box(PITCH - 0.12, 1.5, 0.06, 0.03), trayMat, false);
      base.position.z = 0.03;
      g.add(base);
    }
    const lab = decal(' ', RED, 1.1, 0.34, { weight: 800 });
    lab.position.set(0, -0.95, 0.065);
    g.add(lab);
    g.userData.label = lab;
    g.userData.pick = { tray: i };
    g.position.set(rx(i), RY, 0);
    return g;
  }

  // ── WHAT EACH TRAY HOLDS ── its regrouped wholes at the back, its pieces in rows of b in front
  function drawTrays() {
    pieces.clear();
    for (let i = 0; i < state.b; i++) {
      const x0 = rx(i),
        k = state.shares[i] || 0,
        w = state.wholes[i] || 0;
      if (state.shape === 'water') {
        const lit = k / state.b;
        if (lit > 0) {
          const m = mesh(box(0.98, 0.98, lit, Math.min(0.03, lit / 3)), water, false);
          m.position.set(x0, RY, lit / 2 + 0.03);
          pieces.add(m);
        }
      } else {
        for (let j = 0; j < w; j++) {
          const m = wholeModel(state.shape);
          if (state.shape === 'puck') m.scale.setScalar(0.62);
          m.position.set(x0, RY + 0.45, 0.06 + j * (state.shape === 'slab' ? 0.21 : 0.17));
          pieces.add(m);
        }
        for (let j = 0; j < k; j++) {
          const row = Math.floor(j / state.b),
            col = j % state.b;
          const m = pieceModel(state.shape, state.b, col);
          if (state.shape === 'puck') {
            m.scale.setScalar(0.62);
            m.position.set(x0, RY - 0.05 - (row % 2) * 0.05, 0.06 + row * 0.11);
          } else {
            const pw = 1 / state.b;
            m.position.set(x0 - 0.5 + pw * (col + 0.5), RY + 0.05 - (row % 3) * (state.shape === 'slab' ? 0.52 : 0.2), 0.06 + Math.floor(row / 3) * 0.21);
          }
          pieces.add(m);
        }
      }
      const lab = trays.children[i]?.userData.label;
      if (lab) relabel(lab, k || w ? written(k + w * state.b, state.b)[w ? 'mixed' : 'improper'].replace(/^(\d+) /, '$1 ') : ' ', state.shape === 'water' ? '#1f6fae' : RED, { weight: 800 });
    }
    relabel(ledger, state.logged ? `${state.logged}/${state.b}` : `0/${state.b}`, state.shape === 'water' ? '#1f6fae' : RED, { weight: 900 });
  }

  function reset() {
    motion = null;
    state.running = false;
    state.done = false;
    state.logged = 0;
    state.processed = 0;
    state.shares = Array(state.b).fill(0);
    state.wholes = Array(state.b).fill(0);
    build();
    drawTrays();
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
    blade.visible = false;
    state.running = false;
    state.done = true;
    lever.rotation.y = 0.35;
    drawTrays();
    changed();
  }
  const DUR = { slide: 380, fall: 300, chop: 360, drop: 520 };
  function tick(now) {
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
      blade.visible = true;
      blade.position.x = (t - 0.5) * 1.4;
      if (t >= 1) {
        blade.visible = false;
        // the pieces set off down the chutes
        flying.clear();
        for (let i = 0; i < state.b; i++) {
          const p = state.shape === 'water' ? mesh(new THREE.SphereGeometry(0.12, 16, 10), water, false) : pieceModel(state.shape, state.b, i);
          if (state.shape === 'puck') p.scale.setScalar(0.62);
          p.userData.lane = i;
          flying.add(p);
        }
      }
    } else if (m.phase === 'drop') {
      for (const p of flying.children) {
        const i = p.userData.lane;
        const from = new V3(rx(i) * 0.5, -MD / 2 + 0.1, MZ),
          to = new V3(rx(i), RY, 0.4);
        p.position.lerpVectors(from, to, t * t);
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
      html += `<span>=</span><span class="ok">${w.improper}</span>`;
      if (state.wholes.some((x) => x)) html += `<span>=</span><span class="ok">${w.mixed}</span>`;
      else if (state.shape === 'water' && state.a < state.b && gcd(state.a, state.b) > 1) html += `<span>=</span><span class="ok">${state.a / gcd(state.a, state.b)}/${state.b / gcd(state.a, state.b)}</span>`;
      if (canRegroup(state, state.b, state.shape)) html += `<span style="font-weight:600;font-size:.6em;color:#86868b">tap a tray to make wholes</span>`;
    }
    $('rec').innerHTML = html;
    requestRender();
    if (speak && state.done) live.textContent = `${state.a} shared by ${state.b}: each gets ${each}${state.shape === 'water' ? ' of a litre' : ''}.`;
    void each;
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

  const ptr = pointer(ctx);
  const pickables = () => [lever, ...trays.children];
  on('pointerup', (e) => {
    const o = ptr.pick(e.clientX, e.clientY, pickables());
    if (!o) return;
    if (o.userData.pick.lever) run();
    else if (o.userData.pick.tray !== undefined) tapTray();
  });
  on('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') run() || tapTray();
    else if (e.key === 'r' || e.key === 'R') tapTray();
    else return;
    e.preventDefault();
  });

  function bounds() {
    const W = Math.max(width(), state.a * 1.15 + 0.4);
    const tall = state.shape === 'water' ? Math.max(1, Math.ceil(state.a / state.b)) : 0.4;
    return new THREE.Box3(new V3(-W / 2 - 0.4, RY - 1.2, 0), new V3(W / 2 + 0.5, SHELF_Y + 0.6, Math.max(SHELF_Z + 1.1, tall + 0.2)));
  }
  reset();

  return {
    bounds,
    focusElevation: 0.45,
    faceForward: true,
    directTap: (x, y) => !!ptr.pick(x, y, pickables()),
    save: () => ({ a: state.a, b: state.b, shape: state.shape, running: state.running, done: state.done, logged: state.logged, shares: [...state.shares], wholes: [...state.wholes], regroupable: canRegroup(state, state.b, state.shape) }),
    targets: () => {
      const t = { lever: lever.position.clone().add(new V3(Math.sin(lever.rotation.y) * 0.95, 0, Math.cos(lever.rotation.y) * 0.95)) };
      for (let i = 0; i < state.b; i++) t['tray' + i] = new V3(rx(i) + 0.45, RY - 0.55, 0.08);
      return t;
    },
    tick,
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
