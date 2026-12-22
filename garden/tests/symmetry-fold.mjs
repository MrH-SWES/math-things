// Symmetry Fold, with no browser: the crease, the fold, the pencil and the shapes.
//   node garden/tests/symmetry-fold.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { SHAPES, half, mirror, across, L } = await module('symmetry-fold');

await check('symmetry fold: a floor tool in Geometry, held at the middle of the sheet', async () => {
  catalogued('symmetry-fold', 'Symmetry Fold', 'Geometry', 'pivot');
  const t = await load('symmetry-fold');
  near(t.api.pivot().length(), 0, 1e-9, 'middle');
  assert.equal(L, 6);
});
await check('the crease cuts the sheet in two and mirrors across itself', () => {
  assert.equal(half(90, 1).length, 4);
  near(across(90, { x: -0.2, y: 0 }), 0.2, 1e-12, 'left of a vertical crease is on the + side');
  const m = mirror(90, { x: 0.3, y: 0.1 });
  near(m.x, -0.3, 1e-12, 'x flips');
  near(m.y, 0.1, 1e-12, 'y stays');
  const d = mirror(45, { x: 0.3, y: 0 });
  near(d.x, 0, 1e-12, 'diagonal');
  near(d.y, 0.3, 1e-12, 'diagonal');
  assert.equal(SHAPES.length, 6);
});
await check('pencil a mark, fold by the tab (it turns right over), unfold; a mark on the folded half lands on its mirror', async () => {
  const t = await load('symmetry-fold');
  t.drag('right', 'rightHigh');
  assert.equal(t.save().strokes.length, 1);
  t.tap('tabPlus');
  t.settle();
  assert.equal(t.save().folded, true);
  near(t.save().s, -1, 1e-9, 'flat on the other half');
  // the + half (left of the vertical crease) is folded over onto the right: a dot drawn there goes on its back
  t.tap('right');
  const dot = t.save().strokes[1][0];
  near(dot[0], -0.3, 1e-3, 'mirrored across');
  t.tap('tabPlus');
  t.settle();
  assert.equal(t.save().folded, false);
});
await check('turn the crease by its bead in 15° steps; F and the button fold; [ ] turn', async () => {
  const t = await load('symmetry-fold');
  t.drag('beadA', 'upRight');
  assert.equal(t.save().angle, 45);
  t.key('[');
  assert.equal(t.save().angle, 60);
  t.key('f');
  t.settle();
  assert.equal(t.save().folded, true);
  t.press('foldBtn');
  t.settle();
  assert.equal(t.save().folded, false);
});
await check('shapes from the wells sit across the crease; the hand slides them and a near-middle drop settles', async () => {
  const t = await load('symmetry-fold');
  t.tap('well2');
  assert.deepEqual(t.save().shapes, [{ name: 'equilateral triangle', x: 0, y: 0 }]);
  t.press('handBtn');
  t.drag('mid', 'left');
  near(t.save().shapes[0].x, -0.3, 1e-3, 'slid');
  t.drag('left', 'nearMid');
  assert.deepEqual(t.save().shapes[0], { name: 'equilateral triangle', x: 0, y: 0 });
  t.press('gridBtn');
  assert.equal(t.save().grid, true);
  t.press('clearBtn');
  assert.equal(t.save().shapes.length, 0);
});
done();
