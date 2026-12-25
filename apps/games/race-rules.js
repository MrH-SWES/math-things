// Prime Race: a hundred and one steps, two dice of ten, two runners each. No drawing here.
//
// It is played the way Prime Climb by Math for Love is played (Will, 25 December 2026), from its makers' published
// rules. The board, the cards' pictures, the pieces and the name are our own.
//
// Everybody's two runners start on 0. First to bring both to exactly 101 wins. A turn:
//   roll    two dice, 1 to 10. A double is used four times instead of twice.
//   move    use every number, one at a time, on either runner: add it, take it away, multiply or divide by it. Whole
//           numbers from 0 to 101 all the way. Taking away more than there is stops at 0. A kept card may be played at
//           any point here, though not in the turn it was drawn.
//   bump    whoever is on a step where one of yours has just finished goes back to 0, your own other runner too.
//           Passing over somebody does nothing.
//   draw    one card, if one of yours has finished on a prime past 10 that it wasn't on when the turn began. A card
//           to keep lies face up in front of you. Any other happens at once, to the runner on the prime. If it moves
//           somebody onto an occupied step that's a bump, and if it moves them onto a prime there is no second card.
export const HOME = 101;
export const isPrime = (n) => {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
};
// a step that gives a card
export const burns = (n) => n > 10 && n < HOME && isPrime(n);
export function factors(n) {
  const out = [];
  for (let d = 2; n > 1; d++) while (n % d === 0) out.push(d), (n /= d);
  return out;
}
export const flip = (n) => +String(n).split('').reverse().join('');

// Where a number can take a runner on n. `held` leaves only − and ÷. When two ways lead to the same step (2 + 2,
// 2 × 2) the bigger idea is shown.
export function ways(n, d, held = false) {
  const list = [];
  const add = (to, op) => to <= HOME && !list.some((w) => w.to === to) && list.push({ to, op, die: d });
  if (!held) add(n * d, '×');
  if (n && n % d === 0) add(n / d, '÷');
  if (!held) add(n + d, '+');
  add(Math.max(0, n - d), '−');
  return list;
}

// The pack: 24 cards. Nine to keep that add or take away 1 to 9 and what the others do are the makers'. How many
// there are of each of the other fifteen isn't written down anywhere we could find, so those counts are ours.
export const KEEP = ['by', 'clear', 'hold'];
export const PACK = [
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ kind: 'by', n })), // kept: add or take away n
  { kind: 'clear' }, // kept: everybody within two steps of a runner of yours goes back to 0
  { kind: 'clear' },
  { kind: 'hold' }, // kept: somebody may only take away and divide in their next turn
  { kind: 'again' }, // roll again
  { kind: 'again' },
  { kind: 'again' },
  { kind: 'flip' }, // your number back to front, 37 to 73
  { kind: 'flip' },
  { kind: 'swap' }, // any two runners change places
  { kind: 'swap' },
  { kind: 'steal' }, // take a kept card from somebody
  { kind: 'steal' },
  { kind: 'back' }, // back to the nearest runner behind, who goes to 0
  { kind: 'ahead' }, // on to the nearest runner in front, who goes to 0
  { kind: 'to64' }, // any runner to 64
].map((c, id) => ({ id, ...c }));

