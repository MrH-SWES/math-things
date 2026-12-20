// Market Day: the math and the rules, with no page. index.html draws it; tests/market-day.test.mjs
// checks it with node.
//
// Two players (or a player and the owl) take turns at one shop. Both start with the same money.
// On your turn you pick a thing from the shelf and pay for it with real coins and bills.
// The shopkeeper takes your money only if it is enough and nothing in it is extra: if you could
// take one piece back and still have enough, that piece wasn't needed. Too little or too much and
// the money comes back and your turn is over. Overpay with a piece you need (a quarter for 20¢) and
// the shopkeeper counts your change up from the price. When nobody can buy anything more, the
// player whose basket cost the most wins: the best shopper spent the most of the same money.
//
// The pieces are the Garden Money tool's (garden/tools/money.js): same kinds, same real sizes in
// millimetres, same way of writing an amount. tests/market-day.test.mjs checks they still match.

export const KINDS = [
  { key: 'penny', name: 'penny', plural: 'pennies', cents: 1, coin: true, d: 19.05, metal: 'copper', words: 'ONE CENT' },
  { key: 'nickel', name: 'nickel', plural: 'nickels', cents: 5, coin: true, d: 21.21, metal: 'nickel', words: 'FIVE CENTS' },
  { key: 'dime', name: 'dime', plural: 'dimes', cents: 10, coin: true, d: 17.91, metal: 'silver', reeded: true, words: 'ONE DIME' },
  { key: 'quarter', name: 'quarter', plural: 'quarters', cents: 25, coin: true, d: 24.26, metal: 'silver', reeded: true, words: 'QUARTER DOLLAR' },
  { key: 'one', name: 'one-dollar bill', plural: 'one-dollar bills', cents: 100, n: 1, words: 'ONE DOLLAR', tint: '#dfe5d5', ink: '#2f5a3c' },
  { key: 'five', name: 'five-dollar bill', plural: 'five-dollar bills', cents: 500, n: 5, words: 'FIVE DOLLARS', tint: '#e5dfe9', ink: '#5a3f6e' },
  { key: 'ten', name: 'ten-dollar bill', plural: 'ten-dollar bills', cents: 1000, n: 10, words: 'TEN DOLLARS', tint: '#ede0cf', ink: '#8a4a1f' },
];
export const BILL = { w: 156, h: 66.3 }; // every US bill, in mm
export const kindOf = (key) => KINDS.findIndex((K) => K.key === key);
const N = KINDS.length;
export const empty = () => new Array(N).fill(0);
export const total = (counts) => counts.reduce((s, n, k) => s + n * KINDS[k].cents, 0);
export const pieces = (counts) => counts.reduce((s, n) => s + n, 0);

// An amount as a second grader writes it: 47¢ under a dollar, $3 for whole dollars, $1.37 otherwise.
export function money(c) {
  c = Math.round(c);
  if (c < 100) return `${c}¢`;
  if (c % 100 === 0) return `$${(c / 100).toLocaleString('en-US')}`;
  return `$${Math.floor(c / 100).toLocaleString('en-US')}.${String(c % 100).padStart(2, '0')}`;
}
// An amount as it is read aloud: "45 cents", "1 dollar", "3 dollars and 20 cents".
export function say(c) {
  c = Math.round(c);
  const d = Math.floor(c / 100),
    r = c % 100;
  const ds = d ? `${d} dollar${d === 1 ? '' : 's'}` : '';
  const cs = r || !d ? `${r} cent${r === 1 ? '' : 's'}` : '';
  return ds && cs ? `${ds} and ${cs}` : ds || cs;
}
// Two amounts compared, as on the Money tool: 47¢ < $1.
export const compare = (a, b) => `${money(a)} ${a < b ? '<' : a > b ? '>' : '='} ${money(b)}`;
// Running totals over a list of pieces (kind indexes), starting from `from`: the count-on, or the
// shopkeeper's count-up from the price.
export function countOn(list, from = 0) {
  let s = from;
  return list.map((k) => (s += KINDS[k].cents));
}

