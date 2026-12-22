// Algebra Tiles, with no browser: setting out, turning over, zero pairs, the equation mat and the record.
//   node garden/tests/algebra-tiles.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { sideText, KINDS, U, X } = await module('algebra-tiles');

await check('algebra tiles: an Upper Garden floor tool, zero at the mat corner, x not a whole number of units', async () => {
  const e = catalogued('algebra-tiles', 'Algebra Tiles', 'Tiles and lines', 'zero');
  assert.ok(e.upper, 'Upper Garden only');
  const t = await load('algebra-tiles');
  near(t.api.zero().length(), 0, 1e-9, '0');
  assert.equal(U, 0.5);
  assert.ok(X % 1 !== 0);
  assert.deepEqual(KINDS.map((k) => [k.w, k.d]), [[1, 1], [1, X], [X, X]]);
  const pick = (k, neg) => ({ kind: k, neg });
  assert.equal(sideText([pick(2, false), pick(1, true), pick(1, true), pick(0, false), pick(0, false), pick(0, false), pick(0, true)]), 'x² − 2x + 3 − 1');
  assert.equal(sideText([]), '0');
  assert.equal(sideText([pick(1, true)]), '−x');
});
await check('tap a well and its tile comes out onto the mat; tap a tile and it turns over', async () => {
  const t = await load('algebra-tiles');
  t.tap('well0');
  t.tap('well0');
  t.tap('well1');
  t.tap('well2');
  t.settle();
  assert.equal(t.save().text, 'x² + x + 2');
  assert.ok(t.save().tiles.every((o) => o.y > 0), 'all on the mat');
  t.tap('t3');
  t.settle();
  assert.equal(t.save().text, 'x² − x + 2');
  t.key(' ');
  assert.equal(t.save().text, 'x² + x + 2', 'Space turns the chosen tile back');
});
await check('a tile laid on its opposite makes a zero pair, and both leave; one laid on a twin just rests on it', async () => {
  const t = await load('algebra-tiles');
  t.tap('well0');
  t.tap('well0');
  t.tap('well0');
  t.settle();
  t.tap('t2');
  t.settle();
  assert.equal(t.save().text, '2 − 1');
  t.drag('t2', 't1');
  t.settle();
  assert.equal(t.save().text, '1');
  assert.equal(t.save().tiles.length, 1);
  t.tap('well0');
  t.settle();
  t.drag('t4', 't3');
  t.settle();
  assert.equal(t.save().text, '2', 'two positives stack');
  assert.ok(t.api.targets().t4.z > t.api.targets().t3.z, 'resting on top');
});
await check('pull a tile out of a well, or back into the wells', async () => {
  const t = await load('algebra-tiles');
  t.drag('well2', 'left');
  t.settle();
  assert.equal(t.save().text, 'x²');
  t.drag('t1', 'well1');
  t.settle();
  assert.equal(t.save().text, '0');
});
await check('the equation mat reads the two sides as an equation', async () => {
  const t = await load('algebra-tiles');
  t.press('matBtn');
  t.press('recordBtn');
  t.drag('well1', 'left');
  t.drag('well0', 'left');
  t.drag('well0', 'right');
  t.drag('well0', 'right');
  t.drag('well0', 'right');
  t.settle();
  assert.equal(t.save().text, 'x + 1 = 3');
  t.press('clearBtn');
  t.settle();
  assert.equal(t.save().text, '0 = 0');
  t.key('x');
  t.key('Delete');
  assert.equal(t.save().text, '0 = 0');
});
done();
