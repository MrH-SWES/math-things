// Nim by real taps and slides.   node apps/games/tests/nim-browser.mjs [phone|side|tablet|laptop|board]
import { play } from './play.mjs';
const { Nim } = await import('../nim-rules.js');
const P = await play('nim', { size: process.argv[2] ?? 'phone' }), { ok, tap, drag, ready, click, quiet } = P;
const settled = async () => { await ready(); await quiet(260); const s = await ready(); ok('the stones on the board are the ones the rules say', s.shown === s.counts.reduce((a, b) => a + b, 0), s); ok('the ones picked up are up, and no others', String(s.high.map(([r, i]) => i).sort()) === String(s.up?.[1] ?? []) && s.high.every(([r]) => r === s.up[0]), s); return s; };
let s = await settled();
ok('three, four, five, and the last one wins', String(s.counts) === '3,4,5' && s.lastWins && s.tile === 0 && String(s.standing) === '0', s);
await tap('s22'), await tap('s24');
s = await settled();
ok('tap the ones you want', String(s.up) === '2,2,4' && s.button === 'take', s);
await tap('s24');
s = await settled();
ok('and put one back', String(s.up) === '2,2', s);
await tap('s01');
s = await settled();
ok('another row lets go of the first', String(s.up) === '0,1', s);
await drag('s10', 's13');
s = await settled();
ok('run along a row and they all come up', String(s.up) === '1,0,1,2,3', s);
await drag('s13', 's11');
s = await settled();
ok('and back down', String(s.up) === '1,0', s);
await tap('button');
s = await settled();
ok('the button takes them', String(s.counts) === '3,3,5' && s.now === 1 && !s.up && s.button === null, s);
await tap('s10');
s = await settled();
ok('nothing where one was', !s.up, s);
await tap('tile');
s = await settled();
ok('the tile stays once a stone is gone', s.lastWins, s);
await click('#again');
await tap('s05', 300);
s = await settled();
ok('before that a row can be made longer', String(s.counts) === '6,4,5', s);
for (let k = 0; k < 4; k++) {
  if (k) await click('#rows'), (s = await settled());
  if (k % 2 === (s.lastWins ? 1 : 0)) { const was = s.lastWins; await tap('tile', 500); s = await settled(); ok('the tile turns over', s.lastWins === !was && s.tile === (s.lastWins ? 0 : 3.14), s); }
  const g = new Nim({ first: s.now, rows: s.counts, lastWins: s.lastWins });
  while (!g.over) {
    const open = g.rows.map((r, i) => (r.some(Boolean) ? i : -1)).filter((i) => i >= 0), row = open[Math.floor(Math.random() * open.length)];
    const there = g.rows[row].map((v, i) => (v ? i : -1)).filter((i) => i >= 0), n = 1 + Math.floor(Math.random() * there.length), list = there.slice(-n);
    if (n > 2) await drag(`s${row}${list[0]}`, `s${row}${list.at(-1)}`);
    else for (const i of list) await tap(`s${row}${i}`);
    await tap('button');
    g.take(row, list);
    s = await settled();
    if (String(s.counts) !== String(g.counts)) { ok('it plays by the rules', false, [list, s, g]); break; }
  }
  ok('the last stone decides it, the way the tile says', s.over && s.winner === g.winner && s.crown[s.winner] && s.button === 'again', s);
}
ok('all the rows were tried', s.layout === 0, s);
await tap('button', 300);
s = await settled();
ok('play again', !s.over && !s.moves, s);
await P.end();
