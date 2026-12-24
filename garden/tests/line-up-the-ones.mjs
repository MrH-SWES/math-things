// Line Up the Ones, with no browser.
//   node garden/tests/line-up-the-ones.mjs
import { load, check, done, catalogued, assert, module, THREE } from './native-kit.mjs';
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
await check('a strip is carried over the brass rail, not through it', async () => {
  globalThis.matchMedia = () => ({ matches: false });
  const real = performance.now;
  let clock = 1000;
  performance.now = () => clock;
  try {
    const t = await load('line-up-the-ones');
    t.el('custom').value = '253, 47, 6';
    t.el('custom').onkeydown({ key: 'Enter' });
    const box = (o) => new THREE.Box3().setFromObject(o);
    let brass = [];
    t.group.traverse((o) => { if (o.isMesh) { const b = box(o), s = b.getSize(new THREE.Vector3()); if (s.x < 0.14 && s.y > 1 && Math.abs(s.z - 0.18) < 1e-6) brass.push(o); } });
    assert.equal(brass.length, 3);
    const tiles = [];
    t.group.traverse((o) => { if (o.isMesh) { const s = box(o).getSize(new THREE.Vector3()); if (Math.abs(s.x - 0.9) < 1e-6 && Math.abs(s.z - 0.16) < 1e-6) tiles.push(o); } });
    assert.equal(tiles.length, 6);
    let crossed = 0;
    const watch = (ms) => {
      for (let k = 0; k < ms / 8; k++) {
        t.api.tick((clock += 8), 0.008);
        t.group.updateMatrixWorld(true);
        for (const o of tiles) for (const r of brass) {
          const a = box(o), b = box(r).expandByScalar(-0.02);
          if (a.max.x > b.min.x && a.min.x < b.max.x && a.max.y > b.min.y && a.min.y < b.max.y) (crossed += 1), assert.ok(a.min.z >= b.max.z, 'a tile went through the rail');
        }
      }
    };
    // out past the rail one key at a time, and back by hand
    for (let k = 0; k < 3; k++) for (let i = 0; i < 9; i++) t.key(['ArrowRight', 'ArrowLeft', 'ArrowRight'][k]), watch(500);
    t.drag('s1', 'c0r1', 3);
    watch(600);
    assert.ok(crossed > 20, 'and it did cross');
    assert.equal(t.api.tick((clock += 16), 0.016), false, 'then the tool rests');
  } finally {
    performance.now = real;
  }
});
done();
