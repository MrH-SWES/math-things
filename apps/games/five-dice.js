// Five Dice, standing in the Garden's room. The rules are in five-dice-rules.js, the tumbling in
// dice-physics.js; this file is what you see and touch. Local to ctx.group: x across, y away from you, z up,
// one unit = 10 cm, so a die is a chunky 9.5 cm.
//
// A white tray with a felt floor, five wells and a round button along its front edge, and a card on a stand. Push
// the button, or scoop up the felt and fling it, and the dice tumble. Tap a die and it goes to a well, where the
// next roll leaves it alone. As soon as dice have landed, every open place on the card shows what they are worth
// there: tap one to take it. Nothing is explained, because what you can do is always what is lit, raised or loose.
import * as THREE from 'three';
import { aluminium, box, buzz, gestures, mesh, phys, pointer, porcelain, V3 } from '../../garden/kit.js';
import { BONUS, EXTRA, FIXED, Game, NAMES, NUMBERS, PLACES, SETS, SHORT, counted, spare, upper } from './five-dice-rules.js';
import { fairStart, faceUp, flatten, poseAt, throwDice, SQUARE } from './dice-physics.js';
import { DIE_RED, FACES, INK, PALE, clamp01, clock, confetti, dieGeometry, dieMaterial, drawDie, easeInOut, easeOut, picture, print, pushButton, roundRect, write } from './parts.js';
import { drawBadge, party } from './players.js';
import { sfx } from './sound.js';

const D = 0.95, // a die
  WALLS = { x0: -3.2, x1: 3.2, y0: -2.15, y1: 2.15 }, // the inside of the tray
  RIM = 0.34,
  FELT = 0.24, // how high the felt lies
  WELL_Y = -3.42,
  wellX = (i) => -2.86 + i * 1.12,
  BUTTON = { x: 2.83, y: -3.36, r: 0.66 };
const CARD = { w: 6.9, h: 8.62 },
  TILE = { w: 3.22, h: 0.78, pitch: 0.845, z: 0.2 },
  SUNK = -0.06,
  UP = 0.1;
const SLOT_COLORS = ['#DC143C', '#4169E1'];

