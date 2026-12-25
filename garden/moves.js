// How hands move the view, everywhere: the room, Focus, every tool, the chess yard. One set of moves, so
// what you learn in one place works in all of them (Will, Dec 24: "the same physics universe").
//
//                 touchscreen            touchpad               mouse
//   slide         one finger             click and drag         left drag
//   turn, tilt    two fingers together   two-finger swipe       right drag (or Shift/Ctrl + left drag)
//   zoom          pinch                  pinch                  wheel
//   slide, over   keep moving a pinch,   Shift + swipe          middle drag
//   a big tool    or three fingers
//
// This file knows hands, not cameras. It turns pointers and wheels into five plain requests:
//   start(kind, x, y)          a move begins at a point on the screen: 'slide', 'look' or 'hold'
//   slide(x, y)                the floor that was under the finger goes to (x, y)
//   look(right, down)          turn and tilt what is seen, in radians, as if pushing it right or down
//   hold(grow, twist, x, y)    what was under the fingers goes to (x, y), `grow` times as big, turned clockwise by `twist`
//   end(kind, released)        the move is over; `released` is false if it was taken away or became another move
// A pair of fingers is judged by what it is doing now, not by how it began: a swipe can become a pinch and
// a clumsy start can become a tilt, without lifting.

// Every speed is here. Change a number and it changes everywhere.
export const SPEED = {
  touch: 0.34, // degrees turned or tilted for each pixel two fingers move together
  swipe: 0.16, // the same for each pixel of a touchpad swipe; below 0 flips its direction
  drag: 0.3, // the same for each pixel of a right-button drag
  pinch: 0.5, // touch: at 1 a thing grows exactly as the fingers spread; less is calmer (Will, Dec 24: zoom was too quick)
  padPinch: 0.004, // touchpad: how much closer for each step a pinch reports
  notch: 0.04, // mouse wheel: how much closer for each notch
};
// What one finger does, and what two fingers sliding together do: 'slide' or 'look'.
export const HANDS = { one: 'slide', two: 'look' };

