// Four in a Row: seven columns, six high. No drawing here.
export const COLS = 7,
  ROWS = 6;
export const cell = (col, row) => row * COLS + col;
// every way to make four: 69 of them
export const LINES = [];
for (let r = 0; r < ROWS; r++)
  for (let c = 0; c < COLS; c++)
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
      const end = [c + dc * 3, r + dr * 3];
      if (end[0] >= 0 && end[0] < COLS && end[1] < ROWS) LINES.push([0, 1, 2, 3].map((k) => cell(c + dc * k, r + dr * k)));
    }
const THROUGH = [...Array(COLS * ROWS).keys()].map((i) => LINES.flatMap((l, n) => (l.includes(i) ? [n] : [])));

export class Four {
  constructor({ first = 0 } = {}) {
    this.first = this.now = first;
    this.cells = Array(COLS * ROWS).fill(null);
    this.moves = [];
    this.winner = null;
    this.four = []; // the cells that won, from left to right (more than four if two lines meet)
  }
  height(col) {
    let r = 0;
    while (r < ROWS && this.cells[cell(col, r)] !== null) r++;
    return r;
  }
  get open() {
    return this.over ? [] : [...Array(COLS).keys()].filter((c) => this.height(c) < ROWS);
  }
  get over() {
    return this.winner !== null || this.moves.length === COLS * ROWS;
  }
  // Drop one in a column. Answers where it landed, or null if it can't go there.
  drop(col) {
    if (this.over || !(col >= 0 && col < COLS)) return null;
    const row = this.height(col);
    if (row >= ROWS) return null;
    const at = cell(col, row),
      by = this.now;
    this.cells[at] = by;
    this.moves.push(at);
    const won = THROUGH[at].filter((n) => LINES[n].every((i) => this.cells[i] === by));
    if (won.length) {
      this.winner = by;
      this.four = [...new Set(won.flatMap((n) => LINES[n]))].sort((a, b) => (a % COLS) - (b % COLS) || a - b);
    } else this.now = 1 - by;
    return { col, row, at, by, won: won.length > 0 };
  }
}
