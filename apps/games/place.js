// The Games place: the Garden's own room with games standing on its floor. No docks and no menu. Tap a game to
// lean in, Done to stand back up in the same spot. Hands move the view exactly as they do in the Garden,
// because it is the Garden's room and the Garden's moves (garden/room.js, garden/moves.js).
import * as THREE from 'three';
import { createRoom, floor, STANDING } from '../../garden/room.js';
import { YAW } from '../../garden/architecture.js';
import { fit, focusLayout, restorePose, takePose } from '../../garden/focus.js';
import { roster } from './roster.js';
import { SEATS, badgeSVG, party, partyName } from './players.js';
import { sound, sfx, wake } from './sound.js';

const V3 = THREE.Vector3,
  $ = (s) => document.querySelector(s);
const canvas = $('canvas'),
  frame = $('#focus'),
  doneButton = $('#focusDone'),
  sitting = $('#sitting'),
  live = $('#live');
let room;
try {
  room = createRoom(canvas);
} catch (err) {
  $('#notice').textContent = 'The games need WebGL 2.';
  throw err;
}
const { camera, controls, scene } = room;
const reduced = matchMedia('(prefers-reduced-motion:reduce)');
const wide = () => innerWidth / innerHeight >= 1.15;
const styles = new CSSStyleSheet();
let dirty = true,
  changed = true, // more than the camera moved: shadows have to be drawn again
  mine = false, // the view is the viewer's own, not the one we stood them in
  playing = null; // { game, pose, lit, size, fit, held }
const invalidate = () => (dirty = changed = true);
const sizes = new ResizeObserver(invalidate);
canvas.addEventListener('webglcontextrestored', invalidate);
controls.addEventListener('change', () => (dirty = true));
controls.addEventListener('start', () => {
  if (playing) playing.held = true;
  else mine = true;
});

// ── THE GAMES ON THE FLOOR ──
const games = [];
const ndc = (x, y) => new THREE.Vector2((x * 2) / innerWidth - 1, 1 - (y * 2) / innerHeight);
function ray(x, y) {
  const c = new THREE.Raycaster();
  c.setFromCamera(ndc(x, y), camera);
  return c.ray;
}
const screen = (p) => ({ x: ((p.x + 1) * innerWidth) / 2, y: ((1 - p.y) * innerHeight) / 2, behind: p.z > 1 || p.z < -1 });

function controlsFor(g, markup, css) {
  const host = (g.host = document.createElement('div'));
  host.dataset.tool = g.id;
  host.hidden = true;
  const ui = host.attachShadow({ mode: 'open' });
  ui.adoptedStyleSheets = [styles];
  ui.innerHTML = `<style>${css}</style>${markup}`;
  g.accessory = Object.assign(document.createElement('div'), { className: 'accessory' });
  g.under = Object.assign(document.createElement('div'), { className: 'under' });
  g.accessory.append(ui.querySelector('.strip'));
  ui.append(g.accessory, g.under);
  if (g.seats?.length > 1) seatButton(g, ui);
  for (const el of [g.accessory, g.under]) sizes.observe(el);
  for (const type of ['click', 'input', 'change']) ui.addEventListener(type, () => (wake(), (g.changed = true), invalidate()));
  document.body.append(host);
  return ui;
}

