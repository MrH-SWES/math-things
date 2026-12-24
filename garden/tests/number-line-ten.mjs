// Number Line in motion, with no browser: a new ten is ten long from the first moment.
//   node garden/tests/number-line-ten.mjs
import { load, check, done, assert, THREE } from './native-kit.mjs';
globalThis.window ??= globalThis;
globalThis.MutationObserver ??= class { observe() {} };
globalThis.getComputedStyle ??= () => ({ fontSize: '20px' });

await check('nine ones and one more become a ten that never looks shorter or longer than ten', async () => {
  globalThis.matchMedia = () => ({ matches: false });
  const real = performance.now;
  let clock = 1000;
  performance.now = () => clock;
  try {
    const t = await load('number-line', { canvas: true });
    t.el('pvToggle').onchange({ target: { checked: true } });
    t.el('fx').value = '9';
    t.el('fx').oninput();
    for (let k = 0; k < 60; k++) t.api.tick((clock += 16), 0.016);
    t.key('ArrowRight', { target: {} });
    assert.deepEqual(t.save(), { ...t.save(), n: 10, pv: true });
    const long = (o) => o.isInstancedMesh && o.count === 1 && o.visible && (o.geometry.computeBoundingBox(), o.geometry.boundingBox.max.x > 5);
    let ten;
    t.group.traverse((o) => long(o) && (ten = o));
    assert.ok(ten, 'the ten is there');
    const box = new THREE.Box3(), m = new THREE.Matrix4();
    for (let k = 0; k < 40; k++) {
      t.api.tick((clock += 16), 0.016);
      ten.getMatrixAt(0, m);
      box.copy(ten.geometry.boundingBox).applyMatrix4(m);
      assert.ok(box.min.x > -0.01 && box.min.x < 0.1 && box.max.x > 9.9 && box.max.x < 10.01, `the ten runs from ${box.min.x.toFixed(2)} to ${box.max.x.toFixed(2)}`);
    }
  } finally {
    performance.now = real;
  }
});
done();
