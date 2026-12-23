// Cardinality Table, with no browser: beads, places, the total.
//   node garden/tests/cardinality-table.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { seatAt } = await module('cardinality-table');

await check('cardinality table: a floor tool in Boards and frames, held at the middle of the table', async () => {
  catalogued('cardinality-table', 'Cardinality Table', 'Boards and frames', 'pivot');
  const t = await load('cardinality-table');
  near(t.api.pivot().length(), 0, 1e-9, 'middle');
  assert.deepEqual(t.save(), { seats: 10, guests: 0, total: 0, covered: true, moving: false });
  const p = seatAt(0, 4),
    q = seatAt(1, 4);
  assert.ok(p.y > 3 && Math.abs(p.x) < 1e-9, 'the first place is at the far side');
  assert.ok(q.x > 3, 'then clockwise, to the right');
});
await check('each bead takes the next place; the total is the last number counted', async () => {
  const t = await load('cardinality-table');
  t.press('addGuest');
  t.press('addGuest');
  t.press('addGuest');
  assert.equal(t.save().total, 3);
  t.press('removeGuest');
  assert.equal(t.save().total, 2);
  t.tap('seat7');
  assert.equal(t.save().total, 3, 'an empty place seats the next bead');
  t.tap('seat0');
  assert.equal(t.save().total, 2, 'a bead takes the last one away');
});
await check('the total waits under a lid until someone taps it; clearing the table covers it again', async () => {
  const t = await load('cardinality-table');
  t.press('addGuest');
  t.press('addGuest');
  assert.equal(t.save().covered, true, 'two beads, and nothing says so');
  t.tap('middle');
  assert.equal(t.save().covered, false, 'a tap lifts the lid');
  t.press('addGuest');
  assert.equal(t.save().covered, false, 'left open, each count becomes the total');
  t.tap('middle');
  assert.equal(t.save().covered, true);
  t.tap('middle');
  t.press('resetGuests');
  assert.equal(t.save().covered, true);
});
await check('places: 1 to 20, never fewer than the beads; reset clears; keys', async () => {
  const t = await load('cardinality-table');
  for (let i = 0; i < 12; i++) t.press('addSeat');
  assert.equal(t.save().seats, 20);
  for (let i = 0; i < 25; i++) t.key('+');
  assert.equal(t.save().guests, 20);
  t.press('removeSeat');
  assert.equal(t.save().seats, 20, 'a full table keeps its places');
  t.press('resetGuests');
  assert.equal(t.save().guests, 0);
  for (let i = 0; i < 25; i++) t.key('[');
  assert.equal(t.save().seats, 1);
  t.key(' ');
  t.key(' ');
  assert.equal(t.save().guests, 1, 'one place holds one bead');
});
done();
