// logic.js — pure, THREE-free helpers for Prime Altar (number theory, Build rules, camera/HUD framing).
// Kept separate so it can be unit-tested in Node with no WebGL.

export const isPrime = (n) => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
export const allFactors = (n) => { const f = []; for (let i = 1; i <= n; i++) if (n % i === 0) f.push(i); return f; };
export const properFactors = (n) => { const f = []; for (let i = 2; i < n; i++) if (n % i === 0) f.push(i); return f; };
export const primeFactors = (n) => { const f = []; let x = n; for (let p = 2; p * p <= x; p++) while (x % p === 0) { f.push(p); x /= p; } if (x > 1) f.push(x); return f; };
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ── World constants shared with altarRoom.js ──
export const ANCHOR = { y: 0.42, z: -5.5 };   // stageAnchor
export const FOV = 36;                        // vertical degrees
export const TOWER_FRAME = 8;                 // world height the camera always frames (tallest tower)
export const MAX_UNIT = 0.72;                 // obeliskFolding default unitSize

/** World size of one unit so that an n-unit tower is never taller than TOWER_FRAME. */
export const unitFor = (n) => Math.min(MAX_UNIT, TOWER_FRAME / Math.max(1, n));

// ── Screen-space HUD (shelf + altar row), in CSS pixels from the bottom edge ──
export const SHELF_PITCH = 1.24;
export const altarPitch = (count) => Math.min(0.92, 14 / Math.max(1, count));

export function hudLayout({ W, H, count }) {
  const slotPx = clamp(Math.min(W / 5.5, 0.125 * H), 52, 96);
  const sShelf = slotPx / SHELF_PITCH;                  // px per shelf-local unit
  const shelfTop = 1.62 * sShelf;                       // top of the tilted tray, px from bottom
  const n = Math.max(4, count);
  const fit = (W * 0.94) / n;                                      // never wider than the screen, even for 16 trinkets
  const tp = clamp(Math.min(fit, 0.075 * H), Math.min(24, fit), 56); // trinket pitch px on the altar
  const sAltar = tp / altarPitch(count);
  const altarTop = shelfTop + 0.5 * tp;                 // slab top edge, px from bottom
  const hudTop = altarTop + 0.95 * tp + 8;
  const hudFrac = Math.min(0.36, hudTop / H);
  return { slotPx, sShelf, shelfTop, tp, sAltar, altarTop, hudTop, hudFrac };
}

// ── Perspective camera: horizontal look, tower base pinned just above the HUD ──
export function frameCamera({ W, H, hudFrac, fov = FOV }) {
  const baseNdc = -1 + 2 * hudFrac + 0.05;
  const topNdc = 0.82;
  const V = TOWER_FRAME / ((topNdc - baseNdc) / 2);     // visible world height at the tower's depth
  const t = Math.tan((fov * Math.PI) / 360);
  const d = V / (2 * t);
  return { baseNdc, topNdc, V, d, camY: ANCHOR.y - baseNdc * (V / 2), camZ: ANCHOR.z + d, aspect: W / H, fov };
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
/** What happens when prime p is dropped on a stack whose product is prevProduct, target n. */
export function buildOutcome(prevProduct, p, n) {
  const product = prevProduct === 0 ? p : prevProduct * p;
  const overshoot = product > n;
  return { product, overshoot, solved: !overshoot && product === n, kind: prevProduct === 0 ? 'first' : 'hinge' };
}

/**
 * Whole-copy hinge-up: p-1 copies of the current stack (height prevH units) each flip about a pivot at (i+1)*prevH.
 * Returns the first copy whose swing would pierce the ceiling at `target` units, with the angle (radians from upright)
 * at which its far corner touches it. collisionArm === -1 means every copy fits.
 */
export function collisionArm(prevH, p, target) {
  const copies = p - 1;
  for (let i = 0; i < copies; i++) {
    const pivotY = (i + 1) * prevH;
    const headroom = target - pivotY;
    if (headroom >= prevH) continue;
    return { collisionArm: i, angle: Math.acos(clamp(headroom / prevH, -1, 1)), copies };
  }
  return { collisionArm: -1, angle: 0, copies };
}

/** First prime too tall: stacking p unit cubes, the cube with 0-based index `target` is the one that pierces the line. */
export const firstPrimeHitIndex = (p, target) => (p > target ? target : -1);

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
export function foldCamXFor(count, u, visW) {
  const half = 0.44 * visW;
  const minX = -((count - 1) * u) - u / 2, maxX = u / 2;
  if (minX >= -half && maxX <= half) return 0;
  if (maxX - minX >= 2 * half) return (minX + maxX) / 2;
  return minX + half;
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
    if (x0 > p.x + 12 || x < p.x - 12) continue;
    const yc = y0 + dy * clamp((p.x - x0) / dx, 0, 1);
    const err = Math.abs(yc - p.y);
    if (err <= bestErr) { bestErr = err; best = p; }
  }
  return best;
}
