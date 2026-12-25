// Cribbage, standing in the Garden's room. The rules are in cribbage-rules.js, the pack in cards.js; this file is
// what you see and touch. Local to ctx.group: x across, y away from you, z up, one unit = 10 cm.
//
// Red's cards lie on the red shelf and blue's on the blue one, always face down. The shelf that is lit is whose turn
// it is: a tap turns those cards up, so the other player looks away, and they turn themselves down again as soon as
// one has been played. Whatever else is lit is the next thing to tap: the crib, the pack. Every point is shown as
// the sum it comes from, by the cards that make it, and then walked along the board a hole at a time.
import * as THREE from 'three';
import { aluminium, box, buzz, gestures, mesh, phys, pointer, porcelain, V3 } from '../../garden/kit.js';
import { Cribbage, LONG, RANKS, SHORT, cardName, rank, suit, value } from './cribbage-rules.js';
import { CARD, drawSuit, pack } from './cards.js';
import { INK, clock, confetti, easeInOut, picture, print, roundRect, write } from './parts.js';
import { drawBadge, party } from './players.js';
import { sfx } from './sound.js';

const WIDE = 10.2,
  DEEP = 11.55,
  DESK = 0.3,
  FELT = DESK + 0.02,
  SHELF = [1.32, 7.32], // the middle of each player's shelf
  LINE = 4.8, // where cards are played
  SUMS = 3.2,
  TILT = 0.15,
  PACK = { x: -4.12, y: LINE },
  CRIB = { x: 4.12, y: LINE },
  BOARD = { y: 10.12, d: 2.5, z: DESK + 0.32 };
const shelfZ = (y) => FELT + 0.3 + y * Math.sin(TILT);

// ── THE BOARD ── thirty holes out, round the end and thirty home, in fives. Red outside, blue inside.
const LANE = [0.94, 0.52];
const across = (i) => -3.62 + i * 0.24 + Math.floor(i / 5) * 0.1;
export function hole(who, n) {
  if (n <= 0) return [n ? -4.42 : -4.14, LANE[who]];
  const k = ((n - 1) % 60) + 1;
  return k <= 30 ? [across(k - 1), LANE[who]] : [across(60 - k), -LANE[who]];
}
const HOME = [-4.28, -0.73];

