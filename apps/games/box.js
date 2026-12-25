// Shut the box, standing in the Garden's room. The rules are in box-rules.js; this file is what you see and touch.
// Local to ctx.group: x across, y away from you, z up, one unit = 10 cm.
//
// Nine flaps in the color of whoever's turn it is, standing along the back of a tray with two dice in it. Fling the
// dice, or press the button. Push flaps that add up to the roll: they lean, and when they make it they fall shut.
// When 7, 8 and 9 are down the little dish lights up: a die can sit in it while the other is thrown.
import * as THREE from 'three';
import { box, lathe, mesh, phys, V3 } from '../../garden/kit.js';
import { Box, NUMBERS, sum } from './box-rules.js';
import { diceTray } from './dice-tray.js';
import { INK, easeInOut, picture, print, roundRect, write } from './parts.js';
import { sfx } from './sound.js';
import { dots, table } from './table.js';

const P = 1.02, // from flap to flap
  F = { w: 0.92, h: 1.62, t: 0.14 },
  WIDE = 9 * P + 0.7,
  IN = WIDE - 0.5,
  TRAY = { d: 4.3, floor: 0.2, wall: 1.0 },
  SHELF = { d: 1.95, h: 0.62 },
  D = 0.86, // a die
  UP = 0.42; // how far a flap leans back when it stands
const HINGE = TRAY.d / 2 + SHELF.d - 0.16;
const flapX = (n) => (n - 5) * P;
const ONE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="4" width="6" height="16" rx="1.6" fill="currentColor"/></svg>',
  FIVE = `<svg viewBox="0 0 24 24" aria-hidden="true">${[0, 1, 2, 3, 4].map((i) => `<rect x="${1.8 + i * 4.3}" y="6" width="3" height="12" rx="1" fill="currentColor"/>`).join('')}</svg>`;

