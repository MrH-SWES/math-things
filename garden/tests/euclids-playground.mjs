// Euclid's Playground, with no browser: pins, the straightedge, the compass, snapping and the marks.
//   node garden/tests/euclids-playground.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { intersections } = await module('euclids-playground');

await check("euclid's playground: an Upper Garden floor tool, pivot in the middle, an empty board", async () => {
  const e = catalogued('euclids-playground', 'Euclid’s Playground', 'Shapes and solids', 'pivot');
  assert.ok(e.upper);
  const t = await load('euclids-playground');
  near(t.api.pivot().length(), 0, 1e-9);
  assert.deepEqual([t.save().points, t.save().segments, t.save().circles], [0, 0, 0]);
  const A = { x: -1, y: 0 },
    B = { x: 1, y: 0 };
  const xs = intersections([], [{ p1: A, p2: B }, { p1: B, p2: A }]);
  near(Math.abs(xs[0].y), Math.sqrt(3), 1e-9, 'two equal circles cross at the third corner');
});
await check('the construction of an equilateral triangle: three equal sides, three 60° angles', async () => {
  const t = await load('euclids-playground');
  t.press('tool_segment');
  t.drag('gm2_0', 'g2_0');
  assert.equal(t.save().segments, 1);
  t.press('tool_circle');
  t.drag('gm2_0', 'g2_0');
  t.drag('g2_0', 'gm2_0');
  assert.equal(t.save().circles, 2);
  const top = Object.entries(t.api.targets()).find(([k, p]) => k[0] === 'i' && p.y > 3)[1];
  near(top.y, 2 * Math.sqrt(3), 1e-6);
  t.press('tool_segment');
  t.drag('p0', top);
  t.drag('p1', top);
  const s = t.save();
  assert.equal(s.points, 3);
  assert.equal(s.segments, 3);
  assert.deepEqual(s.equal, [3], 'three equal sides');
  assert.deepEqual(s.angles.sort(), [60, 60, 60]);
});
await check('a pin snaps to the base line and to points nearby; the eraser takes away what it touches', async () => {
  const t = await load('euclids-playground');
  t.tap(t.api.targets().g1_0.clone().setY(0.2));
  assert.equal(t.save().points, 1);
  near(t.api.targets().p0.y, 0, 1e-9, 'on the base line');
  t.tap(t.api.targets().p0.clone().setX(1.2));
  assert.equal(t.save().points, 1, 'snapped to the pin already there');
  t.press('tool_segment');
  t.drag('p0', 'g3_2');
  t.drag('g3_0', 'g3_2');
  assert.deepEqual([t.save().points, t.save().segments], [3, 2]);
  t.key('e');
  t.tap('g3_1');
  assert.equal(t.save().segments, 1, 'the upright segment is gone');
  t.tap('p0');
  assert.deepEqual([t.save().points, t.save().segments], [2, 0], 'a pin takes its segments with it');
  t.press('mark_len');
  assert.equal(t.save().marks.len, false);
  t.press('clearBtn');
  assert.equal(t.save().points, 0);
});
done();
