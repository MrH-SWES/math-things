// Rounding Blocks, with no browser: true-size blocks, the frame's packing and direct manipulation.
//   node garden/tests/rounding-blocks.mjs
import { load, check, done, catalogued, assert, near, module, THREE } from './native-kit.mjs';
const { slotIn, roundTo, highestOf } = await module('rounding-blocks');
const { tier } = await import('../place-value-geometry.js');

await check('rounding blocks: a floor tool in Base ten, held at its zero', async () => {
  catalogued('rounding-blocks', 'Rounding Blocks', 'Base ten', 'zero');
});
await check('rounding: halfway and over goes up', () => {
  assert.equal(roundTo(245, 2), 200);
  assert.equal(roundTo(250, 2), 300);
  assert.equal(roundTo(999999, 5), 1000000);
  assert.equal(roundTo(14999, 4), 10000);
  assert.equal(highestOf(7), 1);
});
await check('in a hundred frame, four rods then five ones pack into sections; nothing straddles', () => {
  // the hundred flat stands on edge: its ten rods stack along z
  const rod = (i) => slotIn(2, 1, i * 10);
  near(rod(3).z, 3, 1e-9, 'fourth rod up');
  const one = slotIn(2, 0, 45);
  near(one.z, 4, 1e-9, 'ones start in the fifth section');
  near(one.y, 5, 1e-9, 'sixth one along the rod');
  // in a thousand cube, flats stand side by side along x
  near(slotIn(3, 2, 300).x, 3, 1e-9, 'fourth flat');
  for (let R = 1; R <= 5; R++) {
    const F = tier(R).dims;
    for (let p = 0; p < R; p++)
      for (let c = 0; c < 10 ** R; c += 10 ** p * Math.max(1, 10 ** (R - p - 2))) {
        const at = slotIn(R, p, c),
          d = tier(p).dims;
        for (const k of ['x', 'y', 'z']) assert.ok(at[k] + d[k] <= F[k] + 1e-9, `R${R} p${p} c${c} ${k}`);
      }
  }
});
await check('245 to the nearest hundred: the 2 flats stay, 4 rods and 5 ones go in, 45 of 100', async () => {
  const t = await load('rounding-blocks');
  let s = t.save();
  assert.equal(s.round, 100);
  assert.deepEqual(s.mat, [100, 100, 10, 10, 10, 10, 1, 1, 1, 1, 1]);
  t.tap('m100_0');
  assert.equal(t.save().inFrame, 0, 'a hundred stays put');
  for (let i = 0; i < 4; i++) t.tap('m10_0');
  t.drag('m1_0', 'frame');
  t.key('Enter');
  t.key('Enter');
  t.key('Enter');
  t.key('Enter');
  s = t.save();
  assert.equal(s.inFrame, 45);
  assert.equal(s.half, false);
  t.tap('f1_0');
  assert.equal(t.save().inFrame, 44);
  t.press('resetBtn');
  assert.equal(t.save().inFrame, 0);
});
await check('type a number and choose the place; places above the number are off', async () => {
  const t = await load('rounding-blocks');
  t.el('num').value = '3,862';
  t.el('num').onchange();
  t.press('to3');
  const s = t.save();
  assert.equal(s.n, 3862);
  assert.equal(s.round, 1000);
  t.press('to5');
  assert.equal(t.save().round, 1000, 'no hundred-thousand frame for a four-digit number');
  t.press('to1');
  t.tap('m1_0');
  assert.equal(t.save().inFrame, 1);
});
await check('a ten on its way in goes over the tens beside it, turning a little at a time', async () => {
  globalThis.matchMedia = () => ({ matches: false });
  const real = performance.now;
  let clock = 1000;
  performance.now = () => clock;
  try {
    const t = await load('rounding-blocks');
    t.el('num').value = '170';
    t.el('num').onchange();
    const tens = [];
    t.group.traverse((o) => o.userData.pick?.block?.p === 1 && tens.push(o));
    assert.equal(tens.length, 7);
    const was = new Map(tens.map((o) => [o, o.rotation.z]));
    const inside = (a, b) => { // does any point along the middle of ten a lie inside ten b?
      for (let i = 0.05; i < 10; i += 0.1) for (const z of [0.05, 0.95]) {
        const q = b.worldToLocal(a.localToWorld(new THREE.Vector3(0.5, i, z)));
        if (q.x > 0.02 && q.x < 0.98 && q.y > 0.02 && q.y < 9.98 && q.z > 0.02 && q.z < 0.98) return true;
      }
      return false;
    };
    for (let k = 0; k < 7; k++) {
      t.key('Enter');
      for (let f = 0; f < 45; f++) {
        t.api.tick((clock += 16), 0.016);
        t.group.updateMatrixWorld(true);
        for (const o of tens) {
          assert.ok(Math.abs(o.rotation.z - was.get(o)) < 0.2, 'a ten turned all at once');
          was.set(o, o.rotation.z);
          for (const q of tens) if (q !== o) assert.ok(!inside(o, q), `ten ${tens.indexOf(o)} is inside ten ${tens.indexOf(q)} (${k}, ${f})`);
        }
      }
    }
    assert.equal(t.save().inFrame, 70);
    assert.equal(t.api.tick((clock += 16), 0.016), false, 'and then the tool rests');
  } finally {
    performance.now = real;
  }
});
done();
