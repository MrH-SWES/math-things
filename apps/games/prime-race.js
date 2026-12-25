// Prime Race, standing in the Garden's room. The rules are in race-rules.js, the cards' pictures in race-cards.js,
// the ten-sided dice in ten.js; this file is what you see and touch. Local to ctx.group: x across, y away from you,
// z up, one unit = 10 cm.
//
// A hundred steps up a flight of stairs, ten to a stair, so ten more is always straight up; 0 is the floor in front
// and 101 the landing at the top. Every step carries what it is made of: a lens for each 2, a triangle for each 3, a
// five- or seven-sided piece for each 5 or 7, and a coal for a bigger prime. Primes past ten burn, and give a card.
// Roll, tap one of your two runners, and every step one of your numbers could take it to rises with a sign on it:
// +4, ×4. Tap one and go. What else can be used is raised or ringed in green: a runner, a kept card, the pack.
import * as THREE from 'three';
import { aluminium, box, buzz, gestures, mesh, phys, pointer, porcelain, V3 } from '../../garden/kit.js';
import { HOME, KEEP, PACK, Race, burns, factors, isPrime } from './race-rules.js';
import { CARD, TELL, raceCards } from './race-cards.js';
import { diceTray } from './dice-tray.js';
import { tenDie, tenShape } from './ten.js';
import { INK, clock, confetti, easeInOut, easeOut, picture, print, pushButton, roundRect, write } from './parts.js';
import { drawBadge, party } from './players.js';
import { sfx } from './sound.js';

const PX = 0.98, // one step to the next, across
  PY = 0.98, // and up a stair
  RISE = 0.25,
  TILE = { w: 0.91, d: 0.91, h: 0.2 },
  FLOOR = 0.26, // the top of the floor in front
  LOW = 0.44, // the top of the first stair
  WIDE = 10.3,
  APRON = 1.25, // the floor's depth
  TOP = 1.3, // and the landing's
  DEEP = APRON + 10 * PY + TOP,
  TOPZ = LOW + 10 * RISE;
const col = (n) => (n - 1) % 10,
  stair = (n) => Math.floor((n - 1) / 10),
  stepX = (n) => (n < 1 ? -4.2 : n >= HOME ? -3.6 : (col(n) - 4.5) * PX),
  stepY = (n) => (n < 1 ? APRON / 2 : n >= HOME ? DEEP - TOP / 2 : APRON + stair(n) * PY + PY / 2 + 0.02),
  stepZ = (n) => (n < 1 ? FLOOR + 0.02 : n >= HOME ? TOPZ + 0.09 : LOW + stair(n) * RISE + 0.09);
// the desk: dice, button, pack and everybody's kept cards. Its own corner is the middle of its far edge.
const DESK = { d: 6.3, h: 0.3 },
  R = 0.78, // a die, from the middle to a point
  RIM = 0.24,
  WALLS = { x0: -2.62, x1: 2.5, y0: -3.6, y1: -1.2 },
  BUTTON = { x: 3.98, y: -2.4, r: 0.86 },
  PACKAT = { x: -4.0, y: -2.4 },
  RACKS = { y: -5.12, h: 2.02 };
const EMBER = ['#ffcf6b', '#ff9a1f', '#e35a00'],
  MADE = { 2: '#4a505a', 3: '#a8652a', 5: '#157f7d', 7: '#8b3a75' };

