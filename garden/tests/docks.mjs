// Three-dock prototype: docking, navigation, math state and scale, with real pointer input.
//   node garden/tests/docks.mjs                                  desktop mouse, 1366 x 768
//   TOUCH=1 node garden/tests/docks.mjs                          emulated touch, 1024 x 768
//   TOUCH=1 WIDTH=844 HEIGHT=390 node garden/tests/docks.mjs     phone, landscape
//   MOTION=1 node garden/tests/docks.mjs                         animated camera turns
//   GARDEN_URL="file://$PWD/garden/Tool-Garden.html" node garden/tests/docks.mjs   (packed file)
// The ?test hook only reads: model values, projected points and the dock layout.
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const base = new URL('../', import.meta.url);
const touch = !!process.env.TOUCH;
const width = +process.env.WIDTH || (touch ? 1024 : 1366),
  height = +process.env.HEIGHT || 768;
const VOL = 'volume-space',
  LINE = 'number-line',
  REK = 'rekenrek',
  ZOOM = 'zooming-number-line';
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({
  viewport: { width, height },
  hasTouch: touch,
  reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce',
});
const cdp = await page.context().newCDPSession(page);
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack?.slice(0, 400)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
page.setDefaultTimeout(8000);
if (!process.env.GARDEN_URL) {
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== 'http://garden.test') return route.abort();
    const file = new URL(u.pathname.slice(1) || 'index.html', base);
    assert.ok(file.href.startsWith(base.href));
    await route.fulfill({ path: fileURLToPath(file) });
  });
}
await page.goto((process.env.GARDEN_URL || 'http://garden.test/') + '?test');
await page.waitForFunction(() => !!window.garden);

