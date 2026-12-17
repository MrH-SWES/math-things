// Run: node apps/prime-altar-v2/tests/logic.test.mjs
// Pure-logic checks (no WebGL): framing on phone portrait + desktop for Rooms 12/13/120 and Build 16/32,
// base anchoring, red target line visibility, exit-numeral visibility, Build rules, fold-width fit.
import assert from 'node:assert/strict';
import * as L from '../logic.js';

let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('FAIL  ' + name + '\n      ' + e.message); } };

const VIEWS = { 'phone-portrait 390x844': [390, 844], 'phone-portrait 360x740': [360, 740], 'desktop 1280x720': [1280, 720], 'desktop 1920x1080': [1920, 1080], 'chromebook 1366x768': [1366, 768] };
const NUMERAL = { y: 10.2, z: -13.2, span: 4.6 };

function frame(W, H, count = 6) {
  const hud = L.hudLayout({ W, H, count });
  return { hud, cam: L.frameCamera({ W, H, hudFrac: hud.hudFrac }) };
}

console.log('number theory');
t('factor helpers', () => {
  assert.deepEqual(L.allFactors(12), [1, 2, 3, 4, 6, 12]);
  assert.deepEqual(L.properFactors(120).length, 14);
  assert.deepEqual(L.primeFactors(120), [2, 2, 2, 3, 5]);
  assert.ok(L.isPrime(13) && !L.isPrime(12) && !L.isPrime(1));
  assert.equal(L.allFactors(120).length, 16);        // 16 trinkets = the altar's capacity
});

console.log('framing');
for (const [vn, [W, H]] of Object.entries(VIEWS)) {
  for (const [label, n] of [['Room 12', 12], ['Room 13', 13], ['Room 120', 120], ['Build 16', 16], ['Build 32', 32]]) {
    t(`${vn} · ${label}: base anchored above HUD, tower + red line inside frame`, () => {
      const count = label.startsWith('Room') ? L.allFactors(n).length : L.expectedPrimes(n).length;
      const { hud, cam } = frame(W, H, count);
      const u = L.unitFor(n), Ht = n * u;
      assert.ok(Ht <= L.TOWER_FRAME + 1e-9, 'tower no taller than the framed height');
      const yBase = L.ndcY(cam, L.ANCHOR.y), yTop = L.ndcY(cam, L.ANCHOR.y + Ht);
      const hudTopNdc = -1 + 2 * hud.hudTop / H;
      assert.ok(yBase > hudTopNdc, `base (${yBase.toFixed(3)}) clears the HUD top (${hudTopNdc.toFixed(3)})`);
      assert.ok(Math.abs(yBase - cam.baseNdc) < 1e-9, 'base pinned at the same NDC y for every room (stays anchored)');
      assert.ok(yTop <= 0.95 && yTop > yBase, `tower top (${yTop.toFixed(3)}) inside the frame`);
      if (label.startsWith('Build')) {       // red target line sits at n*u above the base, in front of the tower
        const yLine = L.ndcY(cam, L.ANCHOR.y + n * u, L.ANCHOR.z + u * 0.9);
        assert.ok(yLine > yBase && yLine < 0.98, `laser line (${yLine.toFixed(3)}) visible`);
      }
      // the tower is centred horizontally
      assert.ok(Math.abs(L.ndcX(cam, 0)) < 1e-9);
      // trinkets/shelf are not clipped by the viewport
      assert.ok(hud.hudTop < H * 0.4, 'HUD leaves most of the screen to the room');
    });
  }
  t(`${vn}: exit numeral inside frustum`, () => {
    const { cam } = frame(W, H);
    const lo = L.ndcY(cam, NUMERAL.y - NUMERAL.span * 0.28, NUMERAL.z), hi = L.ndcY(cam, NUMERAL.y + NUMERAL.span * 0.28, NUMERAL.z);
    assert.ok(lo > -1 && hi < 1, `glyph band ${lo.toFixed(2)}..${hi.toFixed(2)}`);
    const half = Math.abs(L.ndcX(cam, NUMERAL.span * 0.45, NUMERAL.z));
    assert.ok(half < 1, 'glyph width fits');
  });
  t(`${vn}: Room 12 accordion (fold by 2 → 6 segments) fits after camera glides to its centre`, () => {
    const { cam } = frame(W, H);
    const n = 12, u = L.unitFor(n), count = 6;
    const halfView = (cam.V * cam.aspect) / 2;
    const spanW = count * u;
    assert.ok(spanW / 2 < halfView, `accordion half-width ${spanW / 2} < view half-width ${halfView.toFixed(2)}`);
  });
}

