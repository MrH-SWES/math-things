// Prime Race by real taps, at one screen size: every kind of card, then whole games. What is drawn always agrees with
// the rules.   node apps/games/tests/race-browser.mjs [phone|side|tablet|laptop|board] [two|three|four] [short]
import { open, SIZES } from './stage.mjs';
const { PACK, HOME } = await import('../race-rules.js');
const [,, size = 'phone', seats = 'two', short = ''] = process.argv;
const g = await open({ ...SIZES[size], dpr: 1, reduced: !!process.env.REDUCED }), id = 'prime-race';
let bad = 0;
const seen = new Set();
const ok = (name, v, more = '') => { if (!v) bad++; if (v && seen.has(name)) return; seen.add(name); console.log(size, v ? 'ok  ' : 'FAIL', name, v ? '' : JSON.stringify(more).slice(0, 700)); };
const quiet = (ms) => g.ev((n) => { __blind(true); __step(n); __blind(false); }, Math.ceil(ms / 16.7));
const save = () => g.save(id), at = (k) => g.at(id, k), tap = async (k) => (await g.press(await at(k)), quiet(40));
const stage = (o) => g.ev(([id, o]) => place.games.find((x) => x.id === id).api.stage(o), [id, o]);
const kind = (k, n) => PACK.find((c) => c.kind === k && (!n || c.n === n)).id;
const REST = ['roll', 'move', 'show', 'pick', 'over'];
function check(s) {
  if (!REST.includes(s.phase) || s.phase === 'show') return;
  const flat = s.at.flat();
  ok('runners stand where the rules say', s.stand.every((r, i) => r.n === flat[i] || r.moving), [flat, s.stand]);
  if (s.phase === 'move' && !s.out) ok('a sign for every way to go', s.signs === s.options.length && (s.options.length > 0 || !s.dice.length), s);
}
const ready = async (ms = 20000) => { let s; for (let t = 0; t < ms; t += 200) { s = await save(); if (REST.includes(s.phase) && !s.stand.some((r) => r.moving)) { check(s); return s; } await quiet(200); } return s; };
const roll = async (o) => { if (o) await stage(o); await tap('button'); await quiet(300); return ready(); };
const go = async (to) => { const s = await save(), i = s.options.findIndex((o) => o.to === to); if (i < 0) { ok('can go to ' + to, false, s); return s; } await tap('sign' + i); await quiet(100); return ready(); };
const look = async () => { await g.press({ x: SIZES[size].w / 2, y: SIZES[size].h / 2 }); await quiet(300); return ready(); };

