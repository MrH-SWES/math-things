// Exponent Understander, with no browser: the beads, the numbers and the footprint.
//   node garden/tests/exponents.mjs
import { load, check, done, catalogued, assert, near, V3 } from './native-kit.mjs';

globalThis.getComputedStyle ??= () => ({ fontSize: '24px' });
await check('exponent understander: opens at 3 cubed', async () => {
  catalogued('exponent-understander', 'Exponent Understander', 'Number lines', 'zero');
  const t = await load('exponent-understander');
  const { base, power } = t.save();
  assert.deepEqual([base, power], [3, 3]);
});
await check('pull the bead on the number line: the exponent goes 0 to 12', async () => {
  const t = await load('exponent-understander');
  t.drag('power', t.tg('power').clone().add(new V3(1, 0, 0)));
  assert.equal(t.save().power, 4);
  t.drag('power', t.tg('power').clone().add(new V3(-9, 0, 0)));
  assert.equal(t.save().power, 0);
  near(t.tg('power').x, 0, 1e-9, 'the bead rests on the number it stands for');
});
await check('pull the bead beside the front cubes toward you: the base goes 1 to 10', async () => {
  const t = await load('exponent-understander');
  t.drag('base', t.tg('base').clone().add(new V3(0, -2, 0)));
  assert.ok(t.save().base > 3 && t.save().base <= 5, 'toward you is more');
  t.drag('base', t.tg('base').clone().add(new V3(0, -30, 0)));
  assert.equal(t.save().base, 10);
  near(t.tg('base').y, -14, 1e-9, 'one unit to a number');
});
await check('a real raised exponent, one equation to each set of cubes', async () => {
  const t = await load('exponent-understander');
  t.press('plusBtn');
  assert.match(t.el('expoLine').innerHTML, /3<sup>4<\/sup> = 81/);
  assert.match(t.el('multLine').innerHTML, /3 × 4 = 12/);
  assert.doesNotMatch(t.html(), /\^/);
});
await check('keys: arrows move the two beads; they stop at the ends', async () => {
  const t = await load('exponent-understander');
  t.key('ArrowRight');
  t.key('ArrowUp');
  assert.deepEqual([t.save().base, t.save().power], [2, 4]);
  for (let i = 0; i < 5; i++) t.key('ArrowUp');
  assert.equal(t.save().base, 1);
});
done();
