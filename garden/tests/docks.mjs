// Eight-dock preview: docking, navigation, math state and scale, with real pointer input.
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
  REK = 'rekenrek';
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({
  offline: process.env.GARDEN_URL?.startsWith('file:'),
  viewport: { width, height },
  hasTouch: touch,
  reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce',
});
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
const wait = (ms) => page.waitForTimeout(ms);
const tap = ({ x, y }) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
const press = (loc) => (touch ? loc.tap() : loc.click());
async function summon(id) {
  if (await page.locator('#picker').isHidden()) {
    await page.keyboard.press('g');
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
const dockOf = async (id) => (await docks()).slots.find((s) => s.tool?.id === id);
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

try {
  assert.equal((await docks()).on, false);
  assert.ok(await bar('dockLeft').isDisabled());
  const initial = (await inspect()).camera;
  await press(bar('dockToggle'));
  const empty = await checkPads('empty ring');
  assert.equal(empty.on, true);
  assert.equal(empty.sides, 8);
  assert.deepEqual(empty.slots.map(s => s.k), [0, 1, 2, 3, 4, 5, 6, 7]);
  for (const [i, slot] of empty.slots.entries()) {
    close(wrap(empty.slots[(i + 1) % 8].psi - slot.psi), Math.PI / 4, 1e-8, 'station spacing');
  }
  assert.deepEqual((await inspect()).camera, initial);
  ok('eight separated inward-facing docks without camera movement');

  const chosen = empty.slots.find(s => s.k === 0);
  const point = await page.evaluate(([x, y]) => window.garden.world(x, y, -0.12), chosen.pos);
  assert.ok(!point.behind && point.x > 0 && point.x < width && point.y > 0 && point.y < height);
  await tap(point);
  const picker = page.locator('#picker');
  await picker.waitFor({state:'visible'});
  assert.equal(await picker.getAttribute('aria-label'), 'Choose a tool for this dock');
  assert.ok(await picker.locator('button[data-id="zooming-number-line"]').isHidden());
  assert.equal((await inspect()).tools.length, 0, 'the opening tap did not activate a thumbnail');
  await page.keyboard.press('Escape');
  assert.ok(await picker.isHidden());
  await tap({x: width - 10, y: 8});
  await picker.waitFor({state:'visible'});
  assert.equal(await picker.getAttribute('aria-label'), 'Math Things');
  assert.ok(await picker.locator('button[data-id="zooming-number-line"]').isVisible());
  await page.keyboard.press('Escape');
  await tap(point);
  await summon(VOL);
  assert.equal((await dockOf(VOL)).k, 0);
  const landed = (await tool(VOL)).rect;
  assert.ok(landed.l >= 0 && landed.r <= width && landed.top >= 0 && landed.b <= height, 'it lands in view');
  close(heading((await inspect()).camera), heading(initial), 1e-6, 'and does not turn you');
  await checkPads('direct launch');
  ok('tapping the pad opens its own picker and Volume Space launches directly into that dock');


  const ids = [VOL, LINE, REK, 'ten-frame', 'plates-and-bags', 'fraction-pieces', 'multiple-stacks', 'array-architect-3d'];
  for (const id of ids.slice(1)) {
    await summon(id);
    assert.ok(await dockOf(id), 'a tool from the menu lands on a dock: ' + id);
    await press(seatButton(id));
    await wait(200);
    assert.equal(await dockOf(id), undefined, 'its dock button lets it go');
    if (id === REK) {
      const upright = await tool(id);
      close(upright.axes.up[2], 1, 1e-8, 'the Rekenrek is upright in world space');
      assert.ok(upright.targets['0.0'].y < upright.targets['1.0'].y, 'the first rail is above the second');
      await tap(upright.targets['0.0']);
      await page.waitForFunction(() => window.garden.inspect().tools.find(t => t.id === 'rekenrek').state.left[0] === 1);
      assert.equal((await tool(id)).state.left[1], 0);
    }
    const before = await tool(id);
    await press(seatButton(id));
    await wait(200);
    assert.ok(await dockOf(id), 'seated ' + id);
    const after = await tool(id);
    assert.deepEqual(after.state, before.state);
    after.scale.forEach((n, axis) => close(n, before.scale[axis], 1e-8, 'tool scale changed'));
  }
  const full = await checkPads('eight seated');
  assert.equal(full.slots.filter(s => s.tool).length, 8);
  if (process.env.OUTPUT) await page.screenshot({path: resolve(process.env.OUTPUT, (touch ? 'touch' : 'mouse') + '-eight-docks.png')});
  close((await tool(REK)).axes.up[2], 1, 1e-8, 'the dock does not make Rekenrek flat');
  ok('all eight tools seated without scaling or changing their math; upright Rekenrek beads respond');

  // Hide/show with a full ring. Only the visibility controls may change.
  const seatedBeforeHide = await snapshot();
  const camBeforeHide = (await inspect()).camera;
  await press(bar('dockToggle'));
  const hidden = await docks();
  assert.equal(hidden.on, false);
  assert.deepEqual(hidden.slots, full.slots, 'hiding retains all eight assignments and world positions');
  assert.ok(await bar('dockLeft').isDisabled());
  assert.ok(await bar('dockRight').isDisabled());
  assert.equal(await page.locator('.seat-dock:visible').count(), 0);
  await press(bar('dockToggle'));
  const shown = await docks();
  assert.equal(shown.on, true);
  assert.deepEqual(shown.slots, full.slots, 'showing restores the exact ring');
  assert.equal(shown.radius, full.radius);
  assert.deepEqual(await snapshot(), seatedBeforeHide);
  assert.deepEqual((await inspect()).camera, camBeforeHide);
  ok('hide and show keep every seat, position, camera and math state');


  async function step(dir, k, refit = false) {
    const before = await snapshot();
    const old = (await inspect()).camera;
    await press(bar(dir > 0 ? 'dockLeft' : 'dockRight'));
    await settled();
    const next = (await inspect()).camera;
    assert.equal((await docks()).here, k);
    // A smaller ring brings you in once, on the next turn. Turning itself never zooms.
    if (refit) assert.ok(distance(next) < distance(old) * 1.000001, 'only ever closer to a smaller ring');
    else close(distance(next), distance(old), distance(old) * 1e-6, 'same zoom');
    close(pitch(next), pitch(old), 1e-6, 'same elevation');
    assert.deepEqual(await snapshot(), before);
  }
  let k = (await docks()).here;
  for (let i = 0; i < 8; i++) {
    k = (k + 1) % 8;
    await step(1, k);
  }
  await step(-1, (k + 7) % 8);
  await step(1, k);
  ok('rotates all the way around in both directions without moving tools or changing zoom');

  const layout = await docks();
  const parked = layout.slots.find(s => s.k === k).tool.id;
  const pickerOpen = await page.locator('#picker').isVisible();
  if (!pickerOpen) {
    await page.keyboard.press('g');
    await page.locator('#picker').waitFor({state:'visible'});
  }
  await press(page.locator('#picker button[data-away="' + parked + '"]'));
  await page.waitForFunction((id) => !window.garden.inspect().tools.some(t => t.id === id), parked);
  assert.equal((await docks()).slots[k].tool, null);
  const here = (await docks()).here;
  const closest = (dir) => Array.from({length: 7}, (_, i) => (here + dir * (i + 1) + 8) % 8).find(i => i !== k);
  const dir = here === (k + 7) % 8 ? 1 : -1;
  await step(dir, closest(dir), true);
  ok('arrows skip the vacant dock');

  await press(bar('dockToggle'));
  assert.equal((await docks()).on, false);
  assert.ok(await bar('dockLeft').isDisabled());
  assert.deepEqual(errors, []);
  console.log('PASS ' + passed + ' eight-dock checks (' + (touch ? 'touch' : 'mouse') + ' ' + width + 'x' + height + ')');
} finally { await browser.close(); }
