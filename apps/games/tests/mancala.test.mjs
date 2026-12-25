// node apps/games/tests/mancala.test.mjs
import assert from 'node:assert/strict';
import { Mancala, STORE, across, owner } from '../mancala-rules.js';
let n = 0;
const test = (name, fn) => (fn(), n++, console.log('ok  ', name));
const set = (cells, now = 0) => Object.assign(new Mancala(), { cells: [...cells], now });
const total = (g) => g.cells.reduce((a, b) => a + b, 0);
test('four in every pit, none in the stores', () => assert.deepEqual(new Mancala().cells, [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]));
test('one in each pit after it, your store too', () => {
  const g = new Mancala(), r = g.play(3);
  assert.deepEqual(r.path, [4, 5, 6, 7]);
  assert.deepEqual(g.cells, [4, 4, 4, 0, 5, 5, 1, 5, 4, 4, 4, 4, 4, 0]);
  assert.equal(g.now, 1);
  assert(!g.can(0) && g.can(7) && !g.can(13));
});
test('last one in your store: again', () => {
  const g = new Mancala(), r = g.play(2);
  assert(r.again && g.now === 0 && g.cells[6] === 1);
});
test('never the other store', () => {
  const g = set([0, 0, 0, 0, 0, 9, 0, 1, 1, 1, 1, 1, 1, 0]);
  assert.deepEqual(g.play(5).path, [6, 7, 8, 9, 10, 11, 12, 0, 1]);
  assert.equal(g.cells[13], 0);
  const h = set([1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 8, 0], 1);
  assert.deepEqual(h.play(12).path, [13, 0, 1, 2, 3, 4, 5, 7]);
});
test('last one in your own empty pit takes it and what is across', () => {
  const g = set([1, 0, 3, 0, 0, 0, 0, 2, 0, 0, 0, 5, 0, 0]);
  const r = g.play(0);
  assert.deepEqual(r.took, { pit: 1, across: 11, n: 6 });
  assert(g.cells[6] === 6 && g.cells[1] === 0 && g.cells[11] === 0 && g.now === 1);
  const none = set([1, 0, 3, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0]);
  assert.equal(none.play(0).took, null); // nothing across: it stays
  assert.equal(none.cells[1], 1);
  const theirs = set([0, 0, 0, 0, 0, 3, 0, 1, 0, 1, 0, 0, 0, 0]);
  assert.equal(theirs.play(5).took, null); // their side doesn't count
});
test('all the way round, into the pit it came from', () => {
  const g = set([13, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]);
  const r = g.play(0);
  assert(r.path.at(-1) === 0 && r.took?.n === 3);
});
test('one side empty: the rest go to whoever they belong to', () => {
  const g = set([0, 0, 0, 0, 0, 1, 20, 2, 0, 3, 0, 0, 0, 22]);
  const r = g.play(5);
  assert(!r.again && g.over && g.winner === 1);
  assert.deepEqual(r.swept, [{ pit: 7, n: 2 }, { pit: 9, n: 3 }]);
  assert(g.cells[6] === 21 && g.cells[13] === 27);
});
test('whole games at random: no stone is ever lost', () => {
  let moves = 0;
  for (let t = 0; t < 500; t++) {
    const g = new Mancala({ first: t % 2 });
    while (!g.over) {
      const o = g.open;
      assert(o.length);
      const r = g.play(o[Math.floor(Math.random() * o.length)]);
      assert(total(g) === 48 && r.path.length && !r.path.includes(STORE[1 - r.by]));
      if (r.took) assert(owner(r.took.pit) === r.by && across(r.took.pit) === r.took.across);
    }
    assert(g.cells[6] + g.cells[13] === 48);
    moves += g.moves;
  }
  console.log('     moves in a random game, about', Math.round(moves / 500));
});
console.log(n, 'passed');
