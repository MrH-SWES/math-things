// The Product Game, standing in the Garden's room. The rules are in product-rules.js; this file is what you see and
// touch. Local to ctx.group: x across, y away from you, z up, one unit = 10 cm.
//
// Thirty-six white tiles, and in front of them the numbers 1 to 9 with a marker in the groove on either side. Slide
// one marker to another number, or tap a number and then where you want it: the tile where the two numbers meet
// goes down in your color.
import * as THREE from 'three';
import { box, mesh, phys, V3 } from '../../garden/kit.js';
import { BOARD, FACTORS, Product, SIDE } from './product-rules.js';
import { INK, easeInOut, easeOut, print, write } from './parts.js';
import { drawBadge } from './players.js';
import { sfx } from './sound.js';
import { flock, table } from './table.js';

const P = 1.3, // from tile to tile
  T0 = 1.16, // a tile, across
  WIDE = SIDE * P + 0.5,
  TOP = 0.52,
  STEP = 0.93, // from number to number
  LONG = 9 * STEP + 0.62,
  DEEP = 2.7, // the rail
  LANE = 0.9, // how far a marker's groove is from the middle of the numbers
  FLOOR = 0.3;
const xy = (at) => [((at % SIDE) - (SIDE - 1) / 2) * P, ((SIDE - 1) / 2 - Math.floor(at / SIDE)) * P];
const slot = (f) => (f - 5) * STEP;

