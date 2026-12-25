// Mancala by real taps.   node apps/games/tests/mancala-browser.mjs [phone|side|tablet|laptop|board]
import { play } from './play.mjs';
const { Mancala } = await import('../mancala-rules.js');
const P = await play('mancala', { size: process.argv[2] ?? 'phone' }), { ok, tap, drag, ready, click } = P;
const agree = (s, g) => {
  ok('the stones lie where the rules say, and the figures agree', String(s.lie) === String(s.cells) && String(s.count) === String(s.cells), s);
  if (g) ok('it plays by the rules', String(s.cells) === String(g.cells) && s.now === g.now && s.over === g.over, [s, g]);
  if (!s.over) ok('the wells are bright for whoever is playing', s.bright[s.now] === 1 && s.bright[1 - s.now] === 0, s);
};
let s = await ready();
ok('four in each, red to start', String(s.cells) === '4,4,4,4,4,4,0,4,4,4,4,4,4,0' && s.now === 0, s);
await tap('p9');
s = await ready();
ok("not from the other player's side", s.moves === 0, s);
await tap('p2');
s = await ready();
ok('last one in the store: go again', s.moves === 1 && s.now === 0 && s.cells[6] === 1, s);
await tap('p2');
s = await ready();
ok('an empty one does nothing', s.moves === 1, s);
await drag('p0', 'p3', { x: 5, y: 5 });
s = await ready();
ok('slide off it and nothing happens', s.moves === 1, s);
await click('#again');
await click('#stones');
s = await ready();
ok('two in each for a short one', s.cells.reduce((a, b) => a + b) === 24 && !s.moves, s);
let len = 0;
for (const short of [true, false]) {
  if (!short) await click('#stones'), (s = await ready());
  const g = new Mancala({ first: s.now, stones: short ? 2 : 4 }), seen = { again: 0, took: 0 };
  while (!g.over) {
    const best = g.open.map((i) => { const c = Object.assign(new Mancala(), structuredClone({ ...g })); const r = c.play(i); return [r.took ? 3 : r.again ? 2 : Math.random(), i]; }).sort((a, b) => b[0] - a[0])[0][1];
    const r = g.play(best);
    (seen.again += !!r.again), (seen.took += !!r.took), len++;
    await tap('p' + best);
    await ready(20000);
    await P.quiet(220);
    s = await ready();
    agree(s, g);
    if (String(s.cells) !== String(g.cells)) break;
  }
  ok('most stones wins', s.over && s.winner === g.winner && s.cells[6] + s.cells[13] === (short ? 24 : 48) && s.button === 'again', s);
  console.log(process.argv[2] ?? 'phone', seen);
}
await tap('button', 400);
s = await ready();
ok('play again', !s.over && !s.moves, s);
await P.end();