export function mount(ctx) {
  const { group, on } = ctx;
  const calm = () => ctx.reduced();
  const NEWGAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 9A8 8 0 1 0 20 14"/><path d="M20 4v5.2h-5.2"/></svg>';
  const LAPS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 6h10a6 6 0 0 1 0 12H7"/><path d="M10 14.5L6.5 18l3.5 3.5"/></svg>';
  const ui = ctx.controls(
    `<div class="strip"><div class="tools" role="group" aria-label="Game">
<button type="button" id="short" title="Twice round the board, to 121, or a short game of once, to 61" aria-label="Short game: once round, to 61" aria-pressed="false">${LAPS}<b id="goal">121</b></button>
<button type="button" id="again" title="New game" aria-label="New game">${NEWGAME}</button></div></div>`,
    `.strip { gap: 6px; padding: 5px 8px; }
.strip button { height: 44px; min-width: 44px; border-radius: 12px; }
.strip #again svg, .strip #short svg { width: 26px; height: 26px; }
#short { display: flex; align-items: center; gap: 5px; padding: 0 9px; }
#short b { font-size: 17px; font-weight: 800; min-width: 1.7em; text-align: center; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const people = party('two');
  let game = null,
    goal = LONG,
    first = Math.random() < 0.5 ? 0 : 1,
    phase = 'wait', // wait · deal · lay · cut · play · busy · over
    open = false, // whoever's turn it is has turned their cards up
    chosen = []; // laid out for the crib
  const time = clock(),
    china = porcelain(),
    metal = aluminium();

  // ── THE TABLE ──
  const slab = mesh(box(WIDE, DEEP, DESK, 0.1, 4), china);
  slab.position.set(0, DEEP / 2, DESK / 2);
  const felt = mesh(new THREE.PlaneGeometry(WIDE - 0.36, 8.5), new THREE.MeshStandardMaterial({ color: 0x6d7b88, roughness: 0.96 }), false);
  felt.position.set(0, 4.42, DESK + 0.006);
  group.add(slab, felt);
  const shelves = people.map((who, i) => {
    const g = new THREE.Group(),
      tray = mesh(box(WIDE - 0.56, 2.42, 0.16, 0.07, 4), phys(who.color, { roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 })),
      lip = mesh(box(WIDE - 0.56, 0.12, 0.24, 0.05), metal);
    lip.position.set(0, -1.2, 0.04);
    g.add(tray, lip);
    g.position.set(0, SHELF[i], FELT + 0.27);
    g.rotation.x = TILT;
    g.traverse((o) => (o.userData.pick = { shelf: i }));
    group.add(g);
    return g;
  });
  // A soft green frame round whatever is waiting to be tapped, as round the button on the other games.
  function halo(w, h, parent, z = 0) {
    const s = roundedRect(w + 0.3, h + 0.3, 0.26);
    s.holes.push(roundedRect(w + 0.02, h + 0.02, 0.15));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 6), new THREE.MeshBasicMaterial({ color: 0x4be37a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    m.position.z = z;
    m.renderOrder = 4;
    parent.add(m);
    return { m, on: false, since: 0 };
  }
  const deckAt = new THREE.Group(),
    cribAt = new THREE.Group();
  deckAt.position.set(PACK.x, PACK.y, FELT);
  cribAt.position.set(CRIB.x, CRIB.y, FELT);
  group.add(deckAt, cribAt);
  const halos = { red: halo(WIDE - 0.56, 2.42, shelves[0], 0.09), blue: halo(WIDE - 0.56, 2.42, shelves[1], 0.09), pack: halo(CARD.w, CARD.h, deckAt, 0.02), crib: halo(CARD.w + 0.26, CARD.h + 0.26, cribAt, 0.02) };
  const light = (...names) => Object.entries(halos).forEach(([k, h]) => (h.on = names.includes(k)));
  // the crib: a white box with a rim of the dealer's color
  const cribRim = mesh(box(CARD.w + 0.26, CARD.h + 0.26, 0.1, 0.05), phys(people[0].color, { roughness: 0.32, clearcoat: 1 })),
    cribBed = mesh(box(CARD.w + 0.06, CARD.h + 0.06, 0.04, 0.015), china, false);
  cribRim.position.z = 0.05;
  cribBed.position.z = 0.09;
  cribAt.add(cribRim, cribBed);
  cribAt.traverse((o) => (o.userData.pick = { crib: true }));
  // the pack itself, a block of cards
  const block = new THREE.Group();
  deckAt.add(block);

  // ── THE PEGBOARD ──
  const plank = mesh(box(WIDE - 0.36, BOARD.d, 0.32, 0.1, 4), china);
  plank.position.set(0, BOARD.y, DESK + 0.16);
  group.add(plank);
  const lanes = print(WIDE - 0.4, BOARD.d - 0.06, 150);
  lanes.position.set(0, BOARD.y, BOARD.z + 0.004);
  group.add(lanes);
  lanes.redraw((g) => {
    people.forEach((who, i) => {
      const y = LANE[i],
        end = across(29) + 0.16;
      g.beginPath();
      g.moveTo(-4.56, -y);
      g.lineTo(end, -y);
      g.arc(end, 0, y, -Math.PI / 2, Math.PI / 2);
      g.lineTo(across(0) - 0.1, y);
      g.quadraticCurveTo(-3.95, y, HOME[0], -HOME[1]);
      g.strokeStyle = who.color;
      g.globalAlpha = 0.2;
      g.lineWidth = 0.3;
      g.lineCap = 'round';
      g.stroke();
      g.globalAlpha = 1;
    });
    for (let n = 5; n <= 60; n += 5) {
      const [x, y] = hole(1, n);
      write(g, n, x, y > 0 ? -0.16 : 0.18, 0.27, '#8b8f97', { weight: 700 });
    }
    g.beginPath();
    g.arc(HOME[0], -HOME[1], 0.2, 0, 7);
    g.fillStyle = '#ffc93c';
    g.fill();
  });
  {
    const dots = [];
    for (const who of [0, 1]) for (let n = -1; n <= 60; n++) dots.push(hole(who, n));
    dots.push(HOME);
    const pits = new THREE.InstancedMesh(new THREE.CircleGeometry(0.068, 18), new THREE.MeshBasicMaterial({ color: 0x5b5f68, toneMapped: false }), dots.length);
    dots.forEach(([x, y], i) => pits.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, BOARD.y + y, BOARD.z + 0.009)));
    pits.frustumCulled = false;
    group.add(pits);
  }
  const pegGeo = new THREE.LatheGeometry([[0, 0], [0.055, 0], [0.065, 0.26], [0.115, 0.34], [0.125, 0.42], [0.1, 0.5], [0, 0.535]].map(([r, h]) => new THREE.Vector2(r, h)), 24).rotateX(Math.PI / 2);
  const pegs = people.map((who, i) => {
    const mat = phys(who.color, { roughness: 0.25, clearcoat: 1, emissive: who.color, emissiveIntensity: 0.12 });
    return [-1, 0].map((n) => {
      const m = mesh(pegGeo, mat);
      group.add(m);
      return { m, n, who: i };
    });
  });
  const pegAt = (who, n) => {
    const [x, y] = n >= goal ? HOME : hole(who, n);
    return new V3(x, BOARD.y + y, BOARD.z);
  };
  const stick = (p) => p.m.position.copy(pegAt(p.who, p.n));

  // who has what, either side of the sum
  const plaques = people.map((who, i) => {
    const g = new THREE.Group(),
      face = print(1.78, 0.78, 200);
    const body = mesh(box(1.84, 0.82, 0.16, 0.07, 4), phys(who.color, { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 }));
    face.position.z = 0.083;
    g.add(body, face);
    g.position.set((i ? 1 : -1) * 4.0, SUMS, FELT + 0.08);
    group.add(g);
    return { g, face, shown: 0, crown: false };
  });
  function drawPlaque(i) {
    const p = plaques[i];
    p.face.redraw((g, w, h) => {
      drawBadge(g, people[i], -w / 2 + h * 0.44, p.crown ? h * 0.09 : 0, h * (p.crown ? 0.66 : 0.78), { crown: p.crown });
      write(g, p.shown, w * 0.2, 0, h * 0.84, '#fff', { most: w * 0.52 });
    });
  }
  // the sum, in white on the felt, and what it earned on a label
  const sum = print(5.9, 0.86, 170);
  sum.position.set(0, SUMS, FELT + 0.012);
  group.add(sum);
  // parts: a string, or { suit }. `plus` = { who, text }
  function say(parts = [], plus = null) {
    sum.redraw((g, w, h) => {
      const size = h * 0.72,
        wide = parts.reduce((s, p) => s + (p.suit !== undefined ? size * 0.95 : width(g, p, size)), 0),
        tag = plus ? size * (0.75 + 0.42 * plus.text.length) : 0,
        space = plus && parts.length ? 0.22 : 0,
        k = Math.min(1, (w - 0.1) / (wide + space + tag));
      g.scale(k, k);
      let x = -(wide + space + tag) / 2;
      for (const p of parts) {
        if (p.suit !== undefined) {
          roundRect(g, x + size * 0.04, -size * 0.45, size * 0.87, size * 0.9, size * 0.16);
          g.fillStyle = '#fff';
          g.fill();
          drawSuit(g, p.suit, x + size * 0.475, 0, size * 0.62);
          x += size * 0.95;
        } else {
          write(g, p, x, 0, size, '#fff', { align: 'left' });
          x += width(g, p, size);
        }
      }
      if (!plus) return;
      x += space;
      roundRect(g, x, -h * 0.42, tag, h * 0.84, h * 0.42);
      g.fillStyle = '#fff';
      g.fill();
      write(g, plus.text, x + tag / 2, 0, size, people[plus.who].deep);
    });
    ctx.requestRender();
  }
  function width(g, text, size) {
    g.save();
    g.font = '800 100px Lexend, system-ui, sans-serif';
    const w = (g.measureText(text).width * size) / 100;
    g.restore();
    return w;
  }
  const cheer = confetti(['#DC143C', '#4169E1', '#FFD700', '#4CBB17', '#FF7F00', '#ffffff'], { width: 10, top: 8 });
  cheer.mesh.position.y = 5.5;
  group.add(cheer.mesh);

  // ── THE CARDS ── twelve dealt and one turned up; the rest of the pack is a block
  const deck = pack({ parent: group, count: 13, time, calm });
  const { cards } = deck,
    starter = cards[12],
    find = (id) => cards.find((c) => c.id === id);
  {
    const b = mesh(box(CARD.w, CARD.h, 0.46, 0.05, 3), phys(0xf4f5f7, { roughness: 0.6 }));
    b.position.z = 0.25;
    block.add(b);
    block.traverse((o) => (o.userData.pick = { pack: true }));
  }
  const PACKTOP = FELT + 0.5;
  const onPack = (k = 0) => ({ x: PACK.x, y: PACK.y, z: PACKTOP + 0.02 + k * 0.004 });
  // place k of n on somebody's shelf, spread out or gathered in a bunch
  function onShelf(who, k, n, spread, { raise = 0, up = spread } = {}) {
    const step = spread ? Math.min(1.72, (WIDE - 0.9 - CARD.w) / Math.max(1, n - 1)) : 0.34,
      y = 0.02 + raise * 0.32;
    return { x: (k - (n - 1) / 2) * step, y: SHELF[who] + y, z: shelfZ(y) + 0.12 + (spread ? 0 : k * 0.02) + raise * 0.3, tilt: TILT, up };
  }
  const away = (who, k) => ({ x: 3.95, y: SHELF[who], z: shelfZ(0) + 0.12 + k * 0.035, tilt: TILT, up: false });
  const inCrib = (k) => ({ x: CRIB.x + [0, 0.05, -0.04, 0.03][k], y: CRIB.y + [0, -0.04, 0.05, 0.02][k], z: FELT + 0.14 + k * 0.035, spin: [0, 0.05, -0.06, 0.03][k], up: false });
  function onLine(k, n, raise = 0) {
    const step = n <= 4 ? 1.12 : 4.2 / (n - 1);
    return { x: (k - (n - 1) / 2) * step, y: LINE + raise * 0.2, z: FELT + 0.05 + k * 0.04 + raise * 0.4, up: true };
  }
  const color = (who) => people[who].color;
  const handOf = (who) => game.hands[who].map(find);
  function showHand(who, spread, ms = 260) {
    const list = handOf(who);
    list.forEach((c, k) => {
      const picked = chosen.includes(c.id);
      deck.dim(c, spread && phase === 'play' && !game.canPlay(who, c.id));
      deck.move(c, onShelf(who, k, list.length, spread, { raise: picked ? 1 : 0 }), ms, { delay: spread ? k * 26 : 0 });
    });
  }

  // ── A DEAL ──
  const steps = (list) => {
    // one thing after another: [wait, do it]
    let at = 0;
    for (const [wait, fn] of list) time.after((at += calm() ? Math.min(wait, 420) : wait), fn);
    return at;
  };
  function newGame() {
    time.clear();
    cheer.end();
    chosen = [];
    open = false;
    game = new Cribbage({ goal, dealer: first });
    first = 1 - first;
    pegs.flat().forEach((p, i) => ((p.n = (i % 2) - 1), stick(p)));
    plaques.forEach((p, i) => ((p.shown = 0), (p.crown = false), drawPlaque(i)));
    cards.forEach((c, k) => (deck.own(c, '#d5d9df'), deck.dim(c, false), deck.put(c, { ...onPack(k), up: false })));
    dealNow();
  }
  function dealNow() {
    phase = 'busy';
    light();
    say();
    game.deal();
    cribRim.material.color.set(color(game.dealer));
    const order = [game.pone, game.dealer],
      place = [0, 0];
    cards.forEach((c, k) => (time.stop(c.run), deck.own(c, '#d5d9df'), deck.dim(c, false), deck.put(c, { ...onPack(12 - k), up: false })));
    for (let k = 0; k < 12; k++) {
      const who = order[k % 2],
        n = place[who]++,
        c = cards[k];
      deck.set(c, game.hands[who][n], '#d5d9df');
      time.after(calm() ? 0 : k * 75, () => (sfx.flap(k), deck.own(c, color(who))));
      deck.move(c, onShelf(who, n, 6, false), 300, { delay: k * 75, high: 0.8 });
    }
    deck.set(starter, null);
    ctx.say(`${people[game.dealer].name} deals. The crib is ${people[game.dealer].name}'s.`);
    time.after(calm() ? 200 : 1300, layTurn);
  }
  const shelfName = (who) => (who ? 'blue' : 'red');
  function layTurn() {
    phase = 'lay';
    open = false;
    chosen = [];
    light(shelfName(game.turn));
    ctx.say(`${people[game.turn].name}, choose two cards for ${people[game.dealer].name}'s crib. ${people[1 - game.turn].name}, look away.`);
    ctx.requestRender();
  }
  function turnUp() {
    if (open || (phase !== 'lay' && phase !== 'play')) return;
    // the last one left has nothing to choose between
    if (phase === 'play' && game.hands[game.turn].length === 1) return put(game.hands[game.turn][0]);
    open = true;
    sfx.flap(2);
    light();
    showHand(game.turn, true);
    ctx.requestRender();
  }
  function turnDown() {
    if (!open) return;
    open = false;
    chosen = [];
    sfx.flap(0);
    showHand(game.turn, false);
    light(shelfName(game.turn));
    ctx.requestRender();
  }
  function choose(id) {
    chosen = chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id].slice(-2);
    sfx.pick();
    showHand(game.turn, true, 170);
    light(...(chosen.length === 2 ? ['crib'] : []));
    ctx.requestRender();
  }
  function lay() {
    if (phase !== 'lay' || chosen.length !== 2) return;
    const who = game.turn,
      two = chosen,
      k = game.crib.length;
    game.lay(who, two);
    chosen = [];
    open = false;
    phase = 'busy';
    light();
    buzz(8);
    two.map(find).forEach((c, i) => deck.move(c, inCrib(k + i), 340, { delay: i * 70, high: 1, then: () => (sfx.put(), deck.own(c, '#d5d9df')) }));
    showHand(who, false);
    time.after(calm() ? 200 : 620, () => {
      if (game.phase === 'lay') return layTurn();
      phase = 'cut';
      light('pack');
      ctx.say('Tap the pack to turn one up.');
      ctx.requestRender();
    });
  }
  function cut() {
    if (phase !== 'cut') return;
    phase = 'busy';
    light();
    sfx.pick();
    const { starter: id, heels } = game.cut();
    deck.set(starter, id);
    deck.move(starter, { ...onPack(), z: PACKTOP + 0.03, up: true }, 420, { high: 1.3, then: () => sfx.put() });
    ctx.say(`${cardName(id)}.`);
    let wait = calm() ? 200 : 620;
    if (heels) {
      time.after(wait, () => (say(['J ', { suit: suit(id) }], { who: game.dealer, text: '+2' }), walk(game.dealer, 2)));
      wait += 1500;
    }
    time.after(wait, () => (game.over ? finish() : playTurn()));
  }
  // Points walk along the board: the back peg leaps the front one and counts on from it.
  function walk(who, points, then) {
    const [back, front] = [...pegs[who]].sort((a, b) => a.n - b.n),
      from = front.n,
      to = Math.min(goal, from + points),
      p = plaques[who];
    ctx.requestRender();
    back.n = to;
    const hops = [...Array(to - from).keys()].map((k) => from + k + 1);
    let last = back.m.position.clone();
    const hop = (k) => {
      if (k === hops.length) return then?.();
      const end = pegAt(who, hops[k]),
        a = last;
      time.run(
        k ? Math.max(48, 105 - hops.length * 4) : 210,
        (e) => (back.m.position.lerpVectors(a, end, easeInOut(e)), (back.m.position.z += Math.sin(Math.PI * e) * (k ? 0.24 : 0.9))),
        () => {
          last = end;
          p.shown = hops[k];
          drawPlaque(who);
          sfx.tick();
          sfx.count(Math.min(10, k));
          hop(k + 1);
        },
        { calm: calm() },
      );
    };
    hop(0);
    return calm() ? 0 : 210 + (hops.length - 1) * Math.max(48, 105 - hops.length * 4);
  }

  // ── THE PLAY ──
  const pileCards = () => game.pile.map((p) => find(p.card));
  let line = []; // what lies on the table for this count
  function playTurn() {
    phase = 'play';
    open = false;
    light(shelfName(game.turn));
    ctx.say(`${people[game.turn].name}, your turn.`);
    ctx.requestRender();
  }
  const adding = (list) => (list.length === 1 ? [String(value(list[0]))] : [list.map((c) => value(c)).join(' + ') + ' = ' + list.reduce((s, c) => s + value(c), 0)]);
  function put(id) {
    if (phase !== 'play') return;
    const who = game.turn;
    if (!game.canPlay(who, id)) return refused(find(id).g);
    const c = find(id);
    phase = 'busy';
    open = false;
    light();
    const did = game.play(who, id);
    line.push(id);
    line.forEach((x, k) => deck.move(find(x), onLine(k, line.length), x === id ? 300 : 200, { high: 1 }));
    deck.dim(c, false);
    showHand(who, false);
    buzz(8);
    const list = [[calm() ? 0 : 300, () => (sfx.put(), say(adding(line)))]];
    ctx.say(`${people[who].name} plays the ${cardName(id)}. ${did.count}.`);
    for (const e of did.earned) {
      list.push([420, () => earn(who, e, line, (k, up) => onLine(k, line.length, up))]);
      list.push([760 + e.points * 90, () => line.forEach((x, k) => deck.move(find(x), onLine(k, line.length), 180))]);
    }
    for (const w of did.go) list.push([did.earned.length ? 200 : 480, () => (sfx.none(), say([], { who: w, text: 'Go' }), ctx.say(`${people[w].name} says go.`))], [820, () => {}]);
    if (did.last !== null) list.push([did.go.length ? 60 : 480, () => (say(adding(line), { who: did.last, text: '+1' }), walk(did.last, 1), ctx.say(`One to ${people[did.last].name} for the last card.`))], [720, () => {}]);
    if (did.clear && !game.over) list.push([420, stash], [360, () => say()]);
    list.push([did.clear ? 120 : 260, () => (game.over ? finish() : did.done ? show() : playTurn())]);
    steps(list);
  }
  // this count is finished: the cards go back to whoever played them, face down at the end of the shelf
  let stashed = [0, 0];
  function stash() {
    line.forEach((id, k) => {
      const who = game.kept[0].includes(id) ? 0 : 1;
      deck.move(find(id), away(who, stashed[who]++), 320, { delay: k * 30 });
    });
    sfx.flap(1);
    line = [];
  }
  // One way of scoring: the cards that make it step forward, the sum is written, the peg walks.
  function earn(who, e, list, pose) {
    const ids = e.cards.map((k) => list[k]);
    e.cards.forEach((k) => deck.move(find(list[k]), pose(k, 1), 180));
    const parts =
      e.kind === '15' || e.kind === '31' ? [ids.map((c) => value(c)).join(' + ') + ' = ' + e.kind]
      : e.kind === 'run' ? [[...ids].sort((a, b) => rank(a) - rank(b)).map((c) => RANKS[rank(c) - 1]).join('  ')]
      : e.kind === 'pair' ? [ids.map((c) => RANKS[rank(c) - 1]).join('  ')]
      : e.kind === 'flush' ? ids.map((c) => ({ suit: suit(c) }))
      : ['J ', { suit: suit(ids[0]) }];
    say(parts, { who, text: '+' + e.points });
    walk(who, e.points);
    e.points > 5 ? sfx.great() : sfx.keep();
    buzz(6);
    const what = { 15: 'fifteen', 31: 'thirty-one', run: `a run of ${ids.length}`, pair: ids.length > 2 ? `${ids.length} the same` : 'a pair', flush: `${ids.length} of one suit`, jack: 'the right jack' }[e.kind];
    ctx.say(`${people[who].name}: ${what}, ${e.points}.`);
  }

  // ── THE COUNT ── each hand comes face up on its shelf with the turned-up card beside it
  function show() {
    phase = 'busy';
    const count = () => {
      const s = game.show();
      if (!s) return next();
      const five = [...s.cards].sort((a, b) => rank(a) - rank(b)).concat(game.starter),
        // the rules number them as they were kept; the table shows them in order
        place = (k) => five.indexOf(k === 4 ? game.starter : s.cards[k]),
        pose = (k, raise = 0) => onShelf(s.who, k, 5, true, { raise });
      const shelf = pose(4);
      if (s.crib) {
        game.kept[s.who].map(find).forEach((c, k) => deck.move(c, { ...onPack(k), z: FELT + 0.04 + k * 0.02 }, 300, { delay: k * 30, then: () => (c.g.visible = false) }));
        s.cards.map(find).forEach((c) => deck.own(c, color(s.who)));
      }
      say([], null);
      five.forEach((id, k) => deck.move(find(id), k === 4 ? { ...shelf, up: true } : pose(k), 340, { delay: 60 + k * 60, high: 1 }));
      ctx.say(`${people[s.who].name}'s ${s.crib ? 'crib' : 'hand'}: ${s.cards.map(cardName).join(', ')}.`);
      const list = [[900, () => {}]];
      let total = 0;
      for (const e of s.items) {
        const at = { ...e, cards: e.cards.map(place).sort((a, b) => a - b) };
        list.push([0, () => earn(s.who, at, five, pose)]);
        list.push([820 + e.points * 90, () => five.forEach((id, k) => deck.move(find(id), pose(k), 160))]);
        list.push([170, () => (total += e.points)]);
      }
      list.push([60, () => (say([], { who: s.who, text: String(s.points) }), s.points ? null : sfx.none(), ctx.say(`${s.points} altogether.`))]);
      list.push([1050, () => (game.over ? finish() : (gather(s, five), time.after(calm() ? 100 : 420, count)))]);
      steps(list);
    };
    const gather = (s, five) => {
      say();
      if (s.crib) return;
      five.slice(0, 4).forEach((id, k) => deck.move(find(id), onShelf(s.who, k, 4, false, { up: true }), 260));
      deck.move(starter, { ...onPack(), z: PACKTOP + 0.03, up: true }, 300);
    };
    const next = () => {
      // everything back in the pack, and the other one deals
      cards.forEach((c, k) => deck.move(c, { ...onPack(k), up: false }, 320, { delay: k * 18, then: () => (c.g.visible = true) }));
      stashed = [0, 0];
      cribRim.material.color.set(color(1 - game.dealer));
      time.after(calm() ? 100 : 620, () => {
        phase = 'deal';
        light('pack');
        ctx.say(`${people[1 - game.dealer].name} deals next. Tap the pack.`);
        ctx.requestRender();
      });
    };
    steps([[200, count]]);
  }
  function finish() {
    phase = 'over';
    const w = game.winner;
    plaques[w].crown = true;
    drawPlaque(w);
    say([], { who: w, text: String(plaques[w].shown) });
    sfx.win();
    if (!calm()) cheer.burst(performance.now());
    ctx.say(`${people[w].name} wins, ${game.score[w]} to ${game.score[1 - w]}.`);
    light('pack');
    ctx.requestRender();
  }

  // ── HANDS ──
  const ptr = pointer(ctx);
  function refused(...what) {
    buzz([4, 30, 4]);
    ctx.refuse(...what);
  }
  // Which card, by where it is seen: on the shelf they overlap, and the nearest edge is the one meant.
  function grabAt(x, y) {
    if (!game) return null;
    const p = ptr.pick(x, y, [...shelves, deckAt, cribAt, ...cards.map((c) => c.g)])?.userData.pick;
    if (!p) return open ? { down: true } : null;
    if (p.card !== undefined) {
      const c = cards[p.card],
        who = game.hands.findIndex((h) => h.includes(c.id));
      if (c === starter || (c.g.position.x < -3.3 && Math.abs(c.g.position.y - PACK.y) < 0.4)) return halos.pack.on ? { pack: true } : null;
      if (who < 0) return halos.crib.on && game.crib.includes(c.id) ? { crib: true } : p.card !== undefined && halos[shelfName(game.turn)].on && Math.abs(c.g.position.y - SHELF[game.turn]) < 1.2 ? { shelf: game.turn } : null;
      if (phase !== 'lay' && phase !== 'play') return null;
      return who === game.turn ? (open ? { card: c.id } : { shelf: who }) : null;
    }
    if (p.shelf !== undefined) return (phase === 'lay' || phase === 'play') && p.shelf === game.turn ? { shelf: p.shelf } : null;
    if (p.pack) return halos.pack.on ? p : null;
    if (p.crib) return halos.crib.on ? p : null;
    return null;
  }
  function tapPack() {
    if (phase === 'cut') return cut();
    if (phase === 'deal') return dealNow();
    if (phase === 'over') return newGame();
  }
  gestures(ctx, {
    slop: 7,
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    tap(p) {
      if (p.pack) return tapPack();
      if (p.crib) return lay();
      if (p.card !== undefined) return phase === 'lay' ? choose(p.card) : put(p.card);
      if (p.down) return turnDown();
      if (p.shelf !== undefined) return open ? turnDown() : turnUp();
    },
    start: () => false,
  });
  on('keydown', (e) => {
    const go = e.key === ' ' || e.key === 'Enter';
    if (go && halos.pack.on) return e.preventDefault(), tapPack();
    if (go && halos.crib.on) return e.preventDefault(), lay();
    if (phase !== 'lay' && phase !== 'play') return;
    if (go && !open) return e.preventDefault(), turnUp();
    const n = '123456'.indexOf(e.key);
    if (open && n >= 0 && n < game.hands[game.turn].length) phase === 'lay' ? choose(game.hands[game.turn][n]) : put(game.hands[game.turn][n]);
  });
  $('again').onclick = () => game && newGame();
  // shorter or longer, keeping what has been played, unless somebody is past 61 already
  $('short').onclick = () => {
    const to = goal === SHORT ? LONG : SHORT;
    if (game && phase !== 'over') {
      if (Math.max(...game.score) >= to) return refused(...plaques.map((p) => p.g));
      game.goal = to;
    }
    goal = to;
    $('goal').textContent = String(goal);
    $('short').setAttribute('aria-pressed', String(goal === SHORT));
    if (phase === 'over') newGame();
  };

  // before anybody sits down: a hand each, one of them turned up
  plaques.forEach((_, i) => drawPlaque(i));
  pegs.flat().forEach(stick);
  {
    const show = [4, 17, 31, 45];
    show.forEach((id, k) => (deck.set(cards[k], id, color(0)), deck.put(cards[k], { ...onShelf(0, k, 4, true), up: true })));
    for (let k = 0; k < 4; k++) deck.set(cards[4 + k], 0, color(1)), deck.put(cards[4 + k], onShelf(1, k, 4, false));
    for (let k = 8; k < 13; k++) deck.put(cards[k], { ...onPack(k), up: false });
    [[0, 6, 14], [1, 9, 19]].forEach(([w, a, b]) => ((pegs[w][0].n = a), (pegs[w][1].n = b), stick(pegs[w][0]), stick(pegs[w][1])));
  }

  const all = new THREE.Box3(new V3(-WIDE / 2, 0, 0), new V3(WIDE / 2, DEEP, 1.4));
  const corners = [-1, 1].flatMap((s) => [new V3((s * WIDE) / 2, 0, 0), new V3((s * WIDE) / 2, 0, DESK), new V3((s * WIDE) / 2, DEEP, DESK + 0.3)]);
  return {
    bounds: () => all,
    corners: () => corners,
    view: () => ({ el: 1.14, az: 0 }),
    seat: () => newGame(),
    directTap: (x, y) => !!grabAt(x, y),
    holds: () => false,
    tick(now) {
      let moving = time.tick(now);
      if (cheer.tick(now)) moving = true;
      for (const h of Object.values(halos)) {
        const lit = h.on && ctx.focused;
        if (lit && !h.since) h.since = now;
        if (!lit) h.since = 0;
        const age = lit ? now - h.since : 0,
          want = lit ? 0.95 - (age < 2400 && !calm() ? 0.6 * Math.sin((age / 800) * Math.PI) ** 2 : 0) : 0;
        if (Math.abs(h.m.material.opacity - want) > 0.004) (h.m.material.opacity = want), (moving = true);
        if (lit && age < 2400) moving = true;
      }
      return moving;
    },
    choices() {
      if (!game) return [];
      if (halos.pack.on) return [{ id: 'pack', label: phase === 'cut' ? 'Turn up the top card' : phase === 'over' ? 'Play again' : 'Deal', act: tapPack }];
      if (phase !== 'lay' && phase !== 'play') return [];
      const who = people[game.turn].name;
      if (!open) return [{ id: 'shelf', label: `${who}: ${phase === 'play' && game.hands[game.turn].length === 1 ? 'play your last card' : 'turn your cards up'}`, act: turnUp }];
      const list = game.hands[game.turn].map((c) => ({
        id: 'card' + c,
        label: cardName(c) + (phase === 'lay' ? (chosen.includes(c) ? ', chosen for the crib' : '') : game.canPlay(game.turn, c) ? `, makes ${game.count + value(c)}` : ", won't fit"),
        act: () => (phase === 'lay' ? choose(c) : put(c)),
      }));
      if (halos.crib.on) list.push({ id: 'crib', label: 'Put these two in the crib', act: lay });
      return list;
    },
    save: () => ({ phase, rules: game?.phase, turn: game?.turn, dealer: game?.dealer, open, score: game && [...game.score], shown: plaques.map((p) => p.shown), pegs: pegs.map((l) => l.map((p) => p.n).sort((a, b) => a - b)), hands: game?.hands?.map((h) => [...h]), kept: game?.kept, crib: game?.crib && [...game.crib], starter: game?.starter, count: game?.count, chosen: [...chosen], line: [...line], up: cards.filter((c) => c.up && c.g.visible).map((c) => c.id), lit: Object.keys(halos).filter((k) => halos[k].on), goal, winner: game?.winner, deals: game?.deals }),
    targets() {
      group.updateMatrixWorld(true);
      const o = { pack: new V3(PACK.x, PACK.y, PACKTOP), crib: new V3(CRIB.x, CRIB.y, FELT + 0.2), red: new V3(-4.4, SHELF[0] - 0.6, FELT + 0.3), blue: new V3(-4.4, SHELF[1] - 0.6, FELT + 0.3), felt: new V3(0, LINE + 1.15, FELT), board: new V3(0, BOARD.y, BOARD.z) };
      for (const c of cards) if (c.id !== null) o['card' + c.id] = c.g.position.clone().add(new V3(-0.35, -0.5, 0.03));
      return o;
    },
    // for a test: how each card lies, and whether what it shows is what it is
    lying: () => cards.map((c) => ({ id: c.id, up: c.up, turn: +c.turn.toFixed(3), x: +c.g.position.x.toFixed(2), y: +c.g.position.y.toFixed(2) })),
    leave() {
      // nobody else gets to see them: down at once, with no turning over
      if (open) {
        turnDown();
        handOf(game.turn).forEach((c, k, l) => deck.put(c, onShelf(game.turn, k, l.length, false)));
      }
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}

function roundedRect(w, h, r) {
  const s = new THREE.Shape(),
    x = w / 2,
    y = h / 2;
  return s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
}
