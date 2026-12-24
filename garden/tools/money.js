// Native Garden rebuild of apps/money/index.html. A floor instrument:
// catalog row ['money', 'Money', 0].
// Coordinates are local to ctx.group: x runs right, y away from the viewer, z up.
//
// One is one (Will, Dec 19): a Garden unit is 10 cm, so every coin and bill here is its real US size.
// A penny is 19.05 mm across, a nickel 21.21, a dime 17.91, a quarter 24.26; every bill is 156 by
// 66.3 mm. Small things are small; zoom (or Focus) to read a coin.
//
// The set follows i-Ready Classroom Mathematics, Grade 2, Lesson 10 "Solve Word Problems Involving
// Money" (2.MD.C.8):
//   • Session 1: groups of like coins compared (5 pennies, 5 nickels, 5 dimes: who has the most?);
//     the names and values of coins and of $1, $5, $10, $20, $50 and $100 bills.
//   • Session 2: sets of like coins, counted by fives and tens; 20 nickels, 10 dimes, 4 quarters and
//     100 pennies are each $1; 2 nickels are a dime; 5 nickels are a quarter.
//   • Session 3: mixed coins, sorted greatest first and counted on (25, 35, 45, 50, 51); the same
//     amount made with other coins.
//   • Session 4: bills; adding, comparing ("now he has the same amount as Tyler") and change.
//
// The object: a cash drawer that never runs out, and two felt counting trays in front of it, one for
// each person in a problem. Tap a compartment to lay one piece in the tray you last used, or drag a
// piece out to where you want it. Pieces of a kind laid end to end make a row: ten coins (four
// quarters, so a full row of quarters or of dimes is a dollar) or ten fanned bills.
//
// Trading happens at the drawer, the way a cashier makes change: drop a piece or a row on another
// compartment and it comes back as that compartment's pieces, if they make exactly the same amount
// (five pennies on the nickels, a quarter on the nickels, four quarters on the ones, a one on the
// dimes). If they can't (a quarter on the dimes) the drawer won't take it. Dropped on its own
// compartment, it goes back in the drawer.
//
// Kept from the original: the eight pieces, rows of a kind, trading up and breaking into change, the
// record that follows the money. Added: the $50 and $100 bills (Session 1 and 4), a second tray for
// comparing, the drawer as the place to trade, and the eye's count-on: greatest first, one running
// total over each piece, and the groups as an equation (30¢ + 15¢ + 2¢ = 47¢), or the two trays
// compared (47¢ < $1).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { UNIT } from '../units.js';

const V3 = THREE.Vector3;
const CM = 0.1 * UNIT;
const MM = 0.1 * CM;
const BILL_W = 156 * MM,
  BILL_D = 66.3 * MM,
  BILL_T = 0.3 * MM; // drawn three times a real bill's thickness, so fanned bills stay distinct
const BILL_STEP = 0.21; // a fanned bill shows this much of the one under it, its corner number
const ROW_GAP = 0.06;
export const MAX_OUT = 100; // the most pieces one trade hands back ($1 in pennies)

// Coins in value order, then bills. row: the most in one row.
export const KINDS = [
  { key: 'penny', name: 'penny', plural: 'pennies', cents: 1, coin: true, d: 19.05 * MM, t: 1.52 * MM, row: 10, metal: 'copper', words: 'ONE CENT' },
  { key: 'nickel', name: 'nickel', plural: 'nickels', cents: 5, coin: true, d: 21.21 * MM, t: 1.95 * MM, row: 10, metal: 'nickel', words: 'FIVE CENTS' },
  { key: 'dime', name: 'dime', plural: 'dimes', cents: 10, coin: true, d: 17.91 * MM, t: 1.35 * MM, row: 10, metal: 'silver', reeded: true, words: 'ONE DIME' },
  { key: 'quarter', name: 'quarter', plural: 'quarters', cents: 25, coin: true, d: 24.26 * MM, t: 1.75 * MM, row: 4, metal: 'silver', reeded: true, words: 'QUARTER DOLLAR' },
  { key: 'one', name: 'one-dollar bill', plural: 'one-dollar bills', cents: 100, n: 1, words: 'ONE DOLLAR', tint: '#dfe5d5', ink: '#2f5a3c', row: 10 },
  { key: 'five', name: 'five-dollar bill', plural: 'five-dollar bills', cents: 500, n: 5, words: 'FIVE DOLLARS', tint: '#e5dfe9', ink: '#5a3f6e', row: 10 },
  { key: 'ten', name: 'ten-dollar bill', plural: 'ten-dollar bills', cents: 1000, n: 10, words: 'TEN DOLLARS', tint: '#ede0cf', ink: '#8a4a1f', row: 10 },
  { key: 'twenty', name: 'twenty-dollar bill', plural: 'twenty-dollar bills', cents: 2000, n: 20, words: 'TWENTY DOLLARS', tint: '#e3e6d2', ink: '#3d6b3a', row: 10 },
  { key: 'fifty', name: 'fifty-dollar bill', plural: 'fifty-dollar bills', cents: 5000, n: 50, words: 'FIFTY DOLLARS', tint: '#ecdbe0', ink: '#8b3a52', row: 10 },
  { key: 'hundred', name: 'hundred-dollar bill', plural: 'hundred-dollar bills', cents: 10000, n: 100, words: 'ONE HUNDRED DOLLARS', tint: '#dbe4ea', ink: '#2c5675', row: 10 },
];
const COINS = KINDS.filter((k) => k.coin).length;
const kindOf = (key) => KINDS.findIndex((k) => k.key === key);
const isBill = (k) => !KINDS[k].coin;
// Centre to centre along a row.
export const stepOf = (k) => (isBill(k) ? BILL_STEP : KINDS[k].d + 0.012);
const depthOf = (k) => (isBill(k) ? BILL_D : KINDS[k].d);
const lengthOf = (k, n) => (isBill(k) ? BILL_W : KINDS[k].d) + (n - 1) * stepOf(k);
const firstHalf = (k) => (isBill(k) ? BILL_W : KINDS[k].d) / 2;

