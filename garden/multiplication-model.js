// Math Things. — Multiplication Machine model (pure arithmetic, no Three.js).
//
// a (1–999) × b (1–99), worked the way it is written on paper, one partial product per digit of b.
// The open area model has one cell for each nonzero digit of a beside each nonzero digit of b.
// A cell's place is the sum of its two places (tens × hundreds make thousands), and it gives
// digit × digit pieces of that place, raw: 5 tens × 2 hundreds is 10 thousands, not 1 ten-thousand.
//
//   ROWS  (ones of b first, then tens; within a row, a's ones first)
//     cell    tap the cell → its pieces fall into the work bin of its place
//     puck    ten or more in a bin → the puck fuses ten into one piece of the next place
//     then, by itself: what is left in the bin settles onto that row's shelf and is written,
//     and what was carried into the next bin is written small above that digit of a
//     zero    a row that multiplies by tens starts with its 0: the empty ones bin is tapped first
//   SUM   (two rows only) tap each place, ones first: the carry, both shelves → the answer;
//         ten or more → the puck fuses ten, which rides up to the next place's bin
//
// The view replays the events this returns. Everything else is plain counts.

export const MAX_A = 999;
export const MAX_B = 99;
export const digit = (n, p) => Math.floor(n / 10 ** p) % 10;
export const len = (n) => String(n).length;
const PLACES = 6;

export function createProblem(a, b) {
  if (!(Number.isInteger(a) && a >= 1 && a <= MAX_A)) throw new RangeError('a: ' + a);
  if (!(Number.isInteger(b) && b >= 1 && b <= MAX_B)) throw new RangeError('b: ' + b);
  const Ta = len(a) - 1,
    Tb = len(b) - 1;
  const z = () => Array(PLACES).fill(0);
  const n = () => Array(PLACES).fill(null);
  const S = {
    a,
    b,
    Ta,
    Tb,
    da: [0, 1, 2].map((p) => digit(a, p)),
    db: [0, 1].map((p) => digit(b, p)),
    L: len(a * b),
    W: z(), // work bins
    P: [z(), z()], // the two partial-product shelves
    A: z(), // the answer, under the line (sum phase)
    cells: [
      [false, false, false],
      [false, false, false],
    ],
    rec: {
      carry: [n(), n()], // small digits above a, by row: carry[r][j] sits over a's digit j
      spent: false, // row 1's carries are used up once row 2 starts
      rows: [n(), n()], // partial products, digit by place
      sumCarry: n(),
      sum: n(),
    },
    phase: 'rows',
    row: 0,
    col: -1,
    zero: [false, false],
    k: 0,
    combined: n().map(() => false),
    due: null,
  };
  advance(S, []);
  return S;
}

// Which board cells exist: a nonzero digit of a beside a nonzero digit of b.
export function cells(S) {
  const out = [];
  for (let r = 0; r <= S.Tb; r++)
    if (S.db[r] > 0) for (let j = 0; j <= S.Ta; j++) if (S.da[j] > 0) out.push({ r, j, q: j + r, n: S.da[j] * S.db[r] });
  return out;
}
export const cellValue = (S, r, j) => S.da[j] * S.db[r] * 10 ** (j + r);
export const partial = (S, r) => S.a * S.db[r] * 10 ** r;
// A row that is there at all: the ones row always, the tens row when b has two digits.
export const rows = (S) => (S.Tb === 1 ? [0, 1] : [0]);

