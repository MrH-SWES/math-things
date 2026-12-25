// Prime Race: sixty steps, two dice, and the owl. No drawing here.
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

// ── THE OWL ── It knows how many more turns each step is worth, because it has worked all of them out: from every
// step, for every roll, the best place to finish. Now and then it just takes a big jump, the way a child does.
let table = null;
export function turnsFrom() {
  if (table) return table;
  let t = Array(GOAL + 1).fill(6);
  t[GOAL] = 0;
  const ends = []; // for each step and roll, where a turn can finish
  for (let n = 1; n < GOAL; n++) {
    ends[n] = [];
    for (let a = 1; a <= 6; a++)
      for (let b = a; b <= 6; b++) {
        const set = new Set();
        for (const [x, y] of [[a, b], [b, a]])
          for (const w of ways(n, x)) {
            if (w.to === GOAL) set.add(GOAL);
            else for (const v of ways(w.to, y)) set.add(v.to);
          }
        ends[n].push([a === b ? 1 : 2, [...set]]);
      }
  }
  for (let k = 0; k < 60; k++) {
    const next = [...t];
    for (let n = 1; n < GOAL; n++) {
      let s = 0;
      for (const [times, set] of ends[n]) {
        let best = Infinity;
        for (const m of set) best = Math.min(best, t[m]);
        s += times * best;
      }
      next[n] = 1 + s / 36;
    }
    t = next;
  }
  return (table = t);
}
export const LEVELS = [0.35, 0.55, 0.72, 0.86, 0.96, 1]; // how often it thinks, from level 0 to 5
export const LEVEL = 1;
export function owlMove(race, level = LEVEL, random = Math.random) {
  const options = race.options();
  if (!options.length) return null;
  const win = options.find((o) => o.to === GOAL);
  if (random() > LEVELS[Math.max(0, Math.min(LEVELS.length - 1, level))]) {
    const up = options.filter((o) => o.to > race.at[race.now]);
    const list = up.length ? up : options;
    return list[Math.floor(random() * list.length)].to;
  }
  if (win) return GOAL;
  const t = turnsFrom(),
    worth = (n) => t[n] - (race.lit.has(n) ? 0.9 : 0);
  // knocking somebody down is worth what it costs them, shared among everyone else
  const bump = (n) => (isPrime(n) ? 0 : race.at.reduce((s, m, i) => s + (i !== race.now && m === n && n !== START ? (t[Math.max(START, n - 10)] - t[n] + 0.2) / race.at.length : 0), 0));
  let best = Infinity,
    pick = null;
  for (const o of options) {
    const other = race.dice.find((d, i) => d && i !== o.i);
    let v = -bump(o.to);
    v += other ? Math.min(...ways(o.to, other).map((w) => (w.to === GOAL ? 0 : worth(w.to) - bump(w.to)))) : worth(o.to);
    if (v < best - 1e-9) [best, pick] = [v, o.to];
  }
  return pick;
}
