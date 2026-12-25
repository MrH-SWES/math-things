// Mancala, standing in the Garden's room. The rules are in mancala-rules.js; this file is what you see and touch.
// Local to ctx.group: x across, y away from you, z up, one unit = 10 cm.
//
// A white board with six red wells along the front, six blue ones behind them, and a long well at each end for a
// store: red's on the right, blue's on the left. Whoever's turn it is, their wells are bright. Tap one: its stones
// come up in a handful and go round, one into each well. The small figures say how many are in each. On a phone held
// upright the board stands on end: red up the right side, blue down the left.
import * as THREE from 'three';
import { aluminium, box, mesh, phys, porcelain, V3 } from '../../garden/kit.js';
import { Mancala, STORE, across, owner } from './mancala-rules.js';
import { print, write } from './parts.js';
import { sfx } from './sound.js';
import { flock, table } from './table.js';

const P = 1.46,
  PIT = 0.62,
  ROW = 0.82, // from the middle line to a row of wells
  END = { x: 3 * P + 0.98, w: 0.62, d: 1.18 }, // the stores: half across, half deep
  WIDE = 2 * (END.x + END.w + 0.34),
  DEEP = 4.0,
  TOP = 0.62,
  FLOOR = 0.36,
  DESK = 7.6,
  R = 0.185,
  FLAT = 0.72; // a stone is a little flat
const wellAt = (i) => (i === 6 ? [END.x, 0] : i === 13 ? [-END.x, 0] : i < 6 ? [(i - 2.5) * P, -ROW] : [(9.5 - i) * P, ROW]);
// where the k-th stone in a well lies: one in the middle and six round it, then another layer in the gaps. In a
// store, rows of three.
function spot(i, k) {
  const [x, y] = wellAt(i),
    up = FLOOR + R * FLAT;
  if (i === 6 || i === 13) {
    const layer = Math.floor(k / 15),
      j = k % 15,
      s = i === 6 ? 1 : -1;
    return new V3(x + ((j % 3) - 1) * 0.385 + layer * 0.06, y - s * (0.74 - Math.floor(j / 3) * 0.37) + layer * 0.06, up + layer * 0.27);
  }
  const layer = Math.floor(k / 7),
    j = k % 7,
    a = ((j - 1) / 6) * Math.PI * 2 + layer * 0.52 + i;
  return new V3(x + (j ? Math.cos(a) * 0.37 : 0), y + (j ? Math.sin(a) * 0.37 : 0), up + layer * 0.25);
}
const FOUR = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="8" r="3" fill="currentColor"/><circle cx="16" cy="8" r="3" fill="currentColor"/><circle cx="8" cy="16" r="3" fill="currentColor"/><circle cx="16" cy="16" r="3" fill="currentColor"/></svg>',
  TWO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7.6" cy="12" r="3" fill="currentColor"/><circle cx="16.4" cy="12" r="3" fill="currentColor"/></svg>';