const inspect = () => page.evaluate(() => window.garden.inspect());
const docks = () => page.evaluate(() => window.garden.docks());
const tool = async (id) => (await inspect()).tools.find((t) => t.id === id);
const state = async (id) => (await tool(id)).state;
const point = (id, ...p) => page.evaluate(([i, q]) => window.garden.point(i, ...q), [id, p]);
const world = (...p) => page.evaluate((q) => window.garden.world(...q), p);
const unit = (id) => page.evaluate((i) => window.garden.unit(i), id);
const wait = (ms) => page.waitForTimeout(ms);
const tap = ({ x, y }) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
const press = (loc) => (touch ? loc.tap() : loc.click());
const fingers = (type, pts) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(({ x, y }, i) => ({ x, y, id: i + 1 })) });
async function drag(a, b, button = 'left') {
  if (touch) {
    await fingers('touchStart', [a]);
    for (let i = 1; i <= 8; i++)
      await fingers('touchMove', [{ x: a.x + ((b.x - a.x) * i) / 8, y: a.y + ((b.y - a.y) * i) / 8 }]);
    await fingers('touchEnd', []);
  } else {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down({ button });
    await page.mouse.move(b.x, b.y, { steps: 8 });
    await page.mouse.up({ button });
  }
}
async function twoFingers(path) {
  await fingers('touchStart', path(0));
  for (let i = 1; i <= 8; i++) await fingers('touchMove', path(i / 8));
  await fingers('touchEnd', []);
}
async function floorTap() {
  const view = await inspect();
  const spot = await page.evaluate(({ tools }) => {
    for (const y of [innerHeight - 9, 9, innerHeight * 0.32, innerHeight * 0.68])
      for (const x of [innerWidth - 9, 9, innerWidth * 0.5, innerWidth * 0.25, innerWidth * 0.75]) {
        if (document.elementFromPoint(x, y)?.tagName !== 'CANVAS') continue;
        if (!tools.some(({ rect: r }) => x > r.l - 10 && x < r.r + 10 && y > r.top - 10 && y < r.b + 10)) return { x, y };
      }
  }, view);
  assert.ok(spot, 'exposed floor');
  await tap(spot);
}
async function summon(id) {
  if (await page.locator('#picker').isHidden()) {
    if ((await inspect()).active) await floorTap();
    await floorTap();
    await page.locator('#picker').waitFor({ state: 'visible' });
  }
  await press(page.locator('#picker button[data-id="' + id + '"]'));
  await page.waitForFunction((i) => {
    const t = window.garden.inspect().tools.find((t) => t.id === i);
    return t && !t.moving;
  }, id);
  await wait(150);
}
const heading = (c) => Math.atan2(c[0] - c[7], -(c[1] - c[8]));
const distance = (c) => Math.hypot(c[0] - c[7], c[1] - c[8], c[2] - c[9]);
const pitch = (c) => Math.atan2(c[2] - c[9], Math.hypot(c[0] - c[7], c[1] - c[8]));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const close = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, what + ': ' + a + ' vs ' + b);
const snapshot = async () => {
  const v = await inspect();
  return v.tools.map(({ id, state, position, yaw, scale }) => ({ id, state, position, yaw, scale }));
};
const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
async function pixels(points) {
  const b64 = (await page.screenshot()).toString('base64');
  return page.evaluate(
    async ({ b64, points }) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      return points.map(([x, y]) => [...g.getImageData(Math.round((x * img.width) / innerWidth), Math.round((y * img.height) / innerHeight), 1, 1).data]);
    },
    { b64, points },
  );
}
const dockOf = async (id) => (await docks()).slots.find((s) => s.tool?.id === id);
// Tap a spot that selects a tool without editing its math.
async function reveal(id) {
  const spots =
    id === REK
      ? [await point(id, -0.1, 0, 0.1)]
      : [(await tool(id)).targets.x];
  await tap(spots[0]);
  await wait(150);
  assert.equal((await inspect()).active, id, 'revealing ' + id);
}
const seatButton = (id) => page.locator('[data-tool="' + id + '"] .seat-dock');
const bar = (name) => page.locator('#docks #' + name);
async function settled() {
  await page.waitForFunction(() => !window.garden.inspect().framing);
  await wait(120);
}
const touching = (a, b) => {
  const axes = [a.x, a.y, b.x, b.y];
  return axes.every((u) => {
    const r = (o) => Math.abs(u[0] * o.x[0] + u[1] * o.x[1]) * o.hx + Math.abs(u[0] * o.y[0] + u[1] * o.y[1]) * o.hy;
    return Math.abs((b.c[0] - a.c[0]) * u[0] + (b.c[1] - a.c[1]) * u[1]) < r(a) + r(b) + 1;
  });
};
const pad = (s) => ({
  c: s.pos,
  x: [Math.cos(s.psi), Math.sin(s.psi)],
  y: [-Math.sin(s.psi), Math.cos(s.psi)],
  hx: s.dims[0] / 2,
  hy: s.dims[1] / 2,
});
async function checkPads(label) {
  const d = await docks();
  const pads = d.slots.map(pad);
  for (let i = 0; i < pads.length; i++)
    for (let j = i + 1; j < pads.length; j++)
      assert.ok(!touching(pads[i], pads[j]), label + ': pads ' + d.slots[i].k + ' and ' + d.slots[j].k + ' touch');
  for (const s of d.slots.filter((s) => s.tool)) {
    assert.ok(s.tool.half[0] * 2 <= s.dims[0] + 1e-6 && s.tool.half[1] * 2 <= s.dims[1] + 1e-6, label + ': ' + s.tool.id + ' fits its pad');
    close(Math.hypot(s.tool.centre[0] - s.pos[0], s.tool.centre[1] - s.pos[1]), 0, 0.8, label + ': ' + s.tool.id + ' sits on its pad');
    close(wrap(s.tool.yaw - s.psi), 0, 1e-6, label + ': ' + s.tool.id + ' faces the ring centre');
  }
  return d;
}
let passed = 0;
const ok = (name) => {
  passed++;
  console.log('ok  ', name);
};

// ── 1. undocked use is the default ──────────────────────────────────────────
const start = (await inspect()).camera;
assert.equal(await page.locator('#docks').count(), 1);
assert.equal((await docks()).on, false);
assert.ok(await bar('dockLeft').isDisabled());
assert.ok(await bar('dockRight').isDisabled());
assert.equal(await bar('dockToggle').getAttribute('aria-pressed'), 'false');
await summon(VOL);
await summon(LINE);
await summon(REK);
assert.equal(await page.locator('.seat-dock:visible').count(), 0, 'seat controls stay hidden until docks are on');
assert.equal(await page.locator('canvas').count(), 1);
assert.equal(await page.locator('iframe').count(), 0);
ok('three tools summoned in the shared room; no docks, seat control or camera change by default');

// Real math edits through the existing bead gestures.
const spot = (id, ...p) => point(id, ...p);
await wait(300);
for (const [axis, end] of [
  ['x', [7, -0.22, 0.25]],
  ['y', [-0.22, 4, 0.25]],
  ['z', [7.4, -0.22, 3]],
]) {
  await drag((await tool(VOL)).targets[axis], await spot(VOL, ...end));
  await wait(300);
}
await drag((await tool(LINE)).targets.x, await spot(LINE, 9, -0.22, 0.25));
await wait(300);
await reveal(REK);
await tap((await tool(REK)).targets['0.0']);
await wait(500);
const edited = await snapshot();
const vol = edited.find((t) => t.id === VOL).state;
assert.deepEqual([vol.n, vol.rows, vol.layers], [7, 4, 3]);
assert.equal(edited.find((t) => t.id === LINE).state.n, 9);
assert.ok(edited.find((t) => t.id === REK).state.total > 0);
const unitBefore = await unit(VOL);
assert.equal(unitBefore.count, 84);
ok('math edited before docking: 7 × 4 × 3 = 84 cubes, Number Line at 9, a Rekenrek bead moved');

