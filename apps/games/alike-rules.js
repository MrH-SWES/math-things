// Four Alike. No screen here, so it can be tested in Node.
//
// It plays by the rules Gigamic prints for its game Quarto; the name, the board and the pieces are ours. Sixteen
// pieces, no two the same, because each has one of two answers to four questions: white or wood, round or square,
// tall or short, a black ball on top or none.
//   · You don't choose the piece you place. The other player picks it and hands it to you; you put it on any empty
//     square, then pick the next one for them.
//   · Four in a row that share something, across, down or slanting, is a win for whoever sees it and says so, no
//     matter who placed the others. You say so after you place, before you hand over a piece.
//   · Miss it, and the other player may say so the moment you've handed them a piece. If neither of you does, that
//     row no longer counts.
//   · All sixteen down and nobody has said so: nobody wins.
//   · The advanced game also counts four in a square.
export const TRAITS = [['white', 'wood'], ['square', 'round'], ['short', 'tall'], ['plain', 'with a ball']];
export const trait = (piece, t) => (piece >> t) & 1;
export const describe = (p) => `${TRAITS[2][trait(p, 2)]}, ${TRAITS[1][trait(p, 1)]}, ${TRAITS[0][trait(p, 0)]}, ${TRAITS[3][trait(p, 3)]}`;
const at = (r, c) => r * 4 + c,
  K = [0, 1, 2, 3];
export const LINES = [...K.map((r) => K.map((c) => at(r, c))), ...K.map((c) => K.map((r) => at(r, c))), K.map((k) => at(k, k)), K.map((k) => at(k, 3 - k))];
export const SQUARES = [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => [at(r, c), at(r, c + 1), at(r + 1, c), at(r + 1, c + 1)]));
// what these four pieces have in common: [trait, answer], or none
export const common = (four) => (four.some((p) => p === null) ? [] : K.filter((t) => four.every((p) => trait(p, t) === trait(four[0], t))).map((t) => [t, trait(four[0], t)]));

export class Alike {
  // the one who starts hands over the first piece
  constructor({ first = 0, squares = false } = {}) {
    Object.assign(this, { now: first, squares, cells: Array(16).fill(null), stock: [...Array(16).keys()], hand: null, last: null, phase: 'give', winner: null, found: null, over: false });
  }
  give(p) {
    if (this.phase !== 'give' || !this.stock.includes(p)) return false;
    this.stock = this.stock.filter((s) => s !== p);
    this.hand = p;
    this.now = 1 - this.now;
    this.phase = 'place';
    return true;
  }
  place(cell) {
    if (this.phase !== 'place' || this.cells[cell] !== null) return false;
    this.cells[cell] = this.hand;
    this.hand = null;
    this.last = cell; // only rows this one finished can still be called
    this.phase = 'give';
    // the last piece is down, and there is nothing in it to see
    if (!this.stock.length && !this.rows.length) (this.phase = 'over'), (this.over = true);
    return true;
  }
  // every row of four that may be called just now, and why
  get rows() {
    if (this.last === null) return [];
    return [...LINES, ...(this.squares ? SQUARES : [])].filter((l) => l.includes(this.last)).map((cells) => ({ cells, why: common(cells.map((c) => this.cells[c])) })).filter((r) => r.why.length);
  }
  // "Four alike!", said by whoever's move it is
  call() {
    if (this.over) return null;
    const rows = this.rows;
    if (!rows.length) return null;
    Object.assign(this, { winner: this.now, found: rows, phase: 'over', over: true });
    return rows;
  }
}
