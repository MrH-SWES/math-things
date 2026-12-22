// Chance Lab, with no browser: the makers, their chances, runs and the pair grid.
//   node garden/tests/chance-lab.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { outcomes } = await module('chance-lab');

// a steady stand-in for chance: 0.005, 0.015 … 0.995, round again
const steady = () => {
  let k = 0;
  return () => ((k++ % 100) + 0.5) / 100;
};

await check('chance lab: an Upper Garden floor tool, a 4-part spinner on the tray to start', async () => {
  const e = catalogued('chance-lab', 'Chance Lab', 'Chance and puzzles', 'pivot');
  assert.ok(e.upper);
  const t = await load('chance-lab');
  assert.deepEqual([t.save().kind, t.save().sections, t.save().trials], ['spinner', 4, 0]);
  assert.deepEqual(outcomes('bag', 4, [3, 1, 0, 0]).map((o) => o.p), [0.75, 0.25]);
  near(outcomes('cube').reduce((s, o) => s + o.p, 0), 1, 1e-9);
});
await check('run it 1, 10, 100 and 1,000 times; the counts add up and land near the chances', async () => {
  const t = await load('chance-lab');
  t.api.useRandom(steady());
  t.tap('maker0');
  t.press('run10');
  t.press('run100');
  t.press('run1000');
  const s = t.save();
  assert.equal(s.trials, 1111);
  assert.equal(Object.values(s.counts).reduce((a, b) => a + b, 0), 1111);
  for (const k of ['0', '1', '2', '3']) near(s.counts[k] / 1111, 0.25, 0.03);
  t.key('4');
  assert.equal(t.save().trials, 2111);
});
await check('the bag: its chances follow the marbles; changing it starts over; it never empties', async () => {
  const t = await load('chance-lab');
  t.press('kind_bag');
  t.api.useRandom(steady());
  t.press('run100');
  assert.deepEqual(t.save().counts, { 0: 75, 1: 25 }, '3 red to 1 blue');
  t.press('bagMore2');
  assert.equal(t.save().trials, 0, 'a new bag starts over');
  t.press('bagLess0');
  t.press('bagLess0');
  t.press('bagLess0');
  t.press('bagLess1');
  t.press('bagLess2');
  assert.deepEqual(t.save().bag, [0, 0, 1, 0], 'one marble at least');
});
await check('two at once: the board counts every pair', async () => {
  const t = await load('chance-lab');
  t.press('kind_cube');
  t.press('pairBtn');
  t.api.useRandom(steady());
  t.press('run1000');
  const s = t.save();
  assert.ok(s.two);
  assert.ok(Object.keys(s.counts).every((k) => /^\d,\d$/.test(k)));
  assert.equal(Object.values(s.counts).reduce((a, b) => a + b, 0), 1000);
  t.press('partsMore');
  t.press('clearBtn');
  assert.equal(t.save().trials, 0);
});
done();
