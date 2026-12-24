// Native Garden rebuild of apps/decimal-order/index.html. A floor tool:
// catalog row ['decimal-order', 'Decimal Order', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up. The board has five rows of
// fifteen one-unit columns; column c spans x = c to c + 1. The decimal point takes a column of its own,
// as on the original's cards.
//
// The teaching move (4.NF.7, 5.NBT.3b): compare and order decimals by lining up the places. Five cards
// are dealt onto the table in front of the board (hundreds down to thousandths). Drag each card into a
// row, at any column: the student lines the decimal points up and puts the rows in order. Dropping onto
// a row that is taken slides the cards below (or above) along to make room, as in the original. Ghost
// zeros fill each card on the board out to hundreds and thousandths in faint print (0.4 next to 0.400);
// a card still on the table shows only itself, so nothing prints across its neighbour. Place colours
// tint each digit. Type a decimal (up to three digits each side) to make a card of your own.
import * as THREE from 'three';
import { V3, buzz, refuse, phys, enamel, matte, mesh, box, decal, pointer, gestures, tweens, RECORD_CSS, button, glyph, FONT, CLEAR } from '../kit.js';

export const COLS = 15,
  ROWS = 5,
  MAX_CARDS = 8;
const CLASS = ['h', 't', 'o', 'dec', 'tth', 'hth', 'thth'];
// The place-value colours as ink. Gold, sky and orange are too pale to read as print on white, so those three are
// darker shades of themselves.
export const INK = { h: '#957600', t: '#4169E1', o: '#DC143C', tth: '#0082B8', hth: '#C25E00', thth: '#7B00FF', dec: '#1d1d1f' };
// The seven slots of a card, hundreds to thousandths, and which are only ghost zeros.
export function slots(val) {
  const [whole, frac = ''] = String(val).split('.');
  return [
    { v: whole.length >= 3 ? whole[whole.length - 3] : null, c: 'h', ghost: whole.length < 3 },
    { v: whole.length >= 2 ? whole[whole.length - 2] : null, c: 't', ghost: whole.length < 2 },
    { v: whole[whole.length - 1], c: 'o', ghost: false },
    { v: '.', c: 'dec', ghost: false },
    { v: frac[0] ?? null, c: 'tth', ghost: frac.length < 1 },
    { v: frac[1] ?? null, c: 'hth', ghost: frac.length < 2 },
    { v: frac[2] ?? null, c: 'thth', ghost: frac.length < 3 },
  ];
}
export const firstActive = (val) => slots(val).findIndex((s) => !s.ghost);
export const activeCols = (val) => {
  const s = slots(val);
  let last = s.length - 1;
  while (s[last].ghost) last--;
  return last - firstActive(val) + 1;
};
// The original's dealer: five different, nonzero decimals, thousandths to hundreds.
export function deal(rnd = Math.random) {
  const out = [];
  while (out.length < 5) {
    const type = Math.floor(rnd() * 4);
    let v;
    if (type === 0) v = (rnd() * 9).toFixed(3);
    else if (type === 1) v = (rnd() * 99).toFixed(2);
    else if (type === 2) v = (rnd() * 999).toFixed(1);
    else v = (rnd() * 99).toFixed(Math.floor(rnd() * 3) + 1);
    if (+v === 0 || out.some((o) => +o === +v)) continue;
    out.push(v);
  }
  return out;
}
export function readEntry(s) {
  s = String(s).trim().replace(',', '.');
  if (s.startsWith('.')) s = '0' + s;
  if (s.endsWith('.')) s = s.slice(0, -1);
  const m = s.match(/^(\d{1,3})(?:\.(\d{1,3}))?$/);
  return m ? String(parseInt(m[1], 10)) + (m[2] ? '.' + m[2] : '') : null;
}
// Put a card in row `to` of a column of five; a taken row pushes the others along toward the nearest gap.
export function insert(rows, card, to) {
  const r = rows.map((c) => (c === card ? null : c));
  if (r[to] === null) r[to] = card;
  else {
    let below = -1,
      above = -1;
    for (let i = to + 1; i < r.length; i++) if (r[i] === null) (below = i), (i = r.length);
    for (let i = to - 1; i >= 0; i--) if (r[i] === null) (above = i), (i = -1);
    if (below !== -1) {
      for (let i = below; i > to; i--) r[i] = r[i - 1];
      r[to] = card;
    } else if (above !== -1) {
      for (let i = above; i < to; i++) r[i] = r[i + 1];
      r[to] = card;
    } else return { rows: r.map((c, i) => (i === to ? card : c)), bumped: rows[to] };
  }
  return { rows: r, bumped: null };
}

