// node apps/games/tests/alike.test.mjs
import assert from 'node:assert/strict';
import { Alike, LINES, SQUARES, common, trait } from '../alike-rules.js';
let n = 0;
const test = (name, fn) => (fn(), n++, console.log('ok  ', name));
test('ten rows, nine squares, sixteen different pieces', () => {
  assert(LINES.length === 10 && SQUARES.length === 9 && new Set(LINES.map((l) => [...l].sort().join())).size === 10);
  assert.equal(new Set([...Array(16).keys()].map((p) => [0, 1, 2, 3].map((t) => trait(p, t)).join())).size, 16);
  assert.deepEqual(common([1, 3, 5, 7]), [[0, 1], [3, 0]]);
  assert.deepEqual(common([0, 15, 1, 2]), []);
  assert.deepEqual(common([0, 1, 2, null]), []);
});
test('the other one chooses what you place', () => {
  const g = new Alike();
  assert(!g.place(0) && g.give(5) && g.now === 1 && !g.give(6) && g.place(0) && g.now === 1 && !g.give(5) && g.give(6) && g.now === 0);
});
// 1 3 5 7 are all wood: put three down and hand over the last
const ready = () => { const g = new Alike(); for (const [p, c] of [[1, 0], [3, 1], [5, 2], [7, 3]]) g.give(p), g.place(c); return g; };
test('say so after placing and you win', () => {
  const g = ready();
  assert(!g.over && g.phase === 'give');
  const by = g.now;
  assert(g.call().length === 1 && g.over && g.winner === by);
});
test('miss it and the other may say so on being handed a piece', () => {
  const g = ready(), by = g.now;
  g.give(0);
  assert(g.call() && g.winner === 1 - by);
});
test('if neither does, it no longer counts', () => {
  const g = ready();
  g.give(0), g.place(15);
  assert.equal(g.call(), null);
  assert(!g.over);
  g.give(2);
  assert.equal(g.call(), null);
});
test('a wrong call changes nothing', () => {
  const g = new Alike();
  assert.equal(g.call(), null);
  g.give(3), g.place(2);
  assert(g.call() === null && g.phase === 'give' && !g.over);
});
test('squares only when asked for', () => {
  for (const squares of [false, true]) {
    const g = new Alike({ squares });
    for (const [p, c] of [[1, 5], [3, 6], [5, 9], [7, 10]]) g.give(p), g.place(c);
    assert.equal(!!g.call(), squares);
  }
});
test('whole games at random', () => {
  let won = 0;
  for (let t = 0; t < 400; t++) {
    const g = new Alike({ first: t % 2, squares: t % 4 > 1 });
    while (!g.over) {
      if (g.rows.length && Math.random() < 0.7) { g.call(); break; }
      if (!g.stock.length && g.phase === 'give') { assert(g.call()); break; }
      if (g.phase === 'give') assert(g.give(g.stock[Math.floor(Math.random() * g.stock.length)]));
      else { const e = g.cells.map((c, i) => (c === null ? i : -1)).filter((i) => i >= 0); assert(g.place(e[Math.floor(Math.random() * e.length)])); }
    }
    won += g.winner !== null;
    assert(new Set(g.cells.filter((c) => c !== null)).size === g.cells.filter((c) => c !== null).length);
  }
  console.log('     somebody won', won, 'of 400 random games');
});
console.log(n, 'passed');
