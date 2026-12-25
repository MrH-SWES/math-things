// Five Dice with no browser: scoring, whole games, and the tumbling dice.
//   node apps/games/tests/five-dice.test.mjs
import { assert, check, done, seeded } from './kit.mjs';
const R = await import('../five-dice-rules.js');
const D = await import('../dice-physics.js');
const { Vector3, Quaternion } = await import('three');

await check('every place scores what it should', () => {
  const s = (d, p) => R.score(d, p);
  assert.equal(s([4, 4, 1, 4, 2], 'n4'), 12);
  assert.equal(s([4, 4, 1, 4, 2], 'n6'), 0);
  assert.equal(s([4, 4, 1, 4, 2], 'three'), 15);
  assert.equal(s([4, 4, 1, 4, 2], 'four'), 0);
  assert.equal(s([4, 4, 4, 4, 2], 'four'), 18);
  assert.equal(s([3, 3, 5, 5, 5], 'house'), 25);
  assert.equal(s([5, 5, 5, 5, 5], 'house'), 0);
  assert.equal(s([1, 2, 3, 4, 6], 'run4'), 30);
  assert.equal(s([3, 4, 5, 6, 4], 'run4'), 30);
  assert.equal(s([1, 2, 3, 5, 6], 'run4'), 0);
  assert.equal(s([2, 3, 4, 5, 6], 'run5'), 40);
  assert.equal(s([1, 2, 3, 4, 6], 'run5'), 0);
  assert.equal(s([6, 6, 6, 6, 6], 'five'), 50);
  assert.equal(s([6, 6, 6, 6, 5], 'any'), 29);
});
await check('the dice that count are the dice that hop', () => {
  assert.deepEqual(R.counted([4, 4, 1, 4, 2], 'n4'), [0, 1, 3]);
  assert.deepEqual(R.counted([3, 6, 4, 3, 5], 'run4').length, 4);
  assert.deepEqual(R.counted([1, 1, 2, 3, 5], 'five'), []);
});
await check('a game is all thirteen places for everybody, zeros and all; a short one is six turns', () => {
  for (const [short, turns] of [[false, 13], [true, 6]])
    for (let players = 1; players <= 6; players++) {
      const g = new R.Game({ players, short, random: seeded(4 + players), first: players - 1 });
      let n = 0;
      while (!g.over) {
        assert.equal(g.now, (n + players - 1) % players);
        assert.equal(g.put('any'), null, 'nothing to put before a roll');
        g.roll();
        // whatever is worth least, so there are plenty of zeros
        const can = R.PLACES.filter((p) => g.worth(p) !== null).sort((a, b) => g.worth(a) - g.worth(b));
        assert.ok(g.put(can[0]));
        n++;
      }
      assert.equal(n, turns * players);
      assert.ok(g.cards.every((c) => R.open(c).length === 13 - turns));
      assert.equal(g.roll(), null);
    }
});
await check('63 on the left is 35 more', () => {
  const card = { ...R.newCard(), n1: 3, n2: 6, n3: 9, n4: 12, n5: 15, n6: 18 };
  assert.equal(R.cardTotal(card), 98);
  assert.equal(R.cardTotal({ ...card, n1: 2 }), 62);
});
// a game with this card where these dice have just been rolled
const holding = (filled, dice) => {
  const g = new R.Game({ players: 2 });
  g.cards[0] = { ...R.newCard(), ...filled };
  g.roll();
  g.dice = dice;
  return g;
};
const can = (g) => R.PLACES.filter((p) => g.worth(p) !== null);
await check('another five the same: 100 more, then its own number, then the right, then nothing', () => {
  const rights = { three: 9, four: 9, house: 25, run4: 30, run5: 40, any: 20 };
  let g = holding({}, [4, 4, 4, 4, 4]);
  assert.equal(can(g).length, 13, 'the first one may go anywhere');
  assert.equal(g.worth('house'), 0);
  g = holding({ five: 50 }, [4, 4, 4, 4, 4]);
  assert.deepEqual(can(g), ['n4']);
  assert.equal(g.put('house'), null);
  assert.deepEqual(g.put('n4'), { by: 0, place: 'n4', points: 20, bonus: 0, extra: 100 });
  assert.equal(g.total(0), 170);
  g = holding({ five: 50, n4: 8 }, [4, 4, 4, 4, 4]);
  assert.deepEqual(can(g).map((p) => [p, g.worth(p)]), [['three', 20], ['four', 20], ['house', 25], ['run4', 30], ['run5', 40], ['any', 20]]);
  assert.equal(R.counted(g.dice, 'run5', true).length, 5);
  assert.equal(g.put('run5').points, 40);
  assert.equal(g.total(0), 198);
  g = holding({ five: 50, n4: 8, ...rights }, [4, 4, 4, 4, 4]);
  assert.deepEqual(can(g).map((p) => [p, g.worth(p)]), [['n1', 0], ['n2', 0], ['n3', 0], ['n5', 0], ['n6', 0]]);
  assert.equal(g.put('n6').extra, 100, 'the hundred comes even so');
  g = holding({ five: 0, n4: 8 }, [4, 4, 4, 4, 4]);
  assert.equal(g.worth('run5'), 40);
  assert.equal(g.put('run5').extra, 0, 'no hundred after a nothing');
  g = holding({ five: 50 }, [4, 4, 4, 4, 1]);
  assert.equal(can(g).length, 12);
});
await check('longer or shorter without losing a turn', () => {
  const g = new R.Game({ players: 2, short: true, random: seeded(2) });
  const turn = () => (g.roll(), g.put(can(g)[0]));
  for (let i = 0; i < 11; i++) turn();
  assert.ok(g.length(false));
  turn();
  assert.equal(g.over, false);
  assert.equal(g.length(true), false, 'six are played already');
  while (!g.over) turn();
  assert.equal(g.played, 26);
});
await check('three rolls at most; kept dice stay as they are', () => {
  const g = new R.Game({ random: seeded(9) });
  assert.equal(g.keep(0), false, 'nothing to keep before a roll');
  g.roll();
  g.keep(1), g.keep(3);
  const [, b, , d] = g.dice;
  g.roll(), g.roll();
  assert.equal(g.dice[1], b);
  assert.equal(g.dice[3], d);
  assert.equal(g.roll(), null);
  const h = new R.Game({ random: seeded(9) });
  h.roll();
  for (let i = 0; i < 5; i++) h.keep(i);
  assert.equal(h.canRoll, false, 'nothing left to roll');
});
const size = 0.95,
  walls = { x0: -3.2, x1: 3.2, y0: -2.2, y1: 2.2 };
