// The part every small board game shares: the console along the front with a plaque for each player and one round
// button, whose turn it is, what happens when somebody wins, and the strip at the top of the screen. The game adds
// its own board, says what the button is for, and hears about taps.
import { aluminium, box, buzz, gestures, mesh, phys, pointer, porcelain, V3 } from '../../garden/kit.js';
import * as THREE from 'three';
import { INK, clock, confetti, print, pushButton, picture, write } from './parts.js';
import { drawBadge, party } from './players.js';
import { sfx } from './sound.js';

const FAINT = '#cfccc5';
export const AGAIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 9A8 8 0 1 0 20 14"/><path d="M20 4v5.2h-5.2"/></svg>';
// What the button can say. Each draws itself about r across, in ink or faintly.
export const FACE = {
  none() {},
  again: (g, r, ink) => picture.again(g, r, ink),
  next(g, r, ink) {
    line(g, r, ink, [[-0.56, 0, 0.5, 0], [0.08, -0.42, 0.5, 0, 0.08, 0.42]]);
  },
  tick(g, r, ink) {
    line(g, r, ink, [[-0.52, 0.02, -0.14, 0.4, 0.56, -0.4]]);
  },
};
export function line(g, r, ink, paths, w = 0.17) {
  g.strokeStyle = ink;
  g.lineWidth = r * w;
  g.lineCap = g.lineJoin = 'round';
  for (const p of paths) {
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](p[i] * r, p[i + 1] * r);
    g.stroke();
  }
}

