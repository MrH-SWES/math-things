import * as THREE from 'three';
import { createRoom, floor } from './room.js';
import { support } from './support.js';
import { place } from './placement.js';
import { catalog } from './catalog.js';

const V3 = THREE.Vector3,
  clamp = THREE.MathUtils.clamp;
const canvas = document.querySelector('canvas');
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
const reduced = matchMedia('(prefers-reduced-motion:reduce)');
const styles = new CSSStyleSheet();
const store = new Map();
const live = () => [...store.values()].filter((t) => t.root.parent);
let active,
  dirty = true,
  loading = false;
const invalidate = () => {
  dirty = true;
};
const sizes = new ResizeObserver(invalidate);
canvas.addEventListener('webglcontextrestored', invalidate);
controls.addEventListener('change', invalidate);
window.addEventListener('resize', () => {
  room.resize();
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
      settle();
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
    const centre = screen(t.root.position.clone().project(camera));
    // With a very wide board the centre may lie past a screen edge.
    // Anchor to visible floor, preserving the offset from the tool.
    if (centre.behind || centre.x < 0 || centre.x > innerWidth || centre.y < 0 || centre.y > innerHeight) {
      centre.x = innerWidth / 2;
      centre.y = innerHeight / 2;
    }
    const anchor = atFloor(centre.x, centre.y);
    if (!anchor) return;
    const box = accessory.getBoundingClientRect();
    owner = {
      move: t,
      id: e.pointerId,
      offset: { x: centre.x - e.clientX, y: centre.y - e.clientY },
      floorOffset: t.root.position.clone().sub(anchor),
      gripOffset: { x: box.left - e.clientX, y: box.top - e.clientY },
      gripPosition: { x: box.left, y: box.top },
    };
    host.setAttribute('moving', '');
    canvas.style.cursor = 'grabbing';
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  const put = document.createElement('button');
  put.className = 'put-away';
  put.title = 'Put away ' + t.name;
  put.setAttribute('aria-label', put.title);
  put.innerHTML =
    '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15"/></svg>';
  put.onclick = () => dismiss(t);
  strip.append(put);
  const toolbar = document.createElement('div');
  toolbar.className = 'toolbar';
  toolbar.append(grip, strip);
  accessory.append(toolbar);
  for (const el of ui.querySelectorAll('.record,.quantity,.problem,.estimate,.typer,.steppers,.dock,#equations')) {
    if (el.closest('.strip')) continue;
    if (el.id === 'record' && /^(fair-share|partial-quotients)/.test(t.id)) {
      t.record = el;
      el.classList.add('slate');
      continue;
    }
    (el.matches('.steppers,.dock,.typer,#equations') ? under : accessory).append(el);
  }
  ui.append(accessory, under);
  for (const el of [accessory, under, t.record]) if (el) sizes.observe(el);

  for (const type of ['click', 'input', 'change', 'submit'])
    ui.addEventListener(type, () => {
      t.changed = true;
      invalidate();
    });
  document.body.append(host);
  return ui;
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
    requestRender() {
      t.changed = true;
      invalidate();
    },
    project: (p) => p.clone().applyMatrix4(group.matrixWorld).project(camera),
    screen: (p) => screen(ctx.project(p)),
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

function rect(t, box = t.api.bounds()) {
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
  for (let i = 0; i < 8; i++) {
    const p = new V3(
      i & 1 ? box.max.x : box.min.x,
      i & 2 ? box.max.y : box.min.y,
      i & 4 ? box.max.z : box.min.z,
    ).applyMatrix4(localToEye);
    corners.push(p);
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
async function summon(spec) {
  if (loading || owner) return;
  loading = true;
  try {
    const t = store.get(spec.id) ?? (await mount(spec));
    if (t.out) {
      dismiss(t);
      return;
    }
    groundTool(t, t.api.bounds());
    place(
      t,
      live().filter((o) => o !== t && o.out),
      { camera, controls, rect, visible, atFloor, space: clearances(t) },
    );
    t.out = true;
    t.changed = true;
    t.host.hidden = true;
    scene.add(t.root);
    select(t);
    animate(t);
  } finally {
    loading = false;
  }
}
function animate(t) {
  t.begin = performance.now();
  t.from = t.progress;
  t.height = t.api.bounds().getSize(new V3()).applyQuaternion(t.group.quaternion).z + (t.lift || 0) + 0.1;
  t.animating = true;
  invalidate();
}
function dismiss(t) {
  if (owner || !t.out) return;
  if (hover === t) leaveHover();
  t.host.shadowRoot.activeElement?.blur();
  t.saved = structuredClone(t.api.save());
  t.out = false;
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
  const a = rect(t);
  if (t.api.top) a.top = t.api.top();
  t.host.hidden = !visible(a);
  if (t.host.hidden) return;
  // Projected labels are on the printed side only.
  t.host.toggleAttribute('back', !!t.tilt && t.ctx.eye().z < 0);
  t.api.project?.();
  for (const el of [t.accessory, t.under]) {
    const w = el.offsetWidth,
      h = el.offsetHeight;
    if (!w) continue;
    const s = Math.min(1, (innerWidth - 12) / w);
    const above = el === t.accessory;
    if (above && owner?.move === t) {
      el.style.left = owner.gripPosition.x + 'px';
      el.style.top = owner.gripPosition.y + 'px';
      continue;
    }
    const beside =
      above &&
      a.top < h * s + 20 &&
      sideSpace(
        a,
        w * s,
        h * s,
        live()
          .filter((o) => o !== t && o.out)
          .map((o) => rect(o)),
      );
    el.style.scale = s;
    el.style.left = (beside ? beside.l : clamp(a.x - (w * s) / 2, 5, innerWidth - w * s - 5)) + 'px';
    el.style.top =
      (beside ? beside.top : clamp(above ? a.top - 14 - h * s : a.b + 14, 6, innerHeight - h * s - 6)) + 'px';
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
    el.style.left = clamp(recordX, 8, innerWidth - w - 8) + 'px';
    el.style.top = clamp(side ? a.y - h / 2 : below, 8, innerHeight - h - 8) + 'px';
  }
}

let last = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.033, Math.max(0, (now - last) / 1000));
  last = now;
  if (!owner && controls.update()) dirty = true;
  const all = live();
  for (const t of all) {
    if (t.animating) {
      stepReveal(t, now);
      dirty = true;
    }
    const change = t.changed;
    t.changed = false;
    if (t.api.tick?.(now, dt, change) || change) dirty = true;
    if (change) groundTool(t, t.api.bounds());
  }
  if (!dirty) return;
  dirty = false;
  const bounds = new THREE.Box3();
  for (const t of all) {
    t.root.updateMatrixWorld();
    t.api.prepare?.();
    bounds.union(t.api.bounds().clone().applyMatrix4(t.group.matrixWorld));
  }
  room.render(bounds);
  for (const t of all) if (t.out && !t.animating) project(t);
}

// Some browsers deliver a compatibility click to the element newly under
// a finger after touchend. A floor tap must never select a new thumbnail.
let pressedChoice;
picker.addEventListener('pointerdown', (e) => {
  pressedChoice = e.target.closest('button');
});
function closePicker() {
  pressedChoice = null;
  picker.hidden = true;
  for (const t of live()) t.host.inert = t !== active;
  canvas.focus({ preventScroll: true });
}
function openPicker(x = innerWidth / 2, y = innerHeight / 2) {
  if (owner || loading) return;
  settle();
  leaveHover();
  hint.hidden = true;
  for (const t of live()) t.host.inert = true;
  for (const button of picker.children) {
    const out = !!store.get(button.dataset.id)?.out;
    button.setAttribute('aria-pressed', out);
    button.title = (out ? 'Put away ' : '') + button.textContent;
  }
  picker.hidden = false;
  const w = picker.offsetWidth,
    h = picker.offsetHeight;
  picker.style.left = clamp(x - w / 2, 6, innerWidth - w - 6) + 'px';
  picker.style.top = clamp(y - h / 2, 6, innerHeight - h - 6) + 'px';
}
for (const entry of catalog) {
  const button = document.createElement('button');
  button.dataset.id = entry.id;
  button.textContent = entry.name;
  const img = new Image();
  img.alt = '';
  img.draggable = false;
  img.src = './thumbnails/' + entry.id + '.webp';
  button.prepend(img);
  button.onclick = (event) => {
    if (event.detail && pressedChoice !== button) return;
    closePicker();
    summon(entry).catch((e) => {
      console.error(e);
      document.querySelector('#notice').textContent = 'Could not open ' + entry.name;
    });
  };
  picker.append(button);
}

// Capture phase runs before OrbitControls. Ownership lasts through pointerup,
// even if a finger leaves a rail, passes over a different tool or is cancelled.
let owner, tap, hover;
const navigation = new Set(),
  blocked = new Set(),
  uiHands = new Set();
// A browser can drop the click of a quick tap following a drag, or send it
// to a control that moved into place under a lifted finger. Resolve a button
// tap once on release. Text fields, checkboxes and selects keep native input.
let fingerButton,
  touchFromCanvas = false;
document.addEventListener(
  'pointerdown',
  (e) => {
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
function hit(e) {
  const x = e.clientX,
    y = e.clientY;
  const r = ray(x, y);
  const candidates = [];
  const rims = new THREE.Raycaster(r.origin, r.direction);
  for (const t of live()) {
    if (!t.out || t.animating) continue;
    const local = r.clone().applyMatrix4(t.group.matrixWorld.clone().invert());
    if (t.api.includes && !t.api.includes(local, x, y)) continue;
    const p = local.intersectBox(t.api.bounds(), new V3());
    if (p) candidates.push({ t, dist: local.origin.distanceTo(p) });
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
  return candidates.sort((a, b) => a.dist - b.dist)[0]?.t;
}
function stop(e) {
  e.preventDefault();
  e.stopImmediatePropagation();
}
// The pinned OrbitControls release stores damping as pending deltas. Drop
// residual momentum when a hand settles on a tool or calls up the picker.
function settle() {
  controls._sphericalDelta.set(0, 0, 0);
  controls._panOffset.set(0, 0, 0);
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
  if (owner?.pending?.pointerType === 'touch' && e.pointerType === 'touch') {
    // A large instrument can fill the view. Hand the untouched pair to
    // the room's own dolly/pan gesture without sending either point to it.
    const first = owner.pending;
    owner = null;
    navigation.add(first.pointerId);
    navigation.add(e.pointerId);
    controls._onPointerDown(first);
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
      settle();
      owner = { tool, id: e.pointerId, ids: new Set([e.pointerId]), pending: e, reveal: active !== tool };
      canvas.setPointerCapture(e.pointerId);
      if (e.pointerType !== 'touch' && !owner.reveal) startMath(owner);
      return stop(e);
    }
    tap = { x: e.clientX, y: e.clientY, id: e.pointerId };
  } else tap = null;
  navigation.add(e.pointerId);
}
function move(e) {
  if (blocked.has(e.pointerId)) return stop(e);
  if (owner) {
    if (e.pointerId === owner.id || owner.ids?.has(e.pointerId)) {
      if (owner.pending) {
        const first = owner.pending;
        if (Math.hypot(first.clientX - e.clientX, first.clientY - e.clientY) < (owner.reveal ? 4 : 0.4)) return stop(e);
        startMath(owner);
      }
      if (owner.tool) owner.tool.fire('pointermove', e);
      if (owner.move) {
        const pt = atFloor(e.clientX + owner.offset.x, e.clientY + owner.offset.y);
        if (pt && pt.distanceTo(camera.position) < controls.getDistance() * 5) {
          pt.add(owner.floorOffset);
          owner.move.root.position.set(pt.x, pt.y, floor);
          owner.gripPosition.x = e.clientX + owner.gripOffset.x;
          owner.gripPosition.y = e.clientY + owner.gripOffset.y;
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
  }
  if (!navigation.size && e.pointerType === 'mouse') {
    const t = hit(e);
    if (t !== hover) {
      leaveHover();
      hover = t;
    }
    t?.fire('pointermove', e);
  }
}
function up(e) {
  if (blocked.delete(e.pointerId)) return stop(e);
  if (owner?.id === e.pointerId || owner?.ids?.has(e.pointerId)) {
    const hand = owner;
    if (hand.move) {
      hand.move.host.removeAttribute('moving');
      canvas.style.cursor = '';
      invalidate();
    }
    if (hand.pending && e.type === 'pointerup') {
      if (hand.reveal) select(hand.tool);
      else startMath(hand);
    }
    const t = hand.pending ? null : hand.tool;
    if (owner.ids) owner.ids.delete(e.pointerId);
    if (!owner.ids?.size) owner = null;
    else owner.id = owner.ids.values().next().value;
    if (t) t.fire(e.type === 'pointerup' ? 'pointerup' : t.events.pointercancel ? 'pointercancel' : 'pointerup', e);
    return stop(e);
  }
  navigation.delete(e.pointerId);
  if (e.type === 'pointerup' && tap?.id === e.pointerId && !navigation.size) {
    if (active) {
      settle();
      select(null);
    } else openPicker(e.clientX, e.clientY);
  }
  tap = null;
}
canvas.addEventListener('pointerdown', down, true);
canvas.addEventListener('pointermove', move, true);
canvas.addEventListener('pointerleave', () => {
  if (!owner) leaveHover();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, up, true);
canvas.addEventListener(
  'wheel',
  (e) => {
    if (owner || !picker.hidden) return stop(e);
    const t = hit(e);
    if (t?.events.wheel && !navigation.size) {
      t.fire('wheel', e);
      stop(e);
    }
  },
  { capture: true, passive: false },
);
document.addEventListener('keydown', (e) => {
  if (owner || navigation.size || e.altKey || e.composedPath()[0].matches?.('input,select,textarea')) return;
  if (e.key === 'Escape') {
    if (!picker.hidden) closePicker();
    else select(null);
    return;
  }
  if (e.key.toLowerCase() === 'g' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    if (picker.hidden) {
      openPicker();
      picker.firstChild.focus();
    } else closePicker();
    return;
  }
  if (!picker.hidden) return;
  if (e.target === canvas || e.target === document.body) active?.fire('keydown', e);
});

await Promise.all([
  document.fonts.load('600 32px Lexend'),
  fetch('./instruments.css')
    .then((r) => r.text())
    .then((s) => styles.replace(s)),
]);
hint.hidden = false;
setTimeout(() => {
  hint.hidden = true;
}, 5000);
requestAnimationFrame(loop);
if (location.search.includes('test')) {
  // Read actual rendered geometry through every ancestor, including the
  // instancing matrix. A local definition alone would miss a scaled tray.
  function unitSample(t) {
    const mesh = t.api.unitMesh?.();
    if (!mesh?.count) return null;
    mesh.updateWorldMatrix(true, false);
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox;
    function instance(index) {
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
    const pitch = mesh.count > 1 ? center.distanceTo(box.getCenter(new V3()).applyMatrix4(instance(1))) : null;
    return { edges, pitch, center: center.toArray(), count: mesh.count };
  }
  window.garden = {
    unit: (id) => unitSample(store.get(id)),
    parked: (id) => structuredClone(store.get(id)?.saved),
    inspect: () => ({
      active: active?.id || null,
      camera: [...camera.position, ...camera.quaternion, ...controls.target],
      tools: live().map((t) => ({
        id: t.id,
        out: t.out,
        moving: t.animating,
        rect: rect(t),
        state: t.api.save(),
        position: t.root.position.toArray(),
        scale: t.group.getWorldScale(new V3()).toArray(),
        targets: Object.fromEntries(Object.entries(t.api.targets?.() || {}).map(([k, v]) => [k, t.ctx.screen(v)])),
      })),
    }),
    redraw: invalidate,
    point: (id, ...p) => store.get(id).ctx.screen(new V3(...p)),
  };
}
