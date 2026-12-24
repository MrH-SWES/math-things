// Pair Sorter, with no browser: pairing, the even-or-odd choice and the two rows.
//   node garden/tests/pair-sorter.mjs
import { load, check, done, catalogued, assert, near, module, V3 } from './native-kit.mjs';
const { sentence } = await module('pair-sorter');

let seed = 3;
const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
async function sortAll(t) {
  for (let k = 0; k < 60 && t.save().loose; k++) {
    const pills = t.save().pills;
    const open = pills.includes(1) ? pills.indexOf(1) : pills.indexOf(0);
    t.drag('loose0', 'pill' + open);
  }
}
await check('pair sorter: a floor tool in Data and chance, held at the middle of the dish', async () => {
  catalogued('pair-sorter', 'Pair Sorter', 'Data and chance', 'pivot');
  const t = await load('pair-sorter');
  near(t.api.pivot().length(), 0, 1e-9, 'middle');
  assert.equal(t.save().count, 11);
  assert.equal(sentence(11), '11 = 5 + 5 + 1');
  assert.equal(sentence(8), '8 = 4 + 4');
});
await check('eleven beads: five full pills and one waiting; "all paired" is refused, "one left over" lays out the rows', async () => {
  const t = await load('pair-sorter');
  t.api.useRandom(rng);
  await sortAll(t);
  assert.equal(t.save().loose, 0);
  assert.deepEqual(t.save().pills.slice().sort(), [0, 0, 0, 0, 1, 2, 2, 2, 2, 2]);
  assert.equal(t.save().complete, true);
  t.tap('even');
  assert.equal(t.save().split, false);
  t.tap('odd');
  assert.equal(t.save().split, true);
  assert.equal(t.save().sentence, '11 = 5 + 5 + 1');
});
await check('eight beads pair up: even; a full pill keeps its pair; a bead dropped away from the pills goes back', async () => {
  const t = await load('pair-sorter');
  for (let i = 0; i < 3; i++) t.press('fewer');
  assert.equal(t.save().count, 8);
  t.drag('loose0', 'pill0');
  t.drag('loose0', 'pill0');
  assert.equal(t.save().pills[0], 2);
  t.drag('b0', 'pill5');
  assert.equal(t.save().pills[0], 2, 'locked');
  await sortAll(t);
  assert.equal(t.save().complete, true);
  t.key('e');
  assert.equal(t.save().split, true);
  assert.equal(t.save().sentence, '8 = 4 + 4');
  t.press('resetBtn');
  assert.equal(t.save().loose, 8);
});
await check('every bead can be counted: from 1 to 20, none ever lies on another, and one let go outside goes back to its own place', async () => {
  const t = await load('pair-sorter');
  const places = () => Object.entries(t.api.targets()).filter(([k]) => /^b\d/.test(k)).map(([, p]) => p);
  const apart = () => { const p = places(); return Math.min(...p.flatMap((a, i) => p.slice(i + 1).map((b) => a.distanceTo(b)))); };
  for (let i = 0; i < 10; i++) t.press('fewer');
  for (let n = 1; n <= 20; n++) {
    assert.equal(places().length, n);
    for (let k = 0; k < 40; k++) t.press('resetBtn'), assert.ok(n < 2 || apart() > 0.52 * 1.03, n + ' beads, ' + apart() + ' apart');
    if (n < 20) t.press('more');
  }
  const was = places().map((p) => p.clone());
  t.drag('b7', new V3(0, -4.4, 0.7));
  t.drag('b3', 'pill2');
  t.drag('b3', new V3(0, -4.4, 0.7));
  places().forEach((p, i) => near(p.distanceTo(was[i]), 0, 1e-9, 'bead ' + i));
});
await check('gold is for a pair: the bead left over keeps the plain ring, also when all is sorted', async () => {
  const t = await load('pair-sorter');
  for (let i = 0; i < 6; i++) t.press('fewer');
  await sortAll(t);
  assert.equal(t.save().complete, true);
  assert.deepEqual(t.save().pills.filter(Boolean).sort(), [1, 2, 2]);
  const rings = [];
  t.group.traverse((o) => o.userData.glow?.visible && rings.push(o.userData.glow.material.color.getHexString()));
  assert.deepEqual(rings.sort(), ['c7c7cc', 'ffd60a', 'ffd60a']);
});
done();
