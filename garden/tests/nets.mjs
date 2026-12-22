// Nets, with no browser: the three solids, their measurements, folding and the faces' areas.
//   node garden/tests/nets.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { areas } = await module('nets');

await check('nets: an Upper Garden floor tool, pivot in the middle, a 4 by 2 by 3 box folded', async () => {
  const e = catalogued('nets', 'Nets', 'Shapes and solids', 'pivot');
  assert.ok(e.upper);
  const t = await load('nets');
  near(t.api.pivot().length(), 0, 1e-9, 'middle');
  assert.equal(t.save().kind, 'box');
  assert.equal(t.save().t, 0);
  assert.equal(areas('box', { L: 4, W: 2, H: 3 }), '8 + 8 + 12 + 12 + 6 + 6 = 52');
  assert.equal(areas('pyramid', { B: 4, S: 3 }), '16 + 6 + 6 + 6 + 6 = 40');
  assert.equal(areas('prism', { L: 5, B: 6, S: 5 }), '30 + 25 + 25 + 12 + 12 = 104');
  assert.equal(areas('prism', { L: 2, B: 2, S: 2 }), '4 + 4 + 4 + 1.7 + 1.7 ≈ 15.4');
});
await check('tap the solid to open it flat, and again to fold it; the buttons step the fold', async () => {
  const t = await load('nets');
  t.tap('solid');
  assert.equal(t.save().t, 1);
  t.tap('front');
  assert.equal(t.save().t, 0);
  t.press('openBtn');
  t.press('openBtn');
  near(t.save().t, 1 / 3, 1e-3);
  t.key('ArrowDown');
  near(t.save().t, 1 / 6, 1e-3);
  t.key(' ');
  assert.equal(t.save().t, 1, 'Space opens it all the way from less than halfway');
});
await check('drag the solid down to open it and sideways to turn it', async () => {
  const t = await load('nets');
  const s = t.screen(t.tg('solid'));
  t.fire('pointerdown', { clientX: s.x, clientY: s.y });
  t.fire('pointermove', { clientX: s.x + 60, clientY: s.y + 40 });
  t.fire('pointermove', { clientX: s.x + 120, clientY: s.y + 80 });
  t.fire('pointerup', { clientX: s.x + 120, clientY: s.y + 80 });
  near(t.save().t, 0.5, 1e-3);
  near(t.save().yaw, 0.5, 1e-2);
});
await check('choose a solid and change it; the slant always stays longer than half the base', async () => {
  const t = await load('nets');
  t.press('kind_pyramid');
  assert.equal(t.save().kind, 'pyramid');
  assert.ok(t.el('dim2g').hidden, 'a pyramid has two measurements');
  t.press('dim1Less');
  assert.equal(t.save().dims.S, 3, 'S stays above B/2');
  t.press('dim0More');
  t.press('dim0More');
  assert.deepEqual(t.save().dims, { B: 6, S: 4 }, 'the slant grows with the base');
  t.press('recordBtn');
  assert.equal(t.save().areas, '36 + 12 + 12 + 12 + 12 = 84');
  t.press('kind_box');
  assert.deepEqual(t.save().dims, { L: 4, W: 2, H: 3 }, 'each solid keeps its own measurements');
  assert.ok(!t.el('dim2g').hidden);
});
done();
