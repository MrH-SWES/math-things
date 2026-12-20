// The Multiplication Machine's arithmetic, without a browser: every problem from 1 × 1 to 999 × 99.
//   node garden/tests/multiplication-model.mjs
import { strict as assert } from 'node:assert';
import { solve, written, partial, createProblem, act, extent } from '../multiplication-model.js';

let problems = 0;
const most = { W: 0, P: 0, A: 0 };
for (let a = 1; a <= 999; a++)
  for (let b = 1; b <= 99; b++) {
    const S = solve(a, b, (s) => {
      for (let p = 0; p < 6; p++) {
        most.W = Math.max(most.W, s.W[p]);
        most.P = Math.max(most.P, s.P[0][p], s.P[1][p]);
        most.A = Math.max(most.A, s.A[p]);
        assert.ok(s.W[p] >= 0 && s.A[p] >= 0);
      }
    });
    const w = written(S);
    assert.equal(w.rows[0], String(S.db[0] === 0 ? 0 : partial(S, 0)), `${a} × ${b}: first row`);
    if (S.Tb === 1) assert.equal(w.rows[1], String(partial(S, 1)), `${a} × ${b}: second row`);
    assert.equal(w.answer, String(a * b), `${a} × ${b}`);
    // every piece ends up in the answer: the answer's pieces are its digits
    const pieces = S.Tb === 1 ? S.A : S.P[0];
    assert.equal(pieces.reduce((s, n, p) => s + n * 10 ** p, 0), a * b, `${a} × ${b}: pieces`);
    problems++;
  }
assert.equal(problems, 999 * 99);
// A bin holds at most 81 raw pieces and 8 carried; shelves hold a digit; the answer a column sum
assert.deepEqual(most, { W: 89, P: 9, A: 19 });

// Moves out of turn are refused and change nothing
const S = createProblem(134, 26);
assert.deepEqual(S.due, { act: 'cell', r: 0, j: 0, q: 0 });
for (const m of [{ act: 'cell', r: 0, j: 1 }, { act: 'puck', q: 0 }, { act: 'lane', q: 0 }]) assert.equal(act(S, m).ok, false);
let r = act(S, { act: 'cell', r: 0, j: 0 });
assert.ok(r.ok);
assert.deepEqual(r.events.map((e) => e.type), ['harvest', 'tooMany']);
assert.equal(S.W[0], 24);
act(S, { act: 'puck', q: 0 });
r = act(S, { act: 'puck', q: 0 });
assert.deepEqual(r.events.map((e) => e.type), ['fuse', 'settle', 'carry']);
assert.deepEqual([S.P[0][0], S.W[1], S.rec.carry[0][1]], [4, 2, 2]);

// The room's piece layout: ten of a place in a deck are the next place's shape
assert.deepEqual(extent(0, 10), { w: 1, h: 10, z: 1 }); // ten ones: a rod
assert.deepEqual(extent(1, 10), { w: 10, h: 10, z: 1 }); // ten rods side by side
assert.deepEqual(extent(2, 10), { w: 10, h: 10, z: 10 }); // ten standing flats: the cube
assert.deepEqual(extent(3, 10), { w: 10, h: 10, z: 100 }); // ten thousand cubes stacked: the ten-thousand
assert.deepEqual(extent(3, 89, 3), { w: 33, h: 33, z: 100 }); // the biggest bin, three decks across
console.log(`ok ${problems} problems`);
