// Targeted checks for the gesture pass: pan vs orbit vs pinch, moving, turning
// and recalling a tool, and the two upright Boards at the shared unit scale.
// Real pointer/touch input over the Chrome DevTools protocol; no Playwright needed.
//   node garden/tests/gestures.mjs [--offline]      (CHROME=/path/to/chrome, OUTPUT=dir for screenshots)
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  const path = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const file = path.endsWith('/') ? join(path, 'index.html') : path;
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
  } catch {
    res.writeHead(404).end();
  }
});
const offline = process.argv.includes('--offline');
if (!offline) await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = offline
  ? new URL('../Tool-Garden.html?test', import.meta.url).href
  : 'http://127.0.0.1:' + server.address().port + '/index.html?test';
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(
  process.env.CHROME || '/usr/bin/chromium',
  [
    '--headless=new', '--no-sandbox', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--remote-debugging-port=' + port, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'gg-')),
    'about:blank',
  ],
  { stdio: 'ignore' },
);
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
let targets;
for (let i = 0; i < 60 && !targets; i++) {
  try {
    targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  } catch {
    await sleep(250);
  }
}
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((ok) => (ws.onopen = ok));
let seq = 0;
const waiting = new Map();
const logs = [];
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) waiting.get(m.id)?.(m);
  else if (m.method === 'Runtime.exceptionThrown') logs.push(m.params.exceptionDetails.exception?.description || 'exception');
};
const send = (method, params = {}) =>
  new Promise((ok, no) => {
    const id = ++seq;
    waiting.set(id, (m) => (m.error ? no(new Error(method + ': ' + m.error.message)) : ok(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
const ev = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'evaluate failed');
  return r.result.value;
};
await send('Runtime.enable');
await send('Page.enable');

let failures = 0,
  touch = false,
  W = 0,
  H = 0;
const ids = {
  volume: 'volume-space',
  array: 'array-architect-3d',
  division: 'division-architect-3d',
};
async function open(width, height, isTouch) {
  touch = isTouch;
  W = width;
  H = height;
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: isTouch });
  await send('Emulation.setTouchEmulationEnabled', { enabled: isTouch });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await send('Page.navigate', { url });
  for (let i = 0; i < 80; i++) {
    if (await ev('!!window.garden').catch(() => false)) break;
    await sleep(250);
  }
  await sleep(300);
}
const view = () => ev('JSON.stringify(window.garden.inspect())').then(JSON.parse);
const tool = async (id) => (await view()).tools.find((t) => t.id === id);
const parked = (id) => ev(`JSON.stringify(window.garden.parked(${JSON.stringify(id)}))`).then(JSON.parse);
// Spherical position of the camera about its target: the quantities orbit, pan and zoom change differently.
function sphere(v) {
  const [x, y, z, , , , , tx, ty, tz] = v.camera;
  const d = [x - tx, y - ty, z - tz];
  const r = Math.hypot(...d);
  return { r, az: Math.atan2(d[1], d[0]), el: Math.asin(d[2] / r), target: [tx, ty, tz] };
}
const cameraOf = (v) => v.camera.slice(0, 3).concat(v.camera.slice(7));

const mouse = (type, x, y, button = 'left', buttons = 0, modifiers = 0) =>
  send('Input.dispatchMouseEvent', { type, x, y, button, buttons, modifiers, clickCount: 1 });
const fingers = (type, pts) =>
  send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(({ x, y }, i) => ({ x, y, id: i + 1 })) });
