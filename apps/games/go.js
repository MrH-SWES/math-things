// Go on a small board, standing in the Garden's room. The rules are in go-rules.js; this file is what you see and
// touch. Local to ctx.group: x across, y away from you, z up, one unit = 10 cm.
//
// A white board ruled in silver, red stones and blue. Tap a crossing, or put a finger down and slide: a pale stone
// goes with it, with its two lines lit, and stays where you let go. A gold ring round a stone says it has one breath
// left. The button at the top says how much there is to win: one stone, five stones, or the whole board.
import * as THREE from 'three';
import { box, lathe, mesh, phys, V3 } from '../../garden/kit.js';
import { GOALS, Go, SIZE } from './go-rules.js';
import { clamp01, easeInOut, print, write } from './parts.js';
import { sfx } from './sound.js';
import { dots, flock, table } from './table.js';

const P = 1.04, // from one line to the next
  WIDE = (SIZE - 1) * P + 1.34,
  TOP = 0.46, // the board's face
  R = 0.48,
  THICK = 0.3;
const xy = (at) => [((at % SIZE) - (SIZE - 1) / 2) * P, ((SIZE - 1) / 2 - Math.floor(at / SIZE)) * P];
const GOAL_PIC = {
  1: '<circle cx="12" cy="12" r="4.6" fill="currentColor"/>',
  5: [[6, 6], [18, 6], [12, 12], [6, 18], [18, 18]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.9" fill="currentColor"/>`).join(''),
  all: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M12 3.5v17M3.5 12h17"/><path d="M4 4h8v16H4z" fill="currentColor" stroke="none" opacity=".45"/>',
};
const pic = (goal) => `<svg viewBox="0 0 24 24" aria-hidden="true">${GOAL_PIC[goal ?? 'all']}</svg>`;

export function mount(ctx) {
  const { group } = ctx;
  let game = null,
    goal = 1,
    aim = null, // the crossing under the finger
    busy = false,
    count = null; // the score, while it is being counted
  const T = table(ctx, {
    w: WIDE,
    y: -WIDE / 2 - 0.86,
    strip: '<button type="button" id="goal"></button>',
    fresh,
    started: () => !!game?.moves,
    push: () => (T.over ? T.begin() : pass()),
    label: () => (T.over ? 'Play again' : 'Pass'),
    note(g, w, h, i, who, s, T) {
      if (count) return write(g, count[i], 0, 0, Math.min(h * 0.74, 0.8), who.ink);
      if (goal === 5) return dots(g, 5, Math.min(5, game?.taken[i] ?? 0), Math.min(0.42, w / 5), who, -s, T.people[1 - i].color);
      const n = T.wins[i];
      n > 5 ? write(g, n, 0, 0, Math.min(h * 0.74, 0.7), who.ink) : dots(g, 5, n, Math.min(0.36, w / 5), who, -s);
    },
  });
  const { time, calm, $ } = T;

  // ── THE BOARD ──
  const frame = mesh(box(WIDE, WIDE, 0.34, 0.1, 4), T.metal);
  frame.position.z = 0.17;
  const slab = mesh(box(WIDE - 0.16, WIDE - 0.16, TOP - 0.1, 0.1, 4), T.china);
  slab.position.z = 0.1 + (TOP - 0.1) / 2;
  const lines = print(WIDE - 0.3, WIDE - 0.3, 100);
  lines.position.z = TOP + 0.004;
  lines.redraw((g) => {
    g.strokeStyle = '#8a909b';
    g.lineCap = 'round';
    const e = ((SIZE - 1) / 2) * P;
    for (let i = 0; i < SIZE; i++) {
      const a = (i - (SIZE - 1) / 2) * P;
      g.lineWidth = i % (SIZE - 1) ? 0.035 : 0.06;
      g.beginPath();
      g.moveTo(a, -e), g.lineTo(a, e), g.moveTo(-e, a), g.lineTo(e, a);
      g.stroke();
    }
    g.fillStyle = '#6d737e';
    for (const [x, y] of [[-2, -2], [2, -2], [0, 0], [-2, 2], [2, 2]]) g.beginPath(), g.arc(x * P, y * P, 0.09, 0, 7), g.fill();
  });
  group.add(frame, slab, lines);

  // ── THE STONES ── turned like a lens, so each one catches the light
  const lens = lathe([...Array(13).keys()].map((i) => { const a = -Math.PI / 2 + (i / 12) * Math.PI; return [Math.max(0, Math.cos(a)) ** 0.72 * R, THICK / 2 + (Math.sin(a) * THICK) / 2]; }), 40);
  const stones = flock(group, lens, phys(0xffffff, { roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.08 }), SIZE * SIZE + 4);
  const rings = flock(group, new THREE.TorusGeometry(R + 0.03, 0.055, 10, 44), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), SIZE * SIZE, { shadow: false });
  const land = flock(group, box(0.5, 0.5, 0.05, 0.02, 2), phys(0xffffff, { roughness: 0.4 }), SIZE * SIZE, { shadow: false });
  const ghost = new THREE.Group(),
    pale = phys(0xffffff, { roughness: 0.3, clearcoat: 1, transparent: true, opacity: 0.55 });
  ghost.add(mesh(lens, pale));
  const beam = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }),
    beams = [0, 1].map((k) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(k ? 0.1 : (SIZE - 1) * P, k ? (SIZE - 1) * P : 0.1), beam);
      m.renderOrder = 4;
      group.add(m);
      return m;
    });
  group.add(ghost);
  const stoneAt = (at) => stones.list.find((s) => s.at === at);

  function mark() {
    const show = aim !== null && game && !T.over && !busy && game.cells[aim] === null;
    ghost.visible = show;
    beams.forEach((b) => (b.visible = show));
    if (!show) return;
    const [x, y] = xy(aim),
      c = T.people[game.now].color;
    pale.color.set(c);
    beam.color.set(c);
    ghost.position.set(x, y, TOP + 0.02);
    beams[0].position.set(0, y, TOP + 0.012);
    beams[1].position.set(x, 0, TOP + 0.012);
  }
  function ringed() {
    rings.clear();
    if (game && !T.over) for (const at of game.danger) { const [x, y] = xy(at); rings.add({ p: new V3(x, y, TOP + 0.14), color: '#ffc928' }); }
    rings.show();
  }
  function refresh() {
    T.turn(T.over ? (game.winner ?? null) : game.now);
    T.face(T.over ? 'again' : 'next', !busy && (T.over || goal === null));
    const f = !game.moves || T.over;
    $('goal').hidden = !f;
    ringed();
    mark();
    ctx.requestRender();
  }
  function fresh() {
    game = new Go({ first: T.first % 2, goal });
    T.over = busy = false;
    aim = count = null;
    stones.clear(), stones.show();
    land.clear(), land.show();
    T.plaques.forEach((p) => T.draw(p.i));
    refresh();
    ctx.say(`${T.people[game.now].name}, your turn.`);
  }
  const REASON = { full: 'There is a stone there already.', breath: 'That stone would have no breath.', before: 'The board was just like that before.' };
  function play(at) {
    if (busy || T.over || !game) return;
    const { no } = game.look(at),
      [x, y] = xy(at);
    if (no === 'full') return T.refused();
    const s = stones.add({ at, p: new V3(x, y, TOP + 1.3), color: T.people[game.now].color });
    if (no) {
      // it comes down, can't stay, and goes back up
      busy = true;
      ctx.say(REASON[no]);
      mark();
      return time.run(calm() ? 0 : 420, (k) => ((s.p.z = TOP + 1.3 * Math.abs(2 * k - 1) ** 2), (s.s = k > 0.75 ? 1 - (k - 0.75) * 4 : 1), stones.show()), () => {
        stones.drop(s), stones.show();
        busy = false;
        T.refused(slab);
        refresh();
      });
    }
    const r = game.play(at);
    aim = null;
    busy = true;
    mark();
    ctx.say(`${T.people[r.by].name}, row ${Math.floor(at / SIZE) + 1}, column ${(at % SIZE) + 1}.${r.taken.length ? ` Takes ${r.taken.length}.` : ''}`);
    time.run(150, (k) => ((s.p.z = TOP + 1.3 * (1 - k * k)), stones.show()), () => {
      sfx.clack(0.55, true);
      if (!r.taken.length) return done();
      take(r);
    }, { calm: calm() });
  }
  // the stones that were taken fly to whoever took them
  function take({ by, taken }) {
    const to = T.plaques[by].g.position.clone().add(T.desk.position);
    let left = taken.length;
    ringed();
    taken.forEach((at, i) => {
      const s = stoneAt(at),
        from = s.p.clone();
      s.at = null;
      time.run(420, (k) => {
        const e = easeInOut(k);
        s.p.lerpVectors(from, to, e);
        s.p.z += Math.sin(Math.PI * k) * 2.2;
        s.s = 1 - 0.7 * clamp01((k - 0.6) / 0.4);
        stones.show();
      }, () => {
        stones.drop(s), stones.show();
        sfx.count(i);
        if (!--left) T.draw(by), done();
      }, { delay: calm() ? 0 : 90 + i * 60, calm: calm() });
    });
  }
  function done() {
    busy = false;
    if (game.over) return end();
    refresh();
    ctx.say(`${T.people[game.now].name}, your turn.`);
  }
  function pass() {
    const by = game.now;
    if (busy || !game.pass()) return;
    aim = null;
    ctx.say(`${T.people[by].name} passes.`);
    done();
  }
  function end() {
    T.over = true;
    const name = game.winner !== null && T.people[game.winner].name;
    if (goal !== null) return T.finish(game.winner, `${name} wins.`), refresh();
    // count what's standing and what it holds, crossing by crossing
    const { whose, points } = game.score();
    busy = true;
    count = [0, 0];
    refresh();
    T.turn(null);
    const list = [0, 1].flatMap((i) => whose.map((w, at) => (w === i ? at : -1)).filter((at) => at >= 0));
    const one = calm() ? 0 : 34;
    list.forEach((at, i) => time.after(200 + i * one, () => {
      const w = whose[at],
        [x, y] = xy(at);
      count[w]++;
      if (game.cells[at] === null) land.add({ p: new V3(x, y, TOP + 0.03), color: T.people[w].color }), land.show();
      if (i % 4 === 0) sfx.tick();
      if (!calm() || count[w] === points[w]) T.draw(w);
      ctx.requestRender();
    }));
    time.after(260 + list.length * one, () => {
      count = points;
      busy = false;
      T.finish(game.winner === null ? [0, 1] : game.winner, name ? `${name} wins, ${Math.max(...points)} to ${Math.min(...points)}.` : `${points[0]} each.`);
      T.draw(0), T.draw(1);
      refresh();
    });
  }

  // ── HANDS ──
  function crossing(x, y) {
    const p = T.ptr.onZ(x, y, TOP + 0.1);
    if (!p || Math.max(Math.abs(p.x), Math.abs(p.y)) > WIDE / 2 + 0.05) return null;
    const c = (v) => Math.max(0, Math.min(SIZE - 1, Math.round(v / P + (SIZE - 1) / 2)));
    return (SIZE - 1 - c(p.y)) * SIZE + c(p.x);
  }
  const canPlay = () => game && !busy && !T.over;
  const point = (at) => {
    if (at === aim) return;
    if (at !== null && aim !== null) sfx.tick();
    aim = at;
    mark();
    ctx.requestRender();
  };
  function showGoal() {
    $('goal').innerHTML = pic(goal);
    const words = { 1: 'First to take a stone', 5: 'First to take five stones' }[goal] ?? 'The whole game';
    $('goal').title = words;
    $('goal').setAttribute('aria-label', 'What there is to win: ' + words);
  }
  showGoal();
  $('goal').onclick = () => {
    goal = GOALS[(GOALS.indexOf(goal) + 1) % GOALS.length];
    showGoal();
    if (T.sat) T.begin();
  };

  // before anybody sits down: a few moves of a game
  for (const [at, i] of [[30, 0], [32, 1], [49, 0], [40, 1], [39, 0], [41, 1], [58, 0], [31, 1], [48, 1]]) { const [x, y] = xy(at); stones.add({ at, p: new V3(x, y, TOP), color: ['#DC143C', '#4169E1'][i] }); }
  stones.show();
  mark();
  const corners = [-1, 1].flatMap((s) => [new V3((s * WIDE) / 2, WIDE / 2, 0), new V3((s * WIDE) / 2, WIDE / 2, TOP + 0.4)]).concat(T.corners());
  return T.api({
    corners: () => corners,
    view: () => ({ el: 1.08, az: 0 }),
    hands: {
      grab(x, y, e) {
        if (!canPlay()) return null;
        const at = crossing(x, y);
        if (e?.type === 'pointerdown') point(at);
        return at === null ? null : { at };
      },
      hover: (e) => point(canPlay() ? crossing(e.clientX, e.clientY) : null),
      tap: (p) => play(aim ?? p.at),
      start: () => undefined,
      move: (p, e) => point(crossing(e.clientX, e.clientY)),
      drop(p, e, cancelled) {
        const at = aim;
        point(null);
        if (!cancelled && at !== null) play(at);
      },
    },
    key(e) {
      const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -SIZE, ArrowDown: SIZE }[e.key];
      if (!canPlay()) return;
      if (by) {
        e.preventDefault();
        const from = aim ?? (SIZE * SIZE - 1) / 2,
          to = from + by;
        point(aim === null ? from : to < 0 || to >= SIZE * SIZE || (Math.abs(by) === 1 && Math.floor(to / SIZE) !== Math.floor(from / SIZE)) ? from : to);
      } else if ((e.key === ' ' || e.key === 'Enter') && aim !== null) e.preventDefault(), play(aim);
    },
    choices: () => (canPlay() ? game.open.map((at) => ({ id: 'c' + at, label: `Row ${Math.floor(at / SIZE) + 1}, column ${(at % SIZE) + 1}`, act: () => play(at) })) : []),
    point(id) {
      point(canPlay() && id?.startsWith('c') ? +id.slice(1) : null);
    },
    save: () => ({ busy, goal, now: game?.now, cells: game && [...game.cells], moves: game?.moves, taken: game && [...game.taken], winner: game?.winner, danger: game && !game.over ? game.danger : [], count: count && [...count], aim, seen: stones.list.map((s) => [s.at, s.color]), rings: rings.list.length, land: land.list.length }),
    targets: () => Object.fromEntries([...Array(SIZE * SIZE).keys()].map((at) => ['c' + at, new V3(...xy(at), TOP + 0.1)])),
  });
}
