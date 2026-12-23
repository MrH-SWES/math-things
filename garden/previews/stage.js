// The stage a tool is filmed on (film.mjs opens it): the real tool module, alone on a clear background,
// in the Garden's own light. The tool lives by the stage's clock, one sixtieth of a second at a time, so
// every take comes out the same however slow the machine is.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { support } from '../support.js';
import { catalog } from '../catalog.js';
import { films } from './films.mjs';

const V3 = THREE.Vector3;
const q = new URLSearchParams(location.search);
const id = q.get('id');
// A tool with no film yet stands still, seen whole: a place to start from.
const film = films[id] ?? { length: 0.1, act() {} };
const entry = catalog.find((c) => c.id === id) ?? { id, tilt: 0 };
// screen: 300 films the tool as if on a screen 300 pixels wide, for one that prints its numbers at a fixed size on
// the glass (Zooming Number Line): they come out big enough for a tile.
const W = film.screen ?? 1440, H = Math.round((W * 880) / 1440), STEP = 1 / 60;
if (film.screen) for (const [k, v] of [['innerWidth', W], ['innerHeight', H]]) Object.defineProperty(window, k, { get: () => v, configurable: true });

// Time, timers and chance all belong to the stage.
let clock = 1000, timers = [], nextTimer = 1;
performance.now = () => clock;
Date.now = () => 1.79e12 + clock;
window.setTimeout = (fn, ms = 0, ...a) => (timers.push({ id: nextTimer, at: clock + Math.max(0, ms), run: () => fn(...a) }), nextTimer++);
window.setInterval = (fn, ms = 0, ...a) => {
  const it = { id: nextTimer, at: clock + ms, run: () => (fn(...a), (it.at = clock + Math.max(1, ms)), timers.push(it)) };
  timers.push(it);
  return nextTimer++;
};
window.clearTimeout = window.clearInterval = (n) => (timers = timers.filter((t) => t.id !== n));
window.requestAnimationFrame = (fn) => window.setTimeout(() => fn(clock), 1);
window.cancelAnimationFrame = window.clearTimeout;
let seed = film.seed ?? 7;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
Object.defineProperty(navigator, 'vibrate', { value: () => true, configurable: true });

// The same light as room.js.
THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio((+(q.get('sharp') ?? 0.5) * 1440) / W);
renderer.setSize(W, H);
renderer.setClearColor(0, 0);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.append(renderer.domElement);
const canvas = renderer.domElement;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.36;
scene.environmentRotation.set(Math.PI / 2, 0, 0);
const sun = new THREE.DirectionalLight(0xfff8ee, 0.9);
const sunDir = new V3(-0.55, -0.42, 1.25).normalize();
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
scene.add(new THREE.HemisphereLight(0xffffff, 0xd6cfc4, 0.38), sun, sun.target);

// Where the camera stands: `from` is [degrees round to the right, degrees up], `look` is [x, y, z, radius] in
// the tool's own units, or a list of [seconds, x, y, z, radius] for a view that travels.
const camera = new THREE.PerspectiveCamera(film.fov ?? 30, W / H, 0.05, 6000);
const target = new V3();
const group = new THREE.Group(), root = new THREE.Group();
root.add(group);
scene.add(root);
const smooth = (k) => k * k * (3 - 2 * k);
function pose(list, t) {
  if (typeof list[0] === 'number') return list;
  const i = list.findIndex((p) => p[0] > t);
  if (i < 0) return list.at(-1).slice(1);
  if (i === 0) return list[0].slice(1);
  const [a, b] = [list[i - 1], list[i]], k = smooth((t - a[0]) / (b[0] - a[0]));
  return a.slice(1).map((v, n) => (n === 3 ? Math.exp(Math.log(v) + (Math.log(b[4]) - Math.log(v)) * k) : v + (b[n + 1] - v) * k));
}
// follow: 2 lets a tool that asks the room for a view (ctx.frame) have it: the camera leaves look and from and flies
// there as the room's camera does (room.js, advance), taking 2 seconds. Asking in start() moves nothing.
let seen, flight, rolling = false;
function fly() {
  const { a, b, start } = flight, p = Math.min(1, (clock - start) / (film.follow * 1000)), k = smooth(p);
  const near = a[3] * (b[3] / a[3]) ** k, along = p === 1 ? 1 : Math.abs(b[3] - a[3]) > 1e-6 ? (near - a[3]) / (b[3] - a[3]) : k;
  return a.map((v, n) => (n === 3 ? near : v + (b[n] - v) * (n < 3 ? along : k)));
}
function aim(t) {
  seen = flight ? fly() : [...pose(film.look, t), ...pose(film.from ?? [-30, 36], t)];
  const [x, y, z, near] = seen;
  const [az, el] = seen.slice(4).map(THREE.MathUtils.degToRad);
  root.updateMatrixWorld(true);
  target.set(x, y, z).applyMatrix4(group.matrixWorld);
  const d = near / Math.sin(THREE.MathUtils.degToRad(camera.fov) / 2);
  camera.position.set(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el)).multiplyScalar(d).add(target);
  camera.near = d / 60;
  camera.far = d * 30;
  camera.up.set(0, 0, 1);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  const r = (film.shade ?? 1.7) * near;
  sun.target.position.copy(target);
  sun.position.copy(target).addScaledVector(sunDir, r * 3);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: r * 7 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = THREE.MathUtils.clamp((0.012 * r) / 12, 0.008, 0.15);
  sun.target.updateMatrixWorld();
}

