// Nim. No screen here, so it can be tested in Node.
//
// The rules, from NRICH (the University of Cambridge's school mathematics site): stones in any number of rows, as
// many as you like in each. On your turn take as many as you want, at least one, all from one row. NRICH gives both
// endings: in one, whoever takes the last stone wins; in the other, whoever takes it loses. The first is where we
// start, and either can be chosen before the first turn.
export const LAYOUTS = [[3, 4, 5], [1, 3, 5, 7], [4, 5, 6, 7]];
export const MOST = 7;

export class Nim {
  constructor({ first = 0, rows = LAYOUTS[0], lastWins = true } = {}) {
    Object.assign(this, { now: first, rows: rows.map((n) => Array.from({ length: MOST }, (_, i) => i < n)), lastWins, moves: 0, over: false, winner: null });
  }
  get counts() {
    return this.rows.map((r) => r.filter(Boolean).length);
  }
  get left() {
    return this.counts.reduce((a, b) => a + b, 0);
  }
  // before the first turn a row can be made longer or shorter
  set(row, n) {
    if (this.moves || n < 1 || n > MOST) return false;
    this.rows[row] = this.rows[row].map((_, i) => i < n);
    return true;
  }
  // take these ones (places along the row)
  take(row, places) {
    const list = [...new Set(places)];
    if (this.over || !list.length || !this.rows[row] || list.some((i) => !this.rows[row][i])) return null;
    const by = this.now;
    list.forEach((i) => (this.rows[row][i] = false));
    this.moves++;
    this.now = 1 - by;
    if (!this.left) (this.over = true), (this.winner = this.lastWins ? by : 1 - by);
    return { by, row, n: list.length };
  }
}