async function stand(row) {
  const group = new THREE.Group(),
    root = new THREE.Group();
  root.add(group);
  root.name = row.name;
  root.rotation.z = YAW;
  const g = { ...row, group, root, events: {}, changed: true, seat: null };
  const ctx = (g.ctx = {
    group,
    canvas,
    camera,
    MAX_ANISO: room.aniso,
    reduced: () => reduced.matches,
    say: (text) => (live.textContent = text),
    on: (type, fn) => (g.events[type] ??= []).push(fn),
    controls: (markup, css = '') => controlsFor(g, markup, css),
    requestRender: () => ((g.changed = true), invalidate()),
    syncBounds: invalidate,
    refuse,
    frame() {},
    get framing() {
      return !!controls.flight;
    },
    // leaning in on this one
    get focused() {
      return playing?.game === g;
    },
    project: (p) => p.clone().applyMatrix4(group.matrixWorld).project(camera),
    screen: (p) => screen(ctx.project(p)),
    unitsPerPixel(point) {
      const depth = -point.clone().applyMatrix4(group.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
      return (2 * Math.max(camera.near, depth)) / (innerHeight * camera.projectionMatrix.elements[5]);
    },
    localRay(caster, at) {
      caster.setFromCamera(at, camera);
      caster.ray.applyMatrix4(group.matrixWorld.clone().invert());
    },
    hits(caster, objects, recursive = false) {
      const r = new THREE.Raycaster();
      r.ray.copy(caster.ray).applyMatrix4(group.matrixWorld);
      return r.intersectObjects(objects, recursive);
    },
  });
  const { mount } = await row.load();
  g.api = mount(ctx);
  g.fire = (type, e) => g.events[type]?.forEach((fn) => fn(e));
  group.position.z = -g.api.bounds().min.z;
  scene.add(root);
  games.push(g);
  games.sort((a, b) => roster.findIndex((r) => r.id === a.id) - roster.findIndex((r) => r.id === b.id));
  return g;
}

// Rows on the floor, as many side by side as the screen has room for: what stands tall at the back, what lies low in
// front of it. They turn to face whoever has just come in.
function arrange() {
  for (const g of games) g.api.arrange?.(playing?.game === g && wide() ? 'wide' : 'tall');
  if (playing) return; // each one is put back in its place before anybody sees the room again
  if (!games.length) return;
  // however many side by side lets whoever comes in stand closest
  let best = null;
  for (let most = 14; most <= 62; most += 6) {
    setOut(most);
    const far = wholeRoom().distance;
    if (!best || far < best.far - 0.5) best = { most, far };
  }
  setOut(best.most);
}
function setOut(most) {
  const gap = 2.4;
  const size = new Map(games.map((g) => [g, g.api.bounds().getSize(new V3())]));
  const rows = [[]];
  let w = 0;
  for (const g of [...games].sort((a, b) => size.get(b).z - size.get(a).z)) {
    const own = size.get(g).x;
    if (rows[0].length && w + gap + own > most) rows.unshift([]), (w = 0);
    w += (rows[0].length ? gap : 0) + own;
    rows[0].push(g);
  }
  rows.forEach((row) => row.sort((a, b) => games.indexOf(a) - games.indexOf(b)));
  let y = 0;
  for (const row of rows) {
    const boxes = row.map((g) => g.api.bounds()),
      across = boxes.reduce((s, b) => s + b.max.x - b.min.x, 0) + gap * (row.length - 1),
      deep = Math.max(...boxes.map((b) => b.max.y - b.min.y));
    let x = -across / 2;
    row.forEach((g, i) => {
      const b = boxes[i];
      const at = new V3(x - b.min.x, y - b.min.y, 0).applyAxisAngle(new V3(0, 0, 1), YAW);
      g.root.position.set(at.x, at.y, floor);
      x += b.max.x - b.min.x + gap;
    });
    y += deep + Math.max(gap, Math.max(...boxes.map((b) => b.max.z)) * 0.7);
  }
  for (const g of games) g.root.updateMatrixWorld(true);
}
const pointsOf = (g) => {
  g.root.updateMatrixWorld(true);
  const own = g.api.corners?.();
  if (own) return own.map((p) => p.clone().applyMatrix4(g.group.matrixWorld));
  const { min, max } = g.api.bounds();
  return [...Array(8).keys()].map((i) => new V3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(g.group.matrixWorld));
};
function wholeRoom() {
  const side = Math.max(14, innerWidth * 0.05),
    top = Math.max(56, innerHeight * 0.16);
  return fit(camera, games.flatMap(pointsOf), YAW, STANDING, { left: side, right: innerWidth - side, top, bottom: innerHeight - Math.max(44, innerHeight * 0.09) }, { rest: 0.5 });
}
function standBack(immediate = false) {
  if (!games.length) return;
  mine = false;
  const v = wholeRoom();
  controls.frame(v.target, YAW, STANDING, v.distance, immediate || reduced.matches);
  if (immediate) controls.advance(performance.now());
  room.faceLight(YAW);
  invalidate();
}
function leanIn(g) {
  const area = focusLayout(g, frame),
    view = g.api.view?.() ?? { el: g.api.focusElevation ?? 0.7, az: 0 };
  const v = fit(camera, pointsOf(g), YAW + (view.az ?? 0), view.el, area, { least: controls.minDistance });
  controls.settle();
  controls.target.copy(v.target);
  camera.position.copy(v.target).addScaledVector(v.eye, v.distance);
  controls.update();
  Object.assign(playing, { fit: false, held: false, area });
}

// ── IN AND OUT ── the old view fades over the new one, as in the Garden's Focus
let changing = false;
function changeView(change) {
  if (reduced.matches || !document.startViewTransition) return change(), invalidate();
  changing = true;
  document.startViewTransition(() => {
    changing = false;
    change();
    changed = true;
    draw();
  });
}
function enter(g) {
  if (playing || changing) return;
  if (g.door) return void (location.href = g.door);
  wake();
  controls.settle();
  const pose = takePose(camera, controls);
  changeView(() => {
    playing = { game: g, pose, lit: room.lit, size: innerWidth + 'x' + innerHeight };
    controls.facing = true;
    document.body.dataset.focus = g.id;
    frame.hidden = false;
    if (g.host) (g.host.hidden = false), g.host.setAttribute('active', ''), g.host.setAttribute('focused', '');
    for (const o of games) o.root.visible = o === g;
    arrange();
    leanIn(g);
    canvas.setAttribute('aria-label', g.name + '. Press Escape to go back to the games.');
    canvas.focus({ preventScroll: true });
    drawChoices();
    if (g.seats && !g.seat) g.seats.length > 1 ? askSeats(g) : sit(g, g.seats[0]);
    g.fire('enter');
  });
}
function leave() {
  if (!playing || changing) return;
  if (!sitting.hidden) closeSeats();
  const { game: g, pose, lit, size } = playing;
  g.api.leave?.();
  g.fire('leave');
  changeView(() => {
    playing = null;
    controls.facing = false;
    delete document.body.dataset.focus;
    frame.hidden = true;
    if (g.host) (g.host.hidden = true), g.host.removeAttribute('active'), g.host.removeAttribute('focused');
    for (const o of games) o.root.visible = true;
    arrange();
    restorePose(camera, controls, pose);
    room.faceLight(lit);
    if (size !== innerWidth + 'x' + innerHeight) standBack(true);
    canvas.setAttribute('aria-label', roomLabel);
    drawChoices();
  });
}
const roomLabel = canvas.getAttribute('aria-label');
doneButton.addEventListener('click', leave);
$('#stepBack').addEventListener('click', () => standBack());

// ── WHO IS PLAYING ── pictures of the players, one tap to sit down
function seatButton(g, ui) {
  const b = (g.seatButton = document.createElement('button'));
  b.type = 'button';
  b.id = 'seats';
  b.className = 'seats';
  b.title = 'Who is playing';
  b.setAttribute('aria-label', b.title);
  b.onclick = () => (sitting.hidden ? askSeats(g) : closeSeats());
  ui.querySelector('.strip').prepend(b);
}
function askSeats(g) {
  sitting.innerHTML = '';
  for (const key of g.seats) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.seats = key;
    b.setAttribute('aria-label', partyName(key));
    b.setAttribute('aria-pressed', String(g.seat === key));
    b.innerHTML = party(key).map(badgeSVG).join('');
    b.onclick = () => {
      wake();
      sfx.pick();
      closeSeats();
      sit(g, key);
    };
    sitting.append(b);
  }
  sitting.hidden = false;
  document.body.toggleAttribute('data-sitting', true);
  sitting.querySelector('[aria-pressed=true], button')?.focus({ preventScroll: true });
}
function closeSeats() {
  sitting.hidden = true;
  document.body.removeAttribute('data-sitting');
  if (playing) canvas.focus({ preventScroll: true });
}
function sit(g, key) {
  g.seat = key;
  if (g.seatButton) {
    g.seatButton.innerHTML = party(key).map(badgeSVG).join('');
    g.seatButton.setAttribute('aria-label', 'Playing: ' + partyName(key) + '. Change who is playing');
  }
  g.api.seat(party(key));
  if (playing?.game === g) playing.fit = true; // a fresh start is seen whole, wherever the view had been slid to
  g.changed = true;
  invalidate();
}
sitting.addEventListener('pointerdown', (e) => {
  // beside the cards: the game underneath, if there is one going
  if (e.target === sitting && playing?.game.seat) closeSeats();
});