export function mount(ctx) {
  const { group } = ctx;
  let game = null,
    rounds = 1,
    busy = false,
    tally = null, // counting up what's left: { i, n }
    best = null; // alone, there's your own best to beat
  const T = table(ctx, {
    w: WIDE,
    y: -TRAY.d / 2 - 0.1 - 0.8,
    d: 1.6,
    faces: { roll: (g, r, ink) => picture.roll(g, r, ink) },
    strip: '<button type="button" id="rounds"></button>',
    fresh,
    started: () => !!game && (game.turns > 0 || game.roll !== null),
    push: () => (T.over ? T.begin() : roll()),
    label: () => (T.over ? 'Play again' : 'Roll'),
    note(g, w, h, i, who, s, T) {
      const had = game?.scores[i],
        n = tally?.i === i ? (had ?? 0) + tally.n : had;
      if (n === null || n === undefined) return T.people.length > 1 && !game?.turns ? dots(g, 5, Math.min(5, T.wins[i]), Math.min(0.3, w / 5.4), who, -s) : undefined;
      write(g, n, 0, 0, Math.min(h * 0.78, 0.86), who.ink, { most: w });
    },
  });
  const { time, calm, $ } = T;

  // ── THE BOX ── a tray lined with felt, and a shelf behind it where the flaps fall
  const base = mesh(box(WIDE, TRAY.d + SHELF.d, TRAY.floor, 0.08, 3), T.china);
  base.position.set(0, SHELF.d / 2, TRAY.floor / 2);
  const shelf = mesh(box(WIDE, SHELF.d, SHELF.h, 0.08, 3), T.china);
  shelf.position.set(0, TRAY.d / 2 + SHELF.d / 2, SHELF.h / 2);
  group.add(base, shelf);
  const felt = new THREE.Mesh(new THREE.PlaneGeometry(IN, TRAY.d - 0.4), new THREE.MeshStandardMaterial({ color: 0x8d99a5, roughness: 0.95 }));
  felt.position.set(0, 0, TRAY.floor + 0.012);
  felt.receiveShadow = true;
  felt.userData.pick = { tray: true };
  group.add(felt);
  const wallMat = T.china;
  for (const [x, y, w, d, h] of [[-WIDE / 2 + 0.13, 0, 0.26, TRAY.d, TRAY.wall * 0.72], [WIDE / 2 - 0.13, 0, 0.26, TRAY.d, TRAY.wall * 0.72], [0, -TRAY.d / 2 + 0.12, WIDE, 0.24, 0.5]]) {
    const m = mesh(box(w, d, h, 0.08, 3), wallMat);
    m.position.set(x, y, h / 2);
    m.userData.pick = { tray: true };
    group.add(m);
  }
  const rod = mesh(new THREE.CylinderGeometry(0.07, 0.07, WIDE - 0.2, 16).rotateZ(Math.PI / 2), T.metal);
  rod.position.set(0, HINGE, SHELF.h + 0.1);
  group.add(rod);

  // ── THE FLAPS ──
  const enamel = phys(0xffffff, { roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1 }),
    flapGeo = box(F.w, F.t, F.h, 0.06, 4).translate(0, 0, F.h / 2 + 0.04);
  const flaps = NUMBERS.map((n) => {
    const g = new THREE.Group(),
      body = mesh(flapGeo, enamel),
      face = print(F.w - 0.14, F.h - 0.16, 120);
    face.rotation.x = Math.PI / 2;
    face.position.set(0, -F.t / 2 - 0.004, F.h / 2 + 0.04);
    face.redraw((g2, w, h) => {
      roundRect(g2, -w / 2, -h / 2, w, h, 0.12);
      g2.fillStyle = '#ffffff';
      g2.fill();
      write(g2, n, 0, 0, 0.92, INK);
      if (n === 6 || n === 9) (g2.fillStyle = INK), g2.fillRect(-0.2, 0.44, 0.4, 0.06); // so nobody takes one for the other
    });
    g.add(body, face);
    g.position.set(flapX(n), HINGE, SHELF.h + 0.1);
    g.rotation.x = -UP;
    g.traverse((o) => (o.userData.pick = { flap: n }));
    group.add(g);
    return { n, g, face, lean: -UP };
  });
  const DOWN = Math.PI / 2 - 0.02,
    HALF = 0.34;
  // fall about the rod: gravity, a knock, one small bounce
  function swing(f, to, { ms = 260, slam = false, delay = 0 } = {}, then) {
    time.stop(f.run);
    const from = f.lean;
    f.run = time.run(ms, (k) => {
      const e = slam ? (k < 0.7 ? (k / 0.7) ** 2 : 1 - 0.07 * Math.sin(((k - 0.7) / 0.3) * Math.PI)) : easeInOut(k);
      if (slam && k >= 0.7 && !f.hit) (f.hit = true), sfx.clack(0.8, true);
      f.lean = from + (to - from) * e;
      f.g.rotation.x = f.lean;
    }, () => ((f.lean = to), (f.g.rotation.x = to), (f.hit = false), then?.()), { delay, calm: calm() });
  }
  function pose() {
    flaps.forEach((f) => {
      const open = game.open.includes(f.n),
        to = !open ? DOWN : game.down.includes(f.n) ? HALF : -UP;
      if (Math.abs(f.lean - to) > 0.01) swing(f, to, { slam: !open });
    });
  }

  // ── THE DICE, AND A DISH FOR ONE OF THEM ──
  const DISH = { x: WIDE / 2 - 1.05, y: -TRAY.d / 2 + 1.02, r: 0.74 };
  const dish = new THREE.Group(),
    rim = mesh(lathe([[0, 0], [DISH.r, 0], [DISH.r, 0.1], [DISH.r * 0.94, 0.13], [DISH.r * 0.86, 0.05], [0, 0.05]], 56), T.metal),
    glow = new THREE.Mesh(new THREE.RingGeometry(DISH.r + 0.02, DISH.r + 0.13, 56), new THREE.MeshBasicMaterial({ color: 0x34c759, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  glow.position.z = 0.02;
  dish.add(rim, glow);
  dish.position.set(DISH.x, DISH.y, TRAY.floor + 0.01);
  dish.traverse((o) => (o.userData.pick = { dish: true }));
  group.add(dish);
  const WALLS = { x0: -IN / 2, x1: DISH.x - DISH.r - 0.1, y0: -TRAY.d / 2 + 0.24, y1: TRAY.d / 2 };
  const fence = mesh(box(0.1, TRAY.d - 0.3, 0.26, 0.04, 2), T.china); // the dish has a corner of its own
  fence.position.set(WALLS.x1 + 0.03, 0, TRAY.floor + 0.13);
  group.add(fence);
  const mid = (WALLS.x0 + WALLS.x1) / 2;
  const tray = diceTray({
    parent: group,
    n: 2,
    size: D,
    walls: WALLS,
    felt: TRAY.floor,
    time,
    calm,
    rest: (i) => new V3(mid + (i - 0.5) * 1.5, -0.1, TRAY.floor + D / 2),
    start: (i) => [3, 5][i],
    landed,
  });
  const inDish = () => !!tray.dice[1].aside;
  function toDish(on) {
    tray.aside(1, on ? new V3(DISH.x, DISH.y, TRAY.floor + 0.06 + D / 2) : null);
    sfx.pick();
    refresh();
  }

  // ── A TURN ──
  const mayRoll = () => game && !busy && !T.over && game.phase === 'roll' && !tray.busy;
  function refresh() {
    if (!game) return;
    T.turn(T.over ? game.winner : game.now);
    T.face(T.over ? 'again' : 'roll', T.over || mayRoll());
    $('rounds').hidden = !(T.over || (!game.turns && game.roll === null));
    ctx.requestRender();
  }
  const color = () => enamel.color.set(T.people[game.now].color);
  function fresh() {
    game = new Box({ players: T.people.length, first: T.first, rounds });
    T.over = busy = false;
    tally = null;
    tray.stop();
    tray.dice[1].aside = null;
    tray.ready();
    color();
    pose();
    T.plaques.forEach((p) => T.draw(p.i));
    refresh();
    ctx.say(`${T.people[game.now].name}, your turn. Roll.`);
  }
  function roll(flick) {
    if (!mayRoll()) return;
    busy = true;
    refresh();
    tray.roll(flick);
  }
  function landed(values) {
    if (!game || T.over || game.phase !== 'roll') return;
    game.rolled(values);
    busy = false;
    ctx.say(`${values.join(' and ')}.`);
    if (game.phase === 'stuck') return stuck();
    refresh();
  }
  function press(n) {
    if (busy || !game || game.phase !== 'shut') return T.refused();
    const f = flaps[n - 1],
      r = game.press(n);
    if (!r) {
      // it gives a little and springs back
      if (!game.open.includes(n)) return;
      T.refused();
      const from = f.lean;
      time.stop(f.run);
      f.run = time.run(260, (k) => (f.g.rotation.x = from + 0.28 * Math.sin(Math.PI * k)), () => (f.g.rotation.x = from));
      return ctx.requestRender();
    }
    if (r.shut) {
      ctx.say(`${r.shut.join(' and ')} shut.`);
      swing(f, HALF, { ms: 90 });
      busy = true;
      r.shut.forEach((k, i) => time.after(calm() ? 0 : 130 + i * 60, () => swing(flaps[k - 1], DOWN, { slam: true, ms: 300 })));
      return time.after(calm() ? 0 : 460 + r.shut.length * 60, () => {
        busy = false;
        if (game.phase === 'stuck') return stuck();
        refresh();
      });
    }
    r.up ? sfx.put() : sfx.pick();
    swing(f, r.up ? -UP : HALF, { ms: 200 });
    refresh();
  }
  // nothing more to shut: what's open is counted, flap by flap
  function stuck() {
    busy = true;
    refresh();
    const by = game.now,
      left = [...game.open],
      one = calm() ? 0 : 300;
    if (left.length) time.after(calm() ? 0 : 500, () => sfx.none());
    tally = { i: by, n: 0 };
    left.forEach((n, k) => time.after((calm() ? 0 : 950) + k * one, () => {
      const f = flaps[n - 1];
      time.run(260, (j) => (f.g.position.z = SHELF.h + 0.1 + 0.3 * Math.sin(Math.PI * j)), () => (f.g.position.z = SHELF.h + 0.1), { calm: calm() });
      tally.n += n;
      sfx.count(k);
      T.draw(by);
      ctx.requestRender();
    }));
    if (!left.length) sfx.bell(), T.draw(by);
    ctx.say(left.length ? `${left.join(', ')} still open: ${sum(left)}.` : `${T.people[by].name} shut the box!`);
    time.after((calm() ? 0 : left.length ? 1500 : 900) + left.length * one, () => {
      game.end();
      tally = null;
      busy = false;
      T.draw(by);
      if (game.over) return over(left);
      tray.dice[1].aside = null;
      tray.ready();
      color();
      pose();
      refresh();
      ctx.say(`${T.people[game.now].name}, your turn.`);
    });
  }
  function over(left) {
    const alone = T.people.length === 1,
      score = game.scores[0];
    if (alone) {
      const won = score === 0 || (best !== null && score < best);
      best = best === null ? score : Math.min(best, score);
      T.finish(won ? 0 : null, `You left ${score}.`);
    } else T.finish(game.winner, `${game.winner.map((i) => T.people[i].name).join(' and ')} ${game.winner.length > 1 ? 'win' : 'wins'}, ${left.length ? 'with ' + Math.min(...game.scores.filter((s) => s !== null)) : 'the box is shut'}.`);
    refresh();
  }

  function showRounds() {
    const b = $('rounds'),
      words = rounds === 1 ? 'One turn each' : 'Five rounds, added up';
    b.innerHTML = rounds === 1 ? ONE : FIVE;
    b.title = words;
    b.setAttribute('aria-label', 'How long: ' + words);
  }
  showRounds();
  $('rounds').onclick = () => {
    rounds = rounds === 1 ? 5 : 1;
    showRounds();
    if (T.sat) T.begin();
  };

  // before anybody sits down: a turn half done
  enamel.color.set(T.people[0].color);
  for (const n of [2, 5, 9]) (flaps[n - 1].lean = DOWN), (flaps[n - 1].g.rotation.x = DOWN);
  T.plaques.forEach((p) => T.draw(p.i));

  const LIFT = TRAY.floor + 1.5;
  const back = HINGE + Math.sin(UP) * F.h,
    high = SHELF.h + 0.1 + Math.cos(UP) * F.h;
  return T.api({
    corners: () => [...[-1, 1].flatMap((s) => [new V3((s * WIDE) / 2, back, high + 0.1), new V3((s * WIDE) / 2, HINGE, 0)]), ...T.corners()],
    view: () => ({ el: 0.86, az: 0 }),
    hands: {
      grab(x, y) {
        if (!game || T.over) return null;
        const p = T.ptr.pick(x, y, [...flaps.map((f) => f.g), ...tray.meshes, dish, felt, shelf])?.userData.pick;
        if (!p) return null;
        if (p.flap) return p;
        if (p.dish || (p.die === 1 && inDish())) return game.mayUseOne && !busy ? { dish: true } : null;
        return mayRoll() ? { roll: true } : null;
      },
      tap(p) {
        if (p.flap) return press(p.flap);
        if (p.dish) return toDish(!inDish());
        roll();
      },
      start(p) {
        if (p.flap) return; // a push is a push, however far the finger goes
        if (!p.roll || !mayRoll()) return false;
        tray.scoop();
      },
      move(p, e) {
        if (tray.held) tray.carry(T.ptr.onZ(e.clientX, e.clientY, LIFT)?.setZ(LIFT));
      },
      drop(p, e, cancelled) {
        if (p.flap) return cancelled ? undefined : press(p.flap);
        if (!tray.held) return;
        const v = cancelled ? null : tray.letGo();
        v ? roll(v) : tray.putBack();
      },
    },
    key(e) {
      const n = +e.key;
      if (n >= 1 && n <= 9) press(n);
    },
    tick(now) {
      let moving = tray.tick(now);
      if (T.glow(dish, !!game && game.mayUseOne && !busy && game.phase === 'roll', glow, now)) moving = true;
      return moving;
    },
    choices() {
      if (!game || busy || T.over) return [];
      if (game.phase === 'shut') return game.open.filter((n) => game.can(n)).map((n) => ({ id: 'f' + n, label: game.down.includes(n) ? `Let ${n} up` : `Shut ${n}`, act: () => press(n) }));
      return game.mayUseOne ? [{ id: 'dish', label: inDish() ? 'Roll two dice' : 'Roll one die', act: () => toDish(!inDish()) }] : [];
    },
    seated: (same) => same || (best = null),
    save: () => ({ busy: busy || tray.busy, rounds, now: game?.now, phase: game?.phase, open: game && [...game.open], down: game && [...game.down], roll: game?.roll, scores: game && [...game.scores], turns: game?.turns, winner: game?.winner, one: !!game?.mayUseOne, aside: inDish(), shown: tray.dice.map((_, i) => tray.valueOf(i)), leans: flaps.map((f) => +f.g.rotation.x.toFixed(2)), dice: tray.meshes.map((m) => m.position.toArray().map((v) => +v.toFixed(2))), walls: WALLS, color: '#' + enamel.color.getHexString() }),
    targets: () => ({
      ...Object.fromEntries(flaps.map((f) => ['f' + f.n, f.g.localToWorld(new V3(0, -F.t / 2, F.h * 0.45)).applyMatrix4(group.matrixWorld.clone().invert())])),
      dish: new V3(DISH.x, DISH.y, TRAY.floor + 0.1),
      die0: tray.meshes[0].position.clone(),
      die1: tray.meshes[1].position.clone(),
      tray: new V3(mid - 2.6, 0.9, TRAY.floor),
      far: new V3(mid + 1.6, -0.6, TRAY.floor),
    }),
    leave: () => tray.stop(),
  });
}
