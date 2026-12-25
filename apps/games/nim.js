// Nim, standing in the Garden's room. The rules are in nim-rules.js; this file is what you see and touch.
// Local to ctx.group: x across, y away from you, z up, one unit = 10 cm.
//
// Rows of dark stones on a white board. Tap the ones you want, or run a finger along a row: they come up, all from
// one row, and the button takes them. The tile at the side shows what the last stone is worth: a crown, or a crown
// crossed out. Until somebody has taken one you can flip the tile, tap an empty dimple to make that row longer, and
// change all the rows with the button at the top.
import * as THREE from 'three';
import { box, lathe, mesh, phys, V3 } from '../../garden/kit.js';
import { LAYOUTS, MOST, Nim } from './nim-rules.js';
import { INK, easeInOut, print } from './parts.js';
import { sfx } from './sound.js';
import { flock, table } from './table.js';

const P = 1.1, // from stone to stone
  Q = 1.28, // from row to row
  WIDE = MOST * P + 2.35,
  DEEP = 4 * Q + 0.5,
  TOP = 0.4,
  LEFT = -WIDE / 2 + 0.3,
  R = 0.42,
  UP = 0.5,
  TILE = { x: WIDE / 2 - 1.0, y: 0, w: 1.4 };
const DOTS = (rows) => `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor">${rows.flatMap((n, r) => Array.from({ length: n }, (_, i) => `<circle cx="${(12 + (i - (n - 1) / 2) * 3.3).toFixed(1)}" cy="${(12 + (r - (rows.length - 1) / 2) * 4.8).toFixed(1)}" r="1.35"/>`)).join('')}</g></svg>`;

