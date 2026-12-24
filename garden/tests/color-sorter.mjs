// Color Sorter, with no browser: sorting beads into tubes, then ordering the tubes by count.
//   node garden/tests/color-sorter.mjs
import { load, check, done, catalogued, assert, near, module, THREE } from './native-kit.mjs';
const { makePool, insertAt, MAX_PER_COLOR } = await module('color-sorter');

let seed = 7;
const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
await check('color sorter: a floor tool in Data and chance, held at the middle of the dish', async () => {
  catalogued('color-sorter', 'Color Sorter', 'Data and chance', 'pivot');
  const t = await load('color-sorter');
  near(t.api.pivot().length(), 0, 1e-9, 'middle');
  assert.deepEqual([t.save().colors, t.save().beads, t.save().phase], [4, 16, 1]);
});
await check('the pool: every colour at least once, never more than seven; the rack closes up around a drop', () => {
  for (let k = 0; k < 20; k++) {
    const p = makePool(5, 30, rng);
    assert.equal(p.length, 30);
    for (const c of ['red', 'blue', 'yellow', 'green', 'orange']) {
      const n = p.filter((x) => x === c).length;
      assert.ok(n >= 1 && n <= MAX_PER_COLOR);
    }
  }
  assert.deepEqual(insertAt([null, null, null], 1, 'a'), [null, 'a', null]);
  assert.deepEqual(insertAt(['a', 'b', null], 0, 'c'), ['c', 'a', 'b']);
});
await check('a bead goes only into its own tube; sort them all, order the tubes fewest to most, and the rack lights up', async () => {
  const t = await load('color-sorter');
  seed = 11;
  t.api.useRandom(rng);
  const n = t.save().beads;
  // sort every bead by asking each tube in turn
  // a bead hidden behind another is picked on a later pass
  for (let pass = 0; pass < 6; pass++) for (let i = 0; i < n; i++) {
    for (const c of ['red', 'blue', 'yellow', 'green']) {
      const before = t.save().sorted;
      t.drag('b' + i, 't_' + c);
      if (t.save().sorted > before) break;
    }
  }
  assert.equal(t.save().sorted, n);
  assert.equal(t.save().phase, 2);
  const tubes = t.save().tubes.slice().sort((a, b) => a.count - b.count);
  assert.equal(tubes.reduce((a, b) => a + b.count, 0), n);
  // stand them wrong first: a red foot glow, then right
  t.drag('t_' + tubes[3].color, 'rack0');
  assert.equal(t.save().done, false);
  tubes.forEach((tb, i) => t.drag('t_' + tb.color, 'rack' + i));
  assert.deepEqual(t.save().rack, tubes.map((tb) => tb.color));
  assert.equal(t.save().done, true);
  t.key('r');
  assert.equal(t.save().phase, 1);
});
await check('settings: 3 to 5 colours, 6 to 7 a colour', async () => {
  const t = await load('color-sorter');
  t.press('moreColors');
  t.press('moreColors');
  assert.equal(t.save().colors, 5);
  for (let i = 0; i < 30; i++) t.press('moreBeads');
  assert.equal(t.save().beads, 35);
  t.press('fewerColors');
  assert.equal(t.save().beads, 28);
  for (let i = 0; i < 40; i++) t.press('fewerBeads');
  assert.equal(t.save().beads, 6);
});
await check('every bead can be counted: at every setting, none ever lies on another', async () => {
  const t = await load('color-sorter');
  const apart = () => { const p = Object.entries(t.api.targets()).filter(([k]) => /^b\d/.test(k)).map(([, p]) => p); return Math.min(...p.flatMap((a, i) => p.slice(i + 1).map((b) => a.distanceTo(b)))); };
  t.press('moreColors');
  for (let i = 0; i < 10; i++) t.press('fewerBeads');
  for (let n = 6; n <= 35; n++) {
    assert.equal(t.save().beads, n);
    for (let k = 0; k < 6; k++) t.press('resetBtn'), assert.ok(apart() > 0.48 * 1.03, n + ' beads, ' + apart() + ' apart');
    t.press('moreBeads');
  }
});
await check('the rack stands clear of every tube, from three colors to five', async () => {
  const t = await load('color-sorter');
  for (let i = 0; i < 3; i++) t.press('fewerColors');
  for (let n = 3; n <= 5; n++) {
    assert.equal(t.save().colors, n);
    t.group.updateMatrixWorld(true);
    let plank;
    const feet = [], box = (o) => new THREE.Box3().setFromObject(o);
    t.group.traverse((o) => {
      if (!o.isMesh) return;
      const s = box(o).getSize(new THREE.Vector3());
      if (Math.abs(s.y - 1.7) < 1e-6 && Math.abs(s.z - 0.3) < 1e-6) plank = box(o);
      if (o.geometry.type === 'CylinderGeometry' && Math.abs(o.geometry.parameters.height - 0.16) < 1e-9 && s.x < 1) feet.push(box(o));
    });
    assert.equal(feet.length, n);
    for (const f of feet) assert.ok(!f.intersectsBox(plank), n + ' colors: the rack is over a foot');
    t.press('moreColors');
  }
});
done();
