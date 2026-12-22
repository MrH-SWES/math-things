// Solids, with no browser: which shapes stack, which roll, tipping, the wells.
//   node garden/tests/solids.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { SOLIDS, KINDS } = await module('solids');

await check('solids: a floor tool in Geometry, held at the middle of the mat; the cube is a litre', async () => {
  catalogued('solids', 'Solids', 'Geometry', 'pivot');
  const t = await load('solids');
  near(t.api.pivot().length(), 0, 1e-9, 'middle');
  const g = SOLIDS.cube.geo();
  g.computeBoundingBox();
  near(g.boundingBox.max.x - g.boundingBox.min.x, 1, 1e-6, 'one unit');
  assert.deepEqual(KINDS, ['cube', 'box', 'sphere', 'cylinder', 'cone', 'pyramid']);
  assert.deepEqual(t.save().solids.map((s) => s.kind), ['cube', 'cylinder', 'cone']);
});
await check('a cube let go on the cube stacks; on the cone it slides off beside it', async () => {
  const t = await load('solids');
  t.tap('w_cube');
  const n = t.save().solids.length - 1;
  t.drag('s' + n, 's0');
  const s = t.save().solids;
  near(s[n].z, 1, 1e-6, 'on top of the cube');
  t.drag('s' + n, 's2');
  const c = t.save().solids;
  near(c[n].z, 0, 1e-6, 'slid off the cone, on the mat');
});
await check('tap tips a shape onto its side: an upright cylinder holds a cube, a lying one does not', async () => {
  const t = await load('solids');
  t.tap('s1');
  assert.equal(t.save().solids[1].lying, true);
  t.tap('w_cube');
  const n = t.save().solids.length - 1;
  t.drag('s' + n, 's1');
  near(t.save().solids[n].z, 0, 1e-6, 'a lying cylinder is round on top');
  t.drag('s' + n, 'right');
  t.tap('s1');
  assert.equal(t.save().solids[1].lying, false);
  t.drag('s' + n, 's1');
  near(t.save().solids[n].z, 1.1, 1e-6, 'an upright cylinder is flat on top');
});
await check('pull a shape back over the wells to put it away; keys and the reset', async () => {
  const t = await load('solids');
  t.drag('s0', 'w_box');
  assert.equal(t.save().solids.length, 2);
  t.key('3');
  assert.equal(t.save().solids.at(-1).kind, 'sphere');
  t.key(' ');
  t.key('Delete');
  assert.equal(t.save().solids.length, 2);
  t.press('clearBtn');
  assert.equal(t.save().solids.length, 0);
});
done();
