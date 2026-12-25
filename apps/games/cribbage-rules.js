// Cribbage for two: the deal, the play, the count and the box. No drawing here.
//
// Six cards each. Both lay two away in the crib, which is the dealer's. A card is turned up. Then they take turns
// putting one down and adding up as they go, never past 31, with points for reaching 15 or 31, for pairs and for
// runs, and one for the last card. Then the hands are counted, the other player's first, the dealer's, the crib.
// First to 61 wins, once round the board; or 121, twice round.
export const SHORT = 61,
  LONG = 121;
export const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
// a card is a number from 0 to 51
export const rank = (c) => (c % 13) + 1,
  suit = (c) => Math.floor(c / 13),
  value = (c) => Math.min(10, rank(c)),
  card = (name, s) => RANKS.indexOf(name) + 13 * SUITS.findIndex((x) => x[0] === s);
const words = { A: 'ace', J: 'jack', Q: 'queen', K: 'king' };
export const cardName = (c) => `${words[RANKS[rank(c) - 1]] ?? RANKS[rank(c) - 1]} of ${SUITS[suit(c)]}`;
const sum = (list) => list.reduce((a, b) => a + b, 0);

export function shuffled(random = Math.random) {
  const d = [...Array(52).keys()];
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

// What the card just put down has earned. `pile` is this count's cards, the newest last.
export function playPoints(pile) {
  const out = [],
    total = sum(pile.map(value)),
    n = pile.length,
    last = (k) => [...Array(k).keys()].map((i) => n - k + i);
  if (total === 15) out.push({ kind: '15', cards: last(n), points: 2 });
  if (total === 31) out.push({ kind: '31', cards: last(n), points: 2 });
  let same = 1;
  while (same < n && rank(pile[n - 1 - same]) === rank(pile[n - 1])) same++;
  if (same > 1) out.push({ kind: 'pair', cards: last(same), points: same * (same - 1) });
  for (let k = n; k >= 3; k--) {
    const r = pile.slice(-k).map(rank).sort((a, b) => a - b);
    if (r.every((v, i) => !i || v === r[i - 1] + 1)) {
      out.push({ kind: 'run', cards: last(k), points: k });
      break;
    }
  }
  return out;
}

// Everything four cards and the turned-up one are worth, one way at a time. Places 0 to 3 are the hand, 4 the starter.
export function handPoints(hand, starter, crib = false) {
  const all = [...hand, starter],
    out = [];
  const sets = [];
  for (let m = 3; m < 32; m++) sets.push([0, 1, 2, 3, 4].filter((i) => m & (1 << i)));
  sets.sort((a, b) => a.length - b.length || a[0] - b[0]);
  for (const s of sets) if (s.length > 1 && sum(s.map((i) => value(all[i]))) === 15) out.push({ kind: '15', cards: s, points: 2 });
  // runs: the longest there is, once for every way of making it
  const at = {};
  all.forEach((c, i) => (at[rank(c)] ??= []).push(i));
  for (let from = 1; from <= 11; from++) {
    if (at[from - 1] || !at[from]) continue;
    let to = from;
    while (at[to + 1]) to++;
    if (to - from < 2) continue;
    let ways = [[]];
    for (let r = from; r <= to; r++) ways = ways.flatMap((w) => at[r].map((i) => [...w, i]));
    ways.forEach((w) => out.push({ kind: 'run', cards: w, points: w.length }));
  }
  for (const list of Object.values(at)) if (list.length > 1) out.push({ kind: 'pair', cards: list, points: list.length * (list.length - 1) });
  if (hand.every((c) => suit(c) === suit(hand[0]))) {
    if (suit(starter) === suit(hand[0])) out.push({ kind: 'flush', cards: [0, 1, 2, 3, 4], points: 5 });
    else if (!crib) out.push({ kind: 'flush', cards: [0, 1, 2, 3], points: 4 });
  }
  hand.forEach((c, i) => rank(c) === 11 && suit(c) === suit(starter) && out.push({ kind: 'jack', cards: [i, 4], points: 1 }));
  return out;
}
export const worth = (hand, starter, crib) => sum(handPoints(hand, starter, crib).map((p) => p.points));

export class Cribbage {
  constructor({ goal = LONG, dealer = 0, random = Math.random } = {}) {
    Object.assign(this, { goal, dealer, random });
    this.score = [0, 0];
    this.winner = null;
    this.deals = 0;
    this.phase = 'deal'; // deal · lay · cut · play · show · over
  }
  get pone() {
    return 1 - this.dealer;
  }
  get over() {
    return this.winner !== null;
  }
  // Points for somebody. The game stops the moment they have enough.
  peg(who, points) {
    if (this.over || !points) return 0;
    this.score[who] += points;
    if (this.score[who] >= this.goal) (this.winner = who), (this.phase = 'over');
    return points;
  }
  deal(deck = shuffled(this.random)) {
    if (this.phase !== 'deal') return false;
    if (this.deals++) this.dealer = 1 - this.dealer;
    this.deck = [...deck];
    this.hands = [[], []];
    for (let k = 0; k < 6; k++) for (const who of [this.pone, this.dealer]) this.hands[who].push(this.deck.pop());
    for (const h of this.hands) h.sort((a, b) => rank(a) - rank(b) || a - b);
    this.kept = null;
    this.crib = [];
    this.starter = null;
    this.phase = 'lay';
    this.turn = this.pone;
    return true;
  }
  // two cards into the crib
  lay(who, cards) {
    if (this.phase !== 'lay' || who !== this.turn || cards.length !== 2 || !cards.every((c) => this.hands[who].includes(c))) return false;
    this.hands[who] = this.hands[who].filter((c) => !cards.includes(c));
    this.crib.push(...cards);
    if (this.crib.length === 4) {
      this.phase = 'cut';
      this.kept = this.hands.map((h) => [...h]);
    } else this.turn = this.dealer;
    return true;
  }
  // the turned-up card: a jack is two for the dealer
  cut() {
    if (this.phase !== 'cut') return null;
    this.starter = this.deck.splice(Math.floor(this.random() * this.deck.length), 1)[0];
    this.phase = 'play';
    this.turn = this.pone;
    this.pile = []; // this count: [{ card, who }]
    this.said = [false, false]; // who has said go
    const heels = rank(this.starter) === 11 ? this.peg(this.dealer, 2) : 0;
    return { starter: this.starter, heels };
  }
  get count() {
    return sum((this.pile ?? []).map((p) => value(p.card)));
  }
  canPlay(who, c) {
    return this.phase === 'play' && this.hands[who].includes(c) && this.count + value(c) <= 31;
  }
  playable(who = this.turn) {
    return this.phase === 'play' ? this.hands[who].filter((c) => this.canPlay(who, c)) : [];
  }
  // Put one down. Answers what it earned and what comes next: `go` lists who can't go on, `last` who gets one for
  // the last card, `clear` that a new count begins.
  play(who, c) {
    if (who !== this.turn || !this.canPlay(who, c)) return null;
    this.hands[who] = this.hands[who].filter((x) => x !== c);
    this.pile.push({ card: c, who });
    const earned = playPoints(this.pile.map((p) => p.card));
    const did = { who, card: c, count: this.count, earned: [], go: [], last: null, clear: false, done: false };
    for (const e of earned) if (!this.over && this.peg(who, e.points)) did.earned.push(e);
    if (this.over) return did;
    const other = 1 - who;
    if (this.count === 31) return this.next(did, who);
    if (this.playable(other).length) this.turn = other;
    else {
      if (this.hands[other].length && !this.said[other]) (this.said[other] = true), did.go.push(other);
      if (this.playable(who).length) this.turn = who;
      else {
        if (this.hands[who].length) did.go.push(who);
        did.last = who;
        this.peg(who, 1);
        if (!this.over) this.next(did, who);
      }
    }
    return did;
  }
  next(did, who) {
    did.clear = true;
    this.said = [false, false];
    this.pile = [];
    const other = 1 - who;
    if (!this.hands[0].length && !this.hands[1].length) {
      did.done = true;
      this.phase = 'show';
      this.shown = 0;
    } else this.turn = this.hands[other].length ? other : who;
    return did;
  }
  // Count the next hand: the other player's, the dealer's, then the crib. Points past the winning one aren't pegged.
  show() {
    if (this.phase !== 'show') return null;
    const k = this.shown++,
      who = k === 0 ? this.pone : this.dealer,
      cards = k === 2 ? this.crib : this.kept[who],
      items = handPoints(cards, this.starter, k === 2),
      counted = [];
    for (const it of items) {
      if (this.over) break;
      this.peg(who, it.points);
      counted.push(it);
    }
    if (!this.over && k === 2) this.phase = 'deal';
    return { who, crib: k === 2, cards: [...cards], items: counted, points: sum(counted.map((i) => i.points)) };
  }
}
