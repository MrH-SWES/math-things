// The Division Machine in motion, with no browser: the cut can be seen, and a piece is only ever in its chute or tray.
//   node garden/tests/division-cut.mjs
import { load, check, done, assert, THREE } from './native-kit.mjs';

await check('the blade is in front of the housing and crosses at each cut; no piece starts on the floor', async () => {
  globalThis.matchMedia = () => ({ matches: false });
  const real = performance.now;
  let clock = 1000;
  performance.now = () => clock;
  try {
    const t = await load('division-machine');
    const size = (o) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    const find = (w, d, h) => { let f; t.group.traverse((o) => { if (o.isMesh) { const s = size(o); if (Math.abs(s.x - w) < 0.01 && Math.abs(s.y - d) < 0.01 && Math.abs(s.z - h) < 0.01) f = o; } }); return f; };
    const blade = find(0.07, 0.03, 0.54);
    assert.ok(blade?.visible, 'the blade is there before the lever is pulled');
    let front = 0;
    t.group.traverse((o) => { if (o.isMesh) { const b = new THREE.Box3().setFromObject(o); if (b.max.x - b.min.x > 6 && b.max.z - b.min.z > 0.5) front = Math.min(front, b.min.y); } });
    assert.ok(new THREE.Box3().setFromObject(blade).max.y <= front, 'and in front of the housing');
    t.press('runBtn');
    const xs = [];
    let low = Infinity;
    const pieces = new Set();
    for (let k = 0; k < 100; k++) {
      clock += 16;
      t.api.tick(clock, 0.016);
      xs.push(blade.position.x);
      t.group.traverse((o) => { if (o.userData.lane !== undefined && o.parent && o.parent.children.includes(o) && !pieces.has(o)) { pieces.add(o); low = Math.min(low, o.position.z); } });
    }
    assert.ok(Math.max(...xs) - Math.min(...xs) > 1.3, 'the blade crosses the window');
    assert.ok(pieces.size >= 2 && low > 1.2, 'a piece is first seen at the top of its chute: ' + low);
  } finally {
    performance.now = real;
  }
});
done();
