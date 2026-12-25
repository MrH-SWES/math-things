// Four in a Row by real taps, drags and keys, at one screen size. What stands in the rack always agrees with the rules.
//   node apps/games/tests/four-browser.mjs [phone|side|tablet|laptop|board]
import { open, SIZES } from './stage.mjs';
const [,, size = 'phone'] = process.argv;
const S = SIZES[size], g = await open({ ...S, dpr: 1, reduced: !!process.env.REDUCED }), id = 'four-in-a-row';
let bad = 0;
const ok = (name, v, more = '') => (v || bad++, console.log(size, v ? 'ok  ' : 'FAIL', name, v ? '' : JSON.stringify(more).slice(0, 260)));
const quiet = (ms) => g.ev((n) => { __blind(true); __step(n); __blind(false); }, Math.round(ms / 16.7));
const save = () => g.save(id), at = (k) => g.at(id, k);
const finger = async (path, end = true) => {
  if (S.touch) { await g.fingers('touchStart', [path[0]]); for (const p of path.slice(1)) await g.fingers('touchMove', [p]), await quiet(17); if (end) await g.fingers('touchEnd', []); }
  else { await g.pg.mouse.move(path[0].x, path[0].y); await g.pg.mouse.down(); for (const p of path.slice(1)) await g.pg.mouse.move(p.x, p.y), await quiet(17); if (end) await g.pg.mouse.up(); }
};
const line = (a, b, n = 9) => [...Array(n + 1).keys()].map((k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }));
const ready = async (ms = 9000) => { for (let t = 0; t < ms; t += 200) { const s = await save(); if (s.phase === 'play' || s.phase === 'over') return s; await quiet(200); } return save(); };
const agrees = (s) => s.cells.every((v, i) => { const d = s.seen.filter((d) => d[0] === i); return v === null ? !d.length : d.length === 1 && d[0][1] === v; }) && s.seen.every((d) => Math.abs(d[2] - ((d[0] % 7) - 3) * 1.06) < 0.02 && Math.abs(d[3] - (2.3 + Math.floor(d[0] / 7) * 1.06)) < 0.02);