// Run everything that needs no tap, until the next tap is due. Pushes events for the view.
function advance(S, ev) {
  for (let guard = 0; guard < 200; guard++) {
    if (S.phase === 'rows') {
      const r = S.row;
      if (S.col === -1) {
        if (r === 1 && !S.rec.spent) {
          S.rec.spent = true;
          ev.push({ type: 'spent' });
        }
        // Row 2 multiplies by tens, so its ones place is 0 before anything is made.
        // A row whose digit of b is 0 is just 0.
        if ((r === 1 || S.db[r] === 0) && !S.zero[r]) {
          S.due = { act: 'lane', q: 0, why: 'zero', r };
          return ev;
        }
        if (S.db[r] === 0) {
          nextRow(S, ev);
          continue;
        }
        S.col = 0;
        continue;
      }
      const j = S.col,
        q = j + r;
      if (j <= S.Ta) {
        if (S.da[j] > 0 && !S.cells[r][j]) {
          S.due = { act: 'cell', r, j, q };
          return ev;
        }
        if (S.W[q] >= 10) {
          S.due = { act: 'puck', q, band: 'w' };
          return ev;
        }
        settle(S, r, q, ev);
        if (j < S.Ta && S.W[q + 1] > 0) {
          S.rec.carry[r][j + 1] = S.W[q + 1];
          ev.push({ type: 'carry', r, j: j + 1, q: q + 1, n: S.W[q + 1] });
        }
        S.col++;
        continue;
      }
      // after a's last digit: what was carried out of it is the row's leading digit
      if (S.W[q] > 0) settle(S, r, q, ev);
      nextRow(S, ev);
      continue;
    }
    if (S.phase === 'sum') {
      const k = S.k;
      if (k >= S.L) {
        S.phase = 'done';
        continue;
      }
      if (!S.combined[k]) {
        S.due = { act: 'lane', q: k, why: 'sum' };
        return ev;
      }
      if (S.A[k] >= 10) {
        S.due = { act: 'puck', q: k, band: 'a' };
        return ev;
      }
      S.rec.sum[k] = S.A[k];
      ev.push({ type: 'sum', q: k, n: S.A[k] });
      S.k++;
      continue;
    }
    S.due = { act: 'done' };
    ev.push({ type: 'done', answer: S.a * S.b });
    return ev;
  }
  throw new Error('multiplication model did not settle');
}
function settle(S, r, q, ev) {
  const n = S.W[q];
  S.P[r][q] = n;
  S.W[q] = 0;
  S.rec.rows[r][q] = n;
  ev.push({ type: 'settle', r, q, n });
}
function nextRow(S, ev) {
  if (S.row < S.Tb) {
    S.row++;
    S.col = -1;
    return;
  }
  if (S.Tb === 1) {
    S.phase = 'sum';
    S.k = 0;
    ev.push({ type: 'sumStart' });
  } else S.phase = 'done';
}

// The student's move. Returns the events (empty with ok false when the move is refused).
export function act(S, move) {
  const d = S.due;
  if (!d || d.act === 'done') return { ok: false, why: 'done', events: [] };
  const ev = [];
  if (move.act === 'cell') {
    if (d.act !== 'cell' || move.r !== d.r || move.j !== d.j) return { ok: false, why: 'not-now', events: [] };
    const n = S.da[d.j] * S.db[d.r];
    S.cells[d.r][d.j] = true;
    S.W[d.q] += n;
    ev.push({ type: 'harvest', r: d.r, j: d.j, q: d.q, n, value: cellValue(S, d.r, d.j) });
    if (S.W[d.q] >= 10) ev.push({ type: 'tooMany', band: 'w', q: d.q, n: S.W[d.q] });
  } else if (move.act === 'puck') {
    if (d.act !== 'puck' || move.q !== d.q) return { ok: false, why: 'not-now', events: [] };
    const bin = d.band === 'w' ? S.W : S.A;
    bin[d.q] -= 10;
    S.W[d.q + 1] += 1; // the new piece rides to the next place's bin
    ev.push({ type: 'fuse', band: d.band, q: d.q });
    if (d.band === 'a') {
      S.rec.sumCarry[d.q + 1] = 1;
      ev.push({ type: 'sumCarry', q: d.q + 1 });
    }
    if (bin[d.q] >= 10) ev.push({ type: 'tooMany', band: d.band, q: d.q, n: bin[d.q] });
  } else if (move.act === 'lane') {
    if (d.act !== 'lane' || move.q !== d.q) return { ok: false, why: 'not-now', events: [] };
    if (d.why === 'zero') {
      S.zero[d.r] = true;
      S.rec.rows[d.r][0] = 0;
      ev.push({ type: 'zero', r: d.r });
    } else {
      const k = d.q;
      S.A[k] += S.W[k] + S.P[0][k] + S.P[1][k];
      ev.push({ type: 'combine', q: k, carry: S.W[k], p: [S.P[0][k], S.P[1][k]], n: S.A[k] });
      S.W[k] = S.P[0][k] = S.P[1][k] = 0;
      S.combined[k] = true;
      if (S.A[k] >= 10) ev.push({ type: 'tooMany', band: 'a', q: k, n: S.A[k] });
    }
  } else return { ok: false, why: 'unknown', events: [] };
  advance(S, ev);
  return { ok: true, events: ev };
}

