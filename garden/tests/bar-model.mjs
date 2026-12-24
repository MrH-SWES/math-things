// Bar Model 3D, with no browser: a part's number can be read on its part.
//   node garden/tests/bar-model.mjs
import { load, check, done, assert, THREE, V3 } from './native-kit.mjs';
globalThis.window ??= globalThis;

await check('every number on a part stands out from it by 4.5 to 1, on all four bars, solid and pale, and so does every total', async () => {
  // each canvas remembers the ink of its last printed text
  const make = document.createElement;
  document.createElement = (...a) => {
    const cv = make(...a), draw = cv.getContext('2d'), own = { fillStyle: '' };
    const g = new Proxy(own, { get: (o, k) => (k === 'fillText' ? () => (cv.ink = o.fillStyle) : (o[k] ?? draw[k])) });
    cv.getContext = () => g;
    return cv;
  };
  const t = await load('bar-model-3d', { canvas: true });
  t.press('addBar');
  t.press('addBar');
  // a tap on each bar cuts it
  for (let i = 0; i < 4; i++) {
    const { x, y } = t.screen(new V3(3, -i * 4.1, 0.45));
    for (const type of ['pointerdown', 'pointerup']) t.fire(type, { clientX: x, clientY: y, isPrimary: true, button: 0, stopImmediatePropagation() {} });
  }
  t.press('eye');
  const light = ({ r, g, b }) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const seen = new Set(),
    totals = [];
  t.group.traverse((bar) => {
    const parts = bar.children.filter((o) => o.userData.act === 'part');
    if (!parts.length) return;
    for (const s of bar.children.filter((o) => o.isSprite && o.position.y === 0 && o.position.z > 0.4)) {
      const part = parts.find((p) => Math.abs(p.position.x - s.position.x) < 1e-6);
      if (!part) continue;
      const [a, b] = [light(part.material.color), light(new THREE.Color(s.material.map.image.ink))].sort((p, q) => q - p);
      assert.ok((a + 0.05) / (b + 0.05) >= 4.5, `${s.material.map.image.ink} on #${part.material.color.getHexString()} is ${((a + 0.05) / (b + 0.05)).toFixed(1)} to 1`);
      seen.add(part.material.color.getHexString());
    }
    // the total under the bar stands on the pale mat
    const total = bar.children.find((o) => o.isSprite && o.position.y < -1);
    const ink = new THREE.Color(total.material.map.image.ink), solid = parts[0].material.color;
    assert.ok(1.05 / (light(ink) + 0.05) >= 4.5, `the total ${total.material.map.image.ink} is ${(1.05 / (light(ink) + 0.05)).toFixed(1)} to 1`);
    const hue = (c) => c.getHSL({}).h * 360;
    totals.push(Math.abs(hue(ink) - hue(solid)));
  });
  document.createElement = make;
  assert.equal(seen.size, 8, 'four hues, solid and pale: ' + [...seen]);
  assert.ok(totals.length === 4 && totals.every((d) => d < 6), 'each total keeps the hue of its bar: ' + totals);
});
done();