await g.hold();
await g.step(300);
await g.ev((id) => place.enter(place.games.find((x) => x.id === id)), id);
await quiet(100);
await g.pg.click('[data-seats=two]');
let s = await ready();
await quiet(500);
const cam = () => g.ev(() => [...place.camera.position.toArray(), ...place.controls.target.toArray()]);
const c0 = await cam();
await g.press(await at('col3'));
await quiet(60);
s = await save();
ok('a tap drops one', s.moves === 1 && s.cells[3] === 0, s);
s = await ready();
ok('and the turn passes', s.now === 1 && s.phase === 'play' && agrees(s), s);
await g.press(await at('col0')); // the disc is still rising
s = await ready();
ok('a quick tap while the next disc is rising counts', s.moves === 2 && s.cells[0] === 1 && agrees(s), s);
await quiet(500);
await finger(line(await at('col1'), await at('col5')), false);
await quiet(200);
s = await save();
ok('sliding a finger carries the disc along', s.moves === 2 && s.up.col === 5 && Math.abs(s.up.x - 2.12) < 0.6, s.up);
S.touch ? await g.fingers('touchEnd', []) : await g.pg.mouse.up();
s = await ready();
ok('and letting go drops it there', s.moves === 3 && s.cells[5] === 0 && agrees(s), s);
await quiet(500);
const from = await at('col2'), gone = await at('desk');
await finger(line(from, { x: from.x, y: Math.min(S.h - 4, gone.y + S.h * 0.2) }));
s = await ready();
ok('letting go far from the rack drops nothing', s.moves === 3, [s.moves, from, gone]);
ok('the view has stayed put', (await cam()).every((v, i) => Math.abs(v - c0[i]) < 1e-3));
if (S.touch) {
  const a = await at('col2'), b = await at('col3');
  await g.fingers('touchStart', [{ ...a, id: 0 }]);
  await g.fingers('touchStart', [{ ...a, id: 0 }, { ...b, id: 1 }]);
  for (let k = 1; k < 9; k++) await g.fingers('touchMove', [{ x: a.x, y: a.y - k * 9, id: 0 }, { x: b.x, y: b.y - k * 9, id: 1 }]), await quiet(17);
  await g.fingers('touchEnd', []);
  await quiet(300);
  s = await save();
  ok('two fingers on the rack tilt the view and drop nothing', s.moves === 3 && (await cam()).some((v, i) => Math.abs(v - c0[i]) > 0.3), s.moves);
}
await g.pg.focus('canvas');
const next = Math.min(6, (await save()).up.col + 2);
for (const k of ['ArrowRight', 'ArrowRight', ' ']) await g.pg.keyboard.press(k);
s = await ready();
ok('arrows and Space work', s.moves === 4 && [next, next + 7].some((i) => s.cells[i] === 1), [next, s.cells]);
await quiet(300);
await g.pg.keyboard.press('4');
s = await ready();
ok('so do the number keys', s.moves === 5 && s.cells[3 + 7] === 0, s);
const deep = [0, 1, 2, 3, 4, 5].filter((r) => s.cells[3 + r * 7] !== null).length;
await quiet(300);
const buttons = await g.ev(() => { place.invalidate(); __step(20); return [...document.querySelectorAll('#choices button')].map((b) => b.textContent); });
ok('every column is a button for a screen reader', buttons.length === 7 && buttons[3] === `Column 4, ${deep} in it`, buttons);
// fill one column to the top: it takes no more
for (let k = 0; k < 6; k++) { s = await ready(); if (s.cells[41 - 0] === null && s.cells[6 + 35] === null) await g.press(await at('col6')); s = await ready(); if (s.phase === 'over') break; }
if (s.phase === 'play') { const n = s.moves; await g.press(await at('col6')); await quiet(500); s = await save(); ok('a full column takes no more', s.moves === n && s.phase === 'play', s); }
// whole games by random taps
let games = 0, over = 0, T0 = Date.now();
while (games < 4 && Date.now() - T0 < 22000) {
  s = await ready();
  if (s.phase === 'over') {
    await quiet(1600);
    s = await save();
    if (!agrees(s)) ok('the rack agrees at the end', false, s);
    if (s.winner !== null && !s.crown[s.winner]) ok('the winner has the crown', false, s);
    over++;
    await g.press(await at('button'));
    await quiet(2600);
    s = await ready();
    if (s.moves || s.seen.length || s.phase !== 'play') ok('the bar lets every disc go', false, s);
    games++;
    continue;
  }
  if (!agrees(s)) ok('the rack agrees', false, s);
  const open = [0, 1, 2, 3, 4, 5, 6].filter((c) => s.cells[c + 35] === null), c = open[Math.floor(Math.random() * open.length)];
  await g.press(await at('col' + c));
  await quiet(700);
  const n = await ready();
  if (n.moves !== s.moves + 1) ok('tap on column ' + c, false, n);
}
s = await save();
ok(`${games} whole games, wins ${s.wins.join(' and ')}`, over >= 2 && s.wins[0] + s.wins[1] >= over - 1, s.wins);
// the owl
await g.pg.click('[data-tool=four-in-a-row] #seats');
await g.pg.click('[data-seats=owl]');
let guard = 0;
for (s = await ready(); s.phase !== 'over' && guard++ < 40; s = await ready()) {
  if (s.now !== 0) { ok('it is the child\'s turn', false, s); break; }
  const open = [3, 2, 4, 1, 5, 0, 6].filter((c) => s.cells[c + 35] === null);
  await g.press(await at('col' + open[Math.floor(Math.random() * Math.min(4, open.length))]));
  await quiet(200);
}
await quiet(1500);
s = await save();
ok('a whole game against the owl', s.phase === 'over' && agrees(s), s);
ok('its level moved the right way', s.winner === null ? s.level === 1 : s.level === (s.winner ? 0 : 2), [s.winner, s.level]);
ok('no errors', !g.errs.filter((e) => !/parallel_shader/.test(e)).length, g.errs);
await g.close();
process.exitCode = bad ? 1 : 0;
