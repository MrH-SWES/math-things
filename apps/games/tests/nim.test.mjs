// node apps/games/tests/nim.test.mjs
import assert from 'node:assert/strict';
import { LAYOUTS, MOST, Nim } from '../nim-rules.js';
let n = 0;
const test = (name, fn) => (fn(), n++, console.log('ok  ', name));
test('any number, all from one row', () => {
  const g = new Nim();
  assert.deepEqual(g.counts, [3, 4, 5]);
  assert(!g.take(0, []) && !g.take(0, [3]) && !g.take(3, [0]));
  assert.deepEqual(g.take(2, [0, 4, 4]), { by: 0, row: 2, n: 2 });
  assert(!g.take(2, [0]) && g.now === 1 && String(g.counts) === '3,4,3');
});
test('the last stone wins, or loses', () => {
  for (const lastWins of [true, false]) {
    const g = new Nim({ rows: [1, 2], lastWins });
    g.take(1, [0, 1]), g.take(0, [0]);
    assert(g.over && g.winner === (lastWins ? 1 : 0) && !g.take(0, [0]));
  }
});
test('rows can be changed until the first turn', () => {
  const g = new Nim();
  assert(g.set(0, 7) && !g.set(0, 8) && !g.set(0, 0) && String(g.counts) === '7,4,5');
  g.take(1, [0]);
  assert(!g.set(0, 2));
});
test('every layout fits', () => LAYOUTS.forEach((l) => assert(l.length <= 4 && l.every((k) => k >= 1 && k <= MOST))));
test('playing to even the rows out wins, both ways, against anybody', () => {
  let won = 0, games = 0;
  for (let t = 0; t < 400; t++) {
    const lastWins = t % 2 === 0, g = new Nim({ rows: LAYOUTS[t % 3], lastWins, first: 0 });
    const x = (c) => c.reduce((a, b) => a ^ b, 0);
    const good = (c) => (lastWins ? x(c) === 0 : c.some((v) => v > 1) ? x(c) === 0 : x(c) === 1);
    if (good(g.counts)) continue; // the second player would win this one
    games++;
    while (!g.over) {
      const moves = g.counts.flatMap((v, r) => Array.from({ length: v }, (_, k) => [r, k + 1]));
      let m = moves[Math.floor(Math.random() * moves.length)];
      if (g.now === 0) m = moves.find(([r, k]) => good(g.counts.map((v, i) => (i === r ? v - k : v)))) ?? assert.fail('no good move');
      g.take(m[0], g.rows[m[0]].map((v, i) => (v ? i : -1)).filter((i) => i >= 0).slice(-m[1]));
    }
    won += g.winner === 0;
  }
  assert.equal(won, games);
});
console.log(n, 'passed');