// ── THE MATH ──
// An amount as a second grader writes it: 47¢ under a dollar, $45 for whole dollars, $1.37 otherwise.
export function money(c) {
  c = Math.round(c);
  if (c < 100) return `${c}¢`;
  if (c % 100 === 0) return `$${(c / 100).toLocaleString('en-US')}`;
  return `$${Math.floor(c / 100).toLocaleString('en-US')}.${String(c % 100).padStart(2, '0')}`;
}
// counts[k] pieces of each kind. The groups, greatest first, and their sum: 30¢ + 15¢ + 2¢ = 47¢.
export function equation(counts) {
  const parts = [];
  for (let k = KINDS.length - 1; k >= 0; k--) if (counts[k]) parts.push(counts[k] * KINDS[k].cents);
  const total = parts.reduce((s, v) => s + v, 0);
  if (!parts.length) return '';
  if (parts.length === 1) return money(total);
  return parts.map(money).join(' + ') + ' = ' + money(total);
}
export const total = (counts) => counts.reduce((s, n, k) => s + n * KINDS[k].cents, 0);
export const compare = (a, b) => `${money(a)} ${a < b ? '<' : a > b ? '>' : '='} ${money(b)}`;
// Running totals, greatest first: the count-on (25, 50, 60, 70, 75, 76).
export function countOn(counts) {
  const out = [];
  let s = 0;
  for (let k = KINDS.length - 1; k >= 0; k--) for (let i = 0; i < counts[k]; i++) out.push(money((s += KINDS[k].cents)));
  return out;
}
// What the drawer hands back for an amount dropped on compartment k: how many of k, or 0 if they
// can't make exactly that amount (or it would be more than MAX_OUT pieces).
export function trade(cents, k) {
  const c = KINDS[k].cents;
  if (cents <= 0 || cents % c) return 0;
  const n = cents / c;
  return n <= MAX_OUT ? n : 0;
}

// ── THE LAYOUT ── a drawer across the back, two trays in front, the whole thing centred on x = 0
// A real cash drawer: bills lie lengthwise in narrow slots across the back, coins in cups in front.
const HALF_W = 3.92; // the trays' outer edge
const DRAWER = { x0: -2.75, x1: 2.75, y0: 0.5, y1: 3.38, floor: 0.12, top: 0.42 };
const BILL_ROW = { y0: 1.48, y1: 3.26 };
const COIN_ROW = { y0: 0.62, y1: 1.36 };
const MAT = 0.1; // the felt's face
const LIFT = 0.32; // a piece in the hand is carried this far above the felt,
const OVER = 0.54; // and this far over the drawer, clear of its dividers and the loose coins
export const TRAYS = [
  { key: 'left', name: 'left tray', x0: -HALF_W + 0.16, x1: -0.26, y0: -2.56, y1: 0.24 },
  { key: 'right', name: 'right tray', x0: 0.26, x1: HALF_W - 0.16, y0: -2.56, y1: 0.24 },
];
const RIM = 0.16;
// Drawer compartments in the order of KINDS: four coin cups in front, six bill slots behind.
export const SLOTS = KINDS.map((K, k) => {
  const inner = DRAWER.x1 - DRAWER.x0 - 0.24;
  if (K.coin) {
    const w = inner / COINS;
    return { x0: DRAWER.x0 + 0.12 + k * w + 0.05, x1: DRAWER.x0 + 0.12 + (k + 1) * w - 0.05, y0: COIN_ROW.y0, y1: COIN_ROW.y1 };
  }
  const b = k - COINS,
    w = inner / (KINDS.length - COINS);
  return { x0: DRAWER.x0 + 0.12 + b * w + 0.04, x1: DRAWER.x0 + 0.12 + (b + 1) * w - 0.04, y0: BILL_ROW.y0, y1: BILL_ROW.y1 };
});
const slotCentre = (k) => new V3((SLOTS[k].x0 + SLOTS[k].x1) / 2, (SLOTS[k].y0 + SLOTS[k].y1) / 2, DRAWER.floor);
const trayAt = (x, y) => TRAYS.findIndex((t) => x >= t.x0 - 0.1 && x <= t.x1 + 0.1 && y >= t.y0 - 0.1 && y <= t.y1 + 0.1);
const slotAt = (x, y) => SLOTS.findIndex((s) => x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1);

// A run's footprint on the felt, from its first piece's centre (x, y).
const rect = (k, n, x, y) => ({ x0: x - firstHalf(k), x1: x - firstHalf(k) + lengthOf(k, n), y0: y - depthOf(k) / 2, y1: y + depthOf(k) / 2 });
// How far over the felt a held run rides where it is now: higher over the drawer, and on the way up just before it.
const carried = (r) => {
  const t = Math.max(0, Math.min(1, (rect(r.kind, r.n, r.x, r.y).y1 - (DRAWER.y0 - 0.35)) / 0.35));
  return LIFT + (OVER - LIFT) * t * t * (3 - 2 * t);
};
const overlap = (a, b, m = 0.02) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.y0 < b.y1 + m && a.y1 > b.y0 - m;
const inside = (r, t) => r.x0 >= t.x0 && r.x1 <= t.x1 && r.y0 >= t.y0 && r.y1 <= t.y1;
// The nearest place on tray t where a run fits clear of the others, from (x, y); null if none.
// With no point, the first free place from the back left, the way rows are read.
export function freeSpot(t, k, n, others, x, y) {
  const T = TRAYS[t],
    len = lengthOf(k, n),
    dep = depthOf(k),
    fh = firstHalf(k);
  if (len > T.x1 - T.x0) return null;
  const clear = (px, py) => {
    const r = rect(k, n, px, py);
    return inside(r, T) && !others.some((o) => overlap(r, o));
  };
  const minX = T.x0 + fh,
    maxX = T.x1 - len + fh,
    minY = T.y0 + dep / 2,
    maxY = T.y1 - dep / 2;
  if (x !== undefined) {
    const px = Math.min(maxX, Math.max(minX, x)),
      py = Math.min(maxY, Math.max(minY, y));
    if (clear(px, py)) return { x: px, y: py };
  }
  let best = null,
    bestD = Infinity;
  const S = 0.05;
  // With no point: down the left edge first, so each new row starts under the last one.
  if (x === undefined)
    for (let px = minX; px <= maxX + 1e-9; px += S) for (let py = maxY; py >= minY - 1e-9; py -= S) if (clear(px, py)) return { x: px, y: py };
  for (let py = maxY; py >= minY - 1e-9; py -= S)
    for (let px = minX; px <= maxX + 1e-9; px += S) {
      if (!clear(px, py)) continue;
      const d = Math.hypot(px - x, py - y);
      if (d < bestD) (bestD = d), (best = { x: px, y: py });
    }
  return best;
}

const CSS = `
.mn-icon { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.record.mn { padding: 3px 14px; border-radius: 16px; background: #f9f9f8db; border: 1px solid #fff9; box-shadow: 0 2px 6px #463f3210, 0 10px 27px #463f320c; backdrop-filter: blur(16px); }
.mn-rec { font-weight: 800; font-size: clamp(20px, 2.6vw, 30px); color: #2d5f3f; font-variant-numeric: tabular-nums; min-height: 1.3em; white-space: nowrap; }
`;

