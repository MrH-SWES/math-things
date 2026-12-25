// The one way to move (moves.js), tried with shaky hands. No browser.   node garden/tests/moves.test.mjs
// Fingers set off at different moments and speeds, tremble, drift apart and lift one after the other.
// Touchpads and mice are played back as the uneven, fading or notched wheel events that browsers send.
import { strict as assert } from 'node:assert';
import { createMoves, isNotch, SPEED } from '../moves.js';

const DEG = 180 / Math.PI;
let seed = 7;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const pick = (a, b) => a + (b - a) * rnd();
const tremble = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

// Everything asked of the view, added up.
function recorder(options) {
  const sum = { right: 0, down: 0, grow: 0, twist: 0, x: 0, y: 0, moves: [], ended: [], most: 0 };
  let last;
  const clock = { t: 0 };
  const go = (x, y) => {
    sum.most = Math.max(sum.most, Math.hypot(x - last[0], y - last[1]));
    sum.x += x - last[0];
    sum.y += y - last[1];
    last = [x, y];
  };
  const moves = createMoves(
    {
      start: (kind, x, y) => (sum.moves.push(kind), (last = [x, y])),
      slide: go,
      look: (right, down) => ((sum.right += right * DEG), (sum.down += down * DEG), (sum.at = clock.t)),
      hold: (grow, twist, x, y) => ((sum.grow += Math.log(grow)), (sum.twist += twist), go(x, y)),
      end: (kind, released) => sum.ended.push([kind, released]),
    },
    { now: () => clock.t, ...options },
  );
  return { sum, moves, clock };
}
const touch = (id, x, y, type) => ({ pointerId: id, pointerType: 'touch', clientX: x, clientY: y, type });
// path(t) → [ax, ay, bx, by]; the second finger lands `late` ms after the first.
function play(path, ms, { late = 0, shake = 0.8, ...options } = {}) {
  const r = recorder(options),
    at = (t) => path(Math.max(0, t - late)).map((v) => v + tremble() * shake);
  let landed = false;
  for (let t = 0; t <= ms + late + 180; t += 16.7) {
    r.clock.t = t;
    const [ax, ay, bx, by] = at(t);
    if (!t) r.moves.down(touch(1, ax, ay));
    else r.moves.move(touch(1, ax, ay));
    if (t >= late) landed = (r.moves[landed ? 'move' : 'down'](touch(2, bx, by)), true);
    r.moves.tick(t);
  }
  const [, , bx, by] = at(ms + late);
  r.moves.up(touch(1, 0, 0, 'pointerup'));
  r.moves.move(touch(2, bx + 6, by + 9)); // the finger left behind wanders a little
  r.moves.tick((r.clock.t += 17));
  r.moves.up(touch(2, bx, by, 'pointerup'));
  assert.equal(r.moves.fingers, 0);
  return r.sum;
}

