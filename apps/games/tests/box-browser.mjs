// Shut the box by real pushes and throws.   node apps/games/tests/box-browser.mjs [phone|side|tablet|laptop|board] [seats]
import { play } from './play.mjs';
const { NUMBERS, makes, sum } = await import('../box-rules.js');
const [, , size = 'phone', seats = 'two'] = process.argv;
const P = await play('box', { size, seats }), { ok, tap, drag, ready, save, click, quiet } = P;
const DOWN = 1.55, UP = -0.42;
const agree = (s) => {
  ok('a flap is down when its number is shut, and leans when it is pressed', s.leans.every((l, i) => Math.abs(l - (!s.open.includes(i + 1) ? DOWN : s.down.includes(i + 1) ? 0.34 : UP)) < 0.03), s);
  ok('the dice lie where they were thrown, in the tray', s.dice.every(([x, y], i) => (i && s.aside) || (x > s.walls.x0 && x < s.walls.x1 && y > s.walls.y0 && y < s.walls.y1)), s);
};
const PLAYER = ['#dc143c', '#4169e1', '#ffd700', '#4cbb17', '#ff7f00', '#6b3fa0'];
let s = await ready();
ok('all nine up, in the color of whoever starts', s.open.length === 9 && s.phase === 'roll' && s.button === 'roll' && s.color === PLAYER[s.now], s);
await tap('f5');
s = await ready();
ok('no pushing before a roll', !s.down.length && s.phase === 'roll', s);
await tap('dish');
ok('and no dish yet', !(await save()).aside);
await tap('button');
s = await ready();
ok('the button rolls them', s.roll === sum(s.shown) && s.phase === 'shut', s);
agree(s);
{ // one that can't be part of it springs back; one that can leans; press again and it comes up
  const big = NUMBERS.find((n) => n > s.roll);
  if (big) { await tap('f' + big, 500); s = await ready(); ok('too much springs back', !s.down.length, s); agree(s); }
  const part = NUMBERS.find((n) => n < s.roll && makes(NUMBERS.filter((o) => o !== n), s.roll - n));
  await tap('f' + part, 400);
  s = await ready();
  ok('part of it leans', String(s.down) === String([part]), s);
  agree(s);
  await tap('f' + part, 400);
  s = await ready();
  ok('and comes back up', !s.down.length, s);
}
let flings = 0, ones = 0, turns = 0, games = 0;
const T0 = Date.now();
while (Date.now() - T0 < (+process.env.FOR || 32000) && games < 2) {
  s = await ready();
  if (s.over) {
    ok('the lowest score wins', s.winner.every((w) => s.scores[w] === Math.min(...s.scores.filter((x) => x !== null))) && (seats === 'alone' || s.winner.every((w) => s.crown[w])) && s.button === 'again', s);
    games++;
    await tap('button', 500);
    continue;
  }
  await quiet(320); // flaps on their way
  s = await ready();
  agree(s);
  turns = Math.max(turns, s.turns);
  ok('the flaps are the color of whoever is playing', s.color === PLAYER[s.now] && String(s.up) === String(s.now), s);
  if (s.phase === 'roll') {
    if (s.one !== ![7, 8, 9].some((n) => s.open.includes(n))) ok('one die once 7, 8 and 9 are shut', false, s);
    if (s.one && !s.aside && sum(s.open) <= 6) { await tap('dish', 400); s = await ready(); ok('a die can sit in the dish', s.aside, s); ones++; }
    if (flings++ % 2) await drag('die0', 'tray', 'far');
    else await tap('button');
    const before = s.now, t = s.turns;
    s = await ready();
    if (s.turns === t && s.now === before && !s.over) ok('what they show is the roll', s.roll === (s.aside ? s.shown[0] : sum(s.shown)), s);
  } else {
    const n = s.open.filter((n) => !s.down.includes(n) && makes(s.open.filter((o) => o !== n && !s.down.includes(o)), s.roll - sum(s.down) - n)).at(-1);
    await tap('f' + n, 100);
  }
}
ok('turns were played', turns > 0 || games > 0, s);
console.log(size, seats, { flings, ones, games });
await click('#again');
s = await ready();
await click('#rounds');
s = await ready();
ok('the long game', s.rounds === 5 && s.open.length === 9 && !s.turns, s);
await P.end();
