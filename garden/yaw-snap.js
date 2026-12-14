// Magnetic yaw for the shared Turn grip. Pure math, no Three.js, no DOM.
// The hand turns continuously. The tool's heading is the hand's raw heading (start yaw plus the
// cumulative raw delta, never the previously snapped pose) pulled onto the nearest world-XY
// multiple of 90° when close. Capture at 6°, hold until 10° (hysteresis), then release smoothly:
// the displayed heading eases back to the raw one over the next 20° of hand travel, so nothing pops.
export const QUARTER = Math.PI / 2;
export const SNAP_IN = (6 * Math.PI) / 180;
export const SNAP_OUT = (10 * Math.PI) / 180;
const EASE = 0.5; // each radian of hand travel after release retires half a radian of lag

const TAU = 2 * Math.PI;
// Fold any angle into (-π, π]. Exact quarter turns stay exact.
export function wrapPi(a) {
  const q = Math.round(a / QUARTER);
  if (Math.abs(a - q * QUARTER) < 1e-12) return exactQuarter(q);
  let w = a - TAU * Math.round(a / TAU);
  if (w <= -Math.PI) w += TAU;
  return w;
}
// The k-th quarter turn written exactly in (-π, π]: 0, π/2, π, -π/2.
export const exactQuarter = (k) => [0, QUARTER, Math.PI, -QUARTER][((k % 4) + 4) % 4];

export function startSnap(yaw) {
  const k = Math.round(yaw / QUARTER);
  return { raw: yaw, k: Math.abs(yaw - k * QUARTER) < 1e-9 ? k : null, lag: 0, snapped: false };
}

// Feed the raw heading (unwrapped, continuous). Returns the heading to show, in (-π, π].
export function snapYaw(s, raw) {
  const travel = Math.abs(raw - s.raw);
  s.raw = raw;
  if (s.k !== null) {
    const off = raw - s.k * QUARTER;
    if (Math.abs(off) <= SNAP_OUT) return (s.snapped = true), exactQuarter(s.k);
    s.lag = off; // the shown heading sits on the quarter; fade out from there
    s.k = null;
  }
  const k = Math.round(raw / QUARTER);
  if (Math.abs(raw - k * QUARTER) <= SNAP_IN) {
    s.k = k;
    s.lag = 0;
    return (s.snapped = true), exactQuarter(k);
  }
  s.snapped = false;
  if (s.lag) s.lag = Math.sign(s.lag) * Math.max(0, Math.abs(s.lag) - EASE * travel);
  return wrapPi(raw - s.lag);
}

// One keyboard step. Never trapped by a quarter turn: from exactly on one the step goes straight past,
// but a step that would cross a quarter turn lands on it first, so every quarter is reachable.
export function stepYaw(yaw, delta) {
  const q = yaw / QUARTER,
    on = Math.abs(q - Math.round(q)) < 1e-9,
    up = delta > 0;
  const k = up ? (on ? Math.round(q) + 1 : Math.ceil(q)) : on ? Math.round(q) - 1 : Math.floor(q);
  const next = yaw + delta;
  if (up ? next >= k * QUARTER - 1e-9 : next <= k * QUARTER + 1e-9) return exactQuarter(k);
  return wrapPi(next);
}