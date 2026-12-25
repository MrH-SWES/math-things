// Prime Race with no browser: every rule, and whole games.
//   node apps/games/tests/race.test.mjs
import { assert, check, done, seeded } from './kit.mjs';
const R = await import('../race-rules.js');
const at = (positions, more = {}) => {
  const g = new R.Race({ players: positions.length, random: seeded(1), ...more });
  g.at = positions.map((l) => [...l]);
  g.begin();
  return g;
};
const say = (l) => l.map((w) => `${w.op}${w.die}=${w.to}`).join(' ');
const card = (g, kind, n) => {
  const c = R.PACK.find((x) => x.kind === kind && (!n || x.n === n));
  g.pack = [...g.pack.filter((x) => x.id !== c.id), c];
  return c;
};
const keep = (g, p, kind, n) => {
  const c = card(g, kind, n);
  g.pack.pop();
  g.kept[p].push(c);
  return c.id;
};
// roll these, use them all on runner k as asked, and end the move
const turn = (g, dice, ...moves) => {
  assert.ok(g.set(...dice));
  for (const [k, to] of moves) assert.ok(g.move(k, to), `to ${to} from ${g.mine} with ${g.dice}`);
  return g.end();
};

await check('add, take away, multiply, divide, in whole numbers from 0 to 101', () => {
  assert.equal(say(R.ways(12, 4)), '×4=48 ÷4=3 +4=16 −4=8');
  assert.equal(say(R.ways(14, 9)), '+9=23 −9=5'); // the makers' own example: 14 and a 9
  assert.equal(say(R.ways(0, 7)), '×7=0 +7=7');
  assert.equal(say(R.ways(3, 9)), '×9=27 +9=12 −9=0', 'taking away more than there is stops at 0');
  assert.equal(say(R.ways(99, 5)), '−5=94', 'backward if that is all there is');
  assert.equal(say(R.ways(98, 3)), '+3=101 −3=95');
  assert.equal(say(R.ways(40, 1)), '×1=40 +1=41 −1=39');
  assert.equal(say(R.ways(12, 4, true)), '÷4=3 −4=8', 'held');
});
await check('whole numbers all the way, for every step and every number', () => {
  for (let n = 0; n < 101; n++)
    for (let d = 1; d <= 10; d++)
      for (const held of [false, true]) {
        const l = R.ways(n, d, held);
        assert.ok(l.length, `nowhere to go from ${n} with ${d}`);
        for (const w of l) assert.ok(Number.isInteger(w.to) && w.to >= 0 && w.to <= 101 && (w.op !== '÷' || w.to * d === n));
      }
});
await check('both numbers, either runner, either order; a double is four', () => {
  const g = at([[14, 22], [0, 0]]);
  g.set(3, 9);
  assert.equal(g.end(), null, 'not before every number is used');
  assert.ok(g.move(0, 42));
  assert.deepEqual(g.dice, [9]);
  assert.equal(g.move(1, 25), null, 'the 3 is used');
  assert.ok(g.move(1, 13));
  assert.deepEqual(g.mine, [42, 13]);
  const h = at([[0, 0], [0, 0]]);
  h.set(5, 5);
  assert.equal(h.dice.length, 4);
  for (const [k, to] of [[0, 5], [0, 25], [1, 5], [0, 30]]) assert.ok(h.move(k, to));
  assert.ok(h.canEnd);
});
await check('bumping: only where a move ends, always, and your own too', () => {
  let g = at([[10, 50], [14, 20]]);
  let r = turn(g, [4, 2], [0, 14], [0, 16]);
  assert.equal(r.bumped.length, 0, 'passing over does nothing');
  g = at([[10, 50], [16, 20]]);
  r = turn(g, [4, 2], [0, 14], [0, 16]);
  assert.deepEqual([r.bumped, g.at[1]], [[{ who: 1, k: 0, from: 16 }], [0, 20]]);
  g = at([[10, 14], [0, 0]]);
  r = turn(g, [4, 1], [0, 14], [0, 14]);
  assert.deepEqual(g.at[0], [14, 0], 'your other runner goes back');
  g = at([[10, 12], [0, 0]]);
  r = turn(g, [4, 2], [0, 14], [1, 14]);
  assert.deepEqual(g.at[0], [0, 14], 'the later one stays');
  g = at([[5, 50], [0, 0]]);
  r = turn(g, [5, 1], [0, 0], [1, 49]);
  assert.equal(r.bumped.length, 0, 'nobody is bumped from the start');
});
await check('a card for finishing on a prime past 10, one a turn, and not for staying there', () => {
  const draws = (from, dice, ...moves) => !!turn(at([from, [0, 0]]), dice, ...moves).card;
  assert.ok(draws([20, 0], [2, 1], [0, 22], [0, 23]));
  assert.ok(!draws([20, 0], [3, 1], [0, 23], [0, 24]), 'passing over one');
  assert.ok(!draws([4, 0], [2, 1], [0, 6], [0, 7]), 'seven is too small');
  assert.ok(!draws([24, 0], [1, 1], [0, 25], [0, 24], [0, 25], [0, 26]), '26 is not prime');
  assert.ok(!draws([23, 0], [1, 1], [0, 24], [0, 23], [0, 22], [0, 23]), 'it was there already');
  assert.ok(!draws([98, 0], [3, 1], [0, 101], [1, 1]), 'none for 101');
  const g = at([[9, 28], [0, 0]]);
  const r = turn(g, [2, 1], [0, 11], [1, 29]);
  assert.deepEqual([r.lit, g.pack.length], [[0, 1], 23], 'two on primes is still one card');
});
await check('the pack is 24, nine of them 1 to 9 to keep; used cards come round again', () => {
  assert.equal(R.PACK.length, 24);
  assert.deepEqual(R.PACK.filter((c) => c.kind === 'by').map((c) => c.n), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const g = at([[20, 0], [0, 0]]);
  g.spent = [...g.pack];
  g.pack = [];
  assert.ok(turn(g, [2, 1], [0, 22], [0, 23]).card);
  assert.ok(g.pack.length + g.spent.length + g.kept.flat().length + (g.card ? 1 : 0) === 24);
});
await check('kept cards: in a later turn, before, between or after the numbers', () => {
  const g = at([[20, 0], [0, 0]]);
  card(g, 'by', 6);
  const r = turn(g, [2, 1], [0, 22], [0, 23]);
  assert.ok(r.kept && g.now === 1 && g.kept[0].length === 1);
  turn(g, [2, 3], [0, 2], [0, 5]);
  const id = g.kept[0][0].id;
  assert.equal(g.options(0, id).length, 0, 'not before the roll');
  g.set(1, 3);
  assert.equal(say(g.options(0, id)), '+6=29 −6=17');
  g.move(0, 24);
  assert.ok(g.move(0, 30, null, id), 'between');
  assert.equal(g.kept[0].length, 0);
  g.move(0, 33);
  assert.ok(g.end());
});
await check('clear: everybody within two steps goes back, your own other runner too', () => {
  const g = at([[30, 31], [28, 33], [32, 30]]),
    id = keep(g, 0, 'clear');
  g.set(1, 2);
  assert.deepEqual(g.play(id, 0).sent.map((s) => s.from), [31, 28, 32, 30]);
  assert.deepEqual(g.at, [[30, 0], [0, 33], [0, 0]]);
});
await check('hold: they may only take away or divide, for one turn', () => {
  const g = at([[30, 40], [28, 33]]),
    id = keep(g, 0, 'hold');
  g.set(1, 2);
  assert.ok(g.play(id, 1));
  g.move(0, 31), g.move(0, 33), g.end();
  if (g.phase === 'card') g.act(g.targets()[0]);
  while (g.now === 0) turn(g, [1, 2], [0, g.mine[0] - 1], [0, g.mine[0] - 2]);
  g.set(4, 5);
  assert.equal(say(g.options(0)), '÷4=7 −4=24 −5=23');
  g.move(0, 7), g.move(0, 2), g.end();
  assert.equal(g.held[1], false);
});
const drew = (positions, kind, k, to, dice = [2, 1]) => {
  const g = at(positions);
  card(g, kind);
  turn(g, dice, ...to.map((n) => [k, n]));
  assert.equal(g.card?.kind, kind);
  return g;
};
await check('cards that happen at once', () => {
  let g = drew([[34, 0], [73, 5]], 'flip', 0, [36, 37]);
  let d = g.act(g.targets()[0]);
  assert.deepEqual([d.moves[0].to, d.bumped[0].from, g.at], [73, 73, [[73, 0], [0, 5]]], 'and bumps; 73 is a prime but there is no second card');
  assert.equal(g.now, 1);
  g = drew([[8, 0], [0, 0]], 'flip', 0, [10, 11]);
  assert.equal(g.targets().length, 0, '11 is 11 either way');
  assert.ok(g.act());
  g = drew([[34, 0], [73, 5]], 'again', 0, [36, 37]);
  assert.ok(g.act(g.targets()[0]).again && g.now === 0 && g.phase === 'roll');
  g = drew([[34, 30], [36, 5]], 'back', 0, [36, 37], [1, 2]);
  assert.deepEqual(g.at[1], [36, 5]);
  d = g.act(g.targets()[0]);
  assert.deepEqual([g.at[0], g.at[1]], [[36, 30], [0, 5]]);
  g = drew([[34, 36], [20, 5]], 'back', 0, [35, 37], [1, 2]);
  g.act(g.targets()[0]);
  assert.deepEqual(g.at[0], [36, 0], 'the nearest is your own');
  g = drew([[34, 0], [0, 0]], 'back', 0, [36, 37]);
  assert.equal(g.targets().length, 0, 'nobody behind but at the start');
  g = drew([[34, 0], [90, 60]], 'ahead', 0, [36, 37]);
  g.act(g.targets()[0]);
  assert.deepEqual(g.at, [[60, 0], [90, 0]]);
  g = drew([[34, 0], [90, 64]], 'to64', 0, [36, 37]);
  assert.equal(g.targets().length, 3, 'anybody not there already');
  g.act([[0, 1]]);
  assert.deepEqual(g.at, [[37, 64], [90, 0]]);
  g = drew([[34, 0], [90, 101]], 'swap', 0, [36, 37]);
  assert.equal(g.targets().length, 3, 'nobody who is home');
  g.act([[0, 1], [1, 0]]);
  assert.deepEqual(g.at, [[37, 90], [0, 101]]);
  g = at([[34, 0], [90, 60]]);
  const id = keep(g, 1, 'by', 4);
  card(g, 'steal');
  turn(g, [2, 1], [0, 36], [0, 37]);
  assert.ok(g.act(g.targets()[0]).stolen);
  assert.deepEqual([g.kept[0].map((c) => c.id), g.kept[1]], [[id], []]);
});
await check('home: the last number may be left over; the other runner uses the rest; short ends with one', () => {
  let g = at([[99, 101], [0, 0]]);
  g.set(5, 2);
  assert.ok(g.move(0, 101).won);
  assert.equal(g.winner, 0);
  g = at([[99, 40], [0, 0]]);
  g.set(5, 2);
  assert.ok(!g.move(0, 101).won);
  assert.equal(g.options(0).length, 0);
  assert.ok(g.move(1, 45));
  g = at([[99, 40], [0, 0]], { short: true });
  g.set(5, 2);
  assert.ok(g.move(0, 101).won);
});
// Somebody who looks at every way to use the numbers and likes being far on, near a multiple, and home.
function choose(g) {
  const like = (n) => (n === 101 ? 260 : n + (n > 10 && n < 51 ? 12 : 0) + (R.burns(n) ? 6 : 0) + (n > 88 ? 8 : 0));
  let best = null;
  for (const k of [0, 1]) for (const o of g.options(k)) {
    const v = like(o.to) - like(g.mine[k]) + g.random() * 9;
    if (!best || v > best.v) best = { v, k, o };
  }
  return best;
}
function play(players, short, random) {
  const g = new R.Race({ players, short, random });
  let safe = 0;
  while (!g.over && safe++ < 5000) {
    g.set(1 + Math.floor(random() * 10), 1 + Math.floor(random() * 10));
    while (g.phase === 'move' && g.dice.length) {
      for (const c of [...g.kept[g.now]]) {
        const t = g.playable(c);
        if (c.kind === 'by') for (const [, k] of t) { const o = g.options(k, c.id).find((x) => x.to === 101); if (o && !g.over) { g.move(k, 101, null, c.id); break; } }
        else if (t.length && random() < 0.5) g.play(c.id, c.kind === 'hold' ? t[0][0] : t[0][1]);
      }
      if (g.over) break;
      const b = choose(g);
      assert.ok(b, 'always something to do with a number');
      assert.ok(g.move(b.k, b.o.to, b.o.die));
    }
    if (g.over) break;
    g.end();
    if (g.phase === 'card') { const t = g.targets(); assert.ok(g.act(t[Math.floor(random() * t.length)])); }
    const all = g.at.flat().filter((n) => n && n < 101);
    assert.equal(new Set(all).size, all.length, 'one to a step');
    assert.equal(g.pack.length + g.spent.length + g.kept.flat().length, 24);
  }
  assert.ok(g.over);
  return g.turns / players;
}
for (const [short, what] of [[false, 'both home'], [true, 'one home']])
  await check(`whole games, ${what}`, () => {
    const random = seeded(7);
    return [2, 3, 4].map((n) => {
      const l = Array.from({ length: 400 }, () => play(n, short, random)).sort((a, b) => a - b);
      return `${n} players: ${Math.round(l[200])} turns each, most ${Math.round(l[399])}`;
    }).join('; ');
  });
done();
