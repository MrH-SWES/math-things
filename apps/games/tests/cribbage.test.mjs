// Cribbage with no browser: the count, the play, and whole games.
//   node apps/games/tests/cribbage.test.mjs          (FULL=1 also counts all 12,994,800 hands, about a minute)
import { assert, check, done, seeded } from './kit.mjs';
const { Cribbage, LONG, SHORT, card, handPoints, playPoints, rank, shuffled, worth } = await import('../cribbage-rules.js');
const C = (s) => s.split(' ').map((t) => card(t.slice(0, -1), t.at(-1)));
const pts = (s, crib) => { const c = C(s); return worth(c.slice(0, 4), c[4], crib); };
const played = (s) => playPoints(C(s)).map((p) => p.kind + p.points).join(' ');

await check('hands are worth what the rule books say', () => {
  assert.equal(pts('5s 5h 5c Jd 5d'), 29); // the best there is
  assert.equal(pts('8s 7h 7c 6d 2s'), 16); // Bicycle's own example
  assert.equal(pts('Ks Jh 5c 5d 2c'), 10); // Pagat's: four fifteens and a pair
  assert.equal(pts('5s 5h 5c 5d Ks'), 28);
  assert.equal(pts('4s 5h 6c 6d 5s'), 24);
  assert.equal(pts('2s 4h 6c 8d Ks'), 0);
  assert.equal(pts('As 2s 3s 4s Kh'), 12); // two fifteens, a run of four, four alike
  assert.equal(pts('As 2s 3s 9s Ks'), 12); // two fifteens, a run of three, five alike
  assert.equal(pts('As 3s 6s 9s Jh'), pts('As 3s 6s 9s Jh', true) + 4); // four alike count in a hand but not in the crib
  assert.equal(pts('Js 2h 4c 6d 8s'), 1); // the right jack
  // king to ace is no run
  assert.ok(!handPoints(C('Qs Kh Ac 2d'), C('4h')[0]).some((p) => p.kind === 'run'));
});
await check('cards score as they are put down', () => {
  assert.equal(played('7s 8h'), '152');
  assert.equal(played('Ks 5h'), '152');
  assert.equal(played('4s 4h'), 'pair2');
  assert.equal(played('4s 4h 4c'), 'pair6');
  assert.equal(played('4s 4h 4c 4d'), 'pair12');
  assert.equal(played('Js Qh'), '');
  assert.equal(played('4s 6h 5c'), '152 run3');
  assert.equal(played('2s 4h 3c 5d'), 'run4');
  assert.equal(played('4s 4h 5c 3d'), 'run3');
  assert.equal(played('Ks Jh Ac Js'), '312');
  assert.equal(played('2s 3h 9c 4d'), '');
  assert.equal(played('8s 7h 9c'), 'run3');
});
await check('the go, the last card, and who leads next', () => {
  const g = new Cribbage({ dealer: 1 });
  g.phase = 'play'; g.turn = 0; g.pile = []; g.said = [false, false];
  g.hands = [C('Ks 9h'), C('Qs 6d 2h')];
  assert.deepEqual(g.play(1, C('Qs')[0]), null, 'not their turn');
  g.play(0, C('Ks')[0]);
  const a = g.play(1, C('Qs')[0]); // 20: the other has a nine, so 29 is theirs
  assert.equal(a.count, 20);
  const b = g.play(0, C('9h')[0]); // 29: only the two fits
  assert.deepEqual([b.go, g.turn], [[], 1]);
  const c = g.play(1, C('2h')[0]);
  assert.equal(c.count, 31);
  assert.deepEqual([c.clear, c.last, g.score, g.turn], [true, null, [0, 2], 1], 'nobody left to lead but the same player');
  const d = g.play(1, C('6d')[0]);
  assert.deepEqual([d.last, d.done, g.phase, g.score], [1, true, 'show', [0, 3]]);
  const h = new Cribbage();
  h.phase = 'play'; h.turn = 0; h.pile = []; h.said = [false, false];
  h.hands = [C('Ks 4h'), C('Qs Jd')];
  h.play(0, C('Ks')[0]), h.play(1, C('Qs')[0]);
  const e = h.play(0, C('4h')[0]); // 24: a jack won't fit, and there is nothing left
  assert.deepEqual([e.go, e.last, e.clear, h.turn, h.score], [[1], 0, true, 1, [1, 0]]);
});
function whole(goal, random, dealer = 0) {
  const g = new Cribbage({ goal, random, dealer });
  while (!g.over) {
    assert.equal(g.phase, 'deal');
    g.deal();
    assert.equal(new Set([...g.hands[0], ...g.hands[1], ...g.deck]).size, 52);
    for (const who of [g.pone, g.dealer]) {
      // keep whichever four are worth most by themselves
      const h = g.hands[who]; let best = -1, out = null;
      for (let i = 0; i < 6; i++) for (let j = 0; j < i; j++) { const four = h.filter((_, k) => k !== i && k !== j), v = handPoints(four, 0).filter((p) => !p.cards.includes(4)).reduce((a, p) => a + p.points, 0); if (v > best) [best, out] = [v, [h[i], h[j]]]; }
      assert.ok(g.lay(who, out));
    }
    const before = [...g.score], cut = g.cut();
    assert.equal(g.score[g.dealer] - before[g.dealer], rank(cut.starter) === 11 ? 2 : 0);
    let n = 0;
    while (g.phase === 'play') {
      const list = g.playable();
      assert.ok(list.length, 'whoever has the turn can always play');
      const d = g.play(g.turn, list[Math.floor(random() * list.length)]);
      assert.ok(d.count <= 31);
      n++;
    }
    if (!g.over) assert.equal(n, 8);
    while (g.phase === 'show') g.show();
  }
  assert.ok(g.score[g.winner] >= goal && g.score[1 - g.winner] < goal);
  return g;
}
await check('whole games end, and the short one is short', () => {
  const random = seeded(21);
  for (const [goal, low, high] of [[SHORT, 3.5, 6], [LONG, 8, 11]]) {
    const deals = [...Array(400).keys()].map((k) => whole(goal, random, k % 2).deals);
    const mean = deals.reduce((a, b) => a + b) / deals.length;
    console.log(`      to ${goal}: ${mean.toFixed(1)} deals on average, ${Math.max(...deals)} at most`);
    assert.ok(mean > low && mean < high);
  }
});
await check('a shuffle is a whole pack, and any card can be anywhere', () => {
  const random = seeded(2), top = Array(52).fill(0);
  for (let i = 0; i < 5200; i++) { const d = shuffled(random); top[d[51]]++; if (!i) assert.equal(new Set(d).size, 52); }
  assert.ok(Math.min(...top) > 60 && Math.max(...top) < 145);
});
if (process.env.FULL) await check('every hand there is: the known table', () => {
  // each four cards by each turned-up card; suits can be renamed, so only spades-first starters are counted, times four
  const table = Array(30).fill(0);
  for (let s = 0; s < 13; s++) for (let a = 0; a < 52; a++) { if (a === s) continue; for (let b = a + 1; b < 52; b++) { if (b === s) continue; for (let c = b + 1; c < 52; c++) { if (c === s) continue; for (let d = c + 1; d < 52; d++) { if (d === s) continue; table[worth([a, b, c, d], s)] += 4; } } } }
  console.log('      ' + table.join(' '));
  assert.equal(table.reduce((a, b) => a + b), 12994800);
  assert.deepEqual([table[29], table[28], table[24], table[0], table[19]], [4, 76, 3680, 1009008, 0]);
});
done();