console.log('unit scale');
t('unitFor', () => {
  assert.equal(L.unitFor(1), 0.72);
  assert.equal(L.unitFor(11), 0.72);
  assert.ok(Math.abs(L.unitFor(12) * 12 - 8) < 1e-9);
  assert.ok(Math.abs(L.unitFor(120) * 120 - 8) < 1e-9);
  assert.ok(Math.abs(L.unitFor(144) * 144 - 8) < 1e-9);
});

console.log('altar capacity');
t('16 sorted trinkets fit on the 14.8-wide slab; HUD scale keeps them on screen', () => {
  for (const [W, H] of Object.values(VIEWS)) {
    const hud = L.hudLayout({ W, H, count: 16 });
    assert.ok(hud.tp * 16 <= W * 0.94 + 1e-6, `16 trinkets span ≤ 94% of ${W}px (tp=${hud.tp.toFixed(1)})`);
  }
});

console.log('Build rules');
t('buildOutcome', () => {
  assert.deepEqual(L.buildOutcome(0, 2, 16), { product: 2, overshoot: false, solved: false, kind: 'first' });
  assert.equal(L.buildOutcome(8, 2, 16).solved, true);
  assert.equal(L.buildOutcome(8, 3, 16).overshoot, true);
  assert.equal(L.buildOutcome(0, 17, 16).overshoot, true);
  assert.equal(L.buildOutcome(16, 2, 32).solved, true);
});
t('Build 16 = 2×2×2×2 and Build 32 = 2×2×2×2×2 solve through the stack', () => {
  for (const n of [16, 32]) {
    let prod = 0; const stack = [];
    for (const p of L.primeFactors(n)) { const o = L.buildOutcome(prod, p, n); assert.ok(!o.overshoot); prod = o.product; stack.push(p); }
    assert.equal(prod, n);
    assert.equal(stack.length, Math.log2(n));
  }
});
t('overshoot on Build 16: 8 then ×3 → copies collide; 8 then ×2 fits exactly', () => {
  assert.equal(L.collisionArm(8, 2, 16).collisionArm, -1);       // 1 copy, pivot 8, headroom 8 >= 8
  const hit = L.collisionArm(8, 3, 16);                          // copy 0 fits (pivot 8), copy 1 pivot 16 → headroom 0
  assert.equal(hit.collisionArm, 1);
  assert.ok(Math.abs(hit.angle - Math.PI / 2) < 1e-9);
  const hit2 = L.collisionArm(4, 5, 16);                          // pivots 4,8,12,16: copy 3 (pivot 16) collides
  assert.equal(hit2.collisionArm, 3);
});
t('first prime too tall pierces at cube index n', () => {
  assert.equal(L.firstPrimeHitIndex(17, 16), 16);
  assert.equal(L.firstPrimeHitIndex(13, 16), -1);
});
t('every overshoot in Build 32 has a collision arm (never silently fits)', () => {
  for (const prev of [2, 4, 8, 16]) for (const p of [2, 3, 5, 7]) {
    const o = L.buildOutcome(prev, p, 32);
    if (o.overshoot) assert.ok(L.collisionArm(prev, p, 32).collisionArm >= 0, `${prev}×${p}`);
    else assert.equal(L.collisionArm(prev, p, 32).collisionArm, -1, `${prev}×${p}`);
  }
});

console.log('rooms reachable (no lockouts)');
t('every room 1..144 has a valid factor + build setup', () => {
  for (let n = 1; n <= 144; n++) {
    assert.ok(L.unitFor(n) > 0);
    if (n > 1) assert.equal(L.primeFactors(n).reduce((a, b) => a * b, 1), n);
    assert.ok(L.allFactors(n).length <= 16, `room ${n} fits 16 altar slots`);
  }
});

