// Solids, with no browser: which shapes stack, which roll, tipping, the wells.
//   node garden/tests/solids.mjs
import { load, check, done, catalogued, assert, near, module, V3, THREE } from './native-kit.mjs';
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
await check('a cube let go on a ball slides off until the two touch, side by side', async () => {
  const t = await load('solids');
  t.press('clearBtn');
  t.tap('w_sphere');
  t.tap('w_cube');
  t.drag('s1', 's0');
  const [ball, cube] = t.save().solids;
  near(cube.z, 0, 1e-6, 'on the mat');
  const dx = Math.abs(cube.x - ball.x), dy = Math.abs(cube.y - ball.y);
  // the ball meets a face of the cube: half the cube and the ball's radius apart
  near(Math.max(dx, dy), 0.5 + 0.55, 0.03, 'touching, not inside');
  assert.deepEqual(t.api.clashes(), []);
});
await check('a box laid across two level cubes is a bridge; take one cube away and it comes down', async () => {
  const t = await load('solids');
  t.press('clearBtn');
  for (const k of ['w_cube', 'w_cube', 'w_box']) t.tap(k);
  t.drag('s0', new V3(-0.7, 1, 0.6));
  t.drag('s1', new V3(0.7, 1, 0.6));
  t.drag('s2', new V3(0, 1, 0.8));
  near(t.save().solids[2].z, 1, 1e-6, 'over the gap, held up by both');
  t.drag('s1', new V3(4, -2, 0.6));
  near(t.save().solids[2].z, 0, 1e-6, 'nothing under its middle now');
  assert.deepEqual(t.api.clashes(), []);
});
await check('however they are dropped, tipped and taken away, no two solids share the same space', async () => {
  const t = await load('solids');
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 160; i++) {
    const n = t.save().solids.length,
      s = 's' + Math.floor(rnd() * n);
    if (rnd() < 0.25 || !n) t.tap('w_' + KINDS[Math.floor(rnd() * 6)]);
    else if (rnd() < 0.2) t.tap(s);
    else t.drag(s, rnd() < 0.5 ? 's' + Math.floor(rnd() * n) : new V3(rnd() * 8 - 4, rnd() * 5 - 2.5, 0));
    assert.deepEqual(t.api.clashes(), [], 'after move ' + i);
  }
});
await check('a shape in the hand goes over the others, never through them, and so does the way it comes to rest', async () => {
  globalThis.matchMedia = () => ({ matches: false });
  const real = performance.now;
  let clock = 1000;
  performance.now = () => clock;
  try {
    const t = await load('solids');
    t.key('6'); // a ball as well
    const { slideOff, hull } = await module('solids');
    const meshes = () => t.group.children.filter((o) => o.userData.pick?.solid);
    const shape = (m) => {
      const at = m.geometry.attributes.position, v = new THREE.Vector3(), pts = [];
      let low = Infinity, high = -Infinity;
      for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld); pts.push([v.x, v.y]); low = Math.min(low, v.z); high = Math.max(high, v.z); }
      return { out: hull(pts), low, high };
    };
    let over = 0;
    const look = () => {
      t.group.updateMatrixWorld(true);
      const all = meshes().map(shape);
      all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
        if ((slideOff(a.out, b.out)?.depth ?? 0) < 0.03) return;
        over++;
        assert.ok(a.low > b.high - 0.03 || b.low > a.high - 0.03, `two shapes in the same space: ${JSON.stringify([a.low, a.high, b.low, b.high])}`);
      }));
    };
    const wait = (ms) => { for (let k = 0; k < ms / 10; k++) t.api.tick((clock += 10), 0.01), look(); };
    wait(500);
    const at = (o) => { const { x, y } = t.screen(o); return { clientX: x, clientY: y }; };
    for (const [from, to] of [['s0', 's2'], ['s2', 's0'], ['s3', 's1'], ['s1', 'left'], ['s0', 'right']]) {
      const a = t.tg(from).clone(), b = t.tg(to).clone();
      t.fire('pointerdown', at(a));
      for (let k = 1; k <= 40; k++) { t.fire('pointermove', at(a.clone().lerp(b, k / 40))); t.api.tick((clock += 16), 0.016); look(); }
      t.fire('pointerup', at(b));
      wait(600);
    }
    assert.ok(over > 20, 'and they did cross: ' + over);
    // a tower of three: draw out the lowest, and the others come down while it is still in the hand
    t.press('clearBtn');
    for (const k of ['1', '4', '5']) t.key(k);
    wait(500);
    const put = (i, j) => {
      const g = t.tg('s' + i).clone(), s = t.save().solids;
      t.fire('pointerdown', at(g));
      const eye = t.ctx.camera.position, z = s[i].z + 0.25, foot = eye.clone().lerp(g, (eye.z - s[i].z) / (eye.z - g.z));
      const to = new V3(foot.x + s[j].x - s[i].x, foot.y + s[j].y - s[i].y, z);
      for (let k = 1; k <= 20; k++) t.fire('pointermove', at(g.clone().lerp(to, k / 20))), t.api.tick((clock += 16), 0.016);
      t.fire('pointerup', at(to));
      wait(600);
    };
    put(1, 0);
    put(2, 1);
    const tower = t.save().solids;
    assert.deepEqual(tower.map((s) => s.z > 0.5), [false, true, true], 'stacked: ' + JSON.stringify(tower));
    const g = t.tg('s0').clone().setZ(0.3);
    t.fire('pointerdown', at(g));
    for (let k = 1; k <= 40; k++) t.fire('pointermove', at(g.clone().add(new V3(-2.6 * (k / 40), -0.4 * (k / 40), 0)))), t.api.tick((clock += 16), 0.016), look();
    wait(400);
    const z = t.save().solids.map((s) => s.z);
    assert.ok(z[1] === 0 && Math.abs(z[2] - 1.1) < 0.02, 'the two above have come down: ' + z);
    t.fire('pointerup', at(g.clone().add(new V3(-2.6, -0.4, 0))));
    wait(600);
    assert.equal(t.api.clashes().length, 0);
  } finally {
    performance.now = real;
  }
});
done();
