// Geo Lab, with no browser: the four benches.
//   node garden/tests/geo-lab.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { crossPoint, triangle, classifyQuad, ordered, angleType, rhombille } = await module('geo-lab');

await check('geo lab: a floor tool in Geometry, zero at the front-left grid point', async () => {
  catalogued('geo-lab', 'Geo Lab', 'Geometry', 'zero');
  const t = await load('geo-lab');
  near(t.api.zero().length(), 0, 1e-9, 'corner');
  near(t.tg('g10_0').x, 10, 1e-9, 'a metre of grid');
});
await check('pure geometry: crossings, angle names, triangles, quadrilaterals', () => {
  assert.deepEqual(crossPoint({ a: { x: 0, y: 0 }, b: { x: 2, y: 2 } }, { a: { x: 0, y: 2 }, b: { x: 2, y: 0 } }), { x: 1, y: 1 });
  assert.equal(crossPoint({ a: { x: 0, y: 0 }, b: { x: 2, y: 0 } }, { a: { x: 2, y: 0 }, b: { x: 2, y: 2 } }), null);
  assert.deepEqual([angleType(45), angleType(90), angleType(120)], ['acute', 'right', 'obtuse']);
  const eqTri = triangle(60, 60);
  assert.equal(eqTri.bySides, 'equilateral');
  assert.equal(eqTri.angles[2], 60);
  assert.equal(triangle(90, 45).byAngles, 'right');
  assert.equal(triangle(90, 45).bySides, 'isosceles');
  assert.equal(triangle(30, 40).byAngles, 'obtuse');
  assert.deepEqual(triangle(100, 90), { sum: 190 });
  const sq = [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }];
  assert.equal(classifyQuad(sq).name, 'Square');
  assert.equal(classifyQuad([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 2 }, { x: 0, y: 2 }]).name, 'Rectangle');
  assert.equal(classifyQuad([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1.5, y: Math.sqrt(3) / 2 }, { x: 0.5, y: Math.sqrt(3) / 2 }]).name, 'Rhombus');
  assert.equal(classifyQuad([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 2, y: 1 }, { x: 1, y: 1 }]).name, 'Trapezoid');
  assert.equal(rhombille().length, 80);
  const segs = [[0, 1], [1, 2], [2, 3], [3, 0]].map(([i, j]) => ({ a: sq[i], b: sq[j] }));
  assert.equal(ordered(segs).length, 4);
});
await check('lines: points, a segment, a ray, a line; crossings', async () => {
  const t = await load('geo-lab');
  t.tap('g2_2');
  t.tap('g6_2');
  assert.deepEqual(t.save().t1.pts, [[2, 2], [6, 2]]);
  t.tap('g2_2');
  t.tap('g6_2');
  assert.deepEqual(t.save().t1.segs, ['segment']);
  t.tap('g6_2');
  t.tap('arrow0');
  assert.deepEqual(t.save().t1.segs, ['ray']);
  t.tap('g2_2');
  t.tap('arrow0');
  assert.deepEqual(t.save().t1.segs, ['line']);
  t.press('clearBtn');
  assert.equal(t.save().t1.pts.length, 0);
});
await check('angles: the vertex, then the arc, twice: 30° and 120° make a 90° angle; drag a ray', async () => {
  const t = await load('geo-lab');
  t.press('b_t2');
  t.tap('vertex');
  t.tap('deg30');
  t.tap('vertex');
  t.tap('deg120');
  assert.equal(t.save().t2.angle, 90);
  t.drag('ray1', 'deg150');
  assert.equal(t.save().t2.angle, 120);
});
await check('triangles: 60° at A and 60° at B close an equilateral triangle with 60° at C', async () => {
  const t = await load('geo-lab');
  t.press('b_t3');
  t.tap('A');
  assert.equal(t.save().t3.sel, 'A');
  t.tap('A60');
  t.tap('B');
  t.tap('B60');
  const s = t.save().t3;
  assert.deepEqual([s.a, s.b, s.c], [60, 60, 60]);
  assert.equal(s.name, 'equilateral acute');
  t.tap('B');
  t.drag('B90', 'B30');
  assert.equal(t.save().t3.b, 30);
  assert.equal(t.save().t3.c, 90);
});
await check('quadrilaterals: four corners on the alternating grid, joined, make a rhombus; a square from verticals', async () => {
  const t = await load('geo-lab');
  t.press('b_t4');
  for (const k of ['q2_0', 'q3_0', 'q3_1', 'q2_1']) t.tap(k);
  assert.equal(t.save().t4.pts.length, 4);
  const link = (a, b) => (t.tap(a), t.tap(b));
  link('q2_0', 'q3_0');
  link('q3_0', 'q3_1');
  link('q3_1', 'q2_1');
  link('q2_1', 'q2_0');
  assert.equal(t.save().t4.sides, 4);
  assert.equal(t.save().t4.name, 'Rhombus');
  t.press('recordBtn');
  assert.equal(t.save().record, true);
  t.press('clearBtn');
  for (const k of ['q1_0', 'q3_0', 'q3_2', 'q1_2']) t.tap(k);
  link('q1_0', 'q3_0');
  link('q3_0', 'q3_2');
  link('q3_2', 'q1_2');
  link('q1_2', 'q1_0');
  assert.equal(t.save().t4.name, 'Rectangle');
});
done();
