// Secret Rule, standing in the Garden's room. What can be built and what a rule can say is in secret-rules.js; this
// file is what you see and touch. Local to ctx.group: x across, y away from you, z up, one unit = 10 cm.
//
// Two shelves at the back: everything on the white one follows the rule, everything on the dark one doesn't. Drag
// pieces from the rail onto the plate, or tap them; tap one on the plate and it falls over or gets up. Say which way it
// will go with your own tick or cross, then push the button and the Garden marks it. A right call is a key. A key
// tries the lock: turn the four tiles until they say what the rule is. If something standing there already says no, it
// shakes its head and the key is yours still. If not, the Garden builds the thing that shows you why, or the lock opens.
import * as THREE from 'three';
import { aluminium, box, buzz, gestures, mesh, phys, pointer, porcelain, V3 } from '../../garden/kit.js';
import { MADE, MOST, POSES, SHAPES, Secret, TILES, canStack, holds } from './secret-rules.js';
import { INK, clock, confetti, easeInOut, picture, print, pushButton, roundRect, write } from './parts.js';
import { drawBadge, party } from './players.js';
import { sfx } from './sound.js';

const W = 0.74, // a piece, across
  L = 1.34, // and along
  SLOTS = [-1.46, 0, 1.46].flatMap((x) => [0.52, -0.52].map((y) => [x, y])),
  WIDE = 10,
  HALF = 0.5; // how big a thing is on its shelf at the back
// the two shelves, two across and five deep each
const BACK = { d: 9.9, h: 0.34, front: 1.14, cols: 2, rows: 5, dx: 2.4, dy: 1.74 };
const DESK = { d: 7.8, h: 0.3 },
  RAIL = { y: -0.78, h: 0.16 },
  PLATE = { x: -1.3, y: -2.78, w: 5.1, d: 2.34, h: 0.14 },
  BUTTON = { x: 3.45, y: -2.78, r: 0.94 },
  TILE = { y: -4.98, w: 1.74, h: 1.42, x: (i) => -3.98 + i * 1.86 },
  KEY = { x: 3.78, y: -4.98, r: 0.78 },
  SEAT = { y: -6.82, h: 1.62 };
const railX = (i) => (i - 4) * 1.03 + (Math.floor(i / 3) - 1) * 0.16;
const NAMES = { all: 'all the pieces are', some: 'one or more is', none: 'none is', 1: 'exactly one is', 2: 'exactly two are', 3: 'exactly three are', stand: 'standing', lie: 'lying down', top: 'on top of another' };

