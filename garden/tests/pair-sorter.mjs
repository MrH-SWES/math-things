// Pair Sorter, with no browser: pairing, the even-or-odd choice and the two rows.
//   node garden/tests/pair-sorter.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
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
done();
