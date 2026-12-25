// node apps/games/tests/go.test.mjs
import assert from 'node:assert/strict';
import { Go, SIZE } from '../go-rules.js';
let n = 0;
const test = (name, fn) => (fn(), n++, console.log('ok  ', name));
const at = (x, y) => y * SIZE + x;
// a board from a picture: a and b are stones, a dot is empty, from the top row down
function board(rows, o = {}) {
  const g = new Go({ goal: null, ...o });
  rows.forEach((r, i) => [...r].forEach((c, x) => (g.cells[at(x, i)] = { a: 0, b: 1 }[c] ?? null)));
  g.seen = new Set([g.key()]);
  return g;
}
test('beside: corners have two, edges three, the rest four', () => {
  const g = new Go();
  const count = {};
  for (let i = 0; i < 81; i++) {
    const b = g.beside(i), x = i % 9, y = Math.floor(i / 9);
    const want = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].filter(([p, q]) => p >= 0 && q >= 0 && p < 9 && q < 9).map(([p, q]) => at(p, q));
    assert.deepEqual([...b].sort((p, q) => p - q), want.sort((p, q) => p - q));
    count[b.length] = (count[b.length] ?? 0) + 1;
  }
  assert.deepEqual(count, { 2: 4, 3: 28, 4: 49 });
});
test('the first stone taken wins', () => {
  const g = new Go();
  for (const [x, y] of [[4, 4], [3, 4], [0, 0], [5, 4], [0, 8], [4, 3], [8, 8]]) assert(g.play(at(x, y)));
  assert.deepEqual(g.danger.sort(), [at(4, 4)]);
  const r = g.play(at(4, 5));
  assert.deepEqual(r.taken, [at(4, 4)]);
  assert(g.over && g.winner === 1);
  assert.equal(g.cells[at(4, 4)], null);
  assert.equal(g.play(at(1, 1)), null);
});
test('groups breathe together, and go together', () => {
  const g = board(['ab.......', 'ab.......', '.........'], { goal: 5, first: 1 });
  assert.equal(g.group(0).open.size, 1);
  const r = g.play(at(0, 2));
  assert.equal(r.taken.length, 2);
  assert(!g.over && g.taken[1] === 2);
});
test('no stone may smother its own', () => {
  const g = board(['.b.......', 'b........']);
  assert.equal(g.look(0).no, 'breath');
  assert.equal(g.play(0), null);
  assert.equal(g.now, 0);
});
test('unless it takes something', () => {
  const g = board(['.ba......', 'ba.......', 'a........']);
  const r = g.play(0);
  assert.deepEqual(r.taken.sort((a, b) => a - b), [1, 9]);
});
test('ko: the same board can not come back at once', () => {
  const g = board(['.ab......', 'a.ab.....', '.ab......'].map((r) => r), { first: 1 });
  g.cells[at(1, 1)] = null;
  g.cells = g.cells.map((c) => c);
  // b takes the a at (2,1) by playing (1,1)
  g.seen = new Set([g.key()]);
  const r = g.play(at(1, 1));
  assert.deepEqual(r.taken, [at(2, 1)]);
  assert.equal(g.look(at(2, 1)).no, 'before');
  assert(g.play(at(8, 8)) && g.play(at(8, 0)));
  assert(!g.look(at(2, 1)).no); // something else changed, so now it can
});
test('two passes end it: your stones and the crossings only you reach', () => {
  const g = board(['...ab....', '...ab....', '...ab....', '...ab....', '...ab....', '...ab....', '...ab....', '...ab....', '...ab....']);
  assert.deepEqual(g.score().points, [36, 45]);
  assert(g.pass() && !g.over && g.pass() && g.over);
  assert.equal(g.winner, 1);
  const e = new Go({ goal: null });
  assert.deepEqual(e.score().points, [0, 0]);
  e.pass(), e.pass();
  assert(e.over && e.winner === null);
  assert.equal(new Go().pass(), false);
});
test('whole games at random end, and nothing without a breath is ever left standing', () => {
  let moves = 0;
  for (let t = 0; t < 60; t++) {
    const goal = [1, 5, null][t % 3], g = new Go({ goal, first: t % 2 });
    let k = 0;
    while (!g.over) {
      const list = g.open.filter((i) => goal || g.beside(i).some((b) => g.cells[b] !== g.now) || Math.random() < 0.1);
      if (!goal && (!list.length || k > 160)) g.pass();
      else assert(g.play((list.length ? list : g.open)[Math.floor(Math.random() * (list.length || 1))]) !== null);
      for (let i = 0; i < 81; i += 7) if (g.cells[i] !== null) assert(g.group(i).open.size > 0);
      if (++k > 2000) assert.fail('no end');
    }
    if (goal) assert(g.taken[g.winner] >= goal || !g.open.length);
    moves += k;
  }
  console.log('     moves in a random game, about', Math.round(moves / 60));
});
console.log(n, 'passed');
