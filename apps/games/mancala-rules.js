// Mancala, the way most American children learn it. No screen here, so it can be tested in Node.
//
// There are hundreds of mancala games. This is the one on the sheet Washington State's school office hands out, on
// the Smithsonian's and in the boxed sets sold here (its proper name is Kalah): six pits a side, four stones in
// each, and a store at each end, yours on your right.
//   · Pick up everything in one of your pits and drop one in each pit after it, counterclockwise, your own store
//     too, but never the other player's.
//   · Last stone in your store: go again.
//   · Last stone in an empty pit on your side: it, and whatever is straight across, goes in your store.
//     (The sheets don't say what happens when there is nothing across. Here the stone just stays, as in Kalah.)
//   · When one side is empty the game is over, and what's left goes to whoever's side it is on. Most stones wins.
//
// Pits 0 to 5 are the first player's, left to right as they see them, and 6 is their store; 7 to 12 and 13 are the
// other player's, going on round.
export const PITS = 6;
export const STORE = [6, 13];
export const across = (i) => 12 - i;
export const owner = (i) => (i < 7 ? 0 : 1);

export class Mancala {
  constructor({ first = 0, stones = 4 } = {}) {
    this.cells = Array(14).fill(stones);
    this.cells[6] = this.cells[13] = 0;
    Object.assign(this, { now: first, moves: 0, over: false, winner: null });
  }
  can(i) {
    return !this.over && i !== STORE[owner(i)] && owner(i) === this.now && this.cells[i] > 0;
  }
  get open() {
    return this.cells.map((_, i) => i).filter((i) => this.can(i));
  }
  // what happened, in order, so it can be shown one stone at a time
  play(from) {
    if (!this.can(from)) return null;
    const by = this.now,
      c = this.cells,
      n = c[from],
      path = [];
    c[from] = 0;
    for (let i = from, k = 0; k < n; ) {
      i = (i + 1) % 14;
      if (i === STORE[1 - by]) continue;
      c[i]++;
      path.push(i);
      k++;
    }
    const last = path.at(-1),
      again = last === STORE[by];
    let took = null;
    if (!again && owner(last) === by && c[last] === 1 && c[across(last)] > 0) {
      took = { pit: last, across: across(last), n: 1 + c[across(last)] };
      c[STORE[by]] += took.n;
      c[last] = c[across(last)] = 0;
    }
    this.moves++;
    if (!again) this.now = 1 - by;
    const empty = [0, 1].map((p) => c.every((v, i) => i === STORE[p] || owner(i) !== p || !v));
    let swept = null;
    if (empty[0] || empty[1]) {
      swept = [];
      c.forEach((v, i) => {
        if (i === STORE[owner(i)] || !v) return;
        swept.push({ pit: i, n: v });
        c[STORE[owner(i)]] += v;
        c[i] = 0;
      });
      this.over = true;
      this.winner = c[6] === c[13] ? null : c[6] > c[13] ? 0 : 1;
    }
    return { by, from, path, again: again && !this.over, took, swept };
  }
}
