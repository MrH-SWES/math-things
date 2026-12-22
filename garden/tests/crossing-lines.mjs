// Crossing Lines, with no browser: turning the lines, the two angle sizes, and the parallels.
//   node garden/tests/crossing-lines.mjs
import { load, check, done, catalogued, assert, near, module, V3 } from './native-kit.mjs';
const { theta, allowed } = await module('crossing-lines');

await check('crossing lines: an Upper Garden floor tool, pivot in the middle, 60° and 120° to start', async () => {
  const e = catalogued('crossing-lines', 'Crossing Lines', 'Shapes and solids', 'pivot');
  assert.ok(e.upper);
  const t = await load('crossing-lines');
  near(t.api.pivot().length(), 0, 1e-9);
  assert.deepEqual(t.save().angles, [60, 120]);
  assert.equal(theta({ a: 350, b: 20 }), 30);
  assert.ok(!allowed(182, 0) && !allowed(3, 0) && allowed(5, 0));
});
await check('drag a knob round the board: the line turns, in whole degrees; it never lies on the other', async () => {
  const t = await load('crossing-lines');
  t.drag('b', 'deg120');
  assert.equal(t.save().b, 120);
  assert.deepEqual(t.save().angles, [120, 60]);
  t.drag('a', 'deg30');
  assert.equal(t.save().a, 30);
  t.drag('b', 'deg30');
  assert.notEqual(t.save().b, 30, 'refused');
  t.key('Tab');
  t.key('ArrowRight', { shiftKey: true });
  assert.equal(t.save().a, 20);
});
await check('parallels: both crossings show the same two sizes; the upper knob turns the pair', async () => {
  const t = await load('crossing-lines');
  t.press('modeBtn');
  t.press('recordBtn');
  assert.ok(t.save().parallel);
  // the upper knob sits off the turning line: drag it to where it would be with the pair at 150°
  const { RL } = await module('crossing-lines');
  const off = Math.atan2(1.2, RL * 0.95),
    r = Math.hypot(1.2, RL * 0.95),
    a = (150 * Math.PI) / 180 + off;
  t.drag('a', new V3(Math.cos(a) * r, Math.sin(a) * r, 0.15));
  assert.ok(Math.abs(t.save().a - 150) <= 1, 'turned to about 150: ' + t.save().a);
  t.press('clearBtn');
  assert.deepEqual([t.save().a, t.save().b], [0, 60]);
});
done();