// What garden.js gives a tool.
const events = {}, hosts = [];
const toScreen = (v) => ({ x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H, behind: v.z > 1 });
const ctx = {
  group, camera, canvas, MAX_ANISO: 8, framing: false, progress: 1,
  on: (type, fn) => (events[type] ??= []).push(fn),
  requestRender() {}, refuse() {}, focus() {}, resetCamera() {},
  frame(point, distance, elevation = Math.PI / 6, { heading = 0, immediate = false } = {}) {
    if (!film.follow || !rolling) return;
    const b = [...point.toArray(), distance * Math.sin(THREE.MathUtils.degToRad(camera.fov) / 2), THREE.MathUtils.radToDeg(heading), THREE.MathUtils.radToDeg(elevation)];
    flight = { a: seen, b, start: immediate ? -Infinity : clock };
  },
  syncBounds: (box) => ground(box),
  project: (p) => p.clone().applyMatrix4(group.matrixWorld).project(camera),
  screen: (p) => toScreen(ctx.project(p)),
  unitsPerPixel: (p) => (2 * Math.max(camera.near, -p.clone().applyMatrix4(group.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z)) / (H * camera.projectionMatrix.elements[5]),
  // A film can ask for the finger-sized handles of Focus: handles: 1 is their size on a 880 pixel screen.
  sizeHandle(o, diameter, pixels, pulse) {
    o.scale.setScalar(Math.max(0.0001, (film.handles ? (ctx.unitsPerPixel(o.position) * pixels * film.handles) / diameter : 1) * (pulse ?? 1)));
  },
  controls(html, css) {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:0;top:0;opacity:0;pointer-events:none';
    document.body.append(host);
    const ui = host.attachShadow({ mode: 'open' });
    ui.innerHTML = '<style>' + (css || '') + '</style>' + html;
    hosts.push(ui);
    return ui;
  },
  eye: () => group.worldToLocal(camera.position.clone()),
  view: () => ctx.eye().sub(group.worldToLocal(target.clone())),
  localRay(c, ndc) {
    c.setFromCamera(ndc, camera);
    c.ray.applyMatrix4(group.matrixWorld.clone().invert());
  },
  hits(c, objects, recursive = false) {
    const r = new THREE.Raycaster();
    r.ray.copy(c.ray).applyMatrix4(group.matrixWorld);
    return r.intersectObjects(objects, recursive);
  },
  nearest(objects, x, y, radius) {
    let closest;
    for (const o of objects) {
      const p = toScreen(o.getWorldPosition(new V3()).project(camera));
      const d = Math.hypot(x - p.x, y - p.y);
      if (!p.behind && d < radius) (closest = o), (radius = d);
    }
    return closest;
  },
};
// Its bed and its stand, as groundTool in garden.js gives them. The floor stays where the first box put it.
const tool = { ...entry, group };
let shell, lift;
function ground(box) {
  if (shell?.equals(box)) return;
  shell = box.clone();
  if (!entry.tilt && lift !== undefined) return;
  for (const part of tool.bed || []) group.remove(part);
  support(tool, box);
  group.rotation.x = entry.tilt;
  lift ??= (tool.lift || 0) - (box.min.z * Math.cos(entry.tilt) + box.min.y * Math.sin(entry.tilt)) + (entry.board ? Math.max(2, (box.max.y - box.min.y) * 0.14) : 0);
  group.position.z = lift;
  group.updateMatrix();
}

await Promise.all([600, 800, 700, 500].map((w) => document.fonts.load(w + ' 32px Lexend')));
await document.fonts.ready;
const { mount } = await import('../tools/' + id + '.js');
const whole = !film.look && (film.look = [0, 0, 0, 10]);
aim(0);
const api = mount(ctx);
ground(api.bounds());
if (whole) {
  const box = api.bounds(), c = box.getCenter(new V3());
  film.look = [c.x, c.y, c.z, (box.getSize(new V3()).length() / 2) * 0.9];
}
aim(0);
// A shadow catcher under the tool.
const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: 0x2b2116, opacity: film.shadow ?? 0.2 }));
floor.scale.setScalar(400);
floor.position.z = 0.001;
floor.receiveShadow = true;
floor.visible = film.floor !== false;
scene.add(floor);

