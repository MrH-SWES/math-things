// The Sync Equivalents behavior from Fraction Lab, using integer arithmetic.
export const DEFAULT_DENOMINATORS = [1];
// The first six are always on offer; the rest wait behind an arrow.
export const QUICK_DENOMINATORS = [2, 3, 4, 5, 6, 8, 9, 10, 12, 16, 20, 100];
export const FIRST_DENOMINATORS = 6;
export const MAX_DENOMINATOR = 100;
export const MAX_BARS = MAX_DENOMINATOR;
export function projection(n, d, target) {
  const scaled = n * target;
  return { n: Math.floor((2 * scaled + d) / (2 * d)), exact: scaled % d === 0 };
}
// The pieces a bar shows for the amount on the line. A bar whose cuts can't land on it shows none: half of
// a bar is not 3/4, and neither is a whole one. The line crosses its piece instead (Will's app audit, Dec 22).
const matched = (ratio, target) => {
  const p = projection(ratio.n, ratio.d, target);
  return p.exact ? p.n : 0;
};
export function newFractionBars(initial = DEFAULT_DENOMINATORS) {
  let rows = [];
  let selected = null;
  let ratio = null;
  let linked = true;
  function add(d) {
    if (!Number.isInteger(d) || d < 1 || d > MAX_DENOMINATOR || rows.length >= MAX_BARS) return false;
    if (!rows.some(row => row.d === d)) rows.push({ d, n: d === 1 ? 1 : ratio && linked ? matched(ratio, d) : 0 });
    rows.sort((a, b) => a.d - b.d);
    selected = d;
    return true;
  }
  function remove(d) {
    const next = rows.filter(row => row.d !== d);
    if (next.length === rows.length) return false;
    rows = next;
    if (selected === d) selected = rows[0]?.d ?? null;
    return true;
  }
  function reset(denominators = [1]) {
    rows = [];
    ratio = null;
    selected = null;
    for (const d of denominators) add(d);
    selected = rows[0]?.d ?? null;
  }
  function choose(d, index) {
    const row = rows.find(r => r.d === d);
    if (!row || !Number.isInteger(index) || index < 0 || index >= d) return false;
    return setFill(row, index < row.n ? index : index + 1);
  }
  function setFill(row, n) {
    row.n = n;
    selected = row.d;
    if (linked) {
      ratio = { n, d: row.d };
      // Keep the whole visible as the measuring reference.
      for (const r of rows) if (r.d !== 1 && r !== row) r.n = matched(ratio, r.d);
    }
    return true;
  }
  function addPiece() {
    const row = rows.find(r => r.d === selected);
    return !!row && row.n < row.d && setFill(row, row.n + 1);
  }
  function setLinked(on) {
    linked = !!on;
    if (!linked) ratio = null;
  }
  function view() {
    return {
      selected, linked, ratio: ratio && { ...ratio },
      rows: rows.map(row => ({ ...row, exact: row.d === 1 || !linked || !ratio || projection(ratio.n, ratio.d, row.d).exact })),
    };
  }
  reset(initial);
  return { add, addPiece, remove, reset, choose, setLinked, view, select(d) { if (rows.some(r => r.d === d)) selected = d; } };
}
