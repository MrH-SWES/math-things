// Shut the box. No screen here, so it can be tested in Node.
//
// The rules, as University Games prints them in its box and Wikipedia gives them as the usual ones: nine numbers
// stand open. Roll two dice and shut any open numbers that add up to the roll, all of it and no more. Keep rolling
// until a roll can't be made. What is still open, added up, is your score. Everybody takes a turn, and the lowest
// score wins; shut every number and you win on the spot. Once 7, 8 and 9 are shut you may roll one die or two.
// The long game is five rounds with the scores added together (officialgamerules.org), where a shut box scores 0.
export const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
// can some of these add up to n?
export function makes(list, n) {
  if (n === 0) return true;
  return n > 0 && list.some((v, i) => makes(list.slice(i + 1), n - v));
}
export const sum = (list) => list.reduce((a, b) => a + b, 0);

export class Box {
  constructor({ players = 2, first = 0, rounds = 1 } = {}) {
    Object.assign(this, { players, rounds, now: first % players, turns: 0, scores: Array(players).fill(null), over: false, winner: null });
    this.open = [...NUMBERS];
    this.phase = 'roll'; // roll · shut · stuck · over
    this.roll = null;
    this.down = []; // pressed for this roll, but not adding up yet
  }
  get mayUseOne() {
    return !this.over && this.phase === 'roll' && ![7, 8, 9].some((n) => this.open.includes(n));
  }
  rolled(dice) {
    if (this.phase !== 'roll' || (dice.length === 1 && !this.mayUseOne)) return false;
    this.roll = sum(dice);
    this.down = [];
    this.phase = makes(this.open, this.roll) ? 'shut' : 'stuck';
    return true;
  }
  get left() {
    return this.roll - sum(this.down);
  }
  // press a number, or let one up again. Not one that can't be part of the roll any more.
  can(n) {
    if (this.phase !== 'shut' || !this.open.includes(n)) return false;
    return this.down.includes(n) || makes(this.open.filter((o) => o !== n && !this.down.includes(o)), this.left - n);
  }
  press(n) {
    if (!this.can(n)) return null;
    if (this.down.includes(n)) return (this.down = this.down.filter((d) => d !== n)), { up: n };
    this.down.push(n);
    if (this.left) return { down: n };
    const shut = this.down;
    this.open = this.open.filter((o) => !shut.includes(o));
    this.down = [];
    this.phase = this.open.length ? 'roll' : 'stuck';
    return { down: n, shut };
  }
  // the turn is over: count what's open and pass the dice on
  end() {
    if (this.phase !== 'stuck') return null;
    const by = this.now,
      left = [...this.open];
    this.scores[by] = (this.scores[by] ?? 0) + sum(left);
    this.turns++;
    const shut = !left.length;
    if ((shut && this.rounds === 1) || this.turns === this.players * this.rounds) {
      const low = Math.min(...this.scores.filter((s) => s !== null));
      this.winner = shut && this.rounds === 1 ? [by] : this.scores.map((s, i) => (s === low ? i : -1)).filter((i) => i >= 0);
      this.phase = 'over';
      this.over = true;
    } else {
      this.now = (by + 1) % this.players;
      this.open = [...NUMBERS];
      this.phase = 'roll';
      this.roll = null;
    }
    return { by, left, score: sum(left), shut };
  }
  get round() {
    return Math.min(this.rounds, Math.floor(this.turns / this.players) + 1);
  }
}