export function mount(ctx) {
  const { group, on } = ctx;
  const calm = () => ctx.reduced();
  const NEWGAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 9A8 8 0 1 0 20 14"/><path d="M20 4v5.2h-5.2"/></svg>';
  const RUNNERS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.2" r="4.4"/><path d="M6 20.5c.6-3.6 2.8-5.4 6-5.4s5.4 1.8 6 5.4z"/></svg>';
  const ui = ctx.controls(
    `<div class="strip"><div class="tools" role="group" aria-label="Game">
<button type="button" id="short" title="Both runners home wins, or a short game: the first one home" aria-label="Short game: the first runner home wins" aria-pressed="false">${RUNNERS}<b id="many">2</b></button>
<button type="button" id="again" title="New game" aria-label="New game">${NEWGAME}</button></div></div>`,
    `.strip { gap: 6px; padding: 5px 8px; }
.strip button { height: 44px; min-width: 44px; border-radius: 12px; }
.strip #again svg, .strip #short svg { width: 26px; height: 26px; }
#short { display: flex; align-items: center; gap: 4px; padding: 0 9px; }
#short b { font-size: 17px; font-weight: 800; min-width: 0.8em; text-align: center; }
.seats { display: flex; gap: 2px; padding: 0 6px; }
.strip .seats .badge { width: 34px; height: 34px; fill: initial; stroke: initial; }`,
  );
  const $ = (id) => ui.getElementById(id);
  let people = party('two'),
    race = null,
    first = 0,
    short = false,
    // wait · roll · move · show (a card is up) · pick (choose what it's done to) · busy · over
    phase = 'wait',
    sel = 0, // which of your runners the signs are for
    out = null; // the kept card held out to be played
  const time = clock(),
    china = porcelain(),
    metal = aluminium();

  // ── THE STAIRS ──
  const slabAt = (w, d, h, y) => {
    const m = mesh(box(w, d, h, 0.06, 3), china);
    m.position.set(0, y, h / 2);
    const nose = mesh(box(w + 0.02, 0.07, 0.07, 0.025), metal, false);
    nose.position.set(0, y - d / 2 + 0.03, h - 0.02);
    group.add(m, nose);
  };
  slabAt(WIDE, APRON, FLOOR, APRON / 2);
  for (let s = 0; s < 10; s++) slabAt(WIDE, PY + 0.02, LOW + s * RISE, APRON + s * PY + PY / 2);
  slabAt(WIDE, TOP, TOPZ, DEEP - TOP / 2);
  // The steps. Two kinds of body, and one sheet of faces cut from a single picture, so a hundred of them cost little.
  const kinds = {
    steel: { mat: new THREE.MeshPhysicalMaterial({ color: 0xe4e8ee, metalness: 0.12, roughness: 0.36, clearcoat: 0.6, emissive: 0xdfe6f0, emissiveIntensity: 0.12 }), list: [] },
    prime: { mat: phys(0xd2691a, { roughness: 0.3, clearcoat: 1 }), list: [] },
  };
  for (let n = 1; n < HOME; n++) kinds[burns(n) ? 'prime' : 'steel'].list.push(n);
  const bodyGeo = box(TILE.w, TILE.d, TILE.h, 0.07, 3);
  for (const k of Object.values(kinds)) {
    k.mesh = new THREE.InstancedMesh(bodyGeo, k.mat, k.list.length);
    k.mesh.castShadow = k.mesh.receiveShadow = true;
    k.mesh.frustumCulled = false;
    group.add(k.mesh);
  }
  const CELL = 150;
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = CELL * 10;
  const pen = sheet.getContext('2d'),
    sheetMap = new THREE.CanvasTexture(sheet);
  sheetMap.colorSpace = THREE.SRGBColorSpace;
  sheetMap.anisotropy = 8;
  function drawStep(n) {
    pen.setTransform(CELL / TILE.w, 0, 0, CELL / TILE.d, (col(n) + 0.5) * CELL, (stair(n) + 0.5) * CELL);
    if (burns(n)) {
      const [a, b, c] = EMBER,
        glow = pen.createRadialGradient(0, 0.02, 0.05, 0, 0.02, 0.6);
      glow.addColorStop(0, a);
      glow.addColorStop(0.55, b);
      glow.addColorStop(1, c);
      roundRect(pen, -0.4, -0.4, 0.8, 0.8, 0.09);
      pen.fillStyle = glow;
      pen.fill();
      flame(pen, 0, -0.21, 0.34);
      return write(pen, n, 0, 0.2, 0.46, '#4a1700', { most: 0.76 });
    }
    const f = factors(n),
      s = f.length === 1 ? 0.27 : Math.min(0.2, 0.78 / f.length);
    f.forEach((p, i) => piece(pen, p, (i - (f.length - 1) / 2) * s, -0.23, s * 0.92));
    write(pen, n, 0, 0.17, 0.5, INK, { most: 0.8 });
  }
  const facesGeo = new THREE.BufferGeometry();
  {
    const uv = [],
      index = [];
    for (let n = 1; n < HOME; n++) {
      const u = col(n) / 10,
        v = 1 - stair(n) / 10,
        k = (n - 1) * 4;
      uv.push(u, v - 0.1, u + 0.1, v - 0.1, u + 0.1, v, u, v);
      index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    facesGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(100 * 12), 3));
    facesGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    facesGeo.setIndex(index);
  }
  const faces = new THREE.Mesh(facesGeo, new THREE.MeshBasicMaterial({ map: sheetMap, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  faces.frustumCulled = false;
  faces.renderOrder = 2;
  group.add(faces);
  const lift = Array(HOME + 1).fill(0),
    aim = Array(HOME + 1).fill(0);
  const m4 = new THREE.Matrix4();
  function placeSteps() {
    const p = facesGeo.attributes.position;
    for (const k of Object.values(kinds)) {
      k.list.forEach((n, i) => {
        const z = stepZ(n) + lift[n];
        k.mesh.setMatrixAt(i, m4.makeTranslation(stepX(n), stepY(n), z - TILE.h / 2));
        const x0 = stepX(n) - TILE.w / 2,
          y0 = stepY(n) - TILE.d / 2,
          at = (n - 1) * 4;
        [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([a, b], j) => p.setXYZ(at + j, x0 + a * TILE.w, y0 + b * TILE.d, z + 0.004));
      });
      k.mesh.instanceMatrix.needsUpdate = true;
    }
    p.needsUpdate = true;
  }
  // where everybody starts, and the gold landing with its bell
  const zero = print(0.9, 0.9, 170);
  zero.redraw((g) => write(g, 0, 0, 0, 0.86, '#8b8f97'));
  zero.position.set(-4.62, APRON / 2, FLOOR + 0.004);
  const gold = mesh(box(WIDE - 0.5, TOP - 0.34, 0.2, 0.09, 4), new THREE.MeshPhysicalMaterial({ color: 0xffcf3f, metalness: 0.1, roughness: 0.28, clearcoat: 1, emissive: 0xffc020, emissiveIntensity: 0.18 })),
    top = print(2, 0.9, 170);
  gold.position.set(0, DEEP - TOP / 2, TOPZ);
  top.position.set(-3.8, DEEP - TOP / 2, TOPZ + 0.105);
  top.redraw((g) => write(g, HOME, 0, 0, 0.84, '#5c3700'));
  group.add(zero, gold, top);
  const bell = new THREE.Group();
  {
    const x = 4.3,
      y = DEEP - 0.24;
    const post = mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.9, 20).rotateX(Math.PI / 2), metal);
    post.position.set(x, y, TOPZ + 0.85);
    const arm = mesh(new THREE.CapsuleGeometry(0.06, 0.42, 6, 14), metal);
    arm.position.set(x, y - 0.2, TOPZ + 1.8);
    const brass = new THREE.MeshPhysicalMaterial({ color: 0xffc43d, metalness: 0.3, roughness: 0.25, clearcoat: 1, emissive: 0xffb020, emissiveIntensity: 0.16 });
    const cup = mesh(new THREE.LatheGeometry([[0.3, -0.52], [0.33, -0.5], [0.25, -0.34], [0.2, -0.14], [0.12, -0.04], [0, -0.02]].map(([r, h]) => new THREE.Vector2(r, h)), 40).rotateX(Math.PI / 2), brass);
    brass.side = THREE.DoubleSide;
    const drop = mesh(new THREE.SphereGeometry(0.085, 20, 14), metal);
    drop.position.z = -0.52;
    bell.add(cup, drop);
    bell.position.set(x, y - 0.42, TOPZ + 1.78);
    group.add(post, arm, bell);
  }

  // ── THE DESK ──
  const desk = new THREE.Group();
  group.add(desk);
  const slab = mesh(box(WIDE, DESK.d, DESK.h, 0.1, 4), china);
  slab.position.set(0, -DESK.d / 2, DESK.h / 2);
  desk.add(slab);
  const mx = (WALLS.x0 + WALLS.x1) / 2,
    my = (WALLS.y0 + WALLS.y1) / 2,
    tw = WALLS.x1 - WALLS.x0 + RIM * 2,
    td = WALLS.y1 - WALLS.y0;
  const felt = mesh(new THREE.PlaneGeometry(WALLS.x1 - WALLS.x0 + 0.1, td + 0.1), new THREE.MeshStandardMaterial({ color: 0x73818e, roughness: 0.96 }), false);
  felt.position.set(mx, my, DESK.h + 0.004);
  felt.userData.pick = { felt: true };
  desk.add(felt);
  const wall = (w, d, x, y) => {
    const m = mesh(box(w, d, 0.5, 0.11, 4), china);
    m.position.set(x, y, DESK.h + 0.16);
    const line = mesh(box(Math.max(0.07, w - 0.17), Math.max(0.07, d - 0.17), 0.05, 0.02), metal, false);
    line.position.set(x, y, DESK.h + 0.41);
    desk.add(m, line);
  };
  wall(tw, RIM, mx, WALLS.y1 + RIM / 2);
  wall(tw, RIM, mx, WALLS.y0 - RIM / 2);
  wall(RIM, td + RIM, WALLS.x0 - RIM / 2, my);
  wall(RIM, td + RIM, WALLS.x1 + RIM / 2, my);
  const button = pushButton(BUTTON.r, { button: true });
  button.position.set(BUTTON.x, BUTTON.y, DESK.h);
  desk.add(button);
  // numbers still to use: two lights, or four for a double
  const lights = [0, 1, 2, 3].map(() => {
    const m = mesh(new THREE.SphereGeometry(0.115, 24, 16), phys(0xffffff, { roughness: 0.25 }));
    m.scale.z = 0.55;
    m.visible = false;
    desk.add(m);
    return m;
  });
  // where you are and what you did, written large: 12 × 4 = 48
  const sum = print(8.4, 0.76, 160);
  sum.position.set(0, -0.4, DESK.h + 0.01);
  desk.add(sum);
  const say = (text, color = INK) => sum.redraw((g, w, h) => text !== '' && write(g, text, 0, 0, h * 0.94, color, { most: w }));

  // everybody's rack: their badge, and the cards they keep, face up
  let racks = [];
  const rackSize = () => {
    const rows = people.length > 2 ? 2 : 1,
      h = (RACKS.h - (rows - 1) * 0.1) / rows,
      k = (h - 0.2) / CARD.h;
    return { rows, w: WIDE / 2 - 0.22, h, k: Math.min(k, 0.92), badge: Math.min(1.12, h * 0.82) };
  };
  function buildRacks() {
    for (const r of racks) desk.remove(r.g);
    const { rows, w, h, badge } = rackSize();
    racks = people.map((who, i) => {
      const g = new THREE.Group(),
        body = mesh(box(w, h, 0.2, 0.09, 4), phys(who.color, { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 })),
        face = print(badge + 0.1, h - 0.06, 170),
        tag = print(1.1, 0.52, 200);
      face.position.set(-w / 2 + badge / 2 + 0.14, 0, 0.102);
      tag.position.set(w / 2 - 0.62, -h / 2 + 0.3, 0.42);
      tag.visible = false;
      tag.redraw((c, tw2, th) => {
        roundRect(c, -tw2 / 2, -th / 2, tw2, th, th / 2);
        c.fillStyle = '#fff';
        c.fill();
        write(c, '−', -0.24, 0, 0.5, INK), write(c, '÷', 0.24, 0, 0.5, INK);
      });
      g.add(body, face, tag);
      const row = Math.floor(i / 2);
      g.position.set((i % 2 ? 1 : -1) * (WIDE / 4), RACKS.y + (rows === 1 ? 0 : (0.5 - row) * (h + 0.1)), DESK.h);
      g.traverse((o) => (o.userData.pick = { rack: i }));
      const glow = ring(w, h);
      glow.position.z = 0.02;
      g.add(glow);
      desk.add(g);
      return { g, i, face, tag, glow, z: 0, aim: 0, crown: false };
    });
    racks.forEach((_, i) => drawRack(i));
  }
  function drawRack(i) {
    const r = racks[i];
    r.face.redraw((g, w, h) => drawBadge(g, people[i], 0, r.crown ? h * 0.07 : 0, (w - 0.1) * (r.crown ? 0.9 : 1), { crown: r.crown }));
  }
  // a green frame round something waiting to be pressed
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

  // ── THE CARDS ──
  const deck = raceCards({ parent: desk, list: PACK, keeps: KEEP, time, calm }),
    DOWN = deck.DOWN,
    UP = new THREE.Quaternion();
  const tinPack = mesh(box(CARD.w, CARD.h, 0.5, 0.05, 3), phys(0x3c4149, { roughness: 0.4, clearcoat: 0.8 }));
  const packTop = print(CARD.w - 0.12, CARD.h - 0.12, 120);
  packTop.redraw((g, w, h) => {
    roundRect(g, -w / 2, -h / 2, w, h, 0.08);
    g.fillStyle = '#4a505a';
    g.fill();
    flame(g, 0, 0.02, 0.8);
  });
  tinPack.position.set(PACKAT.x, PACKAT.y, DESK.h + 0.25);
  packTop.position.set(PACKAT.x, PACKAT.y, DESK.h + 0.505);
  desk.add(tinPack, packTop);
  const packSpot = (z = 0.54) => new V3(PACKAT.x, PACKAT.y, DESK.h + z);
  // so many cards on a rack are this big: smaller when there are more, so none hides another
  function cardSize(n) {
    const { w, k, badge } = rackSize();
    return Math.max(0.36, Math.min(k, ((w - badge - 0.34) / Math.max(1, n) - 0.07) / CARD.w));
  }
  // card number k of n on rack p
  function rackSpot(p, k, n) {
    const { w, badge } = rackSize(),
      room = w - badge - 0.34,
      cw = CARD.w * cardSize(n),
      pitch = n < 2 ? 0 : Math.min(cw + 0.07, (room - cw) / (n - 1));
    const r = racks[p].g.position;
    return new V3(r.x - w / 2 + badge + 0.24 + cw / 2 + k * pitch, r.y, DESK.h + 0.16 + k * 0.03);
  }
  function settleCards(ms = 260) {
    if (!race) return;
    race.kept.forEach((l, p) => {
      const size = cardSize(l.length);
      const list = [...l].sort((a, b) => KEEP.indexOf(a.kind) - KEEP.indexOf(b.kind) || (a.n ?? 0) - (b.n ?? 0));
      list.forEach((x, i) => {
        const c = deck.of(x.id),
          to = rackSpot(p, i, list.length),
          can = usable(c.id) || (phase === 'pick' && picks.some((t) => t[0]?.id === c.id));
        to.z += racks[p].aim + (can ? 0.12 : 0) + (out === c.id ? 0.3 : 0);
        if (out === c.id) to.y += 0.34;
        c.home = to;
        if (c.g.position.distanceTo(to) > 0.004 || Math.abs(c.g.scale.x - size) > 0.01) deck.move(c, to, UP, size, ms, { high: Math.min(1.2, c.g.position.distanceTo(to) * 0.2) });
      });
    });
  }
  // up in front of your eyes, wherever you are looking from
  function eyeSpot() {
    const cam = ctx.camera;
    cam.updateMatrixWorld();
    desk.updateWorldMatrix(true, false);
    const size = 1.5,
      tall = 2 * Math.tan((cam.fov * Math.PI) / 360) || 2 / cam.projectionMatrix.elements[5],
      far = Math.max((CARD.h * size) / (0.46 * tall), (CARD.w * size) / (0.62 * tall * cam.aspect));
    const at = desk.worldToLocal(new V3(0, 0.02 * far, -far).applyMatrix4(cam.matrixWorld)),
      turn = desk.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(cam.getWorldQuaternion(new THREE.Quaternion()));
    return { at, turn, size };
  }

  // ── THE RUNNERS ── two each: their player's token on a little stand, tipped back to look at you
  const stand = new THREE.LatheGeometry([[0, 0], [0.27, 0], [0.27, 0.06], [0.15, 0.13], [0.12, 0.3], [0, 0.3]].map(([r, h]) => new THREE.Vector2(r, h)), 36).rotateX(Math.PI / 2),
    coin = new THREE.LatheGeometry([[0, -0.06], [0.28, -0.06], [0.315, -0.03], [0.315, 0.03], [0.28, 0.06], [0, 0.06]].map(([r, h]) => new THREE.Vector2(r, h)), 44).rotateX(Math.PI / 2),
    halo = new THREE.RingGeometry(0.3, 0.44, 40);
  let runners = [];
  const runner = (p, k) => runners[p * 2 + k];
  function buildRunners() {
    for (const r of runners) group.remove(r.g);
    runners = people.flatMap((who, p) => {
      const enamel = phys(who.color, { roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1 }),
        dark = phys(who.deep, { roughness: 0.4 });
      return [0, 1].map((k) => {
        const g = new THREE.Group(),
          head = new THREE.Group(),
          token = print(0.6, 0.6, 260);
        token.material.polygonOffset = false;
        token.redraw((c) => drawBadge(c, who, 0, 0, 0.56));
        token.position.z = 0.064;
        head.add(mesh(coin, enamel), token);
        head.position.set(0, -0.03, 0.4);
        head.rotation.x = 0.52;
        const glow = new THREE.Mesh(halo, new THREE.MeshBasicMaterial({ color: 0x34c759, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
        glow.position.z = 0.03;
        glow.renderOrder = 4;
        g.add(mesh(stand, dark), head, glow);
        group.add(g);
        return { p, k, g, head, glow, n: 0, up: 0 };
      });
    });
    settleRunners(true);
  }
  // Where a runner stands on step n: at the back of it, so the number in front can be read. On the floor and on the
  // landing everybody has a place of their own.
  function spot(r, n) {
    const slot = r.p * 2 + r.k,
      many = people.length * 2,
      gap = Math.min(1, 7.4 / many);
    if (n < 1) return new V3(-3.55 + slot * gap + Math.floor(slot / 2) * 0.12, APRON / 2 - 0.05, stepZ(0));
    if (n >= HOME) return new V3(-2.35 + slot * Math.min(0.76, 6 / many), DEEP - TOP / 2 - 0.04, stepZ(HOME));
    const here = runners.filter((o) => o.n === n || o === r),
      i = here.indexOf(r),
      off = here.length === 1 ? 0 : (i - (here.length - 1) / 2) * 0.46;
    return new V3(stepX(n) + off, stepY(n) + 0.15, stepZ(n));
  }
  const sizeFor = (n) => (n > 0 && n < HOME && runners.filter((r) => r.n === n).length > 1 ? 0.76 : 1);
  function settleRunners(now = false) {
    for (const r of runners) {
      if (r.moving) continue;
      const to = spot(r, r.n),
        s = sizeFor(r.n);
      if (now || calm()) r.g.position.copy(to), r.g.scale.setScalar(s);
      else if (r.g.position.distanceTo(to) > 0.01 || Math.abs(r.g.scale.x - s) > 0.01) {
        const from = r.g.position.clone(),
          s0 = r.g.scale.x;
        time.run(180, (k) => (r.g.position.lerpVectors(from, to, easeInOut(k)), r.g.scale.setScalar(s0 + (s - s0) * k)));
      }
    }
  }

  // ── WHERE YOU CAN GO ── a frame of your color round the step, and a sign over it
  const frameShape = new THREE.Shape(),
    frameHole = new THREE.Path();
  roundPath(frameShape, 0.5, 0.5, 0.13);
  roundPath(frameHole, 0.435, 0.435, 0.085);
  frameShape.holes.push(frameHole);
  const frameGeo = new THREE.ExtrudeGeometry(frameShape, { depth: 0.09, bevelEnabled: false, curveSegments: 6 });
  const signs = [...Array(10).keys()].map(() => {
    const g = new THREE.Group(),
      frame = new THREE.Mesh(frameGeo, new THREE.MeshBasicMaterial({ toneMapped: false })),
      sign = print(0.9, 0.5, 220);
    sign.material.polygonOffset = false;
    sign.material.depthTest = false;
    sign.renderOrder = 8;
    sign.rotation.x = 0.56;
    g.add(frame, sign);
    g.visible = false;
    group.add(g);
    return { g, frame, sign, o: null };
  });
  let options = [],
    picks = [], // what the card in hand can be done to
    chosen = null, // the first of two runners changing places
    hot = null;
  function offer(list) {
    options = list;
    aim.fill(0);
    signs.forEach((s, k) => {
      const o = (s.o = list[k] ?? null);
      s.g.visible = !!o;
      if (!o) return;
      const inside = o.to > 0 && o.to < HOME;
      if (inside) aim[o.to] = 0.13;
      s.frame.visible = inside;
      // two numbers can lead to one step, 3 + 6 and 3 × 3: then the signs stand side by side
      const same = list.filter((x) => x.to === o.to),
        side = same.length > 1 ? (same.indexOf(o) - (same.length - 1) / 2) * 0.92 : 0;
      const who = people[race.now],
        taken = runners.some((r) => r.n === o.to);
      s.frame.material.color.set(who.color);
      o.at = [side, taken && inside ? 0.3 : 0.23, taken || !inside ? 0.86 : 0.4];
      s.sign.position.set(...o.at);
      s.sign.redraw((g, w, h) => {
        roundRect(g, -w / 2 + 0.03, -h / 2 + 0.03, w - 0.06, h - 0.06, (h - 0.06) / 2);
        g.fillStyle = '#fff';
        g.fill();
        g.lineWidth = 0.035;
        g.strokeStyle = who.color;
        g.stroke();
        write(g, `${o.op}${o.die}`, 0, 0, h * 0.8, who.deep, { most: w * 0.8 });
      });
    });
    ctx.requestRender();
  }
  // where a sign's step is: the floor and the landing are wide, so there it's by the runner's own place
  const signBase = (o) => (o.to > 0 && o.to < HOME ? new V3(stepX(o.to), stepY(o.to), stepZ(o.to) + lift[o.to] - 0.07) : spot(runner(race.now, sel), o.to));
  const cheer = confetti(['#DC143C', '#4169E1', '#FFD700', '#4CBB17', '#FF7F00', '#ffffff'], { width: 10, top: 8 });
  cheer.mesh.position.y = 3.5;
  group.add(cheer.mesh);
  // the flame that jumps from a prime to the pack
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 18), new THREE.MeshBasicMaterial({ color: 0xffa62b, toneMapped: false }));
  spark.visible = false;
  group.add(spark);

  const tray = diceTray({
    parent: desk,
    n: 2,
    size: R * 1.7,
    walls: WALLS,
    felt: DESK.h,
    time,
    calm,
    kind: tenDie(R),
    rest: (i) => new V3(mx + (i - 0.5) * 1.9, my, DESK.h + tenShape(R).rest),
    start: (i) => (i ? 10 : 7),
    landed,
  });

  // ── A TURN ──
  let face = '';
  const done = (g, r, ink) => {
    g.strokeStyle = ink;
    g.lineWidth = r * 0.26;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath(), g.moveTo(-r * 0.5, r * 0.05), g.lineTo(-r * 0.12, r * 0.42), g.lineTo(r * 0.55, -r * 0.4), g.stroke();
  };
  const mayEnd = () => phase === 'move' && race.canEnd;
  function drawButton() {
    const can = phase === 'over' || phase === 'roll' || mayEnd(),
      what = phase === 'over' ? 'again' : mayEnd() ? 'done' : 'roll',
      want = what + (can ? '' : ' off');
    if (want !== face) {
      face = want;
      button.face.redraw((g, w) => (what === 'done' ? done : picture[what])(g, w * 0.5, can ? INK : '#cfccc5'));
    }
    button.ready = can;
  }
  function drawLights() {
    const l = race && phase === 'move' ? race.dice : [],
      all = many;
    lights.forEach((m, i) => {
      m.visible = !!race && phase !== 'over' && i < all;
      m.position.set(mx + (i - (all - 1) / 2) * 0.42, WALLS.y0 - RIM / 2, DESK.h + 0.46);
      m.material.color.set(i < l.length ? 0x34c759 : 0xe4e2dc);
    });
  }
  let many = 2; // how many numbers this roll gave
  const usable = (id) => {
    if (phase !== 'move' || !race) return false;
    const c = race.kept[race.now].find((x) => x.id === id);
    return !!c && race.playable(c).length > 0;
  };
  // the runners that can be tapped now
  function ready() {
    if (!race) return [];
    const p = race.now;
    if (phase === 'move') {
      if (out !== null) {
        const c = race.kept[p].find((x) => x.id === out);
        return c.kind === 'hold' ? [] : race.playable(c).map(([q, k]) => runner(q, k));
      }
      return race.dice.length ? [0, 1].filter((k) => race.mine[k] < HOME).map((k) => runner(p, k)) : [];
    }
    if (phase === 'pick') return [...new Set(picks.flat().filter(Array.isArray).map(([q, k]) => runner(q, k)))].filter((r) => !chosen || (r !== chosen && race.at[r.p][r.k] !== race.at[chosen.p][chosen.k]));
    return [];
  }
  function refresh() {
    drawButton();
    drawLights();
    const own = phase !== 'over' && phase !== 'wait' && race;
    racks.forEach((r, i) => {
      r.aim = phase === 'over' ? (race.winner === i ? 0.18 : -0.05) : own && race.now === i ? 0.1 : -0.05;
      r.tag.visible = !!race?.held[i];
      r.lit = phase === 'move' && out !== null && race.kept[race.now].find((x) => x.id === out)?.kind === 'hold' && i !== race.now && !race.held[i];
    });
    const can = ready();
    runners.forEach((r) => {
      r.lit = can.includes(r) && !(phase === 'move' && out === null && (r.k === sel || can.length < 2));
      r.rise = (phase === 'move' && r.p === race.now && r.k === sel && race.mine[sel] < HOME && (out === null || can.includes(r))) || r === chosen ? 0.16 : 0;
    });
    settleCards();
    ctx.requestRender();
  }
  // the signs for the runner that's chosen, or for the other if this one is home or the card can't be played on it
  function show() {
    const p = race.now;
    if (race.mine[sel] >= HOME) sel = 1 - sel;
    if (out !== null) {
      const c = race.kept[p].find((x) => x.id === out),
        on2 = race.playable(c).map((t) => t.at(-1));
      if (c.kind === 'by' && !on2.includes(sel)) sel = on2[0];
      offer(c.kind === 'by' ? race.options(sel, out) : []);
      if (c.kind === 'by') say(race.mine[sel], people[p].deep);
      else say('');
    } else {
      offer(race.options(sel));
      say(race.mine[sel], people[p].deep);
    }
    hot = null;
    refresh();
  }
  function newGame() {
    time.clear();
    tray.stop();
    cheer.end();
    spark.visible = false;
    out = chosen = null;
    picks = [];
    many = 2;
    race = new Race({ players: people.length, first: first % people.length, short });
    offer([]);
    deck.cards.forEach((c) => (time.stop(c.run), (c.g.visible = false), deck.put(c, packSpot(), DOWN, 1), (c.g.visible = false)));
    racks.forEach((r, i) => r.crown && ((r.crown = false), drawRack(i)));
    runners.forEach((r) => ((r.moving = false), (r.n = 0), r.g.rotation.set(0, 0, 0)));
    settleRunners(true);
    bell.rotation.x = 0;
    sel = 0;
    beginTurn();
  }
  function beginTurn(again = false) {
    const who = people[race.now];
    phase = 'roll';
    out = null;
    if (!again || race.mine[sel] >= HOME) sel = race.mine[0] >= HOME ? 1 : 0;
    many = 2;
    tray.ready();
    say('');
    refresh();
    const at = race.mine.map((n) => (n >= HOME ? 'home' : n)).join(' and ');
    ctx.say(`${who.name}${again ? ' rolls again' : ', your turn'}. Your runners are on ${at}.${race.held[race.now] ? ' You may only take away or divide.' : ''}`);
  }
  function rollNow(flick = null) {
    if (phase !== 'roll') return;
    phase = 'busy';
    buzz(8);
    refresh();
    tray.roll(flick);
  }
  let forced = null;
  function landed(values) {
    buzz(5);
    if (forced) (values = forced), (forced = null);
    else forcedDice = null;
    race.set(...values);
    many = race.dice.length;
    ctx.say(many > 2 ? `Double ${values[0]}: four times.` : `${values.join(' and ')}.`);
    phase = 'move';
    show();
  }
  function point(o) {
    hot = o;
    for (const x of options) if (x.to > 0 && x.to < HOME) aim[x.to] = x === o ? 0.26 : 0.13;
    ctx.requestRender();
  }
  const spoken = { '+': 'plus', '−': 'minus', '×': 'times', '÷': 'divided by' };
  // The way there. Adding and taking away go one step at a time. Multiplying goes in leaps as long as the number you
  // stood on, dividing in leaps as long as the one you will stand on.
  function path({ from, to, op, die }) {
    if (from === to) return [to];
    if (op === '+' || op === '−') return [...Array(Math.abs(to - from)).keys()].map((k) => from + (to > from ? k + 1 : -k - 1));
    const jump = Math.min(from, to);
    return [...Array(die - 1).keys()].map((k) => from + (op === '×' ? 1 : -1) * jump * (k + 1));
  }
  function go(o) {
    const did = race.move(sel, o.to, o.die, o.card ?? null);
    if (!did) return;
    const who = people[did.who],
      r = runner(did.who, did.k);
    phase = 'busy';
    hot = null;
    offer([]);
    if (did.card !== null) (out = null), throwAway(did.card);
    else spendDie(did.die);
    refresh();
    buzz(8);
    say(`${did.from} ${did.op} ${did.die}`, who.deep);
    const stops = path(did),
      far = did.op === '×' || did.op === '÷';
    r.moving = true;
    r.g.scale.setScalar(1);
    const each = calm() ? 0 : far ? Math.max(200, 330 - stops.length * 18) : Math.max(105, 175 - stops.length * 7);
    const hop = (k) => {
      if (k === stops.length) return arrive();
      const from = r.g.position.clone(),
        last = k === stops.length - 1;
      r.n = last ? did.to : -1;
      const end = last ? spot(r, did.to) : stops[k] < 1 ? spot(r, 0) : new V3(stepX(stops[k]), stepY(stops[k]) + 0.15, stepZ(stops[k])),
        high = far ? 1.2 + from.distanceTo(end) * 0.12 : 0.42 + from.distanceTo(end) * 0.05;
      time.run(
        each,
        (e) => {
          r.g.position.lerpVectors(from, end, easeInOut(e));
          r.g.position.z += Math.sin(Math.PI * e) * high;
          r.g.rotation.x = far ? -Math.sin(Math.PI * e) * 0.35 : 0;
        },
        () => {
          far ? sfx.disc(0.5) : sfx.tick();
          sfx.count(Math.min(10, k * (far ? 2 : 1)));
          hop(k + 1);
        },
        { calm: calm() },
      );
    };
    hop(0);
    function arrive() {
      r.moving = false;
      r.g.rotation.x = 0;
      const over = did.op === '−' && did.die > did.from; // more than there was
      say(`${did.from} ${did.op} ${did.die} ${over ? '→' : '='} ${did.to}`, who.deep);
      sfx.put();
      ctx.say(`${did.from} ${spoken[did.op]} ${did.die} is ${did.to}.`);
      settleRunners();
      if (did.to === HOME) ring101(r);
      if (did.won) return time.after(260, finish);
      time.after(calm() ? 250 : did.to === HOME ? 900 : 170, carryOn);
    }
  }
  // more numbers to use, a kept card that could still be played, or the end of the turn
  function carryOn() {
    phase = 'move';
    if (!race.canEnd) return show();
    if (race.kept[race.now].some((c) => race.playable(c).length)) {
      offer([]);
      return refresh();
    }
    endTurn();
  }
  function spendDie(v) {
    // a double's dice each have two uses in them
    const left = race.dice.length;
    if (many > 2) return left === 2 ? tray.spend(0) : left === 0 ? tray.spend(1) : undefined;
    const i = tray.dice.findIndex((d, k) => !d.spent && (d.value === v || (forcedDice && forcedDice[k] === v)));
    tray.spend(i < 0 ? tray.dice.findIndex((d) => !d.spent) : i);
  }
  let forcedDice = null;
  function ring101(r) {
    sfx.bell();
    time.run(1500, (k) => (bell.rotation.x = Math.sin(k * 18) * 0.5 * (1 - k) ** 1.5), null, { calm: calm() });
    const z = r.g.position.z;
    time.run(700, (k) => (r.g.position.z = z + Math.abs(Math.sin(Math.PI * 2 * k)) * 0.6 * (1 - k * 0.6)), () => (r.g.position.z = z), { calm: calm() });
  }
  // to the start: over the edge and all the way down, head over heels
  function tumble({ who, k, from }) {
    const r = runner(who, k),
      a = r.g.position.clone();
    r.n = 0;
    r.moving = true;
    buzz([6, 40, 6]);
    sfx.none();
    ctx.say(`${people[who].name}'s runner on ${from} goes back to 0.`);
    const end = spot(r, 0);
    r.g.scale.setScalar(1);
    time.run(
      760,
      (e) => {
        r.g.position.lerpVectors(a, end, e);
        r.g.position.z += Math.abs(Math.sin(Math.PI * e * 2)) * (1.3 - 0.8 * e);
        r.g.rotation.x = Math.PI * 4 * easeOut(e);
      },
      () => ((r.moving = false), r.g.rotation.set(0, 0, 0), sfx.disc(0.7), settleRunners()),
      { calm: calm() },
    );
  }
  function leap(r, to, then) {
    const a = r.g.position.clone();
    r.moving = true;
    r.n = to;
    r.g.scale.setScalar(1);
    const end = spot(r, to);
    time.run(
      620,
      (e) => {
        r.g.position.lerpVectors(a, end, easeInOut(e));
        r.g.position.z += Math.sin(Math.PI * e) * (1.4 + a.distanceTo(end) * 0.14);
        r.g.rotation.x = -Math.sin(Math.PI * e) * 0.35;
      },
      () => ((r.moving = false), r.g.rotation.set(0, 0, 0), sfx.disc(0.6), settleRunners(), then?.()),
      { calm: calm() },
    );
  }
  function endTurn() {
    phase = 'busy';
    out = null;
    offer([]);
    const did = race.end();
    refreshBusy();
    did.bumped.forEach(tumble);
    const wait = did.bumped.length ? (calm() ? 500 : 860) : calm() ? 450 : 520;
    if (!did.card) return time.after(wait, () => beginTurn());
    time.after(did.bumped.length ? wait : 120, () => draw(did));
  }
  // While things are moving, race may already be on the next player: leave the racks as they are.
  function refreshBusy() {
    drawButton();
    drawLights();
    runners.forEach((r) => ((r.lit = false), (r.rise = 0)));
    racks.forEach((r) => (r.lit = false));
    ctx.requestRender();
  }

  // ── A CARD ── the prime's flame leaps to the pack, and the top card comes up to be looked at until it's tapped
  let shown = null;
  function draw(did) {
    const n = race.at[did.who][did.lit[0]],
      from = new V3(stepX(n), stepY(n), stepZ(n) + 0.3),
      to = packSpot(0.6).add(desk.position);
    sfx.keep();
    buzz(12);
    spark.visible = true;
    time.run(
      560,
      (k) => {
        spark.position.lerpVectors(from, to, easeInOut(k));
        spark.position.z += Math.sin(Math.PI * k) * 2.6;
        spark.scale.setScalar(0.6 + Math.sin(Math.PI * k) * 0.9);
      },
      () => {
        spark.visible = false;
        const c = deck.of(did.card.id),
          { at, turn, size } = eyeSpot();
        shown = { ...did, c };
        deck.put(c, packSpot(), DOWN, 1);
        sfx.flap(1);
        deck.move(c, at, turn, size, 460, { then: () => ((phase = 'show'), ctx.requestRender()) });
        ctx.say(`${people[did.who].name} draws a card. ${TELL[c.kind](c)}.`);
        ctx.requestRender();
      },
      { calm: calm() },
    );
  }
  function putDown() {
    if (phase !== 'show') return;
    phase = 'busy';
    sfx.pick();
    const { c, kept } = shown;
    if (kept) {
      settleCards(420);
      return time.after(calm() ? 200 : 520, () => ((shown = null), beginTurn()));
    }
    // it lies on the pack, face up, while it's done
    deck.move(c, packSpot(0.6), UP, 1, 380, {
      then: () => {
        picks = race.targets();
        if (!picks.length) {
          sfx.none();
          ctx.say('Nothing happens.');
          return time.after(420, () => act(null));
        }
        const forcedOne = picks.length === 1 && c.kind !== 'steal';
        if (forcedOne) return time.after(160, () => act(picks[0]));
        phase = 'pick';
        chosen = null;
        refresh();
        ctx.say(TELL[c.kind](c) + '. Choose.');
      },
    });
  }
  function pickRunner(r) {
    const same = (t) => t[0] === r.p && t[1] === r.k;
    if (shown.c.kind === 'swap' && !chosen) return (chosen = r), sfx.pick(), refresh();
    const t = chosen ? picks.find((x) => x.some(same) && x.some(([p, k]) => p === chosen.p && k === chosen.k)) : picks.find((x) => same(x[0]));
    if (t) act(t);
  }
  function act(choice) {
    phase = 'busy';
    const { c } = shown,
      did = race.act(choice);
    picks = [];
    chosen = shown = null;
    refreshBusy();
    let wait = calm() ? 300 : 260;
    if (did.moves.length) {
      did.moves.forEach((m) => leap(runner(m.who, m.k), m.to));
      say(did.moves.map((m) => `${m.from} → ${m.to}`).join('    '));
      ctx.say(did.moves.map((m) => `${people[m.who].name}'s runner goes from ${m.from} to ${m.to}.`).join(' '));
      wait = calm() ? 700 : 900;
      if (did.bumped.length) time.after(calm() ? 100 : 640, () => did.bumped.forEach(tumble)), (wait += 760);
    }
    if (did.stolen) {
      settleCards(520);
      ctx.say(`${people[did.who].name} takes a card from ${people[did.stolen.from].name}.`);
      wait = 700;
    }
    time.after(Math.min(wait, 420), () => throwAway(c.id));
    time.after(wait, () => beginTurn(did.again));
  }
  // under the pack with it
  function throwAway(id) {
    const c = deck.of(id);
    deck.move(c, packSpot(0.2), DOWN, 0.96, 320, { high: 1, then: () => (c.g.visible = false) });
    sfx.flap(3);
  }
  // hold a kept card out, or put it back
  function hold(id) {
    out = out === id ? null : id;
    sfx.pick();
    if (out === null && race.canEnd) return offer([]), refresh();
    show();
  }
  function play(k) {
    const id = out,
      who = race.now,
      did = race.play(id, k);
    if (!did) return;
    phase = 'busy';
    out = null;
    throwAway(id);
    refreshBusy();
    did.sent.forEach(tumble);
    if (did.held !== undefined) {
      racks[did.held].tag.visible = true;
      buzz(12);
      sfx.great();
      ctx.say(`${people[did.held].name} may only take away or divide next turn.`);
    } else ctx.say(`${people[who].name} clears the steps nearby.`);
    time.after(did.sent.length ? (calm() ? 400 : 860) : 420, carryOn);
  }
  function finish() {
    phase = 'over';
    first++;
    const w = race.winner,
      who = people[w];
    racks[w].crown = true;
    drawRack(w);
    refresh();
    say('');
    ctx.say(`${who.name} wins.`);
    [0, 1].forEach((k) => {
      const r = runner(w, k),
        z = r.g.position.z;
      if (r.n === HOME) time.run(1100, (e) => (r.g.position.z = z + Math.abs(Math.sin(Math.PI * 3 * e)) * 0.7 * (1 - e * 0.6)), () => (r.g.position.z = z), { calm: calm(), delay: k * 90 });
    });
    time.after(300, sfx.win);
    if (!calm()) cheer.burst(performance.now());
  }

  // ── HANDS ──
  const ptr = pointer(ctx);
  function press() {
    sfx.press();
    time.run(190, (k) => (button.cap.position.z = -0.13 * Math.sin(Math.PI * k)), () => (button.cap.position.z = 0));
  }
  function push() {
    press();
    if (phase === 'over') return newGame();
    if (phase === 'roll') return rollNow();
    if (mayEnd()) endTurn();
  }
  const near = (list, x, y, least) => {
    let best = null;
    for (const [what, p, reach] of list) {
      const s = ctx.screen(p),
        d = Math.hypot(s.x - x, s.y - y);
      if (d < reach && d < least) [best, least] = [what, d];
    }
    return best;
  };
  // Steps and runners are small on a phone, so what counts is which is nearest a finger, and near is good enough.
  function boardAt(x, y) {
    const a = ctx.screen(new V3(0, 5, 1)),
      b = ctx.screen(new V3(PX, 5, 1)),
      reach = Math.max(23, Math.hypot(b.x - a.x, b.y - a.y) * 0.68),
      list = [];
    if (phase === 'move')
      for (const o of options) {
        const p = signBase(o);
        if (options.filter((x2) => x2.to === o.to).length < 2 && o.to > 0 && o.to < HOME) list.push([{ o }, p.clone().setZ(p.z + 0.2), reach]);
        list.push([{ o }, p.clone().add(new V3(...o.at)), reach]);
      }
    for (const r of ready()) list.push([{ r }, r.g.position.clone().add(new V3(0, 0, 0.36)), reach]);
    return near(list, x, y, Infinity);
  }
  function grabAt(x, y) {
    if (phase === 'show') return { look: true };
    const b = phase === 'move' || phase === 'pick' ? boardAt(x, y) : null;
    if (b) return b;
    const p = ptr.pick(x, y, [button, felt, ...tray.meshes, ...racks.map((r) => r.g), ...deck.cards.filter((c) => c.g.visible).map((c) => c.g)])?.userData.pick;
    if (!p) return out !== null ? { away: true } : null;
    if (p.button) return button.ready ? p : null;
    if (p.card !== undefined) {
      if (phase === 'move' && race.kept[race.now].some((c) => c.id === p.card)) return p;
      if (phase === 'pick' && picks.some((t) => t[0].id === p.card)) return p;
      const owner = race?.kept.findIndex((l) => l.some((c) => c.id === p.card));
      return owner >= 0 && racks[owner].lit ? { rack: owner } : null;
    }
    if (p.rack !== undefined) return racks[p.rack].lit ? p : null;
    return phase === 'roll' ? p : null;
  }
  gestures(ctx, {
    slop: 7,
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover(e) {
      const p = grabAt(e.clientX, e.clientY);
      if (phase === 'move' && (p?.o ?? null) !== hot) point(p?.o ?? null);
      return !!p;
    },
    tap(p) {
      if (p.look) return putDown();
      if (p.o) return phase === 'move' && go(p.o);
      if (p.r) {
        if (phase === 'pick') return pickRunner(p.r);
        if (out !== null && race.kept[race.now].find((c) => c.id === out).kind === 'clear') return play(p.r.k);
        if (p.r.k !== sel) sfx.pick();
        sel = p.r.k;
        return show();
      }
      if (p.away) return hold(out);
      if (p.rack !== undefined) return play(p.rack);
      if (p.card !== undefined) {
        if (phase === 'pick') return act(picks.find((t) => t[0].id === p.card));
        return usable(p.card) ? hold(p.card) : (buzz([4, 30, 4]), ctx.refuse(deck.of(p.card).g));
      }
      if (p.button) return push();
      if (phase === 'roll') push();
    },
    start(p) {
      if (phase !== 'roll' || !(p.felt || p.die !== undefined)) return false;
      tray.scoop();
    },
    move(p, e) {
      const at = tray.held && ptr.onZ(e.clientX, e.clientY, DESK.h + 1.5);
      if (at) tray.carry(at.sub(desk.position).setZ(DESK.h + 1.5));
    },
    drop(p, e, cancelled) {
      if (!tray.held) return;
      const v = cancelled ? null : tray.letGo();
      v ? rollNow(v) : tray.putBack();
    },
  });
  on('keydown', (e) => {
    const yes = e.key === ' ' || e.key === 'Enter';
    if (yes && phase === 'show') return e.preventDefault(), putDown();
    if (phase === 'move' && options.length) {
      const sorted = [...options].sort((a, b) => a.to - b.to),
        by = ['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : ['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : 0;
      if (by) {
        e.preventDefault();
        const i = sorted.indexOf(hot);
        return point(sorted[(i < 0 ? (by > 0 ? 0 : sorted.length - 1) : i + by + sorted.length) % sorted.length]);
      }
      if (yes && hot) return e.preventDefault(), go(hot);
    }
    if ((yes || e.key.toLowerCase() === 'r') && button.ready) e.preventDefault(), push();
  });
  $('again').onclick = () => race && ((first += phase === 'over' ? 0 : 1), newGame());
  // the short game ends with the first runner home; it can be changed until somebody is
  $('short').onclick = () => {
    if (race && phase !== 'over' && race.at.flat().includes(HOME)) return buzz([4, 30, 4]), ctx.refuse(bell);
    short = !short;
    if (race) race.short = short;
    $('short').setAttribute('aria-pressed', String(short));
    $('many').textContent = short ? '1' : '2';
    if (phase === 'over') newGame();
  };

  buildRacks();
  buildRunners();
  for (let n = 1; n < HOME; n++) drawStep(n);
  // before anybody sits down, runners on their way, so it looks like what it is
  [27, 64, 45, 12].forEach((n, i) => (runners[i].n = n));
  settleRunners(true);
  placeSteps();
  drawButton();

  // ── HOW IT STANDS ── on a wide screen the desk is beside the stairs; otherwise in front of them
  let layout = 'tall';
  const EL = { tall: 1.0, wide: 0.95 };
  function arrange(how) {
    layout = how === 'wide' && innerWidth / innerHeight >= 1.25 ? 'wide' : 'tall';
    layout === 'wide' ? desk.position.set(WIDE + 0.35, DESK.d + 1.2, 0) : desk.position.set(0, -0.12, 0);
    group.updateMatrixWorld(true);
  }
  arrange('tall');
  const corners = () => {
    const d = desk.position,
      list = [-1, 1].flatMap((s) => [new V3((s * WIDE) / 2, 0, FLOOR), new V3((s * WIDE) / 2, DEEP, TOPZ), new V3(d.x + (s * WIDE) / 2, d.y, DESK.h), new V3(d.x + (s * WIDE) / 2, d.y - DESK.d, 0), new V3(d.x + (s * WIDE) / 2, d.y - DESK.d, DESK.h)]);
    return list.concat(new V3(4.3, DEEP - 0.24, TOPZ + 1.85));
  };
  const all = new THREE.Box3();
  return {
    bounds() {
      all.makeEmpty();
      for (const p of corners()) all.expandByPoint(p);
      all.min.z = 0;
      return all;
    },
    corners,
    arrange,
    view: () => ({ el: EL[layout], az: 0 }),
    seat(list) {
      const same = race && list.map((p) => p.name).join() === people.map((p) => p.name).join();
      people = list;
      if (!same) first = 0;
      buildRacks();
      buildRunners();
      newGame();
    },
    directTap: (x, y) => !!grabAt(x, y),
    holds: () => tray.held,
    tick(now) {
      let moving = time.tick(now);
      if (tray.tick(now)) moving = true;
      if (cheer.tick(now)) moving = true;
      let steps = false;
      for (let n = 1; n < HOME; n++) {
        const far = aim[n] - lift[n];
        if (!far) continue;
        lift[n] = Math.abs(far) < 0.003 || calm() ? aim[n] : lift[n] + far * 0.3;
        steps = true;
      }
      if (steps) placeSteps(), (moving = true);
      for (const s of signs) if (s.o) s.g.position.copy(signBase(s.o));
      for (const r of racks) {
        const far = r.aim - r.z;
        if (Math.abs(far) > 0.002) (r.z += far * (calm() ? 1 : 0.28)), (moving = true);
        else r.z = r.aim;
        r.g.position.z = DESK.h + r.z;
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
      for (const r of runners) {
        glow(r, r.lit, r.glow);
        const far = (r.rise ?? 0) - r.up;
        if (Math.abs(far) > 0.002) (r.up += far * (calm() ? 1 : 0.28)), (moving = true);
        else r.up = r.rise ?? 0;
        r.head.position.z = 0.4 + r.up;
      }
      for (const r of racks) glow(r, r.lit, r.glow);
      return moving;
    },
    choices() {
      if (!race) return [];
      const p = race.now,
        list = [];
      if (phase === 'show') return [{ id: 'look', label: 'Put the card down', act: putDown }];
      if (button.ready) list.push({ id: 'button', label: phase === 'over' ? 'Play again' : phase === 'roll' ? 'Roll the dice' : 'Finish your turn', act: push });
      if (phase === 'move') {
        [...options].sort((a, b) => a.to - b.to).forEach((o) => list.push({ id: 'to' + o.to + o.op + o.die, label: `${race.mine[sel]} ${spoken[o.op]} ${o.die}: go to ${o.to}${burns(o.to) ? ', a prime with a card' : isPrime(o.to) ? ', a prime' : ''}`, act: () => go(o) }));
        const c = out === null ? null : race.kept[p].find((x) => x.id === out);
        if (c?.kind === 'clear') race.playable(c).forEach(([, k]) => list.push({ id: 'clear' + k, label: `Clear round your runner on ${race.mine[k]}`, act: () => play(k) }));
        else if (c?.kind === 'hold') race.playable(c).forEach(([q]) => list.push({ id: 'hold' + q, label: `Play it on ${people[q].name}`, act: () => play(q) }));
        else ready().filter((r) => r.k !== sel).forEach((r) => list.push({ id: 'runner' + r.k, label: `Your other runner, on ${race.mine[r.k]}`, act: () => ((sel = r.k), show()) }));
        race.kept[p].forEach((x) => usable(x.id) && list.push({ id: 'card' + x.id, label: out === x.id ? 'Put the card back' : 'Your card. ' + TELL[x.kind](x), act: () => hold(x.id) }));
      }
      if (phase === 'pick') {
        if (shown.c.kind === 'steal') picks.forEach(([t]) => list.push({ id: 'steal' + t.id, label: `Take ${people[t.from].name}'s card. ${TELL[deck.of(t.id).kind](deck.of(t.id))}`, act: () => act([t]) }));
        else ready().forEach((r) => list.push({ id: `r${r.p}${r.k}`, label: `${people[r.p].name}'s runner on ${race.at[r.p][r.k]}`, act: () => pickRunner(r) }));
      }
      return list;
    },
    point: (id) => phase === 'move' && point(options.find((o) => 'to' + o.to + o.op + o.die === id) ?? null),
    save: () => ({
      phase, layout, players: people.map((p) => p.name), now: race?.now, rules: race?.phase, at: race?.at.map((l) => [...l]), dice: race && [...race.dice], many, sel, out, short,
      shown: tray.dice.map((_, i) => tray.valueOf(i)), options: options.map(({ to, op, die, card }) => ({ to, op, die, card })), signs: signs.filter((s) => s.o && s.g.visible).length,
      stand: runners.map((r) => ({ n: r.n, moving: !!r.moving, x: +r.g.position.x.toFixed(2), y: +r.g.position.y.toFixed(2), z: +r.g.position.z.toFixed(2) })),
      lit: runners.filter((r) => r.lit).map((r) => [r.p, r.k]), kept: race?.kept.map((l) => l.map((c) => c.id)), usable: race ? race.kept[race.now].filter((c) => usable(c.id)).map((c) => c.id) : [],
      card: shown?.c.kind ?? null, picks: picks.map((t) => t.map((x) => (Array.isArray(x) ? [...x] : { ...x }))), chosen: chosen && [chosen.p, chosen.k], held: race && [...race.held], button: button.ready, winner: race?.winner, turns: race?.turns, crown: racks.map((r) => r.crown),
    }),
    targets() {
      group.updateMatrixWorld(true);
      const d = desk.position,
        o = { button: new V3(BUTTON.x, BUTTON.y, DESK.h + 0.2).add(d), felt: new V3(WALLS.x0 + 0.35, WALLS.y1 - 0.25, DESK.h).add(d), sum: sum.position.clone().add(d) };
      for (let n = 1; n < HOME; n++) o['step' + n] = new V3(stepX(n), stepY(n), stepZ(n) + lift[n]);
      options.forEach((x, i) => (o['sign' + i] = signBase(x).add(new V3(...x.at))));
      runners.forEach((r) => (o[`runner${r.p}${r.k}`] = r.g.position.clone().add(new V3(0, 0, 0.36))));
      racks.forEach((r, i) => (o['rack' + i] = r.g.position.clone().add(new V3(-WIDE / 4 + 0.7, 0, 0.1)).add(d)));
      deck.cards.forEach((c) => c.g.visible && (o['card' + c.id] = c.g.position.clone().add(new V3(-CARD.w * c.g.scale.x * 0.32, 0, 0.04)).add(d)));
      return o;
    },
    // for a test: put runners somewhere, let the next roll come up as asked and the next card be this one
    stage({ at, dice, card, kept, bare } = {}) {
      if (bare) race.kept.forEach((l) => l.splice(0).forEach((c) => (race.pack.unshift(c), (deck.of(c.id).g.visible = false))));
      if (at) at.forEach((l, p) => l.forEach((n, k) => ((race.at[p][k] = n), (runner(p, k).n = n))));
      if (at) race.from = [...race.mine];
      if (card !== undefined) race.pack = [...race.pack.filter((c) => c.id !== card), PACK[card]];
      if (kept) for (const [p, id] of kept) (race.pack = race.pack.filter((c) => c.id !== id)), race.kept[p].push(PACK[id]), deck.put(deck.of(id), rackSpot(p, 0, 1), UP, rackSize().k);
      if (dice) forced = forcedDice = dice;
      settleRunners(true);
      refresh();
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}

function roundPath(s, x, y, r) {
  s.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false).lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false).lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false).lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
}
// What a number is made of. A piece with p sides for p; two sides make a lens; past seven, a coal.
function piece(g, p, x, y, w) {
  const r = w / 2;
  g.beginPath();
  if (p === 2) {
    g.moveTo(x, y - r);
    g.quadraticCurveTo(x + r * 1.15, y, x, y + r);
    g.quadraticCurveTo(x - r * 1.15, y, x, y - r);
  } else if (p > 7) return flame(g, x, y, w * 1.05, ['#ff8a12', '#ffd27a']);
  else
    for (let i = 0; i < p; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / p;
      g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r * 1.04, y + (p === 3 ? r * 0.2 : 0) + Math.sin(a) * r * 1.04);
    }
  g.closePath();
  g.fillStyle = MADE[p];
  g.fill();
}
// a small flame, w across, its middle at x, y
function flame(g, x, y, w, [outer, inner] = ['#fff3c9', '#ff8a12']) {
  const f = (s, color) => {
    g.beginPath();
    g.moveTo(x, y - w * 0.52 * s);
    g.bezierCurveTo(x + w * 0.1 * s, y - w * 0.2 * s, x + w * 0.42 * s, y - w * 0.02 * s, x + w * 0.34 * s, y + w * 0.26 * s);
    g.bezierCurveTo(x + w * 0.27 * s, y + w * 0.52 * s, x - w * 0.27 * s, y + w * 0.52 * s, x - w * 0.34 * s, y + w * 0.26 * s);
    g.bezierCurveTo(x - w * 0.4 * s, y + w * 0.02 * s, x - w * 0.16 * s, y - w * 0.06 * s, x, y - w * 0.52 * s);
    g.fillStyle = color;
    g.fill();
  };
  f(1, outer);
  y += w * 0.12;
  f(0.55, inner);
}
