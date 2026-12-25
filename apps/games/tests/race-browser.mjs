// Prime Race by real taps, throws and keys, at one screen size. What stands on the stairs always agrees with the rules.
//   node apps/games/tests/race-browser.mjs [phone|side|tablet|laptop|board]
import { open, SIZES } from './stage.mjs';
const { ways, isPrime } = await import('../race-rules.js');
const [,, size = 'phone'] = process.argv;
const S = SIZES[size], g = await open({ ...S, dpr: 1, reduced: !!process.env.REDUCED }), id = 'prime-race';
let bad = 0;
const ok = (name, v, more = '') => (v || bad++, console.log(size, v ? 'ok  ' : 'FAIL', name, v ? '' : JSON.stringify(more).slice(0, 300)));
const quiet = (ms) => g.ev((n) => { __blind(true); __step(n); __blind(false); }, Math.round(ms / 16.7));
const save = () => g.save(id), at = (k) => g.at(id, k);
const stage = (list, dice) => g.ev(([id, list, dice]) => place.games.find((x) => x.id === id).api.stage(list, dice), [id, list, dice]);
const drag = async (a, b, n = 8) => {
  const p = (k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  if (S.touch) { await g.fingers('touchStart', [a]); for (let k = 1; k <= n; k++) await g.fingers('touchMove', [p(k)]), await quiet(17); await g.fingers('touchEnd', []); }
  else { await g.pg.mouse.move(a.x, a.y); await g.pg.mouse.down(); for (let k = 1; k <= n; k++) await g.pg.mouse.move(p(k).x, p(k).y), await quiet(17); await g.pg.mouse.up(); }
};
const ready = async (ms = 14000) => { for (let t = 0; t < ms; t += 250) { const s = await save(); if (['roll', 'move', 'over'].includes(s.phase)) return s; await quiet(250); } return save(); };
const agrees = (s) => s.at.every((n, i) => s.stand[i].n === n && !s.stand[i].moving && Math.abs(s.stand[i].x - (((n - 1) % 10) - 4.5) * 0.98) < 0.3 && Math.abs(s.stand[i].z - (0.59 + Math.floor((n - 1) / 10) * 0.3)) < 0.02);
const cam = () => g.ev(() => [...place.camera.position.toArray(), ...place.controls.target.toArray()]);

await g.hold();
await g.step(300);
await g.ev((id) => place.enter(place.games.find((x) => x.id === id)), id);
await quiet(100);
await g.pg.click('[data-seats=two]');
let s = await ready();
await quiet(700);
const c0 = await cam();
await g.press(await at('button'));
s = await ready();
ok('the button rolls both dice, and they read as they landed', s.phase === 'move' && String(s.dice) === String(s.shown), s);
const want = (n, dice) => [...new Set(dice.filter(Boolean).flatMap((d) => ways(n, d).map((w) => w.to)))].sort((a, b) => a - b);
ok('every step a die can reach is lit, and no other', String([...s.options].sort((a, b) => a - b)) === String(want(1, s.dice)) && s.signs.length === s.options.length, s);
const wrong = [30, 25, 40].find((n) => !s.options.includes(n));
await g.press(await at('step' + wrong));
await quiet(300);
ok('a tap on any other step does nothing', (await save()).at[0] === 1);
let to = s.options[0];
await g.press(await at('step' + to));
s = await ready();
ok('a tap goes there', s.at[0] === to && agrees(s) && s.dice?.filter(Boolean).length === 1, s);
await g.press(await at('step' + s.options[0]));
s = await ready();
ok('the second die finishes the turn', s.phase === 'roll' && agrees(s), s);
ok('the view has stayed put', (await cam()).every((v, i) => Math.abs(v - c0[i]) < 1e-3));

// a turn set up so everything happens: leap, knock somebody down, take a prime's light, roll again, ring the bell
const me = s.now, them = 1 - me, set = (a, b) => (me ? [b, a] : [a, b]);
await stage(set(12, 48), [4, 5]);
await quiet(300);
await g.press(await at('button'));
s = await ready();
await g.press(await at('step48'));
s = await ready();
ok('landing on somebody sends them down a flight', s.at[me] === 48 && s.at[them] === 38 && agrees(s), s);
const lit = s.lit;
await g.press(await at('step53'));
s = await ready();
ok('a lit prime means the same player rolls again, and it goes out', s.phase === 'roll' && s.now === me && s.lit === lit - 1 && agrees(s), s);
await stage(set(30, 38), [2, 1]);
await quiet(300);
await g.pg.focus('canvas');
await g.pg.keyboard.press(' ');
s = await ready();
for (let k = 0; k < s.options.length && (await g.ev(() => document.activeElement.tagName)) === 'CANVAS'; k++) { await g.pg.keyboard.press('ArrowLeft'); if (k === 0) break; }
await g.pg.keyboard.press('Enter');
s = await ready();
await quiet(1500);
s = await save();
ok('keys roll, choose and go; sixty wins', s.phase === 'over' && s.winner === me && s.at[me] === 60 && s.crown[me] && s.wins[me] === 1, s);
await quiet(3500);
await g.press(await at('button'));
s = await ready();
ok('the button starts again from 1, with every prime lit', s.phase === 'roll' && String(s.at) === '1,1' && s.lit === 17 && agrees(s), s);
await quiet(900);
// throwing by hand
const f = await at('felt'), b = await at('button');
await drag(f, { x: f.x + (b.x - f.x) * 0.45, y: f.y + 12 });
s = await ready();
ok('a fling across the felt rolls too', s.phase === 'move' && String(s.dice) === String(s.shown), s);
ok('and the view stays put', (await cam()).every((v, i) => Math.abs(v - c0[i]) < 1e-3));
const from = await at('step' + s.options[0]);
await drag(from, { x: from.x + 60, y: from.y + 60 });
await quiet(200);
let c1 = await cam();
ok('a slide that begins on a lit step moves the view and nobody', String((await save()).at) === '1,1' && c1.some((v, i) => Math.abs(v - c0[i]) > 0.2));
if (S.touch) {
  const a = await at('felt'), q = await at('sum');
  await g.fingers('touchStart', [{ ...a, id: 0 }]);
  await g.fingers('touchStart', [{ ...a, id: 0 }, { ...q, id: 1 }]);
  for (let k = 1; k < 9; k++) await g.fingers('touchMove', [{ x: a.x, y: a.y - k * 8, id: 0 }, { x: q.x, y: q.y - k * 8, id: 1 }]), await quiet(17);
  await g.fingers('touchEnd', []);
  await quiet(300);
  ok('two fingers tilt it', (await cam()).some((v, i) => Math.abs(v - c1[i]) > 0.3) && (await save()).phase === 'move');
}
const buttons = await g.ev(() => { place.invalidate(); __step(70); return [...document.querySelectorAll('#choices button')].map((b) => b.textContent); });
ok('every move is a button for a screen reader', buttons.length === s.options.length && buttons.every((t) => /^1 (times|plus) \d: go to \d/.test(t)), buttons);

// whole games by random taps with four, then against the owl
for (const [seats, budget] of [['four', 20000], ['owl', 25000]]) {
  await g.pg.click(`[data-tool=${id}] #seats`);
  await g.pg.click(`[data-seats=${seats}]`);
  let turns = 0;
  const T0 = Date.now();
  for (s = await ready(); s.phase !== 'over' && Date.now() - T0 < budget; s = await ready()) {
    if (!agrees(s)) { ok('the stairs agree', false, s); break; }
    if (s.phase === 'roll') { await g.press(await at('button')); turns++; await quiet(600); continue; }
    const n = s.at[s.now];
    if (String([...s.options].sort((a, b) => a - b)) !== String(want(n, s.dice))) { ok('what is lit is right', false, s); break; }
    to = s.options.includes(60) ? 60 : Math.random() < 0.7 ? Math.max(...s.options) : s.options[Math.floor(Math.random() * s.options.length)];
    const who = s.now;
    await g.press(await at('step' + to));
    await quiet(100);
    const m = await ready();
    const fell = [to, to - 10, to - 20, 1].includes(m.at[who]); // the owl may have been and knocked them down
    if (!fell && m.phase !== 'over' && m.now === who) { ok(`tap on ${to}`, false, m); break; }
  }
  await quiet(1500);
  s = await save();
  ok(`a whole game with ${seats}, ${turns} rolls by hand`, s.phase === 'over' && s.at[s.winner] === 60 && s.crown[s.winner], s);
}
ok('no errors', !g.errs.filter((e) => !/parallel_shader/.test(e)).length, g.errs);
await g.close();
process.exitCode = bad ? 1 : 0;
