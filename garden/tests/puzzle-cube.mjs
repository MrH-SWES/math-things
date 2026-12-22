// Puzzle Cube, with no browser: keyed turns, a dragged layer, the whole cube, mixing and solving.
//   node garden/tests/puzzle-cube.mjs
import { load, check, done, catalogued, assert, near, module } from './native-kit.mjs';

await check('puzzle cube: an Upper Garden floor tool, pivot at the stand, solved to start', async () => {
  const e = catalogued('puzzle-cube', 'Puzzle Cube', 'Chance and puzzles', 'pivot');
  assert.ok(e.upper);
  const t = await load('puzzle-cube');
  near(t.api.pivot().length(), 0, 1e-9);
  assert.ok(t.save().solved);
  assert.equal(Object.keys(t.api.targets()).filter((k) => k.startsWith('tile')).length, 54, 'nine tiles on each of six faces');
});
await check('F turns the front face; Shift+F turns it back; four turns come home', async () => {
  const t = await load('puzzle-cube');
  t.key('f');
  assert.ok(!t.save().solved);
  t.key('F', { shiftKey: true });
  assert.ok(t.save().solved);
  for (let i = 0; i < 4; i++) t.key('r');
  assert.ok(t.save().solved);
  t.key('m');
  t.key('u', { shiftKey: true });
  assert.ok(!t.save().solved);
  t.key('U', { shiftKey: false });
  t.key('M', { shiftKey: true });
  assert.ok(t.save().solved, 'undone in reverse');
});
await check('whole-cube turns never unsolve it; a dragged tile turns its layer a quarter', async () => {
  const t = await load('puzzle-cube');
  const q0 = t.save().q;
  t.press('spinL');
  t.key('ArrowUp');
  t.key('z');
  assert.ok(t.save().solved);
  assert.notDeepEqual(t.save().q, q0);
  // the front-facing tiles: the ones nearest the camera
  const tiles = Object.entries(t.api.targets()).filter(([k]) => k.startsWith('tile'));
  const cam = t.ctx.camera.position;
  tiles.sort((a, b) => a[1].distanceTo(cam) - b[1].distanceTo(cam));
  const [, a] = tiles[0];
  const s = t.screen(a);
  t.fire('pointerdown', { clientX: s.x, clientY: s.y });
  for (let i = 1; i <= 10; i++) t.fire('pointermove', { clientX: s.x + i * 12, clientY: s.y });
  t.fire('pointerup', { clientX: s.x + 120, clientY: s.y });
  assert.ok(!t.save().turning);
  assert.ok(!t.save().solved, 'a layer turned');
  t.press('solveBtn');
  assert.ok(t.save().solved);
});
await check('mix it up, then put it back', async () => {
  const t = await load('puzzle-cube');
  let k = 0;
  t.api.useRandom(() => ((k++ * 0.37) % 1));
  t.press('mixBtn');
  assert.ok(!t.save().solved);
  t.press('solveBtn');
  assert.ok(t.save().solved);
});
done();