export function mount(ctx) {
  const { group } = ctx;
  let game = null,
    busy = false,
    chosen = null, // a marker somebody tapped
    held = null;
  const T = table(ctx, {
    w: LONG,
    y: 0,
    fresh,
    started: () => !!game?.moves,
    push: () => T.begin(),
  });
  const { time, calm } = T;

  // ── THE BOARD ──
  const board = new THREE.Group();
  group.add(board);
  const tray = mesh(box(WIDE, WIDE, 0.3, 0.1, 4), T.metal);
  tray.position.z = 0.15;
  board.add(tray);
  const tiles = flock(board, box(T0, T0, 0.4, 0.1, 4), phys(0xffffff, { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 }), SIDE * SIDE);
  BOARD.forEach((_, at) => { const [x, y] = xy(at); tiles.add({ at, p: new V3(x, y, TOP - 0.2), color: '#ffffff' }); });
  tiles.show();
  const figures = print(WIDE, WIDE, 104);
  figures.position.z = TOP + 0.006;
  board.add(figures);
  function drawFigures(cells = game?.cells ?? []) {
    figures.redraw((g) => {
      BOARD.forEach((v, at) => {
        const [x, y] = xy(at),
          who = T.people[cells[at]];
        write(g, v, x, -y, 0.62, who ? who.ink : INK);
        if (who) drawBadge(g, who, x + T0 * 0.35, -y - T0 * 0.35, 0.3, { plain: true });
      });
    });
  }
  const rings = [0, 1, 2, 3, 4, 5, 6].map(() => {
    const s = new THREE.Shape(),
      a = T0 / 2 + 0.05,
      b = T0 / 2 - 0.05;
    s.moveTo(-a, -a).lineTo(a, -a).lineTo(a, a).lineTo(-a, a).closePath();
    s.holes.push(new THREE.Path().moveTo(-b, -b).lineTo(b, -b).lineTo(b, b).lineTo(-b, b).closePath());
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), new THREE.MeshBasicMaterial({ color: 0xffc928, toneMapped: false }));
    m.visible = false;
    board.add(m);
    return m;
  });

  // ── THE NUMBERS, AND THE TWO MARKERS ──
  const rail = new THREE.Group();
  group.add(rail);
  const bed = mesh(box(LONG, DEEP, FLOOR, 0.1, 4), T.china);
  bed.position.z = FLOOR / 2;
  rail.add(bed);
  const groove = phys(0x9aa3ae, { roughness: 0.7 });
  for (const s of [1, -1]) {
    const m = mesh(box(LONG - 0.36, 0.16, 0.05, 0.02, 2), groove);
    m.position.set(0, s * LANE, FLOOR + 0.004);
    rail.add(m);
  }
  const numbers = print(LONG - 0.1, 1.0, 130);
  numbers.position.z = FLOOR + 0.008;
  rail.add(numbers);
  let near = [null, null];
  function drawNumbers() {
    numbers.redraw((g) => FACTORS.forEach((f) => {
      const on = near.includes(f);
      if (on) (g.fillStyle = '#2f3136'), g.beginPath(), g.arc(slot(f), 0, 0.42, 0, 7), g.fill();
      write(g, f, slot(f), 0, on ? 0.62 : 0.66, on ? '#ffffff' : INK);
    }));
  }
  const slate = phys(0x3a3f48, { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 });
  const markers = [0, 1].map((i) => {
    const s = i ? -1 : 1, // the first runs behind the numbers, the second in front
      shape = new THREE.Shape();
    // a pentagon that points at its number
    shape.moveTo(-0.36, 0.34).lineTo(0.36, 0.34).lineTo(0.36, -0.12).lineTo(0, -0.42).lineTo(-0.36, -0.12).closePath();
    const g = new THREE.Group(),
      body = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.26, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 4 }), slate),
      grip = mesh(new THREE.SphereGeometry(0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.55), T.metal);
    body.position.z = 0.05;
    grip.position.set(0, 0.04, 0.34);
    const glow = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.6, 48), new THREE.MeshBasicMaterial({ color: 0x34c759, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    glow.position.z = 0.012;
    g.add(body, grip, glow);
    if (i) body.rotation.z = Math.PI;
    g.position.set(park(i), s * LANE, FLOOR);
    rail.add(g);
    return { i, g, glow, x: park(i), z: 0, at: null };
  });
  // before it's been put on a number a marker waits at the end of its groove
  function park(i) {
    return (i ? 1 : -1) * (LONG / 2 - 0.02);
  }

  const movable = () => (game && !busy && !T.over ? game.movable : []);
  function refresh() {
    T.turn(T.over ? game.winner : game.now);
    T.face('again', T.over);
    near = markers.map((m) => m.at);
    drawNumbers();
    ctx.requestRender();
  }
  function fresh() {
    game = new Product({ first: T.first % 2 });
    T.over = busy = false;
    chosen = held = null;
    rings.forEach((r) => (r.visible = false));
    tiles.list.forEach((t) => ((t.color = '#ffffff'), (t.p.z = TOP - 0.2)));
    tiles.show();
    figures.visible = true;
    drawFigures();
    markers.forEach((m) => ((m.at = null), (m.x = park(m.i))));
    refresh();
    ctx.say(`${T.people[game.now].name}, your turn. Put a marker on a number.`);
  }
  function move(i, f) {
    if (busy || !game) return;
    const m = markers[i];
    if (!game.can(i, f)) {
      m.x = m.at === null ? park(i) : slot(m.at);
      if (m.at !== f) T.refused(m.g);
      return refresh();
    }
    const r = game.play(i, f);
    m.at = f;
    m.x = slot(f);
    chosen = null;
    busy = true;
    refresh();
    T.turn(r.by);
    sfx.put();
    const who = T.people[r.by].name;
    if (r.product === null) return ctx.say(`${who}: ${f}.`), time.after(260, done);
    ctx.say(`${who}: ${game.marks[0]} times ${game.marks[1]} is ${r.product}.${r.took ? '' : ' That one is taken.'}`);
    time.after(calm() ? 0 : 340, () => (r.took ? claim(r) : gone(r)));
  }
  // down goes the tile, and comes back in their color
  function claim(r) {
    const t = tiles.list[r.at],
      from = new THREE.Color('#ffffff'),
      to = new THREE.Color(T.people[r.by].color),
      z = TOP - 0.2;
    figures.visible = true;
    let turned = false;
    time.run(420, (k) => {
      t.p.z = z - 0.3 * Math.sin(Math.PI * k);
      t.color = from.clone().lerp(to, easeInOut(Math.min(1, k * 1.8)));
      tiles.show();
      if (k > 0.5 && !turned) (turned = true), sfx.disc(0.5), drawFigures();
    }, () => ((t.p.z = z), tiles.show(), done()), { calm: calm() });
  }
  function gone(r) {
    const t = tiles.list[r.at],
      [x, y] = xy(r.at);
    sfx.none();
    time.run(360, (k) => {
      t.p.x = x + Math.sin(k * 26) * 0.08 * (1 - k);
      tiles.show();
    }, () => ((t.p.x = x), (t.p.y = y), tiles.show(), done()), { calm: calm() });
  }
  function done() {
    busy = false;
    if (!game.over) return refresh(), ctx.say(`${T.people[game.now].name}, your turn.`);
    if (game.winner === null) return T.finish(null, 'Every square is taken. Nobody has four.'), refresh();
    busy = true;
    game.four.forEach((at, n) => time.after(calm() ? 0 : 100 + n * 150, () => {
      const ring = rings[n],
        [x, y] = xy(at);
      sfx.count(n * 2);
      if (ring) (ring.visible = true), ring.position.set(x, y, TOP - 0.02);
      time.run(260, (k) => ring?.scale.setScalar(1 + 0.12 * Math.sin(Math.PI * easeOut(k))), null, { calm: calm() });
      ctx.requestRender();
    }));
    time.after(calm() ? 0 : 200 + game.four.length * 150, () => {
      busy = false;
      T.finish(game.winner, `${T.people[game.winner].name} has four in a row.`);
      refresh();
    });
  }

  // ── HANDS ──
  const onRail = (x, y) => T.ptr.onZ(x, y, FLOOR)?.sub(rail.position) ?? null;
  const nearest = (px) => FACTORS.reduce((a, f) => (Math.abs(slot(f) - px) < Math.abs(slot(a) - px) ? f : a));
  function grab(x, y) {
    if (!movable().length) return null;
    const p = onRail(x, y);
    if (!p || Math.abs(p.x) > LONG / 2 + 0.45 || Math.abs(p.y) > DEEP / 2 + 0.1) return null;
    const lane = p.y > 0.4 ? 0 : p.y < -0.4 ? 1 : null;
    // the marker itself, or a place in its groove, or a number between them
    if (lane !== null && Math.abs(p.x - markers[lane].x) < 0.52) return { marker: lane };
    return { lane, f: nearest(p.x) };
  }
  let layout = 'tall';
  function arrange(how) {
    layout = how === 'wide' && innerWidth / innerHeight >= 1.25 ? 'wide' : 'tall';
    if (layout === 'wide') {
      board.position.set(-WIDE / 2 - 0.2, 0, 0);
      rail.position.set(LONG / 2 + 0.2, 0.9, 0);
      T.move(LONG / 2 + 0.2, 0.9 - DEEP / 2 - 0.86);
    } else {
      board.position.set(0, 0, 0);
      rail.position.set(0, -WIDE / 2 - 0.16 - DEEP / 2, 0);
      T.move(0, -WIDE / 2 - 0.32 - DEEP - 0.71);
    }
    group.updateMatrixWorld(true);
  }

  // before anybody sits down: a game under way
  {
    const cells = Array(36).fill(null);
    for (const [v, i] of [[12, 0], [24, 1], [18, 0], [35, 1], [6, 0], [15, 0], [30, 1], [42, 1], [16, 1]]) cells[BOARD.indexOf(v)] = i;
    cells.forEach((c, at) => c !== null && (tiles.list[at].color = T.people[c].color));
    tiles.show();
    drawFigures(cells);
    markers.forEach((m, i) => ((m.at = [6, 3][i]), (m.x = slot(m.at)), (m.g.position.x = m.x)));
    near = [6, 3];
    drawNumbers();
  }
  arrange('tall');
  const square = (o, w, d, h) => [-1, 1].flatMap((s) => [-1, 1].flatMap((t) => [0, h].map((z) => new V3(o.position.x + (s * w) / 2, o.position.y + (t * d) / 2, z))));
  return T.api({
    arrange,
    corners: () => [...square(board, WIDE, WIDE, TOP), ...square(rail, LONG + 0.8, DEEP, 0.7), ...T.corners()],
    view: () => ({ el: 1.08, az: 0 }),
    hands: {
      grab,
      tap(p) {
        const can = movable();
        if (p.marker !== undefined) {
          if (!can.includes(p.marker)) return T.refused(markers[p.marker].g);
          chosen = chosen === p.marker ? null : p.marker;
          return sfx.pick(), ctx.requestRender();
        }
        const m = p.lane ?? chosen ?? (can.length === 1 || !game.moves ? can[0] : null);
        if (m === null) return T.refused(...markers.map((k) => k.g)); // which one?
        if (!can.includes(m)) return T.refused(markers[m].g);
        move(m, p.f);
      },
      start(p) {
        if (p.marker === undefined) return false;
        if (!movable().includes(p.marker)) return T.refused(markers[p.marker].g); // it stays, and so does the floor
        held = { i: p.marker, f: null };
        chosen = null;
        sfx.pick();
      },
      move(p, e) {
        const q = onRail(e.clientX, e.clientY);
        if (!held || !q) return;
        held.off = Math.abs(q.y) > DEEP / 2 + 1.6;
        const m = markers[held.i];
        m.x = Math.max(slot(1), Math.min(slot(9), q.x));
        const f = nearest(m.x);
        if (f !== held.f) {
          if (held.f !== null) sfx.tick();
          held.f = f;
          near[held.i] = f;
          drawNumbers();
        }
      },
      drop(p, e, cancelled) {
        if (!held) return;
        const { i, f, off } = held;
        held = null;
        if (!cancelled && !off && f !== null) return move(i, f);
        markers[i].x = markers[i].at === null ? park(i) : slot(markers[i].at);
        refresh();
      },
    },
    tick(now) {
      let moving = false;
      const can = movable();
      for (const m of markers) {
        const far = m.x - m.g.position.x,
          up = held?.i === m.i || chosen === m.i ? 0.34 : 0;
        if (Math.abs(far) > 0.003) (m.g.position.x += far * (calm() ? 1 : held?.i === m.i ? 0.6 : 0.3)), (moving = true);
        else m.g.position.x = m.x;
        if (Math.abs(up - m.z) > 0.003) (m.z += (up - m.z) * (calm() ? 1 : 0.3)), (moving = true);
        else m.z = up;
        m.g.position.z = FLOOR + m.z;
        m.glow.position.z = 0.012 - m.z;
        if (T.glow(m, can.includes(m.i) && !held, m.glow, now)) moving = true;
      }
      return moving;
    },
    choices: () => movable().flatMap((i) => FACTORS.filter((f) => game.can(i, f)).map((f) => ({ id: `m${i}${f}`, label: `${i ? 'Front' : 'Back'} marker to ${f}`, act: () => move(i, f) }))),
    save: () => ({ busy, layout, now: game?.now, marks: game && [...game.marks], cells: game && [...game.cells], moves: game?.moves, winner: game?.winner, four: game?.four, chosen, seen: tiles.list.map((t) => '#' + new THREE.Color(t.color).getHexString()), at: markers.map((m) => +m.g.position.x.toFixed(2)), rings: rings.filter((r) => r.visible).length }),
    targets() {
      const o = {};
      markers.forEach((m, i) => (o['marker' + i] = new V3(m.g.position.x, (i ? -1 : 1) * LANE, FLOOR).add(rail.position)));
      for (const f of FACTORS) (o['n' + f] = new V3(slot(f), 0, FLOOR).add(rail.position)), (o['a' + f] = new V3(slot(f), LANE, FLOOR).add(rail.position)), (o['b' + f] = new V3(slot(f), -LANE, FLOOR).add(rail.position));
      BOARD.forEach((v, at) => (o['t' + v] = new V3(...xy(at), TOP).add(board.position)));
      return o;
    },
  });
}
