// Go on a small board. No screen here, so it can be tested in Node.
//
// The rules, from the American Go Association's own handouts for beginners ("Capture Go" for kids, and its page on
// the capture game as a way to teach): stones go on the crossings, one a turn, and never move. Stones of a color
// that touch along a line are one group, and a group with no empty crossing beside it is taken off. To begin with,
// whoever takes a stone first wins; then the first to five; then the whole game.
// The whole game: pass when there's nothing left worth playing, and two passes end it. Everything standing counts as
// alive, so take what you mean to take before you pass; your score is your stones and the empty crossings only you
// reach. Nobody may bring back a whole board that has been before (ko), or leave their own stones with no breath.
// Nobody is given points for going second: the players take turns at starting.
export const SIZE = 9;
export const GOALS = [1, 5, null]; // how many to take; null is the whole game

export class Go {
  constructor({ first = 0, goal = 1, size = SIZE } = {}) {
    Object.assign(this, { size, goal, now: first, cells: Array(size * size).fill(null), taken: [0, 0], moves: 0, passes: 0, winner: null, over: false });
    this.seen = new Set([this.key()]);
  }
  key(cells = this.cells) {
    return cells.map((c) => c ?? '.').join('');
  }
  beside(at) {
    const { size } = this,
      x = at % size,
      y = (at - x) / size;
    return [x > 0 && [at - 1], x < size - 1 && [at + 1], y > 0 && [at - size], y < size - 1 && [at + size]].filter(Boolean).flat();
  }
  group(at, cells = this.cells) {
    const who = cells[at],
      stones = [at],
      open = new Set(),
      been = new Set(stones);
    for (const s of stones)
      for (const n of this.beside(s)) {
        if (cells[n] === null) open.add(n);
        else if (cells[n] === who && !been.has(n)) been.add(n), stones.push(n);
      }
    return { who, stones, open };
  }
  // what a stone here would do: the board after it, and what it takes. Or why it can't go here.
  look(at, who = this.now) {
    if (this.over || this.cells[at] !== null) return { no: 'full' };
    const cells = [...this.cells];
    cells[at] = who;
    const taken = new Set();
    for (const n of this.beside(at)) if (cells[n] === 1 - who && !taken.has(n)) { const g = this.group(n, cells); if (!g.open.size) g.stones.forEach((s) => taken.add(s)); }
    for (const s of taken) cells[s] = null;
    if (!this.group(at, cells).open.size) return { no: 'breath' };
    if (this.seen.has(this.key(cells))) return { no: 'before' };
    return { cells, taken: [...taken] };
  }
  get open() {
    return this.cells.map((_, i) => i).filter((i) => !this.look(i).no);
  }
  play(at) {
    const { no, cells, taken } = this.look(at);
    if (no) return null;
    const by = this.now;
    this.cells = cells;
    this.seen.add(this.key());
    this.taken[by] += taken.length;
    this.moves++;
    this.passes = 0;
    if (this.goal && this.taken[by] >= this.goal) this.end(by);
    else this.now = 1 - by;
    // with stones to take there's no passing, so somebody with nowhere left to go has lost
    if (!this.over && this.goal && !this.open.length) this.end(1 - this.now);
    return { at, by, taken };
  }
  pass() {
    if (this.over || this.goal) return false;
    this.now = 1 - this.now;
    this.moves++;
    if (++this.passes < 2) return true;
    const [a, b] = this.score().points;
    this.end(a === b ? null : a > b ? 0 : 1);
    return true;
  }
  end(who) {
    this.winner = who;
    this.over = true;
  }
  // groups with one breath left
  get danger() {
    const out = new Set(),
      been = new Set();
    this.cells.forEach((c, i) => {
      if (c === null || been.has(i)) return;
      const g = this.group(i);
      g.stones.forEach((s) => (been.add(s), g.open.size === 1 && out.add(s)));
    });
    return [...out];
  }
  score() {
    const whose = this.cells.map((c) => c),
      been = new Set();
    this.cells.forEach((c, i) => {
      if (c !== null || been.has(i)) return;
      const area = [i],
        edge = new Set();
      been.add(i);
      for (const s of area)
        for (const n of this.beside(s)) {
          if (this.cells[n] !== null) edge.add(this.cells[n]);
          else if (!been.has(n)) been.add(n), area.push(n);
        }
      if (edge.size === 1) area.forEach((s) => (whose[s] = [...edge][0]));
    });
    return { whose, points: [0, 1].map((p) => whose.filter((w) => w === p).length) };
  }
}