// opts: w, y, d: the console, how wide, where its middle is and how deep. strip and css: more buttons for the strip.
//   note(g, w, h, i, who, s, T)   what a plaque shows beside the token; games won, unless the game has something better
//   push()                  the round button was pressed while it was ready
//   fresh()                 lay out a new game. T.first says who starts it (a number that only grows)
//   seats                   how many plaques there can be, at most
export function table(ctx, opts) {
  const { group } = ctx,
    { w: WIDE, y: Y, d: DEEP = 1.42, strip = '', css = '', faces = {} } = opts,
    H = 0.3;
  const ui = ctx.controls(
    `<div class="strip"><div class="tools" role="group" aria-label="Game">${strip}<button type="button" id="again" title="New game" aria-label="New game">${AGAIN}</button></div></div>`,
    `.strip { gap: 6px; padding: 5px 8px; }
.strip button { height: 44px; min-width: 44px; border-radius: 12px; }
.strip button[hidden] { display: none; }
.strip .tools svg { width: 26px; height: 26px; }
.seats { display: flex; gap: 2px; padding: 0 6px; }
.strip .seats .badge { width: 34px; height: 34px; fill: initial; stroke: initial; }
${css}`,
  );
  const $ = (id) => ui.getElementById(id),
    calm = () => ctx.reduced(),
    time = clock(),
    china = porcelain(),
    metal = aluminium(),
    ptr = pointer(ctx);
  let people = party(opts.party ?? 'two'),
    wins = people.map(() => 0),
    first = 0,
    sat = false;

  const desk = new THREE.Group();
  desk.position.set(0, Y, 0);
  group.add(desk);
  const slab = mesh(box(WIDE, DEEP, H, 0.1, 4), china);
  slab.position.z = H / 2;
  desk.add(slab);
  const R = Math.min(0.56, DEEP * 0.39);
  const button = pushButton(R, { button: true });
  button.position.z = H - 0.02;
  button.glow.position.z = 0.036; // clear of the slab it lies on
  desk.add(button);
  let kind = 'none';
  const FACES = { ...FACE, ...faces };
  const drawFace = () => button.face.redraw((g, w) => FACES[kind](g, w * 0.5, button.ready ? INK : FAINT));
  // what the button is for just now, and whether it may be pressed. A quiet one may be, but doesn't ask for it.
  function face(k, ready, quiet = false) {
    button.quiet = quiet;
    if (k === kind && !!ready === !!button.ready) return;
    kind = k;
    button.ready = !!ready;
    drawFace();
  }

  let plaques = [];
  function build() {
    for (const p of plaques) desk.remove(p.g);
    const n = people.length,
      gap = 0.12,
      m = 0.16,
      spare = R * 2 + 0.44,
      two = n === 2;
    const w = two ? (WIDE - 2 * m - spare) / 2 : (WIDE - 2 * m - spare - gap * (n - 1)) / n,
      h = DEEP - 0.3;
    button.position.x = two ? 0 : WIDE / 2 - m - spare / 2 + 0.06;
    plaques = people.map((who, i) => {
      const g = new THREE.Group(),
        body = mesh(box(w, h, 0.2, 0.09, 4), phys(who.color, { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 })),
        top = print(w - 0.06, h - 0.04, 190);
      top.position.z = 0.102;
      g.add(body, top);
      g.position.set(two ? (i ? 1 : -1) * (WIDE / 2 - m - w / 2) : -WIDE / 2 + m + w / 2 + i * (w + gap), 0, H);
      g.traverse((o) => (o.userData.pick = { seat: i }));
      desk.add(g);
      return { g, face: top, w, h, z: 0, aim: 0, crown: false, i };
    });
    plaques.forEach((_, i) => draw(i));
  }
  function draw(i) {
    const p = plaques[i],
      who = people[i],
      s = people.length === 2 && i ? 1 : -1; // the token on the outside, what goes with it next to the button
    p.face.redraw((g, w, h) => {
      const tall = w < h * 1.7; // no room beside the token, so under it
      const b = tall ? Math.min(w * 0.62, h * 0.52) : h * 0.86;
      drawBadge(g, who, tall ? 0 : s * (w / 2 - b / 2 - 0.1), (tall ? -h * 0.2 : 0) + (p.crown ? h * 0.08 : 0), b * (p.crown ? 0.84 : 1), { crown: p.crown });
      g.save();
      if (tall) g.translate(0, h * 0.27);
      else g.translate((-s * (b + 0.1)) / 2, 0);
      (opts.note ?? beads)(g, tall ? w - 0.16 : w - b - 0.34, tall ? h * 0.36 : h, i, who, s, T);
      g.restore();
    });
  }
  // one bead for each game won, and a figure once there are too many to see at a glance
  function beads(g, w, h, i, who, s) {
    const n = wins[i],
      step = Math.min(0.36, w / 5);
    if (n > 5) return write(g, n, 0, 0, Math.min(h * 0.74, 0.7), who.ink);
    dots(g, 5, n, step, who, -s);
  }

  const cheer = confetti(['#DC143C', '#4169E1', '#FFD700', '#4CBB17', '#FF7F00', '#ffffff'], { width: WIDE, top: 8 });
  cheer.mesh.position.y = Y + 4;
  group.add(cheer.mesh);

  function press() {
    sfx.press();
    buzz(8);
    time.run(190, (k) => (button.cap.position.z = -0.1 * Math.sin(Math.PI * k)), () => (button.cap.position.z = 0));
  }
  const push = () => button.ready && (press(), opts.push());
  function begin() {
    time.clear();
    cheer.end();
    button.cap.position.z = 0;
    plaques.forEach((p, i) => p.crown && ((p.crown = false), draw(i)));
    opts.fresh();
    ctx.requestRender();
  }
  $('again').onclick = () => {
    if (!sat) return;
    if (opts.started?.() !== false && !T.over) first++; // whoever hasn't just started
    begin();
  };

  const T = {
    $, calm, time, china, metal, ptr, desk, button, H, face, draw, push, press, begin,
    wide: WIDE,
    front: Y - DEEP / 2,
    back: Y + DEEP / 2,
    over: false,
    get people() { return people; },
    get wins() { return wins; },
    get first() { return first; },
    get plaques() { return plaques; },
    get sat() { return sat; },
    // whose turn it is: their plaque stands up. A number, a list of them, or null for nobody
    turn(i) {
      const up = [i ?? []].flat();
      plaques.forEach((p) => (p.aim = up.includes(p.i) ? 0.13 : -0.05));
      ctx.requestRender();
    },
    // somebody (or several, when they tie) has won, or nobody has
    finish(i, words) {
      const who = [i ?? []].flat();
      T.over = true;
      first++;
      ctx.say(words);
      T.turn(who);
      if (!who.length) return sfx.keep();
      for (const k of who) (wins[k]++, (plaques[k].crown = true), draw(k));
      sfx.win();
      if (!calm()) cheer.burst(performance.now());
    },
    // no: a shake of the head
    refused(...what) {
      buzz([4, 30, 4]);
      sfx.none();
      ctx.refuse(...what);
    },
    // a pick under the finger among the console's things: { button } or { seat }
    pick(x, y, more = []) {
      return ptr.pick(x, y, [button, ...plaques.map((p) => p.g), slab, ...more])?.userData.pick;
    },
    // the console can go somewhere else when the screen is wide: under the board, or beside it
    move(x, y) {
      desk.position.set(x, y, 0);
      cheer.mesh.position.set(0, y + 4, 0);
    },
    corners: () => [-1, 1].flatMap((s) => [-1, 1].flatMap((t) => [0, H].map((z) => new V3(desk.position.x + (s * WIDE) / 2, desk.position.y + (t * DEEP) / 2, z)))),
    // what every game answers in the same way; the game adds the rest
    api(more) {
      let sliding = false; // a finger is on something of ours, so the view keeps still
      if (more.hands) {
        const h = more.hands;
        gestures(ctx, {
          slop: 7,
          grab: (e) => at(e.clientX, e.clientY, e),
          hover: (e) => (h.hover?.(e), !!at(e.clientX, e.clientY)),
          tap: (p, e) => (p.button ? push() : h.tap?.(p, e)),
          start: (p, e) => (sliding = !p.button && !!h.start && h.start(p, e) !== false),
          move: (p, e) => h.move?.(p, e),
          drop: (p, e, cancelled) => ((sliding = false), h.drop?.(p, e, cancelled)),
        });
        delete more.hands;
        var at = (x, y, e) => {
          const own = h.first?.(x, y, e);
          if (own) return own;
          const p = T.pick(x, y);
          if (p?.button) return button.ready ? p : null;
          return h.grab(x, y, e);
        };
      }
      ctx.on('keydown', (e) => {
        if ((e.key === ' ' || e.key === 'Enter') && button.ready) return e.preventDefault(), push();
        more.key?.(e);
      });
      const { tick: own, save, targets, choices, seated, bounds, ...rest } = more;
      return {
        ...rest,
        bounds: bounds ?? (() => { const b = new THREE.Box3(); for (const p of more.corners()) b.expandByPoint(p); b.min.z = 0; return b; }),
        seat(list) {
          const same = sat && list.map((p) => p.name).join() === people.map((p) => p.name).join();
          sat = true;
          if (!same) (people = list), (wins = list.map(() => 0)), (first = 0), build();
          seated?.(same);
          begin();
        },
        directTap: (x, y) => !!at(x, y),
        holds: () => sliding,
        tick(now) {
          let moving = time.tick(now);
          if (cheer.tick(now)) moving = true;
          for (const p of plaques) {
            const far = p.aim - p.z;
            if (Math.abs(far) > 0.002) (p.z += far * (calm() ? 1 : 0.28)), (moving = true);
            else p.z = p.aim;
            p.g.position.z = H + p.z;
          }
          if (T.glow(button, button.ready && !button.quiet, button.glow, now)) moving = true;
          if (own?.(now)) moving = true;
          return moving;
        },
        choices: () => (!sat ? [] : [...(button.ready ? [{ id: 'button', label: opts.label?.() ?? 'Play again', act: push }] : []), ...choices()]),
        save: () => ({ over: T.over, players: people.map((p) => p.name), wins: [...wins], first, button: button.ready ? kind : null, crown: plaques.map((p) => p.crown), up: plaques.filter((p) => p.aim > 0).map((p) => p.i), ...save() }),
        targets() {
          group.updateMatrixWorld(true);
          const on = (o) => new V3(o.position.x, 0, H + 0.2).add(desk.position);
          return { button: on(button), ...Object.fromEntries(plaques.map((p) => ['seat' + p.i, on(p.g)])), ...targets() };
        },
        leave() {
          if (ctx.canvas) ctx.canvas.style.cursor = '';
          more.leave?.();
        },
      };
    },
    // a green light swells for a moment when it comes on, then stays lit, so the room can rest
    glow(o, lit, m, now, full = 0.85) {
      lit = lit && ctx.focused;
      if (lit && !o.since) o.since = now;
      if (!lit) o.since = 0;
      const age = lit ? now - o.since : 0,
        want = lit ? full - (age < 2400 && !calm() ? 0.5 * Math.sin((age / 800) * Math.PI) ** 2 : 0) : 0;
      let moving = lit && age < 2400;
      if (Math.abs(m.material.opacity - want) > 0.004) (m.material.opacity = want), (moving = true);
      return moving;
    },
  };
  build();
  drawFace();
  return T;
}
// n dimples in a row, k of them filled, growing away from side s
export function dots(g, n, k, step, who, s = 1, fill = who.ink) {
  for (let i = 0; i < n; i++) {
    g.beginPath();
    g.arc(s * (i - (n - 1) / 2) * step, 0, step * 0.36, 0, 7);
    g.fillStyle = i < k ? fill : who.deep;
    g.globalAlpha = i < k ? 1 : 0.38;
    g.fill();
    if (i < k && fill !== who.ink) (g.globalAlpha = 1), (g.strokeStyle = '#fff'), (g.lineWidth = step * 0.09), g.stroke();
  }
  g.globalAlpha = 1;
}

// Many small things of one shape, drawn all at once. Each has its own place, turn, size and color; the game moves
// them and calls show().
export function flock(parent, geometry, material, most, { shadow = true } = {}) {
  const m = new THREE.InstancedMesh(geometry, material, most);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  m.frustumCulled = false;
  m.count = 0;
  const list = [],
    mat = new THREE.Matrix4(),
    size = new V3(),
    tint = new THREE.Color();
  parent.add(m);
  return {
    mesh: m,
    list,
    add(props = {}) {
      const o = { p: new V3(), q: new THREE.Quaternion(), s: 1, color: '#ffffff', ...props };
      list.push(o);
      return o;
    },
    drop(o) {
      const i = list.indexOf(o);
      if (i >= 0) list.splice(i, 1);
    },
    clear: () => (list.length = 0),
    show() {
      const seen = list.filter((o) => o.s > 0.001);
      m.count = seen.length;
      seen.forEach((o, i) => {
        m.setMatrixAt(i, mat.compose(o.p, o.q, size.setScalar(o.s)));
        m.setColorAt(i, tint.set(o.color));
      });
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    },
  };
}
