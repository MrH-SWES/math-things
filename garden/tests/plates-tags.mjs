// Plates & Bags in motion, with no browser: a tag says how many only once they are all there.
//   node garden/tests/plates-tags.mjs
import { load, check, done, assert } from './native-kit.mjs';
globalThis.window ??= globalThis;

await check('the tags and the written answer come up when the last counter or bag has landed, not before', async () => {
  globalThis.matchMedia = () => ({ matches: false });
  const real = performance.now;
  let clock = 1000;
  performance.now = () => clock;
  try {
    for (const mode of ['P', 'B']) {
      const t = await load('plates-and-bags', { canvas: true });
      if (mode === 'B') t.press('bB');
      const tags = () => { const out = []; t.group.traverse((o) => o.isMesh && Array.isArray(o.material) && o.material.length === 6 && o.rotation.x === 0.5 && out.push(o)); return out; };
      const run = (ms) => { for (let k = 0; k < ms / 16; k++) (clock += 16), t.api.tick(clock, 0.016); };
      // deal until there is nothing more to deal, letting every deal but the last land
      for (let k = 0; k < 20 && !t.save().done[mode].done; k++) run(900), t.key(' ');
      assert.ok(t.save().done[mode].done);
      assert.ok(tags().length > 1, 'there are tags');
      assert.ok(tags().every((o) => !o.visible), mode + ': no tag while the last ones are in the air');
      assert.equal(t.el('vQ').textContent, '?', mode + ': and no answer');
      run(100);
      assert.ok(tags().every((o) => !o.visible), mode + ': still none');
      run(900);
      assert.ok(tags().every((o) => o.visible), mode + ': up once they are down');
      assert.equal(String(t.el('vQ').textContent), String(t.save().done[mode].q), mode + ': with the answer');
      assert.equal(t.api.tick((clock += 16), 0.016), false, 'and then the tool rests');
    }
  } finally {
    performance.now = real;
  }
});
done();
