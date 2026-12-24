// Balance Scale, with no browser: the math, the six sets and direct manipulation.
//   node garden/tests/balance-scale.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { Q, add, cmp, format, mysteryPuzzle, makeNum, tiltDeg, SETS, SET_ORDER } = await module('balance-scale');

await check('balance scale: a floor tool in Measuring, held at its knife edge', async () => {
  const e = catalogued('balance-scale', 'Balance Scale', 'Measuring', 'pivot');
  assert.equal(e.tilt, 0);
  const t = await load('balance-scale');
  const b = t.api.bounds();
  near(b.min.x, -b.max.x, 1e-9, 'symmetric about its pivot');
});

await check('exact sums: fractions and money add without rounding', () => {
  const s = [2, 3, 6].reduce((q, d) => add(q, Q(1, d)), Q(0));
  assert.deepEqual(s, Q(1));
  assert.equal(format(add(Q(1, 2), Q(1, 4)), 'fractions'), '3/4');
  assert.equal(format(add(Q(1), Q(1, 2)), 'fractions'), '1 1/2');
  assert.equal(format(add(Q(25, 100), Q(10, 100)), 'money'), '35¢');
  assert.equal(format(Q(137, 100), 'money'), '$1.37');
  assert.equal(cmp(add(Q(1, 10), Q(1, 10)), Q(2, 10)), 0);
  assert.equal(format(add(Q(1, 10), Q(1, 100)), 'decimals'), '0.11');
});

await check('mystery puzzles always balance at their answer, at every level', () => {
  const v = (k) => +k.slice(1);
  for (let level = 1; level <= 3; level++)
    for (let i = 0; i < 400; i++) {
      const p = mysteryPuzzle(level);
      const side = (ks) => ks.reduce((s, k) => s + (k === 'x' ? p.x : v(k)), 0);
      assert.equal(side(p.left), side(p.right), p.eq);
      assert.ok(p.x >= 1 && p.x <= 10);
      if (level === 3) assert.notEqual(p.type, 'x_eq_n');
    }
  assert.deepEqual(makeNum(18), ['n10', 'n5', 'n2', 'n1']);
});

await check('the beam leans toward the side worth more, 12° at most, and levels when equal', () => {
  assert.ok(tiltDeg('numbers', Q(3), Q(10), false, false) > 0, 'right worth more leans right down');
  assert.ok(tiltDeg('numbers', Q(30), Q(1), false, false) === -12);
  assert.equal(tiltDeg('numbers', Q(5), Q(5), true, false), 0);
});

await check('tap a pan, tap pieces: 5 + 2 on the left balances 7 on the right', async () => {
  const t = await load('balance-scale');
  t.tap('n5');
  t.tap('n2');
  assert.deepEqual(t.save().left, ['n5', 'n2']);
  t.tap('panR');
  t.tap('n5');
  assert.equal(t.save().balanced, false);
  assert.ok(t.save().tilt < 0, 'left worth more: leans left');
  t.tap('n2');
  t.settle();
  const s = t.save();
  assert.deepEqual(s.right, ['n5', 'n2']);
  assert.equal(s.balanced, true);
  assert.equal(s.leftTotal, '7');
  // take one off by tapping it
  t.tap('R1');
  assert.deepEqual(t.save().right, ['n5']);
});

await check('drag a piece onto a pan, and from pan to pan', async () => {
  const t = await load('balance-scale');
  t.drag('n10', 'panR');
  assert.deepEqual(t.save().right, ['n10']);
  t.drag('R0', 'panL');
  assert.deepEqual(t.save().right, []);
  assert.deepEqual(t.save().left, ['n10']);
});

await check('fractions are bars cut from one whole: 1/2 + 1/4 + 1/4 is as long as 1 and balances it; the record writes it', async () => {
  const t = await load('balance-scale');
  t.press('set-fractions');
  t.tap('f2');
  t.tap('f4');
  t.tap('f4');
  t.tap('panR');
  t.tap('f1');
  t.press('recordBtn');
  const s = t.save();
  assert.equal(s.leftTotal, '1');
  assert.equal(s.balanced, true);
  near(t.tg('L1').y, t.tg('L0').y, 1e-9, 'one row');
  near(t.tg('L2').y, t.tg('L0').y, 1e-9, 'one row');
  near(t.tg('L2').x - t.tg('L0').x, 1.44 * (0.25 + 0.25 + 0.125), 1e-9, 'end to end, no gaps');
  assert.match(t.el('rec').innerHTML, /1<\/span><span class="ok">=<\/span><span>1/);
});

