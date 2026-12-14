// Place Value Blocks: the sixteen tiers 10^-3 … 10^12, as physical solids in Garden units.
// Pure math, no Three.js. Roster and palette come from
// apps/place-value-blocks-original/index.html; decimal shapes from decimal-geometry.js.
//
// Whole and decimal places share one rule. With k = floor(p / 3) and e = UNIT · 10^k:
//   p mod 3 = 0  cube   e × e × e
//   p mod 3 = 1  stick  e × 10e × e   (ten cubes in a row, along Y like the hundredth rod)
//   p mod 3 = 2  flat   e × 10e × 10e (ten sticks stacked, upright like the tenth slab)
// Local axes follow decimal-geometry.js: X width, Y depth along the floor, Z height.
// Every tier is ten of the tier below it, so a block's volume is 10^p · UNIT³ exactly.
import { UNIT } from './units.js';
import { DECIMAL_GEOMETRY } from './decimal-geometry.js';

export const MIN_POWER = -3;
export const MAX_POWER = 12;

// Index i = 12 - p, copied from the original CC and NAMES arrays.
const ORIGINAL_COLORS = ['#4A2613', '#15322E', '#702A24', '#1A2B3C', '#A52A2A', '#0047AB', '#FFBF00', '#008080', '#CF3476', '#4CBB17', '#FFD700', '#4169E1', '#DC143C', '#64D2FF', '#FF9F0A', '#7B00FF'];
const NAMES = ['Trillions', 'Hundred-Billions', 'Ten-Billions', 'Billions', 'Hundred-Millions', 'Ten-Millions', 'Millions', 'Hundred-Thousands', 'Ten-Thousands', 'Thousands', 'Hundreds', 'Tens', 'Ones', 'Tenths', 'Hundredths', 'Thousandths'];
const SHAPES = ['cube', 'stick', 'flat'];

export const powers = () => Array.from({ length: MAX_POWER - MIN_POWER + 1 }, (_, i) => MAX_POWER - i);

export function tier(p) {
  if (!Number.isInteger(p) || p < MIN_POWER || p > MAX_POWER) throw new RangeError('Place value power out of range: ' + p);
  const k = Math.floor(p / 3),
    r = p - 3 * k,
    e = UNIT * 10 ** k;
  const shape = SHAPES[r];
  let dims = shape === 'cube' ? { x: e, y: e, z: e } : shape === 'stick' ? { x: e, y: 10 * e, z: e } : { x: e, y: 10 * e, z: 10 * e };
  // The shared decimal solids are the source of truth where they exist.
  const shared = { 0: 'one', '-1': 'tenth', '-2': 'hundredth' }[p];
  if (shared) {
    const s = DECIMAL_GEOMETRY[shared];
    dims = { x: s.width, y: s.depth, z: s.height };
  }
  const i = MAX_POWER - p;
  return {
    p,
    name: NAMES[i],
    color: shared ? DECIMAL_GEOMETRY[shared].color : ORIGINAL_COLORS[i],
    shape,
    dims,
    // The tier below tiles this block as ten pieces along this axis.
    seamAxis: { cube: 'x', stick: 'y', flat: 'z' }[shape],
    label: '10' + (p < 0 ? '⁻' : '') + String(Math.abs(p)).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]),
  };
}

export const volume = (p) => {
  const { x, y, z } = tier(p).dims;
  return x * y * z;
};
export const nominalVolume = (p) => 10 ** p * UNIT ** 3;
export const SEAMS = 9; // interior planes: bounded, whatever the tier

// Half the diagonal of the block: the smallest sphere around it.
export const radius = (p) => {
  const { x, y, z } = tier(p).dims;
  return 0.5 * Math.hypot(x, y, z);
};

// ── Upright sticks ──
// Only a stick (ten cubes in a row) can be tipped into the vertical plane through its long axis.
// A block is stored flat or upright, never between. { x, y } is always the middle of the block's
// footprint in that resting state. An upright stick also remembers `end` (+1 or -1): which end of the
// long (Y) axis points up, so laying it down tips it back the way it came. Legacy blocks have
// neither field and are flat. While a hand is tipping a stick the angle θ is transient (0 flat … π/2 upright).
export const QUARTER_TURN = Math.PI / 2;
export const SETTLE_ANGLE = (8 * Math.PI) / 180; // near flat or upright the stick sits there exactly
export const END_ZONE = 0.22; // each end grip is this share of the stick's length
export const isStick = (p) => tier(p).shape === 'stick';
export const isUpright = (b) => b.up === 1 && isStick(b.p);
export const endOf = (b) => (b.end === -1 ? -1 : 1);
const halves = (p) => {
  const { x, y, z } = tier(p).dims;
  return { hx: x / 2, hl: y / 2, ht: z / 2 };
};
const cs = (t) => (t === 0 ? [1, 0] : t === QUARTER_TURN ? [0, 1] : [Math.cos(t), Math.sin(t)]);

// Where the block's middle is and how it is turned (about the world X axis) at tip angle θ.
// The stick pivots on the floor edge of its planted end, so the lowest point stays at z = 0
// whatever θ is: it never sinks and never floats. Rotation keeps the volume exactly.
export function pose(b, theta = isUpright(b) ? QUARTER_TURN : 0) {
  const { hl, ht } = halves(b.p);
  if (!isStick(b.p)) return { x: b.x, y: b.y, z: ht, rx: 0, theta: 0 };
  const e = endOf(b),
    up = isUpright(b),
    [c, s] = cs(theta);
  const pivotY = up ? b.y + e * ht : b.y - e * hl;
  return { x: b.x, y: pivotY + e * (hl * c - ht * s), z: hl * s + ht * c, rx: e * theta, theta, pivotY };
}
// Resting state after a tip from `base` (a block at rest) ends at `up`, lifted at `end`.
export function rest(base, up, end = endOf(base)) {
  const { hl, ht } = halves(base.p);
  const was = isUpright(base),
    out = { ...base };
  if (up && !was) Object.assign(out, { y: base.y - end * (hl + ht), up: 1, end });
  else if (!up) {
    if (was) out.y = base.y + endOf(base) * (hl + ht);
    delete out.up; // a flat block carries no orientation fields, exactly as before
    delete out.end;
  }
  return out;
}
// A hand at (y, z) in the vertical plane through the long axis, measured from the planted floor edge.
export const tipAngleAt = (end, pivotY, y, z) => Math.atan2(z, end * (y - pivotY));
export const clampTip = (t) => Math.min(QUARTER_TURN, Math.max(0, t));
// During a drag: within the settle angle of flat or upright, the stick shows exactly that.
export const magnetTip = (t) => (t <= SETTLE_ANGLE ? 0 : t >= QUARTER_TURN - SETTLE_ANGLE ? QUARTER_TURN : t);
// On release it always comes to rest: whichever is nearer.
export const restingUp = (t) => t > QUARTER_TURN / 2;