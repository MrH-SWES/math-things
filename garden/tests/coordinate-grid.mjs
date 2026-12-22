// Coordinate Grid, with no browser: points, pairs, the join, the sizes.
//   node garden/tests/coordinate-grid.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { pair } = await module('coordinate-grid');

await check('coordinate grid: a floor tool in Number lines, zero at the origin', async () => {
  catalogued('coordinate-grid', 'Coordinate Grid', 'Number lines', 'zero');
  const t = await load('coordinate-grid');
  near(t.api.zero().length(), 0, 1e-9, 'origin');
  near(t.tg('c10_0').x, 10, 1e-9, 'a metre to 10');
  assert.equal(pair({ x: -3, y: 4 }), '(−3, 4)');
});
await check('tap a crossing for a point; tap it again to take it off; drag it to move it', async () => {
  const t = await load('coordinate-grid');
  t.tap('c3_4');
  assert.deepEqual(t.save().points, [[3, 4]]);
  assert.deepEqual(t.save().active, [3, 4]);
  t.drag('c3_4', 'c6_2');
  assert.deepEqual(t.save().points, [[6, 2]]);
  t.tap('c6_2');
  assert.deepEqual(t.save().points, []);
});
await check('the eye, the join, the bigger grid, four quadrants; a grid cannot shrink out from under a point', async () => {
  const t = await load('coordinate-grid');
  t.tap('c1_1');
  t.tap('c4_7');
  t.press('recordBtn');
  t.press('joinBtn');
  assert.equal(t.save().record && t.save().join, true);
  t.press('sizeBtn');
  assert.equal(t.save().N, 20);
  t.tap('c15_12');
  t.press('sizeBtn');
  assert.equal(t.save().N, 20, 'refused: (15, 12) would fall off');
  t.press('quadBtn');
  assert.equal(t.save().LO, 0, 'refused too');
  t.tap('c15_12');
  t.press('sizeBtn');
  t.press('quadBtn');
  assert.deepEqual([t.save().LO, t.save().N], [-10, 10]);
  t.tap('c-3_-5');
  assert.deepEqual(t.save().points.at(-1), [-3, -5]);
  t.press('quadBtn');
  assert.equal(t.save().LO, -10, 'refused: a negative point');
  t.press('clearBtn');
  assert.equal(t.save().points.length, 0);
});
await check('keys: arrows move the ring, Space sets and takes off', async () => {
  const t = await load('coordinate-grid');
  t.key('ArrowRight');
  t.key('ArrowRight');
  t.key('ArrowUp');
  t.key(' ');
  assert.deepEqual(t.save().points, [[2, 1]]);
  t.key('Delete');
  assert.deepEqual(t.save().points, []);
});
done();