await g.hold();
await g.step(300);
await g.ev((id) => place.enter(place.games.find((x) => x.id === id)), id);
await g.pg.click(`[data-seats=${seats}]`);
if (short) await g.pg.click('[active] #short');
await quiet(900);
const cam = () => g.ev(() => [...place.camera.position.toArray(), ...place.controls.target.toArray()]), c0 = await cam();
let s = await ready();
ok('everybody on 0, first player to roll', s.phase === 'roll' && s.at.flat().every((n) => n === 0) && s.now === 0 && s.button, s);
if (!short && seats === 'two') {
  // a plain turn on both runners, and the dice are what the rules were told
  s = await roll();
  ok('the numbers rolled are the numbers shown', String([...new Set(s.dice)].sort()) === String([...new Set(s.shown)].sort()) && s.dice.length === (s.shown[0] === s.shown[1] ? 4 : 2), s);
  await stage({ at: [[0, 0], [0, 0]] });
  while (s.phase === 'move' && s.now === 0) s = await go(s.options.find((o) => o.op === '+').to);
  s = await ready();
  if (s.phase === 'show') s = await look();
  while (s.now === 1) { if (s.phase === 'roll') s = await roll({ at: [[0, 0], [0, 0]], dice: [1, 2] }); else s = await go(s.options.find((o) => o.op === '+').to); }
  // both runners in one turn, and the other's bumped home at the end
  s = await roll({ at: [[12, 34], [36, 60]], dice: [3, 9], bare: true });
  ok('signs for the first runner', JSON.stringify(s.options.map((o) => o.to)) === '[36,4,15,9,21,3]', s.options);
  await tap('runner01');
  ok('tap the other and they are for that one', (await save()).sel === 1 && (await save()).options.some((o) => o.to === 43));
  await tap('runner00');
  s = await go(36);
  ok('not bumped until the move is over', s.at[1][0] === 36 && s.dice.length === 1 && s.phase === 'move', s);
  await tap('runner01');
  await quiet(60);
  s = await go(25);
  ok('bumped to 0, and the turn passes', s.at[1][0] === 0 && s.now === 1 && s.phase === 'roll', s);
  // two ways to one step, by different numbers
  s = await roll({ at: [[36, 25], [3, 0]], dice: [3, 6], bare: true });
  ok('3 × 3 and 3 + 6 both have a sign on 9', s.options.filter((o) => o.to === 9).length === 2, s.options);
  await tap('sign' + s.options.findIndex((o) => o.to === 9 && o.die === 6));
  s = await ready();
  ok('and the one tapped is the one used', s.at[1][0] === 9 && String(s.dice) === '3', s);
  s = await go(12);
  // a double, and cards to keep
  s = await roll({ at: [[10, 20], [12, 0]], dice: [1, 1], card: kind('by', 6), bare: true });
  ok('a double is four', s.dice.length === 4);
  s = await go(11), s = await go(12), s = await go(13), s = await go(14);
  await stage({ at: [[10, 20], [40, 0]] });
  while (s.now === 1) { if (s.phase === 'roll') s = await roll({ dice: [2, 3] }); else s = await go(s.options.find((o) => o.op === '−').to); }
  s = await roll({ at: [[8, 20], [40, 0]], dice: [2, 1], card: kind('by', 6) });
  s = await go(10), s = await go(11);
  ok('a prime past ten gives a card to look at', s.phase === 'show' && s.card === 'by', s);
  s = await look();
  ok('one to keep goes to the rack', String(s.kept[0]) === String(kind('by', 6)) && s.now === 1 && s.phase === 'roll', s);
  s = await roll({ at: [[11, 20], [40, 70]], dice: [2, 3], kept: [[1, kind('hold')]] });
  await tap('card' + kind('hold'));
  await quiet(400);
  await tap('rack0');
  s = await ready();
  ok('a card can be played on the other rack', s.held[0] && !s.kept[1].length, s);
  s = await go(38), s = await go(35);
  s = await roll({ dice: [2, 5], kept: [[0, kind('clear')]] });
  ok('and then they may only take away or divide', s.options.every((o) => '−÷'.includes(o.op)), s.options);
  await tap('card' + kind('by', 6));
  await quiet(400);
  ok('a kept number shows its own ways', String((await save()).options.map((o) => o.op + o.die)) === '−6', (await save()).options);
  await tap('card' + kind('by', 6));
  await quiet(400);
  s = await go(9), s = await go(4);
  ok('with a card still to play, the turn waits for the button', s.phase === 'move' && s.button && s.usable.length >= 1 && s.now === 0, s);
  await stage({ at: [[4, 20], [5, 21]] });
  await tap('card' + kind('clear'));
  await quiet(400);
  await tap('runner01');
  s = await ready();
  ok('clearing sends whoever is within two steps back', String(s.at) === '4,20,5,0' && !s.kept[0].includes(kind('clear')), s);
  await tap('button');
  s = await ready();
  ok('the button ends the turn', s.now === 1 && s.phase === 'roll', s);
  // every card that happens at once
  const now = async (card, setup, to, end) => {
    while (s.now === 1) { if (s.phase === 'roll') s = await roll({ at: [[0, 0], [50, 0]], dice: [1, 3] }); else if (s.button) (await tap('button'), (s = await ready())); else s = await go(s.options.find((o) => o.op === '−').to); if (s.phase === 'show') s = await look(); if (s.phase === 'pick') s = await done(s); }
    s = await roll({ at: setup, dice: [1, 2], card });
    for (const n of to) s = await go(n);
    if (s.phase === 'move' && s.button) await tap('button'), (s = await ready());
    ok('drew ' + PACK[card].kind, s.phase === 'show' && s.card === PACK[card].kind, s);
    s = await look();
    if (s.phase === 'pick') s = await end(s);
    return s;
  };
  const done = async (s) => { const t = s.picks[0][0]; await tap(Array.isArray(t) ? `runner${t[0]}${t[1]}` : 'card' + t.id); await quiet(300); let n = await save(); if (n.phase === 'pick') { const u = n.lit[0]; await tap(`runner${u[0]}${u[1]}`); } return ready(); };
  s = await now(kind('flip'), [[34, 0], [73, 5]], [35, 37]);
  ok('37 turns into 73 and bumps', String(s.at) === '73,0,0,5' && s.now === 1, s);
  s = await now(kind('back'), [[34, 0], [30, 5]], [35, 37]);
  ok('back to the nearest', String(s.at) === '30,0,0,5', s);
  s = await now(kind('ahead'), [[34, 0], [60, 5]], [35, 37]);
  ok('on to the nearest', String(s.at) === '60,0,0,5', s);
  s = await now(kind('again'), [[34, 0], [60, 5]], [35, 37]);
  ok('roll again', s.now === 0 && s.phase === 'roll' && String(s.at) === '37,0,60,5', s);
  s = await now(kind('to64'), [[34, 0], [60, 5]], [35, 37], async () => { await tap('runner01'); return ready(); });
  ok('anybody to 64', String(s.at) === '37,64,60,5', s);
  s = await now(kind('swap'), [[34, 0], [60, 5]], [35, 37], async () => { await tap('runner01'); await quiet(300); await tap('runner10'); return ready(); });
  ok('two change places', String(s.at) === '37,60,0,5', s);
  await stage({ kept: [[1, kind('by', 4)]] });
  s = await now(kind('steal'), [[34, 0], [60, 5]], [35, 37], async (s) => { await tap('card' + s.picks[0][0].id); return ready(); });
  ok('a card changes hands', s.kept[0].includes(kind('by', 4)) && !s.kept[1].includes(kind('by', 4)), s);
}
// whole games by taps
const T0 = Date.now(), goal = short ? 1 : 2;
let taps = 0, stuck = 0;
await tap('sum');
await g.pg.click('[active] #again');
await quiet(400);
while (Date.now() - T0 < 34000) {
  s = await ready();
  if (s.phase === 'over') break;
  const before = JSON.stringify(s);
  taps++;
  if (s.phase === 'show') await look();
  else if (s.phase === 'pick') { const p = s.lit[Math.floor(Math.random() * s.lit.length)]; await tap(p ? `runner${p[0]}${p[1]}` : 'card' + s.picks[0][0].id); }
  else if (s.button && s.phase === 'move' && s.usable.length && Math.random() < 0.6) await tap('card' + s.usable[0]);
  else if (s.button) await tap('button');
  else if (s.out !== null && !s.options.length) { const p = s.lit[0]; await tap(p ? `runner${p[0]}${p[1]}` : 'rack' + (1 - (s.now % 2) + (s.now > 1 ? 2 : 0)) % s.players.length); }
  else {
    // home if it can be, else the furthest on, now and then the other runner
    const other = s.lit.find(([p, k]) => k !== s.sel);
    const best = [...s.options].sort((a, b) => (b.to === HOME) - (a.to === HOME) || b.to - a.to)[0];
    if (other && Math.random() < 0.35 && best.to !== HOME) await tap(`runner${other[0]}${other[1]}`);
    else { await tap('sign' + s.options.indexOf(best)); await quiet(60); const n = await ready(); if (n.now === s.now && n.phase === 'move' && !n.at[s.now].includes(best.to)) ok('the runner went where it was sent', false, [s, n]); }
  }
  await quiet(120);
  if (JSON.stringify(await save()) === before && ++stuck > 6) { ok('a tap does something', false, s); break; }
}
s = await save();
if (s.phase === 'over') ok('a whole game', s.at[s.winner].filter((n) => n === HOME).length >= goal && s.crown[s.winner], s);
console.log(size, seats, short, s.phase, 'turns', s.turns, 'taps', taps, s.at.join(' | '));
ok('the view has stayed put', (await cam()).every((v, i) => Math.abs(v - c0[i]) < 1e-3));
ok('no errors', !g.errs.filter((e) => !/parallel_shader/.test(e)).length, g.errs);
await g.close();
process.exitCode = bad ? 1 : 0;