const RAD = Math.PI / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (v, lo, hi) => {
  const k = clamp((v - lo) / (hi - lo), 0, 1);
  return k * k * (3 - 2 * k);
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const NONE = { dx: 0, dy: 0, log: 0, turn: 0 };

// No finger crosses half a phone in one frame. A board that mixes up two fingers can say so.
const leapt = (far, ms) => far > 260 && ms < 50;
// What two fingers did between two moments, in pixels: moved together (dx, dy), and against each other,
// by spreading or by twisting.
function between(from, to) {
  const dx = (to.ax + to.bx - from.ax - from.bx) / 2,
    dy = (to.ay + to.by - from.ay - from.by) / 2;
  const turn = wrap(to.angle - from.angle);
  const spread = Math.abs(to.spread - from.spread) / 2,
    twist = (Math.abs(turn) * (to.spread + from.spread)) / 4;
  return { dx, dy, turn, together: Math.hypot(dx, dy), apart: Math.hypot(spread, twist), spread, twist };
}

// A swipe meant to go straight up shouldn't wander sideways, and the other way round. Well off either
// axis, both count in full.
function rails() {
  let ex = 0,
    ey = 0;
  return (dx, dy) => {
    ex = ex * 0.8 + Math.abs(dx);
    ey = ey * 0.8 + Math.abs(dy);
    const both = smooth(Math.min(ex, ey) / Math.max(ex, ey, 1e-6), 0.18, 0.5);
    return ex > ey ? [dx, dy * both] : [dx * both, dy];
  };
}

// A mouse wheel moves in whole notches, straight up or down. A touchpad sends many small uneven steps.
// Browsers don't say which it is, so this is a careful guess, made at the start of each swipe.
export function isNotch({ deltaMode, deltaX, deltaY, wheelDeltaY }) {
  if (deltaMode) return true; // lines, not pixels: a mouse in Firefox
  if (deltaX || !deltaY) return false;
  const whole = Math.abs(deltaY) / 4.000244140625; // one Mac wheel step
  if (Math.abs(whole - Math.round(whole)) < 1e-6) return true;
  return Math.abs(deltaY) >= 30 && !!wheelDeltaY && wheelDeltaY % 120 === 0;
}

export function createMoves(on, { hands = HANDS, speed = SPEED, now = () => performance.now(), calm = () => false } = {}) {
  const down = new Map(); // finger or mouse → where it is now
  let mode = null; // the move under way: 'slide', 'look', 'hold', or null while it isn't clear yet
  let one = null; // a single finger or the mouse: { id, kind, last }
  let pair = null;
  let three = null;

  function begin(kind, x, y) {
    if (mode) on.end(mode, false);
    mode = kind;
    on.start(kind, x, y);
  }
  function finish(released) {
    if (mode) on.end(mode, released);
    mode = null;
  }

  // ── One finger, or the mouse ──
  function stepOne() {
    const p = down.get(one.id),
      { last, kind } = one;
    if (p.x === last.x && p.y === last.y) return;
    if (one.idle) {
      // Two fingers never lift together. The one left behind waits for a clear new drag of its own.
      if (Math.hypot(p.x - last.x, p.y - last.y) < 30) return;
      one.idle = false;
    }
    if (mode !== kind) {
      if (one.touch && Math.hypot(p.x - last.x, p.y - last.y) < 4) return; // a finger that trembles is still resting
      begin(kind, p.x, p.y); // from here on, so nothing jumps
    } else if (one.touch && leapt(Math.hypot(p.x - last.x, p.y - last.y), now() - last.t)) begin(kind, p.x, p.y);
    else {
      if (kind === 'slide') on.slide(p.x, p.y);
      else if (kind === 'hold') on.hold(1, 0, p.x, p.y);
      else {
        const rate = (one.touch ? speed.touch : speed.drag) * RAD;
        const [dx, dy] = one.rail(p.x - last.x, p.y - last.y);
        on.look(dx * rate, dy * rate);
      }
    }
    one.last = { ...p, t: now() };
  }
  const alone = (id, kind, touch, idle) => {
    one = { id, kind, touch, idle, last: { ...down.get(id), t: now() }, rail: rails() };
  };

  // ── Two fingers ──
  function sample() {
    const a = down.get(pair.a),
      b = down.get(pair.b);
    return {
      t: now(),
      ax: a.x, ay: a.y, bx: b.x, by: b.y,
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      spread: Math.max(24, Math.hypot(b.x - a.x, b.y - a.y)),
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    };
  }
  // Start judging afresh from here.
  function watch(s) {
    Object.assign(pair, { last: s, from: s, trail: [s], stirred: null });
  }
  function takePair(a, b) {
    pair = { a, b };
    watch(sample());
  }
  // The first few pixels. Moving together is a tilt or a turn, against each other a pinch or a twist. One
  // finger often sets off before the other, which looks like both, so it gets a tenth of a second.
  function first(s) {
    const { from } = pair,
      m = between(from, s),
      most = Math.max(m.together, m.apart);
    if (most < 4) {
      if (s.t - from.t > 600) watch(s); // only trembling
      return null;
    }
    pair.stirred ??= s.t;
    const alone = Math.min(Math.hypot(s.ax - from.ax, s.ay - from.ay), Math.hypot(s.bx - from.bx, s.by - from.by)) < 4;
    if (alone && s.t - pair.stirred < 100) return null;
    if (most < 7) return null;
    if (m.together > 1.8 * m.apart) return 'look';
    if (m.apart > 0.8 * m.together) return 'hold';
    return most < 24 ? null : m.together > m.apart ? 'look' : 'hold';
  }
  // Having started as one, has it plainly become the other? Judged since it started, and over the last moment.
  function turnedInto(kind, all, m) {
    // Fingers don't stop together either: for a moment that looks like a pinch, so the last moment alone has to be clearer.
    if (kind === 'hold') return (all.apart >= 12 && all.apart > 0.8 * all.together) || (m.apart >= 14 && m.apart > 1.4 * m.together);
    if (pair.grown || pair.turned) return false; // once a real pinch or twist, one until the fingers rest
    return [all, m].some((c) => c.together >= 12 && c.together > 2 * c.apart);
  }
  function decide(kind, s, m, before) {
    if (kind === 'look' && hands.two !== 'look') kind = 'hold';
    Object.assign(pair, { kind, from: s, rail: rails(), grow: 0, turn: 0, grown: false, turned: false });
    // Zooming and twisting wait for each other: a pinch shouldn't swivel, nor a twist swell.
    pair.zoom = m.spread > m.twist * 0.7;
    pair.twist = m.twist > m.spread * 0.9;
    // What the fingers did while it wasn't clear yet is made up over the next few frames, not in one jump.
    pair.owed = kind === 'look' ? { dx: m.dx, dy: m.dy, log: 0 } : { dx: 0, dy: 0, log: pair.zoom ? Math.log(s.spread / before.spread) : 0 };
    begin(kind, s.x, s.y);
  }
  function stepPair() {
    const s = sample(),
      { last, trail } = pair;
    if (s.ax === last.ax && s.ay === last.ay && s.bx === last.bx && s.by === last.by) {
      if (mode) apply(NONE, s);
      // Resting. Whatever comes next is a new move.
      if (mode && s.t - last.t > 260) {
        finish(false);
        watch(s);
      }
      return;
    }
    const d = between(last, s);
    if (leapt(d.together, s.t - last.t) || Math.abs(d.turn) > 2) {
      // The screen has mixed up its fingers. Take hold again rather than throw the room.
      finish(false);
      return watch(s);
    }
    pair.last = s;
    trail.push(s);
    while (trail.length > 2 && s.t - trail[1].t > 140) trail.shift();
    if (!mode) {
      const kind = first(s);
      if (kind) decide(kind, s, between(pair.from, s), pair.from);
      return;
    }
    const all = between(pair.from, s),
      m = between(trail[0], s);
    if (pair.kind === 'look') {
      if (turnedInto('hold', all, m)) return decide('hold', s, ...(all.apart > m.apart ? [all, pair.from] : [m, trail[0]]));
      return apply(d, s);
    }
    if (hands.two === 'look' && turnedInto('look', all, m)) return decide('look', s, m, s);
    if (!pair.zoom && Math.abs(Math.log(s.spread / pair.from.spread)) > 0.14) pair.zoom = true;
    if (!pair.twist && Math.abs(all.turn) > 0.24 && all.twist > 18) pair.twist = true;
    apply({ ...d, log: pair.zoom ? Math.log(s.spread / last.spread) : 0, turn: pair.twist ? d.turn : 0 }, s);
  }
  function apply({ dx, dy, log = 0, turn }, s, share = 0.3) {
    const { owed } = pair;
    for (const k in owed) if (Math.abs(owed[k]) < 0.002) owed[k] = 0;
    const [ox, oy, more] = [owed.dx * share, owed.dy * share, owed.log * share];
    owed.dx -= ox;
    owed.dy -= oy;
    owed.log -= more;
    if (pair.kind === 'look') {
      const [x, y] = pair.rail(dx + ox, dy + oy);
      if (x || y) on.look(x * speed.touch * RAD, y * speed.touch * RAD);
      return;
    }
    pair.grown ||= Math.abs((pair.grow += log + more)) > 0.12;
    pair.turned ||= Math.abs((pair.turn += turn)) > 0.2;
    on.hold(Math.exp((log + more) * speed.pinch), turn, s.x, s.y);
  }

  // ── Three fingers ── slide anything, wherever they are.
  const middle = () => {
    const all = [...down.values()].slice(0, 3);
    return { x: all.reduce((s, p) => s + p.x, 0) / all.length, y: all.reduce((s, p) => s + p.y, 0) / all.length };
  };
  function stepThree() {
    const c = middle(),
      far = Math.hypot(c.x - three.x, c.y - three.y);
    if (mode ? !far : far < 6) return;
    if (!mode || leapt(far, now() - three.t)) begin('hold', c.x, c.y);
    else on.hold(1, 0, c.x, c.y);
    three = { ...c, t: now() };
  }
  function regroup(idle) {
    const ids = [...down.keys()];
    one = pair = three = null;
    if (ids.length === 1) alone(ids[0], hands.one, true, idle);
    else if (ids.length === 2) takePair(...ids);
    else if (ids.length) three = { ...middle(), t: now() };
  }
  function step() {
    if (one) stepOne();
    else if (pair) stepPair();
    else if (three) stepThree();
  }

  // ── The wheel, and a touchpad's two fingers ──
  let roll = null; // the swipe or the run of notches under way
  let due = null; // notches still to come: { log, x, y, t }
  const PAUSE = 220;
  function endRoll() {
    if (roll?.kind && mode === roll.kind && !down.size) finish(true);
    roll = null;
  }
  function rollTo(kind, x, y) {
    if (roll.kind === kind && mode === kind) return;
    roll.kind = kind;
    begin(kind, x, y);
  }
  // Zoom about the pointer. If it has moved on since the last step, what is under it now is held instead.
  function zoomAt(log, x, y) {
    if (roll.zoom?.x !== x || roll.zoom.y !== y) roll.kind = null;
    roll.zoom = { x, y };
    rollTo('hold', x, y);
    on.hold(Math.exp(log), 0, x, y);
  }
  // Touchpads keep sending a fading swipe after the fingers have lifted. A few steps of it ease the view
  // out; the rest would be the room drifting by itself. A hard flick is held back too.
  function fading(size) {
    const was = roll.size ?? 0;
    roll.size = size;
    if (size < was * 0.995) roll.fall = (roll.fall ?? 0) + 1;
    else if (size > was * 1.25 && size - was > 1) roll.fall = 0;
    else if (size > was * 1.02) roll.fall = Math.max(0, (roll.fall ?? 0) - 2); // a finger moving slowly wavers; a fading swipe only fades
    return (1 - clamp(((roll.fall ?? 0) - 2) / 5, 0, 1)) * (size > 1 ? (45 * Math.tanh(size / 45)) / size : 1);
  }

  return {
    // Fingers or the mouse on something that moves the view. Say `kind` to choose the move yourself.
    down(e, kind) {
      step();
      endRoll();
      due = null;
      const touch = e.pointerType === 'touch';
      if (!touch && down.size) return; // one mouse button at a time
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touch) {
        finish(false);
        return regroup(false);
      }
      const other = hands.one === 'slide' ? 'look' : 'slide';
      const swap = e.shiftKey || e.ctrlKey || e.metaKey;
      alone(e.pointerId, kind ?? (e.button === 1 ? 'hold' : (e.button === 2) !== swap ? other : hands.one), false, false);
    },
    move(e) {
      const p = down.get(e.pointerId);
      if (!p) return false;
      p.x = e.clientX;
      p.y = e.clientY;
      return true;
    },
    up(e) {
      if (!down.has(e.pointerId)) return false;
      step(); // the last few pixels
      if (pair && mode) apply(NONE, pair.last, 1);
      down.delete(e.pointerId);
      finish(e.type === 'pointerup' && !down.size);
      regroup(true);
      return true;
    },
    // Let go of everything, at once and without a glide.
    drop() {
      finish(false);
      down.clear();
      one = pair = three = roll = due = null;
    },
    wheel(e) {
      if (down.size) return; // a hand already on the screen has the view
      const t = now(),
        { clientX: x, clientY: y } = e;
      if (roll && t - roll.t > PAUSE) endRoll();
      roll ??= {};
      roll.t = t;
      if (roll.dead) return;
      // Some mice send a notch as a run of equal steps. A finger's swipe never starts that evenly.
      roll.even = !e.deltaX && e.deltaY === roll.step && Math.abs(e.deltaY) >= 8 ? (roll.even ?? 0) + 1 : 0;
      roll.step = e.deltaY;
      roll.count = (roll.count ?? 0) + 1;
      if (roll.even === 2 && roll.count === 3) [roll.fine, roll.pad] = [true, false];
      const notch = roll.fine || isNotch(e);
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
      const dx = e.deltaX * unit,
        dy = e.deltaY * unit;
      // A pinch on a touchpad arrives as a wheel with Ctrl held.
      if (e.ctrlKey && !notch) {
        due = null;
        return zoomAt(-clamp(dy, -40, 40) * speed.padPinch, x, y);
      }
      if (notch ? roll.pad === undefined : roll.pad !== true) roll.pad = !notch; // small uneven steps settle it
      if (!roll.pad) {
        // Mac wheels speed up by themselves; one step is never more than two notches.
        const log = -Math.sign(dy) * clamp(Math.abs(dy) / 100, roll.fine ? 0 : 0.25, 2) * speed.notch;
        if (calm()) return zoomAt(log, x, y);
        due = { log: (due?.log ?? 0) + log, x, y, t };
        return;
      }
      const ease = fading(Math.hypot(dx, dy)),
        mx = -dx * ease,
        my = -dy * ease;
      if (!ease) return;
      if (e.shiftKey || hands.two === 'slide') {
        if (roll.kind !== 'hold' || roll.zoom) Object.assign(roll, { kind: null, zoom: null, x, y });
        rollTo('hold', x, y);
        roll.x += mx;
        roll.y += my;
        return on.hold(1, 0, roll.x, roll.y);
      }
      if (roll.kind !== 'look') roll.rail = rails();
      rollTo('look', x, y);
      const [ax, ay] = roll.rail(mx, my);
      on.look(ax * speed.swipe * RAD, ay * speed.swipe * RAD);
    },
    // Safari reports a touchpad pinch as a gesture of its own.
    gesture(e) {
      if (down.size) return;
      const { clientX: x, clientY: y, scale = 1, rotation = 0 } = e;
      if (e.type === 'gesturestart') {
        endRoll();
        roll = { t: now(), kind: 'hold', scale, rotation };
        return begin('hold', x, y);
      }
      if (roll?.scale === undefined) return;
      roll.t = now();
      const twist = Math.abs(rotation) > 12 ? rotation - roll.rotation : 0;
      on.hold((scale / roll.scale) ** 0.7, twist * RAD, x, y);
      Object.assign(roll, { scale, rotation });
      if (e.type === 'gestureend') endRoll();
    },
    // The view has been sent somewhere: what is left of a swipe must not pull it back.
    hush() {
      due = null;
      if (roll) roll.dead = true;
      if (!down.size) finish(false);
    },
    // Once a frame. Fingers are read here, all together: a browser reports them one at a time, and half a
    // pair looks like a pinch.
    tick(t = now()) {
      step();
      if (due) {
        const dt = clamp(t - due.t, 0, 50);
        due.t = t;
        let log = due.log * (1 - Math.exp(-dt / 55));
        if (Math.abs(due.log - log) < 0.002) log = due.log;
        due.log -= log;
        const { x, y } = due;
        if (!due.log) due = null;
        roll ??= { t };
        zoomAt(log, x, y);
      }
      if (roll && !due && now() - roll.t > PAUSE) endRoll();
    },
    get fingers() {
      return down.size;
    },
    get mode() {
      return mode;
    },
  };
}
