// The ten-sided die: a true shape, fair, and it lands flat.   node apps/games/tests/ten.test.mjs
import { assert, check, done, seeded } from './kit.mjs';
const { Vector3, Quaternion } = await import('three');
const { tenShape } = await import('../ten.js');
const D = await import('../dice-physics.js');
const r = 0.72,
  S = tenShape(r);
await check('ten flat sides, each straight across from another, adding up to 11', () => {
  S.kites.forEach((k, i) => k.forEach((p) => assert.ok(Math.abs(p.dot(S.sides[i]) - S.rest) < 1e-9, 'side ' + i + ' is flat')));
  S.sides.forEach((n, i) => {
    assert.ok(n.dot(S.sides[(i + 5) % 10]) < -0.999999);
    assert.equal(S.numbers[i] + S.numbers[(i + 5) % 10], 11);
  });
  for (const p of S.points) for (const n of S.sides) assert.ok(p.dot(n) <= S.rest + 1e-9);
});
await check('ten ways round that look the same, and between them any side goes to any other', () => {
  const near = (p) => S.points.some((x) => x.distanceTo(p) < 1e-6);
  for (const q of S.same) for (const p of S.points) assert.ok(near(p.clone().applyQuaternion(q)));
  const to = new Set(S.same.map((q) => D.sideUp(q.clone().invert(), S.sides.map((n) => n)).side + ':' + S.sides.findIndex((n) => n.distanceTo(S.sides[0].clone().applyQuaternion(q)) < 1e-6)));
  assert.equal(new Set([...to].map((x) => x.split(':')[1])).size, 10);
});
await check('thrown in the tray they stay in, lie flat, apart, and are fair', () => {
  const rand = seeded(12),
    walls = { x0: -2.2, x1: 2.2, y0: -1.15, y1: 1.15 },
    n = Array(11).fill(0);
  let good = 0, ms = 0, worst = 0, all = 0;
  const N = 420;
  for (let k = 0; k < N; k++) {
    const t = D.throwDice([0, 1].map((i) => ({
      p: new Vector3(-0.8 + i * 1.5, 0.1 * i, 2 + i * 0.3),
      q: new Quaternion(rand() - 0.5, rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiply(S.same[Math.floor(rand() * 10)]),
      v: new Vector3((rand() - 0.5) * 24, (rand() - 0.5) * 14, -2),
      w: new Vector3((rand() - 0.5) * 24, (rand() - 0.5) * 24, (rand() - 0.5) * 14),
    })), { size: r * 1.7, walls, shape: S });
    if (!t.good) continue;
    good++, (ms += t.ms), (worst = Math.max(worst, t.ms));
    for (const f of t.frames) for (const [x, y, z] of f) assert.ok(x > walls.x0 && x < walls.x1 && y > walls.y0 && y < walls.y1 && z > 0.2);
    for (const e of t.rest) assert.ok(D.sideUp(e.q, S.sides).flat > 0.99999), n[S.numbers[D.sideUp(e.q, S.sides).side]]++, all++;
  }
  assert.ok(good > N * 0.75, good + ' of ' + N);
  const chi = n.slice(1).reduce((a, c) => a + (c - all / 10) ** 2 / (all / 10), 0);
  assert.ok(chi < 21.7, 'chi squared ' + chi);
  return `${good} of ${N} good first time, ${(ms / good / 1000).toFixed(2)} s on average, ${(worst / 1000).toFixed(2)} s at most, ${n.slice(1).join(' ')}`;
});
done();