export function mount(ctx) {
  const { group } = ctx;
  let game = null,
    layout = 0,
    lastWins = true,
    busy = false,
    up = null, // { row, set: Set of places } what's been picked up
    sweep = null;
  const T = table(ctx, {
    w: WIDE,
    y: -DEEP / 2 - 0.86,
    strip: '<button type="button" id="rows"></button>',
    fresh,
    started: () => !!game?.moves,
    push: () => (T.over ? T.begin() : takeThem()),
    label: () => (T.over ? 'Play again' : 'Take them'),
    faces: {
      // a hand's worth going up
      take(g, r, ink) {
        g.fillStyle = ink;
        g.beginPath(), g.ellipse(0, 0.42 * r, 0.42 * r, 0.24 * r, 0, 0, 7), g.fill();
        g.strokeStyle = ink;
        g.lineWidth = r * 0.17;
        g.lineCap = g.lineJoin = 'round';
        g.beginPath(), g.moveTo(0, 0.02 * r), g.lineTo(0, -0.58 * r), g.moveTo(-0.3 * r, -0.3 * r), g.lineTo(0, -0.6 * r), g.lineTo(0.3 * r, -0.3 * r), g.stroke();
      },
    },
  });
  const { time, calm, $ } = T;
  const spots = (rows, row) => new V3(0, ((rows - 1) / 2 - row) * Q, 0);
  const at = (row, i, rows = game?.rows.length ?? LAYOUTS[layout].length) => new V3(LEFT + (i + 0.5) * P, spots(rows, row).y, TOP);

  // ── THE BOARD ──
  const slab = mesh(box(WIDE, DEEP, TOP, 0.12, 4), T.china);
  slab.position.z = TOP / 2;
  group.add(slab);
  const gutterMat = phys(0x8d99a5, { roughness: 0.8 }),
    gutters = [0, 1, 2, 3].map((r) => {
      const m = mesh(box(MOST * P - 0.06, Q - 0.3, 0.05, 0.02, 2), gutterMat, false);
      m.receiveShadow = true;
      group.add(m);
      return m;
    });
  const dimples = flock(group, new THREE.CircleGeometry(0.13, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false }), 4 * MOST, { shadow: false });

  // ── WHAT THE LAST STONE IS WORTH ──
  const flip = new THREE.Group(),
    card = mesh(box(TILE.w, TILE.w, 0.24, 0.08, 4), phys(0xffffff, { roughness: 0.3, clearcoat: 1 })),
    faces = [true, false].map((wins) => {
      const f = print(TILE.w - 0.14, TILE.w - 0.14, 150);
      f.redraw((g) => {
        g.fillStyle = '#3a3f48';
        g.beginPath(), g.ellipse(0, 0.27, 0.36, 0.2, 0, 0, 7), g.fill();
        g.fillStyle = '#ffcc33';
        g.strokeStyle = '#9a6b00';
        g.lineWidth = 0.035;
        g.lineJoin = 'round';
        g.beginPath();
        for (const [k, [x, y]] of [[-0.34, 0.02], [-0.4, -0.38], [-0.2, -0.2], [0, -0.46], [0.2, -0.2], [0.4, -0.38], [0.34, 0.02]].entries()) g[k ? 'lineTo' : 'moveTo'](x, y);
        g.closePath(), g.fill(), g.stroke();
        if (wins) return;
        for (const [c, w] of [['#ffffff', 0.24], [INK, 0.14]]) {
          g.strokeStyle = c;
          g.lineWidth = w;
          g.lineCap = 'round';
          g.beginPath(), g.moveTo(-0.44, -0.5), g.lineTo(0.44, 0.08), g.moveTo(0.44, -0.5), g.lineTo(-0.44, 0.08), g.stroke();
        }
      });
      f.position.z = wins ? 0.125 : -0.125;
      if (!wins) f.rotation.x = Math.PI;
      return f;
    });
  const holder = mesh(box(TILE.w + 0.2, TILE.w + 0.2, 0.08, 0.03, 2), T.metal, false);
  holder.position.set(TILE.x, TILE.y, TOP + 0.02);
  flip.add(card, ...faces);
  flip.position.set(TILE.x, TILE.y, TOP + 0.18);
  flip.traverse((o) => (o.userData.pick = { tile: true }));
  group.add(holder, flip);

  // ── THE STONES ──
  const lens = lathe([...Array(13).keys()].map((i) => { const a = -Math.PI / 2 + (i / 12) * Math.PI; return [Math.max(0, Math.cos(a)) ** 0.7 * R, 0.17 + Math.sin(a) * 0.17]; }), 40);
  const stones = flock(group, lens, phys(0xffffff, { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 }), 4 * MOST),
    DARK = '#4a505b';
  const stone = (row, i) => stones.list.find((s) => s.row === row && s.i === i);
  function lay() {
    stones.clear();
    const n = game ? game.rows.length : LAYOUTS[layout].length;
    gutters.forEach((g, r) => ((g.visible = r < n), g.position.set(LEFT + (MOST * P) / 2, spots(n, r).y, TOP + 0.006)));
    dimples.clear();
    for (let r = 0; r < n; r++) for (let i = 0; i < MOST; i++) dimples.add({ p: at(r, i, n).add(new V3(0, 0, 0.04)) });
    dimples.show();
    game.rows.forEach((row, r) => row.forEach((there, i) => there && stones.add({ row: r, i, p: at(r, i).add(new V3(0, 0, 0.03)), color: DARK, z: 0 })));
    stones.show();
  }

  function refresh() {
    T.turn(T.over ? game.winner : game.now);
    T.face(T.over ? 'again' : 'take', !busy && (T.over || !!up?.set.size));
    $('rows').hidden = !(T.over || !game.moves);
    ctx.requestRender();
  }
  function fresh() {
    game = new Nim({ first: T.first % 2, rows: LAYOUTS[layout], lastWins });
    T.over = busy = false;
    up = sweep = null;
    lay();
    refresh();
    ctx.say(`${T.people[game.now].name}, your turn. ${lastWins ? 'The last stone wins.' : 'The last stone loses.'}`);
  }
  // pick one up or put it back. Reaching into another row lets go of the first.
  function lift(row, i, on = !(up?.row === row && up.set.has(i))) {
    if (busy || T.over || !game.rows[row][i]) return;
    if (up?.row !== row) up = { row, set: new Set() };
    if (on === up.set.has(i)) return;
    on ? up.set.add(i) : up.set.delete(i);
    on ? sfx.count(up.set.size) : sfx.put();
    refresh();
  }
  function takeThem() {
    if (busy || !up?.set.size) return;
    const { row, set } = up,
      list = [...set].sort((a, b) => b - a),
      r = game.take(row, list),
      to = T.plaques[r.by].g.position.clone().add(T.desk.position);
    up = null;
    busy = true;
    refresh();
    T.turn(r.by);
    ctx.say(`${T.people[r.by].name} takes ${r.n}. ${game.left} left.`);
    let flying = list.length;
    list.forEach((i, k) => {
      const s = stone(row, i),
        from = s.p.clone();
      s.gone = true;
      time.run(380, (q) => {
        const e = easeInOut(q);
        s.p.lerpVectors(from, to, e);
        s.p.z += Math.sin(Math.PI * q) * 1.4;
        s.s = 1 - 0.75 * Math.max(0, (q - 0.6) / 0.4);
        stones.show();
      }, () => {
        stones.drop(s), stones.show();
        sfx.disc(0.4);
        if (!--flying) done(r);
      }, { delay: calm() ? 0 : k * 90, calm: calm() });
    });
  }
  function done() {
    busy = false;
    if (game.over) T.finish(game.winner, `${T.people[game.winner].name} wins.`);
    else ctx.say(`${T.people[game.now].name}, your turn.`);
    refresh();
  }
  const mayChange = () => !busy && (T.over || !game?.moves);
  function flipTile() {
    if (!mayChange()) return T.refused(flip);
    lastWins = !lastWins;
    sfx.flap(1);
    turnTile();
    if (T.over) return T.begin();
    if (game) (game.lastWins = lastWins), ctx.say(lastWins ? 'The last stone wins.' : 'The last stone loses.');
  }
  function turnTile() {
    const from = flip.rotation.x,
      to = lastWins ? 0 : Math.PI;
    time.stop(flip.run);
    flip.run = time.run(360, (k) => {
      flip.rotation.x = from + (to - from) * easeInOut(k);
      flip.position.z = TOP + 0.18 + Math.sin(Math.PI * k) * 0.9;
    }, () => ((flip.rotation.x = to), (flip.position.z = TOP + 0.18)), { calm: calm() });
    ctx.requestRender();
  }
  // an empty dimple, before anybody has taken any: the row grows to there
  function grow(row, i) {
    if (!mayChange() || T.over || !game.set(row, i + 1)) return T.refused();
    up = null;
    sfx.put();
    lay();
    refresh();
    ctx.say(`${i + 1} in row ${row + 1}.`);
  }
  function showRows() {
    $('rows').innerHTML = DOTS(LAYOUTS[layout]);
    const words = 'Rows of ' + LAYOUTS[layout].join(', ');
    $('rows').title = words;
    $('rows').setAttribute('aria-label', words);
  }
  showRows();
  $('rows').onclick = () => {
    layout = (layout + 1) % LAYOUTS.length;
    showRows();
    if (T.sat) T.begin();
  };

  // ── HANDS ──
  function under(x, y) {
    const p = T.ptr.onZ(x, y, TOP + 0.2);
    if (!p) return null;
    const n = game.rows.length,
      row = Math.round((n - 1) / 2 - p.y / Q),
      i = Math.floor((p.x - LEFT) / P);
    if (row < 0 || row >= n || i < 0 || i >= MOST || Math.abs(p.y - spots(n, row).y) > Q / 2) return null;
    return { row, i, there: game.rows[row][i] };
  }
  function grab(x, y) {
    if (!game || busy) return null;
    if (T.ptr.pick(x, y, [flip, slab])?.userData.pick?.tile) return { tile: true };
    if (T.over) return null;
    const u = under(x, y);
    return u && (u.there || !game.moves) ? u : null;
  }

  // before anybody sits down: a few already gone
  {
    game = new Nim({ rows: LAYOUTS[0] });
    game.rows[1][3] = game.rows[2][4] = game.rows[2][2] = false;
    lay();
    game = null;
  }
  const corners = [-1, 1].flatMap((s) => [new V3((s * WIDE) / 2, DEEP / 2, 0), new V3((s * WIDE) / 2, DEEP / 2, TOP + 0.4)]).concat(T.corners());
  return T.api({
    corners: () => corners,
    view: () => ({ el: 1.0, az: 0 }),
    hands: {
      grab,
      tap: (p) => (p.tile ? flipTile() : p.there ? lift(p.row, p.i) : grow(p.row, p.i)),
      start(p) {
        if (p.tile || !p.there) return;
        // run along a row: every stone the finger passes does what the first one did
        sweep = { row: p.row, on: !(up?.row === p.row && up.set.has(p.i)) };
        lift(p.row, p.i, sweep.on);
      },
      move(p, e) {
        if (!sweep) return;
        const u = under(e.clientX, e.clientY);
        if (u?.there && u.row === sweep.row) lift(u.row, u.i, sweep.on);
      },
      drop(p, e, cancelled) {
        sweep = null;
        if (p.tile && !cancelled) flipTile();
      },
    },
    tick() {
      let moving = false;
      for (const s of stones.list) {
        if (s.gone) continue;
        const on = up?.row === s.row && up.set.has(s.i),
          want = on ? UP : 0,
          color = on ? T.people[game.now].color : DARK;
        if (Math.abs(want - s.z) > 0.004) (s.z += (want - s.z) * (calm() ? 1 : 0.34)), (moving = true);
        else s.z = want;
        if (s.color !== color) (s.color = color), (moving = true);
        s.p.z = TOP + 0.03 + s.z;
      }
      if (moving) stones.show();
      return moving;
    },
    choices() {
      if (!game || busy) return [];
      const list = mayChange() ? [{ id: 'tile', label: lastWins ? 'The last stone wins. Change it' : 'The last stone loses. Change it', act: flipTile }] : [];
      if (T.over) return list;
      return game.rows.flatMap((row, r) => row.map((there, i) => there && { id: `s${r}${i}`, label: `Row ${r + 1}, stone ${i + 1}${up?.row === r && up.set.has(i) ? ', picked up' : ''}`, act: () => lift(r, i) }).filter(Boolean)).concat(list);
    },
    save: () => ({ busy, layout, lastWins, now: game?.now, rows: game?.rows.map((r) => r.map(Number).join('')), counts: game?.counts, moves: game?.moves, winner: game?.winner, up: up && [up.row, [...up.set].sort()], shown: stones.list.length, high: stones.list.filter((s) => s.z > 0.3).map((s) => [s.row, s.i]), tile: +flip.rotation.x.toFixed(2), standing: T.plaques.filter((p) => p.aim > 0).map((p) => p.i) }),
    targets: () => ({ tile: flip.position.clone(), ...Object.fromEntries([0, 1, 2, 3].flatMap((r) => Array.from({ length: MOST }, (_, i) => [`s${r}${i}`, at(r, i).add(new V3(0, 0, 0.2))]))) }),
  });
}
