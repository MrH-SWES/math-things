// node apps/games/tests/box.test.mjs
import assert from 'node:assert/strict';
import { Box, NUMBERS, makes, sum } from '../box-rules.js';
let n = 0;
const test = (name, fn) => (fn(), n++, console.log('ok  ', name));
test('what adds up', () => {
  assert(makes([1, 2, 6], 9) && makes([4], 4) && !makes([1, 2, 6], 5) && !makes([], 3) && !makes([2, 2], 3));
});
test('shut any open numbers that add up to the roll, and nothing else', () => {
  const g = new Box();
  assert.equal(g.press(3), null);
  g.rolled([5, 3]);
  assert.deepEqual(NUMBERS.filter((k) => g.can(k)), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(g.press(4), { down: 4 });
  assert(!g.can(5) && !g.can(2) && g.can(3) && g.can(1) && g.can(4)); // 4 left: 1 + 3, and 2 would need another 2
  g.press(1);
  assert.deepEqual(g.press(3).shut, [4, 1, 3]);
  assert(g.phase === 'roll' && String(g.open) === '2,5,6,7,8,9');
});
test('a pressed number can be let up again', () => {
  const g = new Box();
  g.rolled([6, 6]);
  g.press(9);
  assert.deepEqual(g.press(9), { up: 9 });
  assert.equal(g.left, 12);
});
test('one die only once 7, 8 and 9 are shut, and then it is a choice', () => {
  const g = new Box();
  assert(!g.mayUseOne && !g.rolled([4]));
  g.open = [1, 2, 3, 4, 5, 6];
  assert(g.mayUseOne && g.rolled([4]) && g.roll === 4);
  const h = new Box();
  h.open = [6];
  assert(h.rolled([5, 1]));
});
test('stuck: what is open is the score, and the lowest wins', () => {
  const g = new Box({ players: 3 });
  const turn = (open, dice) => ((g.open = open), g.rolled(dice), assert.equal(g.phase, 'stuck'), g.end());
  assert.equal(turn([1, 9], [2, 2]).score, 10);
  assert(g.now === 1 && g.open.length === 9);
  turn([2, 3], [3, 3]), turn([5], [1, 1]);
  assert(g.over && String(g.winner) === '1,2' && String(g.scores) === '10,5,5');
});
test('shut the box and you win on the spot; in the long game it scores nothing', () => {
  for (const rounds of [1, 5]) {
    const g = new Box({ players: 2, rounds });
    g.open = [2, 3], g.rolled([4, 1]), g.press(2), g.press(3);
    assert.equal(g.phase, 'stuck');
    assert(g.end().shut);
    rounds === 1 ? assert(g.over && String(g.winner) === '0') : assert(!g.over && g.scores[0] === 0);
  }
});
test('whole games at random', () => {
  let rolls = 0, shut = 0, total = 0, turns = 0;
  for (let t = 0; t < 400; t++) {
    const g = new Box({ players: 1 + (t % 6), rounds: t % 2 ? 5 : 1, first: t });
    while (!g.over) {
      if (g.phase === 'roll') { const d = () => 1 + Math.floor(Math.random() * 6); g.rolled(g.mayUseOne && sum(g.open) < 7 ? [d()] : [d(), d()]), rolls++; }
      else if (g.phase === 'shut') { const c = NUMBERS.filter((k) => g.can(k) && !g.down.includes(k)); assert(c.length); g.press(c.at(-1)); }
      else { const e = g.end(); turns++, (total += e.score), (shut += e.shut); }
    }
    if (g.rounds === 5) assert.equal(g.turns, 5 * g.players);
  }
  console.log(`     a turn is about ${(rolls / turns).toFixed(1)} rolls and leaves ${(total / turns).toFixed(1)}; the box was shut ${((100 * shut) / turns).toFixed(1)}% of the time`);
});
console.log(n, 'passed');
