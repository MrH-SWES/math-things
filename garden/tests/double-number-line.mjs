// Double Number Line, with no browser: the shared ticks, the counts, the cuts and the reader.
//   node garden/tests/double-number-line.mjs
import { load, check, done, catalogued, assert, near, module, THREE } from './native-kit.mjs';
const { val, L } = await module('double-number-line');

await check('double number line: an Upper Garden floor tool, zero at 0 on the near line, 3 to 5 in six spaces', async () => {
  const e = catalogued('double-number-line', 'Double Number Line', 'Tiles and lines', 'zero');
  assert.ok(e.upper);
  const t = await load('double-number-line');
  near(t.api.zero().x, 0, 1e-9, '0');
  const s = t.save();
  assert.deepEqual([s.a, s.b, s.n, s.cuts, s.pos], [3, 5, 6, 1, 2]);
  assert.deepEqual(s.reading, ['6', '10']);
  near(t.tg('m6').x, L, 1e-9, 'the line is 1.2 m');
  assert.equal(val(5, 1 / 3, 3), '1 2/3');
  assert.equal(val(3, 1 / 3, 3), '1');
  assert.equal(val(5, 1 / 6, 6), '5/6');
});
await check('drag the reader: it snaps to the ticks, and to the cuts when there are some', async () => {
  const t = await load('double-number-line');
  t.drag('reader', 'm5');
  assert.deepEqual(t.save().reading, ['15', '25']);
  t.press('cutsMore');
  t.press('cutsMore');
  assert.equal(t.save().cuts, 3);
  t.drag('reader', 'm1');
  assert.deepEqual(t.save().reading, ['1', '1 2/3'], 'a unit rate');
  t.key('ArrowRight');
  assert.deepEqual(t.save().reading, ['2', '3 1/3']);
});
await check('the steppers change the counts and the spaces, inside their limits; the reader stays on a mark', async () => {
  const t = await load('double-number-line');
  t.press('aLess');
  t.press('aLess');
  t.press('aLess');
  assert.equal(t.save().a, 1, 'never below 1');
  for (let i = 0; i < 10; i++) t.press('nLess');
  assert.equal(t.save().n, 2);
  assert.equal(t.save().pos, 2);
  t.press('cutsMore');
  t.press('nMore');
  assert.equal(t.save().n, 3);
  t.press('recordBtn');
  t.press('clearBtn');
  assert.deepEqual(t.save().reading, ['6', '10']);
});
await check('the reader hides neither number it stands on: it ends at the ticks, and what leans over a number is clear', async () => {
  const t = await load('double-number-line');
  t.press('recordBtn');
  for (const at of ['m1', 'm2', 'm6']) {
    t.drag('reader', at);
    t.group.updateMatrixWorld(true);
    const numbers = [], glass = [];
    t.group.traverse((o) => {
      if (!o.isMesh) return;
      let inReader = false;
      for (let p = o; p; p = p.parent) inReader ||= !!p.userData.pick?.reader;
      const flat = o.geometry.type === 'PlaneGeometry';
      if (flat && !inReader) numbers.push(o);
      if (!flat && inReader) glass.push(o);
    });
    assert.ok(numbers.length > 10 && glass.length === 2);
    for (const g of glass) {
      const b = new THREE.Box3().setFromObject(g);
      assert.ok(numbers.every((n) => !(Math.abs(n.position.x - (b.min.x + b.max.x) / 2) < 0.2 && Math.abs(n.position.y) - 0.2 < Math.max(b.max.y, -b.min.y))), 'over a number at ' + at);
      assert.ok(g.material.transparent && !g.material.transmission && g.material.opacity <= 0.6 && g.renderOrder > 3);
    }
  }
});
done();
