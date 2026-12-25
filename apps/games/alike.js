// Four Alike, standing in the Garden's room. The rules are in alike-rules.js; this file is what you see and touch.
// Local to ctx.group: x across, y away from you, z up, one unit = 10 cm.
//
// Sixteen pieces stand in a tray: white or wood, round or square, tall or short, with a black ball on top or not.
// Tap one and it goes to the ring at the end of the tray, which takes the color of whoever has to place it. They
// tap a dish, or carry it there, and then pick one for you. The button is for calling out: four alike.
import * as THREE from 'three';
import { box, lathe, mesh, phys, V3 } from '../../garden/kit.js';
import { Alike, TRAITS, describe, trait } from './alike-rules.js';
import { easeInOut, easeOut, wood } from './parts.js';
import { sfx } from './sound.js';
import { table } from './table.js';

const P = 1.62, // from dish to dish
  WIDE = 4 * P + 0.6,
  TOP = 0.42,
  G = 0.94, // from piece to piece in the tray
  LONG = 8 * G + 1.9,
  DEEP = 3.0,
  BED = 0.3,
  HIGH = [0.92, 1.62], // short, tall
  W = 0.74;
const xy = (c) => [((c % 4) - 1.5) * P, (1.5 - Math.floor(c / 4)) * P];
const home = (p) => new V3(-LONG / 2 + 0.42 + ((p % 8) + 0.5) * G - 0.05, p < 8 ? 0.8 : -0.76, BED);
const RING = { x: LONG / 2 - 0.98, y: 0, r: 0.72 };
const ROWS = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="4" cy="12" r="2.3"/><circle cx="9.4" cy="12" r="2.3"/><circle cx="14.8" cy="12" r="2.3"/><circle cx="20.2" cy="12" r="2.3"/></g></svg>',
  BOTH = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="4" cy="6" r="2.1"/><circle cx="9.4" cy="6" r="2.1"/><circle cx="14.8" cy="6" r="2.1"/><circle cx="20.2" cy="6" r="2.1"/><circle cx="9.4" cy="13" r="2.1"/><circle cx="14.8" cy="13" r="2.1"/><circle cx="9.4" cy="18.6" r="2.1"/><circle cx="14.8" cy="18.6" r="2.1"/></g></svg>';

