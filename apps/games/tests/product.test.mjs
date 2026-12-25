// node apps/games/tests/product.test.mjs
import assert from 'node:assert/strict';
import { BOARD, FACTORS, Product, SIDE } from '../product-rules.js';
let n = 0;
const test = (name, fn) => (fn(), n++, console.log('ok  ', name));
test('the board is the one in the book', () => {
  assert.deepEqual(BOARD, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 16, 18, 20, 21, 24, 25, 27, 28, 30, 32, 35, 36, 40, 42, 45, 48, 49, 54, 56, 63, 64, 72, 81]);
  assert.equal(BOARD.length, SIDE * SIDE);
});
test('the first turn only puts a marker down, the second must put the other', () => {
  const g = new Product();
  assert.deepEqual(g.play(0, 6), { by: 0, product: null, at: null, took: false });
  assert.deepEqual(g.movable, [1]);
  assert.equal(g.play(0, 3), null);
  const r = g.play(1, 6);
  assert(r.product === 36 && r.by === 1 && r.took && g.cells[BOARD.indexOf(36)] === 1);
  assert.deepEqual(g.movable, [0, 1]);
});
test('a marker has to go somewhere else, and a square is only taken once', () => {
  const g = new Product();
  g.play(0, 2), g.play(1, 6);
  assert.equal(g.play(0, 2), null);
  g.play(0, 3), g.play(1, 4), g.play(0, 2);
  assert.equal(g.now, 1);
  g.play(0, 3); // 3 x 4 = 12 again
  assert(g.cells[BOARD.indexOf(12)] === 1 && g.now === 0);
  assert.deepEqual([g.moves, g.cells.filter((c) => c !== null).length], [6, 3]);
});
test('four in a row, every way', () => {
  for (const line of [[0, 1, 2, 3], [2, 8, 14, 20], [0, 7, 14, 21], [3, 8, 13, 18]]) {
    const g = new Product();
    g.play(0, 1), g.play(1, 1);
    g.cells.fill(null);
    line.slice(1).forEach((i) => (g.cells[i] = 0));
    const v = BOARD[line[0]];
    const a = FACTORS.find((f) => v % f === 0 && v / f < 10 && f !== 1) ?? 1;
    g.marks = [null, v / a], g.now = 0, g.moves = 9;
    const r = g.play(0, a);
    assert(r.won && g.over && g.winner === 0 && g.four.length === 4, String(line));
  }
});
test('whole games at random', () => {
  let len = 0, none = 0;
  for (let t = 0; t < 300; t++) {
    const g = new Product({ first: t % 2 });
    while (!g.over) {
      const m = g.movable[Math.floor(Math.random() * g.movable.length)], f = FACTORS.filter((x) => g.can(m, x));
      assert(g.play(m, f[Math.floor(Math.random() * f.length)]));
      assert(g.moves < 2000);
    }
    len += g.moves, (none += g.winner === null);
  }
  console.log('     turns in a random game, about', Math.round(len / 300), '· nobody won', none, 'of 300');
});
console.log(n, 'passed');
