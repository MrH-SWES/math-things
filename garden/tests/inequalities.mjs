// Inequalities, with no browser: the bead, the ray, the ranges and the record.
//   node garden/tests/inequalities.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { inequality } = await module('inequalities');

await check('inequalities: an Upper Garden floor tool, zero at 0 on the line, an open bead at 3 shaded right', async () => {
  const e = catalogued('inequalities', 'Inequalities', 'Tiles and lines', 'zero');
  assert.ok(e.upper);
  const t = await load('inequalities');
  near(t.api.zero().length(), 0, 1e-9, '0');
  assert.equal(t.save().text, 'x > 3');
  assert.equal(inequality({ v: -4, closed: true, right: false }), 'x ≤ −4');
  near(t.tg('v5').x, 5, 1e-9, 'one unit to a whole number');
});
await check('tap the bead to fill it; tap the ray to turn it; drag the bead along the line', async () => {
  const t = await load('inequalities');
  t.tap('bead');
  assert.equal(t.save().text, 'x ≥ 3');
  t.tap('ray');
  assert.equal(t.save().text, 'x ≤ 3');
  t.drag('bead', 'vm6');
  assert.equal(t.save().text, 'x ≤ −6');
  t.key('ArrowRight');
  t.key(' ');
  t.key('d');
  assert.equal(t.save().text, 'x > −5');
});
await check('the 0 to 20 line keeps the bead if it fits, or moves it to the nearer end', async () => {
  const t = await load('inequalities');
  t.drag('bead', 'vm8');
  t.press('rangeBtn');
  assert.deepEqual(t.save().range, [0, 20]);
  assert.equal(t.save().v, 0);
  t.drag('bead', 'v17');
  assert.equal(t.save().v, 17);
  t.press('rangeBtn');
  assert.equal(t.save().v, 10);
  t.press('clearBtn');
  assert.equal(t.save().text, 'x > 3');
});
done();
