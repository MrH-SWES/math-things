// Native Garden rebuild of apps/balance-scale/index.html. A floor instrument:
// catalog row ['balance-scale', 'Balance Scale', 0].
// Coordinates are local to ctx.group: x runs right, y away from the viewer, z up.
//
// The teaching move (1.OA.D.7–8 through 6.EE): the equal sign means "the same amount as". An
// equal-arm balance whose beam weighs values, not grams: it leans toward the side worth more and
// levels, with a green light at the pivot once it rests, only when both pans hold the same amount. Six sets, as in
// the original:
//   Numbers   tiles of 1, 2, 5 and 10
//   Money     coins and bills at their real size (1¢ to $20)
//   x         the same tiles and x tiles; the teacher sets x with − and +. The button between them reads
//             x = ? until it is tapped, so the value is there to be worked out
//   Fractions bars from 1 to 1/12, every one cut from the same whole, in the Garden's fraction colours; a
//             full row on a pan is as long as the whole bar; totals add exactly
//   Decimals  a whole, tenths and hundredths in place-value colours (a cube, flats, rods)
//   Mystery x a balanced equation is set on locked pans. Build a guess for x on the guess plate from
//             1, 2, 5 and 10; x is worth the guess, so the beam levels only at the answer. Three levels.
//
// Drag a piece onto either pan. A tap on a piece in the tray sends one to the pan last used, and a tap on
// a pan makes it that one (it bobs). Tap a piece on a pan to take it off; drag it to the other pan. The eye shows
// each side's total and the comparison (7 < 10, ½ + ¼ = ¾ …).
import * as THREE from 'three';
import { fractionColor } from '../math-things-fractions.js';
import { DECIMAL_UNIT_COLORS } from '../decimal-geometry.js';
import { V3, buzz, refuse, reduced, phys, enamel, steel, darkSteel, matte, mesh, box, lathe, decal, relabel, pointer, gestures, RECORD_CSS, EYE, CLEAR, NEW, glyph, button } from '../kit.js';

// ── THE MATH ── exact sums: every value is a fraction n/d (money in cents, decimals in hundredths)
const gcd = (a, b) => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
};
export const Q = (n, d = 1) => {
  const g = gcd(n, d) * Math.sign(d);
  return { n: n / g, d: d / g };
};
export const add = (a, b) => Q(a.n * b.d + b.n * a.d, a.d * b.d);
export const cmp = (a, b) => Math.sign(a.n * b.d - b.n * a.d);
const num = (q) => q.n / q.d;

const BLOCKS = [1, 2, 5, 10];
export const SETS = {
  numbers: { name: 'Numbers', pieces: BLOCKS.map((v) => ({ kind: 'block', key: 'n' + v, label: String(v), q: Q(v) })) },
  money: {
    name: 'Money',
    pieces: [
      { kind: 'coin', key: 'penny', label: '1¢', q: Q(1, 100), r: 0.0953, color: 0xc47a4c, words: 'ONE CENT' },
      { kind: 'coin', key: 'nickel', label: '5¢', q: Q(5, 100), r: 0.106, color: 0xb8b8b2, words: 'FIVE CENTS' },
      { kind: 'coin', key: 'dime', label: '10¢', q: Q(10, 100), r: 0.0896, color: 0xcdd1d7, words: 'ONE DIME' },
      { kind: 'coin', key: 'quarter', label: '25¢', q: Q(25, 100), r: 0.1213, color: 0xcdd1d7, words: 'QUARTER' },
      { kind: 'bill', key: 'one', label: '$1', q: Q(1), tint: '#DFE5D5', ink: '#2F5A3C' },
      { kind: 'bill', key: 'five', label: '$5', q: Q(5), tint: '#E5DFE9', ink: '#5A3F6E' },
      { kind: 'bill', key: 'ten', label: '$10', q: Q(10), tint: '#EDE0CF', ink: '#8A4A1F' },
      { kind: 'bill', key: 'twenty', label: '$20', q: Q(20), tint: '#E3E6D2', ink: '#3D6B3A' },
    ],
  },
  equation: { name: 'x', pieces: [{ kind: 'x', key: 'x', label: 'x', q: null }, ...BLOCKS.map((v) => ({ kind: 'block', key: 'n' + v, label: String(v), q: Q(v) }))] },
  fractions: {
    name: 'Fractions',
    pieces: [1, 2, 3, 4, 6, 8, 10, 12].map((d) => ({ kind: 'bar', key: 'f' + d, label: d === 1 ? '1' : '1/' + d, q: Q(1, d), d })),
  },
  decimals: {
    name: 'Decimals',
    pieces: [
      { kind: 'dec', key: 'one', label: '1', q: Q(1), size: 'one' },
      { kind: 'dec', key: 'tenth', label: '0.1', q: Q(1, 10), size: 'tenth' },
      { kind: 'dec', key: 'hundredth', label: '0.01', q: Q(1, 100), size: 'hundredth' },
    ],
  },
  mystery: { name: 'Mystery x', pieces: BLOCKS.map((v) => ({ kind: 'block', key: 'n' + v, label: String(v), q: Q(v) })) },
};
export const SET_ORDER = ['numbers', 'money', 'equation', 'fractions', 'decimals', 'mystery'];
export const PAN_MAX = 24;

