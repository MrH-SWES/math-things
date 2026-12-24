// The Dial's shades, with no browser: a part of an hour wears the fraction color of its size.
//   node garden/tests/dial-shades.mjs
import { load, check, done, assert } from './native-kit.mjs';
import { fractionColor } from '../math-things-fractions.js';
globalThis.window ??= globalThis;

await check('half an hour is the pink of a half, a quarter and three quarters the blue of a fourth, and so on', async () => {
  const made = [];
  const plain = document.createElement;
  document.createElement = (tag) => {
    if (tag !== 'button') return plain(tag);
    const b = { tag, attrs: {}, style: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(type, fn) { if (type === 'click') this.click = fn; } };
    made.push(b);
    return b;
  };
  try {
    const t = await load('the-dial', { canvas: true });
    const size = { 'Three quarters of an hour': 4, 'Half an hour': 2, 'A third of an hour': 3, 'A quarter of an hour': 4, 'A sixth of an hour': 6, 'A twelfth of an hour': 12 };
    assert.equal(made.length, 6);
    for (const b of made) {
      const color = fractionColor(size[b.title]);
      assert.ok(b.innerHTML.includes(`fill="${color}"`), b.title);
      b.click();
      let shade;
      t.group.traverse((o) => o.isMesh && o.visible && o.material.premultipliedAlpha && (shade = o));
      assert.equal('#' + shade.material.color.getHexString().toUpperCase(), color, b.title + ' on the face');
    }
  } finally {
    document.createElement = plain;
  }
});
done();
