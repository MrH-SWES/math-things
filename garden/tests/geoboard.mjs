// Geoboard, with no browser: bands, corners, the bin and the measures.
//   node garden/tests/geoboard.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { measures, tidy, newSpot, half, N } = await module('geoboard');

await check('geoboard: a floor tool in Geometry, zero at the front-left peg', async () => {
  catalogued('geoboard', 'Geoboard', 'Geometry', 'zero');
  const t = await load('geoboard');
  near(t.api.zero().length(), 0, 1e-9, 'front-left peg');
  assert.equal(N, 11);
  near(t.tg('p10_10').x - t.tg('p0_10').x, 10, 1e-9, 'ten units (a metre) across');
});
await check('measures: perimeter on the grid, area in halves, right angles', () => {
  const sq = [{ c: 0, r: 0 }, { c: 3, r: 0 }, { c: 3, r: 2 }, { c: 0, r: 2 }];
  assert.deepEqual(measures(sq), { area: 6, perimeter: 10, right: [0, 1, 2, 3] });
  const tri = [{ c: 0, r: 0 }, { c: 3, r: 0 }, { c: 0, r: 1 }];
  assert.equal(measures(tri).area, 1.5);
  assert.equal(measures(tri).perimeter, null);
  assert.equal(half(1.5), '1½');
  assert.equal(half(0.5), '½');
  assert.deepEqual(measures([{ c: 1, r: 1 }, { c: 1, r: 5 }]), { segment: true, length: 4 });
  assert.deepEqual(tidy([{ c: 1, r: 1 }, { c: 1, r: 1 }]), [{ c: 1, r: 1 }, { c: 2, r: 1 }]);
  assert.deepEqual(newSpot([]), [{ c: 4, r: 5 }, { c: 5, r: 5 }]);
});
await check('tap the bin: a band hooks two pegs near the middle; stretch it and pull its corners', async () => {
  const t = await load('geoboard');
  t.tap('bin');
  assert.deepEqual(t.save().bands[0].pts, [[4, 5], [5, 5]]);
  t.drag('b0v1', 'p8_5');
  assert.deepEqual(t.save().bands[0].pts, [[4, 5], [8, 5]]);
  // pull the side: it hooks a new peg between the corners
  t.drag('b0e0', 'p6_8');
  assert.deepEqual(t.save().bands[0].pts, [[4, 5], [6, 8], [8, 5]]);
  assert.equal(t.save().bands[0].area, 6);
});
await check('slide the whole shape by its inside; a double-tap unhooks a corner; pull it to the bin to put it away', async () => {
  const t = await load('geoboard');
  t.tap('bin');
  t.drag('b0e0', 'p5_8');
  const before = t.save().bands[0].pts;
  t.drag('b0in', t.tg('b0in').clone().setX(t.tg('b0in').x - 2));
  assert.deepEqual(t.save().bands[0].pts, before.map(([c, r]) => [c - 2, r]));
  t.tap('b0v1');
  t.tap('b0v1');
  assert.equal(t.save().bands[0].pts.length, 2);
  t.drag('b0v0', 'bin');
  assert.equal(t.save().bands.length, 0);
});
await check('pull a band out of the bin; six at most; the eye; the keys', async () => {
  const t = await load('geoboard');
  t.drag('bin', 'p2_2');
  assert.equal(t.save().bands.length, 1);
  assert.deepEqual(t.save().bands[0].pts[1], [2, 2]);
  for (let i = 0; i < 7; i++) t.press('newBtn');
  assert.equal(t.save().bands.length, 6);
  t.press('clearBtn');
  assert.equal(t.save().bands.length, 0);
  t.key('n');
  t.key('Enter');
  t.key('ArrowUp');
  t.key('ArrowUp');
  t.key('Escape');
  assert.deepEqual(t.save().bands[0].pts, [[4, 7], [5, 5]]);
  t.key('+');
  t.key('Escape');
  assert.equal(t.save().bands[0].pts.length, 3);
  t.key('ArrowRight');
  assert.deepEqual(t.save().bands[0].pts[0], [5, 7]);
  t.press('recordBtn');
  assert.equal(t.save().record, true);
  t.key('Delete');
  assert.equal(t.save().bands.length, 0);
});
done();
