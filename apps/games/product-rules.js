// The Product Game. No screen here, so it can be tested in Node.
//
// The rules, from NCTM's Illuminations page for the game and Michigan State's Connected Math page, where it began:
// a six-by-six board of every product two numbers from 1 to 9 can make, and two markers on the numbers 1 to 9.
// The first player puts a marker on a number, and that is their whole turn. The second player puts the other marker
// on any number, the same one if they like, and takes the square where the product is. From then on a turn is moving
// one of the two markers to another number and taking the product. If it's gone already, the turn is spent for
// nothing. Four squares in a row, across, down or slanting, wins.
export const FACTORS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const BOARD = [...new Set(FACTORS.flatMap((a) => FACTORS.map((b) => a * b)))].sort((a, b) => a - b); // 36 of them
export const SIDE = 6;
const LINES = (() => {
  const all = [];
  for (let r = 0; r < SIDE; r++)
    for (let c = 0; c < SIDE; c++)
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const line = [0, 1, 2, 3].map((k) => [r + dr * k, c + dc * k]);
        if (line.every(([y, x]) => y >= 0 && x >= 0 && y < SIDE && x < SIDE)) all.push(line.map(([y, x]) => y * SIDE + x));
      }
  return all;
})();

export class Product {
  constructor({ first = 0 } = {}) {
    Object.assign(this, { now: first, marks: [null, null], cells: Array(SIDE * SIDE).fill(null), moves: 0, winner: null, four: [], over: false });
  }
  // which markers may move, and where
  can(marker, factor) {
    if (this.over || !FACTORS.includes(factor) || this.marks[marker] === factor) return false;
    return this.moves > 1 || this.marks[marker] === null;
  }
  get movable() {
    return this.over ? [] : [0, 1].filter((m) => this.moves > 1 || this.marks[m] === null);
  }
  play(marker, factor) {
    if (!this.can(marker, factor)) return null;
    const by = this.now;
    this.marks[marker] = factor;
    this.moves++;
    this.now = 1 - by;
    const [a, b] = this.marks;
    if (a === null || b === null) return { by, product: null, at: null, took: false };
    const at = BOARD.indexOf(a * b),
      took = this.cells[at] === null;
    if (took) {
      this.cells[at] = by;
      const lines = LINES.filter((l) => l.every((i) => this.cells[i] === by));
      if (lines.length) Object.assign(this, { winner: by, four: [...new Set(lines.flat())], over: true });
      else if (this.cells.every((c) => c !== null)) this.over = true;
    }
    return { by, product: a * b, at, took, won: this.winner === by };
  }
}
