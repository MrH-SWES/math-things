// Geo Lab, with no browser: one card of dots, rods pulled out of it, and what they do to each other.
//   node garden/tests/geo-lab.mjs
import { load, check, done, catalogued, assert, near, module, V3 } from './native-kit.mjs';
const { lattice, arrange, angleType, wholeDegrees, classifyQuad, nameShape, toEdge, kindOf, W, H } = await module('geo-lab');

const rod = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, p: { x: ax, y: ay }, q: { x: bx, y: by } });
const P = (...l) => l.map(([x, y]) => ({ x, y }));
const V = Math.sqrt(3) / 2;
const kinds = (t) => t.save().rods.map((r) => r[2]);

await check('a floor tool in Geometry, zero at the front-left dot, 80 cm by 60 cm of dots', async () => {
  catalogued('geo-lab', 'Geo Lab', 'Geometry', 'zero');
  const t = await load('geo-lab');
  near(t.api.zero().length(), 0, 1e-9, 'corner');
  near(t.tg('d8_0').x, W, 1e-9, 'width');
  near(t.tg('d0_6').y, H, 1e-9, 'depth');
  assert.ok(!/>(Lines|Angles|Triangles|Quadrilaterals)</.test(t.html()), 'no word tabs');
});
await check('pure geometry: angle names, whole degrees that still add up, edges of the card', () => {
  assert.deepEqual([45, 90, 120, 180].map(angleType), ['acute', 'right', 'obtuse', 'straight']);
  assert.deepEqual(wholeDegrees([63.435, 53.13, 63.435]), [63, 54, 63], 'equal angles stay equal');
  assert.deepEqual(wholeDegrees([20.4, 30.4, 129.2]).reduce((a, b) => a + b), 180);
  near(toEdge({ x: 2, y: 2 }, { x: 1, y: 0 }), 6.55, 1e-9, 'to the right edge');
  assert.deepEqual([kindOf({}), kindOf({ ea: true }), kindOf({ ea: true, eb: true })], ['line segment', 'ray', 'line']);
});
await check('pure geometry: every triangle on both faces has whole degrees that add to 180', () => {
  for (const face of ['square', 'triangle']) {
    const g = lattice(face).filter((d) => d.r < 5 && d.c < 6);
    for (const b of g) for (const c of g) {
      const a = g[0], area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
      if (area < 0.4) continue;
      const s = arrange([rod(a.x, a.y, b.x, b.y), rod(b.x, b.y, c.x, c.y), rod(c.x, c.y, a.x, a.y)]).shapes;
      assert.equal(s.length, 1);
      assert.equal(s[0].corners.length, 3);
      const w = wholeDegrees(s[0].corners.map((k) => k.deg));
      assert.equal(w[0] + w[1] + w[2], 180);
      s[0].corners.forEach((k, i) => assert.ok(Math.abs(k.deg - w[i]) < 1, 'never off by a whole degree'));
      // a corner that only rounds to 90 is not called right
      s[0].corners.forEach((k) => angleType(k.deg) === 'right' && near(k.deg, 90, 1e-6, 'exactly 90'));
    }
  }
});
await check('pure geometry: shapes named exactly; a side a little off parallel is not parallel', () => {
  assert.equal(classifyQuad(P([0, 0], [2, 0], [2, 2], [0, 2])), 'square');
  assert.equal(classifyQuad(P([1, 0], [2, 1], [1, 2], [0, 1])), 'square');
  assert.equal(classifyQuad(P([0, 0], [3, 0], [3, 2], [0, 2])), 'rectangle');
  assert.equal(classifyQuad(P([0, 0], [2, 0], [3, 2 * V], [1, 2 * V])), 'rhombus');
  assert.equal(classifyQuad(P([0, 0], [3, 0], [4, 1], [1, 1])), 'parallelogram');
  assert.equal(classifyQuad(P([0, 0], [4, 0], [3, 1], [1, 1])), 'trapezoid');
  assert.equal(classifyQuad(P([1, 0], [2, 1], [1, 4], [0, 1])), 'kite');
  assert.equal(classifyQuad(P([0, 0], [8, 0], [8, 5], [0, 6])), 'trapezoid');
  assert.equal(classifyQuad(P([0, 0], [8, 1], [8, 5], [0, 6])), 'trapezoid');
  assert.equal(classifyQuad(P([0, 0], [8, 1], [7, 5], [0, 6])), 'quadrilateral');
});
await check('pure geometry: rods that cross or run into each other still close a shape', () => {
  // three long rods crossing: the triangle in the middle, no ends touching
  const three = arrange([rod(0, 1, 8, 1), rod(1, 0, 5, 6), rod(7, 0, 3, 6)]);
  assert.equal(three.shapes.length, 1);
  assert.equal(three.shapes[0].corners.length, 3);
  // a square with one diagonal is two triangles; with both, four
  const sq = [rod(0, 0, 2, 0), rod(2, 0, 2, 2), rod(2, 2, 0, 2), rod(0, 2, 0, 0)];
  assert.deepEqual(arrange([...sq, rod(0, 0, 2, 2)]).shapes.map((s) => nameShape(s.corners)), ['isosceles right triangle', 'isosceles right triangle']);
  assert.equal(arrange([...sq, rod(0, 0, 2, 2), rod(2, 0, 0, 2)]).shapes.length, 4);
  // a side made of two rods end to end is one side; a loose end changes nothing
  const [t] = arrange([rod(0, 0, 1, 0), rod(1, 0, 3, 0), rod(3, 0, 0, 3), rod(0, 3, 0, 0), rod(0, 3, 4, 5)]).shapes;
  assert.equal(nameShape(t.corners), 'isosceles right triangle');
  // rods lying on top of each other, or side by side, close nothing
  assert.equal(arrange([rod(0, 0, 4, 0), rod(2, 0, 6, 0), rod(0, 1, 6, 1)]).shapes.length, 0);
  // two lines laid along each other share every point on them, so a shape resting there still closes once
  const long = (ax, bx) => ({ a: { x: ax, y: 0 }, b: { x: bx, y: 0 }, p: { x: -1, y: 0 }, q: { x: 9, y: 0 } });
  assert.equal(arrange([long(0, 3), long(2, 5), rod(2, 0, 4, 2), rod(4, 2, 5, 0)]).shapes.length, 1);
});

