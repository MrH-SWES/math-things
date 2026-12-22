// Line Plot, with no browser: marks, cuts, wholes, the box plot and the balance point.
//   node garden/tests/line-plot.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { mixed, five, mean, MAX_STACK } = await module('line-plot');

await check('line plot: a floor tool in Data and chance, zero at 0 on the line', async () => {
  catalogued('line-plot', 'Line Plot', 'Data and chance', 'zero');
  const t = await load('line-plot');
  near(t.api.zero().length(), 0, 1e-9, '0');
  assert.deepEqual([t.save().cuts, t.save().wholes], [4, 2]);
  assert.equal(mixed(13), '1 5/8');
  assert.equal(mixed(4), '1/2');
  assert.deepEqual(five([2, 4, 4, 6, 8]), { lo: 2, q1: 3, med: 4, q3: 7, hi: 8 });
  assert.equal(mean([2, 4, 6]), 4);
});
await check('tap above a tick to stack a mark; tap the top mark to take it off; twelve at most', async () => {
  const t = await load('line-plot');
  t.tap('k3');
  t.tap('k3');
  t.tap('k5');
  assert.deepEqual(t.save().marks, { '3/4': 2, '1 1/4': 1 });
  t.tap('top3');
  assert.deepEqual(t.save().marks, { '3/4': 1, '1 1/4': 1 });
  for (let i = 0; i < 15; i++) t.key(' ');
  assert.ok(Object.values(t.save().marks).every((c) => c <= MAX_STACK));
});
await check('the record reads count, total and range; the box plot and balance point add median, IQR, mean and MAD', async () => {
  const t = await load('line-plot');
  for (const k of ['k1', 'k2', 'k2', 'k4']) t.tap(k);
  t.press('recordBtn');
  assert.equal(t.save().text[0], '✕ 4    total 2 1/4    1/4 to 1');
  t.press('boxBtn');
  t.press('meanBtn');
  assert.equal(t.save().text[1], 'median 0.5  IQR 0.38    mean 0.56  MAD 0.22');
});
await check('cuts and wholes: a change that would strand a mark is refused', async () => {
  const t = await load('line-plot');
  t.tap('k3');
  t.press('cutsLess');
  assert.equal(t.save().cuts, 4, 'refused: 3/4 is not a half');
  t.press('cutsMore');
  assert.equal(t.save().cuts, 8);
  for (let i = 0; i < 6; i++) t.press('wholesMore');
  assert.equal(t.save().wholes, 6);
  t.press('clearBtn');
  t.press('cutsLess');
  t.press('cutsLess');
  t.press('cutsLess');
  assert.equal(t.save().cuts, 1);
  t.tap('k6');
  t.press('wholesLess');
  assert.equal(t.save().wholes, 6, 'refused: a mark sits at 6');
  t.key('Delete');
  assert.deepEqual(t.save().marks, {});
});
done();