// ── WITHOUT A POINTER ── everything that can be tapped is also a real button, out of sight, for the Tab key
// and for a screen reader. The game says which ones there are now: [{ id, label, act, at }].
const choices = $('#choices');
let shown = '';
function drawChoices() {
  const list = playing
    ? (playing.game.api.choices?.() ?? [])
    : games.map((g) => ({ id: g.id, label: g.name, act: () => enter(g) }));
  const now = JSON.stringify(list.map((c) => [c.id, c.label]));
  if (now === shown) return;
  shown = now;
  const had = document.activeElement?.dataset?.choice;
  choices.replaceChildren(
    ...list.map((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.choice = c.id;
      b.textContent = c.label;
      b.onclick = () => {
        wake();
        const again = (playing ? playing.game.api.choices?.() : null)?.find((o) => o.id === c.id) ?? (playing ? null : c);
        again?.act();
        invalidate();
      };
      b.onfocus = () => playing?.game.api.point?.(c.id);
      b.onblur = () => playing?.game.api.point?.(null);
      return b;
    }),
  );
  if (had) choices.querySelector(`[data-choice="${had}"]`)?.focus({ preventScroll: true });
}

// ── "NO" ── a refused thing shakes its head where it is, as in the Garden
const refusals = [];
function refuse(...objects) {
  for (const object of objects) if (object?.isObject3D) refusals.push({ object, begin: performance.now() });
  invalidate();
}
function nudge(now) {
  const right = new V3().setFromMatrixColumn(camera.matrixWorld, 0),
    rest = [];
  for (let i = refusals.length - 1; i >= 0; i--) {
    const { object, begin } = refusals[i],
      k = (now - begin) / 420;
    if (k >= 1 || !object.parent) {
      refusals.splice(i, 1);
      invalidate();
      continue;
    }
    const world = object.getWorldPosition(new V3());
    const depth = Math.max(camera.near, -world.clone().applyMatrix4(camera.matrixWorldInverse).z);
    const pixel = (2 * depth) / (innerHeight * camera.projectionMatrix.elements[5]);
    const swing = reduced.matches ? Math.sin(Math.PI * k) * 0.8 : Math.sin(k * Math.PI * 5) * (1 - k * 0.6);
    rest.push([object, object.position.clone()]);
    object.position.copy(object.parent.worldToLocal(world.addScaledVector(right, swing * 8 * pixel)));
  }
  return () => rest.forEach(([o, p]) => (o.position.copy(p), o.updateMatrixWorld()));
}

