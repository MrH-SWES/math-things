// The Sync Equivalents behavior from Fraction Lab, using integer arithmetic.
export const DEFAULT_DENOMINATORS = [1];
export const QUICK_DENOMINATORS = [2, 3, 4, 5, 6, 8, 9, 10, 12, 16, 20, 100];
export const MAX_DENOMINATOR = 100;
export const MAX_BARS = MAX_DENOMINATOR;
export function projection(n, d, target) {
  const scaled = n * target;
  return { n: Math.floor((2 * scaled + d) / (2 * d)), exact: scaled % d === 0 };
}
export function newFractionBars(initial = DEFAULT_DENOMINATORS) {
  let rows = [];
  let selected = null;
  let ratio = null;
  let linked = true;
  function add(d) {
    if (!Number.isInteger(d) || d < 1 || d > MAX_DENOMINATOR || rows.length >= MAX_BARS) return false;
    if (!rows.some(row => row.d === d)) rows.push({ d, n: ratio && linked ? projection(ratio.n, ratio.d, d).n : 0 });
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
    row.n = index < row.n ? index : index + 1;
    selected = d;
    if (linked) {
      ratio = { n: row.n, d };
      for (const r of rows) r.n = projection(ratio.n, d, r.d).n;
    }
    return true;
  }
  function setLinked(on) {
    linked = !!on;
    if (!linked) ratio = null;
  }
  function view() {
    return {
      selected, linked, ratio: ratio && { ...ratio },
      rows: rows.map(row => ({ ...row, exact: !linked || !ratio || projection(ratio.n, ratio.d, row.d).exact })),
    };
  }
  reset(initial);
  return { add, remove, reset, choose, setLinked, view, select(d) { if (rows.some(r => r.d === d)) selected = d; } };
}
