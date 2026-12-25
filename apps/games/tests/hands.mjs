// Real gestures: getting in and out, throwing by hand, two fingers on the tray, keys, turning the phone.
//   node apps/games/tests/hands.mjs [phone|side|tablet|laptop|board]
import { open, SIZES, sleep } from './stage.mjs';
const [,, size = 'phone'] = process.argv;
const S = SIZES[size], g = await open({ ...S, dpr: 1 }), id = 'five-dice'; let bad = 0;
const ok = (name, v, more = '') => { if (!v) bad++; console.log(size, v ? 'ok  ' : 'FAIL', name, v && !more ? '' : JSON.stringify(more)); };
const cam = () => g.ev(() => { const c = place.camera.position, t = place.controls.target, e = c.clone().sub(t); return { p: c.toArray(), t: t.toArray(), d: e.length(), el: Math.asin(e.z / e.length()) * 57.3, yaw: Math.atan2(e.x, -e.y) * 57.3 }; });
await g.hold(); await g.step(300);
const quiet = (ms) => g.ev((n) => { __blind(true); __step(n); __blind(false); }, Math.round(ms / 16.7));
const drag = async (from, to, steps = 8, ms = 16.7) => {
  if (S.touch) { await g.fingers('touchStart', [from]); for (let i = 1; i <= steps; i++) { await g.fingers('touchMove', [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }]); await quiet(ms); } await g.fingers('touchEnd', []); }
  else { await g.pg.mouse.move(from.x, from.y); await g.pg.mouse.down(); for (let i = 1; i <= steps; i++) { await g.pg.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps); await quiet(ms); } await g.pg.mouse.up(); }
};
const before = await cam();
// in: a tap on the dice game standing in the room
const at = await g.ev(() => { const d = place.games[0]; const s = d.ctx.screen(d.api.targets().n3); return { x: s.x, y: s.y }; });
await g.press(at); await quiet(100);
ok('a tap on the game leans in', await g.ev(() => place.playing?.game.id === 'five-dice'));
ok('asks who is playing', await g.pg.isVisible('#sitting'));
await g.pg.click('#focusDone'); await quiet(100);
const back = await cam();
ok('Done without sitting down goes back to the same view', !(await g.ev(() => !!place.playing)) && Math.hypot(...back.p.map((v, i) => v - before.p[i])) < 1e-6, back);
await g.press(at); await quiet(100); await g.pg.click('[data-seats=two]'); await quiet(700);
// throw by hand
const felt = await g.at(id, 'felt'), far = await g.at(id, 'die4');
const c0 = await cam();
await drag({ x: felt.x, y: felt.y + 10 }, { x: far.x, y: far.y + 20 });
await quiet(60);
let s = await g.save(id);
ok('a fling across the felt rolls the dice', s.left === 2 && s.rules, [s.left, s.phase]);
ok('and the view stays put', Math.abs((await cam()).d - c0.d) < 1e-6);
await quiet(4600); s = await g.save(id);
ok('they land and agree with the card', s.phase === 'play' && String(s.dice) === String(s.shown), s.dice);
// a tap on a taken-nothing place before a roll is refused; peek at the other card
await g.press(await g.at(id, 'any')); await quiet(3600); s = await g.save(id);
ok('taking a place passes the turn', s.now === 1 && s.phase === 'roll' && s.whose === 1, [s.now, s.phase]);
await g.press(await g.at(id, 'plaque0')); await quiet(700); s = await g.save(id);
ok('a tap on the other score turns the card to theirs', s.whose === 0 && s.phase === 'roll', s.whose);
await g.press(await g.at(id, 'button')); await quiet(5000); s = await g.save(id);
ok('rolling brings your own back', s.whose === 1 && s.phase === 'play', [s.whose, s.phase]);
// two fingers on the tray tilt the view and roll nothing
const c1 = await cam();
if (S.touch) {
  const a = await g.at(id, 'die1'), q = { x: a.x, y: a.y, id: 1 }, r = { x: a.x + 70, y: a.y + 6, id: 2 };
  await g.fingers('touchStart', [q]); await quiet(30); await g.fingers('touchStart', [q, r]);
  for (let i = 1; i <= 12; i++) { await g.fingers('touchMove', [{ ...q, y: q.y - i * 7 }, { ...r, y: r.y - i * 7 }]); await quiet(16.7); }
  await g.fingers('touchEnd', []); await quiet(200);
} else { const a = await g.at(id, 'die1'); await g.pg.mouse.move(a.x, a.y); for (let i = 0; i < 12; i++) { await g.pg.mouse.wheel(0, 9.5 + (i % 3)); await quiet(16.7); } await quiet(300); }
const c2 = await cam(), n = await g.save(id);
ok('two fingers on the tray tilt the view', Math.abs(c2.el - c1.el) > 8, [c1.el, c2.el]);
ok('and move no die', String(n.wells) === String(s.wells) && n.left === s.left, n.wells);
if (S.touch) { // pinch over a die
  const a = await g.at(id, 'die2'); const m = (k) => [{ x: a.x - k, y: a.y, id: 1 }, { x: a.x + k, y: a.y, id: 2 }];
  await g.fingers('touchStart', m(30)); for (let k = 34; k < 100; k += 6) { await g.fingers('touchMove', m(k)); await quiet(16.7); } await g.fingers('touchEnd', []); await quiet(200);
  ok('a pinch comes closer', (await cam()).d < c2.d * 0.85, [(await cam()).d, c2.d]);
}
// one finger beside the tray slides the floor
const spot = await g.ev(([w, h]) => { const a = place.playing.game.api; for (let y = h - 60; y > 90; y -= 14) for (let x = 20; x < w - 90; x += 14) if (!a.directTap(x, y) && !a.directTap(x + 20, y - 14)) return { x, y }; }, [S.w, S.h]);
const c3 = await cam(); await drag(spot, { x: spot.x + 60, y: spot.y - 40 }); await quiet(400);
{ const p = await g.at(id, 'n6'), b4 = await g.save(id), c = await cam(); if (p.x > 0 && p.x < S.w && p.y > 80 && p.y < S.h) { await drag(p, { x: p.x + 50, y: p.y + 30 }); await quiet(300); const af = await g.save(id), d = await cam(); ok('a drag over the card slides the view and takes nothing', af.cards[1].n6 === b4.cards[1].n6 && af.phase === b4.phase && Math.hypot(d.t[0] - c.t[0], d.t[1] - c.t[1]) > 0.1, [af.phase]); } }
const c4 = await cam(); ok('one finger on the floor slides it', Math.hypot(c4.t[0] - c3.t[0], c4.t[1] - c3.t[1]) > 0.2 && Math.abs(c4.el - c3.el) < 1, [c3.t, c4.t]);
// keys
await g.ev(() => document.querySelector('canvas').focus());
await g.pg.keyboard.press('1'); await quiet(400); ok('1 keeps a die', (await g.save(id)).wells.some((w) => w >= 0));
const left = (await g.save(id)).left; await g.pg.keyboard.press(' '); await quiet(5000); ok('Space rolls', (await g.save(id)).left === left - 1);
const labels = await g.ev(() => [...document.querySelectorAll('#choices button')].map((b) => b.textContent)); ok('every move is also a button for a screen reader', labels.length > 6, labels.slice(0, 3).concat(labels.slice(-2)));
// turn the phone
await g.pg.setViewportSize({ width: S.h, height: S.w }); await sleep(300); await quiet(300);
ok('turning the screen re-lays the game', (await g.save(id)).layout === (S.h / S.w >= 1.15 ? 'wide' : 'tall'), (await g.save(id)).layout);
await g.pg.setViewportSize({ width: S.w, height: S.h }); await quiet(300);
await g.pg.keyboard.press('Escape'); await quiet(200);
const home = await cam(); ok('Escape stands you back up where you were', Math.hypot(...home.p.map((v, i) => v - before.p[i])) < 1e-6, home.p);
// the cube is still just the cube
await g.ev(() => place.enter(place.games.find((x) => x.id === 'puzzle-cube'))); await quiet(200);
ok('the cube opens with nobody to choose', !(await g.pg.isVisible('#sitting')) && (await g.ev(() => place.playing.game.id)) === 'puzzle-cube');
const tile = await g.ev(() => { const c = place.playing.game, cam = place.camera.position, o = Object.entries(c.api.targets()).filter(([k]) => k.startsWith('tile')).map(([k, v]) => [k, v.clone().applyMatrix4(c.group.matrixWorld).distanceTo(cam), v]).sort((a, b) => a[1] - b[1])[0]; const s = c.ctx.screen(o[2]); return { x: s.x, y: s.y }; });
await drag(tile, { x: tile.x + S.w * 0.3, y: tile.y }); await quiet(600);
ok('dragging a tile turns a layer', !(await g.save('puzzle-cube')).solved);
const errs = g.errs.filter((e) => !/parallel_shader/.test(e)); ok('no errors', !errs.length, errs);
await g.close(); process.exit(bad ? 1 : 0);
