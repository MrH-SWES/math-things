// Five Dice: the rules and the scoring. No page and no pictures, so node can test all of it.
//
// On a turn you roll five dice, then roll any of them again up to twice. Then you fill one open place on your
// card and score what the dice are worth there, even if that is nothing. A quick game is six turns, so you
// choose your best six places. A long game fills all thirteen. The most points wins.
export const NUMBERS = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6'];
export const SETS = ['three', 'four', 'house', 'run4', 'run5', 'five', 'any'];
export const PLACES = [...NUMBERS, ...SETS];
export const FIXED = { house: 25, run4: 30, run5: 40, five: 50 };
export const QUICK = 6;
export const BONUS = { from: 63, points: 35 }; // long game: 63 or more across the six number places
export const NAMES = {
  n1: 'Ones', n2: 'Twos', n3: 'Threes', n4: 'Fours', n5: 'Fives', n6: 'Sixes',
  three: 'Three the same', four: 'Four the same', house: 'Three of one and two of another',
  run4: 'Four in order', run5: 'Five in order', five: 'All five the same', any: 'Any dice',
};

export const total = (dice) => dice.reduce((a, b) => a + b, 0);
export function counts(dice) {
  const n = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dice) n[d]++;
  return n;
}
function longestRun(n) {
  let best = 0,
    run = 0;
  for (let v = 1; v <= 6; v++) {
    run = n[v] ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}
export function score(dice, place) {
  const n = counts(dice),
    most = Math.max(...n);
  if (place[0] === 'n' && place.length === 2) return n[+place[1]] * +place[1];
  switch (place) {
    case 'three': return most >= 3 ? total(dice) : 0;
    case 'four': return most >= 4 ? total(dice) : 0;
    // five the same is three of one and two of "another" only if they differ
    case 'house': return n.includes(3) && n.includes(2) ? FIXED.house : 0;
    case 'run4': return longestRun(n) >= 4 ? FIXED.run4 : 0;
    case 'run5': return longestRun(n) >= 5 ? FIXED.run5 : 0;
    case 'five': return most === 5 ? FIXED.five : 0;
    case 'any': return total(dice);
  }
  throw new Error('No such place: ' + place);
}
// Which of these dice earn the points there? Their places in the list, for the counting-up.
export function counted(dice, place) {
  if (!score(dice, place)) return [];
  const all = dice.map((_, i) => i);
  if (place[0] === 'n' && place.length === 2) return all.filter((i) => dice[i] === +place[1]);
  if (place === 'run4' || place === 'run5') {
    const n = counts(dice),
      want = place === 'run5' ? 5 : 4;
    let from = 1;
    while (![...Array(want).keys()].every((k) => n[from + k])) from++;
    return [...Array(want).keys()].map((k) => dice.indexOf(from + k));
  }
  return all;
}

export const newCard = () => Object.fromEntries(PLACES.map((p) => [p, null]));
export const open = (card) => PLACES.filter((p) => card[p] === null);
export const upper = (card) => total(NUMBERS.map((p) => card[p] ?? 0));
export function cardTotal(card, long) {
  const sum = total(PLACES.map((p) => card[p] ?? 0));
  return sum + (long && upper(card) >= BONUS.from ? BONUS.points : 0);
}

export class Game {
  constructor({ players = 2, long = false, first = 0, random = Math.random } = {}) {
    Object.assign(this, { players, long, first, random });
    this.cards = Array.from({ length: players }, newCard);
    this.turns = long ? PLACES.length : QUICK;
    this.played = 0; // turns finished, everybody's together
    this.begin();
  }
  begin() {
    this.dice = [1, 2, 3, 4, 5];
    this.kept = [false, false, false, false, false];
    this.left = 3;
    this.rolled = false;
  }
  get over() {
    return this.played >= this.turns * this.players;
  }
  get now() {
    return (this.first + this.played) % this.players;
  }
  get round() {
    return Math.floor(this.played / this.players);
  }
  get card() {
    return this.cards[this.now];
  }
  get canRoll() {
    return !this.over && this.left > 0 && (!this.rolled || this.kept.some((k) => !k));
  }
  roll() {
    if (!this.canRoll) return null;
    this.dice = this.dice.map((d, i) => (this.kept[i] ? d : 1 + Math.floor(this.random() * 6)));
    this.left--;
    this.rolled = true;
    return this.dice;
  }
  keep(i, on = !this.kept[i]) {
    if (!this.rolled || this.over) return false;
    this.kept[i] = on;
    return true;
  }
  worth(place) {
    return this.rolled && this.card[place] === null ? score(this.dice, place) : null;
  }
  put(place) {
    if (this.over || !this.rolled || this.card[place] !== null) return null;
    const points = score(this.dice, place),
      by = this.now,
      before = cardTotal(this.card, this.long);
    this.card[place] = points;
    const bonus = cardTotal(this.card, this.long) - before - points;
    this.played++;
    this.begin();
    return { by, place, points, bonus };
  }
  total(p) {
    return cardTotal(this.cards[p], this.long);
  }
  // Everyone with the most points. Two names is a tie, and both win.
  get winners() {
    const all = this.cards.map((_, p) => this.total(p)),
      best = Math.max(...all);
    return all.flatMap((t, p) => (t === best ? [p] : []));
  }
}