console.log('progression: locked rooms');
t('Factor: only rooms 1-12 open at the start', () => {
  const done = new Set([1]);
  assert.equal(L.factorUnlockedMax(done), 12);
  assert.ok(L.isFactorUnlocked(12, done) && !L.isFactorUnlocked(13, done));
});
t('Factor: all of 1-12 done opens 13-24; the next block needs all of 13-24 (and 1-12)', () => {
  const done = new Set([1]);
  for (let i = 2; i <= 11; i++) done.add(i);
  assert.equal(L.factorUnlockedMax(done), 12, '11 of 12 is not enough');
  done.add(12);
  assert.equal(L.factorUnlockedMax(done), 24);
  for (let i = 13; i <= 23; i++) done.add(i);
  assert.equal(L.factorUnlockedMax(done), 24);
  done.add(24);
  assert.equal(L.factorUnlockedMax(done), 36);
  const gap = new Set([...done]); gap.delete(5);
  assert.equal(L.factorUnlockedMax(gap), 12, 'a hole in an earlier block re-locks later blocks');
  const all = new Set(); for (let i = 1; i <= 144; i++) all.add(i);
  assert.equal(L.factorUnlockedMax(all), 144);
});
t('Build: room n opens iff n = 1 or every prime factor is in the PrimeDex', () => {
  const dex = new Set();
  assert.ok(L.isBuildUnlocked(1, dex) && !L.isBuildUnlocked(2, dex) && !L.isBuildUnlocked(16, dex));
  dex.add(2);
  assert.ok(L.isBuildUnlocked(2, dex) && L.isBuildUnlocked(16, dex) && L.isBuildUnlocked(32, dex));
  assert.ok(!L.isBuildUnlocked(12, dex) && !L.isBuildUnlocked(3, dex));
  dex.add(3);
  assert.ok(L.isBuildUnlocked(12, dex) && L.isBuildUnlocked(36, dex) && !L.isBuildUnlocked(30, dex));
  dex.add(5);
  assert.ok(L.isBuildUnlocked(30, dex) && L.isBuildUnlocked(120, dex) && !L.isBuildUnlocked(7, dex));
});

console.log('no camera jump');
for (const [vn, [W, H]] of Object.entries(VIEWS)) {
  t(`${vn}: foldCamXFor stays 0 whenever the folded accordion fits 88% of the view, else pans minimally`, () => {
    const { cam } = frame(W, H);
    const visW = cam.V * cam.aspect;
    for (const n of [4, 6, 12, 24, 60, 120]) for (const d of L.properFactors(n)) {
      const u = L.unitFor(n), count = n / d;
      const x = L.foldCamXFor(count, u, visW);
      const minX = -((count - 1) * u) - u / 2, maxX = u / 2, half = 0.44 * visW;
      if (minX >= -half) assert.equal(x, 0, `${n}/${d} fits → no pan`);
      else {
        assert.ok(x < 0 && x >= (minX + maxX) / 2 - 1e-9, `${n}/${d}: pan ${x.toFixed(2)} is at most the centring pan`);
        if (maxX - minX < 2 * half) assert.ok(Math.abs((minX - x) + half) < 1e-9, 'pans only the overflow (left edge lands on the 88% window edge)');
      }
    }
  });
}
t('Room 12 fold by 2 on a landscape screen needs no pan at all', () => {
  const { cam } = frame(1280, 720);
  assert.equal(L.foldCamXFor(6, L.unitFor(12), cam.V * cam.aspect), 0);
});

console.log('karate-chop hinge swipe');
t('chopHinge: left→right across a hinge triggers; wrong direction / too slow / too steep / off the hinge do not', () => {
  const pins = [{ x: 200, y: 300, divisor: 4 }, { x: 200, y: 380, divisor: 6 }];
  assert.equal(L.chopHinge(170, 305, 235, 300, pins).divisor, 4);
  assert.equal(L.chopHinge(170, 372, 235, 388, pins).divisor, 6);
  assert.equal(L.chopHinge(235, 300, 170, 300, pins), null, 'right→left');
  assert.equal(L.chopHinge(185, 300, 210, 300, pins), null, 'dx must exceed 28px');
  assert.equal(L.chopHinge(170, 250, 235, 340, pins), null, 'dx > |dy| * 1.15');
  assert.equal(L.chopHinge(170, 330, 235, 330, [{ x: 200, y: 300, divisor: 4 }]).divisor, 4, '30px off the hinge is inside the band');
  assert.equal(L.chopHinge(170, 345, 235, 345, [{ x: 200, y: 300, divisor: 4 }]), null, '45px from the hinge is outside the ~36px band');
  assert.equal(L.chopHinge(100, 300, 160, 300, pins), null, 'swipe ends before reaching the hinge x');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
