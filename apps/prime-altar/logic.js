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
