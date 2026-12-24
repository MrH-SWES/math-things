// Place Value Blocks, with no browser: every score lies on its block and turns with the block's rounded edges.
//   node garden/tests/place-value-blocks.mjs
import { load, check, done, assert, THREE, module } from './native-kit.mjs';
globalThis.window ??= globalThis;

await check("no score stands clear of the enamel, and none sinks into it", async () => {
  const { scoreRing } = await module('place-value-blocks-original');
  for (const [w, h] of [[1, 1], [1, 10], [10, 10]]) {
    const r = Math.min(w, h) * 0.06;
    for (const [x, y] of scoreRing(w, h, r)) {
      // how far outside the rounded outline this point is
      const dx = Math.max(0, Math.abs(x) - (w / 2 - r)), dy = Math.max(0, Math.abs(y) - (h / 2 - r));
      const out = Math.hypot(dx, dy) - r;
      assert.ok(out > 0 && out < 0.05 * r, `${w} by ${h}: ${out}`);
    }
  }
});
done();
