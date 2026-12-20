// Market Day's rules, with no browser:  node tests/market-day.test.mjs
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import * as M from '../apps/market-day/market.js';

const { KINDS, kindOf, empty, total, money, say, judge, bestPayment, changeFor, countOn } = M;
const c = (o) => { const w = empty(); for (const [k, n] of Object.entries(o)) w[kindOf(k)] = n; return w; };
let n = 0;
const t = (name, fn) => { fn(); n++; };

t('pieces match the Garden Money tool', () => {
  const src = readFileSync(new URL('../garden/tools/money.js', import.meta.url), 'utf8');
  for (const K of KINDS) {
    const line = src.split('\n').find((l) => l.includes(`key: '${K.key}'`));
    assert.ok(line, K.key);
    assert.ok(line.includes(`cents: ${K.cents},`), K.key + ' cents');
    if (K.coin) assert.ok(line.includes(`d: ${K.d} * MM`), K.key + ' size');
  }
  assert.ok(src.includes('BILL_W = 156 * MM') && src.includes('BILL_D = 66.3 * MM'));
});
t('writing and saying amounts', () => {
  assert.equal(money(47), '47¢'); assert.equal(money(300), '$3'); assert.equal(money(137), '$1.37'); assert.equal(money(105), '$1.05');
  assert.equal(say(45), '45 cents'); assert.equal(say(1), '1 cent'); assert.equal(say(100), '1 dollar');
  assert.equal(say(320), '3 dollars and 20 cents'); assert.equal(say(0), '0 cents');
});
t('levels start with the same money for both', () => {
  assert.equal(total(M.walletFor(M.levelOf('coins'))), 100);
  assert.equal(total(M.walletFor(M.levelOf('pennies'))), 100);
  assert.equal(total(M.walletFor(M.levelOf('bills'))), 1000);
  const g = M.newGame({ level: 'bills', seed: 3 });
  assert.deepEqual(g.players[0].wallet, g.players[1].wallet);
});
t('judge: short, extra, exact, change', () => {
  assert.equal(judge(c({ quarter: 1, dime: 1 }), 45).why, 'short');
  assert.equal(judge(empty(), 0).why, 'short');
  assert.deepEqual(judge(c({ quarter: 1, dime: 2 }), 45), { ok: true, paid: 45, change: 0 });
  assert.deepEqual(judge(c({ quarter: 2 }), 45), { ok: true, paid: 50, change: 5 });
  const x = judge(c({ quarter: 2, dime: 1 }), 45);
  assert.equal(x.why, 'extra'); assert.equal(x.extra, kindOf('dime'));
  assert.equal(judge(c({ one: 1 }), 45).change, 55);
  assert.equal(judge(c({ one: 1, penny: 1 }), 45).why, 'extra');
  assert.equal(judge(c({ five: 1 }), 125).change, 375);
});
t('change counts up from the price', () => {
  const L = M.levelOf('coins');
  const ch = changeFor(55, L);
  assert.deepEqual(ch.map((k) => KINDS[k].key), ['nickel', 'quarter', 'quarter']);
  assert.deepEqual(countOn(ch, 45).map(money), ['50¢', '75¢', '$1']);
  assert.deepEqual(changeFor(375, M.levelOf('bills')).map((k) => KINDS[k].key), ['quarter', 'quarter', 'quarter', 'one', 'one', 'one']);
  assert.equal(total(M.listToCounts(changeFor(63, M.levelOf('pennies')))), 63);
});
t('best payment is exact when it can be, and always judged fair', () => {
  for (const level of M.LEVELS) {
    const w = M.walletFor(level);
    for (let p = level.bands[0][0]; p <= total(w); p += level.step) {
      const pay = bestPayment(w, p);
      assert.ok(pay, level.key + ' ' + p);
      assert.ok(judge(pay, p).ok, `${level.key} ${p} ${pay}`);
      for (let k = 0; k < KINDS.length; k++) assert.ok(pay[k] <= w[k]);
    }
    assert.equal(bestPayment(w, total(w) + 1), null);
  }
  assert.equal(total(bestPayment(c({ quarter: 2, dime: 3, nickel: 4 }), 45)), 45);
  assert.equal(total(bestPayment(c({ quarter: 4 }), 45)), 50);
});
t('shelf: eight things, cheapest first, prices in step and band', () => {
  for (const level of M.LEVELS) for (let s = 1; s < 40; s++) {
    const shelf = M.makeShelf(level, M.rng(s));
    assert.equal(shelf.length, 8);
    assert.equal(new Set(shelf.map((x) => x.key)).size, 8);
    for (let i = 1; i < 8; i++) assert.ok(shelf[i].price >= shelf[i - 1].price);
    for (const it of shelf) {
      const [lo, hi] = level.bands[it.tier];
      assert.ok(it.price >= lo && it.price <= hi && (it.price - lo) % level.step === 0);
    }
  }
});
t('a whole game ends, money is never made or lost, and somebody wins', () => {
  for (const level of M.LEVELS) for (let s = 1; s < 60; s++) {
    const g = M.newGame({ level: level.key, owl: true, seed: s, first: s % 2 });
    const start = total(g.players[0].wallet);
    let turns = 0;
    while (!g.over && turns++ < 100) {
      const i = M.owlChoice(g);
      assert.ok(i >= 0);
      const pay = M.owlPayment(g, i, 0.2);
      const v = M.buy(g, i, pay);
      if (v.ok) assert.equal(total(M.listToCounts(v.changeList)), v.change);
      M.advance(g);
    }
    assert.ok(g.over, 'game over');
    for (const p of g.players) {
      assert.equal(total(p.wallet) + M.spent(p), start);
      assert.ok(!M.canBuy(p, g.shelf));
    }
    const r = M.result(g);
    assert.ok([-1, 0, 1].includes(r.winner));
  }
});
t('turns: skip a player who cannot buy, sit out once after a change mistake', () => {
  const g = M.newGame({ seed: 9 });
  g.players[1].wallet = empty();
  assert.deepEqual(M.advance(g), { turn: 0, skipped: [{ player: 1, why: 'broke' }] });
  g.players[1].wallet = M.walletFor(g.level);
  g.players[1].sitOut = true;
  assert.deepEqual(M.advance(g), { turn: 0, skipped: [{ player: 1, why: 'sitOut' }] });
  assert.equal(M.advance(g).turn, 1);
  g.players[0].wallet = empty(); g.players[1].wallet = empty();
  assert.equal(M.advance(g).over, true);
});
t('buy refuses money you do not have and leaves everything alone on a no', () => {
  const g = M.newGame({ seed: 4 });
  assert.throws(() => M.buy(g, 0, c({ one: 1 })));
  const before = JSON.stringify([g.shelf, g.players]);
  assert.equal(M.buy(g, 0, c({ nickel: 1 })).ok, false);
  assert.equal(JSON.stringify([g.shelf, g.players]), before);
});
console.log(`market-day: ${n} checks pass`);
