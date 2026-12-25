// Secret Rule by real taps and drags, at one screen size.
//   node apps/games/tests/secret-browser.mjs [phone|side|tablet|laptop|board] [alone|two|three|four]
import { open, SIZES } from './stage.mjs';
const S = await import('../secret-rules.js');
const [,, size = 'phone', seats = 'two'] = process.argv;
const g = await open({ ...SIZES[size], dpr: 1, reduced: !!process.env.REDUCED }), id = 'secret-rule';
let bad = 0;
const seen = new Set();
const ok = (name, v, more = '') => { if (!v) bad++; if (v && seen.has(name)) return; seen.add(name); console.log(size, v ? 'ok  ' : 'FAIL', name, v ? '' : JSON.stringify(more).slice(0, 700)); };
const quiet = (ms) => g.ev((n) => { __blind(true); __step(n); __blind(false); }, Math.ceil(ms / 16.7));
const save = () => g.save(id), at = (k) => g.at(id, k), tap = async (k) => { const p = await at(k); if (!p) return ok('there is a ' + k, false); await g.press(p); await quiet(60); };
const T = SIZES[size].touch;
const drag = async (a, b) => {
  const p = await at(a), q = await at(b), N = 8;
  if (!p || !q) return ok(`there is a ${a} and a ${b}`, false);
  T ? await g.fingers('touchStart', [p]) : (await g.pg.mouse.move(p.x, p.y), await g.pg.mouse.down());
  for (let i = 1; i <= N; i++) { const to = { x: p.x + ((q.x - p.x) * i) / N, y: p.y + ((q.y - p.y) * i) / N }; T ? await g.fingers('touchMove', [to]) : await g.pg.mouse.move(to.x, to.y); await quiet(17); }
  T ? await g.fingers('touchEnd', []) : await g.pg.mouse.up();
  await quiet(700);
};
const ready = async (ms = 15000) => { let s; for (let t = 0; t < ms; t += 200) { s = await save(); if (!s.busy && s.phase !== 'wait') { check(s); return s; } await quiet(200); } return s; };
const list = (s) => s.work.flatMap((x) => x ?? []).map(([m, sh, up]) => `${m} ${sh} ${up ? 'up' : 'flat'}`);
function check(s) {
  if (!s.leader) ok('everything on the shelves is on the right one', s.shown.every((e) => S.follows(s.rule, e.built) === e.yes), s);
  ok('ticks on the left, crosses on the right', s.shown.every((e) => (e.x < 0) === e.yes || s.layout === 'wide'), s.shown);
}
await g.hold();
await g.step(300);
await g.ev((id) => place.enter(place.games.find((x) => x.id === id)), id);
await g.pg.click(`[data-seats=${seats}]`);
let s = await ready();
const cam = () => g.ev(() => [...place.camera.position.toArray(), ...place.controls.target.toArray()]), c0 = await cam();
ok('one that follows the rule and one that does not, to begin with', s.shown.length === 2 && s.shown[0].yes !== s.shown[1].yes && s.phase === 'build', s);
// ── building
await tap('stock4');
await quiet(500);
ok('a tap adds a piece, standing', String(list(await save())) === 'wood can up', await save());
s = await save();
const first = s.work.findIndex(Boolean);
await drag('stock0', 'slot' + first);
s = await save();
ok('dragged onto a can it stands on top', s.work[first]?.length === 2 && s.parts[1].z > s.parts[0].z + 1, s);
await tap(`piece${first}0`);
await quiet(900);
s = await save();
ok('knock the can over and what was on it comes down', s.work.filter(Boolean).length === 2 && list(s).includes('wood can flat') && s.parts.every((p) => p.z < 0.9), s);
await tap(`piece${first}0`);
await quiet(600);
await drag('stock5', 'slot' + (first === 0 ? 5 : 0));
s = await save();
const cone = s.work.findIndex((x) => x?.at(-1)[1] === 'cone');
ok('a cone dragged onto the plate', cone >= 0 && s.count === 3, s);
await drag('stock1', 'slot' + cone);
await quiet(400);
s = await save();
ok('nothing stays on the point of a cone: it slides off', s.work[cone].length === 1 && s.count === 4 && s.work.filter(Boolean).length === 4, s);
await tap('stock8');
await quiet(500);
await tap('stock8');
await quiet(300);
ok('five pieces at most', (await save()).count === 5);
await drag(`piece${cone}0`, 'away');
s = await save();
ok('dragged off the plate it goes back', s.count === 4 && !s.held, s);
ok('there is a brick and a standing can', s.work.some((x) => x?.[0][1] === 'brick') && s.work.some((x) => x?.[0][1] === 'can' && x[0][2]), s.work);
const brick = s.work.findIndex((x) => x?.[0][1] === 'brick'), can = s.work.findIndex((x) => x?.[0][1] === 'can' && x[0][2]);
await drag(`piece${brick}0`, 'slot' + can);
s = await save();
ok('a piece can be moved onto another', s.work[can]?.length === 2 && s.count === 4, s);
if (seats !== 'alone') {
  // ── saying which way it will go, and keys
  s = await save();
  const built = s.work.filter(Boolean).map((x) => x.map(([m, sh, up]) => ({ m, s: sh, up }))), yes = S.follows(s.rule, built);
  await tap(`say0${yes}`), await tap(`say1${!yes}`);
  ok('each says which way it will go', String((await save()).called.slice(0, 2)) === String([yes, !yes]), await save());
  await tap('button');
  await quiet(400);
  s = await ready();
  ok('marked, on its shelf, and a key for whoever was right', s.shown.length === 3 && s.shown[2].yes === yes && s.keys[0] === 1 && s.keys[1] === 0 && s.phase === 'guess' && s.count === 0, s);
  // ── the lock
  const set = async (rule) => { for (const [i, k] of ['q', 'm', 's', 'p'].entries()) for (let n = 0; n < 7 && (await save()).said[k] !== rule[k]; n++) await tap('tile' + i), await quiet(280); return save(); };
  const wrong = S.LEVELS[0].find((r) => s.shown.some((e) => S.follows(r, e.built) !== e.yes));
  s = await set(wrong);
  ok('the tiles say what they were turned to', S.sameRule(s.said, wrong), [s.said, wrong]);
  await tap('key');
  s = await ready();
  ok('already shown wrong: nothing is spent', s.keys[0] === 1 && s.shown.length === 3 && s.phase === 'guess', s);
  await quiet(1500);
  const fits = S.LEVELS[0].find((r) => s.shown.every((e) => S.follows(r, e.built) === e.yes) && S.difference(s.rule, r));
  if (fits) {
    await set(fits);
    await tap('key');
    await quiet(300);
    s = await ready();
    ok('a wrong try costs a key and gets something new that shows it', s.keys[0] === 0 && s.shown.length === 4 && S.follows(fits, s.shown[3].built) !== s.shown[3].yes && s.now === 1 % s.players.length && s.phase === 'build', s);
  }
  // a copy to change one thing about
  if ((await save()).phase === 'guess') await tap('button'), await quiet(200);
  await tap('shown1');
  await quiet(700);
  s = await save();
  ok('a tap on something marked makes a copy of it on the plate', JSON.stringify(s.shown[1].built.flat().map((p) => [p.m, p.s, p.up]).sort()) === JSON.stringify(s.work.filter(Boolean).flat().sort()), [s.work, s.shown[1]]);
}
// ── a whole game, by somebody who tries whatever still fits
const T0 = Date.now();
let builds = 0;
while (Date.now() - T0 < 26000) {
  s = await ready();
  if (s.phase === 'over') break;
  const left = S.LEVELS[0].filter((r) => s.shown.every((e) => S.follows(r, e.built) === e.yes));
  ok('the rule is always one that still fits', left.some((r) => S.sameRule(r, s.rule)), s);
  if (s.phase === 'guess' || (seats === 'alone' && builds > 1)) {
    const r = left[0];
    for (const [i, k] of ['q', 'm', 's', 'p'].entries()) for (let n = 0; n < 7 && (await save()).said[k] !== r[k]; n++) await tap('tile' + i), await quiet(280);
    await tap('key');
    await quiet(300);
    continue;
  }
  if (!s.count) { for (let k = 1 + Math.floor(Math.random() * 3); k--;) await tap('stock' + Math.floor(Math.random() * 9)), await quiet(400); s = await save(); for (const [i, x] of s.work.entries()) if (x && Math.random() < 0.5) await tap(`piece${i}0`), await quiet(400); }
  s = await save();
  if (seats !== 'alone') { const b = s.work.filter(Boolean).map((x) => x.map(([m, sh, up]) => ({ m, s: sh, up }))); await tap(`say${s.now}${left.filter((r) => S.follows(r, b)).length * 2 >= left.length}`); }
  await tap('button');
  builds++;
  await quiet(300);
}
s = await save();
ok('somebody gets it, and the tiles show the rule', s.phase === 'over' && s.crown[s.winner] && !S.difference(s.rule, s.said), s);
console.log(size, seats, 'built', builds, 'shown', s.shown?.length, JSON.stringify(s.rule));
// ── a person holding the rule
if (seats === 'two') {
  await quiet(1500);
  await g.pg.click('[active] #lead');
  await quiet(400);
  s = await ready();
  ok('with a leader there are two to build first', s.leader && s.phase === 'first' && !s.shown.length, s);
  const build = async (i, yes) => { await tap('stock' + i); await quiet(500); await tap('mark' + yes); await quiet(300); return ready(); };
  s = await build(4, true), s = await build(0, false);
  ok('then the players build', s.phase === 'build' && s.shown.length === 2, s);
  await tap(`say${s.now}true`);
  const who = s.now;
  s = await build(3, true);
  ok('a right call is a key here too', s.phase === 'guess' && s.keys[who] === 1, s);
  await tap('seat' + who);
  await quiet(300);
  s = await ready();
  ok('a key is spent to say it out loud', s.phase === 'answer' && s.keys[who] === 0 && s.key, s);
  s = await build(5, false);
  ok('the leader answers with something new', s.shown.length === 4 && s.phase === 'build' && s.now !== who, s);
  await tap(`say${s.now}true`), (s = await build(4, true));
  await tap('seat' + s.now), await quiet(300), await tap('key'), await quiet(500);
  s = await ready();
  ok('or rings the bell', s.phase === 'over' && s.winner === 1 - who, s);
}
ok('the view has stayed put', (await cam()).every((v, i) => Math.abs(v - c0[i]) < 1e-3));
ok('no errors', !g.errs.filter((e) => !/parallel_shader/.test(e)).length, g.errs);
await g.close();
process.exitCode = bad ? 1 : 0;