// ── Two fingers ──
const SCREENS = { Pixel: [60, 170, 260], Chromebook: [90, 260, 300], board: [90, 420, 480] }; // finger gap from, to, longest swipe
for (const [screen, [near, wide, reach]] of Object.entries(SCREENS)) {
  const N = 400,
    good = { tilt: 0, turn: 0, pinch: 0, twist: 0 };
  for (const kind in good)
    for (let i = 0; i < N; i++) {
      // Side by side, slanted or one above the other.
      const lie = [pick(-0.5, 0.5), pick(0.5, 1.2) * (rnd() < 0.5 ? 1 : -1), Math.PI / 2 + pick(-0.3, 0.3)][rnd() < 0.6 ? 0 : rnd() < 0.6 ? 1 : 2];
      const gap = pick(near, wide),
        ms = pick(220, 900),
        late = pick(0, 120),
        len = reach * pick(0.35, 1);
      const behind = pick(0, 70),
        slow = pick(0.55, 1),
        first = rnd() < 0.5;
      if (kind === 'tilt' || kind === 'turn') {
        const way = (rnd() < 0.5 ? Math.PI : 0) + (kind === 'tilt' ? Math.PI / 2 : 0) + pick(-0.38, 0.38),
          curl = pick(-0.14, 0.14),
          open = pick(-0.12, 0.12);
        const s = play((t) => {
          const k = [ease(t / ms), ease((t - behind) / ms) * slow],
            [ka, kb] = first ? k : k.reverse();
          const h = (gap / 2) * (1 + open * ease(t / ms)),
            a = lie + curl * ease(t / ms);
          return [400 - Math.cos(a) * h + Math.cos(way) * len * ka, 400 - Math.sin(a) * h + Math.sin(way) * len * ka, 400 + Math.cos(a) * h + Math.cos(way) * len * kb, 400 + Math.sin(a) * h + Math.sin(way) * len * kb];
        }, ms, { late });
        const [main, other] = kind === 'tilt' ? [s.down, s.right] : [s.right, s.down];
        if (Math.abs(main) > 12 && Math.abs(other) < Math.abs(main) * 0.6 && Math.abs(s.grow) < 0.08 * SPEED.pinch && Math.abs(s.twist) < 0.12) good[kind]++;
      } else {
        const grow = kind === 'pinch' ? (rnd() < 0.5 ? pick(1.5, 2.6) : 1 / pick(1.5, 2.6)) : 1,
          turn = kind === 'twist' ? (rnd() < 0.5 ? 1 : -1) * pick(0.6, 1.3) : pick(-0.2, 0.2);
        const from = gap / Math.min(1, grow),
          still = kind === 'pinch' && rnd() < 0.3; // one finger stays put
        const s = play((t) => {
          const k = ease(t / ms),
            h = (from / 2) * (1 + (grow - 1) * k),
            a = lie + turn * k;
          const p = [400 - Math.cos(a) * h, 400 - Math.sin(a) * h, 400 + Math.cos(a) * h, 400 + Math.sin(a) * h];
          if (!still) return p;
          const ox = p[0] - (400 - (Math.cos(lie) * from) / 2),
            oy = p[1] - (400 - (Math.sin(lie) * from) / 2);
          return [p[0] - ox, p[1] - oy, p[2] - ox, p[3] - oy];
        }, ms, { late });
        const right = kind === 'pinch' ? Math.abs(s.grow - Math.log(grow) * SPEED.pinch) < 0.25 : Math.abs(s.twist - turn) < 0.4;
        if (right && Math.hypot(s.right, s.down) < 6) good[kind]++;
      }
    }
  const share = Object.entries(good).map(([kind, n]) => [kind, n / N]);
  for (const [kind, n] of share) assert.ok(n > 0.94, `${screen}: only ${(n * 100).toFixed(1)}% of shaky ${kind} moves came out as one`);
  console.log(`ok   ${screen}: ` + share.map(([kind, n]) => `${kind} ${(n * 100).toFixed(1)}%`).join(', ') + ' of shaky moves came out right');
}
{
  // Up tilts towards the horizon, right pushes the room right, and a clumsy start still becomes a tilt.
  const straight = (dx, dy, o) => play((t) => { const k = ease(t / 400); return [300 + dx * k, 500 + dy * k, 400 + dx * k, 500 + dy * k]; }, 400, { shake: 0.3, ...o });
  assert.ok(straight(0, -200).down < -50 && Math.abs(straight(0, -200).right) < 2);
  assert.ok(straight(200, 0).right > 50 && Math.abs(straight(200, 0).down) < 2);
  const clumsy = play((t) => [300, 500 - 160 * ease((t - 220) / 400), 400, 500 - 34 * ease(t / 150) - 160 * ease((t - 220) / 400)], 640, { shake: 0.3 });
  assert.ok(clumsy.down < -35, 'one finger alone at first, then both: ' + JSON.stringify(clumsy));
  // A pinch that keeps moving carries what it holds. After a rest, both fingers together tilt again.
  const carried = play((t) => { const k = ease(t / 250), c = ease((t - 150) / 400); return [350 - 50 * k + 120 * c, 400 - 60 * c, 450 + 50 * k + 120 * c, 400 - 60 * c]; }, 560, { shake: 0.3 });
  assert.ok(carried.x > 90 && carried.y < -40 && Math.hypot(carried.right, carried.down) < 3, JSON.stringify(carried));
  const rested = play((t) => { const k = ease(t / 250), c = ease((t - 700) / 400); return [350 - 50 * k, 400 - 160 * c, 450 + 50 * k, 400 - 160 * c]; }, 1100, { shake: 0 });
  assert.ok(rested.grow > 0.2 && rested.down < -35, JSON.stringify(rested));
  // The other way round, for anyone who wants it: together slides, and one finger turns.
  assert.ok(straight(150, 0, { hands: { one: 'look', two: 'slide' } }).x > 100);
}
{
  // A screen that swaps two fingers must not throw the room, and a lifted pair must not drag it.
  const r = recorder();
  const a = [300, 400], b = [700, 420];
  r.moves.down(touch(1, ...a)), r.moves.down(touch(2, ...b)), r.moves.tick(0);
  for (let i = 1; i < 30; i++) {
    r.clock.t = i * 16.7;
    const swap = i > 14, y = -i * 3;
    r.moves.move(touch(1, (swap ? b : a)[0], (swap ? b : a)[1] + y)), r.moves.move(touch(2, (swap ? a : b)[0], (swap ? a : b)[1] + y));
    r.moves.tick(r.clock.t);
  }
  assert.ok(Math.abs(r.sum.twist) < 0.1 && Math.abs(r.sum.grow) < 0.05 && r.sum.down < -15, JSON.stringify(r.sum));
  console.log('ok   directions, a clumsy start, carrying, resting, swapped fingers, hands the other way round');
}