await check('first move: press a dot, pull to another, and the line is there', async () => {
  const t = await load('geo-lab');
  assert.equal(t.save().inviting, true);
  t.drag('d2_2', 'd6_3');
  assert.deepEqual(t.save().rods, [['2_2', '6_3', 'line segment']]);
  assert.equal(t.save().inviting, false);
});
await check('tapping two dots makes the same line; four taps make two, not four loose points', async () => {
  const t = await load('geo-lab');
  t.tap('d1_1');
  assert.deepEqual([t.save().points, t.save().note.text], [['1_1'], 'point']);
  t.tap('d5_1');
  t.tap('d1_4');
  t.tap('d5_4');
  assert.equal(t.save().rods.length, 2);
  assert.deepEqual(t.save().parallel, [2]);
});
await check('a mis-tap lifts off with a second tap; pulling back to the start draws nothing', async () => {
  const t = await load('geo-lab');
  t.tap('d3_3');
  t.tap('d3_3');
  assert.deepEqual([t.save().points.length, t.save().inviting], [0, false]);
  const { x, y } = t.screen(t.tg('d3_3'));
  t.fire('pointerdown', { clientX: x, clientY: y });
  t.fire('pointermove', { clientX: x + 60, clientY: y });
  t.fire('pointermove', { clientX: x + 2, clientY: y });
  t.fire('pointerup', { clientX: x + 2, clientY: y });
  assert.equal(t.save().rods.length, 0);
  t.drag('d3_3', 'off');
  assert.equal(t.save().rods.length, 0);
});
await check('the arrow past an end makes a ray, both make a line; push an arrowhead in and it is a segment again', async () => {
  const t = await load('geo-lab');
  t.drag('d2_2', 'd4_2');
  t.tap('arrow0b');
  assert.deepEqual(kinds(t), ['ray']);
  assert.equal(t.save().note.text, 'ray');
  t.drag('arrow0a', 'd0_2');
  assert.deepEqual(kinds(t), ['line']);
  near(t.tg('tip0b').x, W + 0.55, 1e-6, 'runs to the edge');
  t.drag('tip0b', 'd5_2');
  assert.deepEqual(kinds(t), ['ray']);
  t.tap('tip0a');
  assert.deepEqual(kinds(t), ['line segment']);
});
await check('lines that did not touch meet once they run on, and the crossing closes a triangle', async () => {
  const t = await load('geo-lab');
  t.drag('d1_1', 'd7_1');
  t.drag('d1_1', 'd2_2');
  t.drag('d7_1', 'd6_2');
  assert.deepEqual(t.save().shapes, []);
  t.tap('arrow2b');
  t.tap('rod1m');
  t.tap('arrow1b');
  assert.deepEqual(t.save().shapes, ['isosceles right triangle']);
});
await check('rods that share a point make an angle: blue, a square corner exactly at 90°, green; the hinge holds', async () => {
  const t = await load('geo-lab');
  t.drag('d3_1', 'd7_1');
  t.drag('d3_1', 'd6_4');
  const one = () => t.save().angles.map((a) => [a.type, a.degrees]);
  assert.deepEqual(one(), [['acute', 45]]);
  t.drag('rod1b', new V3(2.4, 3.4, 0));
  assert.deepEqual(t.save().rods[1], ['3_1', '3_4', 'line segment']);
  assert.deepEqual(one(), [['right', 90]]);
  assert.equal(t.save().note.text, 'right angle');
  t.drag('rod1b', new V3(1, 2.4, 0));
  assert.equal(t.save().angles[0].type, 'obtuse');
  // a third rod splits an angle into two that add up to it
  const whole = t.save().angles[0].degrees;
  t.drag('d3_1', 'd4_4');
  const parts = t.save().angles.map((a) => a.degrees);
  assert.equal(parts.length, 2);
  assert.ok(Math.abs(parts[0] + parts[1] - whole) <= 1);
});
await check('a rod standing on another makes two angles; rods that only cross square get a square corner', async () => {
  const t = await load('geo-lab');
  t.drag('d1_1', 'd7_1');
  t.drag('d4_1', 'd6_3');
  assert.deepEqual(t.save().angles.map((a) => a.degrees).sort((a, b) => a - b), [45, 135]);
  t.press('clearBtn');
  t.drag('d1_3', 'd7_3');
  t.drag('d4_1', 'd4_5');
  const s = t.save();
  assert.deepEqual(s.angles.map((a) => [a.type, a.bare]), [['right', true]]);
  assert.equal(s.note.text, 'perpendicular segments');
});
await check('three rods close a triangle, its corners add to 180 while a corner is dragged; a rod off the card is gone', async () => {
  const t = await load('geo-lab');
  t.press('recordBtn');
  t.drag('d1_1', 'd6_1');
  t.drag('d6_1', 'd3_5');
  t.drag('d3_5', 'd1_1');
  let s = t.save();
  assert.deepEqual(s.shapes, ['isosceles acute triangle']);
  assert.equal(s.note.whole.reduce((a, b) => a + b), 180);
  assert.ok(t.api.bounds().max.y > 8, 'the ledge is out');
  // swing a side near the top corner: the corner moves and the triangle stays joined
  t.drag('rod1b', new V3(1.6, 4.2, 0));
  s = t.save();
  assert.deepEqual(s.shapes, ['scalene right triangle']);
  assert.equal(s.note.whole.reduce((a, b) => a + b), 180);
  t.drag('rod0m', 'off');
  assert.equal(t.save().rods.length, 2);
  assert.deepEqual(t.save().shapes, []);
  t.press('undoBtn');
  assert.equal(t.save().shapes.length, 1);
});
await check('hold a rod by its middle and it slides without turning, still parallel', async () => {
  const t = await load('geo-lab');
  t.drag('d1_1', 'd4_2');
  t.drag('d1_4', 'd4_5');
  assert.equal(t.save().note.text, 'parallel segments');
  t.drag('rod1m', new V3(5.5, 3.5, 0));
  assert.deepEqual(t.save().rods[1].slice(0, 2), ['4_3', '7_4']);
  assert.deepEqual(t.save().parallel, [2]);
});
await check('turn the card over: triangle dots give exact 60s, and each face keeps its work', async () => {
  const t = await load('geo-lab');
  t.drag('d1_1', 'd4_1');
  t.press('turnBtn');
  assert.deepEqual([t.save().face, t.save().rods.length, t.save().other], ['triangle', 0, 1]);
  t.drag('d1_0', 'd5_0');
  t.drag('d5_0', 'd3_4');
  t.drag('d3_4', 'd1_0');
  const s = t.save();
  assert.deepEqual(s.shapes, ['equilateral triangle']);
  assert.deepEqual(s.angles.map((a) => a.degrees), [60, 60, 60]);
  t.press('turnBtn');
  assert.deepEqual([t.save().face, t.save().rods.length], ['square', 1]);
});
await check('undo steps back through everything, clear included; a full card refuses one more', async () => {
  const t = await load('geo-lab');
  t.drag('d0_0', 'd4_0');
  t.tap('arrow0b');
  t.press('clearBtn');
  assert.deepEqual([t.save().rods.length, t.save().inviting], [0, true]);
  t.press('undoBtn');
  assert.deepEqual(kinds(t), ['ray']);
  t.press('undoBtn');
  assert.deepEqual(kinds(t), ['line segment']);
  t.press('undoBtn');
  assert.equal(t.save().rods.length, 0);
  t.press('undoBtn');
  for (let i = 0; i < 33; i++) t.drag(`d${i % 8}_${Math.floor(i / 8)}`, `d${(i % 8) + 1}_${Math.floor(i / 8)}`);
  assert.equal(t.save().rods.length, 30);
});
await check('keys: walk the dots, join two, run an end on, take the rod off', async () => {
  const t = await load('geo-lab');
  t.key('ArrowRight');
  t.key('Enter');
  for (const k of ['ArrowRight', 'ArrowRight', 'ArrowUp', 'Enter', ']']) t.key(k);
  assert.deepEqual(t.save().rods, [['2_4', '4_5', 'ray']]);
  t.key('Delete');
  assert.equal(t.save().rods.length, 0);
  t.key('t');
  assert.equal(t.save().face, 'triangle');
});
done();
