// Line Up the Ones, with no browser.
//   node garden/tests/line-up-the-ones.mjs
import { load, check, done, catalogued, assert, module } from './native-kit.mjs';
const { SETS, startSlot, clamp, parseSets, ANCHOR, COLS } = await module('line-up-the-ones');

await check('line up the ones: a floor tool in Base ten, held at its zero', async () => {
  catalogued('line-up-the-ones', 'Line Up the Ones', 'Base ten', 'zero');
});
await check('the reference starts lined up; every other strip starts out of line and fits on the tray', () => {
  SETS.forEach((set, k) =>
    set.forEach((n, row) => {
      const s = startSlot(n, row, k);
      if (row === 0) assert.equal(s, ANCHOR);
      else assert.notEqual(s, ANCHOR, `${n} in set ${k}`);
      assert.equal(clamp(n, s), s);
    }),
  );
  assert.equal(clamp('9856', 0), 3, 'a four-digit strip never slides its thousands off the left');
  assert.equal(clamp('6.08', COLS), COLS - 3);
});
await check('your own numbers: sets by line or semicolon, with checks', () => {
  assert.deepEqual(parseSets('23.4, 6.08; 41, 7.5').sets, [['23.4', '6.08'], ['41', '7.5']]);
  assert.deepEqual(parseSets('5\n.75\n12').sets, [['5', '0.75', '12']]);
  assert.match(parseSets('7').error, /2–8/);
  assert.match(parseSets('1234567, 2').error, /6 digits/);
});
await check('slide each strip home: drag, tap and the arrow keys; the rail lights row by row', async () => {
  const t = await load('line-up-the-ones');
  let s = t.save();
  const n = s.numbers.length;
  // row 1 by drag: from its ones tile to the anchor column
  t.drag('s1', `c${ANCHOR}r1`);
  assert.equal(t.save().slots[1], ANCHOR);
  assert.deepEqual(t.save().lit.slice(0, 3), [true, true, false], 'the rail lights beside the rows that are right');
  // row 2 by taps
  for (let i = 0; i < 6 && t.save().slots[2] !== ANCHOR; i++) t.tap('s2');
  assert.equal(t.save().slots[2], ANCHOR);
  // the rest by keyboard
  for (let r = 3; r < n; r++) {
    t.key('ArrowDown');
    for (let i = 0; i < 8 && t.save().slots[r] !== ANCHOR; i++) t.key(t.save().slots[r] < ANCHOR ? 'ArrowRight' : 'ArrowLeft');
  }
  s = t.save();
  assert.equal(s.lined, n, JSON.stringify(s));
  assert.ok(s.lit.every(Boolean), 'the whole rail is lit');
  assert.ok(!t.html().includes('id="rec"'), 'no score in words');
});
await check('it opens with the rail alone; custom numbers go on the tray; supports switch', async () => {
  const t = await load('line-up-the-ones');
  assert.deepEqual(t.save().supports, { rail: true, colors: false, guides: false, marks: false, magnet: false });
  t.el('custom').value = '23.4, 6.08, 105';
  t.el('custom').onkeydown({ key: 'Enter' });
  assert.deepEqual(t.save().numbers, ['23.4', '6.08', '105']);
  t.press('s-colors');
  t.press('s-guides');
  assert.deepEqual(t.save().supports, { rail: true, colors: true, guides: true, marks: false, magnet: false });
});
done();
