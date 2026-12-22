// Native Garden rebuild of apps/place-value-cards/index.html. A floor tool:
// catalog row ['place-value-cards', 'Place Value Cards', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up. The brass decimal point
// sits at x = 0 on the desk's rail; whole places run left of it and tenths to thousandths right.
//
// The teaching move (2.NBT.1, 2.NBT.3, 4.NBT.2, 5.NBT.3): Montessori place value cards. Each card is
// one digit and its zeros in its place's colour (300 is a gold card reading 3 0 0). Laid on the rail,
// every card's right end meets the decimal point, so a smaller card covers the zeros of a bigger one:
// 300, 40 and 2 read 342. Expand pulls the cards apart into rows that keep their places, the way the
// expanded form is written: 300 + 40 + 2. Tenths to thousandths start at the decimal point; expanded,
// they show their leading 0 and point (0.3 + 0.02).
//
// A place's nine cards wait in the drawer in front of the desk (the place buttons choose it, as the
// original's tabs did). Tap a card to lay it on the rail, or drag it there; a card of the same place
// already on the rail goes back. Drag a card off the rail to leave it loose on the desk, and back to
// the rail to snap it into its place; tap a loose card to snap it, tap a laid card to put it away.
// Type a number to lay out its cards. Labels name each place under the rail.
import * as THREE from 'three';
import { V3, buzz, refuse, phys, enamel, matte, mesh, box, decal, relabel, textTexture, pointer, gestures, tweens, FONT, RECORD_CSS, EYE, CLEAR, glyph, button } from '../kit.js';

// Exponents −3 … 6 and the original's palette and names.
export const PLACES = [6, 5, 4, 3, 2, 1, 0, -1, -2, -3];
export const COLOR = { 6: '#FF00FF', 5: '#6B3FA0', 4: '#FF7F00', 3: '#4CBB17', 2: '#FFD700', 1: '#4169E1', 0: '#DC143C', '-1': '#64D2FF', '-2': '#FF9F0A', '-3': '#7B00FF' };
// Gold and the light blue and orange take dark ink; the rest take white, as in the original's cards.
const INK = { 2: '#3a2f00', '-1': '#0b3446', '-2': '#3d2200' };
export const NAME = { 6: 'millions', 5: 'hundred thousands', 4: 'ten thousands', 3: 'thousands', 2: 'hundreds', 1: 'tens', 0: 'ones', '-1': 'tenths', '-2': 'hundredths', '-3': 'thousandths' };
const SHORT = { 6: 'M', 5: 'HTh', 4: 'TTh', 3: 'Th', 2: 'H', 1: 'T', 0: 'O', '-1': '.1', '-2': '.01', '-3': '.001' };

const CW = 0.7; // one digit cell
const COMMA = 0.24; // a comma or a decimal point
const D = COMMA / 2; // half the point's gap: whole cards end at −D, decimals start at +D
const CARD_D = 0.95; // card depth (y)
const CARD_H = 0.035;
const ROW = 1.12; // expanded rows, front to back
const DESK_L = -(7 * CW + 2 * COMMA + D + 1.0);
const DESK_R = D + 3 * CW + 0.6;
const DRAWER_D = 1.35;

