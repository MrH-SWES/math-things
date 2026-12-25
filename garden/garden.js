import * as THREE from 'three';
import { createRoom, floor, STANDING } from './room.js';
import { support } from './support.js';
import { place, footprint } from './placement.js';
import { catalog, previews, sections, sectionIcons, upperSections } from './catalog.js';
import { createDocks } from './docks.js';
import { createStanding } from './standing.js';
import { fit, focusBoxes, focusCamera, focusLayout, frameTool, restorePose, takePose } from './focus.js';
import { snapYaw, startSnap, stepYaw, wrapPi } from './yaw-snap.js';
import { inFrontOf, layAgainst } from './zero-snap.js';
import { anchorOf, canStack, shapeOf } from './anchors.js';

const V3 = THREE.Vector3,
  clamp = THREE.MathUtils.clamp;
const canvas = document.querySelector('canvas');
const roomLabel = canvas.getAttribute('aria-label');
const focusFrame = document.querySelector('#focus');
const brand = document.querySelector('.garden-brand');
const done = document.querySelector('#focusDone');
const hint = document.querySelector('#hint'),
  picker = document.querySelector('#picker');
let room;
try {
  room = createRoom(canvas);
} catch (err) {
  document.querySelector('#notice').textContent = 'Tool Garden needs WebGL 2.';
  throw err;
}
const { camera, controls, scene } = room;
let homePose = takePose(camera, controls);
const baseMinDistance = controls.minDistance;
const reduced = matchMedia('(prefers-reduced-motion:reduce)');
const styles = new CSSStyleSheet();
const store = new Map();
const live = () => [...store.values()].filter((t) => t.root.parent);
let active, focus,
  dirty = true,
  changed = true, // more than the camera: shadows have to be drawn again
  loading = false;
const invalidate = () => {
  dirty = changed = true;
};
const sizes = new ResizeObserver(invalidate);
canvas.addEventListener('webglcontextrestored', invalidate);
controls.addEventListener('change', () => {
  dirty = true;
});
// Once the viewer turns or zooms a focused tool, that view is theirs. Edits to
// the tool's controls must not snap it back to the opening frame.
controls.addEventListener('start', () => {
  if (focus) focus.held = true;
  else standing.leave(); // in the room too: the view is now the viewer's
});
// The light turns to stand behind the viewer when the Garden itself moves them. On a flight it
// turns once, halfway, where the motion hides it; every shadow is redrawn when it does.
let lightDue;
function face(heading, now) {
  clearTimeout(lightDue);
  const turn = () => {
    if (room.faceLight(heading)) invalidate();
  };
  if (now) turn();
  else lightDue = setTimeout(turn, 230);
}
window.addEventListener('resize', () => {
  room.resize();
  if (focus) focus.fit = true;
  else standing.settle(true);
  active?.fire('resize');
  invalidate();
});
const screen = (p) => ({
  x: ((p.x + 1) * innerWidth) / 2,
  y: ((1 - p.y) * innerHeight) / 2,
  behind: p.z > 1 || p.z < -1,
});
function ray(x, y) {
  const caster = new THREE.Raycaster();
  caster.setFromCamera({ x: (x * 2) / innerWidth - 1, y: 1 - (y * 2) / innerHeight }, camera);
  return caster.ray;
}
function atFloor(x, y, height = floor) {
  return ray(x, y).intersectPlane(new THREE.Plane(new V3(0, 0, 1), -height), new V3());
}
// The middle of a tool's footprint on the floor, in world space.
function centreOf(t) {
  t.root.updateMatrixWorld(true);
  const c = t.api.bounds().getCenter(new V3()).applyMatrix4(t.group.matrixWorld);
  c.z = floor;
  return c;
}
// Yaw only: spin about world-up through the centre c. Position, scale, tilt,
// the camera and every piece of math stay as they were.
function turnBy(t, c, delta) {
  const cos = Math.cos(delta),
    sin = Math.sin(delta),
    p = t.root.position;
  const dx = p.x - c.x,
    dy = p.y - c.y;
  p.x = c.x + dx * cos - dy * sin;
  p.y = c.y + dx * sin + dy * cos;
  t.root.rotation.z += delta;
  invalidate();
}
// The raw hand heading is independent of the visible snap. Turn about the
// same world-space centre as before; quarter turns never resize the tool.
function turnTo(t, c, yaw) {
  turnBy(t, c, wrapPi(yaw - t.root.rotation.z));
  t.root.rotation.z = yaw;
}
function turnHand(hand, delta) {
  hand.raw += delta;
  turnTo(hand.move, hand.centre, snapYaw(hand.snap, hand.raw));
  if (hand.ring) hand.ring.material.opacity = hand.snap.snapped ? 0.9 : 0.5;
}
// A quiet ring on the floor shows the turn while the handle is held.
function turnRing(t, c) {
  const half = t.api.bounds().getSize(new V3());
  const r = Math.max(2, 0.5 * Math.hypot(half.x, t.board ? half.z : half.y) + 1.5);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(r - 0.12, r, 96),
    new THREE.MeshBasicMaterial({ color: 0xa2a6ad, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }),
  );
  ring.position.set(c.x, c.y, floor + 0.03);
  ring.renderOrder = 5;
  scene.add(ring);
  return ring;
}
function select(t) {
  if (active === t) return;
  if (active) {
    active.host.removeAttribute('active');
    active.host.inert = true;
  }
  active = t;
  if (t) {
    t.host.setAttribute('active', '');
    t.host.inert = false;
  }
  invalidate();
}

// The old view fades over the new one. No temporary camera or changes
// to a tool's materials (many of which are shared between tools).
let changingView;
function changeView(change) {
  if (reduced.matches || !document.startViewTransition) {
    change();
    invalidate();
  } else {
    // The browser takes the old snapshot asynchronously. During that
    // short wait a second tap must not edit the room underneath it.
    const pending = changingView = { cancelled: false };
    document.startViewTransition(() => {
      changingView = null;
      if (pending.cancelled) return;
      change();
      changed = true;
      draw(live());
    });
  }
}
function enterFocus(tool) {
  if (focus || tool.seat === undefined || !tool.out || loading) return;
  leaveHover();
  controls.settle();
  const pose = takePose(camera, controls);
  const previous = active;
  changeView(() => {
    focus = { tool, pose, previous, fit: true, lit: room.lit, size: innerWidth + 'x' + innerHeight };
    clearTimeout(lightDue);
    controls.facing = true;
    room.faceLight(tool.root.rotation.z);
    document.body.dataset.focus = tool.id;
    focusFrame.hidden = false;
    pinControls(tool, false);
    tool.host.setAttribute('focused', '');
    tool.host.hidden = false;
    select(tool);
    for (const t of live()) t.root.visible = t === tool;
    docks.setFocused(true);
    canvas.setAttribute('aria-label', tool.name + '. Press Escape to return to the Garden.');
    canvas.focus({ preventScroll: true });
  });
}
function exitFocus() {
  if (!focus || changingView) return;
  if (owner || navigation.size) {
    // Keep an in-flight drag in its own coordinate frame through release.
    focus.exiting = true;
    return;
  }
  const { tool, pose, previous, lit, size } = focus;
  leaveHover();
  changeView(() => {
    focus = null;
    controls.facing = false;
    delete document.body.dataset.focus;
    focusFrame.hidden = true;
    tool.host.removeAttribute('focused');
    pinControls(tool, true);
    if (tool.record) tool.record.style.scale = '';
    for (const t of live()) t.root.visible = true;
    select(previous);
    docks.setFocused(false, tool);
    restorePose(camera, controls, pose);
    room.faceLight(lit);
    // The window changed shape while leaning in: stand where the docks still fit.
    if (size !== innerWidth + 'x' + innerHeight) standing.settle(true);
    canvas.setAttribute('aria-label', roomLabel);
    canvas.focus({ preventScroll: true });
  });
}
done.addEventListener('click', exitFocus);
document.addEventListener('keydown', (e) => {
  if (changingView) {
    if (!focus && e.key === 'Escape') changingView.cancelled = true;
    return stop(e);
  }
  if (!focus || e.key !== 'Escape') return;
  stop(e);
  exitFocus();
}, true);