// ── HANDS ── one finger on a piece belongs to the piece; anywhere else, and with two fingers, to the view
controls.surface = (x, y) => {
  const r = ray(x, y);
  let best = null,
    least = Infinity;
  for (const g of games) {
    if (!g.root.visible) continue;
    const local = r.clone().applyMatrix4(g.group.matrixWorld.clone().invert()),
      box = g.api.bounds();
    if (box.containsPoint(local.origin)) continue;
    const p = local.intersectBox(box, new V3())?.applyMatrix4(g.group.matrixWorld);
    const d = p ? p.distanceTo(r.origin) : Infinity;
    if (d < least) [best, least] = [p, d];
  }
  return best;
};
controls.subject = (x, y) => {
  let best = controls.surface(x, y),
    least = Infinity;
  if (best) return best;
  for (const g of games) {
    if (!g.root.visible) continue;
    const c = g.api.bounds().getCenter(new V3()).applyMatrix4(g.group.matrixWorld),
      p = screen(c.clone().project(camera));
    if (p.behind) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < least) [best, least] = [c, d];
  }
  return best;
};
function gameAt(x, y) {
  const c = new THREE.Raycaster();
  c.setFromCamera(ndc(x, y), camera);
  let best = null,
    least = Infinity;
  for (const g of games) {
    const local = c.ray.clone().applyMatrix4(g.group.matrixWorld.clone().invert());
    if (!local.intersectsBox(g.api.bounds())) continue;
    const [hit] = c.intersectObject(g.group, true).filter((h) => h.object.visible);
    if (hit && hit.distance < least) [best, least] = [g, hit.distance];
  }
  return best;
}
// Is a press here for the game? Its own answer, or for a Garden tool the Garden's: anywhere in the tool's box.
const takes = ({ api, group }, x, y) => (api.holds ? api.directTap(x, y) : ray(x, y).applyMatrix4(group.matrixWorld.clone().invert()).intersectsBox(api.bounds()));
let hand = null; // one finger or the mouse on a piece: { id, first, game, travel, since }
let tap = null; // a press in the room that may turn out to be a tap on a game
const view = new Set(); // pointers that are moving the view
const stop = (e) => (e.preventDefault(), e.stopImmediatePropagation());

