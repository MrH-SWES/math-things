// Pattern Blocks, with no browser: the blocks, the outlines, snapping and turning.
//   node garden/tests/pattern-blocks.mjs
import { load, check, done, catalogued, assert, near, module, V3 } from './native-kit.mjs';
const { SHAPES, ORDER, OUTLINES, verts, overlaps, trayBlocked } = await module('pattern-blocks');

await check('pattern blocks: a floor tool in Geometry, held at the middle of the mat', async () => {
  catalogued('pattern-blocks', 'Pattern Blocks', 'Geometry', 'pivot');
  const t = await load('pattern-blocks');
  near(t.api.pivot().length(), 0, 1e-9, 'middle');
});
await check('six blocks with one edge, the classic angles, and fifteen outline choices built from whole blocks', () => {
  assert.deepEqual(ORDER, ['hexagon', 'trapezoid', 'rhombus', 'triangle', 'square', 'thin']);
  for (const k of ORDER) {
    const v = SHAPES[k].local;
    const edges = v.map((a, i) => Math.hypot(v[(i + 1) % v.length].x - a.x, v[(i + 1) % v.length].y - a.y));
    assert.ok(edges.some((e) => Math.abs(e - 1) < 1e-9), k + ' has a unit edge');
  }
  assert.deepEqual(SHAPES.hexagon.angles, [120, 120, 120, 120, 120, 120]);
  assert.deepEqual(SHAPES.triangle.angles, [60, 60, 60]);
  assert.deepEqual(SHAPES.thin.angles.slice().sort((a, b) => a - b), [30, 30, 150, 150]);
  assert.deepEqual(SHAPES.trapezoid.angles.slice().sort((a, b) => a - b), [60, 60, 120, 120]);
  assert.equal(OUTLINES.length, 15);
  assert.equal(OUTLINES[0], null);
  assert.deepEqual(OUTLINES.slice(1).map((o) => o.name), ['hexagon', 'large triangle', 'large rhombus', 'large square', 'large hexagon', 'star', 'flower', 'butterfly', 'comet', 'crown', 'lightning', 'branching crystal', 'staircase', 'bridge']);
  // every tiled outline's own solution lies inside it and nowhere across its rim
  for (const o of OUTLINES.filter((o) => o?.solution)) for (const s of o.solution) assert.ok(!trayBlocked(verts(s.type, s.x, s.y, s.rot), o.local), o.name);
});
await check('touching blocks do not overlap; stacked ones do', () => {
  const a = verts('square', 0, 0, 0),
    b = verts('square', 1, 0, 0),
    c = verts('square', 0.5, 0, 0);
  assert.equal(overlaps(a, b), false);
  assert.equal(overlaps(a, c), true);
});
await check('tap a well: a block comes out on the mat and is picked; drag it near another and it settles edge to edge', async () => {
  const t = await load('pattern-blocks');
  t.tap('w_square');
  t.tap('w_square');
  const [a, b] = t.save().pieces;
  assert.ok(a && b);
  assert.equal(t.save().selected, 1);
  t.drag('p1', t.tg('p0').clone().add({ x: 1.15, y: 0.1, z: 0 }));
  const s = t.save().pieces;
  near(s[1].x - s[0].x, 1, 1e-6, 'side by side');
  near(s[1].y - s[0].y, 0, 1e-6, 'lined up');
});
await check('a block let go on another stays there, propped up, until it is nudged or the way clears; pulled back to the wells it is put away', async () => {
  const t = await load('pattern-blocks');
  t.api.put('hexagon', 4, 2);
  t.api.put('triangle', -4, 2);
  t.drag('p1', 'p0');
  near(t.save().pieces[1].x, 4, 0.05, 'it stays where it was let go');
  assert.equal(t.save().pieces[1].loose, true, 'propped up, not lying flat');
  assert.ok(t.tg('p1').z > t.tg('p0').z + 0.25, 'on top of the hexagon');
  t.drag('p1', new V3(5.7, 2.6, 0.62));
  assert.equal(t.save().pieces[1].loose, undefined, 'nudged off, it lies flat again');
  t.drag('p1', 'p0');
  t.drag('p0', new V3(-3, 1, 0.3));
  assert.equal(t.save().pieces[1].loose, undefined, 'and it drops flat when the hexagon is taken from under it');
  t.drag('p1', 'w_thin');
  assert.equal(t.save().pieces.length, 1);
  t.drag('w_rhombus', 'mid');
  assert.equal(t.save().pieces.length, 2);
  assert.equal(t.save().pieces[1].type, 'rhombus');
});
await check('turn by the bead in 30° steps; R and Shift+R; the eye shows angles; the outlines turn over', async () => {
  const t = await load('pattern-blocks');
  t.api.put('square', 4, 2);
  t.tap('p0');
  assert.equal(t.save().selected, 0);
  const h = t.tg('handle');
  t.drag('handle', h.clone().set(4 - 2, 2, h.z));
  assert.equal(t.save().pieces[0].rot, 90);
  t.key('r');
  assert.equal(t.save().pieces[0].rot, 120);
  t.key('R', { shiftKey: true });
  assert.equal(t.save().pieces[0].rot, 90);
  t.press('recordBtn');
  assert.equal(t.save().record, true);
  t.press('nextOutline');
  assert.equal(t.save().outline, 'hexagon');
  t.press('prevOutline');
  t.press('prevOutline');
  assert.equal(t.save().outline, 'bridge');
});
await check('fill the hexagon outline with two trapezoids; a block across its rim stays propped there until nudged in', async () => {
  const t = await load('pattern-blocks');
  t.press('nextOutline');
  const o = OUTLINES[1];
  // the outline's two halves, each a trapezoid
  t.api.put('trapezoid', 4, -3);
  t.drag('p0', new V3(0.05, H() / 2 + 0.08, 0.3));
  const p = t.save().pieces[0];
  assert.ok(!trayBlocked(verts('trapezoid', p.x, p.y, p.rot), o.local), 'inside the tray');
  near(p.y, Math.sqrt(3) / 4, 1e-3, 'the top half, its long side across the middle');
  near(p.x, 0, 1e-3, 'centred');
  t.api.put('square', 4, 3);
  t.drag('p1', new V3(1, 0, 0.3));
  near(t.save().pieces[1].x, 1, 0.05, 'left where it was let go');
  assert.equal(t.save().pieces[1].loose, true, 'propped across the rim');
  t.api.put('trapezoid', 4, 3, 180);
  t.drag('p2', new V3(0, 0, 0.3));
  assert.equal(t.save().pieces[2].loose, true, 'let go in the middle, it covers part of the top half');
  t.drag('p2', new V3(0.05, -H() / 2 + 0.05, t.tg('p2').z));
  assert.equal(t.save().pieces[2].loose, undefined, 'one nudge and the bottom half takes it');
  near(t.save().pieces[2].y, -Math.sqrt(3) / 4, 1e-3, 'the hexagon is whole');
});
function H() { return Math.sqrt(3) / 2; }
await check('keys: 1–6 take a block, Tab picks, arrows slide, Delete puts away', async () => {
  const t = await load('pattern-blocks');
  t.key('4');
  t.key('5');
  assert.deepEqual(t.save().pieces.map((p) => p.type), ['triangle', 'square']);
  t.key('Tab');
  assert.equal(t.save().selected, 0);
  const x = t.save().pieces[0].x;
  t.key('ArrowLeft', { shiftKey: true });
  near(t.save().pieces[0].x, x - 1, 1e-9, 'an edge left');
  t.key('Delete');
  assert.equal(t.save().pieces.length, 1);
  t.press('clearBtn');
  assert.equal(t.save().pieces.length, 0);
});
done();
