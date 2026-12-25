// Four in a Row: seven columns, six high, and the owl. No drawing here.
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

// ── THE OWL ── It looks a few drops ahead, and now and then it doesn't look. How far, and how often it nods off,
// is its level from 0 to 5. The game moves it one up when the child wins and one down when the owl does, so
// a child wins about as often as they should without anybody choosing "easy".
export const LEVELS = [
  { look: 1, awake: 0.55 },
  { look: 2, awake: 0.75 },
  { look: 3, awake: 0.87 },
  { look: 4, awake: 0.95 },
  { look: 5, awake: 1 },
  { look: 7, awake: 1 },
];
export const START = 1;
const VALUE = [0, 1, 5, 22, 0],
  WIN = 1e6;
export function owlColumn(game, level = START, random = Math.random) {
  const { look, awake } = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, level))];
  const open = game.open;
  if (!open.length) return null;
  const middle = (c) => 3 - Math.abs(3 - c);
  if (random() > awake) {
    // not looking: anywhere, the middle a little more often
    const list = open.flatMap((c) => Array(1 + middle(c)).fill(c));
    return list[Math.floor(random() * list.length)];
  }
  const me = game.now,
    cells = [...game.cells],
    high = [...Array(COLS).keys()].map((c) => game.height(c)),
    mine = LINES.map((l) => l.filter((i) => cells[i] === me).length),
    theirs = LINES.map((l) => l.filter((i) => cells[i] === 1 - me).length);
  const worth = (n) => (theirs[n] ? (mine[n] ? 0 : -VALUE[theirs[n]]) : VALUE[mine[n]]);
  let score = LINES.reduce((s, _, n) => s + worth(n), 0),
    left = cells.filter((v) => v === null).length;
  const order = [3, 2, 4, 1, 5, 0, 6];
  // the best that `who` can do from here, seen from the owl's side for the owl and from the child's for the child
  function best(who, deep, alpha, beta) {
    if (!left) return 0;
    if (!deep) return who === me ? score : -score;
    let top = -Infinity;
    for (const c of order) {
      if (high[c] >= ROWS) continue;
      const v = attempt(c, who, deep, alpha, beta);
      if (v > top) top = v;
      if (top > alpha) alpha = top;
      if (alpha >= beta) break;
    }
    return top;
  }
  function attempt(c, who, deep, alpha, beta) {
    const at = cell(c, high[c]),
      count = who === me ? mine : theirs,
      was = score;
    let won = false;
    for (const n of THROUGH[at]) {
      score -= worth(n);
      if (++count[n] === 4) won = true;
      score += worth(n);
    }
    high[c]++;
    left--;
    const v = won ? WIN + deep : -best(1 - who, deep - 1, -beta, -alpha);
    high[c]--;
    left++;
    for (const n of THROUGH[at]) count[n]--;
    score = was;
    return v;
  }
  let picks = [],
    top = -Infinity;
  for (const c of order) {
    if (!open.includes(c)) continue;
    const v = attempt(c, me, look, -Infinity, Infinity) + (look < 5 ? middle(c) * 0.5 : 0);
    if (v > top + 1e-9) [top, picks] = [v, [c]];
    else if (Math.abs(v - top) < 1e-9) picks.push(c);
  }
  return picks[Math.floor(random() * picks.length)];
}