// ── THE LEVELS ── the three steps of i-Ready grade 2 Lesson 10 that end in buying things.
// wallet: what each player starts with. prices: three bands, cheap, middling and big, in cents.
export const LEVELS = [
  {
    key: 'coins',
    name: 'Quarters, dimes and nickels',
    wallet: { quarter: 2, dime: 3, nickel: 4 }, // $1
    step: 5,
    bands: [[10, 25], [30, 45], [50, 70]],
    change: ['nickel', 'dime', 'quarter'],
  },
  {
    key: 'pennies',
    name: 'All the coins',
    wallet: { quarter: 2, dime: 2, nickel: 3, penny: 15 }, // $1
    step: 1,
    bands: [[6, 25], [26, 45], [46, 75]],
    change: ['penny', 'nickel', 'dime', 'quarter'],
  },
  {
    key: 'bills',
    name: 'Bills and coins',
    wallet: { five: 1, one: 3, quarter: 6, dime: 4, nickel: 2 }, // $10
    step: 5,
    bands: [[50, 150], [200, 400], [450, 800]],
    change: ['nickel', 'dime', 'quarter', 'one', 'five'],
  },
];
export const levelOf = (key) => LEVELS.find((L) => L.key === key) || LEVELS[0];
export function walletFor(level) {
  const w = empty();
  for (const [key, n] of Object.entries(level.wallet)) w[kindOf(key)] = n;
  return w;
}

// ── THE SHELF ── things kids want. tier picks the price band: 0 cheap, 1 middling, 2 big.
export const ITEMS = [
  { key: 'sticker', name: 'star stickers', tier: 0 },
  { key: 'pop', name: 'ice pop', tier: 0 },
  { key: 'apple', name: 'apple', tier: 0 },
  { key: 'balloon', name: 'balloon', tier: 0 },
  { key: 'crayons', name: 'crayons', tier: 0 },
  { key: 'cupcake', name: 'cupcake', tier: 1 },
  { key: 'yoyo', name: 'yo-yo', tier: 1 },
  { key: 'ball', name: 'beach ball', tier: 1 },
  { key: 'slime', name: 'slime', tier: 1 },
  { key: 'crown', name: 'party crown', tier: 1 },
  { key: 'car', name: 'race car', tier: 1 },
  { key: 'kite', name: 'kite', tier: 2 },
  { key: 'rocket', name: 'rocket', tier: 2 },
  { key: 'robot', name: 'robot', tier: 2 },
  { key: 'bear', name: 'teddy bear', tier: 2 },
  { key: 'skateboard', name: 'skateboard', tier: 2 },
];
export const SHELF_TIERS = [3, 3, 2]; // eight things: three cheap, three middling, two big

// A seeded random number source, so a test (or a teacher replaying a game) gets the same shop.
export function rng(seed = Date.now()) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (list, r) => list[Math.floor(r() * list.length)];
function shuffle(list, r) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function priceIn([lo, hi], step, r) {
  const n = Math.floor((hi - lo) / step) + 1;
  return lo + Math.floor(r() * n) * step;
}
// Eight things on the shelf, cheapest first, no two at the same price.
export function makeShelf(level, r) {
  const out = [];
  const used = new Set();
  SHELF_TIERS.forEach((count, tier) => {
    for (const item of shuffle(ITEMS.filter((I) => I.tier === tier), r).slice(0, count)) {
      let price;
      for (let tries = 0; tries < 40; tries++) {
        price = priceIn(level.bands[tier], level.step, r);
        if (!used.has(price)) break;
      }
      used.add(price);
      out.push({ ...item, price });
    }
  });
  return out.sort((a, b) => a.price - b.price);
}

// ── PAYING ── what the shopkeeper says to a pile of money on the counter.
//   { ok: false, why: 'short' }          not enough
//   { ok: false, why: 'extra', extra: k } enough, but piece k wasn't needed
//   { ok: true, change }                  enough with nothing extra; change is what comes back
// Only the smallest piece needs checking: if it can't come off, no bigger piece can.
export function judge(pay, price) {
  const paid = total(pay);
  if (!pieces(pay)) return { ok: false, why: 'short', paid };
  if (paid < price) return { ok: false, why: 'short', paid };
  for (let k = 0; k < N; k++)
    if (pay[k]) {
      if (paid - KINDS[k].cents >= price) return { ok: false, why: 'extra', paid, extra: k };
      break;
    }
  return { ok: true, paid, change: paid - price };
}

// The fewest pieces from a wallet that make the smallest amount of at least `price`: the exact
// price if the wallet can make it. Always a payment judge() accepts. null if the wallet is short.
export function bestPayment(wallet, price) {
  if (total(wallet) < price) return null;
  let best = new Map([[0, empty()]]);
  for (let k = N - 1; k >= 0; k--)
    for (let i = 0; i < wallet[k]; i++) {
      const next = new Map(best);
      for (const [s, c] of best) {
        const t = s + KINDS[k].cents;
        const prev = next.get(t);
        if (!prev || pieces(c) + 1 < pieces(prev)) {
          const cc = c.slice();
          cc[k]++;
          next.set(t, cc);
        }
      }
      best = next;
    }
  let at = Infinity;
  for (const s of best.keys()) if (s >= price && s < at) at = s;
  return best.get(at);
}