// What a film can do. A place is a name from the tool's own targets(), a point [x, y, z] or a Vector3 in the
// tool's units, an object in it, a place on the screen {clientX, clientY}, or a function that gives one of these.
const spot = (place) => {
  if (typeof place === 'function') return spot(place());
  if (place?.clientX !== undefined) return place;
  if (typeof place === 'string' || typeof place === 'number') {
    const p = api.targets()[place];
    if (!p) throw new Error(id + ' has no target ' + place + ': ' + Object.keys(api.targets()).join(' '));
    return spot(p);
  }
  root.updateMatrixWorld(true);
  return place.isObject3D ? place.getWorldPosition(new V3()) : (Array.isArray(place) ? new V3(...place) : place.clone()).applyMatrix4(group.matrixWorld);
};
const glass = (s) => {
  if (!s.isVector3) return s;
  const p = toScreen(s.clone().project(camera));
  return { clientX: p.x, clientY: p.y };
};
const at = (place) => glass(spot(place));
const fire = (type, e = {}) => {
  root.updateMatrixWorld(true);
  for (const fn of events[type] || []) fn({ pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: 0, clientY: 0, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false, target: canvas, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {}, ...e });
};
const el = (name) => {
  for (const ui of hosts) {
    const b = ui.getElementById(name) ?? (() => { try { return ui.querySelector(name); } catch { return null; } })();
    if (b) return b;
  }
  throw new Error(id + ' has no control ' + name);
};
const tap = (place, more) => { const p = { ...at(place), ...more }; fire('pointerdown', p); fire('pointerup', p); };
// Hold `from`, move to `to` and let go. As a cue with a length it happens over that time: [0.4, pull('a', 'b'), 0.8].
// `via` bends the way there: a list of places to pass through. `rest` is the share of the time spent waiting before letting go.
const pull = (from, to, { via = [], ease = smooth, rest = 0.12, more } = {}) => {
  let spots, last;
  return (k) => {
    const first = !spots;
    spots ??= [from, ...via, to].map(spot);
    const way = spots.map(glass); // the camera may be travelling
    if (first) fire('pointerdown', { ...way[0], ...more });
    const s = ease(Math.min(1, k / (1 - rest))) * (way.length - 1), i = Math.min(way.length - 2, Math.floor(s)), f = s - i;
    last = { clientX: way[i].clientX + (way[i + 1].clientX - way[i].clientX) * f, clientY: way[i].clientY + (way[i + 1].clientY - way[i].clientY) * f, ...more };
    fire('pointermove', last);
    if (k >= 1) (fire('pointerup', last), (spots = null));
  };
};
const drag = (from, to, more) => { const go = pull(from, to, { rest: 0, ...more }); for (let i = 1; i <= 12; i++) go(i / 12); };
const press = (name) => el(name).click();
const key = (k, more = {}) => fire('keydown', { key: k, ...more });
const type = (name, value) => {
  const box = el(name);
  box.focus?.();
  box.value = value;
  for (const kind of ['input', 'change']) box.dispatchEvent(new Event(kind, { bubbles: true }));
  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
};
function step(seconds) {
  clock += seconds * 1000;
  const due = timers.filter((t) => t.at <= clock).sort((a, b) => a.at - b.at);
  timers = timers.filter((t) => t.at > clock);
  for (const t of due) t.run();
  root.updateMatrixWorld(true);
  api.tick?.(clock, seconds, true);
  ground(api.bounds());
}
const settle = (seconds = 4) => { for (let i = 0; i < seconds * 60; i++) step(STEP); };
const act = film.act({ id, api, ctx, group, scene, camera, THREE, V3, at, tap, pull, drag, press, key, type, el, fire, settle, step, hosts, mute: (...o) => o.forEach((x) => (x.visible = false)) }) ?? {};
await act.start?.();
settle();
const cues = (act.cues ?? []).map(([when, run, length = 0]) => ({ when, run, length })).sort((a, b) => a.when - b.when);
let t = 0, owed = 0;
rolling = true;
// Play up to `seconds` and draw what the camera sees.
window.frame = (seconds) => {
  while (t < seconds - 1e-6) {
    aim(t);
    for (const c of cues) {
      if (c.done || c.when > t + 1e-6) continue;
      if (!c.length) (c.run(), (c.done = true));
      else {
        const k = Math.min(1, (t - c.when) / c.length + STEP / c.length);
        c.run(k);
        c.done = k >= 1;
      }
    }
    // pace: 2 plays a slow machine at twice its speed, the way a film is speeded up. Its steps are the same.
    for (owed += film.pace ?? 1; owed >= 1 - 1e-6; owed--) step(STEP);
    t += STEP;
  }
  aim(t);
  api.prepare?.();
  api.project?.();
  root.updateMatrixWorld(true);
  // Drawing uses up chance too (three.js names things with it). Keep that out of the tool's own rolls.
  const rolls = seed;
  renderer.render(scene, camera);
  seed = rolls;
  return (film.labels ? inked(film.labels) : canvas).toDataURL('image/png');
};
// Some tools print the numbers on their pieces as HTML laid over the picture (Partial Quotients). A film that asks
// for them, labels: '#labels', gets that text drawn where the tool puts it, in its own size and colour.
const sheet = document.createElement('canvas');
const inks = { '--text-main': '#1d1d1f', '--text-gray': '#86868b', '--text-light': '#86868b' };
function inked(selector) {
  sheet.width = canvas.width;
  sheet.height = canvas.height;
  const pen = sheet.getContext('2d');
  pen.drawImage(canvas, 0, 0);
  pen.scale(canvas.width / W, canvas.height / H);
  for (const layer of hosts.flatMap((ui) => [...ui.querySelectorAll(selector)])) {
    layer.style.fontFamily = 'Lexend, sans-serif';
    for (const [k, v] of Object.entries(inks)) layer.style.setProperty(k, v);
  }
  api.project?.();
  for (const layer of hosts.flatMap((ui) => [...ui.querySelectorAll(selector)])) {
    const words = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT), range = document.createRange();
    while (words.nextNode()) {
      const node = words.currentNode, text = node.data.trim(), css = getComputedStyle(node.parentElement);
      if (!text) continue;
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      let alpha = 1;
      for (let e = node.parentElement; e && e !== layer; e = e.parentElement) alpha *= +getComputedStyle(e).opacity;
      pen.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      pen.globalAlpha = alpha;
      pen.fillStyle = css.color;
      const m = pen.measureText(text);
      pen.fillText(text, box.left, (box.top + box.bottom + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
    }
  }
  return sheet;
}
// For working out a film: what the tool holds, where its handles are, and what its buttons are called.
window.look = () => ({
  bounds: [api.bounds().min.toArray(), api.bounds().max.toArray()].map((v) => v.map((n) => +n.toFixed(2))),
  state: api.save?.(),
  targets: Object.fromEntries(Object.entries(api.targets?.() ?? {}).map(([k, v]) => [k, v.toArray().map((n) => +n.toFixed(2))])),
  controls: hosts.flatMap((ui) => [...ui.querySelectorAll('button, input, select')].map((b) => (b.id ? '#' + b.id : b.className ? '.' + b.className : b.tagName) + ' ' + (b.title || b.getAttribute('aria-label') || b.textContent.trim()).slice(0, 40))),
  keys: Object.keys(events),
});
window.ready = true;