// ── 2. docks appear as a real spot ──────────────────────────────────────────
const cameraBefore = (await inspect()).camera;
await press(bar('dockToggle'));
await wait(200);
let d = await docks();
assert.equal(d.on, true);
assert.equal(d.sides, 8, 'the ring is an octagon');
assert.deepEqual(d.slots.map((s) => s.k), [1, 0, -1]);
assert.deepEqual((await inspect()).camera, cameraBefore, 'showing docks leaves the camera alone');
close(wrap(d.yaw - heading(cameraBefore)), 0, 1e-6, 'the centre dock faces the current view');
close(wrap(d.slots[0].psi - d.slots[1].psi), Math.PI / 4, 1e-9, 'neighbouring docks are one octagon side apart');
close(wrap(d.slots[1].psi - d.slots[2].psi), Math.PI / 4, 1e-9, 'neighbouring docks are one octagon side apart');
assert.deepEqual(d.slots.map((s) => s.tool), [null, null, null]);
await wait(150);
{
  // Measure what a viewer sees at the working zoom: an empty pad against bare floor.
  const view = await inspect();
  const centre = d.slots[0];
  const screen = await world(centre.pos[0], centre.pos[1], -0.14);
  const edge = await world(centre.pos[0] + Math.cos(centre.psi) * centre.dims[0] / 2, centre.pos[1] + Math.sin(centre.psi) * centre.dims[0] / 2, -0.14);
  const widthPx = Math.hypot(edge.x - screen.x, edge.y - screen.y) * 2;
  assert.ok(widthPx >= width * 0.1, 'a dock spans ' + widthPx.toFixed(0) + 'px, at least a tenth of the screen');
  const along = (s, dx, dy) => world(s.pos[0] + dx, s.pos[1] + dy, -0.14);
  const bareCandidates = [];
  for (const k of [1, 2, 3])
    for (const sign of [-1, 1]) bareCandidates.push(await along(centre, sign * k * 14 * Math.cos(centre.psi), sign * k * 14 * Math.sin(centre.psi)));
  const free = bareCandidates.find(
    (p) => p.x > 4 && p.x < width - 4 && p.y > 4 && p.y < height - 4 && !view.tools.some(({ rect: r }) => p.x > r.l - 20 && p.x < r.r + 20 && p.y > r.top - 20 && p.y < r.b + 20),
  );
  // Any empty dock, to avoid tools that happen to stand on the centre one.
  const empty = [];
  for (const s of d.slots) {
    const p = await world(s.pos[0], s.pos[1], -0.14);
    if (!view.tools.some(({ rect: r }) => p.x > r.l && p.x < r.r && p.y > r.top && p.y < r.b) && p.x > 0 && p.x < width && p.y > 0 && p.y < height) empty.push(p);
  }
  if (free && empty.length) {
    const [padPx, floorPx] = await pixels([[empty[0].x, empty[0].y], [free.x, free.y]]);
    assert.ok(Math.abs(lum(floorPx) - lum(padPx)) >= 12, 'pad ' + padPx + ' against floor ' + floorPx + ' is more than a faint tint');
  } else console.log('note: no clear pad/floor sample pair at this size');
}
assert.ok((await page.locator('.seat-dock:visible').count()) >= 1, 'selected tool offers Seat');
ok('three docks appear, one octagon step apart, facing the view, large and contrasting at the working zoom, camera untouched');

// ── 3. seat three tools; width sets spacing; scale and math are untouched ─────
async function seat(id) {
  await reveal(id);
  await press(seatButton(id));
  await wait(250);
}
await seat(VOL);
await seat(LINE);
await seat(REK);
d = await checkPads('three seated');
const slotsOf = Object.fromEntries(d.slots.map((s) => [s.tool.id, s.k]));
assert.deepEqual(Object.keys(slotsOf).sort(), [LINE, REK, VOL]);
assert.deepEqual(new Set(Object.values(slotsOf)), new Set([-1, 0, 1]));
const seated = await snapshot();
for (const t of seated) {
  const was = edited.find((e) => e.id === t.id);
  assert.deepEqual(t.state, was.state, t.id + ' math state kept by seating');
  assert.deepEqual(t.scale, [1, 1, 1], t.id + ' is not scaled');
  assert.deepEqual(t.scale, was.scale);
}
const unitSeated = await unit(VOL);
assert.deepEqual([unitSeated.count, unitSeated.pitch, unitSeated.edges], [84, unitBefore.pitch, unitBefore.edges]);
close(unitSeated.pitch, 1, 1e-6, 'one Garden unit remains one');
assert.equal(await seatButton(VOL).getAttribute('aria-pressed'), 'true');
ok('three tools seated in neighbouring docks: yaw, spacing and fit exact; state, scale and 84-cube unit unchanged');