export function mount(ctx) {
  const { group, on } = ctx;
  const calm = () => ctx.reduced();
  const NEWGAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 9A8 8 0 1 0 20 14"/><path d="M20 4v5.2h-5.2"/></svg>',
    EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.6-6.4 9.5-6.4 9.5 6.4 9.5 6.4-3.6 6.4-9.5 6.4S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.9"/></svg>',
    LEAD = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.4" r="3.9"/><path d="M2.8 20c.6-3.4 2.9-5.1 6.2-5.1 2 0 3.6.6 4.7 1.8"/><path d="M14.5 18.6l2.2 2.2 4.6-5.4"/></svg>';
  const ui = ctx.controls(
    `<div class="strip"><div class="tools" role="group" aria-label="Game">
<button type="button" id="level" title="How hard the rule is: 1, 2 or 3" aria-label="How hard the rule is: 1"><i></i><i></i><i></i></button>
<button type="button" id="lead" title="Somebody here holds the rule" aria-label="Somebody here holds the rule and marks what is built" aria-pressed="false">${LEAD}</button>
<button type="button" id="tell" title="Show the rule" aria-label="Give up and show the rule">${EYE}</button>
<button type="button" id="again" title="New game" aria-label="New game">${NEWGAME}</button></div></div>`,
    `.strip { gap: 4px; padding: 5px 6px; }
.strip button { height: 44px; min-width: 42px; border-radius: 12px; }
.strip button svg { width: 26px; height: 26px; }
.strip button[hidden] { display: none; }
#level { display: flex; align-items: flex-end; justify-content: center; gap: 3px; padding: 0 8px 13px; }
#level i { width: 5px; border-radius: 3px; background: currentColor; opacity: 0.25; }
#level i:nth-child(1) { height: 7px; } #level i:nth-child(2) { height: 12px; } #level i:nth-child(3) { height: 17px; }
#level i.on { opacity: 1; }
.seats { display: flex; gap: 2px; padding: 0 4px; }
.strip .seats .badge { width: 32px; height: 32px; fill: initial; stroke: initial; }
.strip .seats .badge:nth-child(n + 3), .strip .seats .badge:nth-last-child(n + 3) ~ .badge { margin-left: -16px; }`,
  );
  const $ = (id) => ui.getElementById(id);
  let people = party('two'),
    game = null,
    first = 0,
    level = 1,
    leader = false,
    busy = false,
    waiting = true; // nobody has sat down
  const time = clock(),
    china = porcelain(),
    metal = aluminium(),
    slate = phys(0x3a3f48, { roughness: 0.42, clearcoat: 0.6 }),
    feltMat = new THREE.MeshStandardMaterial({ color: 0x8d99a5, roughness: 0.95 });

  // ── THE PIECES ── three shapes in three materials that nobody could take for a player's color, or for each other
  const grain = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#d9a566';
    g.fillRect(0, 0, 256, 256);
    let seed = 5;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 46; i++) {
      const x = rand() * 256,
        bend = (rand() - 0.5) * 26;
      g.beginPath();
      g.moveTo(x, -4);
      g.bezierCurveTo(x + bend, 80, x - bend, 170, x + bend * 0.4, 260);
      g.strokeStyle = rand() < 0.5 ? '#b67f3f' : '#c48d4c';
      g.globalAlpha = 0.25 + rand() * 0.5;
      g.lineWidth = 1 + rand() * 4;
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  })();
  const MAT = {
    white: phys(0xffffff, { roughness: 0.5, clearcoat: 0.4, emissive: 0xffffff, emissiveIntensity: 0.1 }),
    wood: phys(0xffffff, { map: grain, roughness: 0.55, clearcoat: 0.25 }),
    black: phys(0x24272d, { roughness: 0.34, clearcoat: 0.8 }),
  };
  const CONE = 0.4,
    TIP = Math.atan(CONE / L);
  const turned = (pts) => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), 40).rotateX(Math.PI / 2);
  // each with its base on z = 0
  const GEO = {
    brick: box(W, W, L, 0.055, 3).translate(0, 0, L / 2),
    can: turned([[0, 0], [W / 2 - 0.05, 0], [W / 2, 0.05], [W / 2, L - 0.05], [W / 2 - 0.05, L], [0, L]]),
    cone: turned([[0, 0], [CONE - 0.04, 0], [CONE, 0.04], [0.045, L - 0.03], [0.02, L], [0, L]]),
  };
  const tallness = (p) => (p.up ? L : p.s === 'cone' ? CONE * 2 * Math.cos(TIP) : W);
  // how a piece sits: turned about its own base so that it stands, or lies along x
  const STAND = new THREE.Quaternion(),
    LIE = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.PI / 2),
    SLANT = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.PI / 2 + TIP);
  const turnOf = (p) => (p.up ? STAND : p.s === 'cone' ? SLANT : LIE);
  const baseOf = (p, x, y, z) => (p.up ? new V3(x, y, z) : p.s === 'cone' ? new V3(x - (L / 2) * Math.cos(TIP), y, z + CONE * Math.cos(TIP)) : new V3(x - L / 2, y, z + W / 2));
  function piece(p, parent) {
    const m = mesh(GEO[p.s], MAT[p.m]);
    parent.add(m);
    return { m: p.m, s: p.s, up: p.up, o: m };
  }
  // where everything in a stack at x, y belongs
  function places(stack, x, y, z = 0) {
    return stack.map((p) => {
      const at = baseOf(p, x, y, z);
      z += tallness(p);
      return { p, at, turn: turnOf(p) };
    });
  }
  // stacks with no places of their own yet, set out round the middle
  const SET = { 1: [[0, 0]], 2: [[-0.8, 0], [0.8, 0]], 3: [[-0.8, 0.45], [0.8, 0.45], [0, -0.47]], 4: [[-0.8, 0.45], [0.8, 0.45], [-0.8, -0.47], [0.8, -0.47]], 5: [[-1.46, 0.45], [0, 0.45], [1.46, 0.45], [-0.8, -0.47], [0.8, -0.47]] };
  const tell = (built) => built.map((s) => s.map((p) => `${p.m} ${p.s} ${p.up ? 'standing' : 'lying'}`).join(' with on top a ')).join(', ');

  // ── THE TWO SHELVES ──
  const back = new THREE.Group();
  group.add(back);
  // the marks: a dark tick on white, a white cross on dark
  function tick(g, r, ink, w = 0.3) {
    g.strokeStyle = ink;
    g.lineWidth = r * w;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath(), g.moveTo(-r * 0.62, r * 0.08), g.lineTo(-r * 0.18, r * 0.5), g.lineTo(r * 0.66, -r * 0.5), g.stroke();
  }
  function cross(g, r, ink, w = 0.3) {
    g.strokeStyle = ink;
    g.lineWidth = r * w;
    g.lineCap = 'round';
    const a = r * 0.5;
    g.beginPath(), g.moveTo(-a, -a), g.lineTo(a, a), g.moveTo(a, -a), g.lineTo(-a, a), g.stroke();
  }
  const cells = { true: [], false: [] };
  for (const yes of [true, false]) {
    const s = yes ? -1 : 1,
      w = WIDE / 2 - 0.08,
      slab = mesh(box(w, BACK.d, BACK.h, 0.1, 4), yes ? china : slate),
      sign = print(1.5, 1, 200);
    slab.position.set((s * WIDE) / 4, BACK.d / 2, BACK.h / 2);
    sign.position.set((s * WIDE) / 4, 0.6, BACK.h + 0.005);
    sign.redraw((g) => (yes ? tick(g, 0.56, INK, 0.36) : cross(g, 0.56, '#fff', 0.36)));
    back.add(slab, sign);
    for (let r = 0; r < BACK.rows; r++)
      for (let c = 0; c < BACK.cols; c++) {
        const bed = mesh(box(2.24, 1.6, 0.06, 0.028, 2), feltMat, false);
        bed.position.set((s * WIDE) / 4 + (c - 0.5) * BACK.dx, BACK.front + (r + 0.5) * BACK.dy, BACK.h + 0.01);
        bed.receiveShadow = true;
        back.add(bed);
        cells[yes].push({ at: bed.position.clone().setZ(BACK.h + 0.04), has: null });
      }
  }

  // ── THE DESK ──
  const desk = new THREE.Group();
  group.add(desk);
  const slab = mesh(box(WIDE, DESK.d, DESK.h, 0.1, 4), china);
  slab.position.set(0, -DESK.d / 2, DESK.h / 2);
  const plate = mesh(box(PLATE.w, PLATE.d, PLATE.h, 0.06, 4), feltMat),
    lip = mesh(box(PLATE.w + 0.16, PLATE.d + 0.16, PLATE.h - 0.05, 0.04, 3), metal);
  plate.position.set(PLATE.x, PLATE.y, DESK.h + PLATE.h / 2);
  lip.position.set(PLATE.x, PLATE.y, DESK.h + (PLATE.h - 0.05) / 2);
  plate.userData.pick = { plate: true };
  desk.add(slab, lip, plate);
  const TOP = DESK.h + PLATE.h;
  const button = pushButton(BUTTON.r, { button: true });
  button.position.set(BUTTON.x, BUTTON.y, DESK.h);
  desk.add(button);
  // the rail, one of each to take from
  const rail = mesh(box(WIDE - 0.4, 1.12, RAIL.h, 0.06, 4), phys(0xd9dbe0, { metalness: 0.4, roughness: 0.4 }));
  rail.position.set(0, RAIL.y, DESK.h + RAIL.h / 2);
  desk.add(rail);
  const stock = MADE.flatMap((m) => SHAPES.map((s) => ({ m, s, up: true }))).map((p, i) => {
    const o = piece(p, desk).o,
      reach = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.1, L), new THREE.MeshBasicMaterial({ visible: false }));
    o.position.set(railX(i), RAIL.y, DESK.h + RAIL.h);
    reach.position.copy(o.position).setZ(o.position.z + L / 2);
    reach.userData.pick = o.userData.pick = { stock: i };
    desk.add(reach);
    return { p, o, reach };
  });

  // ── THE LOCK ── four tiles that say a rule, and a key to try it with
  let said = { q: 'some', m: null, s: null, p: null };
  const ORDER = { m: [null, ...MADE], s: [null, ...SHAPES], p: [null, ...POSES] };
  const tiles = ['q', 'm', 's', 'p'].map((what, i) => {
    const g = new THREE.Group(),
      body = mesh(box(TILE.w, TILE.h, 0.24, 0.1, 4), phys(0xfbfaf7, { roughness: 0.34, clearcoat: 0.7 })),
      face = print(TILE.w - 0.1, TILE.h - 0.1, 200),
      bed = mesh(box(TILE.w + 0.1, TILE.h + 0.1, 0.08, 0.035, 2), slate, false);
    face.position.z = 0.123;
    g.add(body, face);
    g.position.set(TILE.x(i), TILE.y, DESK.h + 0.1);
    bed.position.set(TILE.x(i), TILE.y, DESK.h + 0.01);
    g.traverse((o) => (o.userData.pick = { tile: i }));
    desk.add(g, bed);
    return { what, g, face, bed, tip: 0, z: 0, aim: 0 };
  });
  const key = pushButton(KEY.r, { key: true });
  key.position.set(KEY.x, KEY.y, DESK.h);
  desk.add(key);
  // with a person holding the rule: a tick and a cross to mark with, where the tiles were
  const marks = [true, false].map((yes, i) => {
    const g = new THREE.Group(),
      body = mesh(box(3.5, TILE.h, 0.3, 0.12, 4), yes ? china : slate),
      face = print(1.4, 1.2, 180),
      glow = ring(3.5, TILE.h);
    face.position.z = 0.153;
    glow.position.z = -0.08;
    face.redraw((c) => (yes ? tick(c, 0.6, INK, 0.36) : cross(c, 0.6, '#fff', 0.36)));
    g.add(body, face, glow);
    g.position.set(-3.1 + i * 3.72, TILE.y, DESK.h + 0.13);
    g.traverse((o) => (o.userData.pick = { mark: yes }));
    g.visible = false;
    desk.add(g);
    return { yes, g, glow };
  });
  function ring(w, h) {
    const s = new THREE.Shape(),
      hole = new THREE.Path();
    roundPath(s, w / 2 + 0.13, h / 2 + 0.13, 0.2);
    roundPath(hole, w / 2, h / 2, 0.1);
    s.holes.push(hole);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 6), new THREE.MeshBasicMaterial({ color: 0x34c759, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    m.renderOrder = 4;
    return m;
  }
  const FILL = { white: '#ffffff', wood: '#d9a566', black: '#24272d' },
    EDGE = { white: '#8b8f97', wood: '#a8742f', black: '#24272d' };
  // the outline of a piece, standing or lying, its middle at x, y
  function shape(g, s, x, y, k, up, fill, edge) {
    const w = 0.42 * k,
      l = 0.78 * k;
    g.save();
    g.translate(x, y);
    if (!up) g.rotate(s === 'cone' ? Math.PI / 2 + TIP : Math.PI / 2);
    g.beginPath();
    if (s === 'cone') g.moveTo(0, -l / 2), g.lineTo(w * 0.56, l / 2), g.lineTo(-w * 0.56, l / 2), g.closePath();
    else if (s === 'can') {
      const r = w * 0.17;
      g.moveTo(-w / 2, -l / 2 + r);
      g.ellipse(0, -l / 2 + r, w / 2, r, 0, Math.PI, 0);
      g.lineTo(w / 2, l / 2 - r);
      g.ellipse(0, l / 2 - r, w / 2, r, 0, 0, Math.PI);
      g.closePath();
    } else g.rect(-w / 2, -l / 2, w, l);
    g.lineJoin = 'round';
    g.lineWidth = 0.045 * k;
    g.strokeStyle = edge;
    g.fillStyle = fill;
    g.fill();
    g.stroke();
    if (s === 'can') g.beginPath(), g.ellipse(0, -l / 2 + w * 0.17, w / 2, w * 0.17, 0, 0, Math.PI), g.stroke();
    if (s === 'brick') g.beginPath(), g.moveTo(-w / 2, -l / 2 + w * 0.26), g.lineTo(w / 2, -l / 2 + w * 0.26), g.stroke();
    g.restore();
  }
  const SOFT = '#dfe2e7',
    MID = '#9ba0aa';
  function drawTile(t) {
    const v = said[t.what];
    t.face.redraw((g, w, h) => {
      if (v === null) {
        // anything will do
        g.setLineDash([0.13, 0.12]);
        g.lineWidth = 0.05;
        g.strokeStyle = '#c3c7ce';
        roundRect(g, -0.36, -0.36, 0.72, 0.72, 0.14);
        g.stroke();
        return g.setLineDash([]);
      }
      if (t.what === 'q') {
        if (v === 'all') {
          roundRect(g, -0.74, -0.34, 1.48, 0.68, 0.2);
          g.fillStyle = INK;
          g.fill();
          for (const k of [-1, 0, 1]) roundRect(g, k * 0.44 - 0.16, -0.16, 0.32, 0.32, 0.07), (g.fillStyle = '#fff'), g.fill();
        } else write(g, v === 'some' ? '1+' : v === 'none' ? '0' : v, 0, 0, h * 0.86, INK, { most: w * 0.86 });
      } else if (t.what === 'm') {
        g.beginPath();
        g.arc(0, 0, 0.45, 0, 7);
        g.fillStyle = v === 'wood' ? (g.createPattern(grain.image, 'repeat') ?? FILL.wood) : FILL[v];
        if (v === 'wood') {
          g.save();
          g.scale(1 / 170, 1 / 170);
          g.fill();
          g.restore();
        } else g.fill();
        g.lineWidth = 0.05;
        g.strokeStyle = EDGE[v];
        g.stroke();
      } else if (t.what === 's') shape(g, v, 0, 0, 1.35, true, SOFT, INK);
      else if (v === 'top') {
        shape(g, 'brick', 0, 0.36, 0.95, false, SOFT, MID);
        shape(g, 'brick', 0, -0.23, 0.95, true, INK, INK);
        g.fillStyle = INK;
      } else {
        g.fillStyle = MID;
        g.fillRect(-0.6, 0.46, 1.2, 0.05);
        shape(g, 'brick', 0, v === 'stand' ? -0.03 : 0.23, 1.2, v === 'stand', INK, INK);
      }
    });
  }
  // turn a tile on to what comes next
  function turnTile(i, to = undefined) {
    const t = tiles[i],
      list = t.what === 'q' ? TILES.q[level] : ORDER[t.what];
    const v = to !== undefined ? to : list[(list.findIndex((x) => x === said[t.what]) + 1) % list.length];
    if (v === said[t.what]) return;
    said = { ...said, [t.what]: v };
    const flip = [t];
    // where rules are about one thing, saying a second takes the first back
    if (to === undefined && v !== null && t.what !== 'q' && level < 3)
      for (const o of tiles) if (o !== t && o.what !== 'q' && said[o.what] !== null) (said[o.what] = null), flip.push(o);
    // two things at most
    if (to === undefined && v !== null && level === 3 && ['m', 's', 'p'].every((k) => said[k] !== null)) {
      const o = tiles.find((x) => x.what !== 'q' && x !== t);
      (said[o.what] = null), flip.push(o);
    }
    sfx.flap(i);
    for (const o of flip) spin(o);
    drawButtons();
  }
  function spin(t) {
    let done = false;
    time.stop(t.run);
    t.run = time.run(
      240,
      (k) => {
        if (k >= 0.5 && !done) (done = true), drawTile(t);
        t.tip = k < 0.5 ? -Math.PI * k : Math.PI * (1 - k);
      },
      () => (t.tip = 0),
      { calm: calm() },
    );
    ctx.requestRender();
  }

  // ── WHO IS PLAYING ── their keys, and which way they think it will go
  let seats = [];
  function buildSeats() {
    for (const s of seats) desk.remove(s.g);
    const n = people.length,
      gap = 0.12,
      w = n === 1 ? 4.8 : (WIDE - 0.4 - gap * (n - 1)) / n,
      small = n > 2;
    seats = people.map((who, i) => {
      const g = new THREE.Group(),
        body = mesh(box(w, SEAT.h, 0.2, 0.09, 4), phys(who.color, { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 })),
        fw = n === 1 ? w - 0.1 : small ? w - 0.1 : w - 2.6,
        face = print(fw, small ? 0.74 : SEAT.h - 0.08, 160);
      face.position.set(n === 1 ? 0 : small ? 0 : -1.24, small ? 0.4 : 0, 0.102);
      g.add(body, face);
      const calls = n === 1 ? [] : [true, false].map((yes, k) => {
        const c = new THREE.Group(),
          s = small ? 0.72 : 1.08,
          sw = small ? (w - 0.36) / 2 : 1.16,
          b = mesh(box(sw, s, 0.2, 0.08, 3), yes ? china : slate),
          f = print(sw - 0.06, s - 0.06, 200),
          rim = ring(sw, s);
        rim.material.color.set('#ffffff');
        f.position.z = 0.103;
        rim.position.z = 0.09;
        f.redraw((c2) => (yes ? tick(c2, s * 0.4, INK, 0.36) : cross(c2, s * 0.4, '#fff', 0.36)));
        c.add(b, f, rim);
        c.position.set(small ? (k - 0.5) * (sw + 0.12) : w / 2 - 1.96 + k * 1.28, small ? -0.4 : 0, 0.16);
        c.traverse((o) => (o.userData.pick = { say: i, yes }));
        g.add(c);
        return { yes, g: c, rim, face: f, z: 0 };
      });
      g.position.set(n === 1 ? 0 : -(WIDE - 0.4) / 2 + w / 2 + i * (w + gap), SEAT.y, DESK.h);
      face.userData.pick = body.userData.pick = { seat: i };
      const glow = ring(w, SEAT.h);
      glow.position.z = 0.02;
      g.add(glow);
      desk.add(g);
      return { i, g, face, fw, small, calls, glow, z: 0, aim: 0, crown: false, keys: 0 };
    });
    seats.forEach((_, i) => drawSeat(i));
  }
  function keyPicture(g, x, y, r, ink) {
    g.save();
    g.translate(x, y);
    g.strokeStyle = g.fillStyle = ink;
    g.lineWidth = r * 0.34;
    g.beginPath(), g.arc(-r * 0.62, 0, r * 0.5, 0, 7), g.stroke();
    g.fillRect(-r * 0.15, -r * 0.17, r * 1.35, r * 0.34);
    g.fillRect(r * 0.62, 0, r * 0.26, r * 0.55);
    g.fillRect(r * 1.0, 0, r * 0.24, r * 0.42);
    g.restore();
  }
  function drawSeat(i) {
    const s = seats[i],
      who = people[i];
    s.face.redraw((g, w, h) => {
      const b = Math.min(h * 0.96, 1.2),
        x = people.length === 1 ? 0 : -w / 2 + b / 2 + 0.06;
      drawBadge(g, who, x, s.crown ? b * 0.07 : 0, b * (s.crown ? 0.86 : 1), { crown: s.crown });
      if (people.length === 1 || !s.keys) return;
      const r = s.small ? 0.2 : 0.24,
        from = -w / 2 + b + 0.34,
        fit = Math.floor((w / 2 - from) / (r * 2.4)) + 1;
      if (s.keys <= fit) for (let k = 0; k < s.keys; k++) keyPicture(g, from + r * 0.5 + k * r * 2.4, 0, r, who.ink);
      else keyPicture(g, from + r * 0.5, 0, r, who.ink), write(g, s.keys, from + r * 3, 0, h * 0.6, who.ink);
    });
  }

  // ── WHAT IS BEING BUILT ──
  let work = Array(SLOTS.length).fill(null), // a stack in each place on the plate, or nothing
    held = null; // { list, from, at }
  const count = () => work.reduce((n, s) => n + (s?.length ?? 0), 0) + (held?.list.length ?? 0);
  const spotOf = (i) => [PLATE.x + SLOTS[i][0], PLATE.y + SLOTS[i][1]];
  function tagPieces() {
    work.forEach((s, slot) => s?.forEach((p, k) => (p.o.userData.pick = { slot, k })));
  }
  function moveTo(p, at, turn, ms, { high = 0, then, fall = false, delay = 0 } = {}) {
    time.stop(p.run);
    const a = p.o.position.clone(),
      q = p.o.quaternion.clone();
    p.run = time.run(
      ms,
      (k) => {
        const e = fall ? k * k : easeInOut(k);
        p.o.position.lerpVectors(a, at, e);
        p.o.position.z += Math.sin(Math.PI * k) * high;
        p.o.quaternion.slerpQuaternions(q, turn, e);
      },
      then,
      { calm: calm(), delay },
    );
  }
  // everything to where it belongs
  function settle(ms = 200, high = 0.25) {
    work.forEach((stack, i) => {
      if (!stack) return;
      const [x, y] = spotOf(i);
      for (const { p, at, turn } of places(stack, x, y, TOP)) {
        if (p.o.position.distanceTo(at) < 0.002 && Math.abs(p.o.quaternion.dot(turn)) > 0.99999) continue;
        const drop = p.o.position.z - at.z;
        moveTo(p, at, turn, drop > 0.2 ? Math.min(ms, 120 + drop * 60) : ms, { high: drop > 0.2 ? 0 : high, fall: drop > 0.2, then: () => (sfx.disc(0.55), buzz(4)) });
      }
    });
    tagPieces();
    drawButtons();
    ctx.requestRender();
  }
  const freeSlot = (x = PLATE.x, y = PLATE.y) => {
    let best = -1,
      least = Infinity;
    work.forEach((s, i) => {
      if (s) return;
      const [a, b] = spotOf(i),
        d = Math.hypot(a - x, (b - y) * 1.2);
      if (d < least - 1e-6) [best, least] = [i, d];
    });
    return best;
  };
  const onPlate = (p) => Math.abs(p.x - PLATE.x) < PLATE.w / 2 + 0.35 && Math.abs(p.y - PLATE.y) < PLATE.d / 2 + 0.5;
  // Which place would these go to from here: on something flat under them, or the nearest empty place.
  function target(p, list) {
    let best = null,
      least = 0.75;
    work.forEach((s, i) => {
      if (!s) return;
      const [x, y] = spotOf(i),
        d = Math.hypot(x - p.x, (y - p.y) * 1.1);
      if (d < least) (best = i), (least = d);
    });
    if (best !== null) {
      const s = work[best];
      if (canStack(s) && s.length + list.length <= 3) return { slot: best, on: true };
      return { slot: freeSlot(p.x, p.y), slid: best };
    }
    return { slot: freeSlot(p.x, p.y) };
  }
  const topOf = (i) => (work[i] ?? []).reduce((z, p) => z + tallness(p), TOP);
  function place(list, t) {
    // on a point, or on something round, nothing stays: it touches, then slides off
    if (t.slid !== undefined && !calm()) {
      const [a, b] = spotOf(t.slid),
        z = topOf(t.slid);
      sfx.tick();
      work[t.slot] = list;
      for (const { p, at, turn } of places(list, a, b, z)) moveTo(p, at, turn, 110, { fall: true, then: () => settle(260, 0.1) });
      return;
    }
    work[t.slot] = [...(work[t.slot] ?? []), ...list];
    settle();
  }
  const mayBuild = () => !busy && game && ['build', 'first', 'answer'].includes(game.phase);
  function add(i) {
    if (count() >= MOST) return refused(stock[i].o);
    const p = piece({ ...stock[i].p }, desk);
    p.o.position.copy(stock[i].o.position);
    sfx.pick();
    work[freeSlot(PLATE.x - 0.05, PLATE.y + 0.1)] = [p];
    settle(330, 1.3);
  }
  // knock it over, or stand it up; whatever was on it goes with it, or comes down if there's nothing flat to hold it
  function tip(slot, k) {
    const s = work[slot],
      p = s[k];
    p.up = !p.up;
    const above = s.slice(k + 1);
    if (above.length && !holds(p)) {
      work[slot] = s.slice(0, k + 1);
      work[freeSlot(...spotOf(slot))] = above;
    }
    sfx.flap(2);
    settle(230, 0.3);
    ctx.say(`${p.m} ${p.s}, ${p.up ? 'standing' : 'lying down'}.`);
  }
  function takeAway(p) {
    const i = stock.findIndex((s) => s.p.m === p.m && s.p.s === p.s);
    moveTo(p, stock[i].o.position.clone(), STAND, 240, { high: 0.4, then: () => desk.remove(p.o) });
    sfx.tick();
  }
  function clearPlate() {
    work.forEach((s) => s?.forEach((p) => desk.remove(p.o)));
    work = Array(SLOTS.length).fill(null);
  }
  // a copy of something already marked, to change one thing about
  function copy(entry) {
    work.forEach((s) => s?.forEach(takeAway));
    work = Array(SLOTS.length).fill(null);
    const from = back.position.clone().add(entry.g.position).sub(desk.position);
    entry.built.forEach((stack, i) => {
      const slot = entry.slots?.[i] ?? freeSlot(PLATE.x + entry.spots[i][0], PLATE.y + entry.spots[i][1]);
      work[slot] = stack.map((p, k) => {
        const c = piece(p, desk);
        c.o.position.copy(from).add(new V3(entry.spots[i][0] * HALF, entry.spots[i][1] * HALF, 0.4 + k * 0.6));
        return c;
      });
    });
    sfx.pick();
    settle(420, 1.6);
  }

  // ── WHAT HAS BEEN MARKED ──
  let shown = [];
  function room(yes) {
    const l = cells[yes];
    let c = l.find((x) => !x.has);
    if (!c) {
      // all full: the oldest makes way
      c = l.reduce((a, b) => (shown.indexOf(b.has) < shown.indexOf(a.has) ? b : a));
      const old = c.has;
      shown.splice(shown.indexOf(old), 1);
      time.run(260, (k) => old.g.scale.setScalar(HALF * (1 - k) + 0.001), () => back.remove(old.g), { calm: calm() });
    }
    return c;
  }
  function entryFor(built, yes, spots, slots) {
    const g = new THREE.Group(),
      c = room(yes),
      e = { g, built: built.map((s) => s.map(({ m, s: sh, up }) => ({ m, s: sh, up }))), yes, spots, slots, at: c.at, parts: [] };
    c.has = e;
    built.forEach((stack, i) => places(stack.map((p) => piece(p, g)), ...spots[i]).forEach(({ p, at, turn }) => (p.o.position.copy(at), p.o.quaternion.copy(turn), e.parts.push(p))));
    g.traverse((o) => (o.userData.pick = { entry: e }));
    back.add(g);
    shown.push(e);
    return e;
  }
  // put there a piece at a time, as if somebody were building it
  function raise({ built, yes }, then) {
    const e = entryFor(built, yes, SET[built.length]);
    e.g.position.copy(e.at);
    e.g.scale.setScalar(HALF);
    e.parts.forEach((p, i) => {
      const z = p.o.position.z;
      p.o.visible = false;
      time.after(calm() ? 0 : i * 260, () => {
        p.o.visible = true;
        time.run(210, (k) => (p.o.position.z = z + (1 - k * k) * 2.6), () => (sfx.disc(0.6), buzz(4)), { calm: calm() });
        ctx.requestRender();
      });
    });
    time.after((calm() ? 100 : e.parts.length * 260 + 160), () => {
      stamp(e);
      then?.();
    });
    ctx.say(`${yes ? 'This follows the rule' : 'This does not'}: ${tell(built)}.`);
    return e;
  }
  // a tick or a cross pops up over something
  const stampG = new THREE.Group(),
    stampDisc = mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.14, 48).rotateX(Math.PI / 2), china),
    stampFace = print(1.5, 1.5, 170);
  stampFace.position.z = 0.08;
  stampG.add(stampDisc, stampFace);
  stampG.visible = false;
  group.add(stampG);
  function stamp(e, at = null, size = 0.8, hold = 700) {
    const yes = e.yes;
    stampDisc.material = yes ? china : slate;
    stampFace.redraw((g) => (yes ? tick(g, 0.62, INK, 0.34) : cross(g, 0.62, '#fff', 0.34)));
    const p = at ?? back.position.clone().add(e.at).add(new V3(0, 0, 1.5));
    stampG.position.copy(p);
    stampG.rotation.x = 0.6;
    stampG.visible = true;
    time.stop(stampG.run);
    stampG.run = time.run(calm() ? 1 : hold, (k) => stampG.scale.setScalar(size * (k < 0.18 ? 0.2 + (k / 0.18) * 0.95 : k < 0.26 ? 1.15 - ((k - 0.18) / 0.08) * 0.15 : 1)), () => time.after(calm() ? 700 : 0, () => ((stampG.visible = false), ctx.requestRender())));
    yes ? sfx.keep() : sfx.none();
  }

  // ── A TURN ──
  let faceB = '',
    faceK = '';
  function drawButtons() {
    showStrip();
    const p = game?.phase,
      any = count() > 0 && !held,
      can = !busy && game && (p === 'over' || p === 'guess' || (!leader && p === 'build' && any)),
      what = p === 'over' ? 'again' : p === 'guess' ? 'next' : 'mark',
      want = what + (can ? '' : ' off');
    if (want !== faceB) {
      faceB = want;
      const ink = can ? INK : '#cfccc5';
      button.face.redraw((g, w) => {
        const r = w * 0.5;
        if (what === 'again') return picture.again(g, r, ink);
        if (what === 'next') {
          g.strokeStyle = ink;
          g.lineWidth = r * 0.22;
          g.lineCap = g.lineJoin = 'round';
          g.beginPath(), g.moveTo(-r * 0.55, 0), g.lineTo(r * 0.5, 0), g.moveTo(r * 0.1, -r * 0.42), g.lineTo(r * 0.54, 0), g.lineTo(r * 0.1, r * 0.42), g.stroke();
          return;
        }
        g.save(), g.translate(-r * 0.36, -r * 0.02), tick(g, r * 0.42, ink, 0.32), g.restore();
        g.save(), g.translate(r * 0.38, 0), cross(g, r * 0.44, ink, 0.3), g.restore();
      });
    }
    button.ready = !!can;
    const tryIt = !busy && game && (leader ? p === 'answer' : game.mayGuess && (said.m || said.s || said.p || typeof said.q === 'number')),
      wantK = (leader ? 'bell' : 'key') + (tryIt ? '' : ' off');
    if (wantK !== faceK) {
      faceK = wantK;
      key.face.redraw((g, w) => (leader ? bellPicture(g, w * 0.4, tryIt ? INK : '#cfccc5') : keyPicture(g, -w * 0.02, 0, w * 0.27, tryIt ? INK : '#cfccc5')));
    }
    key.ready = !!tryIt;
    const lockOn = !busy && game?.mayGuess;
    tiles.forEach((t) => ((t.aim = lockOn ? 0.1 : -0.06), (t.g.visible = t.bed.visible = !leader)));
    marks.forEach((m) => ((m.g.visible = leader), (m.lit = leader && !busy && ['first', 'build', 'answer'].includes(p) && any)));
    seats.forEach((s) => {
      s.lit = leader && !busy && p === 'guess' && s.i === game.now;
      s.aim = p === 'over' ? (game.winner === s.i ? 0.16 : -0.05) : game && p !== 'first' && s.i === game.now ? 0.1 : -0.05;
      s.calls.forEach((c) => {
        const mine = game?.said[s.i] === c.yes;
        c.aim = mine ? -0.05 : p === 'build' && !busy ? 0.06 : -0.07;
        c.on = mine;
      });
    });
    ctx.requestRender();
  }
  function bellPicture(g, r, ink) {
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(-r * 0.8, r * 0.5);
    g.bezierCurveTo(-r * 0.45, r * 0.2, -r * 0.65, -r * 0.8, 0, -r * 0.8);
    g.bezierCurveTo(r * 0.65, -r * 0.8, r * 0.45, r * 0.2, r * 0.8, r * 0.5);
    g.closePath();
    g.fill();
    g.beginPath(), g.arc(0, r * 0.66, r * 0.2, 0, 7), g.fill();
  }
  function keysShown() {
    seats.forEach((s, i) => game.tokens[i] !== s.keys && ((s.keys = game.tokens[i]), drawSeat(i)));
  }
  function newGame() {
    time.clear();
    cheer.end();
    stampG.visible = false;
    waiting = false;
    held = null;
    clearPlate();
    shown.forEach((e) => back.remove(e.g));
    shown = [];
    for (const l of Object.values(cells)) l.forEach((c) => (c.has = null));
    game = new Secret({ players: people.length, first: first % people.length, level, leader });
    seats.forEach((s, i) => ((s.crown = false), (s.keys = 0), drawSeat(i)));
    said = { q: TILES.q[level][level === 1 ? 1 : 0], m: null, s: null, p: null };
    tiles.forEach((t) => ((t.tip = 0), drawTile(t)));
    busy = true;
    drawButtons();
    const start = [...game.shown];
    const next = (i) => {
      if (i < start.length) return raise(start[i], () => time.after(calm() ? 100 : 420, () => next(i + 1)));
      ready();
    };
    time.after(200, () => next(0));
  }
  function ready() {
    busy = false;
    drawButtons();
    const who = people[game.now].name,
      p = game.phase;
    if (p === 'build') ctx.say(`${who}, build something.`);
    if (p === 'guess') ctx.say(leader ? `${who}, say what you think the rule is, or pass.` : `${who}, name the rule, or pass.`);
    if (p === 'first') ctx.say('Whoever holds the rule builds one that follows it and one that does not.');
    if (p === 'answer') ctx.say('Whoever holds the rule rings the bell, or builds something that shows it is wrong.');
  }
  const builtNow = () => work.flatMap((s, i) => (s ? [Object.assign(s.map(({ m, s: sh, up }) => ({ m, s: sh, up })), { slot: i })] : []));
  function markIt(yes = null) {
    const built = builtNow();
    if (!built.length) return;
    const did = game.mark(built.map((s) => [...s]), yes);
    if (!did) return;
    busy = true;
    drawButtons();
    buzz(12);
    ctx.say(`${did.yes ? 'Yes' : 'No'}. ${tell(built)}.${did.right.length ? ' A key for ' + did.right.map((i) => people[i].name).join(' and ') + '.' : ''}`);
    stamp(did, desk.position.clone().add(new V3(PLATE.x, PLATE.y, TOP + 2)), 1.25, 900);
    time.after(calm() ? 700 : 900, () => {
      did.right.length && sfx.great();
      keysShown();
      // off it goes to its shelf
      const slots = built.map((s) => s.slot),
        xs = slots.map((i) => SLOTS[i][0]),
        ys = slots.map((i) => SLOTS[i][1]),
        mx = (Math.min(...xs) + Math.max(...xs)) / 2,
        my = (Math.min(...ys) + Math.max(...ys)) / 2;
      const e = entryFor(built, did.yes, slots.map((i) => [SLOTS[i][0] - mx, SLOTS[i][1] - my]), slots);
      clearPlate();
      const from = desk.position.clone().sub(back.position).add(new V3(PLATE.x + mx, PLATE.y + my, TOP));
      time.run(
        560,
        (k) => {
          const s = easeInOut(k);
          e.g.position.lerpVectors(from, e.at, s);
          e.g.position.z += Math.sin(Math.PI * k) * 2.4;
          e.g.scale.setScalar(1 + (HALF - 1) * s);
        },
        () => (sfx.put(), ready()),
        { calm: calm() },
      );
    });
  }
  function tryLock() {
    if (leader) {
      if (!game.right()) return;
      return win();
    }
    const did = game.guess({ ...said });
    if (!did) return;
    buzz(10);
    if (did.against !== undefined) {
      // something standing there already says no: it shakes its head, and nothing is spent
      const x = game.shown[did.against],
        e = shown.find((s) => s.yes === x.yes && tell(s.built) === tell(x.built));
      sfx.none();
      ctx.say(`It can't be that: ${tell(x.built)} ${x.yes ? 'follows' : 'does not follow'} the rule.`);
      if (e) shakeHead(e);
      return ctx.refuse(...tiles.map((t) => t.g));
    }
    keysShown();
    busy = true;
    drawButtons();
    if (did.won) return time.after(200, win);
    sfx.press();
    ctx.refuse(key);
    ctx.say('No. Look.');
    time.after(420, () => raise(did.reply, () => time.after(calm() ? 700 : 700, ready)));
  }
  function shakeHead(e) {
    const { x, y, z } = e.at;
    time.stop(e.run);
    e.run = time.run(
      1300,
      (k) => {
        e.g.position.set(x + Math.sin(k * 34) * 0.16 * (1 - k), y, z + Math.sin(Math.PI * Math.min(1, k * 1.6)) * 0.7);
        e.g.scale.setScalar(HALF * (1 + Math.sin(Math.PI * k) * 0.35));
      },
      () => (e.g.position.copy(e.at), e.g.scale.setScalar(HALF)),
      { calm: false },
    );
    ctx.requestRender();
  }
  function win() {
    busy = false;
    first++;
    const s = seats[game.winner];
    s.crown = true;
    drawSeat(s.i);
    drawButtons();
    ctx.say(`${people[s.i].name} has it.${leader ? '' : ' The rule: ' + ruleText(said) + '.'}`); // the tiles stay as they were turned: that says it
    sfx.bell();
    time.after(300, sfx.win);
    if (!calm()) cheer.burst(performance.now());
    // everything that follows it takes a bow
    shown.filter((e) => e.yes).forEach((e, i) => time.run(700, (k) => (e.g.position.z = e.at.z + Math.abs(Math.sin(Math.PI * 2 * k)) * 0.8 * (1 - k * 0.5)), () => e.g.position.copy(e.at), { delay: i * 90, calm: calm() }));
  }
  const ruleText = (r) => `${NAMES[r.q]} ${[r.m, r.s ? r.s : 'piece', r.p && NAMES[r.p]].filter(Boolean).join(' ')}`.replace('are ', 'are: ').replace('is ', 'is: ');
  // the tiles turn to a rule
  function say(rule) {
    tiles.forEach((t, i) => time.after(i * 120, () => turnTile(i, rule[t.what])));
  }
  const cheer = confetti(['#DC143C', '#4169E1', '#FFD700', '#4CBB17', '#FF7F00', '#ffffff'], { width: 10, top: 8 });
  group.add(cheer.mesh);

  // ── HANDS ──
  const ptr = pointer(ctx);
  function refused(...what) {
    buzz([4, 30, 4]);
    ctx.refuse(...what);
  }
  function press(b) {
    sfx.press();
    time.run(190, (k) => (b.cap.position.z = -0.13 * Math.sin(Math.PI * k)), () => (b.cap.position.z = 0));
  }
  function push() {
    press(button);
    if (game.phase === 'over') return newGame();
    if (game.phase === 'guess') return game.pass(), ready();
    markIt();
  }
  const parts = () => work.flatMap((s) => s?.map((p) => p.o) ?? []);
  function grabAt(x, y) {
    if (!game || busy) return null;
    const p = ptr.pick(x, y, [button, key, plate, ...stock.flatMap((s) => [s.o, s.reach]), ...parts(), ...(leader ? marks.map((m) => m.g) : tiles.map((t) => t.g)), ...seats.map((s) => s.g), ...shown.map((e) => e.g)])?.userData.pick;
    if (!p) return null;
    if (p.button) return button.ready ? p : null;
    if (p.key) return key.ready || !leader ? p : null;
    if (p.tile !== undefined) return game.mayGuess ? p : null;
    if (p.mark !== undefined) return marks[0].lit ? p : null;
    if (p.say !== undefined) return game.phase === 'build' ? p : null;
    if (p.seat !== undefined) return seats[p.seat].lit ? p : null;
    if (p.stock !== undefined || p.slot !== undefined || p.entry) return mayBuild() ? p : null;
    return null;
  }
  const over = (e) => ptr.onZ(e.clientX, e.clientY, TOP + 0.7)?.sub(desk.position) ?? null;
  gestures(ctx, {
    slop: 8,
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    tap(p) {
      if (p.button) return push();
      if (p.key) return key.ready ? (press(key), tryLock()) : refused(key);
      if (p.tile !== undefined) return turnTile(p.tile);
      if (p.mark !== undefined) return markIt(p.mark);
      if (p.say !== undefined) return game.say(p.say, p.yes), sfx.pick(), drawButtons();
      if (p.seat !== undefined) return game.ask() && (keysShown(), sfx.pick(), ready());
      if (p.stock !== undefined) return add(p.stock);
      if (p.slot !== undefined) return tip(p.slot, p.k);
      if (p.entry) return copy(p.entry);
    },
    start(p) {
      if (p.stock !== undefined) {
        if (count() >= MOST) return refused(stock[p.stock].o), false;
        const q = piece({ ...stock[p.stock].p }, desk);
        q.o.position.copy(stock[p.stock].o.position);
        held = { list: [q], at: null };
      } else if (p.slot !== undefined) {
        const s = work[p.slot];
        held = { list: s.slice(p.k), at: null };
        work[p.slot] = p.k ? s.slice(0, p.k) : null;
        tagPieces();
      } else return false;
      held.list.forEach((q) => time.stop(q.run));
      sfx.pick();
      drawButtons();
    },
    move(p, e) {
      if (!held) return;
      const at = over(e);
      if (at) held.at = at;
    },
    drop(p, e, cancelled) {
      if (!held) return;
      const { list, at } = held;
      held = null;
      if (cancelled || !at || !onPlate(at)) list.forEach(takeAway), drawButtons();
      else place(list, target(at, list));
    },
  });
  // what's in a hand hangs over where it would land, or under the finger
  function carry() {
    if (!held?.at) return false;
    let { x, y } = held.at,
      z = TOP + 0.9;
    if (onPlate(held.at)) {
      const t = target(held.at, held.list);
      [x, y] = spotOf(t.slid ?? t.slot);
      z = topOf(t.slid ?? t.slot) + 0.34;
    }
    let moving = false;
    for (const { p, at, turn } of places(held.list, x, y, z)) {
      if (p.o.position.distanceTo(at) > 0.004) (moving = true), p.o.position.lerp(at, 0.42);
      p.o.quaternion.slerp(turn, 0.4);
    }
    return moving;
  }
  on('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && button.ready) e.preventDefault(), push();
  });
  const fresh = () => !game || game.phase === 'over' || (game.shown.every((x) => x.by === null) && !game.tries);
  function showLevel() {
    [...$('level').children].forEach((x, i) => x.classList.toggle('on', i < level));
    $('level').setAttribute('aria-label', `How hard the rule is: ${level}`);
  }
  // how hard, and who holds the rule, can be chosen until somebody has built something; after that there's the eye
  function showStrip() {
    const f = fresh();
    $('level').hidden = !f || leader;
    $('lead').hidden = !f;
    $('tell').hidden = f || leader;
  }
  showLevel();
  $('again').onclick = () => game && ((first += game.phase === 'over' ? 0 : 1), newGame());
  // a different kind of rule means a new game, so not once this one is under way
  $('level').onclick = () => {
    if (!fresh()) return refused(...tiles.map((t) => t.g));
    level = (level % 3) + 1;
    showLevel();
    if (game) newGame();
  };
  $('lead').onclick = () => {
    if (!fresh()) return refused(...seats.map((s) => s.g));
    leader = !leader;
    $('lead').setAttribute('aria-pressed', String(leader));
    if (game) newGame();
  };
  $('tell').onclick = () => {
    if (!game || busy || leader || !game.giveUp()) return;
    first++;
    sfx.none();
    ctx.say(`The rule: ${ruleText(game.rule)}.`);
    say(game.rule);
    drawButtons();
  };

  buildSeats();
  tiles.forEach(drawTile);
  drawButtons();
  // before anybody sits down: one that follows, one that doesn't, and something half built
  {
    const put = (yes, built) => {
      const e = entryFor(built, yes, SET[built.length]);
      e.g.position.copy(e.at), e.g.scale.setScalar(HALF);
    };
    put(true, [[{ m: 'wood', s: 'brick', up: false }, { m: 'black', s: 'cone', up: true }], [{ m: 'white', s: 'can', up: true }]]);
    put(false, [[{ m: 'black', s: 'brick', up: true }], [{ m: 'wood', s: 'can', up: false }]]);
    work[2] = [piece({ m: 'wood', s: 'brick', up: false }, desk), piece({ m: 'white', s: 'cone', up: true }, desk)];
    work[5] = [piece({ m: 'black', s: 'can', up: true }, desk)];
    work.forEach((s, i) => s && places(s, ...spotOf(i), TOP).forEach(({ p, at, turn }) => (p.o.position.copy(at), p.o.quaternion.copy(turn))));
  }

  // ── HOW IT STANDS ── on a wide screen the shelves are beside the desk; otherwise behind it
  let layout = 'tall';
  const EL = { tall: 1.02, wide: 1.02 };
  function arrange(how) {
    layout = how === 'wide' && innerWidth / innerHeight >= 1.25 ? 'wide' : 'tall';
    if (layout === 'wide') back.position.set(-WIDE / 2 - 0.15, 0, 0), desk.position.set(WIDE / 2 + 0.15, DESK.d + 0.5, 0);
    else back.position.set(0, 0, 0), desk.position.set(0, -0.15, 0);
    cheer.mesh.position.set(0, layout === 'wide' ? 4 : 1, 0);
    group.updateMatrixWorld(true);
  }
  arrange('tall');
  const corners = () => {
    const d = desk.position,
      b = back.position;
    return [-1, 1].flatMap((s) => [new V3(b.x + (s * WIDE) / 2, b.y, 0), new V3(b.x + (s * WIDE) / 2, b.y + BACK.d, BACK.h + 0.7), new V3(d.x + (s * WIDE) / 2, d.y, DESK.h), new V3(d.x + (s * WIDE) / 2, d.y - DESK.d, 0), new V3(d.x + (s * WIDE) / 2, d.y - DESK.d, DESK.h)]);
  };
  const all = new THREE.Box3();
  return {
    bounds() {
      all.makeEmpty();
      for (const p of corners()) all.expandByPoint(p);
      all.min.z = 0;
      all.max.z = 2;
      return all;
    },
    corners,
    arrange,
    view: () => ({ el: EL[layout], az: 0 }),
    seat(list) {
      const same = !waiting && list.map((p) => p.name).join() === people.map((p) => p.name).join();
      people = list;
      if (!same) first = 0;
      buildSeats();
      newGame();
    },
    directTap: (x, y) => !!grabAt(x, y),
    holds: () => !!held,
    tick(now) {
      let moving = time.tick(now);
      if (cheer.tick(now)) moving = true;
      if (carry()) moving = true;
      const ease = (o, key2, aim, rate = 0.28) => {
        const far = aim - o[key2];
        if (Math.abs(far) > 0.002) (o[key2] += far * (calm() ? 1 : rate)), (moving = true);
        else o[key2] = aim;
      };
      for (const t of tiles) ease(t, 'z', t.aim), (t.g.position.z = DESK.h + 0.1 + t.z), (t.g.rotation.x = t.tip);
      for (const s of seats) {
        ease(s, 'z', s.aim);
        s.g.position.z = DESK.h + s.z;
        for (const c of s.calls) {
          ease(c, 'z', c.aim ?? 0);
          c.g.position.z = 0.16 + c.z;
          const want = c.on ? 1 : 0,
            faint = s.calls.some((o) => o.on) && !c.on ? 0.25 : 1; // the one not chosen fades
          if (c.rim.material.opacity !== want || c.face.material.opacity !== faint) (c.rim.material.opacity = want), (c.face.material.opacity = faint), (moving = true);
        }
      }
      // green lights swell for a moment when they come on, then stay lit, so the room can rest
      const glow = (o, lit, m, full = 0.9) => {
        lit = lit && ctx.focused;
        if (lit && !o.since) o.since = now;
        if (!lit) o.since = 0;
        const age = lit ? now - o.since : 0,
          want = lit ? full - (age < 2400 && !calm() ? 0.55 * Math.sin((age / 800) * Math.PI) ** 2 : 0) : 0;
        if (Math.abs(m.material.opacity - want) > 0.004) (m.material.opacity = want), (moving = true);
        if (lit && age < 2400) moving = true;
      };
      glow(button, button.ready, button.glow, 0.8);
      glow(key, key.ready, key.glow, 0.8);
      for (const m of marks) glow(m, m.lit, m.glow);
      for (const s of seats) glow(s, s.lit, s.glow);
      return moving;
    },
    choices() {
      if (!game || busy) return [];
      const list = [];
      if (button.ready) list.push({ id: 'button', label: { over: 'Play again', guess: 'Pass' }[game.phase] ?? 'Mark it', act: push });
      if (mayBuild()) {
        if (count() < MOST) stock.forEach((s, i) => list.push({ id: 'stock' + i, label: `Add a ${s.p.m} ${s.p.s}`, act: () => add(i) }));
        work.forEach((s, slot) => s?.forEach((p, k) => {
          list.push({ id: `turn${slot}${k}`, label: `${p.m} ${p.s}, ${p.up ? 'standing. Lay it down' : 'lying. Stand it up'}`, act: () => tip(slot, k) });
          if (k === s.length - 1) {
            const on2 = work.findIndex((o, j) => j !== slot && o && canStack(o));
            if (on2 >= 0) list.push({ id: `on${slot}`, label: `Put the ${p.m} ${p.s} on the ${work[on2].at(-1).m} ${work[on2].at(-1).s}`, act: () => ((work[slot] = s.length > 1 ? s.slice(0, -1) : null), place([p], { slot: on2, on: true })) });
            list.push({ id: `off${slot}`, label: `Take the ${p.m} ${p.s} away`, act: () => ((work[slot] = s.length > 1 ? s.slice(0, -1) : null), takeAway(p), tagPieces(), drawButtons()) });
          }
        }));
      }
      if (game.phase === 'build') seats.forEach((s) => s.calls.forEach((c) => list.push({ id: `say${s.i}${c.yes}`, label: `${people[s.i].name} says ${c.yes ? 'yes' : 'no'}${c.on ? ', chosen' : ''}`, act: () => (game.say(s.i, c.yes), drawButtons()) })));
      if (game.mayGuess) {
        tiles.forEach((t, i) => list.push({ id: 'tile' + i, label: `${['How many', 'What it is made of', 'Shape', 'How it lies'][i]}: ${said[t.what] === null ? 'any' : (NAMES[said[t.what]] ?? said[t.what])}. Change it`, act: () => turnTile(i) }));
        if (key.ready) list.push({ id: 'key', label: `Try the rule: ${ruleText(said)}`, act: tryLock });
      }
      if (leader) {
        if (marks[0].lit) list.push({ id: 'yes', label: 'It follows the rule', act: () => markIt(true) }, { id: 'no', label: 'It does not follow the rule', act: () => markIt(false) });
        if (game.phase === 'guess') list.push({ id: 'ask', label: `${people[game.now].name} names the rule out loud`, act: () => game.ask() && (keysShown(), ready()) });
        if (key.ready) list.push({ id: 'bell', label: 'That is the rule', act: tryLock });
      }
      return list;
    },
    save: () => ({
      phase: game?.phase ?? 'wait', busy, layout, level, leader, players: people.map((p) => p.name), now: game?.now, rule: game?.rule, shownRules: game?.shown.length, tokens: game && [...game.tokens], keys: seats.map((s) => s.keys), said: { ...said }, called: game && [...game.said],
      work: work.map((s) => s?.map((p) => [p.m, p.s, p.up]) ?? null), count: count(), shown: shown.map((e) => ({ yes: e.yes, built: e.built, x: +e.g.position.x.toFixed(2), y: +e.g.position.y.toFixed(2), z: +e.g.position.z.toFixed(2) })), button: button.ready, key: key.ready, marks: !!marks[0].lit, winner: game?.winner, crown: seats.map((s) => s.crown), held: !!held,
      parts: work.flatMap((s) => s?.map((p) => ({ up: p.up, x: +p.o.position.x.toFixed(2), y: +p.o.position.y.toFixed(2), z: +p.o.position.z.toFixed(2) })) ?? []),
    }),
    targets() {
      group.updateMatrixWorld(true);
      const d = desk.position,
        o = { button: new V3(BUTTON.x, BUTTON.y, DESK.h + 0.2).add(d), key: new V3(KEY.x, KEY.y, DESK.h + 0.2).add(d), away: new V3(PLATE.x, 0.7, DESK.h).add(d) };
      stock.forEach((s, i) => (o['stock' + i] = s.o.position.clone().add(new V3(0, -W / 2, L * 0.4)).add(d)));
      SLOTS.forEach((_, i) => (o['slot' + i] = new V3(...spotOf(i), TOP + 0.7).add(d)));
      work.forEach((s, i) => s?.forEach((p, k) => (o[`piece${i}${k}`] = p.up ? p.o.getWorldPosition(new V3()).applyMatrix4(group.matrixWorld.clone().invert()).add(new V3(0, p.s === 'cone' ? -CONE * 0.6 : -W / 2, L * 0.4)) : p.o.localToWorld(p.s === 'cone' ? new V3(-CONE * 0.6, 0, L * 0.25) : new V3(-W / 2, 0, L * 0.4)).applyMatrix4(group.matrixWorld.clone().invert()))));
      tiles.forEach((t, i) => (o['tile' + i] = new V3(TILE.x(i), TILE.y, DESK.h + 0.3).add(d)));
      marks.forEach((m) => (o['mark' + m.yes] = m.g.position.clone().add(new V3(0, 0, 0.15)).add(d)));
      seats.forEach((s) => ((o['seat' + s.i] = s.g.position.clone().add(new V3(s.small || people.length === 1 ? 0 : -1.6, s.small ? 0.4 : 0, 0.12)).add(d)), s.calls.forEach((c) => (o[`say${s.i}${c.yes}`] = s.g.position.clone().add(c.g.position).add(new V3(0, 0, 0.12)).add(d)))));
      shown.forEach((e, i) => (o['shown' + i] = e.g.localToWorld(new V3(e.spots[0][0], e.spots[0][1], 0.3)).applyMatrix4(group.matrixWorld.clone().invert())));
      return o;
    },
    // for a test: a rule of its own
    stage({ rule } = {}) {
      if (rule) {
        game.rule = rule;
        game.shown = game.shown.filter(() => false);
        shown.forEach((e) => back.remove(e.g));
        shown = [];
        for (const l of Object.values(cells)) l.forEach((c) => (c.has = null));
      }
      ctx.requestRender();
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
function roundPath(s, x, y, r) {
  s.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false).lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false).lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false).lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
}