function makeControls(t, markup, css) {
  const host = (t.host = document.createElement('div'));
  host.dataset.tool = t.id;
  host.hidden = true;
  const ui = host.attachShadow({ mode: 'open' });
  ui.adoptedStyleSheets = [styles];
  ui.innerHTML = '<style>' + css + '</style>' + markup;
  const accessory = (t.accessory = document.createElement('div'));
  accessory.className = 'accessory';
  const under = (t.under = document.createElement('div'));
  under.className = 'under';
  ui.addEventListener(
    'pointerdown',
    (e) => {
      if (owner || navigation.size || !picker.hidden) {
        blocked.add(e.pointerId);
        canvas.setPointerCapture(e.pointerId);
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      uiHands.add(e.pointerId);
      controls.settle();
      select(t);
    },
    true,
  );
  const strip = ui.querySelector('.strip');
  const grip = document.createElement('button');
  grip.className = 'move-grip';
  grip.type = 'button';
  grip.title = 'Move ' + t.name;
  grip.setAttribute('aria-label', grip.title);
  grip.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 26 26" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2v22M2 13h22M9 6l4-4 4 4M9 20l4 4 4-4M6 9l-4 4 4 4M20 9l4 4-4 4"/></svg>';
  grip.addEventListener('pointerdown', (e) => {
    if (owner || e.button !== 0) return;
    docks.release(t);
    const centre = screen(t.root.position.clone().project(camera));
    // With a very wide board the centre may lie past a screen edge.
    // Anchor to visible floor, preserving the offset from the tool.
    if (centre.behind || centre.x < 0 || centre.x > innerWidth || centre.y < 0 || centre.y > innerHeight) {
      centre.x = innerWidth / 2;
      centre.y = innerHeight / 2;
    }
    const anchor = atFloor(centre.x, centre.y);
    if (!anchor) return;
    owner = {
      move: t,
      mode: 'move',
      id: e.pointerId,
      offset: { x: centre.x - e.clientX, y: centre.y - e.clientY },
      floorOffset: t.root.position.clone().sub(anchor),
    };
    host.setAttribute('moving', 'move');
    canvas.style.cursor = 'grabbing';
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  // The turn handle is a separate, round target. It spins the whole tool about
  // world-up, around the middle of its footprint, and nothing else.
  const turn = document.createElement('button');
  turn.className = 'turn-grip';
  turn.type = 'button';
  turn.title = 'Turn ' + t.name;
  turn.setAttribute('aria-label', turn.title);
  turn.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 26 26" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 13a8.5 8.5 0 1 1-2.6-6.1"/><path d="M20.5 2.5v5h-5"/></svg>';
  turn.addEventListener('pointerdown', (e) => {
    if (owner || e.button !== 0) return;
    const c = centreOf(t);
    const p = atFloor(e.clientX, e.clientY);
    // From the pinned panel the handle is far from the tool, so a sideways
    // swipe turns it, as it always has for a standing board.
    const swipe = t.board || t.panel.contains(turn);
    if (!p && !swipe) return;
    docks.release(t);
    owner = {
      move: t,
      mode: 'turn',
      id: e.pointerId,
      centre: c,
      angle: p && Math.atan2(p.y - c.y, p.x - c.x),
      turnX: e.clientX,
      swipe,
      raw: t.root.rotation.z,
      snap: startSnap(t.root.rotation.z),
      ring: turnRing(t, c),
    };
    host.setAttribute('moving', 'turn');
    canvas.style.cursor = 'grabbing';
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
    invalidate();
  });
  turn.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    e.stopPropagation();
    if (!owner) {
      docks.release(t);
      turnTo(t, centreOf(t), stepYaw(t.root.rotation.z, (e.key === 'ArrowLeft' ? 1 : -1) * (e.shiftKey ? Math.PI / 36 : Math.PI / 12)));
    }
  });
  const put = document.createElement('button');
  put.className = 'put-away';
  put.title = 'Put away ' + t.name;
  put.setAttribute('aria-label', put.title);
  put.innerHTML =
    '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15"/></svg>';
  put.onclick = () => dismiss(t);
  // Optional floor dock. Only shown while docks are on.
  const seat = (t.seatButton = document.createElement('button'));
  seat.className = 'seat-dock';
  seat.type = 'button';
  seat.hidden = true;
  seat.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="11" width="15" height="5.5" rx="1.6"/><path d="M10 3v7M6.8 7l3.2 3.2L13.2 7"/></svg>';
  seat.onclick = () => {
    if (owner) return;
    docks.toggleSeat(t);
    if (t.seat !== undefined) standing.stand(t.seat);
    docks.sync();
  };
  strip.append(seat, put);
  const toolbar = document.createElement('div');
  toolbar.className = 'toolbar';
  toolbar.append(grip, turn, strip);
  accessory.append(toolbar);
  for (const el of ui.querySelectorAll('.record,.quantity,.problem,.estimate,.typer,.steppers,.dock,#equations')) {
    if (el.closest('.strip')) continue;
    if (el.id === 'record' && /^(fair-share|partial-quotients|addition-machine|subtraction-machine|multiplication-machine)/.test(t.id)) {
      t.record = el;
      el.classList.add('slate');
      continue;
    }
    (el.matches('.steppers,.dock,.typer,#equations') ? under : accessory).append(el);
  }
  // In the room every button for the selected tool sits in one panel, pinned
  // top left, so menus never float over the work or each other. The written
  // math (records, typed work) stays beside the tool. Focus keeps its layout.
  const panel = (t.panel = document.createElement('div'));
  panel.className = 'accessory panel';
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', t.name + ' controls');
  t.toolbar = toolbar;
  t.roomButtons = [seat, put];
  t.underOrder = [...under.children];
  t.menus = t.underOrder.filter((el) => el.matches('.steppers,.dock'));
  ui.append(accessory, under, panel);
  pinControls(t, true);
  for (const el of [accessory, under, panel, t.record]) if (el) sizes.observe(el);

  for (const type of ['click', 'input', 'change', 'submit'])
    ui.addEventListener(type, () => {
      t.changed = true;
      invalidate();
    });
  document.body.append(host);
  return ui;
}

// Room: toolbar and button menus live in the pinned panel. Focus: they go back
// where focusLayout expects them, beside Done and along the bottom.
function pinControls(t, on) {
  // Dock and put away join move and turn as the panel's room buttons.
  if (on) {
    t.toolbar.append(...t.roomButtons);
    t.panel.append(t.toolbar, ...t.menus);
  } else {
    t.toolbar.querySelector('.strip').append(...t.roomButtons);
    t.accessory.prepend(t.toolbar);
    t.under.append(...t.underOrder);
  }
}
function placePanel(t) {
  const el = t.panel;
  if (!el.childElementCount) return;
  const mark = brand.getBoundingClientRect();
  const left = Math.max(6, mark.left - 6);
  const top = mark.bottom + 8,
    max = innerWidth - 2 * left;
  const stacked = max < 520;
  // Narrow: room buttons on the first row, the tool's own on full rows below.
  el.toggleAttribute('stacked', stacked);
  el.style.maxWidth = max + 'px';
  el.style.left = left + 'px';
  el.style.top = top + 'px';
  const w = el.offsetWidth,
    h = el.offsetHeight;
  const tall = Math.max(120, (obstacle(docks.bar).top - top) * 0.5);
  el.style.scale = Math.min(1, max / (w || 1), tall / (h || 1));
}

// One shared "no" (Will's app audit, Dec 22). A refused piece shakes its head where it is: a few
// pixels each way whatever its size or distance, along the screen. The offset is put on only while
// the frame is drawn, so the tool's own positions, picking and saved state never feel it. With
// reduced motion it is one slow nudge.
const refusals = [];
const REFUSAL = 420;
function refuse(...targets) {
  const slow = reduced.matches;
  for (const target of targets.flat()) {
    if (!target) continue;
    if (target instanceof Element) {
      const x = slow ? [0, 5, 0] : [0, -7, 7, -5, 4, 0];
      target.animate?.({ translate: x.map((n) => n + 'px 0') }, { duration: REFUSAL, easing: 'ease-in-out' });
      continue;
    }
    if (!target.isObject3D) continue;
    const at = refusals.findIndex((r) => r.object === target);
    if (at >= 0) refusals.splice(at, 1);
    refusals.push({ object: target, begin: performance.now(), slow });
  }
  if (refusals.length) dirty = true;
}
function nudged(now) {
  const right = new V3().setFromMatrixColumn(camera.matrixWorld, 0);
  const reach = clamp(Math.min(innerWidth, innerHeight) * 0.012, 6, 14);
  const rest = [];
  for (let i = refusals.length - 1; i >= 0; i--) {
    const { object, begin, slow } = refusals[i];
    const k = (now - begin) / REFUSAL;
    if (k >= 1 || !object.parent) {
      refusals.splice(i, 1);
      changed = dirty = true; // one last frame, at rest, with its shadow
      continue;
    }
    const world = object.getWorldPosition(new V3());
    const depth = Math.max(camera.near, -world.clone().applyMatrix4(camera.matrixWorldInverse).z);
    const pixel = (2 * depth) / (innerHeight * camera.projectionMatrix.elements[5]);
    const swing = slow ? Math.sin(Math.PI * k) * 0.8 : Math.sin(k * Math.PI * 5) * (1 - k * 0.6);
    rest.push([object, object.position.clone()]);
    object.position.copy(object.parent.worldToLocal(world.addScaledVector(right, swing * reach * pixel)));
  }
  return () => {
    for (const [object, position] of rest) {
      object.position.copy(position);
      object.updateMatrixWorld();
    }
  };
}

// The groups are the persistence boundary. Parking retains the complete model,
// including in-flight pieces, undo history, pending input and random choices.
async function mount(spec) {
  const { mount: build } = await import('./tools/' + spec.id + '.js');
  const group = new THREE.Group(),
    root = new THREE.Group();
  root.add(group);
  root.name = spec.name;
  const t = { ...spec, group, root, events: {}, changed: true, progress: 0 };
  const ctx = (t.ctx = {
    group,
    canvas,
    camera,
    MAX_ANISO: room.aniso,
    on(type, fn) {
      (t.events[type] ??= []).push(fn);
    },
    controls: (html, css) => makeControls(t, html, css),
    // Tools can request a view in response to an explicit user action.
    // World geometry, selection and camera ownership stay with the room.
    frame(point, distance, elevation = Math.PI / 6, { heading = 0, immediate = false } = {}) {
      if (t.out && !owner && !navigation.size) {
        // A view the viewer asked the tool for is theirs to keep in Focus.
        if (focus?.tool === t) focus.held = true;
        else standing.leave();
        // Its marks go on opening up: let the eye in as far as the tool reads.
        if (t.api.closest) controls.minDistance = Math.min(baseMinDistance, t.api.closest);
        controls.frame(
          group.localToWorld(point.clone()),
          root.rotation.z + heading,
          elevation,
          distance,
          immediate || reduced.matches,
        );
        invalidate();
      }
    },
    // A loose block asks for the view at its own magnitude. Standing among the docks, it gets it
    // only when it has to: too small to see from here, or too big to fit (Will, Dec 22: blocks
    // drop wherever, whenever). Otherwise nobody moves.
    focus(centre, radius) {
      if (docks.on && !focus) {
        const p = screen(centre.clone().project(camera));
        const size = (radius * innerHeight * camera.projectionMatrix.elements[5]) / camera.position.distanceTo(centre);
        const inView = !p.behind && p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight;
        if (inView && size > 4 && size < Math.min(innerWidth, innerHeight)) return;
        standing.leave();
      }
      focusCamera(camera, controls, centre, radius, baseMinDistance);
      invalidate();
    },
    resetCamera() {
      if (docks.on && !focus) {
        controls.minDistance = baseMinDistance;
        standing.stand(standing.at ?? docks.facing());
        return;
      }
      restorePose(camera, controls, homePose, baseMinDistance);
      invalidate();
    },
    get framing() {
      return !!controls.flight;
    },
    get progress() {
      return t.progress;
    },
    requestRender() {
      t.changed = true;
      invalidate();
    },
    refuse,
    // A new problem can replace the whole tray in one keystroke. Keep
    // picking and the support in step even before the next render.
    syncBounds(box) {
      if (!t.out) return;
      groundTool(t, box);
      t.root.updateMatrixWorld(true);
      if (!focus && active === t) project(t);
    },
    project: (p) => p.clone().applyMatrix4(group.matrixWorld).project(camera),
    screen: (p) => screen(ctx.project(p)),
    // Screen-sized hardware is independent of the world-sized math.
    unitsPerPixel(point) {
      const depth = -point.clone().applyMatrix4(group.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
      return 2 * Math.max(camera.near, depth) / (innerHeight * camera.projectionMatrix.elements[5]);
    },
    sizeHandle(object, diameter, pixels, pulse, inRoom = false) {
      // Never scale the counted pieces, their parent, or the drag axes.
      // Outside Focus the old tools keep their original room geometry.
      const fixed = focus?.tool === t || (inRoom && active === t);
      const scale = fixed ? ctx.unitsPerPixel(object.position) * pixels / diameter : 1;
      object.scale.setScalar(Math.max(0.0001, scale * (pulse ?? 1)));
    },
    eye: () => group.worldToLocal(camera.position.clone()),
    view: () => ctx.eye().sub(group.worldToLocal(controls.target.clone())),
    localRay(caster, ndc) {
      caster.setFromCamera(ndc, camera);
      caster.ray.applyMatrix4(group.matrixWorld.clone().invert());
    },
    hits(caster, objects, recursive = false) {
      const r = new THREE.Raycaster();
      r.ray.copy(caster.ray).applyMatrix4(group.matrixWorld);
      return r.intersectObjects(objects, recursive);
    },
    nearest(objects, x, y, radius) {
      let closest;
      for (const o of objects) {
        const p = screen(o.getWorldPosition(new V3()).project(camera));
        const d = Math.hypot(x - p.x, y - p.y);
        if (!p.behind && d < radius) {
          closest = o;
          radius = d;
        }
      }
      return closest;
    },
  });
  try {
    t.api = build(ctx);
  } catch (err) {
    t.host?.remove();
    throw err;
  }
  t.fire = (kind, e) => t.events[kind]?.forEach((fn) => fn(e));
  store.set(t.id, t);
  return t;
}

// The nearest tool under a spot on the screen: the view turns about it, and a pinch holds on to it. A
// tool the eye is already inside of, like a tall wall seen close up, doesn't count.
controls.surface = (x, y) => {
  const r = ray(x, y);
  let best = null,
    least = Infinity;
  for (const t of live()) {
    if (!t.out || t.animating || !t.root.visible) continue;
    const local = r.clone().applyMatrix4(t.group.matrixWorld.clone().invert()),
      box = t.api.bounds();
    if (box.containsPoint(local.origin) || (t.api.includes && !t.api.includes(local, x, y))) continue;
    const p = local.intersectBox(box, new V3())?.applyMatrix4(t.group.matrixWorld);
    const d = p ? p.distanceTo(r.origin) : Infinity;
    if (d < least) [best, least] = [p, d];
  }
  return best;
};
// What a hand at that spot turns the view about: the tool under it, or else the one in view nearest to it.
controls.subject = (x, y) => {
  let best = controls.surface(x, y),
    least = Infinity;
  if (best) return best;
  for (const t of live()) {
    if (!t.out || t.animating || !t.root.visible) continue;
    const c = t.api.bounds().getCenter(new V3()).applyMatrix4(t.group.matrixWorld),
      p = screen(c.clone().project(camera));
    if (p.behind || p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < least) [best, least] = [c, d];
  }
  return best;
};
function rect(t, box) {
  const boxes = !box && focus?.tool === t ? focusBoxes(t) : [box ?? t.api.workArea ?? t.api.bounds()];
  const xs = [],
    ys = [];
  const localToEye = new THREE.Matrix4().multiplyMatrices(camera.matrixWorldInverse, t.group.matrixWorld);
  const corners = [];
  function collect(v) {
    const p = screen(v.clone().applyMatrix4(camera.projectionMatrix));
    xs.push(p.x);
    ys.push(p.y);
  }
  // Large boards may extend behind the viewer. Project their clipped
  // edges too, so the controls stay attached to the visible portion.
  for (const box of boxes) for (let i = 0; i < 8; i++) {
    const p = new V3(
      i & 1 ? box.max.x : box.min.x,
      i & 2 ? box.max.y : box.min.y,
      i & 4 ? box.max.z : box.min.z,
    ).applyMatrix4(localToEye);
    corners[i] = p;
    if (p.z <= -camera.near && p.z >= -camera.far) collect(p);
    for (const bit of [1, 2, 4])
      if (i & bit) {
        const other = corners[i ^ bit];
        if (p.z <= -camera.near !== other.z <= -camera.near) {
          collect(p.clone().lerp(other, (-camera.near - p.z) / (other.z - p.z)));
        }
      }
  }
  const l = Math.min(...xs),
    r = Math.max(...xs),
    top = Math.min(...ys),
    b = Math.max(...ys);
  const x = l < 0 && r > innerWidth ? innerWidth / 2 : (l + r) / 2;
  const y = top < 0 && b > innerHeight ? innerHeight / 2 : (top + b) / 2;
  return { l, r, top, b, x, y, w: r - l, h: b - top };
}
function visible(a) {
  return a.r > 0 && a.l < innerWidth && a.b > 0 && a.top < innerHeight;
}
function groundTool(t, box) {
  if (t.shell?.equals(box)) return;
  t.shell = box.clone();
  const { group } = t;
  // The prism grows from its origin. Its unit and the unfolded ruler
  // never shrink as the teacher pulls more material out of the Garden.
  if (!t.tilt && t.id !== 'exponent-understander' && t.id !== 'fraction-pieces' && t.placed) return;
  for (const part of t.bed || []) {
    group.remove(part);
    part.geometry.dispose();
  }
  support(t, box);
  group.rotation.x = t.tilt;
  group.position.copy(box.getCenter(new V3())).negate().applyQuaternion(group.quaternion);
  group.position.z = (t.lift || 0) - (box.min.z * Math.cos(t.tilt) + box.min.y * Math.sin(t.tilt));
  if (t.board) {
    // An upright board floats. Its working area sits at a fixed height, set
    // once, and only grows upward if it would otherwise reach the floor.
    const size = box.getSize(new V3());
    const clearance = Math.max(2, size.y * 0.14);
    t.eyeline ??= clearance + size.y / 2;
    group.position.z = Math.max(t.eyeline - box.getCenter(new V3()).y, clearance - box.min.y);
  }
  group.updateMatrix();
}
// Measure only at placement time. Leave a little working space for the selected
// instrument's controls when the room already contains more than a pair.
function clearances(t) {
  const { host, accessory, under } = t;
  const wasActive = host.hasAttribute('active'),
    hidden = host.hidden;
  host.hidden = false;
  host.setAttribute('active', '');
  const padding = (el) => (el.offsetHeight ? el.offsetHeight + 14 : 0);
  const space = { above: padding(accessory), below: padding(under), width: accessory.offsetWidth };
  // The pinned panel takes its corner of the screen; keep the new tool out from under it.
  placePanel(t);
  const p = t.panel.getBoundingClientRect();
  if (p.width) space.panel = { l: p.left, r: p.right, top: p.top, b: p.bottom, w: p.width, h: p.height };
  host.toggleAttribute('active', wasActive);
  host.hidden = hidden;
  return space;
}
function sideSpace(a, w, h, used) {
  if (!w || !h) return;
  const top = clamp(a.y - h / 2, 6, innerHeight - h - 6);
  for (const x of [a.r + 14, a.l - w - 14]) {
    if (x < 6 || x + w > innerWidth - 6) continue;
    const region = { l: x, r: x + w, top, b: top + h };
    if (!used.some((b) => region.l < b.r + 12 && b.l < region.r + 12 && region.top < b.b + 12 && b.top < region.b + 12))
      return region;
  }
}
// The camera can put a second board directly under the usual toolbar.
// Look just above, below or beside each visible work surface. Keep the
// nearest clear location, falling back to the least covered area.
function obstacle(el) {
  const { left: l, right: r, top, bottom: b } = el.getBoundingClientRect();
  return { l, r, top, b, blocksInput: true };
}
function boardSpace(a, w, h, others, above, preferred) {
  const left = (x) => clamp(x, 6, innerWidth - w - 6);
  const top = (y) => clamp(y, 6, innerHeight - h - 6);
  preferred ??= { l: left(a.x - w / 2), top: top(above ? a.top - h - 14 : a.b + 14) };
  const regions = [a, ...others.filter(visible)];
  let best;
  function tryAt(x, y) {
    const l = left(x),
      t = top(y);
    let covered = 0;
    for (const b of regions) {
      const dx = Math.max(0, Math.min(l + w, b.r + 5) - Math.max(l, b.l - 5));
      const dy = Math.max(0, Math.min(t + h, b.b + 5) - Math.max(t, b.top - 5));
      // A control hidden behind Docks is unreachable. Avoid that first,
      // even if it means covering a little more of an instrument.
      covered += dx * dy + (b.blocksInput && dx && dy ? innerWidth * innerHeight * regions.length : 0);
    }
    const score = covered + Math.hypot(l - preferred.l, t - preferred.top);
    if (!best || score < best.score) best = { l, top: t, score };
  }
  tryAt(preferred.l, preferred.top);
  if (best.score === 0) return best;
  const xs = [preferred.l, 6, innerWidth - w - 6, ...regions.flatMap((b) => [b.l - w - 14, b.r + 14])];
  const ys = [preferred.top, a.y - h / 2, 6, innerHeight - h - 6, ...regions.flatMap((b) => [b.top - h - 14, b.b + 14])];
  for (const x of xs) for (const y of ys) tryAt(x, y);
  return best;
}
function acceptsDock(dock, spec) {
  if (!docks.on || spec.dockable === false) return false;
  const base = docks.occupant(dock);
  return base ? canStack(spec) && !!anchorOf(base) : docks.available(dock);
}

// The camera goes to a loose tool. A docked one comes to you: you stay where you are standing,
// and turn only if it landed out of view (Will, Dec 22).
function frameSummon(t, dock) {
  if (dock !== undefined) return welcome(t);
  // Free-play blocks come to hand where you are.
  if (docks.on && t.api.floorClaim) return;
  standing.leave();
  face(t.root.rotation.z, reduced.matches);
  // The wall opens where you can use it, not zoomed out to the roof.
  if (t.api.wall && t.api.find) return t.api.find();
  const { above, below, panel } = clearances(t);
  const width = innerWidth, height = innerHeight;
  const pad = clamp(Math.min(width, height) * 0.09, 20, 72);
  // Leave the pinned control panel's corner free as well.
  const top = Math.min(height * (panel ? 0.34 : 0.26), Math.max(pad, above + 14, (panel?.b ?? 0) + 10));
  const bottom = height - Math.min(height * 0.29, Math.max(pad, below + 22));
  const record = t.record?.offsetWidth || 0;
  const widthReserve = width > height && record ? Math.min(width * 0.24, record + 16) : 0;
  frameTool(camera, controls, t, {
    left: pad, right: width - pad - widthReserve, top, bottom,
  }, t.api.launchBounds?.(), { fly: !reduced.matches });
}
function welcome(t) {
  if (standing.at !== null) {
    standing.stand(standing.front(standing.at).includes(t.seat) ? standing.at : t.seat);
    return;
  }
  // The viewer has made the view their own. Leave it alone if the tool is plainly in it.
  t.root.updateMatrixWorld(true);
  const a = rect(t);
  const across = Math.min(a.r, innerWidth) - Math.max(a.l, 0),
    down = Math.min(a.b, innerHeight) - Math.max(a.top, 0);
  if (!(across > 0 && down > 0 && across * down > 0.8 * a.w * a.h && a.w > 60)) standing.stand(t.seat);
}
// From the menu: a tool that is already out turns you to it.
function goTo(t) {
  if (focus || owner || !t.out) return;
  select(t);
  if (t.seat !== undefined) standing.stand(t.seat);
  else frameSummon(t);
}

async function summon(spec, dock) {
  if (focus || loading || owner) return;
  loading = true;
  try {
    const t = store.get(spec.id) ?? (await mount(spec));
    if (t.out) {
      if (dock === undefined) goTo(t);
      return;
    }
    // While the docks are out, the menu seats a tool on the free one nearest to facing you.
    if (dock === undefined && docks.on && t.dockable !== false && !t.api.wall && !t.api.find) dock = docks.bestFree();
    if (dock !== undefined && (!acceptsDock(dock, t) || t.api.wall || t.api.find)) return;
    groundTool(t, t.api.bounds());
    if (!t.warm) {
      // A slow machine can take a moment over a tool's first appearance. Say so.
      const notice = document.querySelector('#notice');
      const wait = setTimeout(() => (notice.textContent = t.name + ' …'), 500);
      await room.warm(t.root);
      clearTimeout(wait);
      if (notice.textContent === t.name + ' …') notice.textContent = '';
      t.warm = true;
    }
    if (dock === undefined) {
      const others = live().filter((o) => o !== t && o.out);
      const space = clearances(t);
      place(t, others, { camera, controls, rect, visible, atFloor, space, pads: t.api.wall ? [] : docks.bodies() });
      t.out = true;
    } else {
      // Seat before the first visible rise; never flash the tool at a
      // separate default position.
      t.root.position.z = floor;
      t.out = true;
      const base = docks.occupant(dock);
      let seated;
      if (base) {
        const mine = shapeOf(t);
        if (mine) {
          applyStackPose(t, base, inFrontOf(mine, shapeOf(base), docks.toolsAt(dock).map(shapeOf)));
          seated = docks.stack(t, base);
        }
      } else seated = docks.seat(t, dock);
      if (!seated) {
        t.out = false;
        return;
      }
      t.placed = true;
    }
    t.changed = true;
    t.host.hidden = true;
    scene.add(t.root);
    select(t);
    // Solve from the final tool pose, not from partway through the rise.
    t.root.position.z = floor;
    frameSummon(t, dock);
    animate(t);
  } finally {
    loading = false;
  }
}
function animate(t) {
  t.begin = performance.now();
  t.from = t.progress;
  t.height = t.board
    ? t.group.position.z + t.api.bounds().max.y + 0.1
    : t.api.bounds().getSize(new V3()).applyQuaternion(t.group.quaternion).z + (t.lift || 0) + 0.1;
  t.animating = true;
  invalidate();
}
function dismiss(t) {
  if (focus || owner || !t.out) return;
  if (hover === t) leaveHover();
  t.host.shadowRoot.activeElement?.blur();
  docks.release(t);
  t.saved = structuredClone(t.api.save());
  t.pose = { x: t.root.position.x, y: t.root.position.y, yaw: t.root.rotation.z };
  t.out = false;
  if (t.api.closest) controls.minDistance = baseMinDistance;
  t.host.hidden = true;
  if (active === t) select(null);
  animate(t);
}
function stepReveal(t, now) {
  const p = reduced.matches ? 1 : clamp((now - t.begin) / (t.out ? 540 : 375), 0, 1);
  const ease = p * p * p * (10 - 15 * p + 6 * p * p);
  t.progress = THREE.MathUtils.lerp(t.from, Number(t.out), ease);
  t.root.position.z = floor - t.height * (1 - t.progress);
  if (p === 1) {
    t.animating = false;
    if (!t.out) scene.remove(t.root);
    else t.host.hidden = false;
  }
}
function project(t) {
  if (focus) {
    t.host.toggleAttribute('back', !!t.tilt && t.ctx.eye().z < 0);
    t.api.project?.();
    return;
  }
  let a = rect(t);
  if (!visible(a) && t === active) {
    if (t.api.find) a = { x: innerWidth / 2, y: 0, top: 0, b: 1, l: 0, r: innerWidth };
    else if (t.api.keepControls) {
      // Keep Reset and the tray within reach after removing an off-anchor last block.
      const x = innerWidth / 2, y = Math.min(96, innerHeight * 0.22);
      a = { x, y, top: y, b: y + 2, l: x - 1, r: x + 1, w: 2, h: 2 };
    }
  }
  if (t.api.top) a.top = t.api.top();
  t.host.hidden = !visible(a);
  if (t.host.hidden) return;
  // Projected labels are on the printed side only.
  t.host.toggleAttribute('back', !!t.tilt && t.ctx.eye().z < 0);
  t.api.project?.();
  // Standing at a docked tool, its panel holds only move, turn, dock and put away. The buttons
  // that do the math wait in Focus, one tap away, and the neighbouring docks stay clear.
  t.host.toggleAttribute('compact', t.seat !== undefined);
  if (active === t) placePanel(t);
  // Nothing the tool writes may cover the panel, Docks or the wordmark.
  const fixed = [obstacle(docks.bar), obstacle(t.panel), { ...obstacle(brand), blocksInput: false }]
    .filter((b) => b.b > b.top);
  for (const el of [t.accessory, t.under]) {
    const w = el.offsetWidth,
      h = el.offsetHeight;
    if (!w) continue;
    const s = Math.min(1, (innerWidth - 12) / w);
    const above = el === t.accessory;
    const preferred = {
      l: clamp(a.x - (w * s) / 2, 5, innerWidth - w * s - 5),
      top: clamp(above ? a.top - 14 - h * s : a.b + 14, 6, innerHeight - h * s - 6),
    };
    const blocks = above ? fixed : [...fixed, obstacle(t.accessory)];
    const covers = blocks.some(
      (b) => preferred.l < b.r + 8 && b.l - 8 < preferred.l + w * s && preferred.top < b.b + 8 && b.top - 8 < preferred.top + h * s,
    );
    let beside;
    // A neighbour's controls can otherwise land directly on the bead
    // when a wall is standing at the back of a narrow room.
    const avoidRail = above && live().some((o) => o !== t && o.out && o.api.wall && visible(rect(o)));
    if (covers || (above && (t.board || avoidRail || a.top < h * s + 20))) {
      const others = live()
        .filter((o) => o !== t && o.out)
        .map((o) => rect(o));
      others.push(...blocks);
      // Projected rail locks can extend past a board's edges. The tool's
      // records must leave all of those buttons clickable.
      if (t.board && active === t) {
        for (const pin of t.host.shadowRoot.querySelectorAll('.pin')) others.push(obstacle(pin));
      }
      beside = t.board || avoidRail || covers
        ? boardSpace(a, w * s, h * s, others, above, preferred)
        : sideSpace(a, w * s, h * s, others);
    }
    el.style.scale = s;
    el.style.left = (beside ? beside.l : preferred.l) + 'px';
    el.style.top = (beside ? beside.top : preferred.top) + 'px';
  }
  if (t.record && active === t) {
    const el = t.record,
      w = el.offsetWidth;
    const side = a.r + w + 28 < innerWidth || a.l > w + 28;
    const x = a.r + w + 28 < innerWidth ? a.r + 18 : a.l - 18 - w;
    const below = Math.max(a.b + 10, t.under.getBoundingClientRect().bottom + 8);
    el.style.maxHeight = (side ? innerHeight * 0.62 : Math.max(innerHeight * 0.2, innerHeight - below - 12)) + 'px';
    const h = el.offsetHeight;
    const recordX = side ? x : below > innerHeight ? innerWidth - w - 10 : a.x - w / 2;
    const used = [docks.bar, t.panel, t.accessory, t.under].map(obstacle).filter((b) => b.b > b.top);
    const pos = boardSpace(a, w, h, used, false, {
      l: clamp(recordX, 8, innerWidth - w - 8), top: clamp(side ? a.y - h / 2 : below, 8, innerHeight - h - 8),
    });
    el.style.left = pos.l + 'px';
    el.style.top = pos.top + 'px';
  }
}

let last = 0,
  drawnAt = 0,
  run = 0, // drawn frames since the room was last at rest
  busy = 0; // script time of the last drawn frame, or 0 if the last frame drew nothing
const REST = 150;
function loop(now) {
  requestAnimationFrame(loop);
  const gap = now - last,
    began = performance.now();
  const dt = Math.min(0.033, Math.max(0, gap / 1000));
  if (busy && run > 3) room.pace.sample(gap, busy, now);
  busy = 0;
  last = now;
  if (!owner && controls.advance(now)) dirty = true;
  if (refusals.length) dirty = true;
  const all = live();
  for (const t of all) {
    if (focus && t !== focus.tool) continue;
    if (t.animating) {
      stepReveal(t, now);
      invalidate();
    }
    const change = t.changed;
    t.changed = false;
    if (t.api.tick?.(now, dt, change) || change) invalidate();
    if (change) groundTool(t, t.api.bounds());
  }
  if (dirty) {
    // A single change is drawn sharp. A run of frames trades sharpness for speed.
    draw(all, ++run > 1 || room.pace.heavy);
    drawnAt = now;
    busy = Math.max(0.1, performance.now() - began);
  } else if (run && now - drawnAt > REST) {
    run = 0;
    if (room.loose()) {
      changed = true;
      draw(all);
    }
  }
}
function draw(all, moving = false) {
  const fresh = changed;
  dirty = changed = false;
  if (focus) {
    const { tool } = focus;
    const area = focusLayout(tool, focusFrame);
    const box = tool.api.bounds();
    const resized = !focus.box?.equals(box) || Object.keys(area).some((k) => area[k] !== focus.area[k]);
    if ((focus.fit || resized) && !owner && !navigation.size) {
      // A viewer's own turn or zoom survives edits that only reflow the
      // controls. A new window size or a tool that grew is framed afresh.
      if (focus.fit || !focus.held || !focus.box?.equals(box)) {
        frameTool(camera, controls, tool, area);
        focus.held = false;
      }
      focus.box = box.clone();
      focus.area = area;
      focus.fit = false;
    }
    all = [tool];
  }
  room.updateProjection();
  docks.lift(camera.position.distanceTo(controls.target));
  docks.sync();
  const bounds = new THREE.Box3();
  let reach = 0;
  const parts = [];
  for (const t of all) {
    t.root.updateMatrixWorld();
    t.api.prepare?.();
    // Extra camera travel needn't enlarge the floor or soften nearby shadows.
    reach = Math.max(reach, t.api.cameraReach || 0);
    const local = t.api.workArea || t.api.bounds();
    bounds.union(local.clone().applyMatrix4(t.group.matrixWorld));
    parts.push([local, t.group.matrixWorld]);
  }
  const settle = refusals.length ? nudged(performance.now()) : null;
  room.render(bounds, reach, parts, { moving, changed: fresh });
  settle?.();
  // A court rising or sinking keeps drawing until it settles.
  if (room.settling()) dirty = true;
  for (const t of all) if (t.out && !t.animating) project(t);
}

// Some browsers deliver a compatibility click to the element newly under
// a finger after touchend. A floor tap must never select a new thumbnail.
let pressedChoice, pickerDock;
const pickerTitle = document.createElement('div');
const dockControls = document.createElement('button');
dockControls.id = 'dockControls';
dockControls.hidden = true;
dockControls.textContent = 'Show dock controls';
dockControls.onclick = () => {
  const base = docks.occupant(pickerDock);
  closePicker();
  if (base) select(base);
};
pickerTitle.className = 'picker-title';
pickerTitle.hidden = true;
picker.addEventListener('pointerdown', (e) => {
  pressedChoice = e.target.closest('button');
});
function closePicker() {
  pressedChoice = null;
  pickerDock = undefined;
  if (!picker.hidden) left = list.scrollTop - lit.el.offsetTop;
  clearTimeout(turn);
  playPreview(null);
  picker.hidden = true;
  for (const t of live()) t.host.inert = t !== active;
  canvas.focus({ preventScroll: true });
}
function openPicker(x = innerWidth / 2, y = innerHeight / 2, dock) {
  const base = docks.occupant(dock);
  if (focus || owner || loading || (dock !== undefined && !docks.available(dock) && !(base && anchorOf(base)))) return;
  dockControls.hidden = !base;
  pickerDock = dock;
  controls.settle();
  leaveHover();
  hint.hidden = true;
  for (const t of live()) t.host.inert = true;
  let choices = 0;
  for (const button of picker.querySelectorAll('button[data-id]')) {
    const out = !!store.get(button.dataset.id)?.out;
    const cell = button.parentElement;
    cell.hidden = button.hidden = dock !== undefined && (out || !acceptsDock(dock, catalogById.get(button.dataset.id)));
    if (!button.hidden) choices++;
    button.setAttribute('aria-pressed', out);
    button.title = (out ? 'Go to ' : '') + button.textContent;
    cell.lastElementChild.hidden = !out;
  }
  // A group and its jump button show only while one of its tools can be chosen.
  for (const g of groups) g.el.hidden = g.jump.hidden = !g.el.querySelector('.choice:not([hidden])');
  jumps.hidden = groups.filter((g) => !g.el.hidden).length < 2;
  pickerTitle.hidden = dock === undefined;
  pickerTitle.textContent = choices ? (base ? 'Add a tool to this dock' : 'Choose a tool for this dock') : 'No more tools available for this dock';
  picker.setAttribute('aria-label', dock === undefined ? 'Math Things' : base ? 'Add a tool to this dock' : 'Choose a tool for this dock');
  locate.hidden = dock !== undefined || !live().some((t) => t.out && t.api.find);
  picker.hidden = false;
  returnToPlace();
  takeTurns();
  const w = picker.offsetWidth,
    h = picker.offsetHeight;
  picker.style.left = clamp(x - w / 2, 6, innerWidth - w - 6) + 'px';
  picker.style.top = clamp(y - h / 2, 6, innerHeight - h - 6) + 'px';
}
// Group the thumbnails under their section names, in the catalog's section order.
const catalogById = new Map(catalog.map((spec) => [spec.id, spec]));
// ?upper opens the Upper Garden: its own sections first, then the main Garden's. Without it they stay hidden.
const upper = new URLSearchParams(location.search).has('upper');
if (upper) document.documentElement.dataset.space = 'upper';
// The jump buttons stay put above the list and only scroll it, so every tool is still there to browse.
const jumps = document.createElement('nav');
jumps.className = 'picker-jumps';
jumps.setAttribute('aria-label', 'Groups');
const list = document.createElement('div');
list.className = 'picker-list';
const groups = [...(upper ? upperSections : []), ...sections].map(([name, ids]) => {
  const el = document.createElement('section');
  el.className = 'picker-group';
  el.setAttribute('aria-label', name);
  const title = document.createElement('div');
  title.className = 'picker-section';
  title.textContent = name;
  const cells = document.createElement('div');
  cells.className = 'picker-cells';
  cells.append(...ids.map((id) => catalogById.get(id)).filter(Boolean).map(choiceFor));
  el.append(title, cells);
  const jump = document.createElement('button');
  jump.type = 'button';
  jump.className = 'picker-jump';
  jump.title = name;
  jump.innerHTML = '<svg aria-hidden="true" viewBox="0 0 20 20" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + (sectionIcons[name] ?? '') + '</svg><span></span>';
  jump.lastElementChild.textContent = name;
  const group = { el, jump };
  jump.onclick = (event) => {
    if (event.detail && pressedChoice !== jump) return;
    light(group, true);
    list.scrollTo({ top: el.offsetTop, behavior: reduced.matches ? 'auto' : 'smooth' });
  };
  jumps.append(jump);
  list.append(el);
  return group;
});
// A tool nobody has grouped yet waits at the end.
groups.at(-1).el.lastElementChild.append(...catalog.filter((e) => !e.section).map(choiceFor));
// Which group is lit, and where the list was left, so the menu opens there next time. The last groups
// are too short to reach the top: one that was asked for stays lit until a hand scrolls the list.
let lit = groups[0],
  asked = false,
  left = 0;
function light(group, byHand = false) {
  lit = group;
  asked = byHand;
  for (const g of groups) {
    g.el.toggleAttribute('data-here', g === group);
    if (g === group) g.jump.setAttribute('aria-current', 'true');
    else g.jump.removeAttribute('aria-current');
  }
  // Eleven groups in the Upper Garden are wider than a phone. Keep the lit one in reach.
  if (jumps.scrollWidth > jumps.clientWidth) jumps.scrollLeft = group.jump.offsetLeft - (jumps.clientWidth - group.jump.offsetWidth) / 2;
}
function groupInView() {
  const open = groups.filter((g) => !g.el.hidden);
  if (list.scrollTop > 0 && list.scrollTop + list.clientHeight >= list.scrollHeight - 2) return open.at(-1);
  return open.findLast((g) => g.el.offsetTop <= list.scrollTop + 24) ?? open[0] ?? groups[0];
}
function returnToPlace() {
  if (lit.el.hidden) list.scrollTop = 0;
  else list.scrollTop = lit.el.offsetTop + left;
  if (lit.el.hidden || !asked) light(groupInView());
}
list.addEventListener('scroll', () => {
  if (picker.hidden) return;
  if (!asked) light(groupInView());
  takeTurns();
});
for (const type of ['wheel', 'touchmove', 'keydown']) list.addEventListener(type, () => (asked = false), { passive: true });
// The list's own scroll bar. A press on a tool is not a scroll.
list.addEventListener('pointerdown', (e) => {
  if (e.target === list) asked = false;
});
// A tile shows its tool at work: under a mouse or the keyboard's focus, and where there is no mouse the
// tiles on screen take turns, one at a time. Nothing is fetched until it plays, and the packed file has none.
const noHover = matchMedia('(hover: none)');
let playing = null,
  turn,
  hovering;
function playPreview(button, started) {
  if (playing?.button === button) return;
  if (playing) {
    playing.button.classList.remove('playing');
    playing.film.remove();
    playing = null;
  }
  const still = button?.querySelector('img');
  if (!still || reduced.matches || !previews.has(button.dataset.id) || !still.src.includes('/thumbnails/')) return;
  const film = new Image();
  film.className = 'preview';
  film.alt = '';
  film.draggable = false;
  film.onload = () => {
    if (playing?.film !== film) return;
    button.classList.add('playing');
    started?.();
  };
  film.src = still.src.replace('/thumbnails/', '/previews/');
  still.after(film);
  playing = { button, film };
}
function takeTurns(wait = 700) {
  clearTimeout(turn);
  if (!noHover.matches || reduced.matches) return;
  turn = setTimeout(() => {
    const { top, bottom } = list.getBoundingClientRect();
    const tiles = [...list.querySelectorAll('[data-id]')].filter((b) => {
      const r = b.getBoundingClientRect();
      return previews.has(b.dataset.id) && r.height && r.top >= top && r.bottom <= bottom;
    });
    const next = tiles[(tiles.indexOf(playing?.button) + 1) % tiles.length];
    // Each has its turn once through, from the moment it shows. One that never loads is passed over.
    if (tiles.length > 1) takeTurns(6000);
    playPreview(next, tiles.length > 1 ? () => takeTurns(previews.get(next.dataset.id) * 1000) : undefined);
  }, wait);
}
function choiceFor(entry) {
  const button = document.createElement('button');
  button.dataset.id = entry.id;
  button.dataset.dockable = String(entry.dockable);
  button.textContent = entry.name;
  const img = new Image();
  img.alt = '';
  img.draggable = false;
  img.src = new URL('./thumbnails/' + entry.id + '.webp', import.meta.url);
  button.prepend(img);
  button.onclick = (event) => {
    if (event.detail && pressedChoice !== button) return;
    const dock = pickerDock;
    closePicker();
    summon(entry, dock).catch((e) => {
      console.error(e);
      document.querySelector('#notice').textContent = 'Could not open ' + entry.name;
    });
  };
  button.addEventListener('pointerenter', (e) => {
    // A mouse crossing the menu on its way somewhere else sets nothing off.
    if (e.pointerType === 'mouse') hovering = setTimeout(playPreview, 120, button);
  });
  button.addEventListener('pointerleave', (e) => {
    clearTimeout(hovering);
    if (e.pointerType === 'mouse') playPreview(null);
  });
  button.addEventListener('focus', () => button.matches(':focus-visible') && playPreview(button));
  button.addEventListener('blur', () => !noHover.matches && playPreview(null));
  // A tool that is out carries its own small button to put it away. Its picture goes to it.
  const away = document.createElement('button');
  away.className = 'away';
  away.dataset.away = entry.id;
  away.hidden = true;
  away.title = 'Put away ' + entry.name;
  away.setAttribute('aria-label', away.title);
  away.onclick = (event) => {
    if (event.detail && pressedChoice !== away) return;
    const t = store.get(entry.id);
    closePicker();
    if (t) dismiss(t);
  };
  const cell = document.createElement('div');
  cell.className = 'choice';
  cell.append(button, away);
  return cell;
}
// Still reachable after hiding the controls and panning off the line.
const locate = document.createElement('button');
locate.id = 'findInRoom';
locate.textContent = 'Find bead';
locate.hidden = true;
locate.onclick = () => {
  const t = live().find((tool) => tool.out && tool.api.find);
  closePicker();
  if (t) {
    select(t);
    t.api.find();
  }
};
// The menu can fill the screen, so it has a way out that isn't the floor around it.
const closeButton = document.createElement('button');
closeButton.type = 'button';
closeButton.id = 'closePicker';
closeButton.title = 'Close';
closeButton.setAttribute('aria-label', 'Close');
closeButton.innerHTML = '<svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 5l10 10M15 5 5 15"/></svg>';
closeButton.onclick = (event) => {
  if (!event.detail || pressedChoice === closeButton) closePicker();
};
const shelf = document.createElement('div');
shelf.className = 'picker-shelf';
shelf.append(list, closeButton);
list.prepend(dockControls, locate);
picker.append(pickerTitle, jumps, shelf);

// Capture phase runs before the room's own moves (moves.js). Ownership lasts through pointerup,
// even if a finger leaves a rail, passes over a different tool or is cancelled.
let owner, tap, hover;
const navigation = new Set(),
  blocked = new Set(),
  uiHands = new Set();
// Optional floor docks. They only seat, turn and show pads; the room keeps its camera and input.
const docks = createDocks({
  scene,
  architecture: room.architecture,
  controls,
  camera,
  live: () => [...store.values()].filter((t) => t.root.parent),
  invalidate,
  reduced,
  atFloor,
  busy: () => !!focus || !!owner || navigation.size > 0 || !picker.hidden || loading,
  occupied: () => live().filter((t) => t.out).map((t) => footprint(t)),
  standingAt: () => standing.at,
  facing: () => (standing.at === null ? undefined : docks.heading(standing.at)),
  stand: (k) => standing.stand(k),
  face,
  widened: () => standing.settle(),
  notice(text) {
    const el = document.querySelector('#notice');
    el.textContent = text;
    clearTimeout(docks.noticeTimer);
    docks.noticeTimer = setTimeout(() => (el.textContent = ''), 2500);
  },
});
const standing = createStanding({
  camera,
  controls,
  docks,
  reduced,
  face,
  // Clear of the wordmark and the small panel above, and of the bar below.
  clear: () => ({
    top: brand.getBoundingClientRect().bottom + (innerWidth < 520 ? 78 : 30),
    bottom: docks.bar.getBoundingClientRect().top - 12,
  }),
});
// Two ways around that are always in reach: the menu of tools, and a step back.
const roomButton = (id, title, path) => {
  const b = document.createElement('button');
  b.id = id;
  b.type = 'button';
  b.title = title;
  b.setAttribute('aria-label', title);
  b.innerHTML = '<svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg>';
  return b;
};
const toolsButton = roomButton('allTools', 'Tools', '<rect x="3" y="3" width="5.6" height="5.6" rx="1.4"/><rect x="11.4" y="3" width="5.6" height="5.6" rx="1.4"/><rect x="3" y="11.4" width="5.6" height="5.6" rx="1.4"/><path d="M14.2 11.4v5.6M11.4 14.2h5.6"/>');
const backButton = roomButton('stepBack', 'Step back', '<path d="M3.5 7.5v-4h4M16.5 7.5v-4h-4M3.5 12.5v4h4M16.5 12.5v4h-4"/>');
docks.bar.prepend(toolsButton);
docks.bar.append(backButton);
toolsButton.onclick = () => {
  if (picker.hidden) openPicker();
  else closePicker();
};
backButton.onclick = stepBack;
// Back to the standing view. From there, or with the docks hidden, back far enough to see
// every tool that is out.
function stepBack() {
  if (focus || owner || loading || navigation.size) return;
  controls.settle();
  const loose = live().filter((t) => t.out && t.seat === undefined && !t.api.wall && t.api.bounds().getSize(new V3()).length() < 400);
  const points = loose.flatMap((t) => {
    t.root.updateMatrixWorld(true);
    return focusBoxes(t).flatMap((box) =>
      Array.from({ length: 8 }, (_, i) => new V3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(t.group.matrixWorld)),
    );
  });
  // A million cube dropped beside the docks can swallow the spot where you would stand.
  const buried = (k) => {
    const { eye, target } = standing.sight(k);
    const line = new THREE.Ray(eye, target.clone().sub(eye).normalize());
    return loose.some((t) => focusBoxes(t).some((box) => {
      const near = line.clone().applyMatrix4(t.group.matrixWorld.clone().invert());
      const p = near.intersectBox(box, new V3());
      return box.getSize(new V3()).z > 20 && (box.containsPoint(near.origin) || (p && p.distanceTo(near.origin) < eye.distanceTo(target) * 0.8));
    }));
  };
  if (docks.on && standing.at === null && !buried(docks.facing())) return standing.stand(docks.facing());
  if (docks.on) for (const k of docks.slots) if (docks.occupant(k)) points.push(...docks.points(k));
  if (docks.on && !points.length) points.push(...docks.slots.flatMap((k) => docks.points(k)));
  const eye = camera.position.clone().sub(controls.target);
  const heading = standing.at === null ? Math.atan2(eye.x, -eye.y) : docks.heading(standing.at);
  standing.leave();
  if (!points.length) {
    const home = homePose.position.clone().sub(homePose.target);
    controls.frame(homePose.target.clone(), Math.atan2(home.x, -home.y), STANDING, home.length(), reduced.matches);
    return face(Math.atan2(home.x, -home.y), reduced.matches);
  }
  const top = brand.getBoundingClientRect().bottom + 34,
    bottom = docks.bar.getBoundingClientRect().top - 16;
  const high = (40 * Math.PI) / 180; // steep enough to see over the near docks to the far ones
  const v = fit(camera, points, heading, high, { left: 16, right: innerWidth - 16, top, bottom }, { least: 12 });
  controls.frame(v.target, heading, high, v.distance, reduced.matches);
  face(heading, reduced.matches);
}
// The Garden has one floor, the satin ivory stone. The dark terrazzo was more trouble than it was
// worth (Will, Dec 22), so its switch is gone. Its recipe still opens at ?finish=terrazzo.
function setFinish(name) {
  const now = room.architecture.setFinish(name);
  docks.setFinish?.(now);
  invalidate();
  return now;
}
setFinish(new URLSearchParams(location.search).get('finish') || 'ivory');
// ?gpu shows what the browser's graphics report, and how the room is keeping up, for
// diagnosing a slow or odd display.
if (new URLSearchParams(location.search).has('gpu')) {
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const hi = gl?.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  const label = document.createElement('div');
  label.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;max-width:70vw;padding:6px 9px;border-radius:8px;background:rgba(0,0,0,.72);color:#fff;font:12px/1.35 system-ui,sans-serif;pointer-events:none;white-space:pre-wrap';
  const about = gl
    ? [
        (info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER),
        `fragment highp: ${hi?.precision ? hi.precision + ' bits' : 'none'} · depth ${gl.getParameter(gl.DEPTH_BITS)} bits · memory ${navigator.deviceMemory ?? '?'} GB`,
        navigator.userAgent,
      ]
    : ['No WebGL'];
  const report = () => {
    const { moving, still, frame } = room.pace;
    label.textContent = [
      ...about,
      `${gl.drawingBufferWidth}×${gl.drawingBufferHeight} now · sharpness ${still.toFixed(2)} still, ${moving.toFixed(2)} moving, of ${(devicePixelRatio || 1).toFixed(2)} · ` +
        (frame ? `${frame.toFixed(0)} ms a frame while moving` : 'move the room for a second to time it'),
    ].join('\n');
  };
  if (gl) setInterval(report, 500);
  else label.textContent = about[0];
  document.body.append(label);
}
// A browser can drop the click of a quick tap following a drag, or send it
// to a control that moved into place under a lifted finger. Resolve a button
// tap once on release. Text fields, checkboxes and selects keep native input.
let fingerButton,
  touchFromCanvas = false;
document.addEventListener(
  'pointerdown',
  (e) => {
    if (changingView) return stop(e);
    if (!e.isPrimary) return;
    touchFromCanvas = e.pointerType === 'touch' && e.target === canvas;
    fingerButton = null;
    if (e.pointerType !== 'touch' || owner || navigation.size) return;
    const button = e.composedPath()[0].closest?.('button');
    if (button && !button.disabled) fingerButton = { button, id: e.pointerId, x: e.clientX, y: e.clientY };
  },
  true,
);
document.addEventListener(
  'pointerup',
  (e) => {
    if (fingerButton?.id !== e.pointerId || owner || navigation.size) return;
    const { button, x, y } = fingerButton;
    fingerButton.released = true;
    const box = button.getBoundingClientRect();
    if (
      Math.hypot(e.clientX - x, e.clientY - y) > 10 ||
      e.clientX < box.left ||
      e.clientX > box.right ||
      e.clientY < box.top ||
      e.clientY > box.bottom
    )
      return;
    e.preventDefault();
    button.click();
  },
  true,
);
document.addEventListener(
  'click',
  (e) => {
    // A tap that revealed a toolbar or opened the picker belongs to the
    // canvas, even if the delayed browser click now lands on a new button.
    if ((touchFromCanvas || fingerButton?.released) && e.detail > 0) stop(e);
  },
  true,
);
for (const type of ['pointerup', 'pointercancel']) {
  document.addEventListener(type, (e) => uiHands.delete(e.pointerId), true);
}
function leaveHover() {
  if (!hover) return;
  hover.fire('pointerleave');
  hover.api.leave?.();
  hover = null;
  canvas.style.cursor = '';
}
function hit(e, floorHover = false) {
  const x = e.clientX,
    y = e.clientY;
  const r = ray(x, y);
  const candidates = [];
  const rims = new THREE.Raycaster(r.origin, r.direction);
  for (const t of live()) {
    if (!t.out || t.animating || !t.root.visible) continue;
    const local = r.clone().applyMatrix4(t.group.matrixWorld.clone().invert());
    if (t.api.includes && !t.api.includes(local, x, y)) {
      // Armed free-play blocks can claim bare floor, but actual tool geometry wins.
      if (floorHover && t.api.floorClaim?.(local)) candidates.push({ t, local, dist: Infinity });
      continue;
    }
    const p = local.intersectBox(t.api.bounds(), new V3());
    if (p) candidates.push({ t, local, dist: local.origin.distanceTo(p) });
    else if (t.bed) {
      // Test the actual rim. Expanding the box in all directions also
      // grabs empty floor, especially when the board is close to the eye.
      const [edge] = rims.intersectObjects(t.bed, false);
      if (edge) candidates.push({ t, dist: edge.distance });
    } else if (t.api.includes) {
      // A bead's touch target can extend just beyond the end of its rail.
      candidates.push({ t, dist: Infinity });
    }
  }
  const [front, behind] = candidates.sort((a, b) => a.dist - b.dist);
  // Don't let the empty part of a frosted pane eat a visible cell tap.
  if (behind && front.t.api.bareGlass?.(front.local, x, y) && behind.t.api.directTap?.(x, y)) return behind.t;
  return front?.t;
}
function stop(e) {
  e.preventDefault();
  e.stopImmediatePropagation();
}
// Defer touches until the gesture is unambiguous. A tap on an unselected
// tool reveals its controls. A drag still goes straight to the math piece.
function startMath(hand) {
  const first = hand.pending;
  if (!first) return;
  hand.pending = null;
  select(hand.tool);
  hand.tool.fire('pointerdown', first);
}
function down(e) {
  hint.hidden = true;
  if (!picker.hidden) {
    closePicker();
    blocked.add(e.pointerId);
    canvas.setPointerCapture(e.pointerId);
    return stop(e);
  }
  if (owner?.tool?.api.multi && hit(e) === owner.tool && e.pointerType === 'touch') {
    startMath(owner);
    owner.ids.add(e.pointerId);
    canvas.setPointerCapture(e.pointerId);
    owner.tool.fire('pointerdown', e);
    return stop(e);
  }
  // Fingers rarely land together. A second finger soon after the first,
  // before the first has really dragged anything, means the pair is for the
  // room, even when the first one landed on a tool. A finger that has only
  // been resting on a tool can wait longer for the other.
  const age = e.timeStamp - (owner?.since ?? 0);
  const early = owner?.tool && !owner.tool.api.multi && ((age < 350 && owner.travel < 24) || (age < 1500 && owner.travel < 8));
  const previous = owner?.pending || ((owner?.tool?.api.roomPinch || early) && owner.lastTouch);
  if (previous?.pointerType === 'touch' && e.pointerType === 'touch') {
    // A large instrument can fill the view. Hand the pair to the room's own
    // pan/pinch gesture; a tool that had started is told to let go.
    const first = previous;
    if (!owner.pending) owner.tool.fire(owner.tool.events.pointercancel ? 'pointercancel' : 'pointerup', first);
    owner = null;
    navigation.add(first.pointerId);
    navigation.add(e.pointerId);
    controls.take(first);
    return;
  }
  if (owner || uiHands.size) {
    blocked.add(e.pointerId);
    canvas.setPointerCapture(e.pointerId);
    return stop(e);
  }
  canvas.focus({ preventScroll: true });
  const primary = e.button === 0 && !e.shiftKey && !e.metaKey && !e.ctrlKey;
  if (primary && !navigation.size) {
    const tool = hit(e);
    if (tool) {
      controls.settle();
      // When menus are tucked away, a tap always just shows them. With
      // another menu open, a direct hit on a cell is already an edit.
      const docked = !focus && tool.seat !== undefined;
      const direct = !docked && active && tool.api.directTap?.(e.clientX, e.clientY);
      owner = { tool, id: e.pointerId, ids: new Set([e.pointerId]), pending: e, docked, reveal: active !== tool && !direct, since: e.timeStamp, travel: 0, x0: e.clientX, y0: e.clientY, lastTouch: e };
      canvas.setPointerCapture(e.pointerId);
      if (e.pointerType !== 'touch' && !docked && !owner.reveal) startMath(owner);
      return stop(e);
    }
    let dock = docks.at(e.clientX, e.clientY);
    // A pad is still floor to a hand holding a block. "Stop placing" gives it back to the docks.
    const floorTool = !focus && (dock === undefined || active?.api.floorClaim) ? hit(e, true) : undefined;
    if (floorTool) dock = undefined;
    tap = { x: e.clientX, y: e.clientY, id: e.pointerId, dock, floorTool };
  } else tap = null;
  navigation.add(e.pointerId);
}
function move(e) {
  if (blocked.has(e.pointerId)) return stop(e);
  if (owner) {
    if (e.pointerId === owner.id || owner.ids?.has(e.pointerId)) {
      if (owner.tool && e.pointerId === owner.id) {
        if (e.pointerType === 'touch') owner.lastTouch = e;
        if (owner.since !== undefined) owner.travel = Math.max(owner.travel, Math.hypot(owner.x0 - e.clientX, owner.y0 - e.clientY));
      }
      if (owner.pending) {
        const first = owner.pending;
        const touch = e.pointerType === 'touch';
        const slop = owner.docked || owner.reveal || (owner.tool.api.roomPinch && touch) ? 4 : touch ? 2 : 0.4;
        if (Math.hypot(first.clientX - e.clientX, first.clientY - e.clientY) < slop) return stop(e);
        startMath(owner);
      }
      if (owner.tool) {
        owner.tool.fire('pointermove', e);
      }
      if (owner.swipe && owner.mode === 'turn') {
        // The handle sits in the pinned panel, often above the horizon. A
        // horizontal swipe gives the same turn wherever it is; a phone
        // reaches a half turn within its width.
        turnHand(owner, ((owner.turnX - e.clientX) * Math.PI) / Math.min(640, Math.max(240, innerWidth * 0.75)));
        owner.turnX = e.clientX;
      } else if (owner.move && owner.mode === 'turn') {
        const pt = atFloor(e.clientX, e.clientY),
          c = owner.centre;
        if (pt && pt.distanceTo(camera.position) < controls.getDistance() * 5 && Math.hypot(pt.x - c.x, pt.y - c.y) > 0.5) {
          const a = Math.atan2(pt.y - c.y, pt.x - c.x);
          let d = a - owner.angle;
          while (d > Math.PI) d -= 2 * Math.PI;
          while (d < -Math.PI) d += 2 * Math.PI;
          owner.angle = a;
          turnHand(owner, d);
        }
      } else if (owner.move) {
        const pt = atFloor(e.clientX + owner.offset.x, e.clientY + owner.offset.y);
        if (pt && pt.distanceTo(camera.position) < controls.getDistance() * 5) {
          pt.add(owner.floorOffset);
          owner.move.root.position.set(pt.x, pt.y, floor);
          invalidate();
        }
      }
    }
    return stop(e);
  }
  if (tap) {
    // Small finger wobble on a floor tap cannot start a tiny orbit.
    if (Math.hypot(tap.x - e.clientX, tap.y - e.clientY) <= 5) return stop(e);
    tap = null;
    leaveHover();
  }
  if (!navigation.size && e.pointerType === 'mouse') {
    const t = hit(e, !!active?.api.floorClaim || docks.at(e.clientX, e.clientY) === undefined);
    if (t !== hover) {
      leaveHover();
      hover = t;
    }
    t?.fire('pointermove', e);
  }
}
// A tool let go near another lies against it, anchor to anchor: zero to zero, pivot to pivot, or
// pivot to zero (anchors.js). If the other is seated in a dock, the two now share that dock.
function settleAgainst(t) {
  const mine = shapeOf(t);
  if (!mine) return;
  const others = live().filter((o) => o !== t && o.out && anchorOf(o));
  const fit = layAgainst(mine, others.map(shapeOf));
  if (!fit) return;
  applyStackPose(t, others[fit.index], fit);
  const other = others[fit.index];
  if (other.seat !== undefined) docks.stack(t, other);
}
function applyStackPose(t, o, fit) {
  t.root.position.set(fit.x, fit.y, floor);
  t.root.rotation.z = fit.yaw;
  t.root.updateMatrixWorld(true);
  t.changed = true;
  // Two standing pivots, the Protractor in front of The Dial, also meet at the same height.
  if (t.board && o.board && anchorOf(t).kind === 'pivot' && anchorOf(o).kind === 'pivot') {
    const at = (x) => anchorOf(x).point.clone().applyMatrix4(x.group.matrixWorld).z;
    const low = t.api.bounds().clone().applyMatrix4(t.group.matrix).min.z;
    const lift = Math.max(at(o) - at(t), 0.2 - low);
    t.group.position.z += lift;
    if (t.eyeline !== undefined) t.eyeline += lift;
    t.group.updateMatrix();
    t.root.updateMatrixWorld(true);
  }
}
function up(e) {
  if (blocked.delete(e.pointerId)) return stop(e);
  if (owner?.id === e.pointerId || owner?.ids?.has(e.pointerId)) {
    const hand = owner;
    if (hand.move) {
      hand.move.host.removeAttribute('moving');
      if (hand.ring) {
        scene.remove(hand.ring);
        hand.ring.geometry.dispose();
        hand.ring.material.dispose();
      }
      canvas.style.cursor = '';
      if (e.type === 'pointerup') settleAgainst(hand.move);
      invalidate();
    }
    if (hand.pending && e.type === 'pointerup') {
      if (hand.docked) {
        enterFocus(hand.tool);
      } else if (hand.reveal) {
        select(hand.tool);
        hand.tool.api.revealTap?.(hand.pending);
      } else startMath(hand);
    }
    const t = hand.pending ? null : hand.tool;
    if (owner.ids) owner.ids.delete(e.pointerId);
    if (!owner.ids?.size) owner = null;
    else owner.id = owner.ids.values().next().value;
    if (t) t.fire(e.type === 'pointerup' ? 'pointerup' : t.events.pointercancel ? 'pointercancel' : 'pointerup', e);
    if (focus) {
      invalidate();
      if (focus.exiting) exitFocus();
    }
    return stop(e);
  }
  navigation.delete(e.pointerId);
  if (focus) {
    tap = null;
    if (focus.exiting) exitFocus();
    return;
  }
  if (e.type === 'pointerup' && tap?.id === e.pointerId && !navigation.size &&
      Math.hypot(tap.x - e.clientX, tap.y - e.clientY) <= 5) {
    const base = docks.occupant(tap.dock);
    if (tap.dock !== undefined && (docks.available(tap.dock) || (base && anchorOf(base)))) {
      openPicker(e.clientX, e.clientY, tap.dock);
    } else if (base) {
      select(base);
    } else if (tap.floorTool?.out && hit(e, true) === tap.floorTool) {
      // Bare floor already belongs to the room during the gesture. A genuine
      // tap can still place a block without sending drag/pinch events to it.
      const t = tap.floorTool;
      controls.settle();
      select(t);
      t.fire('pointerdown', e);
      t.fire('pointerup', e);
    } else if (active) {
      controls.settle();
      // Nothing on the floor would bring an empty tool's tray back, so it stays.
      if (!active.api.empty?.()) select(null);
    } else openPicker(e.clientX, e.clientY);
  }
  tap = null;
}
// Two fingers move the view wherever they land: on a readout, a panel or a button as much as on the
// floor. The first finger there waits; if a second joins it, the page's own controls hear nothing more.
let resting;
document.addEventListener(
  'pointerdown',
  (e) => {
    const [target] = e.composedPath(),
      page = target !== canvas;
    if (e.pointerType !== 'touch' || changingView || !picker.hidden || !(page || resting)) return;
    if (!resting && !navigation.size && !owner?.tool) {
      resting = { e, target };
      return;
    }
    if (resting) {
      const first = resting;
      resting = fingerButton = null;
      uiHands.delete(first.e.pointerId);
      if (owner) return;
      first.target.dispatchEvent(new PointerEvent('pointercancel', { pointerId: first.e.pointerId, pointerType: 'touch', bubbles: true, composed: true }));
      navigation.add(first.e.pointerId);
      controls.take(first.e);
    }
    if (!page) return; // the canvas's own listener takes it from here
    down(e);
    if (navigation.has(e.pointerId)) controls.take(e);
    stop(e);
  },
  true,
);
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, (e) => e.pointerId === resting?.e.pointerId && (resting = null), true);
canvas.addEventListener('pointerdown', down, true);
canvas.addEventListener('pointermove', move, true);
canvas.addEventListener('pointerleave', () => {
  if (!owner) leaveHover();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, up, true);
canvas.addEventListener(
  'wheel',
  (e) => {
    if (owner || changingView || !picker.hidden) return stop(e);
    const t = hit(e);
    if (t?.events.wheel && !navigation.size) {
      t.fire('wheel', e);
      stop(e);
    }
  },
  { capture: true, passive: false },
);
// A touchpad swipe or pinch works over the buttons and readouts too, unless what is under it scrolls.
document.addEventListener(
  'wheel',
  (e) => {
    if (e.defaultPrevented || e.target === canvas || owner || changingView || !picker.hidden) return;
    const scrolls = (el) => el instanceof Element && el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY);
    if (e.ctrlKey || !e.composedPath().some(scrolls)) controls.wheel(e);
  },
  { passive: false },
);
document.addEventListener('keydown', (e) => {
  if (owner || navigation.size || e.altKey || e.composedPath()[0].matches?.('input,select,textarea')) return;
  if (e.key === 'Escape') {
    if (!picker.hidden) closePicker();
    else select(null);
    return;
  }
  if (!focus && e.key.toLowerCase() === 'g' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    if (picker.hidden) {
      openPicker();
      lit.el.querySelector('.choice:not([hidden]) > button')?.focus({ preventScroll: true });
    } else closePicker();
    return;
  }
  if (!picker.hidden) return;
  if (e.target === canvas || e.target === document.body) active?.fire('keydown', e);
});

await Promise.all([
  document.fonts.load('600 32px Lexend'),
  fetch(new URL('./instruments.css', import.meta.url))
    .then((r) => r.text())
    .then((s) => styles.replace(s)),
  room.ready,
]);
// Open standing in front of the docks (Will, Dec 22). `?docks=off` opens the bare room, and so
// does the test hook unless it asks for them.
const opening = new URLSearchParams(location.search);
if ((opening.get('docks') ?? (opening.has('test') ? 'off' : 'on')) !== 'off') {
  docks.enable();
  standing.stand(0, true);
  controls.advance(performance.now());
  homePose = takePose(camera, controls);
}
// With the docks out, they and the tools button show the way in.
hint.hidden = docks.on;
if (!docks.on) setTimeout(() => {
  hint.hidden = true;
}, 5000);
requestAnimationFrame(loop);
if (location.search.includes('test')) {
  // Read actual rendered geometry through every ancestor, including the
  // instancing matrix. A local definition alone would miss a scaled tray.
  function unitSample(t) {
    const singles = t.api.unitMeshes?.();
    const mesh = singles?.[0] ?? t.api.unitMesh?.();
    const count = singles?.length ?? mesh?.count;
    if (!count) return null;
    mesh.updateWorldMatrix(true, false);
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox;
    function instance(index) {
      if (singles) {
        singles[index].updateWorldMatrix(true, false);
        return singles[index].matrixWorld.clone();
      }
      const m = new THREE.Matrix4();
      mesh.getMatrixAt(index, m);
      return m.premultiply(mesh.matrixWorld);
    }
    const first = instance(0);
    const center = box.getCenter(new V3()).applyMatrix4(first);
    const edges = ['x', 'y', 'z'].map((axis) => {
      const corner = box.min.clone();
      corner[axis] = box.max[axis];
      return corner.applyMatrix4(first).distanceTo(box.min.clone().applyMatrix4(first));
    });
    const pitch = count > 1 ? center.distanceTo(box.getCenter(new V3()).applyMatrix4(instance(1))) : null;
    const opaque = [mesh.material]
      .flat()
      .every((m) => !m.transparent && m.opacity === 1 && !m.transmission && m.depthWrite);
    return { edges, pitch, opaque, center: center.toArray(), count };
  }
  window.garden = {
    unit: (id) => unitSample(store.get(id)),
    parked: (id) => structuredClone(store.get(id)?.saved),
    room: () => {
      const sun = scene.children.find((o) => o.isDirectionalLight);
      const { left, right, top, bottom, near, far } = sun.shadow.camera;
      const ground = scene.getObjectByName('Shadows');
      return {
        camera: camera.uuid,
        shadow: [...sun.target.position, left, right, top, bottom, near, far, sun.shadow.normalBias],
        floor: ground.scale.toArray(),
      };
    },
    inspect: () => ({
      active: active?.id || null,
      focused: focus?.tool.id || null,
      framing: !!controls.flight,
      camera: [...camera.position, ...camera.quaternion, ...controls.target],
      tools: live().map((t) => ({
        id: t.id,
        out: t.out,
        visible: t.root.visible,
        seat: t.seat ?? null,
        moving: t.animating,
        rect: rect(t),
        state: t.api.save(),
        geometry: t.api.inspect?.(),
        position: t.root.position.toArray(),
        yaw: t.root.rotation.z,
        // World direction of the tool's own up and facing axes, and its world-space extent.
        axes: {
          up: new V3(0, 1, 0).transformDirection(t.group.matrixWorld).toArray(),
          normal: new V3(0, 0, 1).transformDirection(t.group.matrixWorld).toArray(),
        },
        extent: (() => {
          t.root.updateMatrixWorld(true);
          const b = t.api.bounds().clone().applyMatrix4(t.group.matrixWorld);
          return [...b.min.toArray(), ...b.max.toArray()];
        })(),
        handles: {
          move: t.host.shadowRoot.querySelector('.move-grip')?.getBoundingClientRect().toJSON(),
          turn: t.host.shadowRoot.querySelector('.turn-grip')?.getBoundingClientRect().toJSON(),
        },
        scale: t.group.getWorldScale(new V3()).toArray(),
        targets: Object.fromEntries(Object.entries(t.api.targets?.() || {}).map(([k, v]) => [k, t.ctx.screen(v)])),
      })),
    }),
    docks: () => docks.inspect(),
    standing: () => standing.at,
    lit: () => room.lit,
    finish: (name) => (name ? setFinish(name) : room.architecture.finish),
    architecture: () => room.architecture.inspect(),
    world: (x, y, z) => screen(new V3(x, y, z).project(camera)),
    floorAt: (x, y) => controls.floorAt(x, y)?.toArray() ?? null,
    surface: (x, y) => controls.surface(x, y)?.toArray() ?? null,
    hands: () => ({ mode: controls.moves.mode, fingers: controls.moves.fingers }),
    redraw: invalidate,
    pace: () => ({ moving: room.pace.moving, still: room.pace.still, frame: room.pace.frame, ratio: room.renderer.getPixelRatio(), loose: room.loose() }),
    point: (id, ...p) => store.get(id).ctx.screen(new V3(...p)),
  };
}
