// Decimal Order, with no browser.
//   node garden/tests/decimal-order.mjs
import { load, check, done, catalogued, assert, module } from './native-kit.mjs';
const { slots, firstActive, activeCols, deal, readEntry, insert, INK } = await module('decimal-order');

await check('decimal order: a floor tool in Base ten, held at its zero', async () => {
  catalogued('decimal-order', 'Decimal Order', 'Base ten', 'zero');
});
await check('cards: hundreds to thousandths, the point a column of its own, ghost zeros beyond', () => {
  assert.equal(firstActive('3.4'), 2);
  assert.equal(activeCols('3.4'), 3);
  assert.equal(activeCols('245.06'), 6);
  assert.deepEqual(slots('0.125').map((s) => s.ghost), [true, true, false, false, false, false, false]);
  for (let i = 0; i < 200; i++) {
    const d = deal();
    assert.equal(new Set(d.map(Number)).size, 5);
    assert.ok(d.every((v) => +v > 0 && +v < 1000));
  }
  assert.equal(readEntry('.5'), '0.5');
  assert.equal(readEntry('007.25'), '7.25');
  assert.equal(readEntry('1234'), null);
});
await check('a taken row slides the others toward the nearest gap', () => {
  const [a, b, c] = ['a', 'b', 'c'];
  assert.deepEqual(insert([a, b, null, null, null], c, 0).rows, [c, a, b, null, null]);
  assert.deepEqual(insert([null, a, b, c, 'd'], 'e', 3).rows, [a, b, c, 'e', 'd']);
});
await check('deal, drag cards into rows at their columns, line up the points', async () => {
  const t = await load('decimal-order');
  t.api.deal(['3.4', '12.06', '0.125', '45.7', '9.08']);
  // drag the first card so its point lands in column 7
  t.drag('card0', 'r0c5');
  let s = t.save();
  assert.equal(s.rows[0].val, '3.4');
  t.tap('card1');
  s = t.save();
  assert.equal(s.rows[1].val, '12.06');
  assert.equal(s.rows[1].point, 7, 'a tap lays the point in the middle column');
  // drop onto a taken row: the others slide down
  t.drag('card2', 'r0c5');
  s = t.save();
  assert.deepEqual(s.rows.slice(0, 3).map((r) => r && r.val), ['0.125', '3.4', '12.06']);
  // back to the table
  t.drag('card2', 'table');
  assert.ok(t.save().waiting.includes('0.125'));
});
await check('typed cards, up to eight; ghost zeros and colours', async () => {
  const t = await load('decimal-order');
  const e = t.el('entry');
  for (const v of ['.5', '7', '100.25']) (e.value = v), e.onkeydown({ key: 'Enter' });
  assert.equal(t.save().cards.length, 8);
  e.value = '3.3';
  e.onkeydown({ key: 'Enter' });
  assert.equal(t.save().cards.length, 8, 'the table holds eight');
  t.press('zerosBtn');
  t.press('colorBtn');
  assert.equal(t.save().zeros && t.save().color, true);
});
await check('place colours read as print on a white card, and stay the family of the blocks they name', async () => {
  const { PLACE, TENTHS, HUNDREDTHS } = await import('../kit.js');
  const { Color } = await import('three');
  const light = (c) => { const { r, g, b } = new Color(c); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const hue = (c) => new Color(c).getHSL({}).h * 360;
  for (const [slot, block] of [['tth', TENTHS], ['hth', HUNDREDTHS], ['o', PLACE[0]], ['t', PLACE[1]], ['h', PLACE[2]]]) {
    const contrast = 1.05 / (light(INK[slot]) + 0.05);
    assert.ok(contrast > 4, slot + ' is ' + contrast.toFixed(1) + ' to 1 on white');
    assert.ok(Math.abs(hue(INK[slot]) - hue(block)) < 9, slot + ' keeps its hue');
  }
});
done();