export function mount(ctx) {
  const { group } = ctx;
  let game = null,
    each = 4,
    busy = false,
    count = Array(14).fill(0); // what the figures say, which follows the stones
  const T = table(ctx, {
    w: DESK,
    y: -DEEP / 2 - 0.12 - 0.78,
    d: 1.56,
    strip: '<button type="button" id="stones"></button>',
    fresh,
    started: () => !!game?.moves,
    push: () => T.begin(),
  });
  const { time, calm, $ } = T;

  const board = new THREE.Group();
  let turned = false;
  group.add(board);

  // ── THE BOARD ── one white piece with fourteen holes in it, on a floor of two colors
  // a rectangle with round corners, w across and d deep each way from the middle; a circle is one that is all corner.
  // No point twice, or the soft edge gets a nick there.
  const round = (s, x, y, w, d, r) => {
    const pts = [];
    for (const [k, sx, sy] of [[0, 1, 1], [1, -1, 1], [2, -1, -1], [3, 1, -1]])
      for (let i = 0; i <= 14; i++) {
        const a = ((k + i / 14) * Math.PI) / 2,
          q = new THREE.Vector2(x + sx * (w - r) + Math.cos(a) * r, y + sy * (d - r) + Math.sin(a) * r);
        if (!pts.length || (q.distanceTo(pts.at(-1)) > 0.004 && q.distanceTo(pts[0]) > 0.004)) pts.push(q);
      }
    return s.setFromPoints(pts);
  };
  const shape = round(new THREE.Shape(), 0, 0, WIDE / 2 - 0.06, DEEP / 2 - 0.06, 0.5);
  for (let i = 0; i < 14; i++) {
    const [x, y] = wellAt(i);
    shape.holes.push(i === 6 || i === 13 ? round(new THREE.Path(), x, y, END.w + 0.05, END.d + 0.05, END.w + 0.05) : round(new THREE.Path(), x, y, PIT + 0.05, PIT + 0.05, PIT + 0.05));
  }
  const slab = mesh(new THREE.ExtrudeGeometry(shape, { depth: TOP - 0.18, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 4, curveSegments: 28 }).translate(0, 0, 0.12), porcelain());
  const skirt = mesh(new THREE.ExtrudeGeometry(round(new THREE.Shape(), 0, 0, WIDE / 2 - 0.02, DEEP / 2 - 0.02, 0.5), { depth: 0.1, bevelEnabled: false, curveSegments: 20 }), aluminium());
  board.add(slab, skirt);
  const floors = [0, 1].map((who) => {
    const s = who ? -1 : 1, // red has the front and the right end
      mat = phys(0xffffff, { roughness: 0.35, clearcoat: 0.8 }),
      row = mesh(box(6 * P, 2 * ROW, 0.06, 0.01, 1), mat, false),
      end = mesh(box(2 * END.w + 0.24, 2 * END.d + 0.3, 0.06, 0.01, 1), mat, false);
    row.position.set(0, -s * ROW, FLOOR - 0.03);
    end.position.set(s * END.x, 0, FLOOR - 0.03);
    row.receiveShadow = end.receiveShadow = true;
    board.add(row, end);
    return { mat, on: 1, aim: 1, was: -1 };
  });
  const paint = () => floors.forEach((f, i) => { if (f.on !== f.was) f.mat.color.set(T.people[i].color).lerp(new THREE.Color('#d9d7d2'), 0.72 * (1 - f.on)), (f.was = f.on); });
  const figures = print(WIDE - 0.2, DEEP - 0.2, 100);
  figures.position.z = TOP + 0.005;
  board.add(figures);
  function drawCounts() {
    figures.redraw((g) => {
      for (let i = 0; i < 14; i++) {
        const [x, y] = wellAt(i),
          store = i === 6 || i === 13,
          s = i < 7 ? -1 : 1;
        g.save();
        g.translate(x, -(store ? s * (END.d + 0.33) : y + s * (PIT + 0.27)));
        if (turned) g.rotate(Math.PI / 2);
        write(g, count[i], 0, 0, store ? 0.56 : 0.36, store ? T.people[owner(i)].deep : '#6d737e');
        g.restore();
      }
    });
  }

  // ── THE STONES ──
  const pebble = new THREE.SphereGeometry(R, 22, 14).scale(1, 1, FLAT);
  const stones = flock(board, pebble, phys(0xfffdf6, { roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06, emissive: 0xffffff, emissiveIntensity: 0.12 }), 48);
  let rest = true;
  const inWell = (i) => stones.list.filter((s) => s.well === i);
  // send a stone somewhere; the tick carries it there
  function send(s, to, rate = 0.3) {
    s.aim = to;
    s.rate = rate;
    rest = false;
    ctx.requestRender();
  }
  function into(s, i, rate = 0.42) {
    s.k = inWell(i).length;
    s.well = i;
    send(s, spot(i, s.k), rate);
  }
  const huddle = (j, n) => new V3(Math.cos(j * 2.4) * 0.12 * Math.sqrt(j), Math.sin(j * 2.4) * 0.12 * Math.sqrt(j), TOP + 1.25 + (j % 3) * 0.12);
  function deal() {
    stones.clear();
    for (let i = 0; i < 14; i++) for (let k = 0; k < count[i]; k++) stones.add({ well: i, k, p: spot(i, k), color: '#ffffff' });
    rest = true;
    stones.show();
  }

  // ── A TURN ──
  function refresh() {
    T.turn(T.over ? (game.winner ?? [0, 1]) : game.now);
    T.face('again', T.over);
    floors.forEach((f, i) => (f.aim = T.over || game.now === i ? 1 : 0));
    $('stones').hidden = !(T.over || !game.moves);
    ctx.requestRender();
  }
  function fresh() {
    game = new Mancala({ first: T.first % 2, stones: each });
    T.over = busy = false;
    count = [...game.cells];
    drawCounts();
    deal();
    refresh();
    ctx.say(`${T.people[game.now].name}, your turn.`);
  }
  const name = (i) => (i === STORE[owner(i)] ? 'the store' : `pit ${(i % 7) + 1}`);
  function play(i) {
    if (!game || busy || T.over) return;
    if (!game.can(i)) {
      // somebody else's, or empty: its stones hop where they are
      T.refused();
      const list = inWell(i);
      list.forEach((s) => time.run(260, (k) => ((s.p.z = spot(i, s.k).z + 0.22 * Math.sin(Math.PI * k)), stones.show()), null, { calm: calm() }));
      return;
    }
    const r = game.play(i),
      hand = inWell(i).sort((a, b) => b.k - a.k),
      step = calm() ? 0 : Math.max(110, 210 - hand.length * 7);
    busy = true;
    refresh();
    T.turn(r.by);
    floors.forEach((f, k) => (f.aim = k === r.by ? 1 : 0));
    ctx.say(`${T.people[r.by].name}: ${hand.length} from ${name(i)}.`);
    sfx.pick();
    count[i] = 0;
    drawCounts();
    const over = (at, list) => { const [x, y] = wellAt(at); list.forEach((s, j) => send(s, new V3(x, y, 0).add(huddle(j)), 0.34)); };
    hand.forEach((s) => (s.well = null));
    over(i, hand);
    r.path.forEach((at, j) => time.after((calm() ? 0 : 240) + j * step, () => {
      const s = hand.shift();
      over(at, hand);
      into(s, at);
      const landed = () => (count[at]++, sfx.count(j % 11), drawCounts());
      calm() ? landed() : time.after(80, landed);
    }));
    time.after((calm() ? 20 : 420) + r.path.length * step, () => (r.took ? take(r) : after(r)));
  }
  // yours and the ones across go up together and into your store
  function take(r) {
    const store = STORE[r.by],
      list = [r.took.pit, r.took.across].flatMap(inWell);
    ctx.say(`And takes ${r.took.n}.`);
    list.forEach((s) => (s.well = null));
    list.forEach((s, j) => { const [x, y] = wellAt(r.took.pit); send(s, new V3(x, y, 0).add(huddle(j)), 0.24); });
    sfx.keep();
    time.after(calm() ? 0 : 420, () => {
      count[r.took.pit] = count[r.took.across] = 0;
      drawCounts();
      pour(list, store, () => after(r));
    });
  }
  function pour(list, store, then) {
    const step = calm() ? 0 : 60;
    list.forEach((s, j) => time.after(j * step, () => (into(s, store, 0.26), count[store]++, sfx.count(j % 11), drawCounts())));
    time.after((calm() ? 0 : 340) + list.length * step, then);
  }
  function after(r) {
    if (r.swept?.length) {
      // the rest go home
      const left = r.swept.flatMap(({ pit }) => inWell(pit));
      const store = STORE[owner(r.swept[0].pit)];
      r.swept.forEach(({ pit }) => (count[pit] = 0));
      left.forEach((s) => (s.well = null));
      drawCounts();
      r.swept = null;
      return time.after(calm() ? 0 : 300, () => pour(left, store, () => after(r)));
    }
    busy = false;
    if (game.over) {
      const [a, b] = STORE.map((s) => game.cells[s]);
      T.finish(game.winner ?? [0, 1], game.winner === null ? `${a} each.` : `${T.people[game.winner].name} wins, ${Math.max(a, b)} to ${Math.min(a, b)}.`);
      return refresh();
    }
    refresh();
    if (r.again) {
      // go again: the plaque drops and stands up once more
      T.turn(null);
      sfx.keep();
      time.after(calm() ? 0 : 200, () => T.turn(game.now));
      ctx.say(`${T.people[game.now].name}, go again.`);
    } else ctx.say(`${T.people[game.now].name}, your turn.`);
  }

  function showStones() {
    const words = each === 4 ? 'Four stones in each' : 'Two stones in each: a short game';
    $('stones').innerHTML = each === 4 ? FOUR : TWO;
    $('stones').title = words;
    $('stones').setAttribute('aria-label', words);
  }
  showStones();
  $('stones').onclick = () => {
    each = each === 4 ? 2 : 4;
    showStones();
    if (T.sat) T.begin();
  };

  // ── HANDS ──
  function grab(x, y) {
    if (!game || busy || T.over) return null;
    const at = T.ptr.onZ(x, y, TOP * 0.7);
    if (!at) return null;
    const p = board.worldToLocal(group.localToWorld(at));
    let best = null;
    for (let i = 0; i < 14; i++) {
      if (i === STORE[owner(i)]) continue;
      const [wx, wy] = wellAt(i),
        d = Math.hypot(p.x - wx, p.y - wy);
      if (d < P * 0.62 && (!best || d < best.d)) best = { well: i, d };
    }
    return best;
  }

  function arrange() {
    const was = turned;
    turned = !!ctx.focused && innerWidth / innerHeight < 0.85;
    board.rotation.z = turned ? Math.PI / 2 : 0;
    T.move(0, -(turned ? WIDE : DEEP) / 2 - 0.12 - 0.78);
    group.updateMatrixWorld(true);
    if (was !== turned) drawCounts();
  }

  // before anybody sits down: a few turns in
  count = [0, 5, 5, 1, 6, 5, 2, 6, 5, 4, 0, 5, 1, 3];
  drawCounts();
  deal();
  paint();
  return T.api({
    arrange,
    corners: () => {
      const [w, d] = turned ? [DEEP, WIDE] : [WIDE, DEEP];
      return [...[-1, 1].flatMap((s) => [-1, 1].flatMap((t) => [new V3((s * w) / 2, (t * d) / 2, 0), new V3((s * w) / 2, (t * d) / 2, TOP + 0.2)])), ...T.corners()];
    },
    view: () => ({ el: 1.02, az: 0 }),
    hands: { grab, tap: (p) => play(p.well), start: () => undefined, drop: (p, e, cancelled) => (cancelled ? undefined : grab(e.clientX, e.clientY)?.well === p.well && play(p.well)) },
    tick() {
      let moving = false;
      if (!rest) {
        rest = true;
        for (const s of stones.list) {
          if (!s.aim) continue;
          if (calm() || s.p.distanceTo(s.aim) < 0.006) (s.p.copy(s.aim), (s.aim = null));
          else s.p.lerp(s.aim, s.rate), (rest = false);
        }
        stones.show();
        moving = true;
      }
      for (const f of floors) {
        const far = f.aim - f.on;
        if (Math.abs(far) > 0.01) (f.on += far * (calm() ? 1 : 0.2)), (moving = true);
        else f.on = f.aim;
      }
      paint();
      return moving;
    },
    choices: () => (!game || busy || T.over ? [] : game.open.map((i) => ({ id: 'p' + i, label: `Pit ${(i % 7) + 1}, ${game.cells[i]} in it`, act: () => play(i) }))),
    save: () => ({ busy: busy || !rest, each, now: game?.now, cells: game && [...game.cells], count: [...count], moves: game?.moves, winner: game?.winner, lie: Array.from({ length: 14 }, (_, i) => stones.list.filter((s) => { const [x, y] = wellAt(i); return i === 6 || i === 13 ? Math.abs(s.p.x - x) < END.w && Math.abs(s.p.y - y) < END.d : Math.hypot(s.p.x - x, s.p.y - y) < PIT; }).length), turned, bright: floors.map((f) => +f.on.toFixed(1)) }),
    targets: () => Object.fromEntries(Array.from({ length: 14 }, (_, i) => ['p' + i, new V3(...wellAt(i), TOP * 0.7).applyMatrix4(board.matrix)])),
  });
}
