// Facts Table, with no browser.
//   node garden/tests/facts-table.mjs
import { load, check, done, catalogued, assert, module } from './native-kit.mjs';
const { valueOf } = await module('facts-table');

await check('facts table: a floor tool in Base ten, held at its zero', async () => {
  catalogued('facts-table', 'Facts Table', 'Base ten', 'zero');
  assert.equal(valueOf(7, 8, false), 15);
  assert.equal(valueOf(7, 8, true), 56);
});
await check('stroke teal along the doubles; lift one; the counts read', async () => {
  const t = await load('facts-table');
  for (let k = 0; k <= 10; k++) t.tap(`f${k}x${k}`);
  let s = t.save();
  assert.equal(s.teal, 11);
  assert.deepEqual(s.marks.map((m) => m[2]), [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
  t.tap('f3x3');
  assert.equal(t.save().teal, 10);
  // a drag across a row lays chips on every fact it crosses
  t.press('bin1');
  t.drag('f2x0', 'f2x10', 30);
  assert.equal(t.save().plum, 11);
});
await check('an edge number lays the chip along its whole row or column, and lifts it again', async () => {
  const t = await load('facts-table');
  t.tap('c5');
  assert.equal(t.save().teal, 11);
  assert.ok(t.save().marks.every((m) => m[1] === 5));
  t.tap('r5');
  assert.equal(t.save().teal, 21, 'row 5 crosses column 5 once');
  t.tap('c5');
  assert.equal(t.save().teal, 10);
});
await check('× keeps the chips; covers hide a fact and refuse chips', async () => {
  const t = await load('facts-table');
  t.tap('f6x7');
  t.press('opBtn');
  const s = t.save();
  assert.equal(s.times, true);
  assert.deepEqual(s.marks[0].slice(0, 3), [6, 7, 42]);
  t.press('bin3');
  t.tap('f8x8');
  t.press('bin0');
  t.tap('f8x8');
  assert.equal(t.save().covered, 1);
  assert.equal(t.save().teal, 1, 'no chip on a covered fact');
  t.press('clearBtn');
  assert.equal(t.save().marks.length, 0);
});
done();
