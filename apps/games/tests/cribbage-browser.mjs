// Cribbage by real taps, whole games, at one screen size. Nobody's cards are ever showing out of turn, and the pegs,
// the numbers and the cards always agree with the rules.
//   node apps/games/tests/cribbage-browser.mjs [phone|side|tablet|laptop|board] [short]
import { open, SIZES } from './stage.mjs';
const { value } = await import('../cribbage-rules.js');
const [,, size = 'phone'] = process.argv;
const S = SIZES[size], g = await open({ ...S, dpr: 1, q: '?test&stored', reduced: !!process.env.REDUCED }), id = 'cribbage';
let bad = 0;
const seen = new Set();
const ok = (name, v, more = '') => { if (!v) bad++; if (v && seen.has(name)) return; seen.add(name); console.log(size, v ? 'ok  ' : 'FAIL', name, v ? '' : JSON.stringify(more).slice(0, 420)); };
const quiet = (ms) => g.ev((n) => { __blind(true); __step(n); __blind(false); }, Math.round(ms / 16.7));
const save = () => g.save(id), at = (k) => g.at(id, k), tap = async (k) => (await g.press(await at(k)), quiet(50));
// Everything that must always be true, looked at many times over
function check(s) {
  if (!s.hands) return;
  const hidden = s.up.filter((c) => s.hands.some((h, w) => h.includes(c) && !(w === s.turn && (s.open || s.phase === 'busy'))));
  if (['lay', 'cut', 'play'].includes(s.phase)) ok('nobody sees a hand out of turn', !hidden.length && (s.open || !s.up.some((c) => s.hands.flat().includes(c))), [s.phase, s.turn, s.open, s.up, s.hands]);
  if (['lay', 'cut', 'play', 'deal'].includes(s.phase)) ok('numbers and pegs agree with the rules', s.score.every((v, w) => s.shown[w] === v && Math.max(...s.pegs[w]) === v), [s.score, s.shown, s.pegs]);
  if (s.phase === 'play') ok('the table shows the count', s.line.reduce((a, c) => a + value(c), 0) === s.count && s.count < 31, [s.line, s.count]);
}
const ready = async (ms = 30000) => { let s; for (let t = 0; t < ms; t += 250) { s = await save(); check(s); if (['lay', 'cut', 'play', 'deal', 'over'].includes(s.phase)) return s; await quiet(250); } return s; };
const shelf = (s) => (s.turn ? 'blue' : 'red');

await g.hold();
await g.step(300);
const goal = process.argv[3] === 'short' ? 61 : 121;
await g.ev((id) => place.enter(place.games.find((x) => x.id === id)), id);
let s = await ready();
if (goal === 61) await g.pg.click('[active] #short');
await quiet(500);
const cam = () => g.ev(() => [...place.camera.position.toArray(), ...place.controls.target.toArray()]), c0 = await cam();
ok('six each, face down, and the other player starts', s.phase === 'lay' && s.hands.every((h) => h.length === 6) && !s.up.length && s.turn === 1 - s.dealer && String(s.lit) === shelf(s), s);
await tap(s.turn ? 'red' : 'blue');
ok('tapping the other shelf shows nothing', !(await save()).open);
await tap(shelf(s));
await quiet(400);
s = await save();
ok('a tap turns up the cards of whoever it is, and only theirs', s.open && String([...s.up].sort()) === String([...s.hands[s.turn]].sort()), s);
await tap('felt');
await quiet(400);
ok('a tap beside them turns them down again', !(await save()).open && !(await save()).up.length);
await tap(shelf(s));
await quiet(400);
const [a, b, c] = s.hands[s.turn];
await tap('card' + a), await tap('card' + b), await tap('card' + c);
s = await save();
ok('two are chosen, the newest two', String(s.chosen) === String([b, c]) && String(s.lit) === 'crib', s);
await quiet(300);
await tap('card' + c);
ok('and one can be put back', String((await save()).chosen) === String([b]));
await tap('card' + c);
await quiet(200);
await tap('crib');
s = await ready();
ok('they go into the crib, and the hand turns down', String(s.crib) === String([b, c]) && s.phase === 'lay' && s.turn === s.dealer && !s.up.length, s);

// whole games by taps
const T0 = Date.now(), want = 40000;
let games = 0, deals = 0, plays = 0, goes = 0;
while (Date.now() - T0 < want && games < (goal === 61 ? 2 : 1)) {
  s = await ready();
  if (s.phase === 'over') { games++; await quiet(1500); s = await save(); ok('somebody has ' + goal + ' and nobody else has', s.goal === goal && s.score[s.winner] >= goal && s.score[1 - s.winner] < goal && s.shown[s.winner] === goal, s); await quiet(4000); await tap('pack'); const n = await ready(); ok('the pack starts another game', n.phase === 'lay' && String(n.score) === '0,0', n); continue; }
  if (s.phase === 'deal') { deals++; ok('every card is back in the pack before a deal', !s.up.length); await tap('pack'); await quiet(200); continue; }
  if (s.phase === 'cut') { await tap('pack'); await quiet(300); s = await ready(); ok('one is turned up, and it stays up', s.up.includes(s.starter), s); continue; }
  const one = s.phase === 'play' && s.hands[s.turn].length === 1, who = s.turn, n = s.hands[who].length;
  await tap(shelf(s));
  await quiet(350);
  if (one) { plays++; continue; }
  s = await save();
  if (!s.open) { ok('the shelf opens', false, s); break; }
  if (s.phase === 'lay') { const [x, y] = [...s.hands[who]].sort(() => Math.random() - 0.5); await tap('card' + x); await quiet(200); await tap('card' + y); await quiet(250); await tap('crib'); await quiet(200); s = await save(); ok('two laid away', s.hands[who].length === 4, s); continue; }
  const fits = s.hands[who].filter((k) => s.count + value(k) <= 31), not = s.hands[who].find((k) => s.count + value(k) > 31);
  if (not !== undefined) { await tap('card' + not); await quiet(450); ok("one that won't fit isn't played", (await save()).hands[who].length === n); }
  await tap('card' + fits[Math.floor(Math.random() * fits.length)]);
  await quiet(100);
  plays++;
  s = await save();
  if (s.hands[who].length !== n - 1) { ok('a tap plays the card', false, [s, fits]); break; }
  ok('a tap plays the card', true);
}
ok(`${games} whole games, ${deals} more deals, ${plays} cards by hand`, games >= 1, s);
ok('the view has stayed put', (await cam()).every((v, i) => Math.abs(v - c0[i]) < 1e-3));
s = await ready();
if (s.phase === 'lay' || s.phase === 'play') {
  if (!s.open) await tap(shelf(s));
  await g.ev(() => { __step(40); document.querySelector('#focusDone').click(); __step(30); });
  s = await save();
  ok('Done turns the cards down', !s.open && !s.up.some((k) => s.hands.flat().includes(k)), s);
}
ok('no errors', !g.errs.filter((e) => !/parallel_shader/.test(e)).length, g.errs);
await g.close();
process.exitCode = bad ? 1 : 0;