// ── Touchpads and mice ──
// px of scroll while the fingers are down, then the fading tail some systems add.
function swipe(total, { ms = 260, slant = 0, fade = 0.94, round = Math.round, wheel = (d) => -3 * d } = {}) {
  const n = Math.max(4, Math.round(ms / 16.7)), out = [];
  const w = Array.from({ length: n }, (_, i) => Math.sin((Math.PI * (i + 0.7)) / (n + 0.4)) ** 1.2 * pick(0.8, 1.2)), all = w.reduce((a, b) => a + b);
  const push = (v) => out.push([out.length * 16.7, round(v * Math.sin(slant)), round(v * Math.cos(slant))]);
  for (const k of w) push((total * k) / all);
  if (fade) for (let v = (total / n) * 0.9; Math.abs(v) > 0.6; v *= fade) push(v);
  return out.filter((e) => e[1] || e[2]).map(([t, deltaX, deltaY]) => ({ t, deltaX, deltaY, wheelDeltaY: wheel(deltaY), deltaMode: 0 }));
}
const notches = (n, deltaY, wheelDeltaY, gap = 90, deltaMode = 0) => Array.from({ length: n }, (_, i) => ({ t: i * gap, deltaX: 0, deltaY: typeof deltaY === 'function' ? deltaY(i) : deltaY, wheelDeltaY, deltaMode }));
function roll(list, extra = {}) {
  const r = recorder();
  let i = 0;
  for (let t = 0; t < list.at(-1).t + 700; t += 4) {
    r.clock.t = t;
    while (i < list.length && list[i].t <= t) r.moves.wheel({ clientX: 300, clientY: 300, ctrlKey: false, shiftKey: false, ...list[i++], ...extra });
    if (t % 16 === 0) r.moves.tick(t);
  }
  return r.sum;
}
const PADS = {
  Mac: {},
  Windows: { fade: 0.93, round: (v) => Math.round(v * 8) / 8, wheel: (d) => -Math.round(d * 1.2) },
  Chromebook: { round: (v) => Math.round(v * 100) / 100, wheel: (d) => -Math.trunc(d) },
  Linux: { fade: 0, round: (v) => Math.round(v * 15) / 15, wheel: (d) => -Math.round(d) },
};
for (const [pad, o] of Object.entries(PADS)) {
  const up = roll(swipe(280, o)), down = roll(swipe(-280, o)), side = roll(swipe(280, { ...o, slant: Math.PI / 2 })), slow = roll(swipe(70, { ...o, ms: 700 })), flick = roll(swipe(750, { ...o, ms: 110 }));
  for (const s of [up, down, side, slow, flick]) assert.ok(s.grow === 0 && s.moves.every((m) => m === 'look'), pad + ': a swipe zoomed');
  assert.ok(up.down < -30 && up.down > -65 && Math.abs(up.right) < 2, pad + ' up ' + up.down);
  assert.ok(down.down > 30 && side.right < -30 && slow.down < -6, `${pad}: down ${down.down}, sideways ${side.right}, slowly ${slow.down}`);
  assert.ok(Math.abs(flick.down) < 95, pad + ': a flick spun the room ' + flick.down);
  assert.ok(up.at < 260 + 260, pad + ': the view went on moving by itself until ' + up.at);
  const pinch = roll(Array.from({ length: 24 }, (_, i) => ({ t: i * 16.7, deltaX: 0, deltaY: -pick(1, 6), wheelDeltaY: 12, deltaMode: 0 })), { ctrlKey: true });
  assert.ok(pinch.grow > 0.2 && pinch.grow < 0.6 && !pinch.down && !pinch.right, pad + ' pinch ' + pinch.grow);
  const held = roll(swipe(280, { ...o, slant: 0.4 }), { shiftKey: true });
  assert.ok(Math.hypot(held.x, held.y) > 150 && !held.down && !held.grow, pad + ' Shift + swipe');
}
const MICE = {
  Windows: notches(5, 100, -120), 'Windows, fast': notches(12, 100, -120, 18), 'Windows at 125%': notches(5, 80, -120), 'Linux and Chromebook': notches(5, 120, -120),
  Mac: notches(6, (i) => 4.000244140625 * [1, 3, 9, 14, 10, 4][i], -12, 60), Firefox: notches(5, 3, 0, 90, 1), 'fine-stepped': notches(24, 12.5, -15, 12),
};
for (const [mouse, list] of Object.entries(MICE)) {
  const s = roll(list);
  assert.ok(s.grow < -0.05 && s.grow > -0.7, `${mouse} wheel zoomed by ${s.grow}`);
  assert.ok(Math.abs(s.down) < 5 && !s.right, `${mouse} wheel tilted by ${s.down}`);
}
assert.ok(!isNotch({ deltaMode: 0, deltaX: 2, deltaY: 100, wheelDeltaY: -120 }));
{
  // Sent somewhere by a button, the view isn't pulled back by what is left of a swipe.
  const r = recorder(), list = swipe(300);
  for (const [i, e] of list.entries()) {
    r.clock.t = e.t;
    if (i === 10) r.moves.hush(), (r.sum.down = 0);
    r.moves.wheel({ clientX: 1, clientY: 1, ...e });
  }
  assert.equal(r.sum.down, 0);
}
console.log('ok   swipes tilt and turn on four kinds of touchpad, pinches zoom, and seven kinds of mouse wheel still zoom');