export function mount(ctx) {
  const { group, on, requestRender, MAX_ANISO = 1 } = ctx;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const buzz = (n) => {
    try {
      if (!reduced() && navigator.vibrate) navigator.vibrate(n);
    } catch (_) {}
  };
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Money">
<button class="tool" id="sortBtn" aria-label="Sort each tray, greatest first" title="Sort each tray, greatest first"><svg class="mn-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h11M4 18h6"/></svg></button>
<button class="tool" id="recordBtn" aria-pressed="false" aria-label="Count on and show how much is in each tray" title="Count on and show how much is in each tray"><svg class="mn-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M1.5 12s3.9-6.9 10.5-6.9S22.5 12 22.5 12s-3.9 6.9-10.5 6.9S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3.4"/></svg></button>
<button class="tool" id="clearBtn" aria-label="Put everything back in the drawer" title="Put everything back in the drawer"><svg class="mn-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.9 9.3A8.4 8.4 0 1 1 3.6 14.4"/><path d="M3.3 3.9v5.7h5.7"/></svg></button>
<button class="tool" id="shopBtn" aria-label="Play Market Day, a shopping game with these coins and bills" title="Market Day: a shopping game with these coins and bills"><svg class="mn-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 9.5 5 4.5h14l1.5 5"/><path d="M3.5 9.5a2.1 2.1 0 0 0 4.2 0 2.1 2.1 0 0 0 4.3 0 2.1 2.1 0 0 0 4.3 0 2.1 2.1 0 0 0 4.2 0"/><path d="M5 11.5v8h14v-8M10 19.5v-5h4v5"/></svg></button>
</div>
</div>
<div class="record mn off" id="record"><div class="mn-rec" id="rec"></div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    CSS,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');

  // ── MATERIALS ──
  const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2, ...o });
  const steel = phys(0xcfd2d7, { metalness: 0.8, roughness: 0.32 });
  const chrome = phys(0xe2e4e8, { metalness: 0.7, roughness: 0.2, clearcoat: 1 });
  const well = new THREE.MeshStandardMaterial({ color: 0x3b3e44, roughness: 0.75 });
  const divider = new THREE.MeshStandardMaterial({ color: 0x2c2f34, roughness: 0.6 });
  const felt = new THREE.MeshStandardMaterial({ color: 0x2e4a66, roughness: 0.96 });
  const aluminium = new THREE.MeshStandardMaterial({ color: 0xd9dbe0, metalness: 0.55, roughness: 0.42 });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x007aff, transparent: true, opacity: 0.85, depthWrite: false });
  const mesh = (geo, mat, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  };
  const rbox = (w, d, h, mat, r = 0.02) => mesh(new RoundedBoxGeometry(w, d, h, 2, Math.min(r, w / 2 - 1e-4, d / 2 - 1e-4, h / 2 - 1e-4)), mat);

  // ── PRINTED FACES ── drawn once per kind on a canvas: real coin and bill wording, no portraits
  const FONT = 'Lexend, system-ui, sans-serif';
  const canvas = (w, h) => {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    return [cv, cv.getContext('2d')];
  };
  const texture = (cv) => {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = MAX_ANISO;
    return t;
  };
  const METAL = {
    copper: ['#e2a173', '#b86b3e', '#7c4221', '#5a2e14'],
    nickel: ['#dcdcd6', '#b3b3ad', '#85857f', '#55554f'],
    silver: ['#eef0f3', '#c7cbd1', '#969ba3', '#5f646c'],
  };
  // Letters round the coin's edge, centred on angle a (0 is the bottom), reading clockwise from
  // the left at the bottom and from the left at the top.
  function arcText(g, text, R, a, size, top) {
    g.font = `700 ${size}px ${FONT}`;
    const per = size * 0.78;
    const span = (text.length - 1) * per;
    for (let i = 0; i < text.length; i++) {
      const s = (i * per - span / 2) / R;
      const ang = top ? -Math.PI / 2 + s : Math.PI / 2 - s;
      g.save?.();
      g.translate?.(Math.cos(ang) * R, Math.sin(ang) * R);
      g.rotate?.(top ? ang + Math.PI / 2 : ang - Math.PI / 2);
      g.fillText(text[i], 0, 0);
      g.restore?.();
    }
  }
  function coinFace(K) {
    const S = 256,
      [cv, g] = canvas(S, S),
      c = METAL[K.metal];
    g.translate?.(S / 2, S / 2);
    const grad = g.createRadialGradient(-S * 0.15, -S * 0.18, S * 0.05, 0, 0, S * 0.5);
    grad.addColorStop(0, c[0]);
    grad.addColorStop(0.65, c[1]);
    grad.addColorStop(1, c[2]);
    g.fillStyle = grad;
    g.beginPath?.();
    g.arc?.(0, 0, S / 2, 0, Math.PI * 2);
    g.fill?.();
    g.strokeStyle = c[3];
    g.lineWidth = S * 0.025;
    g.beginPath?.();
    g.arc?.(0, 0, S * 0.455, 0, Math.PI * 2);
    g.stroke?.();
    g.fillStyle = c[3];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    arcText(g, 'UNITED STATES OF AMERICA', S * 0.37, 0, S * 0.07, true);
    arcText(g, K.words, S * 0.37, 0, S * 0.085, false);
    // A simple emblem in the middle, one per coin: a shield, a domed building, a torch, an eagle's wings.
    g.lineWidth = S * 0.02;
    g.strokeStyle = c[3];
    g.beginPath?.();
    if (K.key === 'penny') {
      g.moveTo?.(-S * 0.14, -S * 0.12);
      g.lineTo?.(S * 0.14, -S * 0.12);
      g.lineTo?.(S * 0.14, S * 0.02);
      g.quadraticCurveTo?.(S * 0.12, S * 0.14, 0, S * 0.18);
      g.quadraticCurveTo?.(-S * 0.12, S * 0.14, -S * 0.14, S * 0.02);
      g.closePath?.();
      for (let i = -2; i <= 2; i++) (g.moveTo?.(i * S * 0.05, -S * 0.12), g.lineTo?.(i * S * 0.05, S * 0.1));
    } else if (K.key === 'nickel') {
      g.arc?.(0, -S * 0.04, S * 0.08, Math.PI, 0);
      g.moveTo?.(-S * 0.18, S * 0.12);
      g.lineTo?.(S * 0.18, S * 0.12);
      g.moveTo?.(-S * 0.16, -S * 0.02);
      g.lineTo?.(S * 0.16, -S * 0.02);
      for (let i = -3; i <= 3; i++) (g.moveTo?.(i * S * 0.045, -S * 0.02), g.lineTo?.(i * S * 0.045, S * 0.12));
    } else if (K.key === 'dime') {
      g.moveTo?.(0, -S * 0.2);
      g.lineTo?.(0, S * 0.18);
      g.moveTo?.(-S * 0.05, -S * 0.12);
      g.quadraticCurveTo?.(0, -S * 0.26, S * 0.05, -S * 0.12);
      g.moveTo?.(-S * 0.04, S * 0.14);
      g.quadraticCurveTo?.(-S * 0.2, S * 0.02, -S * 0.12, -S * 0.12);
      g.moveTo?.(S * 0.04, S * 0.14);
      g.quadraticCurveTo?.(S * 0.2, S * 0.02, S * 0.12, -S * 0.12);
    } else {
      g.moveTo?.(0, -S * 0.12);
      g.quadraticCurveTo?.(-S * 0.12, -S * 0.2, -S * 0.22, -S * 0.04);
      g.quadraticCurveTo?.(-S * 0.1, -S * 0.06, 0, S * 0.02);
      g.quadraticCurveTo?.(S * 0.1, -S * 0.06, S * 0.22, -S * 0.04);
      g.quadraticCurveTo?.(S * 0.12, -S * 0.2, 0, -S * 0.12);
      g.moveTo?.(0, S * 0.02);
      g.lineTo?.(0, S * 0.16);
    }
    g.stroke?.();
    return texture(cv);
  }
  function edge(K) {
    const [cv, g] = canvas(256, 16),
      c = METAL[K.metal];
    g.fillStyle = c[1];
    g.fillRect(0, 0, 256, 16);
    if (K.reeded) {
      g.fillStyle = c[3];
      for (let x = 0; x < 256; x += 4) g.fillRect(x, 0, 2, 16);
    }
    const t = texture(cv);
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(K.reeded ? 8 : 1, 1);
    return t;
  }
  function billFace(K) {
    const W = 1024,
      H = Math.round((W * BILL_D) / BILL_W),
      [cv, g] = canvas(W, H);
    g.fillStyle = K.tint;
    g.fillRect(0, 0, W, H);
    // the engraved border and its fine lines
    g.strokeStyle = K.ink;
    g.globalAlpha = 0.55;
    g.lineWidth = 6;
    g.strokeRect(22, 22, W - 44, H - 44);
    g.globalAlpha = 0.18;
    g.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) g.strokeRect(32 + i * 5, 32 + i * 5, W - 64 - i * 10, H - 64 - i * 10);
    g.globalAlpha = 1;
    // the seal oval in the middle, the amount in it
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath?.();
    g.ellipse?.(W / 2, H / 2, H * 0.36, H * 0.34, 0, 0, Math.PI * 2);
    g.fill?.();
    g.strokeStyle = K.ink;
    g.lineWidth = 4;
    g.stroke?.();
    if (K.key === 'hundred') {
      g.fillStyle = 'rgba(40,110,190,0.55)';
      g.fillRect(W * 0.64, 40, 14, H - 80);
    }
    g.fillStyle = K.ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `800 ${H * 0.3}px ${FONT}`;
    g.fillText(String(K.n), W / 2, H / 2 + H * 0.01);
    g.font = `700 ${H * 0.075}px ${FONT}`;
    g.fillText('THE UNITED STATES OF AMERICA', W / 2, H * 0.15);
    g.font = `700 ${H * 0.085}px ${FONT}`;
    g.fillText(K.words, W / 2, H * 0.86);
    // the corner numbers: the left two show when bills are fanned
    g.font = `800 ${H * 0.16}px ${FONT}`;
    for (const [x, y] of [
      [W * 0.075, H * 0.2],
      [W * 0.075, H * 0.8],
      [W * 0.925, H * 0.2],
      [W * 0.925, H * 0.8],
    ])
      g.fillText(String(K.n), x, y);
    return texture(cv);
  }
  const paper = (K) => new THREE.MeshStandardMaterial({ color: K.tint, roughness: 0.9 });
  const LOOK = KINDS.map((K) => {
    if (K.coin) {
      const geo = new THREE.CylinderGeometry(K.d / 2, K.d / 2, K.t, 48).rotateX(Math.PI / 2);
      // metal, but lit enough to tell copper, nickel and silver apart on dark felt
      const faceMat = new THREE.MeshPhysicalMaterial({ map: coinFace(K), metalness: 0.45, roughness: 0.36, clearcoat: 0.5 });
      const edgeMat = new THREE.MeshPhysicalMaterial({ map: edge(K), metalness: 0.5, roughness: 0.32 });
      return { geo, mats: [edgeMat, faceMat, faceMat], h: K.t };
    }
    const geo = new THREE.BoxGeometry(BILL_W, BILL_D, BILL_T);
    const face = new THREE.MeshStandardMaterial({ map: billFace(K), roughness: 0.88 });
    const side = paper(K);
    return { geo, mats: [side, side, side, side, face, face], h: BILL_T };
  });
  const piece = (k) => {
    const m = new THREE.Mesh(LOOK[k].geo, LOOK[k].mats);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // ── THE DRAWER ── a steel tray with a dark well: four coin cups in front, six bill slots behind
  const dw = DRAWER.x1 - DRAWER.x0,
    dd = DRAWER.y1 - DRAWER.y0,
    dcx = (DRAWER.x0 + DRAWER.x1) / 2,
    dcy = (DRAWER.y0 + DRAWER.y1) / 2;
  const body = rbox(dw, dd, DRAWER.top, steel, 0.05);
  body.position.set(dcx, dcy, DRAWER.top / 2 - 0.001);
  const floorWell = mesh(new THREE.PlaneGeometry(dw - 0.2, dd - 0.2), well, false);
  floorWell.position.set(dcx, dcy, DRAWER.top + 0.002);
  group.add(body, floorWell);
  // The well reads as a recess: the compartments are dark panels at the floor height, framed by dividers.
  const H = DRAWER.top - DRAWER.floor;
  for (const s of SLOTS) {
    const pan = mesh(new THREE.PlaneGeometry(s.x1 - s.x0, s.y1 - s.y0), well, false);
    pan.position.set((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, DRAWER.top + 0.004);
    group.add(pan);
  }
  for (const [x0, x1, y] of [
    [DRAWER.x0 + 0.1, DRAWER.x1 - 0.1, (COIN_ROW.y1 + BILL_ROW.y0) / 2],
  ]) {
    const bar = rbox(x1 - x0, 0.06, H * 0.6, divider, 0.02);
    bar.position.set((x0 + x1) / 2, y, DRAWER.top + (H * 0.6) / 2);
    group.add(bar);
  }
  for (let k = 0; k < KINDS.length - 1; k++) {
    if (k === COINS - 1) continue;
    const s = SLOTS[k],
      n = SLOTS[k + 1];
    const bar = rbox(0.05, s.y1 - s.y0, H * 0.6, divider, 0.02);
    bar.position.set((s.x1 + n.x0) / 2, (s.y0 + s.y1) / 2, DRAWER.top + (H * 0.6) / 2);
    group.add(bar);
  }
  // What is in each compartment: a few bills under a chrome clip, a loose pile of coins.
  const stockTop = DRAWER.top + 0.006;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  KINDS.forEach((K, k) => {
    const c = slotCentre(k);
    if (K.coin) {
      for (let i = 0; i < 9; i++) {
        const m = piece(k);
        const a = (i / 9) * Math.PI * 2 + rnd() * 0.3,
          r = i ? 0.22 + rnd() * 0.1 : 0;
        m.position.set(c.x + Math.cos(a) * r * 1.6, c.y + Math.sin(a) * r * 0.9, stockTop + K.t / 2 + (i % 3) * K.t * 0.6);
        m.rotation.set(rnd() * 0.08, rnd() * 0.08, rnd() * Math.PI);
        group.add(m);
      }
    } else {
      // lengthwise, read from the front: turned a quarter so the amount faces the viewer's left
      for (let i = 0; i < 3; i++) {
        const m = piece(k);
        m.position.set(c.x + rnd() * 0.015, c.y + rnd() * 0.02, stockTop + BILL_T * (i + 0.5));
        m.rotation.z = Math.PI / 2 + rnd() * 0.02;
        group.add(m);
      }
      const w = SLOTS[k].x1 - SLOTS[k].x0;
      const clip = rbox(w + 0.02, 0.06, 0.03, chrome, 0.012);
      clip.position.set(c.x, c.y + BILL_W * 0.22, stockTop + BILL_T * 3 + 0.015);
      group.add(clip);
    }
  });
  // The keyboard's choice of compartment: a blue ring round it.
  const ring = new THREE.Group();
  {
    const bar = (w, h) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), ringMat);
    ring.userData.bars = [bar(1, 0.03), bar(1, 0.03), bar(0.03, 1), bar(0.03, 1)];
    ring.add(...ring.userData.bars);
    ring.visible = false;
    group.add(ring);
  }
  function placeRing(k) {
    const s = SLOTS[k],
      w = s.x1 - s.x0,
      d = s.y1 - s.y0,
      [t, b, l, r] = ring.userData.bars;
    t.scale.set(w, 1, 1);
    b.scale.set(w, 1, 1);
    l.scale.set(1, d, 1);
    r.scale.set(1, d, 1);
    t.position.set(0, d / 2, 0);
    b.position.set(0, -d / 2, 0);
    l.position.set(-w / 2, 0, 0);
    r.position.set(w / 2, 0, 0);
    ring.position.set((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, DRAWER.top + 0.02);
  }

  // ── THE TRAYS ── felt in an aluminium rim
  for (const T of TRAYS) {
    const w = T.x1 - T.x0,
      d = T.y1 - T.y0,
      cx = (T.x0 + T.x1) / 2,
      cy = (T.y0 + T.y1) / 2;
    const base = rbox(w + 2 * RIM, d + 2 * RIM, MAT - 0.004, aluminium, 0.04);
    base.position.set(cx, cy, (MAT - 0.004) / 2);
    const cloth = mesh(new THREE.PlaneGeometry(w, d), felt, false);
    cloth.position.set(cx, cy, MAT);
    group.add(base, cloth);
    for (const [x, y, bw, bd] of [
      [cx, T.y1 + RIM / 2, w + 2 * RIM, RIM],
      [cx, T.y0 - RIM / 2, w + 2 * RIM, RIM],
      [T.x0 - RIM / 2, cy, RIM, d],
      [T.x1 + RIM / 2, cy, RIM, d],
    ]) {
      const lip = rbox(bw, bd, 0.05, aluminium, 0.02);
      lip.position.set(x, y, MAT + 0.02);
      group.add(lip);
    }
  }

  // ── THE MONEY ON THE TRAYS ── runs: { tray, kind, n, x, y } (x, y: the first piece's centre)
  const runs = [];
  const state = { tray: 0, sel: COINS + 0, record: false, ringShown: false };
  const runRect = (r) => rect(r.kind, r.n, r.x, r.y);
  const othersThan = (t, skip = []) => runs.filter((o) => o.tray === t && !skip.includes(o)).map(runRect);
  // A piece's height and centre in its run: bills lie fanned, each on the one before.
  const zOf = (k, i) => MAT + (isBill(k) ? BILL_T * (i + 0.5) : KINDS[k].t / 2);
  function build(r) {
    if (!r.g) {
      r.g = new THREE.Group();
      group.add(r.g);
    }
    while (r.g.children.length > r.n) r.g.remove(r.g.children[r.g.children.length - 1]);
    while (r.g.children.length < r.n) {
      const m = piece(r.kind);
      m.userData.run = r;
      r.g.add(m);
    }
    r.g.children.forEach((m, i) => {
      m.userData.i = i;
      m.position.set(i * stepOf(r.kind), 0, zOf(r.kind, i) - MAT);
    });
    r.g.position.set(r.x, r.y, MAT + (r.held ? carried(r) : 0));
  }
  function addRun(tray, kind, n, x, y) {
    const r = { tray, kind, n, x, y };
    runs.push(r);
    build(r);
    return r;
  }
  function dropRun(r) {
    const i = runs.indexOf(r);
    if (i >= 0) runs.splice(i, 1);
    if (r.g) group.remove(r.g);
  }
  const anims = [];
  const settle = (r) => !reduced() && anims.push({ r, t0: performance.now() });
  function shake(r) {
    buzz([4, 30, 4]);
    if (r?.g) ctx.refuse?.(r.g);
  }

  // Lay n pieces of kind k on tray t: onto the end of its rows of that kind with room first, then in
  // new rows, near (x, y) if given. Returns the runs to make, or null if they don't fit; makes nothing.
  function plan(t, k, n, x, y, skip = []) {
    const out = [];
    const occupied = othersThan(t, skip);
    const extend = [];
    let left = n;
    // grow existing rows of the kind whose next place is clear
    for (const r of runs) {
      if (!left || skip.includes(r) || r.tray !== t || r.kind !== k || r.n >= KINDS[k].row) continue;
      if (x !== undefined) continue; // a placed drop decides for itself (join below)
      let add = 0;
      while (add < left && r.n + add < KINDS[k].row) {
        const grown = rect(k, r.n + add + 1, r.x, r.y);
        const others = occupied.filter((o) => !(o.x0 === runRect(r).x0 && o.y0 === runRect(r).y0));
        if (!inside(grown, TRAYS[t]) || others.some((o) => overlap(grown, o))) break;
        add++;
      }
      if (add) {
        extend.push([r, add]);
        left -= add;
        const i = occupied.findIndex((o) => o.x0 === runRect(r).x0 && o.y0 === runRect(r).y0);
        if (i >= 0) occupied[i] = rect(k, r.n + add, r.x, r.y);
      }
    }
    while (left > 0) {
      const m = Math.min(left, KINDS[k].row);
      // a new row from a tap keeps room to grow to a full row, where the tray has it
      const p = (x === undefined && freeSpot(t, k, KINDS[k].row, occupied)) || freeSpot(t, k, m, occupied, x, y);
      if (!p) return null;
      out.push({ tray: t, kind: k, n: m, x: p.x, y: p.y });
      occupied.push(rect(k, m, p.x, p.y));
      left -= m;
      if (x !== undefined) y -= depthOf(k) + ROW_GAP; // the next row goes in front of this one
    }
    return { extend, out };
  }
  function commit(p) {
    const made = [];
    for (const [r, add] of p.extend) {
      r.n += add;
      build(r);
      made.push(r);
    }
    for (const o of p.out) made.push(addRun(o.tray, o.kind, o.n, o.x, o.y));
    made.forEach(settle);
    return made;
  }
  // Rows of a kind that a run dropped at (x, y) joins: one whose next place is at the drop, or that
  // the drop lands on.
  function joinTarget(t, k, x, y, skip) {
    let best = null,
      bestD = Infinity;
    for (const r of runs) {
      if (skip.includes(r) || r.tray !== t || r.kind !== k || r.n >= KINDS[k].row) continue;
      const nx = r.x + r.n * stepOf(k);
      const zone = runRect(r);
      const near = Math.max(stepOf(k), depthOf(k)) * 0.75;
      const d = Math.hypot(x - nx, y - r.y);
      const on = x >= zone.x0 - 0.05 && x <= nx + near && y >= zone.y0 - 0.05 && y <= zone.y1 + 0.05;
      if ((d < near || on) && d < bestD) (bestD = d), (best = r);
    }
    return best;
  }
  // A run let go at (x, y) on tray t: joins a row there, or lies there (or the nearest clear place).
  // false if it fits nowhere.
  function layDown(r, t, x, y) {
    const k = r.kind,
      skip = [r];
    const j = joinTarget(t, k, x, y, skip);
    if (j) {
      let take = Math.min(KINDS[k].row - j.n, r.n);
      const others = othersThan(t, [r, j]);
      while (take > 0 && (!inside(rect(k, j.n + take, j.x, j.y), TRAYS[t]) || others.some((o) => overlap(rect(k, j.n + take, j.x, j.y), o)))) take--;
      if (take > 0) {
        const rest = r.n - take;
        if (rest) {
          const p = freeSpot(t, k, rest, [...others, rect(k, j.n + take, j.x, j.y)], x, y - depthOf(k) - ROW_GAP);
          if (!p) return false;
          r.n = rest;
          Object.assign(r, { tray: t, x: p.x, y: p.y, held: false });
          build(r);
          settle(r);
        } else dropRun(r);
        j.n += take;
        build(j);
        settle(j);
        buzz(6);
        return true;
      }
    }
    const p = freeSpot(t, k, r.n, othersThan(t, skip), x, y);
    if (!p) return false;
    Object.assign(r, { tray: t, x: p.x, y: p.y, held: false });
    build(r);
    settle(r);
    buzz(5);
    return true;
  }

  const countsOf = (t) => {
    const c = KINDS.map(() => 0);
    for (const r of runs) if (r.tray === t) c[r.kind] += r.n;
    return c;
  };

  // Tap a compartment: one piece onto the tray in use, at the end of a row of its kind if there is room.
  function takeOne(k, t = state.tray) {
    const p = plan(t, k, 1);
    if (!p) {
      buzz([4, 30, 4]);
      ctx.refuse?.(...runs.filter((r) => r.tray === t).map((r) => r.g)); // the money in the way
      live.textContent = `The ${TRAYS[t].name} is full.`;
      return false;
    }
    commit(p);
    buzz(4);
    changed();
    return true;
  }
  // Take the last piece of kind k back off tray t.
  function giveBack(k, t = state.tray) {
    const list = runs.filter((r) => r.tray === t && r.kind === k);
    const r = list[list.length - 1];
    if (!r) return false;
    if (--r.n <= 0) dropRun(r);
    else build(r);
    changed();
    return true;
  }
  // The drawer makes change: run r dropped on compartment k.
  function tradeAt(r, k, from) {
    const value = r.n * KINDS[r.kind].cents;
    if (k === r.kind) {
      dropRun(r);
      buzz(5);
      return true;
    }
    const n = trade(value, k);
    const t = from.tray;
    const p = n && plan(t, k, n, from.x, from.y, [r]);
    if (!p) return false;
    dropRun(r);
    commit(p);
    buzz(14);
    return true;
  }

  // Sort each tray: rows of each kind, greatest first, from the back left, in reading order.
  function sortTrays() {
    for (let t = 0; t < TRAYS.length; t++) {
      const counts = countsOf(t);
      for (const r of runs.filter((r) => r.tray === t)) dropRun(r);
      const T = TRAYS[t];
      let colX = T.x0 + 0.04,
        y = T.y1 - 0.04,
        colW = 0;
      const placed = [];
      for (let k = KINDS.length - 1; k >= 0; k--) {
        let left = counts[k];
        while (left > 0) {
          const m = Math.min(left, KINDS[k].row);
          const len = lengthOf(k, m),
            dep = depthOf(k);
          if (y - dep < T.y0) {
            colX += colW + 0.12;
            y = T.y1 - 0.04;
            colW = 0;
          }
          let x = colX + firstHalf(k),
            yy = y - dep / 2;
          if (!inside(rect(k, m, x, yy), T) || placed.some((o) => overlap(rect(k, m, x, yy), o))) {
            const p = freeSpot(t, k, m, placed);
            if (!p) {
              left -= m; // can't happen with what one tray holds; never lose silently
              continue;
            }
            (x = p.x), (yy = p.y);
          } else y -= dep + ROW_GAP;
          colW = Math.max(colW, len);
          placed.push(rect(k, m, x, yy));
          settle(addRun(t, k, m, x, yy));
          left -= m;
        }
      }
    }
    buzz(8);
    changed();
  }

  // ── THE RECORD ── count-on tags over every piece, and the groups or the comparison in the panel
  const tagCache = new Map();
  function tagTexture(text) {
    if (tagCache.has(text)) return tagCache.get(text);
    const [cv, g] = canvas(256, 128);
    g.fillStyle = 'rgba(249,249,248,0.94)';
    g.beginPath?.();
    g.roundRect?.(8, 14, 240, 100, 50);
    g.fill?.();
    g.fillStyle = '#2d5f3f';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = 70;
    g.font = `800 ${size}px ${FONT}`;
    while (size > 10 && g.measureText?.(text)?.width > 220) g.font = `800 ${(size *= 0.9)}px ${FONT}`;
    g.fillText(text, 128, 66);
    const t = texture(cv);
    tagCache.set(text, t);
    return t;
  }
  const tags = new THREE.Group();
  group.add(tags);
  function drawTags() {
    tags.clear();
    if (!state.record) return;
    for (let t = 0; t < TRAYS.length; t++) {
      // greatest first; rows of a kind from the back left, each left to right
      const order = runs.filter((r) => r.tray === t && !r.held).sort((a, b) => b.kind - a.kind || b.y - a.y || a.x - b.x);
      let s = 0;
      for (const r of order) {
        const k = r.kind,
          w = Math.min(isBill(k) ? 0.3 : 0.24, stepOf(k) * 0.96);
        for (let i = 0; i < r.n; i++) {
          s += KINDS[k].cents;
          const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTexture(money(s)), depthTest: false, transparent: true }));
          spr.scale.set(w, w / 2, 1);
          // over a bill's left strip, between its corner numbers, where fanned bills show; over a coin's middle
          const x = r.x + i * stepOf(k) + (isBill(k) ? -BILL_W / 2 + BILL_STEP / 2 : 0);
          spr.position.set(x, r.y, zOf(k, i) + 0.1);
          spr.renderOrder = 6;
          spr.userData.text = money(s);
          tags.add(spr);
        }
      }
    }
  }
  function recordText() {
    const c = TRAYS.map((_, t) => countsOf(t)),
      v = c.map(total);
    if (v[0] && v[1]) return compare(v[0], v[1]);
    return equation(c[v[0] ? 0 : 1]);
  }
  function say(t) {
    const c = countsOf(t);
    const named = KINDS.map((K, k) => [K, c[k]])
      .reverse()
      .filter(([, n]) => n)
      .map(([K, n]) => `${n} ${n === 1 ? K.name : K.plural}`)
      .join(', ');
    return `The ${TRAYS[t].name}: ${named || 'empty'}${state.record && named ? `, ${money(total(c))}` : ''}.`;
  }
  function changed(announce = true) {
    drawTags();
    const text = recordText();
    $('rec').textContent = text;
    $('record').classList.toggle('off', !state.record || !text);
    $('recordBtn').setAttribute('aria-pressed', state.record);
    if (announce) live.textContent = TRAYS.map((_, t) => say(t)).join(' ');
    requestRender();
  }

  $('recordBtn').onclick = () => {
    state.record = !state.record;
    changed();
  };
  $('sortBtn').onclick = sortTrays;
  function clearAll() {
    for (const r of [...runs]) dropRun(r);
    drag = null;
    buzz(8);
    changed();
  }
  $('clearBtn').onclick = clearAll;
  // Market Day (apps/market-day) is the game made of these same pieces: two players take turns
  // buying from one shop. It opens in its own tab so this room keeps its work.
  $('shopBtn').onclick = () => {
    const base = /\/garden\//.test(location.pathname) ? '../' : './';
    window.open(base + 'apps/market-day/index.html', '_blank', 'noopener');
  };

  // ── POINTER ──
  const caster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const matPlane = new THREE.Plane(new V3(0, 0, 1), -MAT);
  const drawerPlane = new THREE.Plane(new V3(0, 0, 1), -DRAWER.top);
  function toRay(x, y) {
    const r = ctx.canvas?.getBoundingClientRect?.() ?? { left: 0, top: 0, width: innerWidth, height: innerHeight };
    ndc.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2);
    ctx.localRay(caster, ndc);
  }
  const on2 = (plane) => caster.ray.intersectPlane(plane, new V3());
  // What is under the finger: a piece on a tray, a compartment of the drawer, a tray's bare felt.
  function thingAt(x, y) {
    group.updateMatrixWorld(true);
    toRay(x, y);
    const meshes = runs.filter((r) => !r.held).flatMap((r) => r.g.children);
    for (const h of ctx.hits(caster, meshes, false)) if (h.object.userData.run) return { run: h.object.userData.run, i: h.object.userData.i };
    const d = on2(drawerPlane);
    if (d) {
      const k = slotAt(d.x, d.y);
      if (k >= 0) return { slot: k };
    }
    const m = on2(matPlane);
    if (m) {
      const t = trayAt(m.x, m.y);
      if (t >= 0) return { tray: t, p: m };
    }
    return null;
  }
  let drag = null;
  on('pointerdown', (e) => {
    if (drag) return;
    const h = thingAt(e.clientX, e.clientY);
    if (!h) return;
    if (h.tray !== undefined) {
      state.tray = h.tray;
      return;
    }
    toRay(e.clientX, e.clientY);
    const m = on2(matPlane);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, slot: h.slot, run: h.run, i: h.i, at: m };
    if (h.slot !== undefined) state.sel = h.slot;
    if (h.run) state.tray = h.run.tray;
  });
  on('pointermove', (e) => {
    if (!drag) {
      if (e.pointerType === 'mouse' && ctx.canvas) ctx.canvas.style.cursor = thingAt(e.clientX, e.clientY)?.tray !== undefined || !thingAt(e.clientX, e.clientY) ? '' : 'grab';
      return;
    }
    if (e.pointerId !== drag.id) return;
    toRay(e.clientX, e.clientY);
    const m = on2(matPlane);
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6 || !m) return;
      drag.moved = true;
      if (drag.slot !== undefined) {
        // a new piece out of the drawer, held by its middle
        const r = { tray: -1, kind: drag.slot, n: 1, x: m.x, y: m.y, held: true };
        runs.push(r);
        build(r);
        drag.held = r;
        drag.off = new V3(0, 0, 0);
        drag.from = null;
      } else {
        let r = drag.run;
        drag.from = { tray: r.tray, x: r.x, y: r.y, n: r.n, run: r };
        if (r.n > 1 && drag.i === r.n - 1) {
          // the last piece of a row comes off by itself
          r.n--;
          build(r);
          const p = { tray: -1, kind: r.kind, n: 1, x: r.x + drag.i * stepOf(r.kind), y: r.y, held: true };
          runs.push(p);
          build(p);
          drag.from = { tray: r.tray, x: p.x, y: p.y, n: 1, run: null, parent: r };
          r = p;
        } else r.held = true;
        drag.held = r;
        const at = drag.at ?? m;
        drag.off = new V3(r.x - at.x, r.y - at.y, 0);
        r.tray = -1;
      }
      buzz(4);
    }
    const r = drag.held;
    r.x = m.x + drag.off.x;
    r.y = m.y + drag.off.y;
    r.g.position.set(r.x, r.y, MAT + carried(r));
    changed(false);
  });
  function putBack(r, from) {
    if (!from) return dropRun(r);
    if (from.parent && runs.includes(from.parent)) {
      dropRun(r);
      from.parent.n++;
      build(from.parent);
      return;
    }
    Object.assign(r, { tray: from.tray, x: from.x, y: from.y, held: false });
    build(r);
  }
  function endDrag(e, cancelled = false) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.moved) {
      if (cancelled) return;
      if (d.slot !== undefined) takeOne(d.slot);
      return;
    }
    const r = d.held;
    r.held = false;
    if (cancelled) {
      putBack(r, d.from);
      return changed();
    }
    toRay(e.clientX, e.clientY);
    const dp = on2(drawerPlane),
      mp = on2(matPlane);
    const k = dp ? slotAt(dp.x, dp.y) : -1;
    const t = mp ? trayAt(mp.x, mp.y) : -1;
    if (k >= 0) {
      // back into the drawer, or traded for that compartment's pieces where it came from
      const from = d.from ?? { tray: state.tray, x: undefined, y: undefined };
      const ok = tradeAt(r, k, d.from ? { tray: from.tray, x: from.x, y: from.y } : { tray: state.tray });
      if (!ok) {
        putBack(r, d.from);
        shake(runs.includes(r) ? r : d.from?.parent);
        live.textContent = `The ${KINDS[k].plural} can't make exactly that amount.`;
      }
    } else if (t >= 0) {
      state.tray = t;
      if (!layDown(r, t, r.x, r.y)) {
        putBack(r, d.from);
        shake(r);
      }
    } else putBack(r, d.from);
    if (d.from?.parent && runs.includes(d.from.parent) && d.from.parent.n === 0) dropRun(d.from.parent);
    changed();
  }
  on('pointerup', (e) => endDrag(e));
  on('pointercancel', (e) => endDrag(e, true));
  on('pointerleave', () => {
    if (ctx.canvas) ctx.canvas.style.cursor = '';
  });

  // ── KEYBOARD ── ←/→ choose a compartment, Shift+←/→ choose a tray, Enter or Space lays one piece,
  // Backspace takes one back, S sorts.
  on('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const d = e.key === 'ArrowRight' ? 1 : -1;
      if (e.shiftKey) {
        state.tray = (state.tray + d + TRAYS.length) % TRAYS.length;
        live.textContent = say(state.tray);
      } else {
        state.sel = (state.sel + d + KINDS.length) % KINDS.length;
        live.textContent = `${KINDS[state.sel].plural[0].toUpperCase()}${KINDS[state.sel].plural.slice(1)}.`;
      }
      state.ringShown = true;
      ring.visible = true;
      placeRing(state.sel);
      requestRender();
    } else if (e.key === 'Enter' || e.key === ' ') takeOne(state.sel);
    else if (e.key === 'Backspace') giveBack(state.sel);
    else if (e.key === 's' || e.key === 'S') sortTrays();
    else return;
    e.preventDefault();
  });

  // ── MOTION ── a laid piece drops the last centimetre and settles (a refused one shakes: ctx.refuse)
  function tick(now) {
    if (!anims.length) return false;
    for (let a = anims.length - 1; a >= 0; a--) {
      const { r, t0 } = anims[a],
        t = Math.min(1, (now - t0) / 170);
      if (!r.g || !runs.includes(r) || r.held) {
        anims.splice(a, 1);
        continue;
      }
      r.g.position.z = MAT + 0.12 * (1 - t) * (1 - t);
      if (t >= 1) {
        r.g.position.set(r.x, r.y, MAT);
        anims.splice(a, 1);
      }
    }
    return true;
  }

  placeRing(state.sel);
  changed(false);

  const bounds = new THREE.Box3(new V3(-HALF_W - 0.05, TRAYS[0].y0 - RIM - 0.05, 0), new V3(HALF_W + 0.05, DRAWER.y1 + 0.05, DRAWER.top + 0.1));
  return {
    bounds: () => bounds,
    // Flat money on a table is read from well above.
    focusElevation: 0.95,
    directTap: (x, y) => !!thingAt(x, y),
    save: () => {
      const c = TRAYS.map((_, t) => countsOf(t));
      const named = (cs) => Object.fromEntries(KINDS.map((K, k) => [K.key, cs[k]]).filter(([, n]) => n));
      return {
        tray: TRAYS[state.tray].key,
        record: state.record,
        left: { cents: total(c[0]), pieces: named(c[0]) },
        right: { cents: total(c[1]), pieces: named(c[1]) },
        text: recordText(),
        runs: runs.filter((r) => !r.held).map((r) => [TRAYS[r.tray]?.key ?? null, KINDS[r.kind].key, r.n]),
      };
    },
    inspect: () => ({
      sizes: Object.fromEntries(KINDS.map((K) => [K.key, K.coin ? [K.d, K.t] : [BILL_W, BILL_D]])),
      runs: runs.map((r) => ({ tray: r.tray, kind: KINDS[r.kind].key, n: r.n, x: r.x, y: r.y, rect: runRect(r) })),
      tags: tags.children.map((s) => s.userData.text),
    }),
    // The middle of each compartment's floor (by kind key), each tray's middle, and each run's last
    // piece (run0, run1, … in the order they were made).
    targets: () => {
      const t = {};
      KINDS.forEach((K, k) => (t[K.key] = slotCentre(k).setZ(DRAWER.top)));
      TRAYS.forEach((T) => (t[T.key] = new V3((T.x0 + T.x1) / 2, (T.y0 + T.y1) / 2, MAT)));
      runs.forEach((r, i) => (t['run' + i] = new V3(r.x + (r.n - 1) * stepOf(r.kind), r.y, zOf(r.kind, r.n - 1) + (KINDS[r.kind].coin ? KINDS[r.kind].t / 2 : BILL_T / 2))));
      runs.forEach((r, i) => (t['run' + i + 'first'] = new V3(r.x, r.y, zOf(r.kind, 0) + (KINDS[r.kind].coin ? KINDS[r.kind].t / 2 : 0))));
      return t;
    },
    tick,
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
      ring.visible = false;
    },
  };
}