canvas.addEventListener(
  'pointerdown',
  (e) => {
    wake();
    if (changing || !sitting.hidden) {
      if (!sitting.hidden && playing?.game.seat) closeSeats();
      return stop(e);
    }
    canvas.focus({ preventScroll: true });
    const second = e.pointerType === 'touch' && (hand?.first.pointerType === 'touch' || view.size);
    if (hand && second && (performance.now() - hand.since < 350 ? hand.travel < 24 : hand.travel < 8)) {
      // two fingers, even on a piece, are for the view: the piece is let go as it was
      hand.game.fire('pointercancel', hand.last);
      view.add(hand.id);
      controls.take(hand.last);
      hand = null;
      view.add(e.pointerId);
      return; // the room's own listener takes this finger
    }
    if (hand) return stop(e);
    const plain = e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey;
    if (plain && !view.size) {
      if (playing) {
        if (takes(playing.game, e.clientX, e.clientY)) {
          controls.settle();
          hand = { id: e.pointerId, first: e, last: e, game: playing.game, travel: 0, since: performance.now() };
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch {}
          playing.game.fire('pointerdown', e);
          return stop(e);
        }
      } else tap = { id: e.pointerId, x: e.clientX, y: e.clientY, game: gameAt(e.clientX, e.clientY) };
    } else tap = null;
    view.add(e.pointerId);
  },
  true,
);
canvas.addEventListener(
  'pointermove',
  (e) => {
    if (hand) {
      if (e.pointerId === hand.id) {
        hand.travel = Math.max(hand.travel, Math.hypot(e.clientX - hand.first.clientX, e.clientY - hand.first.clientY));
        hand.last = e;
        const { game } = hand;
        game.fire('pointermove', e);
        // It began on something that can only be tapped, and the finger has set off: it's sliding the view.
        if (hand.travel > 9 && game.api.holds && !game.api.holds()) {
          hand = null;
          game.fire('pointercancel', e);
          view.add(e.pointerId);
          controls.take(e);
          return;
        }
      }
      return stop(e);
    }
    if (tap?.id === e.pointerId) {
      if (Math.hypot(tap.x - e.clientX, tap.y - e.clientY) <= 6) return stop(e);
      tap = null;
    }
    if (view.size || e.pointerType !== 'mouse') return;
    if (playing) playing.game.fire('pointermove', e);
    else canvas.style.cursor = gameAt(e.clientX, e.clientY) ? 'pointer' : '';
  },
  true,
);
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
  canvas.addEventListener(
    type,
    (e) => {
      if (hand?.id === e.pointerId) {
        const { game } = hand;
        hand = null;
        game.fire(type === 'pointerup' ? 'pointerup' : 'pointercancel', e);
        invalidate();
        return stop(e);
      }
      view.delete(e.pointerId);
      if (type === 'pointerup' && tap?.id === e.pointerId && tap.game && !view.size) {
        const { game } = tap;
        controls.moves.drop();
        enter(game);
      }
      if (tap?.id === e.pointerId) tap = null;
    },
    true,
  );