const ROW = 1.25;
const CARD_D = 0.95,
  CARD_H = 0.05;
const TABLE_TOP = -ROWS * ROW - 0.3, // the table in front of the board: its back edge, and a line of cards
  LINE = 1.06;

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Cards">
${button('dealBtn', 'Deal five new cards', '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="11" height="15" rx="2" transform="rotate(-12 8.5 13.5)"/><rect x="10" y="3" width="11" height="15" rx="2" transform="rotate(10 15.5 10.5)"/></svg>')}
${button('clearBtn', 'Clear the table', CLEAR)}
</div>
<div class="tools" role="group" aria-label="Supports">
${button('zerosBtn', 'Ghost zeros', glyph('000', true), false)}
${button('colorBtn', 'Place-value colours', '<svg viewBox="0 0 16 16" aria-hidden="true" style="stroke:none"><rect x="1" y="4" width="4.4" height="8" rx="1" fill="#4169E1"/><rect x="5.8" y="4" width="4.4" height="8" rx="1" fill="#DC143C"/><rect x="10.6" y="4" width="4.4" height="8" rx="1" fill="#64D2FF"/></svg>', false)}
</div>
</div>
<div class="typer do-typer"><input id="entry" inputmode="decimal" maxlength="7" autocomplete="off" placeholder="0.0" aria-label="Type a decimal, then press Enter to make a card"></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.do-typer input { font: 800 22px ${FONT}; width: 5.5em; padding: 8px 12px; border-radius: 14px; border: 1px solid #0001; background: #fffd; text-align: center; color: #1d1d1f; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  const state = { zeros: false, color: false };
  let cards = []; // { val, row: -1 | 0..4, col, model }
  let grid = Array(ROWS).fill(null);

  // ── THE BOARD ──
  const boardMat = phys(0xf4f3f0, { roughness: 0.5, clearcoat: 0.4 });
  const rowMat = matte(0xe8e7e2, 0.7);
  const tickMat = new THREE.MeshBasicMaterial({ color: 0xa8a59c, transparent: true, opacity: 0.6 });
  const tableMat = matte(0xe5e5ea);
  const cardMat = phys(0xfdfdfb, { roughness: 0.35, clearcoat: 0.7 });
  const board = mesh(box(COLS + 0.4, ROWS * ROW + 0.3, 0.1, 0.04), boardMat, false);
  board.position.set(COLS / 2, -(ROWS * ROW) / 2, -0.05);
  group.add(board);
  for (let r = 0; r < ROWS; r++) {
    const l = mesh(box(COLS, ROW - 0.15, 0.01, 0.005), rowMat, false);
    l.position.set(COLS / 2, -(r + 0.5) * ROW, 0.005);
    group.add(l);
    for (let c = 1; c < COLS; c++) {
      const t = mesh(new THREE.BoxGeometry(0.015, 0.14, 0.003), tickMat, false);
      t.position.set(c, -(r + 1) * ROW + 0.14, 0.011);
      group.add(t);
    }
  }
  // The table is deep enough for the cards waiting on it: three lines always, a fourth if it's needed.
  const table = new THREE.Group();
  group.add(table);
  let lines = 0;
  const tableFront = () => TABLE_TOP - lines * LINE - 0.15;
  function setTable(n) {
    if (n === lines) return;
    lines = n;
    table.clear();
    const d = TABLE_TOP - tableFront();
    const m = mesh(box(COLS + 0.4, d, 0.08, 0.04), tableMat, false);
    m.position.set(COLS / 2, TABLE_TOP - d / 2, -0.04);
    table.add(m);
  }
  const pieces = new THREE.Group();
  group.add(pieces);
  const anim = tweens();

  // ── A CARD ── the active slots on white enamel; ghost zeros printed faintly beyond its ends
  // (only on the board, and only where the board has a column for them)
  function cardModel(val, col) {
    const g = new THREE.Group();
    const s = slots(val),
      f = firstActive(val),
      n = activeCols(val);
    const body = mesh(box(n - 0.06, CARD_D, CARD_H, 0.05, 2), cardMat);
    body.position.set(n / 2, 0, CARD_H / 2);
    g.add(body);
    s.forEach((slot, i) => {
      const x = i - f + 0.5;
      const inside = i >= f && i < f + n;
      if (!inside && !(state.zeros && slot.ghost && col !== null && col + i - f >= 0 && col + i - f < COLS)) return;
      if (slot.c === 'dec' && slot.ghost && !inside) return;
      const ch = slot.ghost ? (slot.c === 'dec' ? '.' : '0') : slot.v;
      const color = slot.ghost ? '#c3c3c8' : state.color ? INK[slot.c] : '#1d1d1f';
      const t = decal(ch, color, 0.8, 0.8, { weight: slot.ghost ? 600 : 800, fill: 0.78 });
      t.position.set(x, slot.c === 'dec' ? -0.12 : 0, CARD_H + (inside ? 0.002 : -0.02));
      g.add(t);
    });
    g.userData.n = n;
    return g;
  }
  function makeCard(val) {
    const c = { val, row: -1, col: 0, model: cardModel(val, null), worn: '' };
    c.model.userData.pick = { card: c };
    pieces.add(c.model);
    return c;
  }
  // Reprint any card whose colours, zeros or place have changed.
  function redress() {
    for (const c of cards) {
      const col = c.row < 0 ? null : c.col,
        wear = `${state.color} ${state.zeros && col}`;
      if (c.worn === wear) continue;
      c.worn = wear;
      const p = c.model.position.clone();
      pieces.remove(c.model);
      c.model = cardModel(c.val, col);
      c.model.userData.pick = { card: c };
      c.model.position.copy(p);
      pieces.add(c.model);
    }
    requestRender();
  }
  // Waiting cards line up on the table, each in the first line that still has room for it.
  function lay(animate = true) {
    redress();
    const ends = [];
    const seat = (c) => {
      if (c.row >= 0) return new V3(c.col, -(c.row + 0.5) * ROW, 0.012);
      const n = c.model.userData.n;
      let k = ends.findIndex((x) => x + n <= COLS);
      if (k < 0) k = ends.push(0.15) - 1;
      const at = new V3(ends[k], TABLE_TOP - (k + 0.5) * LINE - 0.08, 0.012);
      ends[k] += n + 0.35;
      return at;
    };
    for (const c of cards) {
      const to = seat(c);
      if (animate) anim.add(c.model, to, 220);
      else c.model.position.copy(to);
    }
    setTable(Math.max(3, ends.length));
    requestRender();
  }
  function changed(msg) {
    $('zerosBtn').setAttribute('aria-pressed', String(state.zeros));
    $('colorBtn').setAttribute('aria-pressed', String(state.color));
    if (msg) live.textContent = msg;
    requestRender();
  }

  function clearTable() {
    for (const c of cards) pieces.remove(c.model);
    cards = [];
    grid = Array(ROWS).fill(null);
  }
  function dealCards(vals = deal()) {
    clearTable();
    for (const v of vals) cards.push(makeCard(v));
    lay(false);
    changed('Five new cards: ' + vals.join(', ') + '.');
  }
  $('dealBtn').onclick = () => (dealCards(), buzz(6));
  $('clearBtn').onclick = () => (clearTable(), changed('The table is clear.'), buzz(8));
  $('zerosBtn').onclick = () => ((state.zeros = !state.zeros), redress(), changed());
  $('colorBtn').onclick = () => ((state.color = !state.color), redress(), changed());
  const entry = $('entry');
  const fromEntry = () => {
    const v = readEntry(entry.value);
    if (!String(entry.value).trim()) return;
    if (!v || cards.length >= MAX_CARDS) return refuse(ctx, entry);
    cards.push(makeCard(v));
    entry.value = '';
    lay();
    changed(v + ' is on the table.');
  };
  entry.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') fromEntry();
  });
  entry.addEventListener('change', fromEntry);

  // ── POINTER ── drag a card into a row at any column, or back to the table
  const ptr = pointer(ctx);
  const grabAt = (x, y) => ptr.pick(x, y, cards.map((c) => c.model));
  function place(c, row, col) {
    const { rows, bumped } = insert(grid, c, row);
    grid = rows;
    for (const k of cards) k.row = grid.indexOf(k);
    if (bumped) bumped.row = -1;
    c.col = Math.max(0, Math.min(COLS - c.model.userData.n, col));
  }
  gestures(ctx, {
    grab: (e) => grabAt(e.clientX, e.clientY)?.userData.pick ?? null,
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: (g, e) => {
      const p = ptr.onZ(e.clientX, e.clientY, CARD_H);
      g.off = p ? g.card.model.position.clone().sub(p).setZ(0) : new V3();
      g.card.model.position.z = 0.08;
    },
    move: (g, e) => {
      const p = ptr.onZ(e.clientX, e.clientY, CARD_H);
      if (p) g.card.model.position.set(p.x + g.off.x, p.y + g.off.y, 0.08);
    },
    drop: (g, e, cancelled) => {
      const c = g.card;
      const at = c.model.position;
      const row = Math.floor(-(at.y) / ROW);
      if (!cancelled && row >= 0 && row < ROWS && at.x > -0.8 && at.x < COLS + 0.3) {
        place(c, row, Math.round(at.x));
        buzz(6);
        changed(`${c.val} in row ${row + 1}.`);
      } else if (!cancelled) {
        if (c.row >= 0) grid[c.row] = null;
        c.row = -1;
        changed(`${c.val} back on the table.`);
      }
      lay();
    },
    // a tap on a waiting card puts it in the first empty row with its point in the board's middle column
    tap: (g) => {
      const c = g.card;
      if (c.row >= 0) {
        grid[c.row] = null;
        c.row = -1;
        changed(`${c.val} back on the table.`);
      } else {
        const free = grid.indexOf(null);
        if (free < 0) return refuse(ctx, c.model);
        place(c, free, 7 - (3 - firstActive(c.val)));
        changed(`${c.val} in row ${free + 1}.`);
      }
      buzz(5);
      lay();
    },
  });
  on('keydown', (e) => {
    if (e.target?.tagName === 'INPUT') return;
    if (e.key === 'd' || e.key === 'D') $('dealBtn').click();
    else if (e.key === '0') $('zerosBtn').click();
    else return;
    e.preventDefault();
  });

  dealCards();

  return {
    bounds: () => new THREE.Box3(new V3(-0.2, tableFront(), -0.1), new V3(COLS + 0.2, 0.15, 0.5)),
    focusElevation: 1.0,
    zero: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    // where each card's decimal point column falls, by row: lined up when they all agree
    save: () => ({
      cards: cards.map((c) => c.val),
      rows: grid.map((c) => c && { val: c.val, point: c.col + 3 - firstActive(c.val) }),
      waiting: cards.filter((c) => c.row < 0).map((c) => c.val),
      zeros: state.zeros,
      color: state.color,
    }),
    targets: () => {
      const t = {};
      cards.forEach((c, i) => (t['card' + i] = c.model.position.clone().add(new V3(Math.min(1, c.model.userData.n) / 2, 0, CARD_H + 0.01))));
      for (let r = 0; r < ROWS; r++) for (let col = 0; col < COLS; col++) t[`r${r}c${col}`] = new V3(col + 0.5, -(r + 0.5) * ROW, 0.02);
      t.table = new V3(COLS - 1.5, TABLE_TOP - 1.6, 0.02);
      return t;
    },
    deal: dealCards,
    tick: (now) => anim.tick(now),
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
