// Rounding Waves, with no browser: the track, the rounding and the drop.
//   node garden/tests/rounding-waves.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { info, rounded, height, slope, fmt } = await module('rounding-waves');

await check('rounding waves: a floor tool in Base ten, held at its halfway peak', async () => {
  catalogued('rounding-waves', 'Rounding Waves', 'Base ten', 'pivot');
  const t = await load('rounding-waves');
  near(t.api.pivot().x, 3, 1e-9, 'peak');
});
await check('valleys sit on the multiples and the peak halfway; the slope runs downhill to the nearer valley', () => {
  near(height(0), height(6), 1e-12, 'valleys level');
  assert.ok(height(3) > height(0) + 1);
  assert.ok(slope(1) > 0 && slope(5) < 0, 'left of the peak runs down to the left, right of it to the right');
});
await check('the nearest valley; halfway goes up', () => {
  assert.equal(rounded(245, 10), 250);
  assert.equal(rounded(244, 10), 240);
  assert.equal(rounded(3.45, 0.1), 3.5);
  assert.equal(rounded(1499, 1000), 1000);
  assert.equal(rounded(70, 10), 70);
  assert.deepEqual(info(72, 100), { lower: 0, upper: 100, frac: 0.72 });
  assert.equal(fmt(3.5, 0.1), '3.5');
});
await check('type 245, round to tens, drop: the ball rolls into 250, pushed by the breeze', async () => {
  const t = await load('rounding-waves');
  t.el('num').value = '245';
  t.el('num').oninput();
  assert.equal(t.save().phase, 'hover');
  near(t.save().x, 3, 1e-9, 'over the peak');
  t.tap('ball');
  t.settle();
  const s = t.save();
  assert.equal(s.result, 250);
  assert.equal(s.note, 'Pushed forward by the breeze.');
  near(s.x, 6, 1e-9, 'in the upper valley');
});
await check('a hundreds wave for 72 rolls on up to 100; a multiple is already resting', async () => {
  const t = await load('rounding-waves');
  t.api.setNumber('72');
  t.press('pv1');
  t.key('Enter');
  t.settle();
  assert.equal(t.save().result, 100);
  t.press('pv2');
  t.api.setNumber('30');
  t.press('dropBtn');
  assert.equal(t.save().note, 'Already resting in the valley.');
  t.api.setNumber('3.14');
  t.press('pv4');
  t.key(' ');
  t.settle();
  assert.equal(t.save().result, 3.1);
});
done();
