// Go by real taps and slides, at one screen size.   node apps/games/tests/go-browser.mjs [phone|side|tablet|laptop|board]
import { play } from './play.mjs';
const { Go } = await import('../go-rules.js');
const P = await play('go', { size: process.argv[2] ?? 'phone' }), { ok, tap, drag, ready, save, click, quiet } = P;
const c = (x, y) => 'c' + (y * 9 + x);
const agree = (s) => ok('every stone stands where the rules say', String(s.seen.map(([at, col]) => at + ':' + col).sort()) === String(s.cells.map((v, i) => (v === null ? null : i + ':' + ['#DC143C', '#4169E1'][v])).filter(Boolean).sort()), s);
let s = await ready();
ok('an empty board, red to start', s.cells.every((v) => v === null) && s.now === 0 && String(s.up) === '0' && s.goal === 1, s);
// corners and edges are as easy to hit as the middle
for (const [i, [x, y]] of [[0, 0], [8, 0], [0, 8], [8, 8], [4, 0], [8, 4]].entries()) {
  await tap(c(x, y));
  s = await ready();
  ok('a tap puts a stone on that crossing', s.cells[y * 9 + x] === i % 2 && s.now === (i + 1) % 2, [x, y, s]);
}
agree(s);
await tap(c(8, 8));
s = await ready();
ok('nothing happens on a crossing that is taken', s.moves === 6, s);
await drag(c(3, 3), c(5, 5), c(4, 4));
s = await ready();
ok('slide, and it lands where you let go', s.cells[40] === 0 && s.moves === 7, s);
await drag(c(2, 2), c(2, 5), { x: 6, y: 300 });
s = await ready();
ok('let go off the board and nothing is played', s.moves === 7 && s.aim === null, s);
for (const [x, y] of [[3, 4], [1, 1], [5, 4], [7, 7], [4, 3]]) await tap(c(x, y)), (s = await ready());
ok('one breath left: a gold ring', String(s.danger) === '40' && s.rings === 1, s);
await tap(c(1, 7));
s = await ready();
await tap(c(4, 5));
s = await ready();
ok('the first stone taken wins', s.over && s.winner === 1 && s.cells[40] === null && s.crown[1] && s.wins[1] === 1 && s.button === 'again', s);
agree(s);
await tap('button', 400);
s = await ready();
ok('play again, and the other one starts', !s.over && s.now === 1 && s.moves === 0 && !s.crown[1], s);
// first to five
await click('#goal');
s = await ready();
ok('the button at the top changes what there is to win', s.goal === 5 && s.moves === 0, s);
{
  const g = new Go({ goal: 5, first: s.now });
  let n = 0;
  while (!g.over && n++ < 200) {
    const open = g.open, best = open.filter((i) => g.look(i).taken.length), near = open.filter((i) => g.beside(i).some((b) => g.cells[b] === 1 - g.now));
    const at = (best.length ? best : near.length ? near : open)[Math.floor(Math.random() * (best.length || near.length || open.length))];
    g.play(at);
    await tap('c' + at);
    s = await ready();
    if (String(s.cells) !== String(g.cells) || String(s.taken) !== String(g.taken)) { ok('it plays by the rules', false, [at, s.cells, g.cells]); break; }
    agree(s);
  }
  ok('a whole game to five', s.over && s.winner === g.winner && s.taken[g.winner] >= 5, s);
}
// the whole game
await tap('button', 400);
await click('#goal');
s = await ready();
ok('the whole board to play for, and you may pass', s.goal === null && s.button === 'next', s);
const first = s.now;
for (let y = 0; y < 9; y++) for (const x of [4, 5]) await tap(c(x, y)), (s = await ready());
await tap('button', 300);
s = await ready();
ok('passed', s.now === 1 - first && !s.over, s);
await tap('button', 300);
await quiet(4500);
s = await ready();
const want = first === 0 ? [45, 36] : [36, 45];
ok('two passes, and the board is counted', s.over && String(s.count) === String(want) && s.winner === (want[0] > want[1] ? 0 : 1) && s.land === 63, s);
await P.end();