await check('money and decimals add exactly', async () => {
  const t = await load('balance-scale');
  t.press('set-money');
  for (const k of ['quarter', 'quarter', 'quarter', 'quarter']) t.tap(k);
  t.tap('panR');
  t.tap('one');
  assert.equal(t.save().balanced, true);
  t.press('set-decimals');
  for (let i = 0; i < 10; i++) t.tap('tenth');
  t.tap('panR');
  t.tap('one');
  assert.equal(t.save().balanced, true);
  assert.equal(t.save().leftTotal, '1');
});

await check('x: the teacher sets x; 2x + 1 balances 7 only at x = 3', async () => {
  const t = await load('balance-scale');
  t.press('set-equation');
  t.tap('x');
  t.tap('x');
  t.tap('n1');
  t.tap('panR');
  t.tap('n5');
  t.tap('n2');
  assert.equal(t.el('xRead').textContent, 'x = ?', 'what x is waits to be worked out');
  while (t.save().x > 2) t.press('xDown');
  assert.equal(t.save().balanced, false);
  t.press('xUp');
  assert.equal(t.el('xRead').textContent, 'x = ?');
  t.press('xRead');
  assert.equal(t.el('xRead').textContent, 'x = 3', 'until someone taps it');
  assert.equal(t.save().x, 3);
  assert.equal(t.save().balanced, true);
});

await check('mystery x: locked pans; a guess of the answer levels the beam and solves it', async () => {
  const t = await load('balance-scale');
  t.press('set-mystery');
  const s0 = t.save();
  assert.ok(s0.puzzle);
  const n = s0.left.length;
  t.tap('L0');
  assert.equal(t.save().left.length, n, 'the puzzle pans are locked');
  for (const k of ['n10', 'n5', 'n2', 'n1']) {
    let g = t.save().guess.reduce((a, k) => a + +k.slice(1), 0);
    while (g + +k.slice(1) <= s0.puzzle.x) t.tap(k), (g += +k.slice(1));
  }
  const s = t.save();
  assert.equal(s.solved, true, JSON.stringify(s));
  assert.equal(s.balanced, true);
  t.key('Backspace');
  assert.equal(t.save().solved, false);
  t.press('level');
  assert.equal(t.save().puzzle.level, 2);
});

await check('the green light and the sign in the record wait until the beam has come to rest; the light goes out at once when it leans', async () => {
  const still = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: false });
  try {
    const t = await load('balance-scale');
    const tip = () => { let y = null; t.group.traverse((o) => { if (o.rotation.y && Math.abs(o.rotation.y) < 0.3) y = o.rotation.y; }); return y ?? 0; };
    const run = (s) => { for (let k = 0; k < s * 60; k++) t.api.tick(performance.now(), 1 / 60); };
    const sign = () => (/<span( [^>]*)?>([=<>])<\/span>/.exec(t.el('rec').innerHTML.replaceAll('&lt;', '<').replaceAll('&gt;', '>')) ?? []);
    const covered = () => /hidden/.test(sign()[1] ?? '');
    t.press('recordBtn');
    t.drag('n5', 'panL');
    assert.ok(covered(), 'no sign while it swings');
    run(3);
    assert.equal(t.save().lit, false);
    assert.ok(!covered());
    assert.equal(sign()[2], '>');
    t.drag('n5', 'panR');
    assert.deepEqual([t.save().balanced, t.save().lit], [true, false], 'equal, but still tipped');
    assert.ok(covered(), 'and no = yet');
    let on = null;
    for (let k = 0; k < 400 && on === null; k++) {
      t.api.tick(performance.now(), 1 / 60);
      if (t.save().lit) on = Math.abs(tip());
    }
    assert.ok(on !== null && on < 0.0061, 'lit when level, at ' + on);
    run(3);
    assert.equal(t.save().lit, true, 'and it stays');
    assert.ok(!covered() && sign()[2] === '=', 'with its =');
    t.drag('n1', 'panR');
    assert.equal(t.save().lit, false);
  } finally {
    globalThis.matchMedia = still;
  }
});
done();
