// Graph Builder, with no browser: bars, pictures, scales and columns.
//   node garden/tests/graph-builder.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { snap, unitOf, stampPoints, leftHalf } = await module('graph-builder');

await check('graph builder: a floor tool in Data and chance, zero at the axes’ corner', async () => {
  catalogued('graph-builder', 'Graph Builder', 'Data and chance', 'zero');
  const t = await load('graph-builder');
  near(t.api.zero().length(), 0, 1e-9, 'corner');
  assert.deepEqual(t.save().vals, [6, 9, 3, 5]);
  assert.deepEqual([unitOf(1), unitOf(2), unitOf(5), unitOf(10)], [1, 1, 5, 5]);
  assert.equal(snap(7.4, 2), 7);
  assert.equal(snap(13, 5), 15);
  assert.equal(snap(99, 2), 20);
  assert.ok(leftHalf(stampPoints('star', 1)).every(([x]) => x <= 1e-9));
});
await check('drag a bar to a height; it snaps to steps on the scale', async () => {
  const t = await load('graph-builder');
  t.drag('c0_3', 'c0_7');
  assert.equal(t.save().vals[0], 14);
  t.tap('c2_5');
  assert.equal(t.save().vals[2], 10);
  assert.equal(t.save().cursor, 2);
});
await check('the scale: a smaller scale cannot hold what is graphed; columns 2 to 6; the picture view; keys', async () => {
  const t = await load('graph-builder');
  t.press('scaleMore');
  assert.equal(t.save().scale, 2, 'refused: 9 is not a step of 5');
  t.press('clearBtn');
  t.press('scaleMore');
  t.press('scaleMore');
  assert.equal(t.save().scale, 10);
  t.key('ArrowUp');
  assert.equal(t.save().vals[0], 5);
  t.press('scaleLess');
  assert.equal(t.save().scale, 5);
  t.press('scaleLess');
  assert.equal(t.save().scale, 2, '5 is a whole number of steps of 2 (two and a half)');
  t.press('scaleLess');
  assert.equal(t.save().scale, 1);
  for (let i = 0; i < 5; i++) t.press('colsMore');
  assert.equal(t.save().n, 6);
  for (let i = 0; i < 5; i++) t.press('colsLess');
  assert.equal(t.save().n, 2);
  t.press('viewBtn');
  t.press('recordBtn');
  assert.equal(t.save().picture && t.save().record, true);
  t.key('ArrowRight');
  t.key('ArrowUp');
  assert.deepEqual(t.save().vals, [5, 1]);
});
done();
