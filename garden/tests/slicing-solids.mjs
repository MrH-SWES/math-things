// Slicing Solids, with no browser: the six solids, the cut's shape and the controls.
//   node garden/tests/slicing-solids.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { hull } = await module('slicing-solids');

await check('slicing solids: an Upper Garden floor tool, pivot at the turntable, a box cut level', async () => {
  const e = catalogued('slicing-solids', 'Slicing Solids', 'Shapes and solids', 'pivot');
  assert.ok(e.upper);
  const t = await load('slicing-solids');
  near(t.api.pivot().length(), 0, 1e-9);
  assert.deepEqual([t.save().kind, t.save().h, t.save().tilt, t.save().sides], ['box', 45, 0, 4]);
  assert.equal(hull([[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0.5], [0.5, 0]]).length, 4);
});
await check('the cut takes the shape the solid and the tilt make', async () => {
  const t = await load('slicing-solids');
  for (let i = 0; i < 3; i++) t.key('ArrowLeft');
  near(t.save().yaw, 0, 1e-9, 'square to the viewer');
  t.press('kind_triprism');
  t.api.setCut(50, 0);
  assert.equal(t.save().sides, 4, 'a level cut through a lying prism is a rectangle');
  t.api.setCut(50, 90);
  assert.equal(t.save().sides, 3, 'an upright cut across it is a triangle');
  t.press('kind_pyramid');
  t.api.setCut(30, 0);
  assert.equal(t.save().sides, 4, 'a level cut through a pyramid is a square');
  t.api.setCut(85, 90);
  assert.equal(t.save().sides, 4, 'an upright cut along a base edge is a trapezoid');
  for (let i = 0; i < 4; i++) t.key('ArrowRight');
  t.api.setCut(92, 90);
  assert.equal(t.save().sides, 3, 'turned to face a corner, an upright cut near it is a triangle');
  for (let i = 0; i < 4; i++) t.key('ArrowLeft');
  t.press('kind_box');
  t.api.setCut(50, 45);
  assert.equal(t.save().sides, 4);
  t.press('kind_sphere');
  assert.equal(t.save().sides, 'curved');
});
await check('the buttons move and tilt the cut in steps; dragging the turntable turns the solid', async () => {
  const t = await load('slicing-solids');
  t.press('higher');
  assert.equal(t.save().h, 50);
  t.key('ArrowDown');
  assert.equal(t.save().h, 45);
  t.press('upright');
  t.press('upright');
  assert.equal(t.save().tilt, 30);
  t.key('[');
  assert.equal(t.save().tilt, 15);
  for (let i = 0; i < 8; i++) t.press('upright');
  assert.equal(t.save().tilt, 90);
  const y0 = t.save().yaw;
  const a = t.screen(t.tg('table'));
  t.fire('pointerdown', { clientX: a.x, clientY: a.y });
  t.fire('pointermove', { clientX: a.x + 60, clientY: a.y });
  t.fire('pointermove', { clientX: a.x + 120, clientY: a.y });
  t.fire('pointerup', { clientX: a.x + 120, clientY: a.y });
  near(t.save().yaw - y0, 1, 0.02);
});
done();