export function mount(ctx) {
  const { group, on } = ctx;
  const calm = () => ctx.reduced();
  const LONG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 12h22"/><g fill="currentColor" stroke="none"><circle cx="11" cy="12" r="4.1"/><circle cx="19" cy="12" r="4.1"/></g></svg>';
  const NEWGAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 9A8 8 0 1 0 20 14"/><path d="M20 4v5.2h-5.2"/></svg>';
  const ui = ctx.controls(
    `<div class="strip"><div class="tools" role="group" aria-label="Game">
<button type="button" id="short" title="The whole game is thirteen turns, a short one is six" aria-label="Short game: six turns" aria-pressed="false">${LONG}<b id="turns">13</b></button>
<button type="button" id="again" title="New game" aria-label="New game">${NEWGAME}</button>
</div></div>`,
    `.strip { gap: 6px; padding: 5px 8px; }
.strip button { height: 44px; min-width: 44px; border-radius: 12px; }
.strip #again svg, .strip #short svg { width: 26px; height: 26px; }
.seats { display: flex; gap: 2px; padding: 0 6px; }
.strip .seats .badge { width: 34px; height: 34px; fill: initial; stroke: initial; }
.strip .seats .badge:nth-child(n + 5), .strip .seats .badge:nth-last-child(n + 5) ~ .badge { margin-left: -18px; }
#short { display: flex; align-items: center; gap: 5px; padding: 0 9px; }
#short b { font-size: 17px; font-weight: 800; min-width: 1.2em; text-align: center; }`,
  );
  const $ = (id) => ui.getElementById(id);

  let people = party('two'),
    game = null,
    short = false,
    first = 0,
    whose = 0, // the player whose card is showing
    phase = 'wait'; // wait: nobody has sat down · roll · play · busy · over
  const time = clock();

  // ── THE TRAY ──
  const tray = new THREE.Group();
  group.add(tray);
  const china = porcelain(),
    metal = aluminium();
  const outer = { x: WALLS.x1 + RIM, y0: -4.2, y1: WALLS.y1 + RIM };
  const slab = mesh(box(outer.x * 2, outer.y1 - outer.y0, FELT, 0.1), china);
  slab.position.set(0, (outer.y0 + outer.y1) / 2, FELT / 2);
  const felt = mesh(new THREE.PlaneGeometry(WALLS.x1 - WALLS.x0 + 0.1, WALLS.y1 - WALLS.y0 + 0.1), new THREE.MeshStandardMaterial({ color: 0x73818e, roughness: 0.96 }), false);
  felt.position.z = FELT + 0.004;
  felt.userData.pick = { felt: true };
  tray.add(slab, felt);
  const wall = (w, d, x, y) => {
    const m = mesh(box(w, d, 0.62, 0.13, 4), china);
    m.position.set(x, y, FELT + 0.2);
    tray.add(m);
  };
  wall(outer.x * 2, RIM, 0, outer.y1 - RIM / 2);
  wall(outer.x * 2, RIM, 0, WALLS.y0 - RIM / 2);
  wall(RIM, WALLS.y1 - WALLS.y0 + RIM * 2, -outer.x + RIM / 2, 0);
  wall(RIM, WALLS.y1 - WALLS.y0 + RIM * 2, outer.x - RIM / 2, 0);
  // A thin aluminium line round the top of the walls, as on the Number Line's rail.
  const line = (w, d, x, y) => {
    const m = mesh(box(w, d, 0.05, 0.02), metal, false);
    m.position.set(x, y, FELT + 0.51);
    tray.add(m);
  };
  line(outer.x * 2 - 0.3, 0.09, 0, outer.y1 - RIM / 2);
  line(outer.x * 2 - 0.3, 0.09, 0, WALLS.y0 - RIM / 2);
  line(0.09, WALLS.y1 - WALLS.y0 + RIM, -outer.x + RIM / 2, 0);
  line(0.09, WALLS.y1 - WALLS.y0 + RIM, outer.x - RIM / 2, 0);
  const wellMat = phys(0xdedbd4, { roughness: 0.6, clearcoat: 0.2 }),
    wells = [];
  for (let i = 0; i < 5; i++) {
    const rim = mesh(box(D + 0.15, D + 0.15, 0.06, 0.025), metal, false),
      bed = mesh(box(D + 0.05, D + 0.05, 0.07, 0.02), wellMat, false);
    rim.position.set(wellX(i), WELL_Y, FELT + 0.02);
    bed.position.set(wellX(i), WELL_Y, FELT + 0.022);
    bed.userData.pick = { well: i };
    tray.add(rim, bed);
    wells.push(bed);
  }
  // Rolls left: three lights over the button.
  const lights = [0, 1, 2].map((i) => {
    const m = mesh(new THREE.SphereGeometry(0.105, 24, 16), phys(0xffffff, { roughness: 0.25 }));
    m.scale.z = 0.55;
    m.position.set(BUTTON.x + (i - 1) * 0.36, BUTTON.y + BUTTON.r + 0.25, FELT + 0.03);
    tray.add(m);
    return m;
  });
  const button = pushButton(BUTTON.r, { button: true });
  button.position.set(BUTTON.x, BUTTON.y - 0.12, FELT);
  tray.add(button);

  // ── THE DICE ──
  const dieGeo = dieGeometry(D),
    dieMat = dieMaterial();
  const row = (i) => new V3((i - 2) * 1.16, 0, FELT + D / 2);
  const dice = [...Array(5).keys()].map((i) => {
    const m = mesh(dieGeo, dieMat);
    m.position.copy(row(i));
    m.userData.pick = { die: i };
    tray.add(m);
    return { i, m, value: i + 1, well: -1, home: row(i), turn: new THREE.Quaternion() };
  });
  const valueOf = (q) => {
    const { axis, sign } = faceUp(q);
    return FACES[axis + ',' + sign];
  };
  // one of the four ways to sit square with this number on top, the way it already faces if it can
  function facing(value, q = null) {
    const all = SQUARE.filter((s) => valueOf(s) === value);
    return q ? all.sort((a, b) => Math.abs(b.dot(q)) - Math.abs(a.dot(q)))[0].clone() : all[0].clone();
  }

  // ── THE CARD ── a porcelain panel on an aluminium stand, tipped back to face you
  const stand = new THREE.Group(),
    card = new THREE.Group();
  group.add(stand);
  stand.add(card);
  const panel = mesh(box(CARD.w, CARD.h, 0.24, 0.11, 4), china);
  panel.position.z = -0.12;
  const frameBar = (w, h, x, y) => {
    const m = mesh(box(w, h, 0.3, 0.05), metal);
    m.position.set(x, y, -0.13);
    card.add(m);
  };
  frameBar(CARD.w + 0.16, 0.13, 0, CARD.h / 2 + 0.03);
  frameBar(CARD.w + 0.16, 0.13, 0, -CARD.h / 2 - 0.03);
  frameBar(0.13, CARD.h + 0.16, CARD.w / 2 + 0.03, 0);
  frameBar(0.13, CARD.h + 0.16, -CARD.w / 2 - 0.03, 0);
  card.add(panel);
  const legs = [-1, 1].map((s) => {
    const m = mesh(new THREE.CylinderGeometry(0.13, 0.13, 1, 24).rotateX(Math.PI / 2), metal);
    m.position.x = s * (CARD.w / 2 - 0.7);
    stand.add(m);
    return m;
  });
  const foot = mesh(box(CARD.w - 0.6, 0.5, 0.16, 0.07), metal);
  stand.add(foot);

  const top = CARD.h / 2;
  const HEAD = { y: top - 0.68, h: 1.06 },
    RAIL_Y = top - 1.44,
    TILE_Y = top - 2.05,
    SUM_Y = -top + 0.42;
  // who is playing, and how they stand
  const plaques = [];
  function buildPlaques() {
    for (const p of plaques) card.remove(p.g);
    plaques.length = 0;
    const n = people.length,
      w = Math.min(2.9, (CARD.w - 0.4 - (n - 1) * 0.12) / n);
    people.forEach((who, i) => {
      const g = new THREE.Group(),
        body = mesh(box(w, HEAD.h, 0.2, 0.09, 4), phys(who.color, { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 })),
        face = print(w - 0.06, HEAD.h - 0.04, 190);
      face.position.z = 0.102;
      g.add(body, face);
      g.position.set((i - (n - 1) / 2) * (w + 0.12), HEAD.y, SUNK);
      g.traverse((o) => (o.userData.pick = { plaque: i }));
      card.add(g);
      plaques.push({ g, face, w, shown: 0, crown: false });
      drawPlaque(i);
    });
  }
  function drawPlaque(i) {
    const p = plaques[i];
    p.face.redraw((g, w, h) => {
      if (w < 1.3) {
        // five or six side by side: the shape on top and the number under it
        drawBadge(g, people[i], 0, p.crown ? -h * 0.2 : -h * 0.27, h * 0.42, { crown: p.crown });
        return write(g, p.shown, 0, h * 0.2, h * 0.52, people[i].ink, { most: w - 0.12 });
      }
      const small = w < 1.9,
        b = small ? h * 0.62 : h * 0.84;
      drawBadge(g, people[i], -w / 2 + b / 2 + 0.05, p.crown ? h * 0.1 : 0, b * (p.crown ? 0.84 : 1), { crown: p.crown });
      const left = -w / 2 + b + 0.1;
      write(g, p.shown, (left + w / 2 - 0.05) / 2, 0, h * 0.72, people[i].ink, { most: w / 2 - left - 0.12 });
    });
  }
  // the turns still to come: beads on a rail, one slid across for each round played, and how many are left
  const RAIL = { x0: -(CARD.w - 0.7) / 2, x1: (CARD.w - 0.7) / 2 - 0.86 };
  const rail = mesh(box(RAIL.x1 - RAIL.x0, 0.07, 0.07, 0.03), metal, false);
  rail.position.set((RAIL.x0 + RAIL.x1) / 2, RAIL_Y, 0.08);
  card.add(rail);
  const beadGeo = new THREE.SphereGeometry(0.14, 28, 20),
    beadMat = phys(0xe3e5ea, { metalness: 0.35, roughness: 0.3 });
  const left = print(0.8, 0.46, 240);
  left.position.set((CARD.w - 0.7) / 2 - 0.34, RAIL_Y + 0.02, 0.012);
  card.add(left);
  let beads = [],
    leftShown = null;
  function drawLeft() {
    const n = !game ? PLACES.length : phase === 'over' ? 0 : game.turns - game.round;
    if (n === leftShown) return;
    leftShown = n;
    left.redraw((g, w, h) => write(g, n, 0, 0, h * 0.94, INK));
  }
  const beadAt = (i, n) => {
    const done = game ? Math.min(game.round, n) : 0,
      gap = 0.325;
    return i < done ? RAIL.x0 + 0.2 + i * gap : RAIL.x1 - 0.2 - (n - 1 - i) * gap;
  };
  function buildBeads() {
    beads.forEach((b) => card.remove(b));
    beads = [...Array(game.turns).keys()].map((i) => {
      const b = mesh(beadGeo, beadMat);
      b.position.set(beadAt(i, game.turns), RAIL_Y, 0.08);
      card.add(b);
      return b;
    });
  }
  // the places
  const tileMat = phys(0xfbfaf7, { roughness: 0.34, clearcoat: 0.7 }),
    goneMat = phys(0xe4e1da, { roughness: 0.6, clearcoat: 0.2 });
  const fullMats = new Map();
  const fullMat = (color) => fullMats.get(color) ?? fullMats.set(color, phys(color, { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 })).get(color);
  const tiles = new Map(),
    NOTHING = Object.fromEntries(PLACES.map((p) => [p, null]));
  for (const place of [...PLACES, 'bonus']) {
    const left = NUMBERS.includes(place) || place === 'bonus',
      at = place === 'bonus' ? 6 : left ? NUMBERS.indexOf(place) : SETS.indexOf(place);
    const g = new THREE.Group(),
      body = mesh(box(TILE.w, TILE.h, 0.2, 0.08, 4), tileMat),
      face = print(TILE.w - 0.06, TILE.h - 0.04, 210);
    face.position.z = 0.102;
    g.add(body, face);
    g.position.set((left ? -1 : 1) * (TILE.w / 2 + 0.045), TILE_Y - at * TILE.pitch, 0);
    if (place !== 'bonus') g.traverse((o) => (o.userData.pick = { place }));
    card.add(g);
    // the dark slot it stands in
    const slot = mesh(new THREE.PlaneGeometry(TILE.w + 0.03, TILE.h + 0.03), new THREE.MeshStandardMaterial({ color: 0x8f8b83, roughness: 0.9 }), false);
    slot.position.set(g.position.x, g.position.y, 0.003);
    card.add(slot);
    tiles.set(place, { place, g, body, face, z: 0, aim: 0, tip: 0, drawn: '' });
  }
  const sums = print(CARD.w - 0.4, 0.62, 170);
  sums.position.set(0, SUM_Y, 0.01);
  card.add(sums);

  // The picture of a place: what the dice have to look like.
  // `gone` is the ink to draw it in once the place is taken.
  function drawSign(g, place, x, s, gone = '') {
    const a = gone || SLOT_COLORS[0],
      b = gone ? gone + '90' : SLOT_COLORS[1],
      none = { fill: null, line: gone ? gone + '80' : PALE },
      dot = gone ? (gone === '#ffffff' ? '#00000055' : '#ffffffb0') : '#fff';
    if (place[0] === 'n' && place.length === 2) return drawDie(g, x + s * 0.62, 0, s * 1.24, +place[1], { fill: a, dot });
    const step = s * 1.12,
      at = (i, y = 0) => [x + s / 2 + i * step, y];
    const row = (list) => list.forEach((c, i) => drawDie(g, ...at(i), s, 0, c === 'x' ? none : { fill: c }));
    if (place === 'three') row([a, a, a, 'x', 'x']);
    if (place === 'four') row([a, a, a, a, 'x']);
    if (place === 'five') row([a, a, a, a, a]);
    if (place === 'house') row([a, a, a, b, b]);
    if (place === 'any') row(['x', 'x', 'x', 'x', 'x']);
    if (place === 'run4' || place === 'run5') {
      const n = place === 'run5' ? 5 : 4;
      for (let i = 0; i < n; i++) drawDie(g, at(i)[0], 0, s, i + (n === 5 ? 1 : 2), { fill: a, dot });
      if (n === 4) drawDie(g, ...at(4), s, 0, none);
    }
  }
  function drawTile(t) {
    const { place } = t,
      now = whose,
      c = game?.cards[now] ?? NOTHING;
    let key, ink, value, mat, up;
    if (place === 'bonus') {
      const sum = game ? upper(c) : 0,
        won = sum >= BONUS.from;
      ink = people[now].ink;
      key = `bonus ${sum} ${now}`;
      mat = won ? fullMat(people[now].color) : tileMat;
      up = won ? SUNK : 0;
      t.aim = up;
      if (t.drawn === key) return;
      t.drawn = key;
      t.body.material = mat;
      t.face.redraw((g, w) => {
        // how far along to 63, then the 35
        const x = -w / 2 + 0.14,
          len = w * 0.56;
        roundRect(g, x, -0.13, len, 0.26, 0.13);
        g.fillStyle = won ? ink + '55' : '#dcd9d2';
        g.fill();
        if (sum) {
          roundRect(g, x, -0.13, Math.max(0.26, len * clamp01(sum / BONUS.from)), 0.26, 0.13);
          g.fillStyle = won ? ink : SLOT_COLORS[0];
          g.fill();
        }
        write(g, `${sum}/${BONUS.from}`, x + len / 2, 0, 0.2, won ? people[now].color : sum > BONUS.from * 0.45 ? '#fff' : INK);
        write(g, '+' + BONUS.points, w / 2 - 0.5, 0, 0.42, won ? ink : PALE, { most: 0.9 });
      });
      return;
    }
    const got = c[place] && place === 'five' ? c.five + game.extras[now] * EXTRA : c[place], // 50, then 150, 250
      worth = phase === 'play' && now === game.now ? game.worth(place) : null,
      gone = got !== null;
    if (gone) [ink, value, mat, up] = [people[now].ink, got, got ? fullMat(people[now].color) : goneMat, SUNK];
    else if (worth !== null) [ink, value, mat, up] = [worth ? INK : PALE, worth, tileMat, worth ? UP : 0];
    else [ink, value, mat, up] = ['#d3d0c9', FIXED[place] ?? '', tileMat, 0];
    if (gone && !got) ink = '#a9a59c';
    t.aim = up;
    key = [gone, ink, value, now].join();
    if (t.drawn === key) return;
    t.drawn = key;
    t.body.material = mat;
    t.face.redraw((g, w, h) => {
      const zero = gone && !got;
      if (zero) g.globalAlpha = 0.35;
      drawSign(g, place, -w / 2 + 0.13, 0.36, gone && !zero ? ink : '');
      g.globalAlpha = 1;
      write(g, value, w / 2 - 0.5, 0, h * 0.7, ink, { most: 0.9 });
    });
  }
  const drawCard = () => tiles.forEach(drawTile);
  // the card belongs to whoever's turn it is: every place flips over, top to bottom
  function flipCard(to, then) {
    whose = to;
    let n = 0;
    const list = [...tiles.values()];
    if (calm()) return drawCard(), then();
    for (const t of list) {
      let turned = false;
      time.run(
        300,
        (k) => {
          if (k >= 0.5 && !turned) (turned = true), drawTile(t), sfx.flap(n);
          t.tip = k < 0.5 ? -Math.PI * k : Math.PI * (1 - k);
        },
        () => ((t.tip = 0), ++n === list.length && then()),
        { delay: (PLACES.indexOf(t.place) % 6) * 34 + (SETS.includes(t.place) ? 50 : 0) },
      );
    }
  }
  function sumLine(text = '', color = INK) {
    sums.redraw((g, w, h) => text && write(g, text, 0, 0, h * 0.86, color, { most: w }));
  }
  const cheer = confetti(['#DC143C', '#4169E1', '#FFD700', '#4CBB17', '#FF7F00', '#ffffff'], { width: 9, top: 9 });
  group.add(cheer.mesh);

  // ── HOW IT STANDS ── on a wide screen the card is beside the tray; otherwise behind it
  let layout = 'tall';
  const EL = { tall: 1.0, wide: 1.06 }; // steep, so the number on top of a die is the one you read
  const lean = () => EL[layout] + (layout === 'tall' ? 0.04 : 0); // tipped back until it faces the eye
  function arrange(how) {
    layout = how;
    const l = Math.PI / 2 - lean(); // the panel's slope from the floor
    const up = new V3(0, Math.cos(l), Math.sin(l)),
      low = how === 'tall' ? 0.95 : 0.34; // its bottom edge, off the floor
    card.rotation.x = l;
    const half = CARD.h / 2 + 0.1;
    if (how === 'tall') card.position.set(0, outer.y1 + 0.32 + up.y * half, low + up.z * half);
    else card.position.set(outer.x + 0.75 + CARD.w / 2, outer.y0 + 0.05 + up.y * half, low + up.z * half);
    // the legs come down from two thirds of the way up its back
    const at = card.position.clone().addScaledVector(up, half * 0.3);
    legs.forEach((m, i) => {
      m.scale.z = at.z - 0.2;
      m.position.set(card.position.x + (i ? 1 : -1) * (CARD.w / 2 - 0.7), at.y + 0.15, (at.z - 0.2) / 2);
    });
    foot.position.set(card.position.x, at.y + 0.15, 0.08);
    group.updateMatrixWorld(true);
  }
  arrange('tall');
  const cardCorners = () => {
    card.updateMatrix();
    return [-1, 1].flatMap((x) => [-1, 1].map((y) => new V3(x * (CARD.w / 2 + 0.1), y * (CARD.h / 2 + 0.1), 0.1).applyMatrix4(card.matrix)));
  };
  const trayCorners = () => [-1, 1].flatMap((x) => [outer.y0, outer.y1].flatMap((y) => [0, FELT + 0.55].map((z) => new V3(x * outer.x, y, z))));

  // ── A TURN ──
  let hand = null; // dice scooped up and following a finger
  let throwing = null;
  const free = () => dice.filter((d) => d.well < 0);
  function lightsOn() {
    const left = game && phase !== 'over' && phase !== 'wait' ? game.left : 0;
    lights.forEach((m, i) => m.material.color.set(i < left ? 0x34c759 : 0xe4e2dc));
  }
  let face = '';
  function drawButton() {
    const can = phase === 'over' || (game?.canRoll && (phase === 'roll' || phase === 'play'));
    const want = (phase === 'over' ? 'again' : 'roll') + (can ? '' : ' off');
    if (want !== face) {
      face = want;
      button.face.redraw((g, w) => (phase === 'over' ? picture.again : picture.roll)(g, w * 0.5, can ? INK : '#cfccc5'));
    }
    button.ready = can;
  }
  function refresh() {
    drawCard();
    drawLeft();
    drawButton();
    lightsOn();
    plaques.forEach((p, i) => (p.aim = phase === 'over' ? (game.winners.includes(i) ? UP + 0.08 : SUNK) : game && i === game.now ? UP : SUNK));
    $('turns').textContent = String(short ? SHORT : PLACES.length);
    ctx.requestRender();
  }
  function newGame() {
    time.clear();
    cheer.end();
    hand = throwing = null;
    game = new Game({ players: people.length, short, first: first % people.length });
    plaques.forEach((p, i) => ((p.shown = 0), (p.crown = false), drawPlaque(i)));
    for (const t of tiles.values()) t.tip = 0;
    whose = game.now;
    buildBeads();
    sumLine();
    beginTurn(true);
  }
  function beginTurn(fresh) {
    phase = 'busy';
    dice.forEach((d) => {
      d.well = -1;
      d.home = row(d.i);
      d.squared = true;
    });
    settleDice(320);
    beads.forEach((b, i) => {
      const x0 = b.position.x,
        x1 = beadAt(i, beads.length);
      if (Math.abs(x0 - x1) > 1e-3) time.run(420, (k) => (b.position.x = x0 + (x1 - x0) * easeInOut(k)), null, { calm: calm() });
    });
    const ready = () => {
      const who = people[game.now];
      phase = 'roll';
      refresh();
      ctx.say(`${who.name}, your turn.`);
    };
    if (fresh) (phase = 'roll'), tiles.forEach((t) => (t.drawn = '')), refresh(), ready();
    else flipCard(game.now, ready), refreshHeads();
  }
  const refreshHeads = () => (drawLeft(), drawButton(), lightsOn(), plaques.forEach((p, i) => (p.aim = i === game.now ? UP : SUNK)));
  // every die to its own place, unless it's in the air
  function settleDice(ms = 260) {
    for (const d of dice) {
      const from = d.m.position.clone(),
        q0 = d.m.quaternion.clone(),
        q1 = d.well >= 0 || d.squared ? facing(d.value, q0) : d.turn.clone();
      const to = d.home.clone();
      if (from.distanceTo(to) < 1e-4 && Math.abs(q0.dot(q1)) > 0.99999) continue;
      time.stop(d.run);
      const high = Math.min(1.6, 0.4 + from.distanceTo(to) * 0.22);
      d.run = time.run(
        ms,
        (k) => {
          const e = easeInOut(k);
          d.m.position.lerpVectors(from, to, e);
          d.m.position.z += Math.sin(Math.PI * k) * high;
          d.m.quaternion.slerpQuaternions(q0, q1, e);
        },
        () => sfx.put(),
        { calm: calm() },
      );
    }
  }
  function toggle(i) {
    const d = dice[i];
    if (d.well >= 0) {
      d.well = -1;
      d.home = d.lay ?? row(i);
      // someone else may be lying there by now
      while (free().some((o) => o !== d && Math.hypot(o.home.x - d.home.x, o.home.y - d.home.y) < D * 1.02)) d.home = freeSpot(d);
    } else {
      const taken = dice.map((o) => o.well);
      d.lay = d.home.clone();
      d.well = [0, 1, 2, 3, 4].find((w) => !taken.includes(w));
      d.home = new V3(wellX(d.well), WELL_Y, FELT + 0.055 + D / 2);
    }
    game.keep(i, d.well >= 0);
    buzz(6);
    sfx.pick();
    settleDice();
    drawButton();
    ctx.requestRender();
  }
  function freeSpot(d) {
    for (let y = 1.5; y >= -1.6; y -= 0.31)
      for (let x = -2.6; x <= 2.6; x += 0.26)
        if (free().every((o) => o === d || Math.hypot(o.home.x - x, o.home.y - y) > D * 1.12)) return new V3(x, y, FELT + D / 2);
    return row(d.i);
  }
  // Where scooped-up dice float: a loose handful round a point.
  const huddle = (k, n) => {
    if (n === 1) return new V3(0, 0, 0.1);
    const a = (k / Math.min(n, 4)) * Math.PI * 2 + 0.6;
    return k < 4 ? new V3(Math.cos(a) * D * 0.86, Math.sin(a) * D * 0.86, (k % 2) * 0.28) : new V3(0, 0, D * 1.18);
  };
  const inTray = (p, room = D * 0.95) => {
    p.x = Math.max(WALLS.x0 + room, Math.min(WALLS.x1 - room, p.x));
    p.y = Math.max(WALLS.y0 + room, Math.min(WALLS.y1 - room, p.y));
    return p;
  };
  // Scoop them up, then let them go across the tray. `flick` is how fast a finger was moving, in units a second.
  function rollNow(flick = null) {
    if (!game.canRoll) return refused(button.cap);
    phase = 'busy';
    whose = game.now;
    const go = free();
    game.roll();
    buzz(8);
    sumLine();
    drawCard();
    drawButton();
    lightsOn();
    const cast = () => {
      let t = null;
      for (let tries = 0; tries < 14 && !t?.good; tries++) {
        const speed = flick ? flick.clone().clampLength(9, 22) : new V3(8 + Math.random() * 6, -4 + Math.random() * 8, 0);
        const letGo = go.map((d) => ({
          p: inTray(d.m.position.clone(), D * 0.72).setZ(Math.max(D * 0.9, d.m.position.z - FELT)),
          q: d.fair,
          v: new V3(speed.x + (Math.random() - 0.5) * 7, speed.y + (Math.random() - 0.5) * 7, -1 - Math.random() * 3),
          w: new V3((Math.random() - 0.5) * 22 - speed.y * 1.1, (Math.random() - 0.5) * 22 + speed.x * 1.1, (Math.random() - 0.5) * 14),
        }));
        t = throwDice(letGo, { size: D, walls: WALLS });
      }
      // The tumbling decides. The rules are told what came up.
      go.forEach((d, i) => {
        d.frames = t.frames[i];
        d.rest = t.rest[i];
        d.value = valueOf(d.rest.q);
        game.dice[d.i] = d.value;
      });
      throwing = { t, go, from: performance.now(), knock: 0 };
      if (calm()) landed();
    };
    // a die's number is drawn again before every throw, whatever it shows now (dice-physics.js, "Fair")
    go.forEach((d) => (d.fair = fairStart(d.m.quaternion, Math.random)));
    if (hand || calm()) {
      go.forEach((d) => d.m.quaternion.copy(d.fair));
      hand = null;
      return cast();
    }
    const at = new V3(WALLS.x0 + 1.5, 0.1, FELT + 2.5);
    let left = go.length;
    go.forEach((d, i) => {
      const from = d.m.position.clone(),
        q0 = d.m.quaternion.clone(),
        to = at.clone().add(huddle(i, go.length));
      time.stop(d.run);
      time.run(
        300,
        (k) => {
          const e = easeInOut(k);
          d.m.position.lerpVectors(from, to, e);
          d.m.position.z += Math.sin(Math.PI * k) * 0.5;
          d.m.quaternion.slerpQuaternions(q0, d.fair, e);
        },
        () => --left === 0 && cast(),
        { delay: i * 22 },
      );
    });
  }
  function playThrow(now) {
    if (!throwing) return false;
    const { t, go, from } = throwing,
      at = now - from;
    while (throwing.knock < t.hits.length && t.hits[throwing.knock].t <= at) {
      const h = t.hits[throwing.knock++];
      sfx.clack(h.hard, h.kind === 'felt');
    }
    for (const d of go) {
      poseAt(d.frames, at, d.m.position, d.m.quaternion);
      d.m.position.z += FELT;
    }
    if (at >= t.ms) landed();
    return true;
  }
  function landed() {
    const { go } = throwing;
    throwing = null;
    for (const d of go) {
      d.home = d.rest.p.clone().setZ(FELT + D / 2);
      d.turn = d.rest.q.clone();
      d.squared = false;
      d.m.position.copy(d.home);
      d.m.quaternion.copy(d.turn);
    }
    buzz(5);
    phase = 'play';
    refresh();
    ctx.say(`${game.dice.join(', ')}. ${game.left ? game.left + (game.left === 1 ? ' roll' : ' rolls') + ' left.' : 'No rolls left.'}`);
  }
  // Take a place: the dice that earn it hop one after another while the sum is written, then the next turn.
  function take(place) {
    if (!game || game.worth(place) === null) return;
    phase = 'busy';
    const by = game.now,
      values = [...game.dice],
      stands = spare(values, game.card),
      hop = counted(values, place, stands),
      t = tiles.get(place),
      points = game.worth(place),
      p = plaques[by];
    const said = `${NAMES[place]}: ${points}.`;
    const got = game.put(place);
    // game has moved on; show this player's card until the count is done
    buzz(points ? 12 : 5);
    points >= 25 ? sfx.great() : points ? sfx.keep() : sfx.none();
    for (const o of tiles.values()) if (o !== t && game.cards[by][o.place] === null) (o.aim = 0), quietTile(o);
    t.aim = SUNK;
    t.drawn = '';
    t.body.material = points ? fullMat(people[by].color) : goneMat;
    t.face.redraw((g, w, h) => {
      if (!points) g.globalAlpha = 0.35;
      drawSign(g, place, -w / 2 + 0.13, 0.36, points ? people[by].ink : '');
      g.globalAlpha = 1;
      write(g, points, w / 2 - 0.5, 0, h * 0.7, points ? people[by].ink : '#a9a59c', { most: 0.9 });
    });
    drawButton();
    lightsOn();
    const fixed = FIXED[place],
      step = calm() ? 0 : 130;
    hop.sort((a, b) => dice[a].home.x - dice[b].home.x);
    hop.forEach((i, k) => {
      const d = dice[i],
        z = d.home.z;
      time.after(k * step, () => {
        sfx.count(k);
        if (!fixed) sumLine(hop.slice(0, k + 1).map((j) => values[j]).join(' + ') + (k === hop.length - 1 && hop.length > 1 ? ' = ' + points : ''));
        if (!calm()) time.run(240, (e) => (d.m.position.z = z + Math.sin(Math.PI * e) * 0.55));
      });
    });
    if (fixed && points) sumLine(String(points));
    const counting = hop.length * step + 160;
    const from = p.shown,
      to = game.total(by);
    time.after(counting, () => {
      time.run(Math.min(700, 120 + (to - from) * 14), (k) => {
        const v = Math.round(from + (to - from) * easeOut(k));
        if (v !== p.shown) (p.shown = v), drawPlaque(by);
      }, null, { calm: calm() });
      if (got.extra) {
        // the hundred for another five the same goes on top of the fifty
        sumLine('+' + EXTRA, people[by].deep);
        if (place !== 'five') drawTile(tiles.get('five'));
      }
      if (got.bonus || got.extra) sfx.great();
    });
    ctx.say(`${said}${got.extra ? ` And ${EXTRA} more for another five the same.` : ''} ${people[by].name} has ${to}.`);
    time.after(counting + (calm() ? 500 : 1050) + (got.extra ? 900 : 0), () => (game.over ? finish() : beginTurn(false)));
    ctx.requestRender();
  }
  // an open place at rest again, still on the card of whoever has just played
  function quietTile(t) {
    if (t.place === 'bonus') return;
    t.drawn = '';
    t.face.redraw((g, w, h) => {
      drawSign(g, t.place, -w / 2 + 0.13, 0.36);
      write(g, FIXED[t.place] ?? '', w / 2 - 0.5, 0, h * 0.7, '#d3d0c9', { most: 0.9 });
    });
  }
  function finish() {
    phase = 'over';
    first++;
    const win = game.winners;
    beads.forEach((b, i) => (b.position.x = beadAt(i, beads.length)));
    win.forEach((i) => ((plaques[i].crown = true), drawPlaque(i)));
    drawLeft();
    drawButton();
    lightsOn();
    plaques.forEach((p, i) => (p.aim = win.includes(i) ? UP + 0.08 : SUNK));
    const all = people.map((_, i) => game.total(i));
    sumLine(people.length > 1 ? [...all].sort((a, b) => b - a).filter((v, i, l) => i < 1 || v !== l[i - 1]).join(' > ') : String(all[0]));
    sfx.win();
    if (!calm()) cheer.burst(performance.now());
    if (whose !== win[0]) flipCard(win[0], () => {}); // the winning card, for everyone to see
    ctx.say(`${win.map((i) => people[i].name).join(' and ')} ${people.length === 1 ? 'finished with' : win.length > 1 ? 'tied with' : 'won with'} ${all[win[0]]}.`);
    ctx.requestRender();
  }
  // ── HANDS ──
  function press() {
    sfx.press();
    time.run(190, (k) => (button.cap.position.z = -0.13 * Math.sin(Math.PI * k)), () => (button.cap.position.z = 0));
  }
  function refused(...what) {
    buzz([4, 30, 4]);
    ctx.refuse(...what);
  }
  function push() {
    press();
    if (phase === 'over') return newGame();
    if (phase === 'roll' || phase === 'play') rollNow();
  }
  const ptr = pointer(ctx);
  const things = () => [button, felt, ...dice.map((d) => d.m), ...[...tiles.values()].map((t) => t.g), ...plaques.map((p) => p.g), ...wells];
  const at = (x, y) => ptr.pick(x, y, things())?.userData.pick ?? null;
  // Between rolls, or when it's over, a tap on somebody's score turns the card to theirs, and another turns it back.
  const mayPeek = (i) => people.length > 1 && !peeking && (phase === 'over' ? i !== whose : phase === 'roll' && (i !== whose || whose !== game.now));
  let peeking = false;
  function peek(i) {
    peeking = true;
    sfx.pick();
    flipCard(i === whose ? game.now : i, () => (peeking = false));
  }
  const mayScoop = () => game?.canRoll && (phase === 'roll' || phase === 'play');
  function grabAt(x, y) {
    const p = at(x, y);
    if (!p) return null;
    if (p.button || p.place) return p;
    if (p.die !== undefined) return phase === 'play' || phase === 'roll' ? p : null;
    if (p.felt) return mayScoop() ? p : null;
    if (p.plaque !== undefined) return mayPeek(p.plaque) ? p : null;
    return null;
  }
  const onFloat = (e) => ptr.onZ(e.clientX, e.clientY, FELT + 1.7);
  gestures(ctx, {
    slop: 7,
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    tap: (p) => {
      if (p.button) return push();
      if (p.plaque !== undefined) return peek(p.plaque);
      if (p.place) return phase === 'play' ? (game.worth(p.place) !== null ? take(p.place) : refused(tiles.get(p.place).g)) : phase === 'roll' ? refused(button.cap) : undefined;
      if (p.die !== undefined) return phase === 'play' ? toggle(p.die) : phase === 'roll' ? push() : undefined;
    },
    // a drag that starts on the felt or a loose die scoops up every loose die; let go and they fly
    start: (p) => {
      if (p.button || p.place || p.plaque !== undefined || !mayScoop() || (p.die !== undefined && dice[p.die].well >= 0)) return false;
      hand = { trail: [], go: free(), at: null, shake: 0 };
      hand.go.forEach((d) => time.stop(d.run));
      sfx.pick();
    },
    move: (p, e) => {
      if (!hand) return;
      const to = onFloat(e);
      if (!to) return;
      const now = performance.now();
      inTray(to, D * 1.25);
      if (hand.at && hand.at.distanceTo(to) > 0.35 && now - hand.shake > 95) (hand.shake = now), sfx.clack(0.18);
      hand.at = to;
      hand.trail.push([now, onFloat(e)]);
      while (hand.trail.length > 2 && now - hand.trail[0][0] > 110) hand.trail.shift();
    },
    drop: (p, e, cancelled) => {
      if (!hand) return;
      if (cancelled || !hand.at) {
        hand = null;
        return settleDice();
      }
      const [t0, a] = hand.trail[0],
        [t1, b] = hand.trail.at(-1),
        v = b.clone().sub(a).multiplyScalar(1000 / Math.max(16, t1 - t0)).setZ(0);
      const fast = v.length() > 3 && performance.now() - t1 < 90;
      rollNow(fast ? v : new V3(Math.random() - 0.5, Math.random() - 0.5, 0).normalize().multiplyScalar(9));
    },
  });
  const jiggle = new THREE.Quaternion();
  function carry(now) {
    if (!hand?.at) return false;
    hand.go.forEach((d, i) => {
      const to = hand.at.clone().add(huddle(i, hand.go.length));
      to.x += Math.sin(now / 47 + i * 2) * 0.05;
      to.z += Math.sin(now / 39 + i) * 0.06;
      d.m.position.lerp(to, 0.32);
      d.m.quaternion.multiply(jiggle.setFromAxisAngle(new V3(Math.sin(i + 1), Math.cos(i * 2), 0.4).normalize(), 0.09));
    });
    return true;
  }
  on('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter' || e.key.toLowerCase() === 'r') return e.preventDefault(), push();
    const n = '12345'.indexOf(e.key);
    if (n >= 0 && phase === 'play') toggle([...dice].sort((a, b) => a.well - b.well || a.home.x - b.home.x)[n].i);
  });
  $('again').onclick = () => game && newGame();
  // shorter or longer, keeping what has been played
  $('short').onclick = () => {
    if (game && phase !== 'over' && !game.length(!short)) return refused(rail, left);
    short = !short;
    $('short').setAttribute('aria-pressed', String(short));
    $('turns').textContent = String(short ? SHORT : PLACES.length);
    if (game && phase === 'over') return newGame();
    if (game) buildBeads(), drawLeft();
    ctx.requestRender();
  };

  // before anyone sits down the set just stands there, looking like itself
  buildPlaques();
  drawCard();
  drawLeft();
  drawButton();
  lightsOn();
  dice.forEach((d) => d.m.quaternion.copy((d.turn = facing(d.value))));

  const box3 = new THREE.Box3();
  return {
    bounds() {
      box3.makeEmpty();
      for (const p of [...trayCorners(), ...cardCorners()]) box3.expandByPoint(p);
      box3.min.z = 0;
      box3.max.y += 0.4;
      if (throwing || hand) box3.max.z = Math.max(box3.max.z, 4.2);
      return box3;
    },
    corners: () => [...trayCorners(), ...cardCorners()],
    view: () => ({ el: EL[layout], az: 0 }),
    arrange,
    seat(list) {
      people = list;
      first = 0;
      buildPlaques();
      newGame();
    },
    directTap: (x, y) => !!grabAt(x, y),
    holds: () => !!hand,
    tick(now) {
      let moving = time.tick(now);
      if (playThrow(now)) moving = true;
      if (carry(now)) moving = true;
      if (cheer.tick(now)) moving = true;
      for (const t of [...tiles.values(), ...plaques]) {
        const aim = t.aim ?? 0,
          far = aim - (t.z ?? 0);
        if (Math.abs(far) > 0.002) (t.z = (t.z ?? 0) + far * (calm() ? 1 : 0.28)), (moving = true);
        else t.z = aim;
        t.g.position.z = t.z;
        t.g.rotation.x = t.tip ?? 0;
      }
      // The button's light swells for a moment when it becomes the only thing to do, then stays lit. A light that
      // never rested would keep the whole room drawing, and drawing roughly, for as long as anybody sat thinking.
      const alone = button.ready && (phase === 'roll' || phase === 'over') && ctx.focused;
      if (alone && !button.since) button.since = now;
      if (!alone) button.since = 0;
      const age = alone ? now - button.since : 0,
        want = !button.ready ? 0 : alone ? 0.8 - (age < 2400 && !calm() ? 0.5 * Math.sin((age / 800) * Math.PI) ** 2 : 0) : 0.3;
      if (Math.abs(button.glow.material.opacity - want) > 0.004) (button.glow.material.opacity = want), (moving = true);
      if (alone && age < 2400) moving = true;
      return moving;
    },
    choices() {
      if (!game) return [];
      const list = [];
      if (button.ready) list.push({ id: 'button', label: phase === 'over' ? 'Play again' : `Roll ${game.rolled ? 'the loose dice' : 'five dice'}, ${game.left} left`, act: push });
      if (phase === 'play') {
        dice.forEach((d) => list.push({ id: 'die' + d.i, label: `${d.value}, ${d.well >= 0 ? 'kept. Put it back' : 'loose. Keep it'}`, act: () => toggle(d.i) }));
        PLACES.filter((p) => game.worth(p) !== null).forEach((p) => list.push({ id: p, label: `${NAMES[p]}: take ${game.worth(p)}`, act: () => take(p) }));
      }
      return list;
    },
    point(id) {
      for (const t of tiles.values()) if (t.place !== 'bonus' && game?.card[t.place] === null) t.aim = t.place === id ? UP * 2.2 : game.worth(t.place) ? UP : 0;
      ctx.requestRender();
    },
    save: () => ({ phase, whose, peeking, players: people.map((p) => p.name), now: game?.now, round: game?.round, left: game?.left, dice: dice.map((d) => d.value), rules: game && [...game.dice], shown: dice.map((d) => valueOf(d.m.quaternion)), wells: dice.map((d) => d.well), cards: game?.cards, totals: plaques.map((p) => p.shown), crown: plaques.map((p) => p.crown), layout, short, turns: game?.turns, extras: game?.extras, can: game && PLACES.filter((p) => game.worth(p) !== null), togo: leftShown }),
    targets() {
      group.updateMatrixWorld(true);
      const here = (o, z = 0) => group.worldToLocal(o.localToWorld(new V3(0, 0, z)));
      return {
        button: here(button, 0.2),
        felt: new V3(-2.7, 1.7, FELT),
        ...Object.fromEntries(plaques.map((p, i) => ['plaque' + i, here(p.g, 0.1)])),
        ...Object.fromEntries(dice.map((d) => ['die' + d.i, d.m.position.clone().setZ(d.m.position.z + D * 0.4)])),
        ...Object.fromEntries([...tiles.values()].map((t) => [t.place, here(t.g, 0.1)])),
      };
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