export function mount(ctx) {
  const { group } = ctx;
  let game = null,
    squares = false,
    busy = false,
    held = null, // { p, from } a piece in somebody's fingers
    over = null; // the dish under it
  const T = table(ctx, {
    w: LONG,
    y: 0,
    strip: '<button type="button" id="squares"></button>',
    fresh,
    started: () => !!game && game.stock.length < 16,
    push: () => (T.over ? T.begin() : call()),
    label: () => (T.over ? 'Play again' : 'Four alike!'),
    faces: {
      // four in a row, and somebody pointing it out
      four(g, r, ink) {
        g.fillStyle = ink;
        for (const x of [-0.6, -0.2, 0.2, 0.6]) g.beginPath(), g.arc(x * r, 0.1 * r, r * 0.155, 0, 7), g.fill();
        g.strokeStyle = ink;
        g.lineWidth = r * 0.12;
        g.lineCap = 'round';
        for (const [x, y, x2, y2] of [[0, -0.36, 0, -0.62], [-0.32, -0.3, -0.48, -0.5], [0.32, -0.3, 0.48, -0.5]]) g.beginPath(), g.moveTo(x * r, y * r), g.lineTo(x2 * r, y2 * r), g.stroke();
      },
    },
  });
  const { time, calm, $ } = T;

  // ── THE BOARD ── sixteen dishes
  const board = new THREE.Group();
  group.add(board);
  const slab = mesh(box(WIDE, WIDE, TOP, 0.14, 4), T.china);
  slab.position.z = TOP / 2;
  board.add(slab);
  const dishGeo = lathe([[0, 0.012], [0.6, 0.012], [0.62, 0.05], [0.67, 0.07], [0.7, 0.04], [0.71, 0]], 48),
    dishMat = phys(0x8d99a5, { roughness: 0.7, clearcoat: 0.2 });
  const dishes = [...Array(16).keys()].map((c) => {
    const [x, y] = xy(c),
      g = new THREE.Group(),
      glow = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.79, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    glow.position.z = 0.02;
    g.add(mesh(dishGeo, dishMat, false), glow);
    g.position.set(x, y, TOP);
    board.add(g);
    return { c, g, glow };
  });

  // ── THE TRAY, AND THE RING ──
  const tray = new THREE.Group();
  group.add(tray);
  const bed = mesh(box(LONG, DEEP, BED, 0.1, 4), T.china);
  bed.position.z = BED / 2;
  tray.add(bed);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(8 * G + 0.16, DEEP - 0.34), new THREE.MeshStandardMaterial({ color: 0x8d99a5, roughness: 0.95 }));
  mat.position.set(home(3).x + G / 2, 0, BED + 0.006);
  mat.receiveShadow = true;
  tray.add(mat);
  const ringMat = phys(0xffffff, { roughness: 0.3, clearcoat: 1 }),
    ring = mesh(new THREE.TorusGeometry(RING.r, 0.09, 16, 56), ringMat);
  ring.position.set(RING.x, RING.y, BED + 0.05);
  tray.add(ring);

  // ── THE PIECES ──
  const MAT = [phys(0xffffff, { roughness: 0.42, clearcoat: 0.5, emissive: 0xffffff, emissiveIntensity: 0.1 }), phys(0xffffff, { map: wood(), roughness: 0.55, clearcoat: 0.25 })],
    jet = phys(0x24272d, { roughness: 0.2, clearcoat: 1 }),
    GEO = HIGH.map((h) => [box(W, W, h, 0.1, 4).translate(0, 0, h / 2), lathe([[0, 0], [W / 2 - 0.05, 0], [W / 2, 0.05], [W / 2, h - 0.09], [W / 2 - 0.09, h], [0, h]], 40)]),
    ball = new THREE.SphereGeometry(0.21, 24, 16);
  const pieces = [...Array(16).keys()].map((p) => {
    const h = HIGH[trait(p, 2)],
      g = new THREE.Group();
    g.add(mesh(GEO[trait(p, 2)][trait(p, 1)], MAT[trait(p, 0)]));
    if (trait(p, 3)) {
      const b = mesh(ball, jet);
      b.position.z = h + 0.1;
      g.add(b);
    }
    g.traverse((o) => (o.userData.pick = { piece: p }));
    group.add(g);
    return { p, h, g };
  });
  const ringAt = () => new V3(RING.x, RING.y, BED + 0.02).add(tray.position),
    homeAt = (p) => home(p).add(tray.position),
    dishAt = (c) => new V3(...xy(c), TOP + 0.02).add(board.position);
  const place = (p) => (game?.hand === p ? ringAt() : game && game.cells.includes(p) ? dishAt(game.cells.indexOf(p)) : homeAt(p));
  const golds = [...Array(16).keys()].map(() => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.07, 14, 56), new THREE.MeshBasicMaterial({ color: 0xffc928, toneMapped: false }));
    m.visible = false;
    board.add(m);
    return m;
  });

  function hop(p, to, { ms = 360, high = 1.2, then } = {}) {
    const o = pieces[p],
      from = o.g.position.clone();
    time.stop(o.run);
    o.run = time.run(ms, (k) => {
      o.g.position.lerpVectors(from, to, easeInOut(k));
      o.g.position.z += Math.sin(Math.PI * k) * high;
    }, () => (o.g.position.copy(to), then?.()), { calm: calm() });
  }
  function refresh() {
    T.turn(T.over ? game.winner : game.now);
    T.face(T.over ? 'again' : 'four', T.over || (!busy && game.last !== null), !T.over);
    $('squares').hidden = !(T.over || game.stock.length === 16);
    // the ring is the color of whoever will be placing
    ringMat.color.set(T.over ? '#ffffff' : T.people[game.phase === 'place' ? game.now : 1 - game.now].color);
    ctx.requestRender();
  }
  function fresh() {
    game = new Alike({ first: T.first % 2, squares });
    T.over = busy = false;
    held = over = null;
    golds.forEach((g) => (g.visible = false));
    pieces.forEach((o) => hop(o.p, homeAt(o.p), { ms: o.g.position.distanceTo(homeAt(o.p)) > 0.1 ? 420 : 0 }));
    refresh();
    ctx.say(`${T.people[game.now].name}, pick a piece for ${T.people[1 - game.now].name}.`);
  }
  function give(p) {
    if (busy || !game?.give(p)) return false;
    sfx.pick();
    hop(p, ringAt(), { then: () => sfx.put() });
    refresh();
    ctx.say(`${T.people[game.now].name}, place it: ${describe(p)}.`);
    return true;
  }
  function put(c) {
    const p = game.hand;
    if (busy || !game.place(c)) return false;
    busy = true;
    refresh();
    hop(p, dishAt(c), { ms: 320, then: () => {
      sfx.clack(0.5, true);
      busy = false;
      if (game.over) {
        T.finish(null, 'All sixteen are down, and nobody has four alike.');
        return refresh();
      }
      refresh();
      ctx.say(game.stock.length ? `${T.people[game.now].name}, pick one for ${T.people[1 - game.now].name}.` : 'The last one is down. Is there four alike?');
    } });
    return true;
  }
  function call() {
    if (busy || T.over) return;
    const by = game.now,
      rows = game.call();
    if (!rows) return ctx.say('Not four alike.'), T.refused(board);
    busy = true;
    refresh();
    const cells = [...new Set(rows.flatMap((r) => r.cells))];
    cells.forEach((c, n) => time.after(calm() ? 0 : 60 + n * 150, () => {
      const o = pieces[game.cells[c]],
        g = golds[n],
        z = o.g.position.z;
      sfx.count(n * 2);
      g.visible = true;
      g.position.set(...xy(c), TOP + 0.08);
      time.run(300, (k) => ((o.g.position.z = z + 0.4 * Math.sin(Math.PI * k)), g.scale.setScalar(1 + 0.1 * Math.sin(Math.PI * easeOut(k)))), () => (o.g.position.z = z), { calm: calm() });
    }));
    time.after(calm() ? 0 : 200 + cells.length * 150, () => {
      busy = false;
      T.finish(by, `${T.people[by].name} has four alike: all ${[...new Set(rows.flatMap((r) => r.why.map(([t, v]) => TRAITS[t][v])))].join(', ')}.`);
      refresh();
    });
  }
  function showSquares() {
    const words = squares ? 'Rows of four, and squares of four' : 'Rows of four';
    $('squares').innerHTML = squares ? BOTH : ROWS;
    $('squares').title = words;
    $('squares').setAttribute('aria-label', 'What counts: ' + words);
  }
  showSquares();
  $('squares').onclick = () => {
    squares = !squares;
    showSquares();
    if (T.sat) T.begin();
  };

  // ── HANDS ──
  function dishUnder(x, y, z = TOP) {
    const q = T.ptr.onZ(x, y, z)?.sub(board.position);
    if (!q || Math.max(Math.abs(q.x), Math.abs(q.y)) > WIDE / 2 + 0.2) return null;
    const c = (v) => Math.max(0, Math.min(3, Math.round(v / P + 1.5)));
    return (3 - c(q.y)) * 4 + c(q.x);
  }
  function grab(x, y) {
    if (!game || busy || T.over) return null;
    const p = T.ptr.pick(x, y, [...pieces.map((o) => o.g), slab, bed])?.userData.pick?.piece;
    if (game.phase === 'give') return game.stock.includes(p) ? { piece: p } : null;
    const near = T.ptr.onZ(x, y, 0.8)?.distanceTo(ringAt().setZ(0.8)) < RING.r;
    if (p === game.hand || near) return { piece: game.hand };
    if (game.stock.includes(p)) return { stray: true }; // there's one to place first
    // the dish behind a tall piece: a finger there can only mean the empty one
    const c = dishUnder(x, y);
    return c === null ? null : { cell: c };
  }
  let layout = 'tall';
  function arrange(how) {
    layout = how === 'wide' && innerWidth / innerHeight >= 1.25 ? 'wide' : 'tall';
    if (layout === 'wide') {
      board.position.set(-WIDE / 2 - 0.2, 0, 0);
      tray.position.set(LONG / 2 + 0.2, 0.9, 0);
      T.move(LONG / 2 + 0.2, 0.9 - DEEP / 2 - 0.86);
    } else {
      board.position.set(0, 0, 0);
      tray.position.set(0, -WIDE / 2 - 0.16 - DEEP / 2, 0);
      T.move(0, -WIDE / 2 - 0.32 - DEEP - 0.71);
    }
    if (game || !dressed) for (const o of pieces) time.stop(o.run), o.g.position.copy(place(o.p));
    else dress();
    group.updateMatrixWorld(true);
  }
  // before anybody sits down: a game under way
  let dressed = false;
  function dress() {
    dressed = true;
    const down = { 5: 6, 12: 9, 3: 10, 8: 0, 14: 7 };
    for (const o of pieces) o.g.position.copy(o.p in down ? dishAt(down[o.p]) : o.p === 7 ? ringAt() : homeAt(o.p));
  }
  arrange('tall');
  dress();
  const block = (o, w, d, h) => [-1, 1].flatMap((s) => [-1, 1].flatMap((t) => [0, h].map((z) => new V3(o.position.x + (s * w) / 2, o.position.y + (t * d) / 2, z))));
  return T.api({
    arrange,
    corners: () => [...block(board, WIDE, WIDE, TOP + 0.9), ...block(tray, LONG, DEEP, BED + 0.8), ...T.corners()],
    view: () => ({ el: 0.95, az: 0 }),
    hands: {
      grab,
      tap(p) {
        if (p.cell !== undefined) return put(p.cell) || T.refused();
        if (game.phase === 'give') return give(p.piece);
        T.refused(pieces[game.hand].g); // it wants a dish
      },
      start(p) {
        if (p.piece === undefined) return;
        held = { p: p.piece, from: game.phase };
        time.stop(pieces[p.piece].run);
        sfx.pick();
      },
      move(p, e) {
        if (!held) return;
        const at = T.ptr.onZ(e.clientX, e.clientY, 1.1);
        if (at) held.at = at.setZ(1.1);
        const c = held.from === 'place' ? dishUnder(e.clientX, e.clientY, 1.1) : null,
          was = over;
        over = c !== null && game.cells[c] === null ? c : null;
        if (over !== null && over !== was) sfx.tick();
      },
      drop(p, e, cancelled) {
        if (p.cell !== undefined) return cancelled || dishUnder(e.clientX, e.clientY) !== p.cell ? undefined : put(p.cell) || T.refused();
        if (!held) return;
        const h = held,
          c = over;
        held = over = null;
        if (!cancelled && h.from === 'place' && c !== null) return put(c);
        // handing over: into the ring, or anywhere over the board
        if (!cancelled && h.from === 'give' && h.at && (dishUnder(e.clientX, e.clientY, 1.1) !== null || h.at.distanceTo(ringAt().setZ(1.1)) < 1.3) && give(h.p)) return;
        hop(h.p, place(h.p), { ms: 240, high: 0.3 });
      },
    },
    tick(now) {
      let moving = false;
      if (held?.at) {
        const o = pieces[held.p].g.position,
          to = over !== null ? dishAt(over).setZ(TOP + 0.7) : held.at;
        if (o.distanceTo(to) > 0.004) o.lerp(to, calm() ? 1 : 0.45), (moving = true);
      }
      for (const d of dishes) {
        const want = d.c === over ? 1 : 0;
        if (d.glow.material.opacity !== want) (d.glow.material.opacity = want), d.glow.material.color.set(T.people[game.now].color), (moving = true);
      }
      return moving;
    },
    choices() {
      if (!game || busy || T.over) return [];
      if (game.phase === 'give') return game.stock.map((p) => ({ id: 'g' + p, label: `Hand over the one that is ${describe(p)}`, act: () => give(p) }));
      return game.cells.map((v, c) => (v === null ? { id: 'c' + c, label: `Row ${Math.floor(c / 4) + 1}, dish ${(c % 4) + 1}`, act: () => put(c) } : null)).filter(Boolean);
    },
    save: () => ({ busy, squares, layout, phase: game?.phase, now: game?.now, hand: game?.hand, cells: game && [...game.cells], stock: game && [...game.stock], rows: game?.rows.length, winner: game?.winner, gold: golds.filter((g) => g.visible).length, ring: '#' + ringMat.color.getHexString(), astray: game ? pieces.filter((o) => o.g.position.distanceTo(place(o.p)) > 0.02).map((o) => o.p) : [] }),
    targets: () => Object.fromEntries([...pieces.map((o) => ['g' + o.p, o.g.position.clone().add(new V3(0, -W / 2, o.h * 0.84))]), ...dishes.map((d) => ['c' + d.c, dishAt(d.c)]), ['ring', ringAt()]]),
  });
}
