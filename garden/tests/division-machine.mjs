// Division Machine, with no browser.
//   node garden/tests/division-machine.mjs
import { load, check, done, catalogued, assert, module, anchorOf, catalog } from './native-kit.mjs';
const { share, regroup, canRegroup, written } = await module('division-machine');

await check('division machine: a machine, never stacked', async () => {
  const e = catalogued('division-machine', 'Division Machine', 'Machines');
  assert.equal(anchorOf({ ...e, api: {} }), null);
});
await check('a ÷ b: every person gets a pieces of 1/b; b of them make a whole', () => {
  let s = share(5, 2);
  assert.deepEqual(s.shares, [5, 5]);
  assert.ok(canRegroup(s, 2, 'slab'));
  s = regroup(regroup(s, 2), 2);
  assert.deepEqual(s, { shares: [1, 1], wholes: [2, 2] });
  assert.equal(canRegroup(s, 2, 'slab'), false);
  assert.equal(canRegroup(share(9, 3), 3, 'water'), false, 'water is not regrouped');
  assert.deepEqual(written(5, 2), { improper: '5/2', mixed: '2 1/2', whole: 2, rest: 1 });
  assert.equal(written(3, 4).mixed, '3/4');
  assert.equal(written(6, 3).mixed, '2');
});
await check('pull the lever: 5 ÷ 2 shares out, then a tap on a tray makes wholes', async () => {
  const t = await load('division-machine');
  t.tap('lever');
  let s = t.save();
  assert.equal(s.done, true);
  assert.deepEqual(s.shares, [5, 5]);
  assert.equal(s.logged, 5);
  assert.match(t.el('rec').innerHTML, /5\/2/);
  t.tap('tray0');
  t.tap('tray1');
  s = t.save();
  assert.deepEqual(s.shares, [1, 1]);
  assert.deepEqual(s.wholes, [2, 2]);
  assert.match(t.el('rec').innerHTML, /2 1\/2/);
});
await check('change the numbers and the wholes; water shares litres evenly', async () => {
  const t = await load('division-machine');
  t.press('dsrUp');
  t.press('dsrUp');
  t.press('dsrUp');
  t.press('divDown');
  t.press('divDown');
  t.press('shape-water');
  let s = t.save();
  assert.equal(s.a, 3);
  assert.equal(s.b, 5);
  assert.equal(s.shape, 'water');
  t.key('Enter');
  s = t.save();
  assert.deepEqual(s.shares, [3, 3, 3, 3, 3]);
  assert.equal(s.regroupable, false);
  // limits
  for (let i = 0; i < 20; i++) t.press('divUp');
  assert.equal(t.save().a, 12);
});
done();
