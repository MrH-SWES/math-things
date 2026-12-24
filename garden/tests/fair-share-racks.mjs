// Fair Share Estimate in motion, with no browser: a rack and its ten plates move as one.
//   node garden/tests/fair-share-racks.mjs
import { load, check, done, assert, THREE } from './native-kit.mjs';
globalThis.window ??= globalThis;
globalThis.MutationObserver ??= class { observe() {} };
globalThis.getComputedStyle ??= () => ({ fontSize: '20px' });

await check('a rack never leaves its plates, whatever the layout does', async () => {
  globalThis.matchMedia = () => ({ matches: false });
  const real = performance.now;
  let clock = 1000;
  performance.now = () => clock;
  try {
    const t = await load('fair-share-estimate', { canvas: true });
    const run = (ms, look) => { for (let k = 0; k < ms / 16; k++) (clock += 16), t.api.tick(clock, 0.016), look?.(); };
    // a new problem: 20 plates in two racks of ten
    t.el('dividend').value = '4100';
    t.el('divisor').value = '20';
    t.el('pform').onsubmit({ preventDefault() {} });
    run(200);
    assert.equal(t.save().d, 20);
    const racks = t.group.children.filter((o) => o.isMesh && o.visible && Math.abs(o.position.z + 0.75) < 1e-6);
    const plates = t.group.children.filter((o) => o.isGroup && Math.abs((o.children[0]?.position.z ?? 0) + 0.4) < 1e-6 && o.children.length === 2).slice(-20);
    assert.equal(racks.length, 2, 'two racks');
    const gap = () => racks.map((r, i) => r.position.clone().sub(plates.slice(i * 10, i * 10 + 10).reduce((m, p) => m.add(p.position), new THREE.Vector3()).divideScalar(10)));
    const home = gap();
    let off = 0, moved = 0;
    const y0 = racks[0].position.y;
    const look = () => { gap().forEach((g, i) => (off = Math.max(off, Math.abs(g.x - home[i].x), Math.abs(g.y - home[i].y)))); moved = Math.max(moved, Math.abs(racks[0].position.y - y0)); };
    for (let k = 0; k < 4; k++) t.key('k', { shiftKey: true, target: {} }), run(1200, look);
    t.el('rounds').value = '2';
    t.el('estimate').onsubmit({ preventDefault() {} });
    run(2500, look);
    assert.equal(t.save().plates[0][2], 2, 'two hundreds on a plate');
    assert.ok(moved > 5, 'the plates did move: the tall bin emptied');
    assert.ok(off < 0.01, `a rack was ${off.toFixed(1)} units from its plates`);
  } finally {
    performance.now = real;
  }
});
done();
