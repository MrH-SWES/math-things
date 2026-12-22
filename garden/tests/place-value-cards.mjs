// Place Value Cards, with no browser: the cards, the overlay, expanded form and direct manipulation.
//   node garden/tests/place-value-cards.mjs
import { load, check, done, catalogued, assert, module } from './native-kit.mjs';
const { cardsFor, total, standard, text, span } = await module('place-value-cards');

await check('place value cards: a floor tool in Base ten, held at its decimal point', async () => {
  catalogued('place-value-cards', 'Place Value Cards', 'Base ten', 'pivot');
});
await check('a number lays one card per nonzero digit; the cards add back exactly', () => {
  assert.deepEqual(cardsFor(342), [[3, 2], [4, 1], [2, 0]]);
  assert.deepEqual(cardsFor(4006.205), [[4, 3], [6, 0], [2, -1], [5, -3]]);
  assert.equal(cardsFor(1e7), null);
  assert.equal(standard(total(cardsFor(1234567.891))), '1,234,567.891');
  assert.equal(standard(total([[1, -1], [2, -1]])), '0.3');
  assert.equal(text(3, 3), '3,000');
  assert.equal(text(2, -2), '02');
  assert.equal(text(2, -2, true), '0.02');
});
await check('every whole card ends at the decimal point; tenths start there', () => {
  for (let e = 0; e <= 6; e++) assert.ok(Math.abs(span(e)[1] - span(0)[1]) < 1e-9);
  assert.ok(span(-1)[0] > 0 && span(-3)[0] === span(-1)[0]);
});
await check('tap 3, 4 and 2 cards in their places: the rail reads 342, the small cards on top', async () => {
  const t = await load('place-value-cards');
  t.press('place2');
  t.tap('d3');
  t.press('place1');
  t.tap('d4');
  t.press('place0');
  t.tap('d2');
  const s = t.save();
  assert.deepEqual(s.rail, ['300', '40', '2']);
  assert.equal(s.number, '342');
  assert.equal(s.top, '342', 'the zeros are covered');
  // a second card of the same place replaces the first
  t.tap('d7');
  assert.equal(t.save().number, '347');
});
await check('expanded form pulls the cards into rows; collapsing reads the number again', async () => {
  const t = await load('place-value-cards');
  t.el('num').value = '507.03';
  t.el('num').onkeydown({ key: 'Enter' });
  assert.deepEqual(t.save().rail, ['500', '7', '0.03']);
  t.press('expandBtn');
  assert.equal(t.save().expanded, true);
  t.press('recordBtn');
  assert.match(t.el('rec').innerHTML, /500 \+ 7 \+ 0\.03/);
  t.press('expandBtn');
  assert.equal(t.save().top, '50703');
});
await check('drag a card to the rail, off it to stay loose, and tap it back', async () => {
  const t = await load('place-value-cards');
  t.press('place1');
  t.drag('d6', 'rail');
  assert.deepEqual(t.save().rail, ['60']);
  t.drag('rail60', 'desk');
  assert.deepEqual(t.save().loose, ['60']);
  assert.deepEqual(t.save().rail, []);
  t.tap('loose60');
  assert.deepEqual(t.save().rail, ['60']);
  t.tap('rail60');
  assert.deepEqual(t.save().rail, []);
});
done();
