// Double Number Line, with no browser: the shared ticks, the counts, the cuts and the reader.
//   node garden/tests/double-number-line.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { val, L } = await module('double-number-line');

await check('double number line: an Upper Garden floor tool, zero at 0 on the near line, 3 to 5 in six spaces', async () => {
  const e = catalogued('double-number-line', 'Double Number Line', 'Tiles and lines', 'zero');
  assert.ok(e.upper);
  const t = await load('double-number-line');
  near(t.api.zero().x, 0, 1e-9, '0');
  const s = t.save();
  assert.deepEqual([s.a, s.b, s.n, s.cuts, s.pos], [3, 5, 6, 1, 2]);
  assert.deepEqual(s.reading, ['6', '10']);
  near(t.tg('m6').x, L, 1e-9, 'the line is 1.2 m');
  assert.equal(val(5, 1 / 3, 3), '1 2/3');
  assert.equal(val(3, 1 / 3, 3), '1');
  assert.equal(val(5, 1 / 6, 6), '5/6');
});
await check('drag the reader: it snaps to the ticks, and to the cuts when there are some', async () => {
  const t = await load('double-number-line');
  t.drag('reader', 'm5');
  assert.deepEqual(t.save().reading, ['15', '25']);
  t.press('cutsMore');
  t.press('cutsMore');
  assert.equal(t.save().cuts, 3);
  t.drag('reader', 'm1');
  assert.deepEqual(t.save().reading, ['1', '1 2/3'], 'a unit rate');
  t.key('ArrowRight');
  assert.deepEqual(t.save().reading, ['2', '3 1/3']);
});
await check('the steppers change the counts and the spaces, inside their limits; the reader stays on a mark', async () => {
  const t = await load('double-number-line');
  t.press('aLess');
  t.press('aLess');
  t.press('aLess');
  assert.equal(t.save().a, 1, 'never below 1');
  for (let i = 0; i < 10; i++) t.press('nLess');
  assert.equal(t.save().n, 2);
  assert.equal(t.save().pos, 2);
  t.press('cutsMore');
  t.press('nMore');
  assert.equal(t.save().n, 3);
  t.press('recordBtn');
  t.press('clearBtn');
  assert.deepEqual(t.save().reading, ['6', '10']);
});
done();