// Greedy 10, 5, 2, 1 pieces, as the original builds its puzzles.
export const makeNum = (n) => {
  const out = [];
  for (const d of [10, 5, 2, 1]) while (n >= d) out.push('n' + d), (n -= d);
  return out;
};
// The original's Mystery x generator: level 1 warms up with x + a, a + x and x = n; level 2 adds 2x and
// 3x; level 3 drops x = n and adds 2x + a.
export function mysteryPuzzle(level, rnd = Math.random) {
  const ri = (a, b) => Math.floor(rnd() * (b - a + 1)) + a;
  const pool = [
    ['x_plus_a', 'x_plus_a', 'a_plus_x', 'a_plus_x', 'x_eq_n'],
    ['x_plus_a', 'a_plus_x', 'x_eq_n', 'two_x', 'three_x'],
    ['x_plus_a', 'a_plus_x', 'two_x', 'two_x', 'three_x', 'two_x_plus_a'],
  ][Math.max(0, Math.min(2, level - 1))];
  const type = pool[ri(0, pool.length - 1)];
  let x, a, left, right, eq, sub;
  if (type === 'x_eq_n') (x = ri(1, 10)), (left = ['x']), (right = makeNum(x)), (eq = `x = ${x}`), (sub = `${x} = ${x}`);
  else if (type === 'x_plus_a' || type === 'a_plus_x') {
    (x = ri(1, 8)), (a = ri(1, 5));
    left = type === 'x_plus_a' ? ['x', ...makeNum(a)] : [...makeNum(a), 'x'];
    right = makeNum(x + a);
    eq = type === 'x_plus_a' ? `x + ${a} = ${x + a}` : `${a} + x = ${x + a}`;
    sub = type === 'x_plus_a' ? `${x} + ${a} = ${x + a}` : `${a} + ${x} = ${x + a}`;
  } else if (type === 'two_x') (x = ri(1, 9)), (left = ['x', 'x']), (right = makeNum(2 * x)), (eq = `2x = ${2 * x}`), (sub = `${x} + ${x} = ${2 * x}`);
  else if (type === 'three_x') (x = ri(1, 5)), (left = ['x', 'x', 'x']), (right = makeNum(3 * x)), (eq = `3x = ${3 * x}`), (sub = `${x} + ${x} + ${x} = ${3 * x}`);
  else (x = ri(1, 6)), (a = ri(1, 4)), (left = ['x', 'x', ...makeNum(a)]), (right = makeNum(2 * x + a)), (eq = `2x + ${a} = ${2 * x + a}`), (sub = `${x} + ${x} + ${a} = ${2 * x + a}`);
  return { type, x, left, right, eq, sub };
}

// The original's lean: degrees, toward the side worth more, 12° at most; money leans by order of size.
export function tiltDeg(set, L, R, balanced, exact) {
  if (balanced) return 0;
  const diff = num(R) - num(L);
  if (set === 'money') return Math.sign(diff) * Math.min(12, Math.log10(Math.abs(diff) + 1) * 6.2 * 10);
  if (exact) return Math.max(-12, Math.min(12, diff * 8));
  return Math.max(-12, Math.min(12, diff * 0.72));
}

export function format(q, set) {
  if (set === 'money') {
    const c = Math.round(num(q) * 100);
    return c >= 100 ? '$' + (c % 100 ? (c / 100).toFixed(2) : c / 100) : c + '¢';
  }
  if (set === 'decimals') return String(Math.round(num(q) * 100) / 100);
  if (q.d === 1) return String(q.n);
  const w = Math.floor(q.n / q.d),
    r = q.n - w * q.d;
  return (w ? w + ' ' : '') + r + '/' + q.d;
}