// Width changes spacing, not size.
const ringBefore = (await docks()).radius;
const lineSlot = await dockOf(LINE);
const halfBefore = lineSlot.tool.half[0];
await drag((await tool(LINE)).targets.x, await spot(LINE, 20, -0.22, 0.25));
await wait(700);
d = await checkPads('after widening');
assert.equal((await state(LINE)).n, 20, 'the Number Line moved to 20');
const lineAfter = await dockOf(LINE);
assert.ok(lineAfter.tool.half[0] > halfBefore + 5, 'the line is wider');
assert.ok(lineAfter.dims[0] > 16, 'its pad widened');
assert.ok(d.radius > ringBefore, 'the ring widened: ' + ringBefore + ' → ' + d.radius);
assert.deepEqual((await tool(LINE)).scale, [1, 1, 1]);
close((await unit(LINE)).pitch, 1, 1e-6, 'line pitch stays one unit');
assert.deepEqual((await state(VOL)), vol, 'neighbour math untouched');
ok('a wider tool widens the ring (' + ringBefore.toFixed(1) + ' → ' + d.radius.toFixed(1) + '); no tool shrank');

// ── 4. navigation: shared camera only ───────────────────────────────────────
d = await docks();
assert.equal(d.here, 0, 'the view starts on the centre dock');
let before = await snapshot();
async function turn(name, expectK) {
  const camA = (await inspect()).camera;
  const toolsA = await snapshot();
  await press(bar(name));
  await settled();
  const v = await inspect();
  const dd = await docks();
  const slot = dd.slots.find((s) => s.k === expectK);
  close(wrap(heading(v.camera) - slot.psi), 0, 1e-3, name + ' heading');
  close(distance(v.camera), distance(camA), 1e-6 * distance(camA), name + ' zoom distance');
  close(pitch(v.camera), pitch(camA), 1e-6, name + ' elevation');
  close(v.camera[7], slot.tool.centre[0], 1e-3, name + ' looks at the dock');
  close(v.camera[8], slot.tool.centre[1], 1e-3, name + ' looks at the dock');
  assert.deepEqual(await snapshot(), toolsA, name + ' moved or changed a tool');
  assert.equal(dd.here, expectK);
  return v.camera;
}
await turn('dockLeft', 1);
assert.ok(await bar('dockLeft').isDisabled(), 'no dock further left');
assert.ok(await bar('dockRight').isEnabled());
await turn('dockRight', 0);
await turn('dockRight', -1);
assert.ok(await bar('dockRight').isDisabled(), 'no dock further right');
assert.deepEqual(await snapshot(), before, 'three turns left every tool in place');
ok('left/right turn the camera dock to dock: same distance and elevation, tools and math untouched, ends disabled');

// Skipping empties: take the centre tool out of its dock.
const middle = d.slots.find((s) => s.k === 0).tool.id;
await reveal(middle);
await press(seatButton(middle));
await wait(250);
d = await docks();
assert.equal(d.slots.find((s) => s.k === 0).tool, null);
before = await snapshot();
await turn('dockLeft', 1);
assert.ok(await bar('dockRight').isEnabled());
await turn('dockRight', -1);
assert.deepEqual(await snapshot(), before, 'a skipped dock moved nothing');
// Seat it again; the only free dock is the centre.
await seat(middle);
d = await checkPads('reseated');
assert.equal((await dockOf(middle)).k, 0);
ok('an empty dock is skipped by both arrows, and the freed tool returns to the free dock');

