// Addition and Subtraction Machines, with no browser: a waiting column goes pale and keeps its colours.
//   node garden/tests/machine-frost.mjs
import { load, check, done, assert, THREE } from './native-kit.mjs';
globalThis.window ??= globalThis;
globalThis.MutationObserver ??= class { observe() {} };

for (const id of ['addition-machine', 'subtraction-machine'])
  await check(id + ': waiting pieces are paler and still red, blue and gold; the frost lies on its own glass', async () => {
    const t = await load(id, { canvas: true });
    const hues = { gold: new THREE.Color('#FFD700'), blue: new THREE.Color('#4169E1') };
    const seen = new Set();
    t.group.traverse((o) => {
      if (!o.isMesh || !o.material.color) return;
      if (o.renderOrder === 6) assert.ok(Math.abs(o.position.z) < 0.5, 'frost floating ' + o.position.z + ' over the board');
      if (!o.material.clearcoat || o.material.transparent) return;
      const mine = o.material.color.getHSL({}, THREE.SRGBColorSpace);
      for (const [name, full] of Object.entries(hues)) {
        const its = full.getHSL({}, THREE.SRGBColorSpace);
        if (Math.abs(mine.h - its.h) < 0.01 && mine.l > its.l + 0.1) assert.ok(mine.s > 0.5, name + ' has gone grey'), seen.add(name);
      }
    });
    assert.deepEqual([...seen].sort(), ['blue', 'gold']);
  });
done();