// After a touch, a browser sends a click to whatever is now under the finger, even if it has only just
// appeared there. A tap on a game must never also choose who is playing, or press Done.
let pressed = null;
document.addEventListener('pointerdown', (e) => (pressed = e.composedPath()[0]), true);
document.addEventListener('click', (e) => pressed === canvas && e.detail && e.composedPath()[0] !== canvas && stop(e), true);
// A swipe or pinch on a touchpad works over the buttons too.
document.addEventListener('wheel', (e) => e.target !== canvas && sitting.hidden && !hand && controls.wheel(e), { passive: false });
document.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Escape') {
    if (!sitting.hidden && playing?.game.seat) closeSeats();
    else leave();
    return e.preventDefault();
  }
  if (!sitting.hidden || !playing || hand) return;
  const on = e.composedPath()[0];
  if (on !== canvas && on !== document.body) return;
  playing.game.fire('keydown', e);
});
window.addEventListener('resize', () => {
  room.resize();
  arrange();
  if (playing) playing.fit = true;
  else if (!mine) standBack(true);
  invalidate();
});

// ── SOUND ──
const quiet = $('#quiet');
quiet.addEventListener('click', () => {
  sound.on = !sound.on;
  quiet.setAttribute('aria-pressed', String(!sound.on));
  if (sound.on) sfx.pick();
});

// ── EVERY FRAME ── as in garden.js: a single change is drawn sharp, a run of frames trades sharpness for speed
let last = 0,
  drawnAt = 0,
  run = 0,
  busy = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const gap = now - last,
    began = performance.now();
  if (busy && run > 3) room.pace.sample(gap, busy, now);
  busy = 0;
  last = now;
  if (!hand && controls.advance(now)) dirty = true;
  if (refusals.length) dirty = true;
  for (const g of games) {
    const change = g.changed;
    g.changed = false;
    if (g.api.tick?.(now, Math.min(0.033, gap / 1000), change) || change) invalidate();
  }
  if (dirty) {
    draw(++run > 1 || room.pace.heavy);
    drawnAt = now;
    busy = Math.max(0.1, performance.now() - began);
  } else if (run && now - drawnAt > 150) {
    run = 0;
    if (room.loose()) (changed = true), draw();
    drawChoices();
  }
}
function draw(moving = false) {
  const fresh = changed;
  dirty = changed = false;
  if (playing) {
    const area = focusLayout(playing.game, frame),
      moved = Object.keys(area).some((k) => Math.abs(area[k] - playing.area[k]) > 0.5);
    if (playing.fit || (moved && !playing.held && !hand)) leanIn(playing.game);
  }
  room.updateProjection();
  const box = new THREE.Box3(),
    parts = [];
  for (const g of games) {
    if (!g.root.visible) continue;
    g.root.updateMatrixWorld();
    const local = g.api.bounds();
    box.union(local.clone().applyMatrix4(g.group.matrixWorld));
    parts.push([local, g.group.matrixWorld]);
  }
  const back = refusals.length ? nudge(performance.now()) : null;
  room.render(box, 0, parts, { moving, changed: fresh });
  back?.();
  if (room.settling()) dirty = true;
}

await Promise.all([
  document.fonts.load('800 32px Lexend'),
  fetch(new URL('../../garden/instruments.css', import.meta.url))
    .then((r) => r.text())
    .then((s) => styles.replace(s)),
  room.ready,
]);
// One that won't load must not take the others with it.
if (new URLSearchParams(location.search).has('stored')) roster.push(...(await import('./stored.js')).stored);
await Promise.all(roster.map((row) => stand(row).catch((err) => console.error(row.id, err))));
arrange();
standBack(true);
drawChoices();
await Promise.all(games.map((g) => room.warm(g.root)));
document.body.removeAttribute('data-opening');
requestAnimationFrame(loop);
// Straight to one game: apps/games/#five-dice
const straight = games.find((g) => '#' + g.id === location.hash);
if (straight) enter(straight);
if (new URLSearchParams(location.search).has('test')) window.place = { games, enter, leave, sit, controls, camera, room, get playing() { return playing; }, screen: (id, p) => games.find((g) => g.id === id).ctx.screen(p), invalidate };