export function shuffled(list, random = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class Race {
  // `short` ends with the first runner home
  constructor({ players = 2, first = 0, short = false, random = Math.random } = {}) {
    Object.assign(this, { players, short, random, now: first });
    this.at = Array.from({ length: players }, () => [0, 0]);
    this.kept = Array.from({ length: players }, () => []);
    this.held = Array(players).fill(false); // only − and ÷ on their next turn
    this.pack = shuffled(PACK, random);
    this.spent = [];
    this.turns = 0;
    this.winner = null;
    this.begin();
  }
  begin() {
    this.phase = 'roll'; // roll · move · card · over
    this.from = [...this.at[this.now]];
    this.order = []; // this turn's runners in the order they last moved
    this.dice = [];
    this.card = null;
  }
  get over() {
    return this.winner !== null;
  }
  get mine() {
    return this.at[this.now];
  }
  // Every runner still on the steps: [player, runner]
  out(but = null) {
    return this.at.flatMap((l, p) => l.map((_, k) => [p, k])).filter(([p, k]) => this.at[p][k] < HOME && !(but && but[0] === p && but[1] === k));
  }
  set(a, b) {
    if (this.phase !== 'roll') return false;
    this.dice = a === b ? [a, a, a, a] : [a, b];
    this.phase = 'move';
    return true;
  }
  // Where runner k can go: with each number still to use, and with a kept card if one is held out.
  options(k, card = null) {
    if (this.phase !== 'move' || this.mine[k] >= HOME) return [];
    const held = this.held[this.now];
    if (card !== null) {
      const c = this.kept[this.now].find((x) => x.id === card),
        n = this.mine[k],
        list = [];
      if (c?.kind !== 'by') return [];
      if (!held && n + c.n <= HOME) list.push({ to: n + c.n, op: '+', die: c.n, card });
      if (n >= c.n) list.push({ to: n - c.n, op: '−', die: c.n, card });
      return list;
    }
    return [...new Set(this.dice)].flatMap((d) => ways(this.mine[k], d, held));
  }
  move(k, to, die = null, card = null) {
    const way = this.options(k, card).find((o) => o.to === to && (die === null || o.die === die));
    if (!way) return null;
    const from = this.mine[k];
    this.mine[k] = to;
    if (to !== from) this.order = [...this.order.filter((x) => x !== k), k];
    if (card !== null) this.discard(card);
    else this.dice.splice(this.dice.indexOf(way.die), 1);
    this.home();
    return { who: this.now, k, from, to, op: way.op, die: way.die, card, left: this.dice.length, won: this.over };
  }
  home() {
    const l = this.mine.filter((n) => n === HOME).length;
    if (l === 2 || (l && this.short)) (this.winner = this.now), (this.phase = 'over');
  }
  discard(id) {
    const l = this.kept[this.now],
      i = l.findIndex((c) => c.id === id);
    this.spent.push(...l.splice(i, 1));
  }
  // Kept cards that could be played now, and on what.
  playable(c) {
    if (this.phase !== 'move') return [];
    if (c.kind === 'by') return [0, 1].filter((k) => this.options(k, c.id).length).map((k) => [this.now, k]);
    if (c.kind === 'clear') return [0, 1].filter((k) => this.near(k).length).map((k) => [this.now, k]);
    if (c.kind === 'hold') return this.at.flatMap((_, p) => (p !== this.now && !this.held[p] ? [[p]] : []));
    return [];
  }
  near(k) {
    const n = this.mine[k];
    if (n >= HOME) return [];
    return this.out([this.now, k]).filter(([p, j]) => this.at[p][j] > 0 && Math.abs(this.at[p][j] - n) <= 2);
  }
  // Play a kept 'clear' beside runner k, or a kept 'hold' on player k.
  play(id, k) {
    const c = this.kept[this.now].find((x) => x.id === id);
    if (!c || c.kind === 'by' || !this.playable(c).some((t) => (c.kind === 'hold' ? t[0] : t[1]) === k)) return null;
    this.discard(id);
    if (c.kind === 'hold') return (this.held[k] = true), { card: c, held: k, sent: [] };
    const sent = this.near(k).map((r) => this.send(r));
    return { card: c, k, sent };
  }
  send([p, k]) {
    const from = this.at[p][k];
    this.at[p][k] = 0;
    return { who: p, k, from };
  }
  // Whoever is where [p, k] has just come to rest goes back to the start.
  bump([p, k]) {
    const n = this.at[p][k];
    if (!n || n >= HOME) return [];
    return this.out([p, k]).filter(([q, j]) => this.at[q][j] === n).map((r) => this.send(r));
  }
  get canEnd() {
    return this.phase === 'move' && !this.dice.length;
  }
  // Every number is used and nothing else is wanted: bump, then draw. Answers who was bumped, and the card if there is
  // one: a kept one is put away already, any other waits for act().
  end() {
    if (!this.canEnd) return null;
    const who = this.now,
      bumped = [];
    // the last to arrive stays
    for (const k of [...this.order].reverse()) bumped.push(...this.bump([who, k]));
    this.lit = [0, 1].filter((k) => burns(this.mine[k]) && this.mine[k] !== this.from[k]);
    if (!this.lit.length) return this.next(), { who, bumped, card: null };
    if (!this.pack.length) (this.pack = shuffled(this.spent, this.random)), (this.spent = []);
    const card = this.pack.pop() ?? null;
    if (!card) return this.next(), { who, bumped, card: null };
    const lit = this.lit;
    if (KEEP.includes(card.kind)) this.kept[who].push(card), this.next();
    else (this.card = card), (this.phase = 'card');
    return { who, bumped, card, lit, kept: KEEP.includes(card.kind) };
  }
  // What the card in hand can be done to: a list of choices, each a list of runners, or of { from, id } for a steal.
  // Empty: nothing happens.
  targets() {
    const c = this.card,
      p = this.now;
    if (!c) return [];
    const mine = (test = () => true) => this.lit.filter(test).map((k) => [[p, k]]);
    switch (c.kind) {
      case 'again': return mine().slice(0, 1);
      case 'flip': return mine((k) => flip(this.mine[k]) !== this.mine[k]);
      case 'back': return mine((k) => this.nearest([p, k], -1));
      case 'ahead': return mine((k) => this.nearest([p, k], 1));
      case 'to64': return this.out().filter(([q, j]) => this.at[q][j] !== 64).map((r) => [r]);
      case 'swap': {
        const all = this.out();
        return all.flatMap((a, i) => all.slice(i + 1).filter((b) => this.at[a[0]][a[1]] !== this.at[b[0]][b[1]]).map((b) => [a, b]));
      }
      case 'steal': return this.kept.flatMap((l, q) => (q === p ? [] : l.map((x) => [{ from: q, id: x.id }])));
    }
    return [];
  }
  // the nearest runner behind (−1) or in front (1). Nobody at the start or home counts.
  nearest([p, k], way) {
    const n = this.at[p][k];
    return this.out([p, k]).map((r) => [r, (this.at[r[0]][r[1]] - n) * way]).filter(([r, d]) => d > 0 && this.at[r[0]][r[1]] > 0).sort((a, b) => a[1] - b[1])[0]?.[0] ?? null;
  }
  // Do what the card says to one of its targets (or nothing, if it has none).
  act(choice = null) {
    const c = this.card,
      list = this.targets();
    if (!c || (list.length && !choice)) return null;
    const did = { card: c, who: this.now, moves: [], bumped: [], again: false, stolen: null };
    const put = ([p, k], to) => {
      did.moves.push({ who: p, k, from: this.at[p][k], to });
      this.at[p][k] = to;
    };
    this.card = null;
    this.spent.push(c);
    if (list.length) {
      const [r, s] = choice,
        n = Array.isArray(r) ? this.at[r[0]][r[1]] : 0;
      if (c.kind === 'again') did.again = true;
      if (c.kind === 'flip') put(r, flip(n));
      if (c.kind === 'to64') put(r, 64);
      if (c.kind === 'back' || c.kind === 'ahead') {
        const o = this.nearest(r, c.kind === 'back' ? -1 : 1);
        put(r, this.at[o[0]][o[1]]);
      }
      if (c.kind === 'swap') {
        const m = this.at[s[0]][s[1]];
        put(r, m), put(s, n);
      } else if (did.moves.length) did.bumped = this.bump(r);
      if (c.kind === 'steal') {
        const l = this.kept[r.from],
          x = l.splice(l.findIndex((y) => y.id === r.id), 1)[0];
        this.kept[this.now].push(x);
        did.stolen = { from: r.from, card: x };
      }
    }
    if (did.again) this.begin();
    else this.next();
    return did;
  }
  next() {
    this.held[this.now] = false;
    this.turns++;
    this.now = (this.now + 1) % this.players;
    this.begin();
  }
}
