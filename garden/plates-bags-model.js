// Pure model for Plates & Bags (no DOM, no Three.js), so Node can test the math.
// Sharing: the number of plates (groups) is fixed; counters are dealt out and
// the number on each plate is the answer. Measuring: the size of a bag (its
// wells) is fixed; counters fill bags and the number of full bags is the answer.
export const LIMITS = { total: [1, 36], groups: [2, 6], size: [2, 9], bags: 18 };

export const clampTo = (v, [lo, hi]) => Math.max(lo, Math.min(hi, Math.round(Number(v) || lo)));

export function fresh(mode = 'share', total = 12, n = 3) {
  const s = { mode, total: clampTo(total, LIMITS.total), n: 0, holders: [] };
  s.n = clampTo(n, mode === 'share' ? LIMITS.groups : LIMITS.size);
  return rebuild(s);
}

// Number of containers: plates in sharing; enough bags to hold the whole
// collection in measuring (never fewer than one, never more than LIMITS.bags).
export function containerCount(s) {
  return s.mode === 'share' ? s.n : Math.max(1, Math.min(LIMITS.bags, Math.ceil(s.total / s.n)));
}

export function capacity(s) {
  return s.mode === 'share' ? Infinity : s.n;
}

// holders[i] = counters resting in container i; the tray holds the rest.
export function rebuild(s) {
  s.holders = Array.from({ length: containerCount(s) }, () => 0);
  return s;
}

export const trayCount = (s) => s.total - s.holders.reduce((a, b) => a + b, 0);

export function canPut(s, i, from = -1) {
  if (i < 0 || i >= s.holders.length || i === from) return false;
  return s.holders[i] < capacity(s);
}

// Move one counter between the tray (-1) and a container.
export function move(s, from, to) {
  if (from === to) return false;
  if (from >= 0 && s.holders[from] <= 0) return false;
  if (from < 0 && trayCount(s) <= 0) return false;
  if (to >= 0 && !canPut(s, to, from)) return false;
  if (from >= 0) s.holders[from]--;
  if (to >= 0) s.holders[to]++;
  return true;
}

// What the record can truthfully say right now, from the pieces alone.
export function summary(s) {
  const tray = trayCount(s);
  const h = s.holders;
  if (s.mode === 'share') {
    const q = Math.min(...h);
    const even = h.every((c) => c === q);
    const done = even && tray < s.n && q > 0;
    return { done, groups: s.n, each: even ? q : null, remainder: tray, text: done ? `${s.total} ÷ ${s.n} = ${q}${tray ? ' r ' + tray : ''}` : `${s.total} ÷ ${s.n} = ?` };
  }
  const full = h.filter((c) => c === s.n).length;
  const partial = h.reduce((a, c) => a + (c < s.n ? c : 0), 0);
  const remainder = tray + partial;
  const done = tray < s.n && partial === 0 && full > 0 && tray === s.total - full * s.n;
  return { done, groups: full, each: s.n, remainder, text: done ? `${s.total} ÷ ${s.n} = ${full}${remainder ? ' r ' + remainder : ''}` : `${s.total} ÷ ${s.n} = ?` };
}

// Dealing one at a time, as a child would: next plate with the fewest.
export function dealOne(s) {
  if (s.mode !== 'share' || trayCount(s) <= 0) return false;
  let to = 0;
  s.holders.forEach((c, i) => {
    if (c < s.holders[to]) to = i;
  });
  return move(s, -1, to);
}

// Filling the first bag that still has a free well.
export function fillOne(s) {
  if (s.mode !== 'measure' || trayCount(s) <= 0) return false;
  const to = s.holders.findIndex((c) => c < s.n);
  return to >= 0 && move(s, -1, to);
}