function throwOne(rand, n = 5) {
  const dice = Array.from({ length: n }, (_, i) => ({
    p: new Vector3(-2.2 + (i % 2) * 1.15, -0.9 + Math.floor(i / 2) * 1.1 - (i % 2) * 0.2, 2.2 + (i % 3) * 0.5),
    q: D.fairStart(new Quaternion(rand() - 0.5, rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), rand),
    v: new Vector3(9 + rand() * 7, (rand() - 0.5) * 8, -2),
    w: new Vector3((rand() - 0.5) * 24, (rand() - 0.5) * 24, (rand() - 0.5) * 12),
  }));
  return D.throwDice(dice, { size, walls });
}
await check('thrown dice stay in the tray, end flat, never overlap, and settle in good time', () => {
  const rand = seeded(77);
  let good = 0,
    ms = 0,
    worst = 0,
    cost = 0,
    clatter = 0;
  const N = 150;
  for (let k = 0; k < N; k++) {
    const t0 = performance.now(),
      t = throwOne(rand);
    cost = Math.max(cost, performance.now() - t0);
    if (!t.good) continue;
    good++;
    ms += t.ms;
    worst = Math.max(worst, t.ms);
    clatter += t.hits.length;
    for (const f of t.frames)
      for (const [x, y, z] of f) assert.ok(x > walls.x0 && x < walls.x1 && y > walls.y0 && y < walls.y1 && z > 0.3 && z < 9, 'inside: ' + [x, y, z]);
  }
  assert.ok(good > N * 0.8, good + ' of ' + N + ' good');
  return `${good} of ${N} good first time, ${(ms / good / 1000).toFixed(2)} s on average, ${(worst / 1000).toFixed(2)} s at most, ${(clatter / good).toFixed(0)} knocks, ${cost.toFixed(0)} ms to work out at worst`;
});
await check('fair: every number comes up as often as the others', () => {
  const rand = seeded(5),
    n = Array(6).fill(0);
  let all = 0;
  for (let k = 0; k < 500; k++)
    for (const r of throwOne(rand).rest) {
      const { axis, sign } = D.faceUp(r.q);
      n[axis * 2 + (sign > 0 ? 0 : 1)]++;
      all++;
    }
  const chi = n.reduce((a, c) => a + (c - all / 6) ** 2 / (all / 6), 0);
  assert.ok(chi < 15, 'chi squared ' + chi); // one time in a hundred by luck alone
  return n.join(' ');
});
await check('a throw reads the same from its frames at any moment', () => {
  const t = throwOne(seeded(3)),
    p = new Vector3(),
    q = new Quaternion();
  D.poseAt(t.frames[0], t.ms + 500, p, q);
  assert.ok(p.distanceTo(t.rest[0].p) < 1e-6);
  assert.ok(Math.abs(q.dot(t.rest[0].q)) > 0.99999);
});
done();
