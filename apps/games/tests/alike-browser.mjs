// Four Alike by real taps and drags.   node apps/games/tests/alike-browser.mjs [phone|side|tablet|laptop|board]
import { play } from './play.mjs';
const { Alike } = await import('../alike-rules.js');
const P = await play('alike', { size: process.argv[2] ?? 'phone' }), { ok, tap, drag, ready, click, quiet } = P;
const COLOR = ['#dc143c', '#4169e1'];
const still = async () => { await ready(); await quiet(420); const s = await ready(); ok('every piece is where the rules say', !s.astray.length, s); if (!s.over) ok('the ring is the color of whoever places next', s.ring === COLOR[s.phase === 'place' ? s.now : 1 - s.now] && String(s.up) === String(s.now), s); return s; };
let s = await still();
ok('sixteen in the tray, red to choose', s.stock.length === 16 && s.phase === 'give' && s.now === 0 && s.button === null, s);
await tap('c5');
s = await still();
ok('nothing to place yet', s.phase === 'give', s);
for (const p of [0, 7, 8, 15]) { // the ones at the ends and in both rows can all be hit
  await tap('g' + p);
  s = await still();
  ok('a tap hands over that piece', s.hand === p && s.phase === 'place', [p, s]);
  await tap('g' + s.stock[3]);
  s = await still();
  ok('no swapping it', s.hand === p, s);
  const c = { 0: 0, 7: 6, 8: 9, 15: 15 }[p];
  await (p % 2 ? drag('ring', 'c' + c) : tap('c' + c));
  s = await still();
  ok('it goes in that dish', s.cells[c] === p && s.phase === 'give', [p, s]);
}
await drag('g3', 'c10');
s = await still();
ok('or carry a piece over', s.hand === 3, s);
await drag('ring', 'c5', 'c0', { x: 5, y: 60 });
s = await still();
ok('let go nowhere and it goes back to the ring', s.hand === 3 && s.phase === 'place', s);
await tap('c0');
s = await still();
ok('not on top of another', s.hand === 3, s);
await tap('button', 300);
s = await still();
ok('a wrong call changes nothing', !s.over && s.phase === 'place', s);
await click('#again');
await click('#squares');
s = await still();
ok('squares count too, if you like', s.squares && s.stock.length === 16, s);
// whole games. The first player misses rows now and then, and the other may catch them.
let caught = 0, own = 0, drawn = 0;
for (let k = 0; k < 3; k++) {
  if (k === 1) await click('#squares'), (s = await still());
  const g = new Alike({ first: s.now, squares: s.squares });
  while (!g.over) {
    if (g.rows.length && (g.phase === 'place' || k !== 1 || !g.stock.length)) {
      g.phase === 'place' ? caught++ : own++;
      g.call();
      await tap('button', 200);
    } else if (g.phase === 'give') {
      const p = g.stock[Math.floor(Math.random() * g.stock.length)];
      g.give(p), await tap('g' + p);
    } else {
      const free = g.cells.map((v, c) => (v === null ? c : -1)).filter((c) => c >= 0), c = free[Math.floor(Math.random() * free.length)];
      g.place(c), await (c % 3 ? tap('c' + c) : drag('ring', 'c' + c));
    }
    s = await still();
    if (String(s.cells) !== String(g.cells) || s.over !== g.over) { ok('it plays by the rules', false, [s, g]); break; }
  }
  drawn += g.winner === null;
  ok('whoever saw it wins', s.over && s.winner === g.winner && s.button === 'again' && (g.winner === null || (s.crown[g.winner] && s.gold >= 4)), s);
  await tap('button', 500);
  s = await still();
  ok('play again', !s.over && s.stock.length === 16 && !s.gold, s);
}
console.log(process.argv[2] ?? 'phone', { own, caught, drawn });
await P.end();
