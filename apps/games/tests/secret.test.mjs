// Secret Rule with no browser: building, rules, guesses and whole games.   node apps/games/tests/secret.test.mjs
import { assert, check, done, seeded } from './kit.mjs';
const S = await import('../secret-rules.js');
const P = (text) => text.split('|').map((stack) => stack.trim().split(' ').map((w) => { const [m, s, pose] = w.split('-'); return { m, s, up: pose !== 'lie' }; }));
const R = (q, m = null, s = null, p = null) => ({ q, m, s, p });
const legal = (b) => S.size(b) >= 1 && S.size(b) <= S.MOST && b.every((st) => st.length >= 1 && st.length <= S.HIGH && st.slice(0, -1).every(S.holds));
const EVERY = S.HOWMANY.flatMap((q) => [null, ...S.MADE].flatMap((m) => [null, ...S.SHAPES].flatMap((s) => [null, ...S.POSES].map((p) => R(q, m, s, p)))));
// anything at all, thrown together
function random(rand, most = S.MOST) {
  const b = [];
  let n = 1 + Math.floor(rand() * most);
  while (n--) {
    const p = { m: S.MADE[Math.floor(rand() * 3)], s: S.SHAPES[Math.floor(rand() * 3)], up: rand() < 0.5 },
      on = b.filter(S.canStack);
    if (on.length && rand() < 0.45) on[Math.floor(rand() * on.length)].push(p);
    else b.push([p]);
  }
  return b;
}
await check('what follows a rule and what does not', () => {
  const b = P('wood-brick-lie black-cone-stand | white-can-lie');
  const yes = [R('some', 'wood'), R('none', null, 'cone', 'lie'), R(1, null, null, 'top'), R(2, null, null, 'lie'), R(3), R('some', 'black', 'cone', 'top'), R('some', 'black', 'cone', 'stand'), R(1, null, 'can')],
    no = [R('all', 'wood'), R('none', 'white'), R(2), R('some', 'wood', 'cone'), R('some', 'wood', null, 'top'), R('all', null, null, 'stand')];
  for (const r of yes) assert.ok(S.follows(r, b), JSON.stringify(r));
  for (const r of no) assert.ok(!S.follows(r, b), JSON.stringify(r));
});
await check('only flat things hold others up, three high at most', () => {
  assert.ok(S.canStack(P('wood-can-stand')[0]) && S.canStack(P('wood-brick-lie')[0]) && S.canStack(P('wood-brick-stand')[0]));
  assert.ok(!S.canStack(P('wood-can-lie')[0]) && !S.canStack(P('wood-cone-stand')[0]) && !S.canStack(P('wood-brick-lie wood-brick-lie wood-brick-lie')[0]));
});
await check('every rule on the list can be followed and can be broken', () => {
  const rand = seeded(3);
  S.LEVELS.flat().forEach((r) => {
    for (const yes of [true, false]) for (const many of [1, 2, 3]) {
      const b = S.example(r, yes, many, rand);
      assert.ok(legal(b) && S.follows(r, b) === yes, JSON.stringify([r, b]));
    }
  });
  return S.LEVELS.map((l) => l.length).join(', ') + ' rules';
});
await check('a wrong guess always gets something real that shows it; a right one never does', () => {
  const rand = seeded(8);
  let wrong = 0,
    same = 0,
    big = 0;
  for (const r of S.LEVELS.flat())
    for (let k = 0; k < 60; k++) {
      const g = EVERY[Math.floor(rand() * EVERY.length)],
        d = S.difference(r, g, rand);
      if (d) {
        wrong++;
        big = Math.max(big, S.size(d));
        assert.ok(legal(d), JSON.stringify(d));
        assert.notEqual(S.follows(r, d), S.follows(g, d));
      } else {
        same++;
        for (let i = 0; i < 300; i++) { const b = random(rand); assert.equal(S.follows(r, b), S.follows(g, b), JSON.stringify([r, g, b])); }
      }
      if (!k) assert.equal(S.difference(r, { ...r }, rand), null);
    }
  return `${wrong} wrong ones answered, with ${big} pieces at most; ${same} that meant the same`;
});
await check('two ways of saying the same thing are both right, and nothing else is', () => {
  // everything built at random sorts every sentence into groups; the check has to agree with it exactly
  const rand = seeded(21),
    bank = Array.from({ length: 6000 }, () => random(rand)),
    key = (r) => { let h = 0, t = ''; bank.forEach((b, i) => { h = h * 2 + +S.follows(r, b); if (i % 30 === 29) (t += h.toString(36) + ','), (h = 0); }); return t; };
  const keys = EVERY.map(key);
  let twins = 0;
  for (let k = 0; k < 9000; k++) {
    const i = Math.floor(rand() * EVERY.length), j = Math.floor(rand() * EVERY.length);
    if (keys[i] !== keys[j]) assert.ok(S.difference(EVERY[i], EVERY[j], rand), 'called the same: ' + JSON.stringify([EVERY[i], EVERY[j]]));
  }
  const groups = new Map();
  EVERY.forEach((r, i) => groups.set(keys[i], [...(groups.get(keys[i]) ?? []), r]));
  for (const l of groups.values()) for (const r of l.slice(1)) { if (S.difference(l[0], r, rand)) assert.ok(rare(l[0], r, rand)); else twins++; }
  return `${EVERY.length} sentences, ${twins} say what another one says`;
});
// so seldom built by chance that the bank missed it: still a real thing that tells them apart
function rare(a, b, rand) {
  const d = S.difference(a, b, rand);
  return legal(d) && S.follows(a, d) !== S.follows(b, d);
}
await check('tokens: earned by saying which way it will go, spent on a guess, and one already shown wrong costs nothing', () => {
  const g = new S.Secret({ players: 2, rule: R('some', 'wood'), random: seeded(4) });
  assert.deepEqual(g.shown.map((x) => x.yes).sort(), [false, true]);
  assert.equal(g.guess(R('some', 'wood')), null, 'not without a token');
  g.say(0, true), g.say(1, false);
  let m = g.mark(P('wood-can-stand'));
  assert.deepEqual([m.yes, m.right, g.tokens, g.phase, g.now], [true, [0], [1, 0], 'guess', 0]);
  g.shown.push({ built: P('black-cone-stand'), yes: false, by: null });
  assert.equal(g.guess(R('some', 'black')).against >= 0, true);
  assert.deepEqual(g.tokens, [1, 0]);
  const r = g.guess(R('some', 'wood', 'can'));
  assert.ok(r.reply ? S.follows(g.rule, r.reply.built) === r.reply.yes : r.against >= 0);
  if (r.reply) assert.deepEqual([g.tokens, g.now, g.phase], [[0, 0], 1, 'build']);
  const h = new S.Secret({ players: 1, rule: R('some', 'wood'), random: seeded(4) });
  assert.ok(h.guess(R('some', 'wood')).won, 'alone there are no tokens');
});
await check('a person can hold the rule', () => {
  const g = new S.Secret({ players: 2, leader: true });
  assert.equal(g.phase, 'first');
  g.mark(P('wood-can-stand'), true);
  assert.equal(g.phase, 'first', 'one of each to begin with');
  g.mark(P('black-can-stand'), false);
  g.say(0, true);
  g.mark(P('wood-cone-stand'), true);
  assert.equal(g.phase, 'guess');
  assert.ok(g.ask() && g.phase === 'answer' && g.tokens[0] === 0);
  g.mark(P('wood-cone-lie'), false);
  assert.deepEqual([g.now, g.phase], [1, 'build']);
  g.say(1, false), g.mark(P('wood-cone-lie'), false), g.ask();
  assert.ok(g.right() && g.winner === 1);
});
// somebody who keeps every rule that still fits, and tries one of them
await check('whole games end, sooner at the first step', () => {
  const rand = seeded(77);
  return [1, 2, 3].map((level) => {
    const l = Array.from({ length: 60 }, () => {
      const g = new S.Secret({ players: 2, level, random: rand });
      let turns = 0;
      while (!g.over && turns < 300) {
        const fits = S.LEVELS[level - 1].filter((r) => g.shown.every((x) => S.follows(r, x.built) === x.yes));
        assert.ok(fits.length, 'the real one always fits');
        if (g.phase === 'build') { turns++; const b = random(rand, 4), think = fits.filter((r) => S.follows(r, b)).length * 2 >= fits.length; g.say(g.now, think), g.say(1 - g.now, rand() < 0.5); g.mark(b); }
        else if (fits.length < 4 || g.tokens[g.now] > 1) g.guess(fits[Math.floor(rand() * fits.length)]);
        else g.pass();
      }
      assert.ok(g.over);
      return turns;
    }).sort((a, b) => a - b);
    return `step ${level}: ${l[30]} turns, most ${l[59]}`;
  }).join('; ');
});
done();