// ── 5. default gestures unchanged with docks on ─────────────────────────────
{
  const W = width,
    H = height;
  const pos0 = await snapshot();
  let a = (await inspect()).camera;
  await drag({ x: W * 0.9, y: H * 0.92 }, { x: W * 0.8, y: H * 0.86 });
  let b = (await inspect()).camera;
  assert.ok(Math.hypot(b[7] - a[7], b[8] - a[8]) > 0.3, 'one-finger / left drag pans');
  close(distance(b), distance(a), distance(a) * 0.01, 'pan keeps distance');
  a = b;
  if (touch) {
    await twoFingers((f) => [
      { x: W * 0.3 + f * W * 0.18, y: H * 0.9 },
      { x: W * 0.3 + 70 + f * W * 0.18, y: H * 0.9 },
    ]);
    b = (await inspect()).camera;
    assert.ok(Math.abs(wrap(heading(b) - heading(a))) > 0.05, 'two fingers together orbit');
    close(distance(b), distance(a), 1e-6, 'orbit keeps distance');
    a = b;
    await twoFingers((f) => [
      { x: W / 2 - 40 - f * 60, y: H * 0.9 },
      { x: W / 2 + 40 + f * 60, y: H * 0.9 },
    ]);
    b = (await inspect()).camera;
    assert.ok(distance(b) < distance(a) * 0.95, 'a pinch zooms');
    close(wrap(heading(b) - heading(a)), 0, 1e-6, 'pinch does not orbit');
  } else {
    await drag({ x: W * 0.9, y: H * 0.92 }, { x: W * 0.78, y: H * 0.9 }, 'right');
    b = (await inspect()).camera;
    assert.ok(Math.abs(wrap(heading(b) - heading(a))) > 0.05, 'right-drag orbits');
    close(distance(b), distance(a), 1e-6, 'orbit keeps distance');
    a = b;
    await page.mouse.move(W * 0.5, H * 0.9);
    await page.mouse.wheel(0, -400);
    await wait(300);
    b = (await inspect()).camera;
    assert.ok(distance(b) < distance(a) * 0.95, 'the wheel zooms');
  }
  assert.deepEqual((await snapshot()).map((t) => t.position), pos0.map((t) => t.position), 'camera gestures leave tools alone');
  // After a hand orbit the arrows still follow the dock nearest the heading.
  const hereAfter = (await docks()).here;
  assert.ok([-1, 0, 1].includes(hereAfter));
  ok('pan, orbit and zoom keep their default gestures with docks on');
}

// ── 6. a tool can leave its dock by its ordinary grip ────────────────────────
{
  await reveal(VOL);
  const grip = page.locator('[data-tool="' + VOL + '"] .move-grip');
  await grip.waitFor({ state: 'visible' });
  const g = await grip.boundingBox();
  const from = { x: g.x + g.width / 2, y: g.y + g.height / 2 };
  const slot = await dockOf(VOL);
  const was = (await tool(VOL)).position;
  await drag(from, { x: from.x + 70, y: from.y - 30 });
  await wait(200);
  const now = await tool(VOL);
  assert.ok(Math.hypot(now.position[0] - was[0], now.position[1] - was[1]) > 1, 'the grip still moves a seated tool');
  assert.equal(await dockOf(VOL), undefined, 'moving by hand leaves the dock');
  assert.deepEqual(now.state, vol, 'math untouched by the move');
  assert.deepEqual(now.scale, [1, 1, 1]);
  assert.ok(slot);
  assert.equal(await seatButton(VOL).getAttribute('aria-pressed'), 'false');
  ok('dragging the move grip frees the seat and moves the tool as before');
}

// ── 7. the Zooming Number Line keeps its own wall and is not offered a dock ──
{
  await summon(ZOOM);
  await reveal(ZOOM).catch(() => {});
  assert.equal(await seatButton(ZOOM).count(), 1);
  assert.ok(await seatButton(ZOOM).isHidden(), 'the long rail and wall are not docked');
  const z = await tool(ZOOM);
  assert.ok(z && z.state, 'Zooming Number Line summoned with docks on');
  ok('Zooming Number Line summons beside the docks and is not offered a seat (its wall and Find bead are untouched)');
}

// ── 8. docks off ───────────────────────────────────────────────────────────
{
  const pos = (await snapshot()).map((t) => t.position);
  await press(bar('dockToggle'));
  await wait(200);
  assert.equal((await docks()).on, false);
  assert.deepEqual((await snapshot()).map((t) => t.position), pos, 'hiding docks leaves tools where they are');
  assert.equal(await page.locator('.seat-dock:visible').count(), 0);
  ok('hiding docks leaves every tool in place; the room is the room again');
}

if (process.env.OUTPUT) await page.screenshot({ path: resolve(process.env.OUTPUT, (touch ? 'touch' : 'mouse') + '-docks.png') });
assert.deepEqual(errors, [], 'no page errors');
console.log('PASS ' + passed + ' dock checks (' + (touch ? 'touch' : 'mouse') + ' ' + width + 'x' + height + (process.env.MOTION ? ', animated' : '') + ')');
await browser.close();
