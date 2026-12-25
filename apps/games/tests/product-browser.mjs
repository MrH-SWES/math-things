// The Product Game by real taps and slides.   node apps/games/tests/product-browser.mjs [phone|side|tablet|laptop|board]
import { play } from './play.mjs';
const { BOARD, FACTORS, Product } = await import('../product-rules.js');
const P = await play('product', { size: process.argv[2] ?? 'phone' }), { ok, tap, drag, ready, click } = P;
const agree = (s, g) => {
  ok('the tiles show who has what', s.seen.every((c, i) => c === (s.cells[i] === null ? '#ffffff' : ['#dc143c', '#4169e1'][s.cells[i]])), s);
  if (g) ok('it plays by the rules', String(s.cells) === String(g.cells) && String(s.marks) === String(g.marks) && s.now === g.now && s.over === g.over, [s, g]);
};
const lane = ['a', 'b'];
let s = await ready();
ok('nothing taken, both markers waiting', s.cells.every((c) => c === null) && String(s.marks) === ',' && s.now === 0, s);
await tap('n4');
s = await ready();
ok('the first tap on a number puts a marker there and takes nothing', s.marks[0] === 4 && s.moves === 1 && s.now === 1 && s.cells.every((c) => c === null), s);
await drag('marker0', 'a7');
s = await ready();
ok('the first marker has to stay for the second turn', s.marks[0] === 4 && s.moves === 1, s);
await drag('marker1', 'b7');
s = await ready();
ok('slide the other one: the product goes down in their color', s.marks[1] === 7 && s.cells[BOARD.indexOf(28)] === 1 && s.now === 0, s);
agree(s);
await tap('n9');
s = await ready();
ok('a number alone does not say which marker', s.moves === 2, s);
await tap('marker1');
s = await ready();
ok('tap a marker to choose it', s.chosen === 1, s);
await tap('n9');
s = await ready();
ok('then a number', s.marks[1] === 9 && s.cells[BOARD.indexOf(36)] === 0 && s.chosen === null, s);
await tap('a9');
s = await ready();
ok('both on the same number is allowed', String(s.marks) === '9,9' && s.cells[BOARD.indexOf(81)] === 1, s);
await drag('marker0', 'a2', 'a9');
s = await ready();
ok('slide away and back: nothing was played', s.moves === 4 && s.now === 0, s);
await drag('marker0', 'a6', { x: 4, y: 40 });
s = await ready();
ok('let go far away: nothing was played', s.moves === 4 && s.marks[0] === 9, s);
await tap('a4');
s = await ready();
ok('a product that is gone spends the turn', s.moves === 5 && s.now === 1 && s.cells.filter((c) => c !== null).length === 3, s);
await click('#again');
s = await ready();
ok('a new game', s.moves === 0 && s.now === 1 && s.cells.every((c) => c === null), s);
// whole games, by somebody who looks for four
for (let round = 0; round < 2; round++) {
  const g = new Product({ first: s.now });
  let n = 0;
  while (!g.over && n++ < 120) {
    const all = g.movable.flatMap((m) => FACTORS.filter((f) => g.can(m, f)).map((f) => [m, f]));
    const worth = ([m, f]) => { const c = Object.assign(new Product(), structuredClone({ ...g })); const r = c.play(m, f); return r.won ? 9 : r.took ? 1 + Math.random() : Math.random() * 0.5; };
    const [m, f] = all.map((x) => [worth(x), x]).sort((a, b) => b[0] - a[0])[0][1];
    g.play(m, f);
    n % 3 ? await tap(lane[m] + f) : await drag('marker' + m, lane[m] + f);
    s = await ready();
    agree(s, g);
    if (String(s.cells) !== String(g.cells)) break;
  }
  ok('four in a row wins', s.over && s.winner === g.winner && (s.winner === null || (s.crown[s.winner] && s.rings >= 4)) && s.button === 'again', s);
  await tap('button', 400);
  s = await ready();
  ok('play again', !s.over && !s.moves && !s.rings, s);
}
await P.end();
