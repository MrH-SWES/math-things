// Circles, with no browser: rolling the wheel, the wedges, the radius and the record.
//   node garden/tests/circles.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { recordText, UNIT } = await module('circles');

await check('circles: an Upper Garden floor tool, pivot at the start, a radius-2 wheel on its track', async () => {
  const e = catalogued('circles', 'Circles', 'Shapes and solids', 'pivot');
  assert.ok(e.upper);
  const t = await load('circles');
  near(t.api.pivot().length(), 0, 1e-9);
  assert.deepEqual([t.save().mode, t.save().r, t.save().t], ['roll', 2, 0]);
  assert.equal(recordText('roll', 2), 'C = π × 4 ≈ 12.57');
  assert.equal(recordText('wedges', 3), 'A ≈ π × 3 × 3 ≈ 28.27');
  near(t.tg('at8').x, 2 * Math.PI * 2 * UNIT, 1e-9, 'one turn lays the whole rim down');
});
await check('drag the wheel along the track; tap it to roll all the way and back', async () => {
  const t = await load('circles');
  t.drag('wheel', 'at4');
  near(t.save().t, 0.5, 0.03);
  t.key('ArrowLeft');
  near(t.save().t, 3 / 8, 1e-3);
  t.tap('wheel');
  assert.equal(t.save().t, 1, 'less than halfway: on to the end');
  t.tap('wheel');
  assert.equal(t.save().t, 0);
});
await check('wedges: 4 to 32 of them slide into a row; the radius steps 1 to 5', async () => {
  const t = await load('circles');
  t.press('mode_wedges');
  assert.ok(!t.el('nGroup').hidden);
  t.press('nMore');
  t.press('nMore');
  t.press('nMore');
  assert.equal(t.save().n, 32);
  t.tap('wedges');
  assert.equal(t.save().t, 1);
  for (let i = 0; i < 6; i++) t.press('rMore');
  assert.equal(t.save().r, 5);
  assert.equal(t.save().t, 1, 'the row stays a row');
  t.press('recordBtn');
  assert.equal(t.save().text, 'A ≈ π × 5 × 5 ≈ 78.54');
  t.press('mode_roll');
  assert.equal(t.save().t, 0, 'a new circle starts whole');
  assert.ok(t.el('nGroup').hidden);
});
done();