const A = 2.4; // half the beam
const PIVOT_Z = 3.25;
const HANG = 1.75; // beam end to the pan's floor
const PAN_R = 1.15;
const DISH_H = 0.12;
const TRAY_Y = -2.45;
const ROW_D = 1.2; // one row of wells in the tray; eight kinds take two rows
const TRAY_MAX_D = 2 * ROW_D + 0.3;
const GREEN = 0x3ef2a4;
const WHOLE = 1.44, // a whole fraction bar; the rest are cut from it
  BAR_D = 0.27;

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Pieces">
${SET_ORDER.map((k, i) => button('set-' + k, SETS[k].name + (k === 'equation' ? ' (unknown)' : ''), glyph({ numbers: '12', money: '¢', equation: 'x', fractions: '½', decimals: '.1', mystery: 'x?' }[k], k === 'numbers' || k === 'decimals' || k === 'mystery'), i === 0)).join('\n')}
</div>
<div class="tools" role="group" aria-label="Unknown" id="xTools" hidden>
${button('xDown', 'Make x one less', glyph('−'))}
<button class="tool bs-x" id="xRead" aria-pressed="false" aria-label="Show what x is" title="Show what x is">x = ?</button>
${button('xUp', 'Make x one more', glyph('+'))}
</div>
<div class="tools" role="group" aria-label="Mystery x" id="myTools" hidden>
${button('level', 'Level 1 of 3', glyph('1'))}
${button('newPuzzle', 'New mystery', NEW)}
</div>
<div class="tools" role="group" aria-label="View">
${button('recordBtn', 'Show the totals', EYE, false)}
${button('clearBtn', 'Empty the pans', CLEAR)}
</div>
</div>
<div class="record kit off" id="record"><div class="rec" id="rec"></div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.tool.bs-x { width: auto; padding: 0 8px; font-weight: 800; font-size: 17px; min-width: 3.9em; text-align: center; color: #3a3d42; font-variant-numeric: tabular-nums; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');

  // ── MATERIALS ──
  const metal = steel(),
    dark = darkSteel();
  const dishMat = phys(0xc9ccd1, { metalness: 0.85, roughness: 0.26 });
  const trayMat = matte(0xe5e5ea),
    wellMat = matte(0xd1d1d6, 0.7);
  const padMat = new THREE.MeshBasicMaterial({ visible: false });
  const lampMat = phys(0x9aa0a8, { metalness: 0.2, roughness: 0.3, emissive: 0x000000 });
  const tileMat = phys(0xfbfaf7, { roughness: 0.3, clearcoat: 0.9 });
  const xMat = enamel(0x1f2a44);
  const coinMats = new Map();
  const coinMat = (c) => coinMats.get(c) ?? coinMats.set(c, phys(c, { metalness: 0.85, roughness: 0.32 })).get(c);
  const barMats = new Map();
  const barMat = (d) => barMats.get(d) ?? barMats.set(d, enamel(fractionColor(d))).get(d);
  const decMats = new Map();
  const decMat = (s) => decMats.get(s) ?? decMats.set(s, enamel(DECIMAL_UNIT_COLORS[s])).get(s);

  // ── THE BALANCE ── a plinth, a column, the beam on a knife edge and two hanging dishes
  const plinth = mesh(box(2.2, 1.1, 0.2, 0.06), dark);
  plinth.position.set(0, 0, 0.1);
  const column = mesh(lathe([[0, 0], [0.16, 0], [0.12, 0.2], [0.09, 0.3], [0.09, PIVOT_Z - 0.5], [0.13, PIVOT_Z - 0.35], [0.0, PIVOT_Z - 0.3]], 32), metal);
  column.position.z = 0.2;
  const fork = mesh(box(0.32, 0.36, 0.42, 0.05), metal);
  fork.position.set(0, 0, PIVOT_Z - 0.1);
  group.add(plinth, column, fork);
  const lamp = mesh(new THREE.SphereGeometry(0.13, 32, 16), lampMat);
  lamp.position.set(0, -0.2, PIVOT_Z - 0.32);
  group.add(lamp);
  const eqSign = decal('=', '#ffffff', 0.5, 0.5, { weight: 800 });
  eqSign.rotation.x = Math.PI / 2;
  eqSign.position.set(0, -0.556, 0);
  plinth.add(eqSign);

  const beam = new THREE.Group();
  beam.position.set(0, 0, PIVOT_Z);
  const bar = mesh(box(2 * A + 0.3, 0.16, 0.22, 0.05), metal);
  const hub = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 32), dark);
  const needle = mesh(box(0.05, 0.04, 0.9, 0.015), dark);
  needle.position.set(0, -0.1, 0.5);
  beam.add(bar, hub, needle);
  for (const s of [-1, 1]) {
    const knob = mesh(new THREE.SphereGeometry(0.1, 20, 12), dark);
    knob.position.set(s * A, 0, -0.12);
    beam.add(knob);
  }
  group.add(beam);
  // a fixed arc behind the needle: level is straight up
  const arc = mesh(new THREE.TorusGeometry(0.85, 0.012, 8, 48, (24 * Math.PI) / 180).rotateZ(Math.PI / 2 - (12 * Math.PI) / 180).rotateX(Math.PI / 2), dark, false);
  arc.position.set(0, 0.02, PIVOT_Z + 0.02);
  const zeroTick = mesh(box(0.025, 0.02, 0.14, 0.005), dark, false);
  zeroTick.position.set(0, 0.02, PIVOT_Z + 0.9);
  group.add(arc, zeroTick);

  const pans = {};
  for (const side of ['L', 'R']) {
    const g = new THREE.Group();
    const dish = mesh(lathe([[0, 0], [PAN_R * 0.92, 0], [PAN_R, DISH_H * 0.6], [PAN_R + 0.03, DISH_H], [PAN_R - 0.02, DISH_H], [PAN_R * 0.9, 0.03], [0, 0.03]], 64), dishMat);
    dish.userData.pick = { pan: side };
    g.add(dish);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + Math.PI / 2;
      const p0 = new V3(Math.cos(a) * (PAN_R - 0.04), Math.sin(a) * (PAN_R - 0.04), DISH_H);
      const p1 = new V3(0, 0, HANG - 0.12);
      const len = p0.distanceTo(p1);
      const wire = mesh(new THREE.CylinderGeometry(0.008, 0.008, len, 6), dark, false);
      wire.position.copy(p0).add(p1).multiplyScalar(0.5);
      wire.quaternion.setFromUnitVectors(new V3(0, 1, 0), p1.clone().sub(p0).normalize());
      g.add(wire);
    }
    const hook = mesh(new THREE.TorusGeometry(0.07, 0.015, 8, 20).rotateX(Math.PI / 2), dark, false);
    hook.position.z = HANG - 0.07;
    g.add(hook);
    const pile = new THREE.Group();
    pile.position.z = 0.03;
    g.add(pile);
    group.add(g);
    pans[side] = { group: g, dish, pile, list: [] };
  }

  // ── THE TRAY ── one well per kind of piece in the current set, a sample in each; a guess plate for Mystery x
  const tray = new THREE.Group();
  tray.position.set(0, TRAY_Y, 0);
  group.add(tray);
  const guessPlate = new THREE.Group();
  const guess = { list: [] };

  // ── PIECES ── each built standing on z = 0, centred; w across, d deep, h tall
  function model(def) {
    const g = new THREE.Group();
    let w, d, h;
    if (def.kind === 'block' || def.kind === 'x') {
      w = d = { n1: 0.42, n2: 0.46, n5: 0.52, n10: 0.6, x: 0.52 }[def.key];
      h = 0.16;
      g.add(mesh(box(w, d, h, 0.04), def.kind === 'x' ? xMat : tileMat));
      const t = decal(def.label, def.kind === 'x' ? '#F2C14E' : '#1D1D1F', w * 0.86, w * 0.86, { weight: def.kind === 'x' ? 700 : 800, fill: 0.78 });
      t.position.z = h + 0.002;
      g.children[0].position.z = h / 2;
      g.add(t);
    } else if (def.kind === 'coin') {
      w = d = def.r * 2;
      h = 0.018;
      const c = mesh(new THREE.CylinderGeometry(def.r, def.r, h, 40).rotateX(Math.PI / 2), coinMat(def.color));
      c.position.z = h / 2;
      const t = decal(def.label, '#3a3d42', def.r * 1.5, def.r * 0.9, { weight: 800 });
      t.position.z = h + 0.002;
      g.add(c, t);
    } else if (def.kind === 'bill') {
      (w = 1.56), (d = 0.663), (h = 0.012);
      const b = mesh(box(w, d, h, 0.004, 1), matte(def.tint, 0.8));
      b.position.z = h / 2;
      const t = decal(def.label, def.ink, 0.6, 0.36, { weight: 800 });
      t.position.z = h + 0.002;
      const c1 = decal(def.label, def.ink, 0.22, 0.13);
      c1.position.set(-w / 2 + 0.16, d / 2 - 0.1, h + 0.002);
      const c2 = c1.clone();
      c2.position.set(w / 2 - 0.16, -d / 2 + 0.1, h + 0.002);
      g.add(b, t, c1, c2);
    } else if (def.kind === 'bar') {
      (w = WHOLE / def.d), (d = BAR_D), (h = 0.12);
      const b = mesh(box(w - 0.014, d - 0.014, h, Math.min(0.025, w * 0.2)), barMat(def.d));
      b.position.z = h / 2;
      g.add(b);
      if (w > 0.2) {
        const t = decal(def.d === 1 ? '1' : '1/' + def.d, '#1D1D1F', Math.min(0.36, w * 0.92), 0.2, { weight: 800 });
        t.position.z = h + 0.002;
        g.add(t);
      }
    } else {
      // decimals lie flat: a whole cube, a tenth flat, a hundredth rod
      const dims = { one: [1, 1, 1], tenth: [1, 1, 0.1], hundredth: [1, 0.1, 0.1] }[def.size];
      [w, d, h] = dims;
      const b = mesh(box(w - 0.01, d - 0.01, h - 0.01, Math.min(0.02, h * 0.2)), decMat(def.size));
      b.position.z = h / 2;
      g.add(b);
    }
    g.userData.size = { w, d, h };
    return g;
  }
  const defOf = (key) => {
    for (const k of SET_ORDER) for (const p of SETS[k].pieces) if (p.key === key) return p;
    return null;
  };

  // ── STATE ──
  const state = { set: 'numbers', active: 'L', record: false, x: 2 + Math.floor(Math.random() * 8), xShown: false, level: 1, puzzle: null, locked: false, solved: false };
  let seq = 0;
  function makeItem(key) {
    const def = defOf(key);
    const m = model(def);
    const it = { id: ++seq, key, def, model: m };
    m.userData.pick = { item: it };
    m.traverse((o) => (o.userData.owner = it));
    return it;
  }
  const value = (it) => (it.def.kind === 'x' ? Q(state.puzzle ? guessTotal() || 1 : state.x) : it.def.q);
  const total = (list) => list.reduce((s, it) => add(s, value(it)), Q(0));
  const guessTotal = () => guess.list.reduce((s, it) => s + it.def.q.n, 0);

  // Lay a pan's pieces out in rows, then the next layer. A row of fraction bars is exactly a whole long, end
  // to end with no gaps, so a full row lines up with the whole bar.
  function layout(list, square = PAN_R * 1.42) {
    let z = 0,
      layerH = 0;
    const bars = list.length && list.every((it) => it.def.kind === 'bar');
    const deep = square;
    if (bars) square = WHOLE;
    let x = -square / 2,
      y = deep / 2,
      rowD = 0;
    for (const it of list) {
      const { w, d, h } = it.model.userData.size;
      const gap = bars ? 0 : 0.03;
      if (x + w > square / 2 + 1e-6 && x > -square / 2) (x = -square / 2), (y -= rowD + 0.03), (rowD = 0);
      if (y - d < -deep / 2 - 1e-6 && y < deep / 2) (x = -square / 2), (y = deep / 2), (z += layerH + 0.004), (layerH = 0), (rowD = 0);
      it.model.rotation.z = 0;
      it.model.position.set(x + w / 2, y - d / 2, z);
      x += w + gap;
      rowD = Math.max(rowD, d);
      layerH = Math.max(layerH, h);
    }
  }
  function relayout(side) {
    const p = pans[side];
    for (const it of p.list) if (it.model.parent !== p.pile) p.pile.add(it.model);
    p.pile.updateMatrixWorld(true);
    // centre in pile-local coordinates
    layoutLocal(p.list);
  }
  function layoutLocal(list, square) {
    layout(list, square);
    let minx = Infinity,
      maxx = -Infinity,
      miny = Infinity,
      maxy = -Infinity;
    for (const it of list) {
      const { w, d } = it.model.userData.size;
      minx = Math.min(minx, it.model.position.x - w / 2);
      maxx = Math.max(maxx, it.model.position.x + w / 2);
      miny = Math.min(miny, it.model.position.y - d / 2);
      maxy = Math.max(maxy, it.model.position.y + d / 2);
    }
    if (!list.length) return;
    const cx = (minx + maxx) / 2,
      cy = (miny + maxy) / 2;
    for (const it of list) (it.model.position.x -= cx), (it.model.position.y -= cy);
  }

  function addTo(side, it) {
    const p = pans[side];
    if (state.locked || p.list.length >= PAN_MAX) return false;
    p.list.push(it);
    relayout(side);
    return true;
  }
  function takeOff(it) {
    for (const side of ['L', 'R']) {
      const i = pans[side].list.indexOf(it);
      if (i >= 0) {
        pans[side].list.splice(i, 1);
        pans[side].pile.remove(it.model);
        relayout(side);
        return side;
      }
    }
    const g = guess.list.indexOf(it);
    if (g >= 0) {
      guess.list.splice(g, 1);
      guessPlate.remove(it.model);
      layoutGuess();
      return 'G';
    }
    return null;
  }
  function layoutGuess() {
    for (const it of guess.list) if (it.model.parent !== guessPile) guessPile.add(it.model);
    layoutLocal(guess.list, 1.25);
  }
  const sideOf = (it) => (pans.L.list.includes(it) ? 'L' : pans.R.list.includes(it) ? 'R' : guess.list.includes(it) ? 'G' : null);

  // ── TRAY CONTENTS ──
  let stocks = [];
  let guessPile = new THREE.Group();
  const trayW = 6.6;
  let TRAY_D = ROW_D + 0.3;
  function buildTray() {
    tray.clear();
    stocks = [];
    const base = mesh(box(trayW, ROW_D + 0.3, 0.1, 0.04), trayMat);
    base.position.z = 0.05;
    tray.add(base);
    const set = SETS[state.set];
    const mystery = state.set === 'mystery';
    const n = set.pieces.length;
    const rows = n > 6 ? 2 : 1;
    TRAY_D = rows * ROW_D + 0.3;
    base.scale.y = TRAY_D / (ROW_D + 0.3);
    tray.position.y = TRAY_Y - (TRAY_D - ROW_D - 0.3) / 2;
    const perRow = Math.ceil(n / rows);
    const span = mystery ? trayW * 0.56 : trayW - 0.2;
    const x0 = mystery ? -trayW / 2 + 0.1 : -span / 2;
    const cw = span / perRow;
    set.pieces.forEach((def, i) => {
      const row = Math.floor(i / perRow),
        col = i % perRow;
      const cx = x0 + cw * (col + 0.5);
      const cy = (rows - 1) * ROW_D * 0.5 - row * ROW_D + 0.08;
      const well = mesh(box(cw - 0.08, ROW_D - 0.3, 0.02, 0.01), wellMat, false);
      well.position.set(cx, cy, 0.11);
      tray.add(well);
      const m = model(def);
      const s = m.userData.size;
      // centre the piece on its well 
      m.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(m);
      const off = bb.getCenter(new V3());
      for (const c of m.children) (c.position.x -= off.x), (c.position.y -= off.y);
      m.position.set(cx, cy, 0.12);
      m.userData.pick = { stock: def.key };
      // a fingertip-sized pad over the whole well, so a penny is as easy to take as a ten
      const pad = new THREE.Mesh(box(cw - 0.1, ROW_D - 0.32, 0.3, 0.01), padMat);
      pad.position.z = 0.1;
      m.add(pad);
      tray.add(m);
      stocks.push(m);
      const lab = decal(def.label, '#3a3d42', Math.min(cw - 0.1, 0.8), 0.22, { weight: 700 });
      lab.position.set(cx, cy - ROW_D / 2 + 0.05, 0.104);
      tray.add(lab);
    });
    if (mystery) {
      guessPlate.clear();
      guessPile = new THREE.Group();
      const gx = trayW / 2 - 1.15;
      const plate = mesh(box(1.9, TRAY_D - 0.2, 0.05, 0.03), phys(0x2b3550, { roughness: 0.5 }), false);
      plate.position.set(0, 0, 0.125);
      plate.userData.pick = { guess: true };
      const lab = decal('x =', '#F2C14E', 0.5, 0.26, { weight: 700 });
      lab.position.set(-0.72, TRAY_D / 2 - 0.26, 0.152);
      guessPlate.add(plate, lab, guessPile);
      guessPile.position.set(0.12, -0.05, 0.15);
      guessPlate.position.set(gx, 0, 0);
      tray.add(guessPlate);
      layoutGuess();
    }
  }

  // ── SETS ──
  function clearPans() {
    for (const side of ['L', 'R']) {
      for (const it of pans[side].list) pans[side].pile.remove(it.model);
      pans[side].list = [];
    }
    for (const it of guess.list) guessPile.remove(it.model);
    guess.list = [];
  }
  function chooseSet(k) {
    state.set = k;
    state.locked = false;
    state.puzzle = null;
    state.solved = false;
    clearPans();
    SET_ORDER.forEach((s) => $('set-' + s).setAttribute('aria-pressed', String(s === k)));
    $('xTools').hidden = k !== 'equation';
    $('myTools').hidden = k !== 'mystery';
    buildTray();
    if (k === 'mystery') loadPuzzle();
    setActive('L');
    changed();
    live.textContent = SETS[k].name + '.';
  }
  function loadPuzzle(p = mysteryPuzzle(state.level)) {
    clearPans();
    state.puzzle = p;
    state.solved = false;
    state.locked = false;
    for (const k of p.left) addTo('L', makeItem(k));
    for (const k of p.right) addTo('R', makeItem(k));
    state.locked = true;
    layoutGuess();
  }

  function setActive(side) {
    state.active = side;
    requestRender();
  }

  // ── READING THE BALANCE ──
  function reading() {
    const L = total(pans.L.list),
      R = total(pans.R.list);
    const all = [...pans.L.list, ...pans.R.list];
    const exact = all.length > 0 && all.every((it) => it.def.kind === 'bar' || it.def.kind === 'dec');
    const balanced = pans.L.list.length > 0 && pans.R.list.length > 0 && cmp(L, R) === 0;
    return { L, R, balanced, tilt: (tiltDeg(state.set, L, R, balanced, exact) * Math.PI) / 180 };
  }
  let theta = 0,
    omega = 0;
  function placePans() {
    beam.rotation.y = theta;
    for (const [side, s] of [
      ['L', -1],
      ['R', 1],
    ]) {
      const end = new V3(s * A * Math.cos(theta), 0, PIVOT_Z - s * A * Math.sin(theta) - 0.12);
      pans[side].group.position.set(end.x, 0, end.z - HANG);
    }
  }
  // The light says what the beam shows, so it waits until the beam has come to rest level.
  let lit = null;
  const resting = (r) => Math.abs(theta - r.tilt) < 0.006 && Math.abs(omega) < 0.03;
  function showLamp(r) {
    const on = r.balanced && resting(r);
    if (on === lit) return;
    lit = on;
    lampMat.color.set(on ? GREEN : 0x9aa0a8);
    lampMat.emissive.set(on ? 0x1a8a5a : 0x000000);
    requestRender();
  }
  // So does the record: its sign and its solved x are what the beam shows. The gap for the sign is always the same
  // width, so it gives nothing away.
  let told = true;
  function writeRecord(r) {
    told = resting(r);
    const signs = `<span${r.balanced && told ? ' class="ok"' : ''}${told ? '' : ' style="visibility:hidden"'}>${told ? signOf(r) : '='}</span>`;
    let html;
    if (state.puzzle) {
      html = state.solved && told
        ? `<span class="ok">x = ${state.puzzle.x}</span><span>${state.puzzle.sub}</span>`
        : `<span>${state.puzzle.eq}</span>${guess.list.length ? `<span>x = ${guessTotal()}?</span>` : ''}`;
    } else if (!pans.L.list.length && !pans.R.list.length) html = '<span>&nbsp;</span>';
    else html = `<span>${format(r.L, state.set)}</span>${signs}<span>${format(r.R, state.set)}</span>`;
    $('rec').innerHTML = html;
    $('record').classList.toggle('off', !state.record);
    if (state.solved && told && !cheered) buzz([10, 40, 20]);
    cheered = state.solved && (told || cheered);
  }
  let cheered = false;
  const signOf = (r) => (r.balanced ? '=' : cmp(r.L, r.R) < 0 ? '<' : '>');
  function changed(speak = true) {
    const r = reading();
    const solvedNow = !!state.puzzle && r.balanced && guessTotal() === state.puzzle.x;
    state.solved = solvedNow;
    if (reduced()) (theta = r.tilt), (omega = 0), placePans();
    showLamp(r);
    $('xRead').textContent = 'x = ' + (state.xShown ? state.x : '?');
    $('xRead').setAttribute('aria-pressed', String(state.xShown));
    $('xRead').setAttribute('aria-label', state.xShown ? `x is ${state.x}. Cover it` : 'Show what x is');
    $('xRead').title = state.xShown ? 'Cover what x is' : 'Show what x is';
    $('level').setAttribute('aria-label', `Level ${state.level} of 3`);
    $('level').title = `Level ${state.level} of 3`;
    $('level').innerHTML = glyph(String(state.level));
    writeRecord(r);
    requestRender();
    if (!speak) return;
    clearTimeout(changed.t);
    changed.t = setTimeout(() => {
      if (state.puzzle) live.textContent = state.solved ? `Balanced. x is ${state.puzzle.x}.` : r.balanced ? 'Balanced.' : `The ${signOf(r) === '<' ? 'right' : 'left'} side is worth more.`;
      else live.textContent = r.balanced ? 'Balanced: both sides are the same amount.' : !pans.L.list.length || !pans.R.list.length ? '' : `The ${signOf(r) === '<' ? 'right' : 'left'} side is worth more.`;
    }, 400);
  }

  // ── BUTTONS ──
  SET_ORDER.forEach((k) => ($('set-' + k).onclick = () => chooseSet(k)));
  $('xRead').onclick = () => ((state.xShown = !state.xShown), buzz(4), changed());
  $('xDown').onclick = () => ((state.x = Math.max(1, state.x - 1)), changed());
  $('xUp').onclick = () => ((state.x = Math.min(20, state.x + 1)), changed());
  $('level').onclick = () => {
    state.level = (state.level % 3) + 1;
    loadPuzzle();
    changed();
  };
  $('newPuzzle').onclick = () => (loadPuzzle(), changed(), buzz(6));
  $('recordBtn').onclick = () => {
    state.record = !state.record;
    $('recordBtn').setAttribute('aria-pressed', String(state.record));
    changed(false);
  };
  $('clearBtn').onclick = () => {
    if (state.puzzle) {
      for (const it of guess.list) guessPile.remove(it.model);
      guess.list = [];
    } else clearPans();
    buzz(8);
    changed();
  };

  // ── POINTER ──
  const ptr = pointer(ctx);
  let lastItem = null;
  function grabAt(x, y) {
    const objs = [...stocks, pans.L.dish, pans.R.dish, ...pans.L.list.map((i) => i.model), ...pans.R.list.map((i) => i.model), ...guess.list.map((i) => i.model)];
    if (state.set === 'mystery') objs.push(guessPlate);
    return ptr.pick(x, y, objs);
  }
  const panPlane = new THREE.Plane(new V3(0, 1, 0), 0);
  function sideAt(x, y) {
    const p = ptr.onPlane(x, y, panPlane);
    if (p)
      for (const side of ['L', 'R']) {
        const c = pans[side].group.position;
        if (Math.abs(p.x - c.x) < PAN_R * 1.2 && p.z > c.z - 0.7 && p.z < c.z + HANG) return side;
      }
    const f = ptr.onZ(x, y, 0.15);
    if (f && state.set === 'mystery') {
      const g = new V3(trayW / 2 - 1.15, tray.position.y, 0);
      if (Math.abs(f.x - g.x) < 1.0 && Math.abs(f.y - g.y) < TRAY_D / 2) return 'G';
    }
    return null;
  }
  const overTray = (x, y) => {
    const f = ptr.onZ(x, y, 0.15);
    return !!f && Math.abs(f.x) < trayW / 2 + 0.2 && Math.abs(f.y - tray.position.y) < TRAY_D / 2 + 0.3;
  };
  function tapStock(key) {
    if (state.set === 'mystery') {
      if (guess.list.length >= 20) return refuse(ctx, guessPile);
      const it = makeItem(key);
      guess.list.push(it);
      layoutGuess();
    } else {
      const it = makeItem(key);
      if (!addTo(state.active, it)) return refuse(ctx, pans[state.active].group);
      lastItem = it;
    }
    buzz(5);
    changed();
  }
  gestures(ctx, {
    grab: (e) => {
      const o = grabAt(e.clientX, e.clientY);
      return o ? o.userData.pick : null;
    },
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    tap: (p) => {
      if (p.stock) tapStock(p.stock);
      else if (p.pan) {
        setActive(p.pan);
        if (!state.locked && !reduced()) omega += p.pan === 'L' ? -0.5 : 0.5; // it bobs: pieces go here now
        changed(false);
      }
      else if (p.item) {
        const s = sideOf(p.item);
        if (s === 'G' || !state.locked) takeOff(p.item), buzz(4), changed();
        else if (s) setActive(s);
      }
    },
    start: (p) => {
      if (p.pan || p.guess) return false;
      if (p.item) {
        const s = sideOf(p.item);
        if (state.locked && s !== 'G') return false;
        p.from = takeOff(p.item);
        p.it = p.item;
      } else {
        p.it = makeItem(p.stock);
        p.fresh = true;
      }
      group.add(p.it.model);
      p.it.model.rotation.z = 0;
      changed(false);
    },
    move: (p, e) => {
      const q = ptr.onPlane(e.clientX, e.clientY, panPlane) ?? ptr.onZ(e.clientX, e.clientY, 0.4);
      if (q) p.it.model.position.set(q.x, 0, Math.max(0.2, q.z - 0.08));
    },
    drop: (p, e, cancelled) => {
      const it = p.it;
      group.remove(it.model);
      const side = cancelled ? null : sideAt(e.clientX, e.clientY);
      const toGuess = (s) => (state.set === 'mystery' && guess.list.length < 20 ? (guess.list.push(it), layoutGuess(), true) : false);
      if (side === 'G' ? toGuess() : side && addTo(side, it)) {
        if (side !== 'G') setActive(side), (lastItem = it);
        buzz(8);
      } else if (!cancelled && overTray(e.clientX, e.clientY)) buzz(4);
      else if (!p.fresh && p.from === 'G') toGuess();
      else if (!p.fresh && p.from) addTo(p.from, it);
      changed();
    },
  });
  // ← and → choose the pan; 1, 2, 5 and 0 (for 10) and X put a piece there; Backspace takes the last one off.
  on('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const keyMap = { 1: 'n1', 2: 'n2', 5: 'n5', 0: 'n10', x: 'x', X: 'x' };
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') setActive(e.key === 'ArrowLeft' ? 'L' : 'R'), changed(false);
    else if (keyMap[e.key] && SETS[state.set].pieces.some((p) => p.key === keyMap[e.key])) tapStock(keyMap[e.key]);
    else if (e.key === 'Backspace' || e.key === 'Delete') {
      const list = state.set === 'mystery' ? guess.list : pans[state.active].list;
      const it = list[list.length - 1];
      if (!it) return;
      takeOff(it);
      changed();
    } else if (e.key === 'Enter' && state.set === 'mystery') loadPuzzle(), changed();
    else return;
    e.preventDefault();
  });

  // ── MOTION ── a damped swing toward the lean
  function tick(now, dt) {
    const r = reading(),
      target = r.tilt;
    if (reduced() || (Math.abs(theta - target) < 0.0004 && Math.abs(omega) < 0.002)) {
      if (theta !== target) (theta = target), (omega = 0), placePans();
      showLamp(r);
      if (!told) writeRecord(r);
      return false;
    }
    const step = Math.min(0.035, dt || 0.016);
    omega += (-(theta - target) * 18 - omega * 5.5) * step;
    theta += omega * step;
    placePans();
    showLamp(r);
    if (!told && resting(r)) writeRecord(r);
    return true;
  }

  buildTray();
  setActive('L');
  placePans();
  changed(false);

  const bb = new THREE.Box3(new V3(-trayW / 2 - 0.05, TRAY_Y - (TRAY_MAX_D - ROW_D - 0.3) - (ROW_D + 0.3) / 2 - 0.05, 0), new V3(trayW / 2 + 0.05, 0.6, PIVOT_Z + 1.1));
  return {
    bounds: () => bb,
    focusElevation: 0.3,
    faceForward: true,
    directTap: (x, y) => !!grabAt(x, y),
    save: () => {
      const r = reading();
      return {
        set: state.set,
        active: state.active,
        left: pans.L.list.map((i) => i.key),
        right: pans.R.list.map((i) => i.key),
        leftTotal: format(r.L, state.set),
        rightTotal: format(r.R, state.set),
        balanced: r.balanced,
        lit,
        tilt: r.tilt,
        x: state.x,
        xShown: state.xShown,
        record: state.record,
        puzzle: state.puzzle && { eq: state.puzzle.eq, x: state.puzzle.x, level: state.level },
        guess: guess.list.map((i) => i.key),
        solved: state.solved,
      };
    },
    targets: () => {
      group.updateMatrixWorld(true);
      const inv = group.matrixWorld.clone().invert();
      const t = {};
      for (const m of stocks) t[m.userData.pick.stock] = m.getWorldPosition(new V3()).applyMatrix4(inv).setZ(0.12 + m.userData.size.h);
      for (const side of ['L', 'R']) {
        const c = pans[side].group.position;
        t['pan' + side] = new V3(c.x + PAN_R * 0.75, 0, c.z + 0.05);
        pans[side].list.forEach((it, i) => {
          const p = it.model.getWorldPosition(new V3()).applyMatrix4(inv);
          t[side + i] = p.setZ(p.z + it.model.userData.size.h);
        });
      }
      if (state.set === 'mystery') t.guess = new V3(trayW / 2 - 1.15, tray.position.y, 0.2);
      return t;
    },
    tick,
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
