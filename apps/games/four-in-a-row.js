// Four in a Row, standing in the Garden's room. The rules and the owl are in four-rules.js; this file is what
// you see and touch. Local to ctx.group: x across, y away from you, z up, one unit = 10 cm.
//
// A white rack you can see through, on a console with every disc still to come lying in it like a roll of coins.
// Whoever's turn it is, their next disc floats over the rack. Tap a column and it drops there, or put a finger on
// the rack, slide until the disc is where you want it, and let go. A ring shows the hole it will land in.
import * as THREE from 'three';
import { aluminium, box, buzz, gestures, mesh, phys, pointer, porcelain, V3 } from '../../garden/kit.js';
import { COLS, Four, LEVELS, ROWS, START, cell, owlColumn } from './four-rules.js';
import { INK, clock, confetti, easeInOut, easeOut, picture, print, pushButton, write } from './parts.js';
import { drawBadge, party } from './players.js';
import { sfx } from './sound.js';

const P = 1.06, // from one hole to the next
  HOLE = 0.425,
  R = 0.475, // a disc
  T = 0.17,
  Z0 = 2.3, // the middle of the bottom row
  TOP = Z0 + (ROWS - 1) * P,
  FLOAT = TOP + 1.06, // where the next disc waits
  W = COLS * P + 0.36,
  LOW = Z0 - P / 2 - 0.14,
  HIGH = TOP + P / 2 + 0.1,
  GRAVITY = 78, // a little under the real thing for a rack this size, so it feels heavy and an eye can follow it
  EACH = (COLS * ROWS) / 2;
const colX = (c) => (c - (COLS - 1) / 2) * P,
  rowZ = (r) => Z0 + r * P;
// the console in front: its sloping face, and the groove the rolls lie in
const FACE = { y0: -2.62, z0: 0.18, y1: -1.9, z1: 1.04 },
  TILT = Math.atan2(FACE.z1 - FACE.z0, FACE.y1 - FACE.y0),
  ROLL = { y: -1.24, z: 1.04 + R - 0.09 },
  WIDE = 8.7;

