// Whole games by real taps on a held clock: every tap lands on what it aims at, and what is drawn agrees with the rules.
//   node apps/games/tests/browser.mjs [phone|side|tablet|laptop|board] [alone|two|three|four|five|six] [short]
import { open, SIZES } from './stage.mjs';
const [,, size = 'laptop', seats = 'two', short = ''] = process.argv;
const g = await open({ ...SIZES[size], dpr: 1 });
const id = 'five-dice', fail = (m, s) => { console.log('FAIL', m, JSON.stringify(s)); process.exitCode = 1; };
await g.hold();
await g.ev(() => { __blind(true); place.enter(place.games[0]); });
await g.pg.click(`[data-seats=${seats}]`);
if (short) await g.pg.click('[active] #short');
await g.step(600);
const quiet = (n) => g.ev((n) => { __blind(true); for (let i = 0; i < n; i++) __step(6); __blind(false); }, n);
let turns = 0, taps = 0, s;
const T0 = Date.now();
for (;;) {
  s = await g.save(id);
  if (s.phase === 'over' || Date.now() - T0 > 80000) break;
  if (s.phase === 'busy') { await quiet(4); continue; }
  if (s.togo !== s.turns - s.round) fail('turns left', [s.togo, s.turns, s.round]);
  if (s.phase === 'roll') { await g.press(await g.at(id, 'button')); taps++; await quiet(2); const n = await g.save(id); if (n.left !== 2) fail('the button did not roll', n); continue; }
  // play
  if (String(s.dice) !== String(s.rules) || String(s.dice) !== String(s.shown)) fail('dice disagree', s);
  if (s.left && Math.random() < 0.7) {
    const i = Math.floor(Math.random() * 5);
    await g.press(await g.at(id, 'die' + i)); taps++; await quiet(4);
    const n = await g.save(id); if ((n.wells[i] >= 0) === (s.wells[i] >= 0)) fail('die ' + i + ' did not move', [s.wells, n.wells]);
    if (Math.random() < 0.6) { const kept = n.wells.map((w, k) => (w >= 0 ? n.dice[k] : 0)); await g.press(await g.at(id, 'button')); taps++; await quiet(20); const m = await g.save(id); if (kept.some((v, k) => v && m.dice[k] !== v)) fail('a kept die changed', [n, m]); }
    continue;
  }
  const open_ = s.can, p = open_[Math.floor(Math.random() * open_.length)];
  await g.press(await g.at(id, p)); taps++; turns++; await quiet(3);
  const n = await g.save(id); if (n.cards[s.now][p] === null) fail('place ' + p + ' not taken', n);
  await quiet(26);
}
await quiet(12);
s = await g.save(id);
if (s.phase !== 'over') fail('never finished', s);
const want = short ? 6 : 13;
if (s.cards.some((c) => Object.values(c).filter((v) => v !== null).length !== want) || turns !== want * s.cards.length) fail('not a whole game', [turns, s.cards]);
if (s.togo !== 0) fail('turns left', s.togo);
const sum = (c) => { const v = Object.values(c).reduce((a, b) => a + (b ?? 0), 0), up = [1,2,3,4,5,6].reduce((a, k) => a + (c['n' + k] ?? 0), 0); return v + (up >= 63 ? 35 : 0); };
s.cards.forEach((c, i) => { if (sum(c) + 100 * s.extras[i] !== s.totals[i]) fail('total', [sum(c), s.extras[i], s.totals[i]]); });
console.log(size, seats, short, 'turns', turns, 'taps', taps, 'totals', s.totals.join(' '), 'crown', s.crown.join(' '), process.env.CARDS ? JSON.stringify(s.cards) : '', ((Date.now() - T0) / 1000).toFixed(0) + 's');
await g.ev(() => { __blind(false); place.invalidate(); __step(1); });
if (process.env.SHOTS) await g.shot(`${process.env.SHOTS}/${size}-${seats}${short}-over.png`);
await g.press(await g.at(id, 'button')); await quiet(8);
const again = await g.save(id); if (again.phase === 'over' || again.totals.some(Boolean)) fail('again', again);
if (g.errs.filter((e) => !/parallel_shader/.test(e)).length) fail('errors', g.errs);
await g.close();
