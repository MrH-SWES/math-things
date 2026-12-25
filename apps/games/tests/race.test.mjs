// Prime Race with no browser: the rules, whole games, and the owl.
//   node apps/games/tests/race.test.mjs
import { assert, check, done, seeded } from './kit.mjs';
const { GOAL, LEVELS, Race, isPrime, owlMove, turnsFrom, ways } = await import('../race-rules.js');
const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59];
const did = { '+': (a, b) => a + b, '−': (a, b) => a - b, '×': (a, b) => a * b, '÷': (a, b) => a / b };

await check('the lit steps are the primes', () => {
  assert.deepEqual([...new Race().lit], PRIMES);
  assert.deepEqual([...Array(GOAL + 1).keys()].filter(isPrime), PRIMES);
  assert.ok(!isPrime(1));
});
await check('every way a die offers is true, whole, and on the stairs', () => {
  for (let n = 1; n < GOAL; n++)
    for (let d = 1; d <= 6; d++) {
      const w = ways(n, d);
      assert.ok(w.length, `stuck on ${n} with ${d}`);
      assert.equal(new Set(w.map((x) => x.to)).size, w.length);
      for (const { to, op, die } of w) {
        assert.equal(did[op](n, die), to);
        assert.ok(Number.isInteger(to) && to >= 1 && to <= GOAL && to !== n);
      }
    }
  assert.deepEqual(ways(12, 4).map((w) => w.op + w.to), ['×48', '÷3', '+16', '−8']);
  assert.deepEqual(ways(2, 2).map((w) => w.op + w.to), ['×4', '÷1']);
});
const at = (list, now = 0) => Object.assign(new Race({ players: list.length }), { at: [...list], now });
await check('a prime gives one more roll, once', () => {
  let g = at([10, 1]);
  g.set(1, 2);
  g.move(11);
  let m = g.move(13);
  assert.ok(m.done && m.again && g.now === 0 && !g.lit.has(13));
  assert.ok(g.lit.has(11), 'only the one you finish on');
  g = Object.assign(at([10, 1]), { lit: new Set([11]) });
  g.set(1, 2);
  g.move(11);
  m = g.move(13);
  assert.ok(m.done && !m.again && g.now === 1);
});
await check('knocked down a flight, unless on a prime or the start', () => {
  let g = at([20, 24]);
  g.set(4, 1);
  assert.deepEqual(g.move(24).bumped, [{ who: 1, from: 24, to: 14 }]);
  assert.equal(g.at[1], 14);
  g = at([20, 23]);
  g.set(3, 1);
  assert.deepEqual(g.move(23).bumped, []);
  g = at([4, 8, 6]);
  g.set(4, 2);
  assert.deepEqual(g.move(8).bumped, [{ who: 1, from: 8, to: 1 }]);
  g = at([20, 24, 14]); // somebody is on 14 already
  g.set(4, 1);
  assert.deepEqual(g.move(24).bumped, [{ who: 1, from: 24, to: 4 }]);
  g = at([2, 1]);
  g.set(1, 6);
  assert.deepEqual(g.move(1).bumped, []);
});
await check('exactly sixty wins, at once', () => {
  const g = at([30, 5]);
  g.set(2, 3);
  const m = g.move(60);
  assert.ok(m.won && g.over && g.winner === 0 && !g.options().length);
  assert.equal(g.set(1, 1), false);
  const h = at([57, 5]);
  h.set(5, 4);
  assert.ok(!h.options().some((o) => o.to > 60));
});
const roll = (random) => 1 + Math.floor(random() * 6);
function whole(levels, random, first = 0) {
  const g = new Race({ players: levels.length, first });
  while (!g.over) {
    g.set(roll(random), roll(random));
    while (g.dice && !g.over) assert.ok(g.move(owlMove(g, levels[g.now], random)));
  }
  return g;
}
await check('games are quick, and nobody is ever stuck', () => {
  const random = seeded(7);
  for (const [levels, half, most] of [[[0, 0], 12, 24], [[0, 0, 0, 0], 17, 34], [[1], 9, 18]]) {
    const rolls = [...Array(600).keys()].map((k) => whole(levels, random, k % levels.length).rolls.reduce((a, b) => a + b)).sort((a, b) => a - b);
    console.log(`      ${levels.length} playing: half are over in ${rolls[300]} rolls, nine in ten in ${rolls[540]}`);
    assert.ok(rolls[300] <= half && rolls[540] <= most);
  }
});
await check('each owl beats the one below', () => {
  const random = seeded(12);
  const out = [];
  for (let level = 1; level < LEVELS.length; level++) {
    let won = 0;
    for (let k = 0; k < 1500; k++) won += whole([level - 1, level], random, k % 2).winner;
    out.push(`${level}: ${((won / 1500) * 100).toFixed(0)}%`);
    assert.ok(won > 1500 * 0.5, out.at(-1));
  }
  console.log('      ' + out.join(', '));
  const t = turnsFrom();
  assert.ok(t[60] === 0 && t[55] < t[41] && t.slice(1, 60).every((v) => v > 1 && v < 6));
});
done();