function discGeometry() {
  // turned on a lathe: a raised rim, a dished face, so it catches the light like enamel on metal
  const side = [[R, 0], [R, 0.25], [R * 0.99, 0.4], [R * 0.93, 0.5], [R * 0.79, 0.5], [R * 0.75, 0.34], [R * 0.7, 0.32], [0, 0.32]].map(([r, h]) => new THREE.Vector2(r, h * T));
  const back = new THREE.LatheGeometry(side, 44), // a lathe turns round y, which is the way a disc faces in the rack
    half = back.clone().rotateX(Math.PI);
  const pos = [],
    nor = [],
    uv = [];
  for (const [g, s] of [[half.toNonIndexed(), 1], [back.toNonIndexed(), -1]]) {
    const p = g.attributes.position,
      n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      uv.push(0.5 + (s * p.getX(i)) / (R * 2.04), 0.5 + p.getZ(i) / (R * 2.04));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
function discMaterial(who) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = who.color;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = who.deep;
  g.globalAlpha = 0.28;
  g.beginPath();
  g.arc(128, 128, 97, 0, 7);
  g.fill();
  g.globalAlpha = 1;
  drawBadge(g, who, 128, 128, 172, { plain: true });
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshPhysicalMaterial({ map, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.22 });
}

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
    game = null,
    first = 0,
    level = START,
    wins = [0, 0],
    phase = 'wait'; // wait: nobody has sat down · play · drop · owl · over · clear
  const time = clock();
  const china = porcelain(),
    metal = aluminium();
  // The room's light comes from above, so whatever stands up straight gets a little of its own, or white looks gray.
  const sheet = porcelain(),
    pillar = aluminium();
  sheet.emissive.set(0xfffaf2);
  sheet.emissiveIntensity = 0.2;
  pillar.emissive.set(0xffffff);
  pillar.emissiveIntensity = 0.16;

  // ── THE RACK ── two white sheets with the discs running between them
  const rack = new THREE.Group();
  group.add(rack);
  const outline = new THREE.Shape(),
    r = 0.3,
    x = W / 2;
  outline.moveTo(-x + 0.08, LOW).lineTo(x - 0.08, LOW).lineTo(x, LOW + 0.08).lineTo(x, HIGH - r).quadraticCurveTo(x, HIGH, x - r, HIGH).lineTo(-x + r, HIGH).quadraticCurveTo(-x, HIGH, -x, HIGH - r).lineTo(-x, LOW + 0.08).closePath();
  for (let c = 0; c < COLS; c++) for (let q = 0; q < ROWS; q++) outline.holes.push(new THREE.Path().absarc(colX(c), rowZ(q), HOLE + 0.03, 0, Math.PI * 2, true));
  const sheetGeo = new THREE.ExtrudeGeometry(outline, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 3, curveSegments: 20 }).rotateX(Math.PI / 2);
  const behind = aluminium(); // silver, so an empty hole shows its edge
  behind.emissive.set(0xffffff);
  behind.emissiveIntensity = 0.08;
  for (const [y, mat] of [[-0.125, sheet], [0.175, behind]]) {
    const m = mesh(sheetGeo, mat);
    m.position.y = y;
    m.userData.pick = { rack: true };
    rack.add(m);
  }
  for (const s of [-1, 1]) {
    // a post at each end, and the foot it stands on
    const post = mesh(box(0.3, 0.52, HIGH - 0.1, 0.1, 4), pillar);
    post.position.set(s * (W / 2 + 0.14), 0, (HIGH - 0.1) / 2 + 0.1);
    const foot = mesh(box(0.56, 3.0, 0.24, 0.1, 4), metal);
    foot.position.set(s * (W / 2 + 0.14), 0.35, 0.12);
    rack.add(post, foot);
  }
  // what they fall into at the end, and the bar that lets them go
  const hopper = mesh(box(W - 0.06, 0.46, LOW - 0.02, 0.07), sheet);
  hopper.position.set(0, 0, (LOW - 0.02) / 2);
  const bar = mesh(box(W + 0.02, 0.56, 0.13, 0.05), metal);
  bar.position.set(0, 0, LOW + 0.02);
  rack.add(hopper, bar);

  // ── THE CONSOLE ──
  const side = new THREE.Shape();
  side.moveTo(FACE.y0, 0.06).lineTo(FACE.y0, FACE.z0).lineTo(FACE.y1, FACE.z1).lineTo(-0.42, FACE.z1).lineTo(-0.42, 0.06).closePath();
  const deskGeo = new THREE.ExtrudeGeometry(side, { depth: WIDE - 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 4 });
  // the profile was drawn in (y, z); stand it along x
  deskGeo.applyMatrix4(new THREE.Matrix4().makeBasis(new V3(0, 1, 0), new V3(0, 0, 1), new V3(1, 0, 0))).translate(-(WIDE - 0.12) / 2, 0, 0);
  const desk = mesh(deskGeo, china);
  group.add(desk);
  for (const s of [-1, 1]) {
    const cradle = mesh(new THREE.CapsuleGeometry(0.055, WIDE - 0.5, 6, 16).rotateZ(Math.PI / 2), metal);
    cradle.position.set(0, ROLL.y + s * 0.36, FACE.z1 + 0.09);
    group.add(cradle);
  }
  const mid = { y: (FACE.y0 + FACE.y1) / 2, z: (FACE.z0 + FACE.z1) / 2 };
  const slope = (o, px, up = 0) => {
    o.rotation.x = TILT;
    o.position.set(px, mid.y, mid.z).addScaledVector(new V3(0, -Math.sin(TILT), Math.cos(TILT)), 0.06 + up);
    return o;
  };
  const again = pushButton(0.47, { again: true });
  slope(again, 0);
  again.face.redraw((g, w) => picture.again(g, w * 0.5, '#cfccc5'));
  group.add(again);
  const plaques = [0, 1].map((i) => {
    const g = new THREE.Group(),
      w = 3.1,
      h = 0.86,
      body = mesh(box(w, h, 0.2, 0.09, 4), phys(0xffffff, { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 })),
      face = print(w - 0.06, h - 0.04, 190);
    face.position.z = 0.102;
    g.add(body, face);
    slope(g, (i ? 1 : -1) * 2.3);
    group.add(g);
    return { g, body, face, z: 0, aim: 0, crown: false, side: i };
  });
  function drawPlaque(i) {
    const p = plaques[i],
      who = people[i];
    p.body.material.color.set(who.color);
    p.face.redraw((g, w, h) => {
      const b = h * 0.92,
        s = i ? 1 : -1; // the token on the outside, the games won next to the button
      drawBadge(g, who, s * (w / 2 - b / 2 - 0.1), p.crown ? h * 0.1 : 0, b * (p.crown ? 0.84 : 1), { crown: p.crown });
      // one bead for each game won, and a figure once there are too many to see at a glance
      const n = wins[i],
        room = w - b - 0.4,
        from = -s * (w / 2 - 0.3);
      if (n > 5) return write(g, n, from + (s * room) / 2 - s * 0.1, 0, h * 0.74, '#fff');
      for (let k = 0; k < 5; k++) {
        g.beginPath();
        g.arc(from + s * k * 0.36, 0, 0.13, 0, 7);
        g.fillStyle = k < n ? '#fff' : who.deep;
        g.globalAlpha = k < n ? 1 : 0.38;
        g.fill();
      }
      g.globalAlpha = 1;
    });
  }

  // ── THE DISCS ──
  const discGeo = discGeometry(),
    ONEDGE = Math.PI / 2; // lying in the groove, seen from the side
  const gap = 0.171;
  const inRoll = (i, k) => new V3((i ? 1 : -1) * (WIDE / 2 - 0.42 - (EACH - 1 - k) * gap), ROLL.y, ROLL.z); // k = 0 is the next to go, at the inner end
  let discs = [];
  function buildDiscs() {
    for (const d of discs) group.remove(d.m);
    const mats = people.map(discMaterial);
    discs = [0, 1].flatMap((i) =>
      [...Array(EACH).keys()].map((k) => {
        const m = mesh(discGeo, mats[i]);
        group.add(m);
        const d = { i, k, m, at: null };
        rest(d);
        return d;
      }),
    );
  }
  function rest(d) {
    d.at = null;
    d.used = false;
    d.m.visible = true;
    d.m.scale.setScalar(1);
    d.m.position.copy(inRoll(d.i, d.k));
    d.m.rotation.set(0, 0, d.i ? -ONEDGE : ONEDGE);
  }
  const nextOf = (i) => discs.find((d) => d.i === i && !d.used);
  let up = null; // the disc over the rack: { d, col, x }
  let hand = null; // a finger is moving it

  // Where it will land. The four rings also light the four that win.
  const ringGeo = new THREE.TorusGeometry(HOLE + 0.02, 0.05, 12, 56).rotateX(Math.PI / 2),
    goldGeo = new THREE.TorusGeometry(HOLE + 0.05, 0.085, 14, 56).rotateX(Math.PI / 2);
  const rings = [...Array(13).keys()].map(() => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, toneMapped: false }));
    m.visible = false;
    group.add(m);
    return m;
  });
  function mark() {
    const show = phase === 'play' && up && up.risen && game.height(up.col) < ROWS && (hand || up.shown);
    if (phase !== 'over') rings[0].visible = !!show;
    if (!show) return;
    rings[0].geometry = ringGeo;
    rings[0].position.set(colX(up.col), -0.2, rowZ(game.height(up.col)));
    rings[0].material.color.set(people[up.d.i].color);
    rings[0].material.opacity = 0.9;
  }
  const cheer = confetti(['#DC143C', '#4169E1', '#FFD700', '#4CBB17', '#FF7F00', '#ffffff'], { width: 9, top: 11 });
  cheer.mesh.position.y = -1.4;
  group.add(cheer.mesh);

  // ── A TURN ──
  function refresh() {
    plaques.forEach((p, i) => (p.aim = phase === 'over' ? (game.winner === i || game.winner === null ? 0.16 : -0.05) : game && game.now === i ? 0.13 : -0.05));
    const can = phase === 'over';
    if (can !== again.ready) again.face.redraw((g, w) => picture.again(g, w * 0.5, can ? INK : '#cfccc5'));
    again.ready = can;
    mark();
    ctx.requestRender();
  }
  function newGame() {
    time.clear();
    cheer.end();
    hand = up = null;
    bar.position.x = 0;
    rings.forEach((m) => (m.visible = false));
    discs.forEach(rest);
    game = new Four({ first: first % 2 });
    plaques.forEach((p, i) => p.crown && ((p.crown = false), drawPlaque(i)));
    beginTurn();
  }
  function beginTurn() {
    const who = people[game.now],
      d = nextOf(game.now),
      col = 3;
    d.used = true;
    up = { d, col, x: colX(col), risen: false, shown: false };
    phase = who.owl ? 'owl' : 'play';
    refresh();
    ctx.say(`${who.name}${who.owl ? "'s turn." : ', your turn.'}`);
    // out of the roll, over the top of the rack, turning to show its face
    const from = d.m.position.clone(),
      a0 = d.m.rotation.z,
      mine = up;
    time.run(
      460,
      (k) => {
        const e = easeInOut(k),
          lift = easeOut(k);
        d.m.position.set(from.x + (mine.x - from.x) * e, from.y * (1 - e), from.z + (FLOAT - from.z) * lift);
        d.m.rotation.z = a0 * (1 - e);
      },
      () => {
        mine.risen = true;
        mark();
        if (mine.then) mine.then();
      },
      { calm: calm() },
    );
    if (who.owl) time.after(calm() ? 500 : 820, owlLooks);
  }
  function aimAt(col) {
    if (!up || col === up.col) return;
    up.col = col;
    up.x = colX(col);
    sfx.tick();
    mark();
    ctx.requestRender();
  }
  function letGo(col) {
    if (phase !== 'play' && phase !== 'owl') return;
    const mine = up;
    if (!mine) return;
    if (game.height(col) >= ROWS) {
      buzz([4, 30, 4]);
      sfx.none();
      ctx.refuse(mine.d.m);
      return;
    }
    aimAt(col);
    const owl = phase === 'owl';
    phase = 'drop';
    refresh();
    // a quick tap may come while the disc is still on its way up
    const go = () => slide(mine, () => fall(mine.d, col, owl));
    if (mine.risen) go();
    else mine.then = go;
  }
  function slide(mine, then) {
    const m = mine.d.m,
      x0 = m.position.x,
      far = Math.abs(mine.x - x0);
    time.run(far < 0.03 ? 0 : 60 + far * 34, (k) => (m.position.x = x0 + (mine.x - x0) * easeInOut(k)), then, { calm: calm() });
  }
  function fall(d, col) {
    const { row, at, by, won } = game.drop(col),
      floor = rowZ(row);
    up = null;
    d.at = at;
    d.m.position.set(colX(col), 0, FLOAT);
    d.m.rotation.set(0, 0, 0);
    ctx.say(`${people[by].name}: column ${col + 1}.`);
    const landed = () => {
      d.m.position.z = floor;
      if (won || game.over) finish();
      else beginTurn();
    };
    drop(d, floor, landed, () => buzz(8));
  }
  // Down between the sheets, a knock, two small bounces, still.
  function drop(d, floor, then, knock) {
    if (calm()) return (d.m.position.z = floor), sfx.clack(0.4), then();
    const top = d.m.position.z,
      t1 = Math.sqrt((2 * (top - floor)) / GRAVITY),
      v1 = GRAVITY * t1 * 0.24,
      t2 = (2 * v1) / GRAVITY,
      v2 = v1 * 0.3,
      t3 = (2 * v2) / GRAVITY,
      all = t1 + t2 + t3;
    let hits = 0;
    const hit = (n, hard) => hits < n && ((hits = n), sfx.disc(hard), n === 1 && knock?.());
    time.run(
      all * 1000,
      (k) => {
        const t = k * all;
        let z;
        if (t < t1) z = top - (GRAVITY * t * t) / 2;
        else if (t < t1 + t2) {
          const s = t - t1;
          z = floor + v1 * s - (GRAVITY * s * s) / 2;
        } else {
          const s = t - t1 - t2;
          z = floor + v2 * s - (GRAVITY * s * s) / 2;
        }
        if (t >= t1) hit(1, Math.min(1, 0.35 + (top - floor) / 9));
        if (t >= t1 + t2) hit(2, 0.12);
        d.m.position.z = Math.max(floor, z);
      },
      then,
    );
  }
  const discAt = (at) => discs.find((d) => d.at === at);
  function finish() {
    phase = 'over';
    first++;
    up = null;
    const w = game.winner;
    if (w === null) {
      ctx.say('The rack is full. Nobody has four.');
      sfx.keep();
      return refresh();
    }
    const who = people[w];
    wins[w]++;
    if (people.some((p) => p.owl)) level = Math.max(0, Math.min(LEVELS.length - 1, level + (who.owl ? -1 : 1)));
    plaques[w].crown = true;
    ctx.say(`${who.name} ${who.owl ? 'has' : 'made'} four in a row.`);
    // the four step out one after another, each with its ring lit
    game.four.forEach((at, n) => {
      time.after(calm() ? 0 : 140 + n * 170, () => {
        const m = discAt(at).m,
          ring = rings[n];
        sfx.count(n * 2);
        ring.visible = true;
        ring.geometry = goldGeo;
        ring.material.color.set(0xffc928);
        ring.material.opacity = 1;
        ring.position.set(colX(at % COLS), -0.2, rowZ(Math.floor(at / COLS)));
        time.run(260, (k) => {
          m.position.y = -0.17 * easeOut(k);
          ring.scale.setScalar(1 + 0.16 * Math.sin(Math.PI * k));
        }, null, { calm: calm() });
        ctx.requestRender();
      });
    });
    time.after(calm() ? 0 : 200 + game.four.length * 170, () => {
      drawPlaque(w);
      who.owl ? sfx.keep() : sfx.win();
      if (!who.owl && !calm()) cheer.burst(performance.now());
      refresh();
    });
    plaques.forEach((p, i) => (p.aim = i === w ? 0.16 : -0.05));
    mark();
  }
  // Slide the bar out and they all come down. They run back into their rolls and a new game begins.
  function letAllGo() {
    if (phase !== 'over') return;
    phase = 'clear';
    time.clear();
    cheer.end();
    rings.forEach((m) => (m.visible = false));
    refresh();
    sfx.press();
    if (calm()) return newGame();
    time.run(170, (k) => (bar.position.x = 0.62 * easeInOut(k)));
    let last = 0;
    for (const d of discs) {
      if (d.at === null) continue;
      const m = d.m,
        z0 = m.position.z,
        wait = 90 + (d.at % COLS) * 26 + Math.floor(d.at / COLS) * 16 + Math.random() * 22,
        t = Math.sqrt((2 * (z0 - 1.05)) / GRAVITY) * 1000;
      time.run(t, (k) => ((m.position.y *= 0.7), (m.position.z = z0 - (GRAVITY * ((k * t) / 1000) ** 2) / 2)), () => ((m.visible = false), sfx.disc(0.2 + Math.random() * 0.4)), { delay: wait });
      last = Math.max(last, wait + t);
    }
    time.after(last + 120, () => {
      time.run(170, (k) => (bar.position.x = 0.62 * (1 - easeInOut(k))));
      // back into the groove from the inside out
      const back = discs.filter((d) => d.used).sort((a, b) => b.k - a.k);
      back.forEach((d, n) => {
        time.after(n * 17, () => {
          rest(d);
          const to = d.m.position.clone();
          if (n % 2 === 0) sfx.flap(n);
          time.run(150, (k) => (d.m.position.z = to.z + (1 - easeOut(k)) * 0.7));
        });
      });
      time.after(back.length * 17 + 190, newGame);
    });
  }

  // ── THE OWL ── it slides along, looks, and drops
  function owlLooks() {
    if (phase !== 'owl') return;
    const col = owlColumn(game, level),
      over = game.open.filter((c) => c !== col && Math.abs(c - col) < 3),
      glance = over.length && Math.random() < 0.55 ? over[Math.floor(Math.random() * over.length)] : col;
    aimAt(glance);
    time.after(calm() ? 0 : 380, () => {
      aimAt(col);
      time.after(calm() ? 200 : 380, () => letGo(col));
    });
  }

  // ── HANDS ──
  const ptr = pointer(ctx);
  const things = () => [rack, again, ...discs.map((d) => d.m), desk];
  const colOf = (px) => Math.max(0, Math.min(COLS - 1, Math.round(px / P + (COLS - 1) / 2)));
  // where a finger points on the upright plane the discs run in
  const onRack = (px, py) => ptr.ray(px, py).intersectPlane(new THREE.Plane(new V3(0, 1, 0), 0.1), new V3());
  const nearRack = (p) => p && Math.abs(p.x) < W / 2 + 0.3 && p.z > LOW - 0.2 && p.z < FLOAT + 0.75;
  function grabAt(px, py) {
    const o = ptr.pick(px, py, [again]);
    if (o) return again.ready ? { again: true } : null;
    if (phase !== 'play' && phase !== 'drop' && phase !== 'owl') return null;
    const p = onRack(px, py);
    if (!nearRack(p)) return null;
    // the console may be in the way
    const hit = ptr.pick(px, py, things().filter((t) => t !== rack));
    if (!hit && ptr.caster.ray.direction.y < 0) return null; // from behind, the rack is only something to look at
    return { col: colOf(p.x) };
  }
  gestures(ctx, {
    slop: 7,
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover(e) {
      const p = grabAt(e.clientX, e.clientY);
      if (phase === 'play' && up) {
        if (p?.col !== undefined) (up.shown = true), aimAt(p.col);
        else up.shown = false;
        mark();
        ctx.requestRender();
      }
      return !!p && (p.again || phase === 'play');
    },
    tap(p, e) {
      if (p.again) return press(), letAllGo();
      if (phase === 'play') letGo(p.col);
    },
    start(p) {
      if (p.again || phase !== 'play' || !up) return false;
      hand = { col: p.col };
      up.shown = true;
      aimAt(p.col);
      mark();
    },
    move(p, e) {
      if (!hand || !up) return;
      const q = onRack(e.clientX, e.clientY);
      if (!q) return;
      hand.x = Math.max(colX(0), Math.min(colX(COLS - 1), q.x));
      hand.off = Math.abs(q.x) > W / 2 + 1.3 || q.z < -0.2;
      aimAt(colOf(q.x));
    },
    drop(p, e, cancelled) {
      const h = hand;
      hand = null;
      if (!h || !up) return;
      if (!cancelled && !h.off) return letGo(up.col);
      up.shown = false; // let go well away from the rack: changed your mind
      mark();
    },
  });
  function press() {
    sfx.press();
    time.run(190, (k) => (again.cap.position.z = -0.1 * Math.sin(Math.PI * k)), () => (again.cap.position.z = 0));
  }
  on('keydown', (e) => {
    const n = '1234567'.indexOf(e.key);
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (phase === 'over' && (e.key === ' ' || e.key === 'Enter')) return e.preventDefault(), press(), letAllGo();
    if (phase !== 'play' || !up) return;
    up.shown = true;
    if (n >= 0) letGo(n);
    else if (by) e.preventDefault(), aimAt(Math.max(0, Math.min(COLS - 1, up.col + by)));
    else if ([' ', 'Enter', 'ArrowDown'].includes(e.key)) e.preventDefault(), letGo(up.col);
    mark();
  });
  $('again').onclick = () => {
    if (!game || phase === 'clear') return;
    if (game.moves.length && phase !== 'over') first++; // whoever hasn't just started
    if (!game.moves.length) return newGame();
    phase = 'over';
    letAllGo();
  };

  buildDiscs();
  plaques.forEach((_, i) => drawPlaque(i));
  // before anybody sits down: a rack with a few already in it, so it looks like what it is
  function dress() {
    const show = [[3, 0], [2, 1], [3, 1], [3, 0], [4, 0], [2, 0], [4, 1], [1, 1]],
      high = Array(COLS).fill(0);
    for (const [c, i] of show) {
      const d = nextOf(i);
      d.used = true;
      d.at = cell(c, high[c]);
      d.m.rotation.z = 0;
      d.m.position.set(colX(c), 0, rowZ(high[c]++));
    }
  }
  dress();
  refresh();

  const all = new THREE.Box3(new V3(-WIDE / 2 - 0.02, FACE.y0 - 0.1, 0), new V3(WIDE / 2 + 0.02, 1.85, HIGH + 0.05)),
    tall = all.clone();
  tall.max.z = FLOAT + 0.75;
  const corners = [-1, 1].flatMap((s) => [new V3((s * WIDE) / 2, FACE.y0, 0.06), new V3((s * WIDE) / 2, FACE.y0, 0.2), new V3(s * (W / 2 + 0.35), 0, 0), new V3(s * (W / 2 + 0.3), 0, FLOAT + 0.55)]);
  return {
    bounds: () => (game ? tall : all),
    corners: () => corners,
    view: () => ({ el: 0.3, az: 0 }),
    seat(list) {
      const same = list.map((p) => p.name).join() === people.map((p) => p.name).join() && game;
      people = list;
      if (!same) (wins = [0, 0]), (level = START), (first = 0);
      buildDiscs();
      plaques.forEach((p, i) => ((p.crown = false), drawPlaque(i)));
      newGame();
    },
    directTap: (px, py) => !!grabAt(px, py),
    holds: () => !!hand,
    tick(now) {
      let moving = time.tick(now);
      if (cheer.tick(now)) moving = true;
      if (up?.risen && phase !== 'drop') {
        // it follows a finger closely and a column softly, and breathes a little while a child is thinking
        const m = up.d.m,
          want = hand?.x ?? up.x,
          far = want - m.position.x;
        if (Math.abs(far) > 0.003) (m.position.x += far * (calm() ? 1 : hand ? 0.55 : 0.26)), (moving = true);
        else m.position.x = want;
        up.tip = (up.tip ?? 0) * 0.8 + Math.max(-0.35, Math.min(0.35, far * 0.5)) * 0.2;
        m.rotation.y = calm() ? 0 : up.tip;
        if (Math.abs(up.tip) > 0.002) moving = true;
      }
      for (const p of plaques) {
        const far = p.aim - p.z;
        if (Math.abs(far) > 0.002) (p.z += far * (calm() ? 1 : 0.28)), (moving = true);
        else p.z = p.aim;
        slope(p.g, p.g.position.x, p.z);
      }
      const lit = again.ready && ctx.focused;
      if (lit && !again.since) again.since = now;
      if (!lit) again.since = 0;
      const age = lit ? now - again.since : 0,
        want = lit ? 0.85 - (age < 2400 && !calm() ? 0.5 * Math.sin((age / 800) * Math.PI) ** 2 : 0) : 0;
      if (Math.abs(again.glow.material.opacity - want) > 0.004) (again.glow.material.opacity = want), (moving = true);
      if (lit && age < 2400) moving = true;
      return moving;
    },
    choices() {
      if (phase === 'over') return [{ id: 'again', label: 'Play again', act: () => (press(), letAllGo()) }];
      if (phase !== 'play') return [];
      return game.open.map((c) => ({ id: 'col' + c, label: `Column ${c + 1}, ${game.height(c)} in it`, act: () => letGo(c) }));
    },
    point(id) {
      if (phase !== 'play' || !up) return;
      up.shown = !!id;
      if (id?.startsWith('col')) aimAt(+id.slice(3));
      mark();
      ctx.requestRender();
    },
    save: () => ({ phase, players: people.map((p) => p.name), now: game?.now, cells: game && [...game.cells], moves: game?.moves.length, winner: game?.winner, four: game?.four, wins: [...wins], level, up: up && { col: up.col, x: up.d.m.position.x, risen: up.risen, who: up.d.i }, crown: plaques.map((p) => p.crown), seen: discs.filter((d) => d.at !== null && d.m.visible).map((d) => [d.at, d.i, +d.m.position.x.toFixed(2), +d.m.position.z.toFixed(2)]), rolls: [0, 1].map((i) => discs.filter((d) => d.i === i && !d.used).length) }),
    targets() {
      group.updateMatrixWorld(true);
      const o = { button: group.worldToLocal(again.localToWorld(new V3(0, 0, 0.2))), desk: new V3(2.3, FACE.y0 + 0.2, 0.5) };
      for (let c = 0; c < COLS; c++) (o['col' + c] = new V3(colX(c), -0.2, rowZ(3))), (o['top' + c] = new V3(colX(c), 0, FLOAT));
      return o;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
