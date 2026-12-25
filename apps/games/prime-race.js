// Prime Race, standing in the Garden's room. The rules and the owl are in race-rules.js; this file is what you see
// and touch. Local to ctx.group: x across, y away from you, z up, one unit = 10 cm.
//
// Sixty steps up a flight of stairs, ten to a stair, so ten more is always straight up. Primes are lit like embers
// and everything else is steel. Roll, and every step one of your dice could take you to rises with a little sign on
// it: + 4, × 4. Tap one and go. Nothing has to be worked out first, and everything that happens can be read off:
// adding is counted step by step, multiplying goes up in equal leaps.
import * as THREE from 'three';
import { aluminium, box, buzz, gestures, mesh, phys, pointer, porcelain, V3 } from '../../garden/kit.js';
import { GOAL, LEVEL, LEVELS, Race, START, isPrime, owlMove } from './race-rules.js';
import { diceTray } from './dice-tray.js';
import { INK, clamp01, clock, confetti, easeInOut, easeOut, picture, print, pushButton, roundRect, write } from './parts.js';
import { drawBadge, party } from './players.js';
import { sfx } from './sound.js';

const PX = 0.98, // one step to the next, across
  PY = 1.08, // and up a stair
  RISE = 0.3,
  TILE = { w: 0.9, d: 1, h: 0.2 },
  LOW = 0.5, // the top of the first stair
  WIDE = 10.3,
  FRONT = -4,
  DESK = 0.3; // the top of the console
const col = (n) => (n - 1) % 10,
  stair = (n) => Math.floor((n - 1) / 10),
  stepX = (n) => (col(n) - 4.5) * PX,
  stepY = (n) => stair(n) * PY + 0.56,
  stepZ = (n) => LOW + stair(n) * RISE + 0.09; // the top of the step itself
const D = 0.86,
  RIM = 0.26,
  WALLS = { x0: -1.62, x1: 2.72, y0: -3.44, y1: -1.18 },
  BUTTON = { x: 4.06, y: -2.34, r: 0.76 };
const EMBER = ['#ffcf6b', '#ff9a1f', '#e35a00'],
  OUT = ['#8d6a55', '#765442', '#5d3f31'];

