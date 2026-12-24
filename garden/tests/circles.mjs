// Circles, with no browser: rolling the wheel, the wedges, the radius and the record.
//   node garden/tests/circles.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';
const { recordText, UNIT } = await module('circles');

await check('circles: an Upper Garden floor tool, pivot at the start, a radius-2 wheel on its track', async () => {
  const e = catalogued('circles', 'Circles', 'Shapes and solids', 'pivot');
  assert.ok(e.upper);
  const t = await load('circles');
  near(t.api.pivot().length(), 0, 1e-9);
  assert.deepEqual([t.save().mode, t.save().r, t.save().t], ['roll', 2, 0]);
  assert.equal(recordText('roll', 2), 'C = π × 4 ≈ 12.57');
  assert.equal(recordText('wedges', 3), 'A ≈ π × 3 × 3 ≈ 28.27');
  near(t.tg('at8').x, 2 * Math.PI * 2 * UNIT, 1e-9, 'one turn lays the whole rim down');
});
await check('drag the wheel along the track; tap it to roll all the way and back', async () => {
  const t = await load('circles');
  t.drag('wheel', 'at4');
  near(t.save().t, 0.5, 0.03);
  t.key('ArrowLeft');
  near(t.save().t, 3 / 8, 1e-3);
  t.tap('wheel');
  assert.equal(t.save().t, 1, 'less than halfway: on to the end');
  t.tap('wheel');
  assert.equal(t.save().t, 0);
});
await check('wedges: 4 to 32 of them slide into a row; the radius steps 1 to 5', async () => {
  const t = await load('circles');
  t.press('mode_wedges');
  assert.ok(!t.el('nGroup').hidden);
  t.press('nMore');
  t.press('nMore');
  t.press('nMore');
  assert.equal(t.save().n, 32);
  t.tap('wedges');
  assert.equal(t.save().t, 1);
  for (let i = 0; i < 6; i++) t.press('rMore');
  assert.equal(t.save().r, 5);
  assert.equal(t.save().t, 1, 'the row stays a row');
  t.press('recordBtn');
  assert.equal(t.save().text, 'A ≈ π × 5 × 5 ≈ 78.54');
  t.press('mode_roll');
  assert.equal(t.save().t, 0, 'a new circle starts whole');
  assert.ok(t.el('nGroup').hidden);
});
await check('the ribbon lies over the rail in one piece, and the far diameter rod keeps inside the wheel', async () => {
  const { THREE } = await import('./native-kit.mjs');
  const t = await load('circles');
  t.key(' ');
  t.settle();
  t.group.updateMatrixWorld(true);
  const box = (o) => new THREE.Box3().setFromObject(o), hex = (o) => o.material.color?.getHexString();
  const wide = [];
  t.group.traverse((o) => { if (o.isMesh && o.visible) { const b = box(o), s = b.getSize(new THREE.Vector3()); if (s.x > 3 && s.y < 0.4 && Math.abs(b.min.y + b.max.y) < 1e-6) wide.push({ hex: hex(o), top: b.max.z, w: s.y }); } });
  wide.sort((a, b) => b.w - a.w);
  assert.equal(wide.length, 2, 'a ribbon and a rail');
  assert.ok(wide[0].top > wide[1].top + 0.005, 'the ribbon is on top');
  const rods = [];
  t.group.traverse((o) => o.isMesh && o.geometry.type === 'CylinderGeometry' && Math.abs(o.geometry.parameters.radiusTop - 0.035) < 1e-9 && rods.push(o));
  rods.sort((a, b) => a.position.y - b.position.y);
  assert.equal(rods.length, 2);
  assert.ok(rods[0].geometry.parameters.height - rods[1].geometry.parameters.height > 0.06, 'the far one is a little shorter');
});
done();
