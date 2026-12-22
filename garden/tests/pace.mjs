// How the room trades sharpness for speed. Pure numbers: node garden/tests/pace.mjs
import assert from 'node:assert/strict';
import { createPace, sharpest } from '../pace.js';

const near = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) <= e, a + ' is not near ' + b);
// Play a machine that needs `ms` for each frame at sharpness 1, plus `script` ms of script.
function play(pace, { ms, script = 1, frames = 400, tick = 1000 / 60, now = 0 }) {
  for (let i = 0; i < frames; i++) {
    const need = Math.max(script, ms * pace.moving ** 2);
    const gap = Math.max(1, Math.ceil(need / tick - 1e-6)) * tick;
    pace.sample(gap, script, (now += gap));
  }
  return now;
}
const laptop = { width: 1366, height: 768, density: 1, memory: 8 };

// Never more pixels than a screen can use or a small machine can hold.
near(sharpest(laptop), 1);
near(sharpest({ width: 1512, height: 982, density: 2 }), 1.76);
near(sharpest({ width: 412, height: 915, density: 2.6 }), 2);
near(sharpest({ width: 3840, height: 2160, density: 1 }), 0.74);
near(sharpest({ width: 1920, height: 1080, density: 2, memory: 4 }), 1.08);

// A quick machine reaches full sharpness and stays there.
{
  const p = createPace({ width: 1512, height: 982, density: 2 });
  play(p, { ms: 3 });
  near(p.moving, p.still);
  near(p.still, 1.76);
}
// A slow one gives up pixels until it keeps up, and a still picture stays sharp.
{
  const p = createPace(laptop);
  play(p, { ms: 45 });
  assert.ok(45 * p.moving ** 2 < 34 && p.moving < 0.9, 'keeps up at ' + p.moving);
  near(p.still, 1);
}
// A crawling one lands on the floor quickly, within a dozen frames.
{
  const p = createPace(laptop);
  play(p, { ms: 400, frames: 12 });
  near(p.moving, 0.5);
  near(p.still, 1); // still, the numerals are as crisp as the page
  assert.ok(p.heavy, 'so a drag does not begin with one of those');
}
// Even that has a limit, on a sharp screen most of all.
{
  const p = createPace({ width: 1366, height: 768, density: 2 });
  play(p, { ms: 1600, frames: 12 });
  assert.ok(p.still < 0.7 && 1600 * p.still ** 2 <= 750, 'no long stall: ' + p.still);
  const quick = createPace(laptop);
  play(quick, { ms: 3 });
  assert.ok(!quick.heavy);
}
// When script is what is slow, blurring the picture would buy nothing.
{
  const p = createPace(laptop);
  play(p, { ms: 5, script: 50 });
  near(p.moving, 1);
}
// A battery saver holds every frame to 1/30 s. Blurring can't change that, so it doesn't.
{
  const p = createPace(laptop);
  let now = play(p, { ms: 3, tick: 1000 / 30 });
  near(p.moving, 1);
  near(p.still, 1);
  // Plugged back in, with something heavy in the room, it still protects the pace.
  now = play(p, { ms: 3, now });
  play(p, { ms: 60, now });
  assert.ok(p.moving < 0.85, 'reacts again: ' + p.moving);
}
// It settles: no flicker between two sharpnesses.
{
  const p = createPace(laptop);
  let now = play(p, { ms: 22, frames: 600 }), changes = 0, was = p.moving;
  for (let i = 0; i < 40; i++) {
    now = play(p, { ms: 22, frames: 20, now });
    if (p.moving !== was) changes++;
    was = p.moving;
  }
  assert.ok(changes <= 3, changes + ' changes in 800 frames');
}
// Turning a tablet keeps what was learned.
{
  const p = createPace({ width: 1024, height: 768, density: 2 });
  play(p, { ms: 30 });
  const share = p.moving / 2;
  p.resize({ width: 768, height: 1024, density: 2 });
  near(p.moving / 2, share);
}
console.log('PASS pace: caps, fast, slow, crawling, script-bound, battery saver, settled and turned screens');