export function mount(ctx) {
  const { group, on } = ctx;
  const calm = () => ctx.reduced();
  const NEWGAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 9A8 8 0 1 0 20 14"/><path d="M20 4v5.2h-5.2"/></svg>';
  const ui = ctx.controls(
    `<div class="strip"><div class="tools" role="group" aria-label="Game"><button type="button" id="again" title="New game" aria-label="New game">${NEWGAME}</button></div></div>`,
    `.strip { gap: 6px; padding: 5px 8px; }
.strip button { height: 44px; min-width: 44px; border-radius: 12px; }
.strip #again svg { width: 26px; height: 26px; }
.seats { display: flex; gap: 2px; padding: 0 6px; }
.strip .seats .badge { width: 34px; height: 34px; fill: initial; stroke: initial; }`,
  );
  const $ = (id) => ui.getElementById(id);
  let people = party('two'),
    race = null,
    first = 0,
    level = LEVEL,
    wins = [0, 0],
    phase = 'wait'; // wait · roll · move · owl · busy · over
  const time = clock(),
    china = porcelain(),
    metal = aluminium();

  // ── THE STAIRS ──
  for (let s = 0; s < 6; s++) {
    const h = LOW + s * RISE,
      step = mesh(box(WIDE, PY + (s < 5 ? 0.1 : 0), h, 0.06, 3), china);
    step.position.set(0, s * PY + PY / 2 + 0.02 + (s < 5 ? 0.05 : 0), h / 2);
    const nose = mesh(box(WIDE + 0.02, 0.07, 0.07, 0.025), metal, false);
    nose.position.set(0, s * PY + 0.03, h - 0.02);
    group.add(step, nose);
  }
  // The steps. Three kinds of body, and one sheet of faces cut from a single picture, so sixty of them cost little.
  const kinds = {
    steel: { mat: new THREE.MeshPhysicalMaterial({ color: 0xe4e8ee, metalness: 0.12, roughness: 0.36, clearcoat: 0.6, emissive: 0xdfe6f0, emissiveIntensity: 0.12 }), list: [] },
    prime: { mat: phys(0xd2691a, { roughness: 0.3, clearcoat: 1 }), list: [] },
    white: { mat: phys(0xffffff, { roughness: 0.3, clearcoat: 1 }), list: [] },
    gold: { mat: new THREE.MeshPhysicalMaterial({ color: 0xffcf3f, metalness: 0.1, roughness: 0.28, clearcoat: 1, emissive: 0xffc020, emissiveIntensity: 0.18 }), list: [] },
  };
  const kindOf = (n) => (n === GOAL ? 'gold' : n === START ? 'white' : isPrime(n) ? 'prime' : 'steel');
  for (let n = 1; n <= GOAL; n++) kinds[kindOf(n)].list.push(n);
  const bodyGeo = box(TILE.w, TILE.d, TILE.h, 0.07, 3);
  for (const k of Object.values(kinds)) {
    k.mesh = new THREE.InstancedMesh(bodyGeo, k.mat, k.list.length);
    k.mesh.castShadow = k.mesh.receiveShadow = true;
    k.mesh.frustumCulled = false;
    group.add(k.mesh);
  }
  const CW = 162,
    CH = 180;
  const sheet = document.createElement('canvas');
  sheet.width = CW * 10;
  sheet.height = CH * 6;
  const pen = sheet.getContext('2d'),
    sheetMap = new THREE.CanvasTexture(sheet);
  sheetMap.colorSpace = THREE.SRGBColorSpace;
  sheetMap.anisotropy = 8;
  function drawStep(n) {
    const lit = !race || race.lit.has(n),
      prime = isPrime(n);
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(col(n) * CW, stair(n) * CH, CW, CH);
    pen.setTransform(CW / TILE.w, 0, 0, CH / TILE.d, (col(n) + 0.5) * CW, (stair(n) + 0.5) * CH);
    if (prime) {
      const [a, b, c] = lit ? EMBER : OUT;
      const glow = pen.createRadialGradient(0, 0.02, 0.05, 0, 0.02, 0.64);
      glow.addColorStop(0, a);
      glow.addColorStop(0.55, b);
      glow.addColorStop(1, c);
      roundRect(pen, -0.4, -0.45, 0.8, 0.9, 0.09);
      pen.fillStyle = glow;
      pen.fill();
      if (lit) flame(pen, 0, -0.24, 0.38);
    }
    if (n === GOAL) star(pen, 0, -0.24, 0.19, '#7a4b00');
    write(pen, n, 0, 0.22, 0.52, prime ? (lit ? '#4a1700' : '#e9d9cf') : n === GOAL ? '#5c3700' : INK, { most: 0.78 });
    sheetMap.needsUpdate = true;
  }
  const facesGeo = new THREE.BufferGeometry();
  {
    const uv = [],
      index = [];
    for (let n = 1; n <= GOAL; n++) {
      const u = col(n) / 10,
        v = 1 - stair(n) / 6,
        k = (n - 1) * 4;
      uv.push(u, v - 1 / 6, u + 0.1, v - 1 / 6, u + 0.1, v, u, v);
      index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    facesGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(GOAL * 12), 3));
    facesGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    facesGeo.setIndex(index);
  }
  const faces = new THREE.Mesh(facesGeo, new THREE.MeshBasicMaterial({ map: sheetMap, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  faces.frustumCulled = false;
  faces.renderOrder = 2;
  group.add(faces);
  const lift = Array(GOAL + 1).fill(0),
    aim = Array(GOAL + 1).fill(0);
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

  // the bell over sixty
  const bell = new THREE.Group();
  {
    const x = stepX(GOAL),
      y = stepY(GOAL) + 0.62,
      z = stepZ(GOAL);
    const post = mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.9, 20).rotateX(Math.PI / 2), metal);
    post.position.set(x, y, z + 0.85);
    const arm = mesh(new THREE.CapsuleGeometry(0.06, 0.42, 6, 14), metal);
    arm.position.set(x, y - 0.2, z + 1.8);
    const brass = new THREE.MeshPhysicalMaterial({ color: 0xffc43d, metalness: 0.3, roughness: 0.25, clearcoat: 1, emissive: 0xffb020, emissiveIntensity: 0.16 });
    const cup = mesh(new THREE.LatheGeometry([[0.3, -0.52], [0.33, -0.5], [0.25, -0.34], [0.2, -0.14], [0.12, -0.04], [0, -0.02]].map(([r, h]) => new THREE.Vector2(r, h)), 40).rotateX(Math.PI / 2), brass);
    brass.side = THREE.DoubleSide;
    const drop = mesh(new THREE.SphereGeometry(0.085, 20, 14), metal);
    drop.position.z = -0.52;
    bell.add(cup, drop);
    bell.position.set(x, y - 0.42, z + 1.78);
    group.add(post, arm, bell);
  }

  // ── THE CONSOLE ──
  const slab = mesh(box(WIDE, -FRONT + 0.02, DESK, 0.1, 4), china);
  slab.position.set(0, FRONT / 2 + 0.01, DESK / 2);
  group.add(slab);
  const felt = mesh(new THREE.PlaneGeometry(WALLS.x1 - WALLS.x0 + 0.1, WALLS.y1 - WALLS.y0 + 0.1), new THREE.MeshStandardMaterial({ color: 0x73818e, roughness: 0.96 }), false);
  felt.position.set((WALLS.x0 + WALLS.x1) / 2, (WALLS.y0 + WALLS.y1) / 2, DESK + 0.004);
  felt.userData.pick = { felt: true };
  group.add(felt);
  const wall = (w, d, x, y) => {
    const m = mesh(box(w, d, 0.5, 0.11, 4), china);
    m.position.set(x, y, DESK + 0.16);
    const line = mesh(box(Math.max(0.07, w - 0.2), Math.max(0.07, d - 0.2), 0.05, 0.02), metal, false);
    line.position.set(x, y, DESK + 0.41);
    group.add(m, line);
  };
  const mx = (WALLS.x0 + WALLS.x1) / 2,
    my = (WALLS.y0 + WALLS.y1) / 2,
    tw = WALLS.x1 - WALLS.x0 + RIM * 2,
    td = WALLS.y1 - WALLS.y0;
  wall(tw, RIM, mx, WALLS.y1 + RIM / 2);
  wall(tw, RIM, mx, WALLS.y0 - RIM / 2);
  wall(RIM, td + RIM, WALLS.x0 - RIM / 2, my);
  wall(RIM, td + RIM, WALLS.x1 + RIM / 2, my);
  const button = pushButton(BUTTON.r, { button: true });
  button.position.set(BUTTON.x, BUTTON.y, DESK);
  group.add(button);
  // where you are and what you did, written large: 12 × 4 = 48
  const sum = print(6.4, 0.74, 170);
  sum.position.set(0.55, -0.43, DESK + 0.01);
  group.add(sum);
  const say = (text, color = INK) => sum.redraw((g, w, h) => text && write(g, text, 0, 0, h * 0.92, color, { most: w }));

  const plaques = [];
  function buildPlaques() {
    for (const p of plaques) group.remove(p.g);
    plaques.length = 0;
    const n = people.length,
      small = n > 2;
    people.forEach((who, i) => {
      const w = small ? 1.4 : 2.9,
        h = n === 1 ? 1.1 : 1.02;
      const g = new THREE.Group(),
        body = mesh(box(w, h, 0.2, 0.09, 4), phys(who.color, { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 })),
        face = print(w - 0.06, h - 0.04, 190);
      face.position.z = 0.102;
      g.add(body, face);
      const c = small ? i % 2 : 0.5,
        r = small ? Math.floor(i / 2) : i;
      g.position.set(-3.52 + (c - 0.5) * 1.5, -2.31 + (n === 1 ? 0 : (0.5 - r) * 1.16), DESK);
      group.add(g);
      plaques.push({ g, face, z: 0, aim: 0, crown: false });
      drawPlaque(i);
    });
  }
  function drawPlaque(i) {
    const p = plaques[i],
      who = people[i];
    p.face.redraw((g, w, h) => {
      const small = w < 2,
        b = small ? h * 0.72 : h * 0.9;
      drawBadge(g, who, -w / 2 + b / 2 + 0.06, p.crown ? h * 0.1 : 0, b * (p.crown ? 0.84 : 1), { crown: p.crown });
      const n = wins[i];
      if (small || n > 4) return n && write(g, n, (-w / 2 + b + 0.1 + w / 2) / 2, 0, h * (small ? 0.62 : 0.7), '#fff', { most: 0.6 });
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        g.arc(-w / 2 + b + 0.36 + k * 0.4, 0, 0.13, 0, 7);
        g.fillStyle = k < n ? '#fff' : who.deep;
        g.globalAlpha = k < n ? 1 : 0.38;
        g.fill();
      }
      g.globalAlpha = 1;
    });
  }

  // ── THE RUNNERS ── each is its player's token on a little stand, tipped back to look at you
  const stand = new THREE.LatheGeometry([[0, 0], [0.27, 0], [0.27, 0.06], [0.15, 0.13], [0.12, 0.3], [0, 0.3]].map(([r, h]) => new THREE.Vector2(r, h)), 36).rotateX(Math.PI / 2),
    coin = new THREE.LatheGeometry([[0, -0.06], [0.28, -0.06], [0.315, -0.03], [0.315, 0.03], [0.28, 0.06], [0, 0.06]].map(([r, h]) => new THREE.Vector2(r, h)), 44).rotateX(Math.PI / 2);
  let runners = [];
  function buildRunners() {
    for (const r of runners) group.remove(r.g);
    runners = people.map((who, i) => {
      const g = new THREE.Group(),
        head = new THREE.Group(),
        enamel = phys(who.color, { roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1 }),
        token = print(0.6, 0.6, 300);
      token.material.polygonOffset = false;
      token.redraw((c) => drawBadge(c, who, 0, 0, 0.56));
      token.position.z = 0.064;
      head.add(mesh(coin, enamel), token);
      head.position.set(0, -0.03, 0.4);
      head.rotation.x = 0.52;
      g.add(mesh(stand, phys(who.deep, { roughness: 0.4 })), head);
      group.add(g);
      return { i, g, n: START };
    });
    settleRunners(true);
  }
  // Where runner i stands on step n: at the back of it, so the number in front can be read. Two or more shuffle up.
  function spot(i, n, list = runners) {
    const here = list.filter((r) => r.n === n || r.i === i).map((r) => r.i),
      k = here.indexOf(i),
      many = here.length;
    const off = many === 1 ? [0, 0.17] : many === 2 ? [(k - 0.5) * 0.46, 0.17] : [((k % 2) - 0.5) * 0.46, 0.27 - Math.floor(k / 2) * 0.42];
    return new V3(stepX(n) + off[0], stepY(n) + off[1], stepZ(n));
  }
  const sizeFor = (n) => (runners.filter((r) => r.n === n).length > 1 ? 0.76 : 1);
  function settleRunners(now = false) {
    for (const r of runners) {
      if (r.moving) continue;
      const to = spot(r.i, r.n),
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
  const frameShape = new THREE.Shape();
  roundPath(frameShape, 0.5, 0.55, 0.13);
  const hole = new THREE.Path();
  roundPath(hole, 0.435, 0.485, 0.085);
  frameShape.holes.push(hole);
  const frameGeo = new THREE.ExtrudeGeometry(frameShape, { depth: 0.09, bevelEnabled: false, curveSegments: 6 });
  const signs = [...Array(8).keys()].map(() => {
    const g = new THREE.Group(),
      frame = new THREE.Mesh(frameGeo, new THREE.MeshBasicMaterial({ toneMapped: false })),
      sign = print(0.86, 0.5, 230);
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
    hot = null; // the one a mouse or the Tab key is on
  function offer(list) {
    options = list;
    aim.fill(0);
    signs.forEach((s, k) => {
      const o = (s.o = list[k] ?? null);
      s.g.visible = !!o;
      if (!o) return;
      aim[o.to] = 0.13;
      const who = people[race.now],
        taken = runners.some((r) => r.n === o.to);
      s.frame.material.color.set(who.color);
      s.sign.position.set(0, taken ? 0.3 : 0.23, taken ? 0.86 : 0.4);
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
  const cheer = confetti(['#DC143C', '#4169E1', '#FFD700', '#4CBB17', '#FF7F00', '#ffffff'], { width: 10, top: 8 });
  cheer.mesh.position.y = 1.5;
  group.add(cheer.mesh);
  // the light that jumps from a prime to the button
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 18), new THREE.MeshBasicMaterial({ color: 0xffa62b, toneMapped: false }));
  spark.visible = false;
  group.add(spark);

  const tray = diceTray({
    parent: group,
    n: 2,
    size: D,
    walls: WALLS,
    felt: DESK,
    time,
    calm,
    rest: (i) => new V3(mx + (i - 0.5) * 1.3, my, DESK + D / 2),
    start: (i) => (i ? 5 : 3),
    landed,
  });

  // ── A TURN ──
  let face = '';
  function drawButton() {
    const can = phase === 'over' || phase === 'roll';
    const want = (phase === 'over' ? 'again' : 'roll') + (can ? '' : ' off');
    if (want !== face) {
      face = want;
      button.face.redraw((g, w) => (phase === 'over' ? picture.again : picture.roll)(g, w * 0.5, can ? INK : '#cfccc5'));
    }
    button.ready = can;
  }
  function refresh() {
    drawButton();
    plaques.forEach((p, i) => (p.aim = phase === 'over' ? (race.winner === i ? 0.18 : -0.05) : race && race.now === i ? 0.12 : -0.05));
    ctx.requestRender();
  }
  function newGame() {
    time.clear();
    tray.stop();
    cheer.end();
    spark.visible = false;
    offer([]);
    race = new Race({ players: people.length, first: first % people.length });
    for (let n = 2; n < GOAL; n++) if (isPrime(n)) drawStep(n);
    plaques.forEach((p, i) => p.crown && ((p.crown = false), drawPlaque(i)));
    runners.forEach((r) => ((r.moving = false), (r.n = START), r.g.rotation.set(0, 0, 0)));
    settleRunners(true);
    bell.rotation.x = 0;
    beginTurn();
  }
  function beginTurn(again = false) {
    const who = people[race.now];
    phase = who.owl ? 'owl' : 'roll';
    tray.ready();
    say(race.at[race.now], who.deep);
    refresh();
    ctx.say(`${who.name}${again ? ' lit up a prime and rolls again.' : who.owl ? "'s turn." : `, your turn. You're on ${race.at[race.now]}.`}`);
    if (who.owl) time.after(calm() ? 500 : 750, () => (press(), rollNow()));
  }
  function rollNow(flick = null) {
    if (phase !== 'roll' && phase !== 'owl') return;
    if (phase === 'roll') phase = 'busy';
    buzz(8);
    refresh();
    tray.roll(flick);
  }
  let forced = null;
  function landed(values) {
    buzz(5);
    if (forced) (values = forced), (forced = null);
    race.set(...values);
    const who = people[race.now];
    phase = who.owl ? 'owl' : 'move';
    ctx.say(`${values.join(' and ')}.`);
    choose();
  }
  function choose() {
    const who = people[race.now];
    offer(race.options());
    refresh();
    if (!who.owl) return;
    time.after(calm() ? 400 : 700, () => {
      const to = owlMove(race, level);
      point(to);
      time.after(calm() ? 200 : 480, () => go(to));
    });
  }
  function point(to) {
    hot = to;
    for (const o of options) aim[o.to] = o.to === to ? 0.26 : 0.13;
    ctx.requestRender();
  }
  // The way there. Adding and taking away go one step at a time. Multiplying goes in leaps as long as the number you
  // stood on, dividing in leaps as long as the one you will stand on.
  function path({ from, to, op, die }) {
    if (op === '+' || op === '−') return [...Array(die).keys()].map((k) => from + (op === '+' ? k + 1 : -k - 1));
    const jump = op === '×' ? from : to;
    return [...Array(die - 1).keys()].map((k) => from + (op === '×' ? 1 : -1) * jump * (k + 1));
  }
  function go(to) {
    const did = race.move(to);
    if (!did) return;
    const owl = phase === 'owl',
      who = people[did.who],
      r = runners[did.who];
    phase = 'busy';
    hot = null;
    offer([]);
    refresh();
    tray.spend(did.i);
    buzz(8);
    say(`${did.from} ${did.op} ${did.die}`, who.deep);
    const stops = path(did),
      far = did.op === '×' || did.op === '÷',
      each = calm() ? 0 : far ? Math.max(230, 340 - stops.length * 22) : 165;
    r.moving = true;
    r.g.scale.setScalar(1);
    const hop = (k) => {
      if (k === stops.length) return arrive();
      const from = r.g.position.clone(),
        n = stops[k],
        end = new V3(stepX(n), stepY(n) + 0.17, stepZ(n)),
        high = far ? 1.3 + from.distanceTo(end) * 0.12 : 0.42 + from.distanceTo(end) * 0.05;
      r.n = k === stops.length - 1 ? did.to : -1;
      if (r.n === did.to) end.copy(spot(r.i, r.n));
      time.run(
        each,
        (e) => {
          const s = easeInOut(e);
          r.g.position.lerpVectors(from, end, s);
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
      say(`${did.from} ${did.op} ${did.die} = ${did.to}`, who.deep);
      sfx.put();
      ctx.say(`${did.from} ${spoken[did.op]} ${did.die} is ${did.to}.`);
      settleRunners();
      let wait = calm() ? 250 : 130;
      for (const b of did.bumped) tumble(b), (wait = calm() ? 400 : 760);
      if (did.won) return time.after(150, finish);
      if (!did.done) return time.after(wait, () => ((phase = owl ? 'owl' : 'move'), choose()));
      if (did.again) return time.after(wait, () => takeLight(did.to));
      time.after(wait + (calm() ? 500 : 620), () => beginTurn());
    }
  }
  const spoken = { '+': 'plus', '−': 'minus', '×': 'times', '÷': 'divided by' };
  // knocked off: down the stairs, head over heels
  function tumble({ who, to }) {
    const r = runners[who],
      from = r.g.position.clone();
    r.n = to;
    r.moving = true;
    buzz([6, 40, 6]);
    sfx.none();
    ctx.say(`${people[who].name} tumbles down to ${to}.`);
    const end = spot(who, to);
    time.run(
      620,
      (k) => {
        r.g.position.lerpVectors(from, end, k);
        r.g.position.z += Math.abs(Math.sin(Math.PI * k * 2)) * (0.9 - 0.5 * k);
        r.g.rotation.x = Math.PI * 2 * easeOut(k);
      },
      () => ((r.moving = false), r.g.rotation.set(0, 0, 0), sfx.disc(0.7), settleRunners()),
      { calm: calm() },
    );
  }
  // the prime's light leaps to the button, and the step goes dark
  function takeLight(n) {
    drawStep(n);
    sfx.keep();
    buzz(12);
    const from = new V3(stepX(n), stepY(n), stepZ(n) + 0.3),
      to = new V3(BUTTON.x, BUTTON.y, DESK + 0.4);
    spark.visible = true;
    time.run(
      560,
      (k) => {
        spark.position.lerpVectors(from, to, easeInOut(k));
        spark.position.z += Math.sin(Math.PI * k) * 2.4;
        spark.scale.setScalar(0.6 + Math.sin(Math.PI * k) * 0.9);
      },
      () => ((spark.visible = false), sfx.pick(), beginTurn(true)),
      { calm: calm() },
    );
  }
  function finish() {
    phase = 'over';
    first++;
    const w = race.winner,
      who = people[w];
    wins[w]++;
    if (people.some((p) => p.owl)) level = Math.max(0, Math.min(LEVELS.length - 1, level + (who.owl ? -1 : 1)));
    plaques[w].crown = true;
    drawPlaque(w);
    refresh();
    ctx.say(`${who.name} ${people.length === 1 ? `reached ${GOAL} in ${race.rolls[w]} rolls` : 'wins'}.`);
    sfx.bell();
    time.run(2100, (k) => (bell.rotation.x = Math.sin(k * 22) * 0.55 * (1 - k) ** 1.5), null, { calm: calm() });
    const r = runners[w],
      z = r.g.position.z;
    time.run(900, (k) => (r.g.position.z = z + Math.abs(Math.sin(Math.PI * 3 * k)) * 0.7 * (1 - k * 0.6)), () => (r.g.position.z = z), { calm: calm() });
    if (who.owl) return;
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
    if (phase === 'roll') rollNow();
  }
  // The step nearest a finger, of those that can be gone to. They're small on a phone, so near is good enough.
  function optionAt(x, y) {
    let best = null,
      least = Infinity;
    for (const o of options) {
      const s = stepZ(o.to) + 0.15,
        a = ctx.screen(new V3(stepX(o.to), stepY(o.to), s)),
        b = ctx.screen(new V3(stepX(o.to) + PX, stepY(o.to), s)),
        up = ctx.screen(new V3(stepX(o.to), stepY(o.to) + 0.3, s + 0.35));
      const reach = Math.max(24, Math.hypot(b.x - a.x, b.y - a.y) * 0.68),
        d = Math.min(Math.hypot(a.x - x, a.y - y), Math.hypot(up.x - x, up.y - y));
      if (d < reach && d < least) [best, least] = [o, d];
    }
    return best;
  }
  function grabAt(x, y) {
    if (phase === 'move') {
      const o = optionAt(x, y);
      if (o) return { to: o.to };
    }
    const p = ptr.pick(x, y, [button, felt, ...tray.meshes])?.userData.pick;
    if (!p) return null;
    if (p.button) return button.ready ? p : null;
    return phase === 'roll' ? p : null;
  }
  gestures(ctx, {
    slop: 7,
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover(e) {
      const p = grabAt(e.clientX, e.clientY);
      if (phase === 'move' && (p?.to ?? null) !== hot) point(p?.to ?? null);
      return !!p;
    },
    tap(p) {
      if (p.to) return phase === 'move' && go(p.to);
      if (p.button) return push();
      if (phase === 'roll') push();
    },
    start(p) {
      if (p.button || p.to || phase !== 'roll') return false;
      tray.scoop();
    },
    move: (p, e) => tray.held && tray.carry(ptr.onZ(e.clientX, e.clientY, DESK + 1.5)),
    drop(p, e, cancelled) {
      if (!tray.held) return;
      const v = cancelled ? null : tray.letGo();
      v ? rollNow(v) : tray.putBack();
    },
  });
  on('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter' || e.key.toLowerCase() === 'r') && button.ready) return e.preventDefault(), push();
    if (phase !== 'move') return;
    const sorted = [...options].sort((a, b) => a.to - b.to),
      by = ['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : ['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : 0;
    if (by) {
      e.preventDefault();
      const i = sorted.findIndex((o) => o.to === hot);
      point(sorted[(i < 0 ? (by > 0 ? 0 : sorted.length - 1) : i + by + sorted.length) % sorted.length].to);
    } else if ((e.key === ' ' || e.key === 'Enter') && hot) e.preventDefault(), go(hot);
  });
  $('again').onclick = () => race && ((first += phase === 'over' ? 0 : 1), newGame());

  buildPlaques();
  buildRunners();
  for (let n = 1; n <= GOAL; n++) drawStep(n);
  // before anybody sits down, two runners on their way, so it looks like what it is
  [12, 35].forEach((n, i) => (runners[i].n = n));
  settleRunners(true);
  placeSteps();
  drawButton();

  const BACK = 6 * PY + 0.1,
    TOPZ = LOW + 5 * RISE + 2.1;
  const all = new THREE.Box3(new V3(-WIDE / 2, FRONT, 0), new V3(WIDE / 2, BACK, TOPZ));
  const corners = [-1, 1].flatMap((s) => [new V3((s * WIDE) / 2, FRONT, 0), new V3((s * WIDE) / 2, FRONT, DESK), new V3((s * WIDE) / 2, BACK, LOW + 5 * RISE)]).concat(new V3(stepX(GOAL), BACK, TOPZ));
  return {
    bounds: () => all,
    corners: () => corners,
    view: () => ({ el: 0.98, az: 0 }),
    seat(list) {
      const same = race && list.map((p) => p.name).join() === people.map((p) => p.name).join();
      people = list;
      if (!same) (wins = list.map(() => 0)), (level = LEVEL), (first = 0);
      buildPlaques();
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
      for (let n = 1; n <= GOAL; n++) {
        const far = aim[n] - lift[n];
        if (!far) continue;
        lift[n] = Math.abs(far) < 0.003 || calm() ? aim[n] : lift[n] + far * 0.3;
        steps = true;
      }
      if (steps) placeSteps(), (moving = true);
      for (const s of signs) if (s.o) s.g.position.set(stepX(s.o.to), stepY(s.o.to), stepZ(s.o.to) + lift[s.o.to] - 0.07);
      for (const r of runners) if (!r.moving && lift[r.n]) r.lifted = true;
      for (const p of plaques) {
        const far = p.aim - p.z;
        if (Math.abs(far) > 0.002) (p.z += far * (calm() ? 1 : 0.28)), (moving = true);
        else p.z = p.aim;
        p.g.position.z = DESK + p.z;
      }
      const lit = button.ready && ctx.focused;
      if (lit && !button.since) button.since = now;
      if (!lit) button.since = 0;
      const age = lit ? now - button.since : 0,
        want = lit ? 0.8 - (age < 2400 && !calm() ? 0.5 * Math.sin((age / 800) * Math.PI) ** 2 : 0) : 0;
      if (Math.abs(button.glow.material.opacity - want) > 0.004) (button.glow.material.opacity = want), (moving = true);
      if (lit && age < 2400) moving = true;
      return moving;
    },
    choices() {
      if (button.ready) return [{ id: 'button', label: phase === 'over' ? 'Play again' : `Roll the dice. You're on ${race.at[race.now]}`, act: push }];
      if (phase !== 'move') return [];
      return [...options].sort((a, b) => a.to - b.to).map((o) => ({ id: 'to' + o.to, label: `${race.at[race.now]} ${spoken[o.op]} ${o.die}: go to ${o.to}${race.lit.has(o.to) ? ', a prime, lit' : isPrime(o.to) ? ', a prime' : ''}`, act: () => go(o.to) }));
    },
    point: (id) => phase === 'move' && point(id?.startsWith('to') ? +id.slice(2) : null),
    save: () => ({ phase, players: people.map((p) => p.name), now: race?.now, at: race && [...race.at], dice: race?.dice && [...race.dice], shown: tray.dice.map((_, i) => tray.valueOf(i)), options: options.map((o) => o.to), signs: signs.filter((s) => s.o && s.g.visible).map((s) => s.o.op + s.o.die), stand: runners.map((r) => ({ n: r.n, moving: !!r.moving, x: +r.g.position.x.toFixed(2), y: +r.g.position.y.toFixed(2), z: +r.g.position.z.toFixed(2) })), lit: race && race.lit.size, winner: race?.winner, wins: [...wins], level, rolls: race && [...race.rolls], crown: plaques.map((p) => p.crown) }),
    targets() {
      group.updateMatrixWorld(true);
      const o = { button: new V3(BUTTON.x, BUTTON.y, DESK + 0.2), felt: new V3(WALLS.x0 + 0.5, WALLS.y1 - 0.3, DESK), sum: sum.position.clone() };
      for (let n = 1; n <= GOAL; n++) o['step' + n] = new V3(stepX(n), stepY(n), stepZ(n) + lift[n]);
      return o;
    },
    // for a test: put the runners somewhere, and let the next roll come up as asked
    stage(at, dice) {
      at.forEach((n, i) => ((race.at[i] = n), (runners[i].n = n)));
      settleRunners(true);
      say(race.at[race.now], people[race.now].deep);
      forced = dice;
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
// a small flame, w across, its middle at x, y
function flame(g, x, y, w) {
  const f = (s, color) => {
    g.beginPath();
    g.moveTo(x, y - w * 0.52 * s);
    g.bezierCurveTo(x + w * 0.1 * s, y - w * 0.2 * s, x + w * 0.42 * s, y - w * 0.02 * s, x + w * 0.34 * s, y + w * 0.26 * s);
    g.bezierCurveTo(x + w * 0.27 * s, y + w * 0.52 * s, x - w * 0.27 * s, y + w * 0.52 * s, x - w * 0.34 * s, y + w * 0.26 * s);
    g.bezierCurveTo(x - w * 0.4 * s, y + w * 0.02 * s, x - w * 0.16 * s, y - w * 0.06 * s, x, y - w * 0.52 * s);
    g.fillStyle = color;
    g.fill();
  };
  f(1, '#fff3c9');
  y += w * 0.12;
  f(0.55, '#ff8a12');
}
function star(g, x, y, r, color) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5,
      q = i % 2 ? r * 0.47 : r;
    g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.closePath();
  g.fillStyle = color;
  g.fill();
}