// The value of digit d in place e, written exactly.
export const valueOf = (d, e) => (e >= 0 ? d * 10 ** e : +(d / 10 ** -e).toFixed(-e));
export function text(d, e, full = false) {
  if (e >= 0) return (d * 10 ** e).toLocaleString('en-US');
  const s = (d / 10 ** -e).toFixed(-e); // 0.02
  return full ? s : s.slice(2); // collapsed on the rail a hundredths card reads 02
}
// Left edge of whole column k (0 = ones) and of decimal column j (1 = tenths), in units.
const wholeLeft = (k) => -D - (k + 1) * CW - (k >= 3 ? COMMA : 0) - (k >= 6 ? COMMA : 0);
const decLeft = (j) => D + (j - 1) * CW;
// A card's span on the rail [x0, x1].
export function span(e, expanded = false) {
  if (e >= 0) return [wholeLeft(e), -D];
  return [expanded ? wholeLeft(0) : D, D + -e * CW];
}
// What a number lays out: one card per nonzero digit, millions to thousandths (as the original).
export function cardsFor(n) {
  if (!(n >= 0) || n >= 1e7) return null;
  const [w, f] = n.toFixed(3).split('.');
  const out = [];
  let rest = +w;
  for (let e = 6; e >= 0; e--) {
    const d = Math.floor(rest / 10 ** e);
    rest %= 10 ** e;
    if (d) out.push([d, e]);
  }
  for (let j = 0; j < 3; j++) if (+f[j]) out.push([+f[j], -(j + 1)]);
  return out;
}
export function total(cards) {
  // integer thousandths, so 0.1 + 0.2 is exactly 0.3
  const m = cards.reduce((s, [d, e]) => s + d * 10 ** (e + 3), 0);
  return m / 1000;
}
export function standard(n) {
  const [w, f] = n.toFixed(3).split('.');
  const fr = f.replace(/0+$/, '');
  return (+w).toLocaleString('en-US') + (fr ? '.' + fr : '');
}

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const dot = (e) => `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" style="stroke:none"><rect x="2" y="4" width="16" height="12" rx="3" fill="${COLOR[e]}"/></svg>`;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Places">
${PLACES.map((e) => button('place' + e, NAME[e][0].toUpperCase() + NAME[e].slice(1) + ' cards', `<span class="pv-tab">${dot(e)}<span>${SHORT[e]}</span></span>`, e === 0)).join('\n')}
</div>
<div class="tools" role="group" aria-label="Form">
${button('expandBtn', 'Expanded form', glyph('+'), false)}
${button('labelsBtn', 'Place labels', glyph('Aa', true), true)}
${button('recordBtn', 'Show the number', EYE, false)}
${button('clearBtn', 'Clear the desk', CLEAR)}
</div>
</div>
<div class="typer pv-typer"><label for="num" class="sr-only">Type a number</label><input id="num" inputmode="decimal" autocomplete="off" placeholder="Type a number" aria-label="Type a number and press Enter"></div>
<div class="record kit off" id="record"><div class="rec" id="rec"></div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS +
      `.pv-tab { display: inline-flex; flex-direction: column; align-items: center; gap: 1px; font: 700 10px/1 ${FONT}; }
.pv-typer input { font: 700 20px ${FONT}; width: 9.5em; padding: 8px 12px; border-radius: 14px; border: 1px solid #0001; background: #fffd; text-align: center; color: #1d1d1f; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');

  // ── STATE ── cards: { id, d, e, on: rail | loose, x, y (loose only) }
  const state = { place: 0, expanded: false, labels: true, record: false };
  let cards = [];
  let seq = 0;

  // ── MATERIALS ──
  const deskMat = phys(0xf4f3f0, { roughness: 0.45, clearcoat: 0.5 });
  const railMat = matte(0x55585f, 0.6);
  const brass = phys(0xd2a43c, { metalness: 0.9, roughness: 0.3 });
  const drawerMat = matte(0xe5e5ea);
  const wellMat = matte(0xd1d1d6, 0.7);
  const cardMats = new Map();

  // ── THE DESK ──
  const desk = mesh(box(1, 1, 0.12, 0.05), deskMat);
  group.add(desk);
  const rail = mesh(box(DESK_R - DESK_L - 0.5, 0.05, 0.012, 0.01), railMat, false);
  rail.position.set((DESK_L + DESK_R) / 2, -CARD_D / 2 - 0.08, 0.006);
  group.add(rail);
  const bead = mesh(new THREE.SphereGeometry(0.075, 24, 12), brass);
  bead.position.set(0, -CARD_D / 2 - 0.08, 0.06);
  group.add(bead);
  const labels = new THREE.Group();
  group.add(labels);
  const pluses = new THREE.Group();
  group.add(pluses);
  const drawer = new THREE.Group();
  group.add(drawer);
  const pieces = new THREE.Group();
  group.add(pieces);
  const anim = tweens();

  // ── CARDS ── a thin enamel card in its place's colour with its digits printed in cells
  function chars(d, e, full) {
    return text(d, e, full).split('');
  }
  function cardTexture(d, e, full) {
    const cs = chars(d, e, full);
    const PX = 160;
    const w = cs.reduce((s, c) => s + (c === ',' || c === '.' ? COMMA : CW), 0);
    const cv = document.createElement('canvas');
    cv.width = Math.round(w * PX);
    cv.height = Math.round(CARD_D * PX);
    const g = cv.getContext('2d');
    g.fillStyle = COLOR[e];
    g.fillRect(0, 0, cv.width, cv.height);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const ink = INK[e] ?? '#ffffff';
    let x = 0;
    for (const c of cs) {
      const cw = (c === ',' || c === '.' ? COMMA : CW) * PX;
      if (c !== ',' && c !== '.') {
        g.fillStyle = '#ffffff22';
        g.fillRect(x + 3, 6, cw - 6, cv.height - 12);
      }
      g.fillStyle = ink;
      g.font = `800 ${Math.round(PX * (c === ',' || c === '.' ? 0.55 : 0.62))}px ${FONT}`;
      g.fillText(c, x + cw / 2, cv.height * (c === ',' ? 0.6 : c === '.' ? 0.56 : 0.53));
      x += cw;
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = ctx.MAX_ANISO ?? 4;
    return { tex: t, w };
  }
  function cardModel(d, e, full) {
    const { tex, w } = cardTexture(d, e, full);
    const g = new THREE.Group();
    const key = e;
    if (!cardMats.has(key)) cardMats.set(key, enamel(COLOR[e]));
    const body = mesh(box(w, CARD_D, CARD_H, 0.03, 2), cardMats.get(key));
    body.position.set(w / 2, 0, CARD_H / 2);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, CARD_D - 0.02), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }));
    face.position.set(w / 2, 0, CARD_H + 0.001);
    face.receiveShadow = true;
    g.add(body, face);
    g.userData.w = w;
    return g;
  }
  function makeCard(d, e) {
    const c = { id: ++seq, d, e, on: 'rail', x: 0, y: 0 };
    c.model = new THREE.Group();
    c.model.userData.pick = { card: c };
    pieces.add(c.model);
    dress(c);
    return c;
  }
  // Collapsed on the rail a decimal card shows only its digits; expanded, or loose, its 0 and point too.
  function dress(c) {
    const full = c.e < 0 && (c.on !== 'rail' || state.expanded);
    if (c.full === full && c.model.children.length) return;
    c.full = full;
    c.model.clear();
    const m = cardModel(c.d, c.e, full);
    c.model.add(m);
    c.w = m.userData.w;
  }

  // ── LAYOUT ── where every card rests now
  const railCards = () => cards.filter((c) => c.on === 'rail');
  function rowsOf() {
    return railCards()
      .slice()
      .sort((a, b) => b.e - a.e);
  }
  function homeOf(c) {
    if (c.on !== 'rail') return new V3(c.x, c.y, 0.002);
    const [x0] = span(c.e, state.expanded);
    if (state.expanded) {
      const i = rowsOf().indexOf(c);
      return new V3(x0, -i * ROW, 0.002);
    }
    // wider cards lie under narrower ones, so the small card covers the zeros
    const rank = c.e >= 0 ? 6 - c.e : 3 + c.e;
    return new V3(x0, 0, 0.002 + rank * (CARD_H + 0.004));
  }
  function lay(animate = true) {
    for (const c of cards) {
      dress(c);
      const to = homeOf(c);
      if (animate) anim.add(c.model, to, 200);
      else c.model.position.copy(to);
    }
    rebuildDesk();
    drawLabels();
    drawPluses();
  }
  // The desk grows forward for expanded rows and loose cards; the drawer stays in front of it.
  let deskFront = -CARD_D / 2 - 1.7;
  function rebuildDesk() {
    const rows = state.expanded ? Math.max(1, railCards().length) : 1;
    let front = -CARD_D / 2 - (rows - 1) * ROW - 1.7; // room in front for loose cards
    for (const c of cards) if (c.on !== 'rail') front = Math.min(front, c.y - CARD_D / 2 - 0.3);
    front = Math.max(front, -14);
    const back = CARD_D / 2 + 0.45;
    deskFront = front;
    desk.scale.set(DESK_R - DESK_L, back - front, 1);
    desk.position.set((DESK_L + DESK_R) / 2, (back + front) / 2, -0.06);
    drawer.position.y = front - 0.1 - DRAWER_D / 2;
    ctx.syncBounds?.(bounds());
  }
  function drawLabels() {
    labels.clear();
    if (!state.labels) return;
    const shown = new Set(railCards().map((c) => c.e));
    for (const e of shown) {
      const x = e >= 0 ? wholeLeft(e) + CW / 2 : decLeft(-e) + CW / 2;
      const lab = decal(NAME[e], COLOR[e] === '#FFD700' ? '#9a7d00' : COLOR[e], 1.3, 0.2, { weight: 700 });
      lab.rotation.z = Math.PI / 4;
      lab.position.set(x + 0.18, CARD_D / 2 + 0.36, 0.003);
      labels.add(lab);
    }
  }
  function drawPluses() {
    pluses.clear();
    if (!state.expanded) return;
    rowsOf().forEach((c, i) => {
      if (!i) return;
      const p = decal('+', '#3a3d42', 0.4, 0.4, { weight: 800 });
      p.position.set(span(c.e, true)[0] - 0.3, -i * ROW, 0.003);
      pluses.add(p);
    });
  }

  // ── THE DRAWER ── nine cards of the chosen place, shown by their leading digit
  let stocks = [];
  function buildDrawer() {
    drawer.clear();
    stocks = [];
    const w = 9 * 0.92 + 0.3;
    const base = mesh(box(w, DRAWER_D, 0.1, 0.04), drawerMat);
    base.position.z = 0.05;
    drawer.add(base);
    drawer.position.x = (DESK_L + DESK_R) / 2;
    const e = state.place;
    for (let d = 1; d <= 9; d++) {
      const x = -w / 2 + 0.15 + (d - 0.5) * 0.92;
      const well = mesh(box(0.84, DRAWER_D - 0.36, 0.02, 0.01), wellMat, false);
      well.position.set(x, 0.1, 0.11);
      drawer.add(well);
      const chip = new THREE.Group();
      const body = mesh(box(0.7, 0.8, CARD_H, 0.03, 2), cardMats.get(e) ?? (cardMats.set(e, enamel(COLOR[e])), cardMats.get(e)));
      body.position.z = CARD_H / 2;
      const t = decal(String(d), INK[e] ?? '#ffffff', 0.6, 0.6, { weight: 800, fill: 0.8 });
      t.position.z = CARD_H + 0.002;
      chip.add(body, t);
      chip.position.set(x, 0.1, 0.12);
      chip.userData.pick = { stock: d };
      drawer.add(chip);
      stocks.push(chip);
      const lab = decal(text(d, e, true), '#3a3d42', 0.84, 0.2, { weight: 700 });
      lab.position.set(x, -DRAWER_D / 2 + 0.14, 0.104);
      drawer.add(lab);
    }
    const name = decal(NAME[e], COLOR[e] === '#FFD700' ? '#9a7d00' : COLOR[e], 3, 0.26, { weight: 800 });
    name.position.set(0, DRAWER_D / 2 - 0.12, 0.104);
    drawer.add(name);
  }

  // ── CHANGES ──
  function place(d, e, on = 'rail', x = 0, y = 0) {
    if (on === 'rail') cards = cards.filter((c) => !(c.on === 'rail' && c.e === e) || (pieces.remove(c.model), false));
    const c = makeCard(d, e);
    c.on = on;
    c.x = x;
    c.y = y;
    cards.push(c);
    return c;
  }
  function remove(c) {
    cards = cards.filter((k) => k !== c);
    pieces.remove(c.model);
  }
  function layNumber(n) {
    const list = cardsFor(n);
    if (!list) return false;
    for (const c of railCards()) remove(c);
    for (const [d, e] of list) place(d, e);
    return true;
  }
  function changed(speak = true) {
    PLACES.forEach((e) => $('place' + e).setAttribute('aria-pressed', String(e === state.place)));
    $('expandBtn').setAttribute('aria-pressed', String(state.expanded));
    $('labelsBtn').setAttribute('aria-pressed', String(state.labels));
    $('recordBtn').setAttribute('aria-pressed', String(state.record));
    const rc = rowsOf();
    const n = total(rc.map((c) => [c.d, c.e]));
    $('rec').innerHTML = rc.length ? (rc.length > 1 ? `<span>${rc.map((c) => text(c.d, c.e, true)).join(' + ')}</span><span>=</span>` : '') + `<span class="ok">${standard(n)}</span>` : '<span>&nbsp;</span>';
    $('record').classList.toggle('off', !state.record);
    requestRender();
    if (speak) {
      clearTimeout(changed.t);
      changed.t = setTimeout(() => (live.textContent = rc.length ? `${standard(n)}: ${rc.map((c) => text(c.d, c.e, true)).join(' plus ')}.` : 'The rail is empty.'), 400);
    }
  }

  // ── BUTTONS ──
  PLACES.forEach(
    (e) =>
      ($('place' + e).onclick = () => {
        state.place = e;
        buildDrawer();
        changed(false);
        live.textContent = NAME[e][0].toUpperCase() + NAME[e].slice(1) + '.';
      }),
  );
  $('expandBtn').onclick = () => {
    if (!railCards().length && !state.expanded) return refuse(ctx, $('expandBtn'));
    state.expanded = !state.expanded;
    lay();
    buzz(6);
    changed();
  };
  $('labelsBtn').onclick = () => ((state.labels = !state.labels), drawLabels(), changed(false));
  $('recordBtn').onclick = () => ((state.record = !state.record), changed(false));
  $('clearBtn').onclick = () => {
    for (const c of [...cards]) remove(c);
    state.expanded = false;
    $('num').value = '';
    lay(false);
    buzz(8);
    changed();
  };
  const num = $('num');
  const submit = () => {
    const n = parseFloat(String(num.value).replace(/,/g, ''));
    if (!layNumber(n)) return refuse(ctx, num);
    lay();
    buzz(6);
    changed();
    num.blur?.();
  };
  num.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
  });
  num.addEventListener('change', submit);

  // ── POINTER ──
  const ptr = pointer(ctx);
  const grabAt = (x, y) => ptr.pick(x, y, [...stocks, ...cards.map((c) => c.model)]);
  // Near the rail, a dropped card snaps into its place; elsewhere on the desk it stays loose.
  function where(x, y) {
    const p = ptr.onZ(x, y, 0.02);
    if (!p) return null;
    if (p.x < DESK_L - 0.2 || p.x > DESK_R + 0.2) return null;
    if (p.y < deskFront - 0.05 || p.y > CARD_D / 2 + 0.5) return null;
    return { p, rail: Math.abs(p.y) < CARD_D * 0.75 };
  }
  gestures(ctx, {
    grab: (e) => grabAt(e.clientX, e.clientY)?.userData.pick ?? null,
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    tap: (g) => {
      if (g.stock) place(g.stock, state.place), buzz(5);
      else if (g.card.on === 'rail') remove(g.card), buzz(4);
      else (cards = cards.filter((c) => !(c.on === 'rail' && c.e === g.card.e) || (pieces.remove(c.model), false))), (g.card.on = 'rail'), buzz(5);
      lay();
      changed();
    },
    start: (g, e) => {
      const p = ptr.onZ(e.clientX, e.clientY, 0.3);
      if (g.stock) {
        g.card = makeCard(g.stock, state.place);
        g.card.on = 'held';
        g.fresh = true;
      } else g.card.on = 'held';
      g.dx = g.fresh ? -g.card.w / 2 : p ? g.card.model.position.x - p.x : 0;
      g.dy = g.fresh ? 0 : p ? g.card.model.position.y - p.y : 0;
      dress(g.card);
    },
    move: (g, e) => {
      const p = ptr.onZ(e.clientX, e.clientY, 0.3);
      if (p) g.card.model.position.set(p.x + g.dx, p.y + g.dy, 0.3);
    },
    drop: (g, e, cancelled) => {
      const c = g.card;
      const w = cancelled ? null : where(e.clientX, e.clientY);
      if (!w) {
        if (g.fresh) pieces.remove(c.model);
        else remove(c);
      } else if (w.rail) {
        if (g.fresh) cards.push(c);
        cards = cards.filter((k) => k === c || !(k.on === 'rail' && k.e === c.e) || (pieces.remove(k.model), false));
        c.on = 'rail';
        buzz(8);
      } else {
        if (g.fresh) cards.push(c);
        c.on = 'loose';
        c.x = w.p.x + g.dx;
        c.y = w.p.y + g.dy;
        buzz(5);
      }
      lay();
      changed();
    },
  });
  // Digits 1–9 lay that card of the chosen place; ← and → choose the place; E expands; Backspace takes the smallest card off.
  on('keydown', (e) => {
    if (e.target?.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = PLACES.indexOf(state.place);
    if (/^[1-9]$/.test(e.key)) place(+e.key, state.place), lay(), changed();
    else if (e.key === 'ArrowLeft' && i > 0) $('place' + PLACES[i - 1]).click();
    else if (e.key === 'ArrowRight' && i < PLACES.length - 1) $('place' + PLACES[i + 1]).click();
    else if (e.key === 'e' || e.key === 'E') $('expandBtn').click();
    else if (e.key === 'Backspace') {
      const rc = rowsOf();
      if (!rc.length) return;
      remove(rc[rc.length - 1]);
      lay();
      changed();
    } else return;
    e.preventDefault();
  });

  function bounds() {
    return new THREE.Box3(new V3(DESK_L, deskFront - 0.2 - DRAWER_D, -0.12), new V3(DESK_R, CARD_D / 2 + 0.45, 0.4));
  }

  buildDrawer();
  lay(false);
  changed(false);

  return {
    bounds,
    focusElevation: 0.9,
    // The decimal point is the card set's centre of reckoning: whole places left, parts right.
    pivot: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    save: () => ({
      place: state.place,
      expanded: state.expanded,
      labels: state.labels,
      record: state.record,
      rail: rowsOf().map((c) => text(c.d, c.e, true)),
      loose: cards.filter((c) => c.on === 'loose').map((c) => text(c.d, c.e, true)),
      number: standard(total(rowsOf().map((c) => [c.d, c.e]))),
      top: (() => {
        // what the rail reads from above, cell by cell: the topmost card in each column
        const out = {};
        for (const c of railCards()) {
          const [x0] = span(c.e, state.expanded);
          const z = homeOf(c).z;
          chars(c.d, c.e, c.full).reduce((x, ch) => {
            const w = ch === ',' || ch === '.' ? COMMA : CW;
            const k = (x + w / 2).toFixed(2);
            if (ch !== ',' && ch !== '.' && (!out[k] || out[k].z < z)) out[k] = { ch, z };
            return x + w;
          }, x0);
        }
        return Object.keys(out)
          .sort((a, b) => a - b)
          .map((k) => out[k].ch)
          .join('');
      })(),
    }),
    targets: () => {
      const t = {};
      for (const s of stocks) t['d' + s.userData.pick.stock] = s.position.clone().add(drawer.position).setZ(0.16);
      for (const c of cards) {
        const p = c.model.position;
        t[(c.on === 'rail' ? 'rail' : 'loose') + text(c.d, c.e, true)] = new V3(p.x + Math.min(c.w, CW) / 2, p.y, p.z + CARD_H + 0.01);
      }
      t.rail = new V3(-1, 0, 0.05);
      t.desk = new V3(-3.5, deskFront + 0.5, 0.01);
      return t;
    },
    tick: (now) => anim.tick(now),
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