// Change for an amount: the fewest pieces of the level's change kinds, smallest first, so the
// shopkeeper counts up from the price to what was paid (45¢ … 50¢, 75¢, $1).
export function changeFor(amount, level) {
  const kinds = (level ? level.change : KINDS.map((K) => K.key)).map(kindOf).sort((a, b) => b - a);
  const out = [];
  let left = amount;
  for (const k of kinds)
    while (left >= KINDS[k].cents) {
      out.push(k);
      left -= KINDS[k].cents;
    }
  if (left) for (let i = 0; i < left; i++) out.push(kindOf('penny')); // never happens in a level
  return out.reverse();
}
export const listToCounts = (list) => list.reduce((c, k) => (c[k]++, c), empty());

// ── THE GAME ──
export function newGame({ level = 'coins', owl = false, first = 0, seed } = {}) {
  const L = levelOf(level);
  const r = rng(seed);
  return {
    level: L,
    r,
    shelf: makeShelf(L, r),
    players: [0, 1].map((i) => ({ wallet: walletFor(L), basket: [], owl: owl && i === 1, sitOut: false })),
    turn: first,
    first,
    over: false,
  };
}
export const canBuy = (player, shelf) => shelf.some((it) => it.price <= total(player.wallet));
export const spent = (player) => player.basket.reduce((s, it) => s + it.price, 0);

// Buy shelf item `i` with `pay` from the current player's wallet. Returns judge()'s answer plus,
// when it worked, the change as a list. The wallet, shelf and basket change only when it works.
export function buy(game, i, pay) {
  const p = game.players[game.turn];
  const item = game.shelf[i];
  for (let k = 0; k < N; k++) if (pay[k] > p.wallet[k]) throw new Error('paying with money you do not have');
  const v = judge(pay, item.price);
  if (!v.ok) return v;
  const change = changeFor(v.change, game.level);
  for (let k = 0; k < N; k++) p.wallet[k] -= pay[k];
  for (const k of change) p.wallet[k]++;
  game.shelf.splice(i, 1);
  p.basket.push(item);
  return { ...v, item, changeList: change };
}

// Whose turn is next. Someone who can't buy anything is skipped; someone sitting out (a change
// mistake) misses one turn. Returns { turn, skipped: [players passed over] } or { over: true }.
export function advance(game) {
  const skipped = [];
  let t = game.turn;
  for (let tries = 0; tries < 4; tries++) {
    t = 1 - t;
    const p = game.players[t];
    if (!canBuy(p, game.shelf)) {
      if (!canBuy(game.players[1 - t], game.shelf)) break;
      skipped.push({ player: t, why: 'broke' });
      continue;
    }
    if (p.sitOut) {
      p.sitOut = false;
      skipped.push({ player: t, why: 'sitOut' });
      if (canBuy(game.players[1 - t], game.shelf)) continue;
    }
    game.turn = t;
    return { turn: t, skipped };
  }
  game.over = true;
  return { over: true, skipped };
}

// The result: both baskets' totals and who won (0, 1, or -1 for a tie).
export function result(game) {
  const totals = game.players.map(spent);
  return { totals, winner: totals[0] === totals[1] ? -1 : totals[0] > totals[1] ? 0 : 1, sign: compare(totals[0], totals[1]) };
}

// ── THE OWL ── a fair computer player: it can see the same shelf and has the same money, nothing
// more. It wants the biggest thing it can afford, mostly. Now and then (slip) it miscounts: one
// piece short, or one piece extra, and loses its turn like anyone would.
export function owlChoice(game, r = game.r) {
  const p = game.players[game.turn];
  const can = game.shelf.map((it, i) => ({ it, i })).filter(({ it }) => it.price <= total(p.wallet));
  if (!can.length) return -1;
  if (r() < 0.6) return can[can.length - 1].i;
  return pick(can, r).i;
}
export function owlPayment(game, i, slip = 0.15, r = game.r) {
  const p = game.players[game.turn];
  const pay = bestPayment(p.wallet, game.shelf[i].price);
  if (r() < slip) {
    const left = p.wallet.map((n, k) => n - pay[k]);
    const smallest = pay.findIndex((n) => n > 0);
    if (r() < 0.5 && pieces(pay) > 1) pay[smallest]--;
    else {
      const k = left.findIndex((n) => n > 0);
      if (k >= 0) pay[k]++;
      else if (pieces(pay) > 1) pay[smallest]--;
    }
  }
  return pay;
}
// The owl making its own change: right, or (slip) one piece off.
export function owlChange(owed, level, slip = 0.15, r = rng()) {
  const list = changeFor(owed, level);
  if (r() < slip && list.length) {
    if (r() < 0.5) list.shift();
    else list.unshift(list[0]);
  }
  return list;
}
