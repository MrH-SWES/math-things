// Spinner & Dice, with no browser: the makers, their settings, the sum.
//   node garden/tests/spinner-dice.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { KINDS, sum } = await module('spinner-dice');

await check('spinner & dice: a floor tool in Data and chance, held at the middle of the tray; two cubes to start', async () => {
  catalogued('spinner-dice', 'Spinner & Dice', 'Data and chance', 'pivot');
  const t = await load('spinner-dice');
  near(t.api.pivot().length(), 0, 1e-9, 'middle');
  assert.deepEqual(t.save().devices.map((d) => d.kind), ['cube', 'cube']);
  assert.equal(sum([3, 5]), '3 + 5 = 8');
  assert.equal(KINDS.spinner.length, 7);
});
await check('a cube rolls a number from its set; the eye adds them up', async () => {
  const t = await load('spinner-dice');
  t.api.useRandom(() => 0.5);
  t.tap('d0');
  assert.equal(t.save().devices[0].value, 4);
  t.press('d1more' in t.api.targets() ? 'rollBtn' : 'rollBtn');
  assert.equal(t.save().sum, '4 + 4 = 8');
  t.press('recordBtn');
  assert.equal(t.save().record, true);
  t.tap('d1more');
  t.tap('d1more');
  assert.deepEqual(t.save().devices[1], { kind: 'cube', set: 2, value: 4, left: null });
});
await check('a spinner lands inside a section; four makers at most; × puts one away', async () => {
  const t = await load('spinner-dice');
  t.press('addSpinner');
  assert.deepEqual(t.save().devices[2], { kind: 'spinner', set: 2, value: null, left: null });
  t.api.useRandom(() => 0.99);
  t.tap('d2');
  assert.equal(t.save().devices[2].value, 4);
  t.press('addCards');
  t.press('addCube');
  assert.equal(t.save().devices.length, 4);
  t.tap('d0x');
  assert.equal(t.save().devices.length, 3);
});
await check('a deck deals face up until it is empty, then shuffles', async () => {
  const t = await load('spinner-dice');
  t.press('clearBtn');
  t.press('addCards');
  t.api.useRandom(() => 0.3);
  t.tap('d2');
  assert.equal(t.save().devices[2].left, 10);
  for (let i = 0; i < 10; i++) t.tap('d2');
  assert.equal(t.save().devices[2].left, 0);
  t.tap('d2');
  assert.equal(t.save().devices[2].value, null, 'shuffled');
  t.tap('d2');
  assert.equal(t.save().devices[2].left, 10);
  t.key(' ');
  assert.equal(t.save().devices[2].left, 9);
});
await check('a spinner not yet spun points well inside a part, never at a line, whatever its parts', async () => {
  const t = await load('spinner-dice');
  t.press('addSpinner');
  const arrow = () => { let z; t.group.traverse((o) => { if (o.type === 'Group' && o.children[0]?.geometry?.type === 'ExtrudeGeometry') z = o.rotation.z; }); return ((-z * 180) / Math.PI + 360) % 360; };
  const seen = new Set();
  for (let k = 0; k < 6; k++) t.tap('d2less');
  for (let k = 0; k < 10; k++) {
    const { kind, set, value } = t.save().devices[2], n = KINDS.spinner[set].n;
    assert.deepEqual([kind, value], ['spinner', null]);
    near(((arrow() * n) / 360) % 1, 0.25, 1e-6, n + ' parts');
    seen.add(n);
    t.tap('d2more');
  }
  assert.equal(seen.size, KINDS.spinner.length);
});
done();