async function drag(a, b, button = 'left', modifiers = 0) {
  const steps = 8;
  if (touch) {
    await fingers('touchStart', [a]);
    for (let i = 1; i <= steps; i++)
      await fingers('touchMove', [{ x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps }]);
    await fingers('touchEnd', []);
  } else {
    const mask = button === 'right' ? 2 : 1;
    await mouse('mouseMoved', a.x, a.y);
    await mouse('mousePressed', a.x, a.y, button, mask, modifiers);
    for (let i = 1; i <= steps; i++)
      await mouse('mouseMoved', a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps, button, mask, modifiers);
    await mouse('mouseReleased', b.x, b.y, button, 0, modifiers);
  }
  await sleep(700); // let damping settle
}
// Two fingers: path(i) gives both points at step i of 8.
async function twoFingers(path) {
  await fingers('touchStart', path(0));
  for (let i = 1; i <= 8; i++) await fingers('touchMove', path(i / 8));
  await fingers('touchEnd', []);
  await sleep(700);
}
async function tap(x, y) {
  if (touch) {
    await fingers('touchStart', [{ x, y }]);
    await fingers('touchEnd', []);
  } else {
    await mouse('mouseMoved', x, y);
    await mouse('mousePressed', x, y, 'left', 1);
    await mouse('mouseReleased', x, y, 'left', 0);
  }
  await sleep(250);
}
const centre = (r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
async function summon(id) {
  const before = (await view()).tools.find((t) => t.id === id);
  if (await ev(`document.querySelector('#picker').hidden`)) {
    // One floor tap hides controls; the next opens the picker.
    if ((await view()).active) await tap(5, H - 5);
    await tap(5, H - 5);
  }
  assert.equal(await ev(`document.querySelector('#picker').hidden`), false, 'picker did not open');
  const r = await ev(`JSON.stringify(document.querySelector('#picker button[data-id="${id}"]').getBoundingClientRect())`);
  await tap(...Object.values(centre(JSON.parse(r))).slice(0, 2));
  for (let i = 0; i < 40; i++) {
    const t = await tool(id);
    if (!before && t && !t.moving) break;
    if (before && !t) break;
    await sleep(100);
  }
  await sleep(150);
}
const shot = async (name) => {
  if (!process.env.OUTPUT) return;
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(process.env.OUTPUT, (touch ? 'touch-' : 'mouse-') + name + '.png'), Buffer.from(data, 'base64'));
};
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (±${tol})`);

// Drag, then hold still before letting go, so a flick cannot add a glide.
async function grab(a, b) {
  const steps = 8;
  if (touch) {
    await fingers('touchStart', [a]);
    for (let i = 1; i <= steps; i++)
      await fingers('touchMove', [{ x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps }]);
    await sleep(150);
    await fingers('touchEnd', []);
  } else {
    await mouse('mouseMoved', a.x, a.y);
    await mouse('mousePressed', a.x, a.y, 'left', 1);
    for (let i = 1; i <= steps; i++) await mouse('mouseMoved', a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps, 'left', 1);
    await sleep(150);
    await mouse('mouseReleased', b.x, b.y, 'left', 0);
  }
  await sleep(400);
}
const floorAt = (p) => ev(`JSON.stringify(window.garden.floorAt(${p.x}, ${p.y}))`).then(JSON.parse);
const onScreen = (P) => ev(`JSON.stringify(window.garden.world(${P.join(',')}))`).then(JSON.parse);
async function stillUnder(P, p, label, tol = 2) {
  const s = await onScreen(P);
  assert.ok(Math.hypot(s.x - p.x, s.y - p.y) <= tol, `${label}: floor point drifted from the finger (${s.x.toFixed(1)}, ${s.y.toFixed(1)}) vs (${p.x}, ${p.y})`);
}
async function panVsOrbit() {
  await summon(ids.volume);
  const before = await view();
  assert.equal(before.active, ids.volume);
  const s0 = sphere(before);
  const a = { x: W * 0.09, y: H * 0.78 }, b = { x: W * 0.22, y: H * 0.74 };
  const checkPan = async (prev, label) => {
    const v = await view(), s = sphere(v);
    assert.ok(Math.hypot(...s.target.map((n, i) => n - prev.target[i])) > 0.5, label + ' did not pan');
    near(s.r, prev.r, 1e-6, label + ' distance');
    near(s.az, prev.az, 1e-6, label + ' azimuth');
    near(s.el, prev.el, 1e-6, label + ' elevation');
    assert.equal(v.active, ids.volume, 'a drag hid the controls');
    assert.equal(await ev('document.querySelector("#picker").hidden'), true, 'a drag opened the picker');
    assert.deepEqual(v.tools[0].state, before.tools[0].state);
    return s;
  };
  const checkOrbit = async (prev, label) => {
    for (const key of ['g', 'Escape']) {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key });
    }
    const s = sphere(await view());
    assert.ok(Math.abs(s.az - prev.az) > 0.05, label + ' did not orbit');
    assert.deepEqual(s.target, prev.target, label + ' moved the target');
    near(s.r, prev.r, 1e-6, label + ' keeps distance');
    return s;
  };
  // One finger or the left button grabs the floor: the spot stays under it.
  const P = await floorAt(a);
  assert.ok(P, 'no floor under the drag');
  await grab(a, b);
  await stillUnder(P, b, 'floor grab');
  let s = await checkPan(s0, touch ? 'one finger' : 'left-drag');
  if (touch) {
    // Two fingers sliding sideways together slide the floor.
    const mid0 = { x: W * 0.2, y: H * 0.72 }, shift = Math.min(90, W * 0.2);
    const M = await floorAt(mid0);
    await twoFingers((f) => [-40, 40].map((dx) => ({ x: mid0.x + dx + f * shift, y: mid0.y })));
    await stillUnder(M, { x: mid0.x + shift, y: mid0.y }, 'two-finger slide', 3);
    s = await checkPan(s, 'two fingers');
    // A slow start and uneven travel should not be mistaken for a pinch.
    // Keep the pair clear of the Docks bar on a landscape phone.
    await twoFingers((f) => [
      { x: W * 0.09 + (f === 0.125 ? 1.5 : f * 56), y: H * 0.79 - f * 6 },
      { x: W * 0.09 + 70 + (f === 0.125 ? 1.5 : f * 63), y: H * 0.79 - f * 4 },
    ]);
    const panned = await checkPan(s, 'uneven pair');
    // A pinch zooms about the fingers and does not turn or tilt.
    const pinchAt = { x: W / 2, y: H * 0.7 };
    const Z = await floorAt(pinchAt);
    await twoFingers((f) => [
      { x: pinchAt.x - 40 - f * 60, y: pinchAt.y },
      { x: pinchAt.x + 40 + f * 60, y: pinchAt.y },
    ]);
    const s3 = sphere(await view());
    assert.ok(s3.r < panned.r * 0.9, `pinch did not zoom in (${panned.r} → ${s3.r})`);
    near(s3.az, panned.az, 1e-6, 'pinch azimuth');
    near(s3.el, panned.el, 1e-6, 'pinch elevation');
    await stillUnder(Z, pinchAt, 'pinch anchor', 3);
    await twoFingers((f) => [
      { x: W / 2 - 95, y: H * 0.7 },
      { x: W / 2 + 95 - f * 80, y: H * 0.7 },
    ]);
    const s4 = sphere(await view());
    assert.ok(s4.r > s3.r * 1.1, 'pinch with a stationary finger did not zoom out');
    near(s4.az, s3.az, 1e-6, 'anchored pinch azimuth');
    near(s4.el, s3.el, 1e-6, 'anchored pinch elevation');
    // A twist turns the room about the fingers, without zooming or tilting.
    const T = await floorAt(pinchAt);
    const R = Math.min(70, W * 0.18);
    await twoFingers((f) => {
      const t = f * 0.8;
      return [
        { x: pinchAt.x - R * Math.cos(t), y: pinchAt.y - R * Math.sin(t) },
        { x: pinchAt.x + R * Math.cos(t), y: pinchAt.y + R * Math.sin(t) },
      ];
    });
    const s5 = sphere(await view());
    assert.ok(Math.abs(s5.az - s4.az) > 0.3, `twist did not turn (${s4.az} → ${s5.az})`);
    near(s5.el, s4.el, 1e-6, 'twist elevation');
    near(s5.r, s4.r, 1e-6, 'twist distance');
    await stillUnder(T, pinchAt, 'twist anchor', 3);
    // The floor turns with the fingers, not against them.
    const tip = { x: pinchAt.x + R, y: pinchAt.y };
    const before5 = await floorAt(tip);
    await twoFingers((f) => {
      const t = f * 0.5;
      return [
        { x: pinchAt.x - R * Math.cos(t), y: pinchAt.y - R * Math.sin(t) },
        { x: pinchAt.x + R * Math.cos(t), y: pinchAt.y + R * Math.sin(t) },
      ];
    });
    await stillUnder(before5, { x: pinchAt.x + R * Math.cos(0.5), y: pinchAt.y + R * Math.sin(0.5) }, 'twist follows the finger', 8); // perspective: only the floor angle can follow exactly
    // Two fingers sliding up together tilt toward the horizon.
    const s6 = sphere(await view());
    await twoFingers((f) => [-45, 45].map((dx) => ({ x: W / 2 + dx, y: H * 0.75 - f * Math.min(120, H * 0.2) })));
    const s7 = sphere(await view());
    assert.ok(s7.el < s6.el - 0.05, `two fingers up did not tilt (${s6.el} → ${s7.el})`);
    near(s7.az, s6.az, 1e-6, 'tilt azimuth');
    near(s7.r, s6.r, 1e-6, 'tilt distance');
    assert.deepEqual(s7.target, s6.target, 'tilt moved the target');
    // A pair whose first finger lands on a tool still belongs to the room.
    const tv = await view();
    const box = tv.tools[0].rect;
    if (box && box.width > 40) {
      const c = centre(box);
      const state = tv.tools[0].state;
      await fingers('touchStart', [c]);
      await sleep(60);
      await fingers('touchStart', [c, { x: c.x + 60, y: c.y }]);
      for (let i = 1; i <= 8; i++) await fingers('touchMove', [{ x: c.x - i * 6, y: c.y }, { x: c.x + 60 + i * 6, y: c.y }]);
      await fingers('touchEnd', []);
      await sleep(600);
      const after = await view();
      assert.ok(sphere(after).r < sphere(tv).r * 0.95, 'a staggered pinch that began on a tool did not zoom');
      assert.deepEqual(after.tools[0].state, state, 'a staggered pinch edited the tool');
    }
  } else {
    // The right button orbits, as do Shift and Ctrl with the left.
    let o = sphere(await view());
    await drag(a, b, 'right');
    o = await checkOrbit(o, 'right-drag');
    await drag(b, a, 'left', 8);
    o = await checkOrbit(o, 'shift-drag');
    await drag(a, b, 'left', 2);
    await checkOrbit(o, 'ctrl-drag');
  }
  // A real tap on bare floor still hides the controls.
  await tap(5, H - 5);
  assert.equal((await view()).active, null, 'floor tap did not hide controls');
  await tap(5, H - 5);
  assert.equal(await ev(`document.querySelector('#picker').hidden`), false, 'floor tap did not open picker');
  await tap(5, 5);
}

async function moveTurnRecall() {
  await summon(ids.volume);
  await summon(ids.array);
  let v = await view();
  const cam = cameraOf(v);
  const a0 = v.tools.find((t) => t.id === ids.array);
  assert.equal(v.active, ids.array);
  const mid = (t) => [(t.extent[0] + t.extent[3]) / 2, (t.extent[1] + t.extent[4]) / 2];
  const c0 = mid(a0);
  // Turn: drag the round handle sideways.
  const h = centre(a0.handles.turn);
  await drag(h, { x: h.x + Math.min(140, W * 0.25), y: h.y + 8 });
  v = await view();
  const turned = v.tools.find((t) => t.id === ids.array);
  assert.ok(Math.abs(turned.yaw - a0.yaw) > 0.1, 'turn handle did not rotate the tool');
  near(mid(turned)[0], c0[0], 0.2 + 0.1 * Math.hypot(...turned.extent.slice(3, 5).map((n, i) => n - turned.extent[i])), 'turn centre x');
  near(turned.axes.up[2], 1, 1e-6, 'a turned board stays upright');
  assert.deepEqual(turned.state, a0.state, 'turning changed the math');
  assert.deepEqual(cameraOf(v), cam, 'turning moved the camera');
  assert.equal(turned.scale.every((n) => Math.abs(n - 1) < 1e-9), true, 'turning rescaled');
  // Hit tests follow the yaw: a cell found through the projected point still answers.
  const spot = await ev(`JSON.stringify(window.garden.point(${JSON.stringify(ids.array)}, 2.5, -3.5, 0))`).then(JSON.parse);
  await tap(spot.x, spot.y);
  const hit = await tool(ids.array);
  assert.equal(hit.state.x, 3, 'turned board ignored a tap on its own cell');
  assert.equal(hit.state.y, 3);
  // Move: drag the four-arrow grip.
  const g = centre(hit.handles.move);
  const yawBefore = hit.yaw;
  await drag(g, { x: g.x - Math.min(110, W * 0.2), y: g.y + 10 });
  v = await view();
  const moved = v.tools.find((t) => t.id === ids.array);
  assert.ok(Math.hypot(moved.position[0] - hit.position[0], moved.position[1] - hit.position[1]) > 1, 'grip did not move the tool');
  near(moved.yaw, yawBefore, 1e-9, 'moving changed the heading');
  assert.deepEqual(moved.state, hit.state);
  assert.deepEqual(moved.scale, hit.scale, 'moving changed the scale');
  assert.deepEqual(cameraOf(v), cam, 'moving moved the camera');
  // Park and recall: heading, position and math come back.
  const savedMath = (await tool(ids.array)).state;
  await shot('before-park');
  const put = await ev(
    `JSON.stringify(document.querySelector('[data-tool="${ids.array}"]').shadowRoot.querySelector('.put-away').getBoundingClientRect())`,
  );
  const putPoint = centre(JSON.parse(put));
  assert.equal(await ev(`document.querySelector('[data-tool="${ids.array}"]').shadowRoot.elementFromPoint(${putPoint.x}, ${putPoint.y})?.closest('button')?.className`), 'put-away', 'put-away is covered at ' + put);
  await tap(...Object.values(centre(JSON.parse(put))).slice(0, 2));
  for (let i = 0; i < 30 && (await tool(ids.array)); i++) await sleep(100);
  assert.equal(await tool(ids.array), undefined, 'tool was not parked');
  assert.deepEqual(cameraOf(await view()), cam, 'parking moved the camera');
  await summon(ids.array);
  const back = await tool(ids.array);
  near(back.yaw, moved.yaw, 1e-9, 'recall changed the heading');
  near(back.position[0], moved.position[0], 1e-6, 'recall moved x');
  near(back.position[1], moved.position[1], 1e-6, 'recall moved y');
  near(back.position[2], moved.position[2], 1e-6, 'recall moved z');
  assert.deepEqual(back.extent, moved.extent, 'recall changed the physical bounds');
  assert.deepEqual(back.state, savedMath, 'recall changed the math');
  assert.deepEqual(cameraOf(await view()), cam, 'recall moved the camera');
  await shot('turned-board');

  // Park both items and pan away. An empty spot stays valid even beyond
  // the edge of the viewport. Calling the board back can't reset the view.
  await summon(ids.array);
  await summon(ids.volume);
  assert.equal((await view()).tools.length, 0);
  for (let i = 0; i < 2; i++)
    await drag({ x: W * 0.06, y: H * 0.9 }, { x: W * 0.94, y: H * 0.9 });
  await tap(5, H - 5);
  const panned = cameraOf(await view());
  await summon(ids.array);
  const away = await tool(ids.array);
  assert.deepEqual(away.position, moved.position, 'recall relocated an offscreen tool');
  assert.equal(away.yaw, moved.yaw);
  assert.deepEqual(away.state, savedMath);
  assert.ok(away.rect.l > W, 'the board should now be offscreen');
  assert.deepEqual(cameraOf(await view()), panned);
}

async function boards() {
  await summon(ids.volume);
  const prism = await tool(ids.volume);
  await summon(ids.array);
  const nextTo = await tool(ids.array);
  // Check the outside cells with both tools out. They are closest to
  // the touch targets around the sliders and can be small on a phone.
  const still = cameraOf(await view());
  for (const [x, y] of [[1, 1], [12, 1], [1, 12], [12, 12], [5, 5]]) {
    const cell = await ev(`window.garden.point("${ids.array}", ${x - 0.5}, ${-y - 0.5}, 0.012)`);
    await tap(cell.x, cell.y);
    const { state } = await tool(ids.array);
    assert.deepEqual([state.x, state.y], [x, y], 'outside cell tap');
    assert.deepEqual(cameraOf(await view()), still, 'editing the board moved the camera');
  }
  await summon(ids.division);
  const v = await view();
  const cam = sphere(v);
  const vol = v.tools.find((t) => t.id === ids.volume);
  assert.deepEqual(vol.extent, prism.extent, 'summoning a board moved or scaled the prism');
  assert.deepEqual(v.tools.find((t) => t.id === ids.array).extent, nextTo.extent, 'a second board moved the first');
  const eye = v.camera.slice(0, 2).map((n, i) => n - cam.target[i]);
  for (const id of [ids.array, ids.division]) {
    const b = v.tools.find((t) => t.id === id);
    near(b.axes.up[2], 1, 1e-6, id + ' is upright');
    near(b.axes.normal[2], 0, 1e-6, id + ' faces horizontally');
    const toViewer = Math.hypot(...eye);
    const facing = (b.axes.normal[0] * eye[0] + b.axes.normal[1] * eye[1]) / toViewer;
    assert.ok(facing > 0.9, id + ' did not summon facing the viewer (' + facing.toFixed(2) + ')');
    assert.ok(b.extent[2] > 0.5, id + ' sits on the floor instead of floating');
    assert.ok(b.scale.every((n) => Math.abs(n - 1) < 1e-9), id + ' is scaled');
  }
  // The same solid blocks at the same unit as the Volume Space prism.
  const units = await Promise.all(
    Object.values(ids).map((id) => ev(`JSON.stringify(window.garden.unit(${JSON.stringify(id)}))`).then(JSON.parse)),
  );
  for (const u of units) {
    assert.ok(u && u.count > 1, 'missing unit meshes');
    for (const e of u.edges) near(e, 0.9, 1e-6, 'block edge');
    near(u.pitch, 1, 1e-6, 'block pitch');
    assert.ok(u.opaque, 'the blocks must stay opaque');
  }
  // World-anchored: orbiting and zooming do not carry a board along.
  const before = v.tools.map((t) => [t.position, t.yaw, t.extent]);
  if (touch) {
    // Twist two fingers on the open floor to turn the room.
    const c = { x: W / 2, y: H * 0.6 };
    await twoFingers((f) => [-1, 1].map((k) => ({ x: c.x + k * 40 * Math.cos(f * 0.5), y: c.y + k * 40 * Math.sin(f * 0.5) })));
  } else await drag({ x: W * 0.1, y: H * 0.9 }, { x: W * 0.1 + Math.min(W * 0.1, 62), y: H * 0.88 }, 'right');
  const after = await view();
  assert.notEqual(sphere(after).az, cam.az, 'camera did not orbit');
  assert.deepEqual(after.tools.map((t) => [t.position, t.yaw, t.extent]), before, 'a board tracked the camera');
  // Direct manipulation works on the upright board: a table cell, then a rail slider.
  const spot = await ev(`JSON.stringify(window.garden.point(${JSON.stringify(ids.array)}, 6.5, -4.5, 0))`).then(JSON.parse);
  await tap(spot.x, spot.y);
  const s = (await tool(ids.array)).state;
  assert.equal(s.x, 7);
  assert.equal(s.y, 4);
  const sx = await tool(ids.array).then((t) => t.targets.x);
  // The rail is above the grid. After orbiting, the X coordinate at
  // row four can be a whole cell away from the same column on the rail.
  const toRail = await ev(`JSON.stringify(window.garden.point(${JSON.stringify(ids.array)}, 8.5, 1.95, 0.35))`).then(JSON.parse);
  await drag(sx, toRail);
  assert.equal((await tool(ids.array)).state.x, 9, 'rail slider did not drag');
  await shot('boards');
}

const suites = [
  ['pan-orbit-pinch', panVsOrbit],
  ['move-turn-recall', moveTurnRecall],
  ['boards', boards],
];
const only = process.argv.slice(2).filter((arg) => arg !== '--offline');
const layouts = process.env.WIDTH ? [['custom', +process.env.WIDTH, +process.env.HEIGHT, !!process.env.TOUCH]] : [
  ['landscape', 1366, 768, false],
  ['portrait', 390, 844, true],
  ['landscape-touch', 844, 390, true],
];
for (const [layout, w, h, isTouch] of layouts) {
  for (const [name, fn] of suites) {
    if (only.length && !only.includes(name) && !only.includes(layout)) continue;
    await open(w, h, isTouch);
    try {
      await fn();
      console.log('PASS', layout, name);
    } catch (e) {
      failures++;
      console.log('FAIL', layout, name, String(e.stack || e).slice(0, 600));
      await shot('failed-' + name).catch(() => {});
    }
  }
}
if (logs.length) {
  failures += logs.length;
  console.log('PAGE ERRORS', logs.slice(0, 3).join('\n'));
}
chrome.kill();
if (server.listening) server.close();
process.exitCode = failures ? 1 : 0;
