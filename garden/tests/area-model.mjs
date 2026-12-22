// Area Model, with no browser: the factors, the cuts and the product.
//   node garden/tests/area-model.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { product, recut, line, S, DENS } = await module('area-model');
const { DISK_DEPTH, ONE_VOLUME } = await import('../units.js');

await check('area model: a floor tool in Fractions, zero at the corner both factors start from', async () => {
  catalogued('area-model', 'Area Model', 'Fractions', 'zero');
  const t = await load('area-model');
  near(t.api.zero().length(), 0, 1e-9, 'corner');
});
await check('a whole is as long as the Fraction Bars whole: a one-litre bar, about 41 cm', () => {
  near(S, Math.sqrt(ONE_VOLUME / DISK_DEPTH / (8 / 1.2)) * (8 / 1.2), 1e-12, 'same formula');
  assert.ok(S > 3.9 && S < 4.3, 'about 4.1 units: ' + S);
});
await check('the product multiplies tops and bottoms; recut keeps the value as close as it can', () => {
  assert.deepEqual(product({ n: 2, d: 3 }, { n: 3, d: 4 }), { n: 6, d: 12 });
  assert.deepEqual(recut({ n: 2, d: 3 }, 1), { n: 3, d: 4 });
  assert.deepEqual(recut({ n: 1, d: 2 }, -1), null);
  assert.deepEqual(recut({ n: 24, d: 12 }, 1), null);
  assert.deepEqual(recut({ n: 4, d: 5 }, 1), { n: 5, d: 6 });
  assert.equal(line({ n: 3, d: 10 }, { n: 7, d: 10 }), '0.3 × 0.7 = 0.21');
  assert.equal(line({ n: 2, d: 3 }, { n: 3, d: 4 }), '2/3 × 3/4 = 6/12');
  assert.deepEqual(DENS, [2, 3, 4, 5, 6, 8, 10, 12]);
});
await check('it opens on 2/3 × 3/4; dragging the top bead to the fourth cut makes 4/3, past one whole', async () => {
  const t = await load('area-model');
  assert.deepEqual(t.save().product, { n: 6, d: 12 });
  t.drag('beadA', 'a4');
  assert.deepEqual(t.save().a, { n: 4, d: 3 });
  assert.deepEqual(t.save().product, { n: 12, d: 12 });
  t.drag('beadB', 'b1');
  assert.deepEqual(t.save().b, { n: 1, d: 4 });
});
await check('the cut buttons and the keys', async () => {
  const t = await load('area-model');
  t.press('aMore');
  assert.deepEqual(t.save().a, { n: 3, d: 4 });
  t.press('bLess');
  assert.deepEqual(t.save().b, { n: 2, d: 3 });
  t.key('ArrowRight');
  assert.deepEqual(t.save().a, { n: 4, d: 4 });
  t.key('ArrowDown', { shiftKey: true });
  assert.deepEqual(t.save().b, { n: 3, d: 4 });
  t.press('recordBtn');
  assert.equal(t.save().record, true);
  assert.ok(t.el('rec').innerHTML.includes('4/4 × 3/4 = 12/16'));
  t.press('clearBtn');
  assert.deepEqual(t.save().a, { n: 2, d: 3 });
});
await check('a tap on the mat sets both factors to reach that corner', async () => {
  const t = await load('area-model');
  t.tap('mat11');
  assert.deepEqual([t.save().a, t.save().b], [{ n: 3, d: 3 }, { n: 4, d: 4 }]);
  t.tap('mat32');
  assert.deepEqual([t.save().a, t.save().b], [{ n: 5, d: 3 }, { n: 2, d: 4 }], 'one and a half across rounds to 5/3; half down is 2/4');
});
done();
