// Prime Race: sixty steps and two dice. No drawing here.
//
// Everybody starts on 1. Roll two dice and use them one at a time, whichever first: add it to the step you're on,
// take it away, multiply by it or divide by it. Whole numbers from 1 to 60 only. First to land exactly on 60 wins.
// Every prime is alight. Finish a turn on one that still is and its light is yours: you roll again, and it goes out.
// Nobody can knock you off a prime. Land on somebody anywhere else and they tumble down one flight, which is ten.
export const GOAL = 60,
  START = 1;
export const isPrime = (n) => {
  if (n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
};
// Where a die can take you from n. When two ways lead to the same step (2 + 2, 2 × 2) the bigger idea is shown.
export function ways(n, d) {
  const list = [];
  const add = (to, op) => to >= 1 && to <= GOAL && !list.some((w) => w.to === to) && list.push({ to, op, die: d });
  if (d > 1) {
    add(n * d, '×');
    if (n % d === 0) add(n / d, '÷');
  }
  add(n + d, '+');
  add(n - d, '−');
  return list;
}

export class Race {
  constructor({ players = 2, first = 0 } = {}) {
    this.at = Array(players).fill(START);
    this.now = first;
    this.dice = null; // [a, b] once rolled; a used one is null
    this.winner = null;
    this.rolls = Array(players).fill(0);
    this.run = 0; // rolls in a row for whoever's turn it is
    this.lit = new Set([...Array(GOAL).keys()].filter(isPrime));
  }
  get over() {
    return this.winner !== null;
  }
  set(a, b) {
    if (this.over || this.dice) return false;
    this.dice = [a, b];
    this.rolls[this.now]++;
    this.run++;
    return true;
  }
  // every step that can be reached with one of the dice still to use: [{ to, op, die, i }]
  options() {
    if (!this.dice || this.over) return [];
    const list = [];
    this.dice.forEach((d, i) => d && ways(this.at[this.now], d).forEach((w) => list.some((o) => o.to === w.to) || list.push({ ...w, i })));
    return list;
  }
  // Use a die. Answers what happened, or null if you can't.
  move(to) {
    const way = this.options().find((o) => o.to === to);
    if (!way) return null;
    const who = this.now,
      from = this.at[who];
    this.at[who] = to;
    this.dice[way.i] = null;
    const bumped = [];
    if (to === GOAL) this.winner = who;
    else if (!isPrime(to) && to !== START)
      this.at.forEach((n, i) => {
        if (i === who || n !== to) return;
        // down a flight at a time until there's room: a step with nobody on it, or a prime, or the start
        let down = n;
        do down = down > 10 ? down - 10 : START;
        while (down !== START && !isPrime(down) && this.at.some((m, k) => k !== i && m === down));
        this.at[i] = down;
        bumped.push({ who: i, from: n, to: down });
      });
    const done = this.over || this.dice.every((d) => !d);
    let again = false;
    if (done) {
      this.dice = null;
      again = !this.over && this.lit.delete(to);
      if (!again && !this.over) (this.now = (this.now + 1) % this.at.length), (this.run = 0);
    }
    return { who, from, to, op: way.op, die: way.die, i: way.i, bumped, won: this.over, done, again };
  }
}
