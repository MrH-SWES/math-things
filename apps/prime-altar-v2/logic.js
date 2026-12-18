// logic.js — pure, THREE-free helpers for Prime Altar (number theory, Build rules, camera/HUD framing).
// Kept separate so it can be unit-tested in Node with no WebGL.

export const isPrime = (n) => { if (!Number.isInteger(n) || n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
export const allFactors = (n) => { const f = []; for (let i = 1; i <= n; i++) if (n % i === 0) f.push(i); return f; };
export const properFactors = (n) => { const f = []; for (let i = 2; i < n; i++) if (n % i === 0) f.push(i); return f; };
export const primeFactors = (n) => { const f = []; let x = n; for (let p = 2; p * p <= x; p++) while (x % p === 0) { f.push(p); x /= p; } if (x > 1) f.push(x); return f; };
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Count seams from the top. Every integer through the ring is a trial, including
// composite sizes (e.g. 4 in room 16). Don't give the factorization away.
export function trialSizes(n) {
  const sizes = [];
  for (let d = 2; d * d <= n; d++) sizes.push(d);
  return sizes;
}

export function chop(n, size) {
  if (!Number.isInteger(size) || size < 2 || size * size > n) return null;
  return { size, count: Math.floor(n / size), remainder: n % size };
}

export function factorEvidence(n, tried) {
  const factors = new Set([1, n]), misses = new Set();
  const candidates = trialSizes(n);
  for (const d of candidates) {
    if (!tried.has(d)) continue;
    const { count, remainder } = chop(n, d);
    if (remainder) misses.add(d);
    else { factors.add(d); factors.add(count); }
  }
  // Only 2 and 3 have an empty proof. A preseeded 1 and N never prove a larger prime.
  const proved = n > 1 && misses.size === candidates.length;
  const solved = n === 1 || proved || (factors.size > 2 && allFactors(n).every(f => factors.has(f)));
  return { factors, misses, proved, solved };
}

// Older saves recorded individual factors, without the other half of a pair or any misses.
export function restoreTrials(n, done, discovered = [], attempted = []) {
  const seen = new Set(discovered), tried = new Set(attempted);
  return new Set(trialSizes(n).filter(d => tried.has(d) || done && isPrime(n) ||
    (n % d === 0 && (done || seen.has(d) || seen.has(n / d)))));
}

// ── World constants shared with altarRoom.js ──
export const ANCHOR = { y: 0.42, z: -5.5 };   // stageAnchor
export const FOV = 36;                        // vertical degrees
export const TOWER_FRAME = 8;                 // world height the camera always frames (tallest tower)
export const MAX_UNIT = 1.6;                  // let small objects fill more of the stage

/** World size of one unit so that an n-unit tower is never taller than TOWER_FRAME. */
export const unitFor = (n) => Math.min(MAX_UNIT, TOWER_FRAME / Math.max(1, n));

// ── Screen-space HUD (shelf + altar row), in CSS pixels from the bottom edge ──
export const SHELF_PITCH = 1.24;
export const altarPitch = (count) => Math.min(0.92, 14 / Math.max(1, count));

export function hudLayout({ W, H, count }) {
  const slotPx = clamp(Math.min(W / 5.5, 0.125 * H), 44, 96);
  const sShelf = slotPx / SHELF_PITCH;                  // px per shelf-local unit
  const shelfTop = 1.62 * sShelf;                       // top of the tilted tray, px from bottom
  const n = Math.max(4, count);
  const fit = (W * 0.94) / n;                                      // never wider than the screen, even for 16 trinkets
  const tp = clamp(Math.min(fit, 0.075 * H), Math.min(30, fit), 56); // trinket pitch px on the altar
  const sAltar = tp / altarPitch(count);
  const altarTop = shelfTop + 0.5 * tp;                 // slab top edge, px from bottom
  const hudTop = altarTop + 0.95 * tp + 8;
  const hudFrac = hudTop / H;
  return { slotPx, sShelf, shelfTop, tp, sAltar, altarTop, hudTop, hudFrac };
}

// ── Perspective camera: horizontal look, tower base pinned just above the HUD ──
export function frameCamera({ W, H, hudFrac, fov = FOV }) {
  const baseNdc = -1 + 2 * hudFrac + 0.05;
  const topNdc = 0.56;                       // separate the stone exit numeral from the tower
  const V = TOWER_FRAME / ((topNdc - baseNdc) / 2);     // visible world height at the tower's depth
  const t = Math.tan((fov * Math.PI) / 360);
  const d = V / (2 * t);
  return { baseNdc, topNdc, V, d, camY: ANCHOR.y - baseNdc * (V / 2), camZ: ANCHOR.z + d, aspect: W / H, fov };
}

// Keep the exit on the back wall between the record and the top unit.
export function exitFrame(cam, z, H) {
  const wallHeight = cam.V * (cam.camZ - z) / cam.d;
  return { y: cam.camY + wallHeight * (H > 520 ? 0.374 : 0.393), span: wallHeight * 0.135 };
}

/** NDC y of a world point at depth z under a frameCamera() result. */
export function ndcY(cam, worldY, worldZ = ANCHOR.z) {
  const depth = cam.camZ - worldZ;
  const vis = 2 * depth * Math.tan((cam.fov * Math.PI) / 360);
  return (worldY - cam.camY) / (vis / 2);
}
export function ndcX(cam, worldX, worldZ = ANCHOR.z) {
  const depth = cam.camZ - worldZ;
  const vis = 2 * depth * Math.tan((cam.fov * Math.PI) / 360) * cam.aspect;
  return worldX / (vis / 2);
}

// ── Build mode rules ──
/** The starting object is the mirror 1. The mirror itself never spends a slot. */
export function buildOutcome(prevProduct, p, n) {
  const product = prevProduct * p;
  return { product, overshoot: product > n, solved: product === n };
}

// Keep the line and every copy in the same scale, including the part above the line.
export const buildScale = (target, product) => unitFor(Math.max(target, product)) / unitFor(target);

// Clearance between the segments is on the hinge, never deducted from a unit.
export const foldPitch = width => 1.09 * width;

export const buildRowScale = (p, u, visW) => Math.min(1, 0.87 * visW / ((p - 1) * foldPitch(u) + u));

// The loose units stay on the floor to the right of the standing segment.
// Stagger receding rows so a front cube cannot hide one behind it.
export function floorCell(i) {
  const row = Math.floor(i / 4);
  return { x: 1.48 + 1.15 * (i % 4) + 0.5 * (row % 2), row };
}

// Fit the entire trial, including loose ones, as one object. On long towers
// the units can be just a few pixels wide. As the tower closes we can show
// the same geometry at a larger scale, keeping proportions and the floor.
export function trialLayout({ count, size, remainder }, u, visW, pixelsPerWorld) {
  let right = 0.5;
  for (let i = 0; i < remainder; i++) right = Math.max(right, floorCell(i).x + 0.5);
  const left = (count - 1) * foldPitch(1) + 0.5;
  const desired = u < 0.5 ? Math.max(u, Math.min(44 / pixelsPerWorld, 7 / size)) : u;
  const unit = Math.min(desired, 0.87 * visW / (left + right));
  return { scale: unit / u, x: foldCamXFor(count, unit, visW, foldPitch(unit), right * unit) };
}

/** Expected primes to place for n (slots on the altar). */
export const expectedPrimes = (n) => (n > 1 ? primeFactors(n) : []);

// ── Progression: which rooms are open ──
export const ROOM_BLOCK = 12;
export const ROOM_MAX = 144;

/** Highest Factor room currently open: rooms 1-12 at the start; finishing every room of a block in a row opens the next 12. */
export function factorUnlockedMax(fDone) {
  let blocks = 0;
  while ((blocks + 1) * ROOM_BLOCK < ROOM_MAX) {
    let all = true;
    for (let i = 1; i <= ROOM_BLOCK; i++) if (!(fDone.has(blocks * ROOM_BLOCK + i) || blocks * ROOM_BLOCK + i === 1)) { all = false; break; }
    if (!all) break;
    blocks++;
  }
  return (blocks + 1) * ROOM_BLOCK;
}
export const isFactorUnlocked = (n, fDone) => n >= 1 && n <= factorUnlockedMax(fDone);

/** Build room n is open iff n === 1 or every prime factor of n has been discovered (is in the PrimeDex). */
export const isBuildUnlocked = (n, primeDex) => n === 1 || (n > 1 && primeFactors(n).every((p) => primeDex.has(p)));

// ── Camera: folding an accordion should not make the view jump ──
/**
 * Camera x target for a folded accordion of `count` segments of width `u` (hinged to the left of an obelisk centred on x = 0, so it
 * spans [-(count-1)u - u/2, u/2]). Stays 0 while that span fits within 88% of the visible width; otherwise pans only the overflow
 * (or centres the span if it is wider than the 88% window). `visW` is the visible world width at the tower's depth.
 */
export function foldCamXFor(count, u, visW, pitch = u, maxX = u / 2) {
  const half = 0.44 * visW;
  const minX = -((count - 1) * pitch) - u / 2;
  if (minX >= -half && maxX <= half) return 0;
  if (maxX - minX >= 2 * half) return (minX + maxX) / 2;
  return minX < -half ? minX + half : maxX - half;
}

// ── Karate-chop swipe across a hinge ──
/**
 * Decide whether a drag from (x0,y0) to (x,y) is a left-to-right chop across one of `pins` ([{x,y,divisor}] in screen px).
 * Needs dx > 28, dx > |dy| * 1.15, to cross the pin's x, and to pass within `tol` px of the hinge's y. Returns the best pin or null.
 */
export function chopHinge(x0, y0, x, y, pins, tol = 36) {
  const dx = x - x0, dy = y - y0;
  if (!(dx > 28 && dx > Math.abs(dy) * 1.15)) return null;
  let best = null, bestErr = tol + 1e-9;
  for (const p of pins) {
    if (p.divisor < 2 || x0 > p.x + 12 || x < p.x - 12) continue;
    const yc = y0 + dy * clamp((p.x - x0) / dx, 0, 1);
    const err = Math.abs(yc - p.y);
    if (err <= bestErr) { bestErr = err; best = p; }
  }
  return best;
}