export const clone = (S) => JSON.parse(JSON.stringify(S));

// The digits written so far, as strings (blank where nothing is written yet).
export function written(S) {
  const str = (arr) => {
    let s = '';
    for (let p = PLACES - 1; p >= 0; p--) if (arr[p] !== null) s += arr[p];
    return s;
  };
  return {
    rows: S.rec.rows.map(str),
    carry: S.rec.carry.map((c) => c.slice()),
    sumCarry: S.rec.sumCarry.slice(),
    answer: S.Tb === 1 ? str(S.rec.sum) : str(S.rec.rows[0]),
  };
}

// Work the whole problem by always making the due move. Used to plan the room for the
// largest moment of a problem, and by the tests.
export function solve(a, b, each) {
  const S = createProblem(a, b);
  each?.(S, null);
  for (let i = 0; i < 400 && S.due.act !== 'done'; i++) {
    const r = act(S, S.due);
    if (!r.ok) throw new Error('due move refused');
    each?.(S, r);
  }
  return S;
}

// The most each bin, shelf and answer place ever holds, for laying the room out once.
export function plan(a, b) {
  const most = { W: Array(PLACES).fill(0), P: [Array(PLACES).fill(0), Array(PLACES).fill(0)], A: Array(PLACES).fill(0) };
  solve(a, b, (S) => {
    for (let p = 0; p < PLACES; p++) {
      most.W[p] = Math.max(most.W[p], S.W[p]);
      most.P[0][p] = Math.max(most.P[0][p], S.P[0][p]);
      most.P[1][p] = Math.max(most.P[1][p], S.P[1][p]);
      most.A[p] = Math.max(most.A[p], S.A[p]);
    }
  });
  return most;
}

// ── WHERE PIECES LIE (the room's layout, kept here so it can be checked without a browser) ──
// Each piece's footprint in X (it hangs down Y from its top-left corner, and stands up Z)
export const PW = [1, 1, 1, 10, 10];
export const PH = [1, 10, 10, 10, 10];
// Lay n pieces of place q out from a band's top-left corner. Ten of a place line up into a deck the shape
// of the next place: ones in a column (a rod), rods side by side (a flat's face), standing flats side by side
// (a cube), thousand cubes stacked up (the ten-thousand's tower). Decks wrap after `across` of them.
export function slot(q, k, across = 99) {
  if (q === 4) return [(k % across) * 11.5, -Math.floor(k / across) * 11.5, 0];
  const d = Math.floor(k / 10),
    i = k % 10;
  if (q === 0) return [d * 1.6, -i, 0];
  const dx = (d % across) * 11.5,
    dy = -Math.floor(d / across) * 11.5;
  if (q === 3) return [dx, dy, i * 10];
  return [dx + i, dy, 0];
}
export function extent(q, n, across = 99) {
  let w = 0,
    h = 0,
    z = 0;
  for (let k = 0; k < n; k++) {
    const [x, y, zz] = slot(q, k, across);
    w = Math.max(w, x + PW[q]);
    h = Math.max(h, -y + PH[q]);
    z = Math.max(z, zz + (q === 4 ? 100 : q >= 2 ? 10 : 1));
  }
  return { w, h, z };
}
export const BIN_ACROSS = [99, 3, 3, 3, 3];
