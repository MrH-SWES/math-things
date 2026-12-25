// The room is for standing, Focus is for leaning in.
//   node garden/tests/standing.mjs                Chromebook, tablet, phone upright and phone sideways
//   WIDTH=1920 HEIGHT=1080 node garden/tests/standing.mjs
//   GARDEN_URL="file://$PWD/garden/Tool-Garden.html" node garden/tests/standing.mjs   (packed file)
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const base = new URL('../', import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const sizes = process.env.WIDTH ? [[+process.env.WIDTH, +process.env.HEIGHT, !!process.env.TOUCH]] : [[1366, 768, false], [1024, 768, true], [390, 844, true], [844, 390, true]];
const CHART = 'hundred-chart', LINE = 'number-line', BOARD = 'array-architect-3d', DIAL = 'the-dial', BLOCKS = 'place-value-blocks-original';
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

async function run(width, height, touch) {
  const label = (touch ? 'touch ' : 'mouse ') + width + 'x' + height;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce', offline: process.env.GARDEN_URL?.startsWith('file:') });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 250)));
  if (!process.env.GARDEN_URL) await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== 'http://garden.test') return route.abort();
    await route.fulfill({ path: fileURLToPath(new URL(u.pathname.slice(1) || 'index.html', base)) });
  });
  await page.goto((process.env.GARDEN_URL || 'http://garden.test/') + '?test&docks=on');
  await page.waitForFunction(() => window.garden);
  const view = () => page.evaluate(() => ({ ...garden.inspect(), at: garden.standing(), lit: garden.lit(), docks: garden.docks() }));
  const tool = async (id) => (await view()).tools.find((t) => t.id === id);
  const press = (s) => (touch ? page.locator(s).tap() : page.locator(s).click());
  const tap = ({ x, y }) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  const settled = async () => {
    await page.waitForFunction(() => { const v = garden.inspect(); return !v.framing && !v.tools.some((t) => t.moving); });
    await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  };
  const menu = async (id, how = 'id') => {
    if (await page.locator('#picker').isHidden()) await press('#allTools');
    await press('#picker button[data-' + how + '="' + id + '"]');
    await page.waitForFunction(([id, out]) => { const t = garden.inspect().tools.find((t) => t.id === id); return out ? t && !t.moving : !t; }, [id, how === 'id']);
    await settled();
  };
  const heading = (c) => Math.atan2(c[0] - c[7], -(c[1] - c[8]));
  const distance = (c) => Math.hypot(c[0] - c[7], c[1] - c[8], c[2] - c[9]);
  const same = (a, b, what) => a.forEach((n, i) => assert.ok(Math.abs(n - b[i]) < 1e-6, what + ' ' + a + ' vs ' + b));
  const onScreen = (r) => r.l >= -1 && r.r <= width + 1 && r.top >= -1 && r.b <= height + 1;
  const wide = width / height >= 1.2;

  // Opening.
  let v = await view();
  assert.equal(v.docks.on, true, 'the docks are out');
  assert.equal(v.at, 0);
  // The back wall stands three quarters of a court's half-width beyond the origin (architecture.js).
  const line = await page.evaluate((h) => {
    const { W } = garden.architecture().courts.find((c) => c.rise > 0.9);
    return garden.world(-Math.sin(h) * W * 0.75, Math.cos(h) * W * 0.75, -0.14);
  }, heading(v.camera));
  assert.ok(!line.behind && line.y > height * 0.03 && line.y < height * 0.45, 'you can see where the floor meets the wall ' + JSON.stringify(line));
  const ahead = await page.evaluate((p) => garden.world(...p), v.docks.slots[0].pos);
  assert.ok(!ahead.behind && ahead.x > 0 && ahead.x < width && ahead.y > 0 && ahead.y < height);

  // Tools land on docks that face you, and you stay where you are.
  const opening = v.camera;
  await menu(CHART);
  v = await view();
  assert.equal((await tool(CHART)).seat, 0);
  assert.equal(v.at, 0);
  assert.ok(Math.abs(wrap(heading(v.camera) - heading(opening))) < 1e-6, 'the first tool does not turn you');
  await menu(LINE);
  await menu(BOARD);
  v = await view();
  const seats = Object.fromEntries(v.tools.map((t) => [t.id, t.seat]));
  if (wide) {
    assert.deepEqual([seats[LINE], seats[BOARD]], [7, 1], 'the right-hand dock, then the left');
    assert.equal(v.at, 0, 'neighbours land without turning you');
    for (const t of v.tools) assert.ok(onScreen(t.rect), t.id + ' is in view ' + JSON.stringify(t.rect));
  } else {
    assert.equal(v.at, seats[BOARD], 'a narrow screen turns to the new tool');
    assert.ok(onScreen(v.tools.find((t) => t.id === BOARD).rect));
  }
  // A board faces the ring's centre, where you stand.
  const board = v.docks.slots[seats[BOARD]];
  assert.ok(Math.abs(wrap(board.tool.yaw - board.psi)) < 1e-6);

  // The arrows turn you without zooming, and the light comes with you.
  const before = await view();
  await press('#dockLeft');
  await settled();
  await page.waitForTimeout(300);
  v = await view();
  assert.notEqual(v.at, before.at);
  if (wide) assert.ok(Math.abs(distance(v.camera) - distance(before.camera)) < 1e-6, 'turning does not zoom');
  assert.ok(Math.abs(wrap(v.lit - heading(v.camera))) < 1e-6, 'the light is behind you');

  // The menu turns you to a tool that is already out. Only its minus badge puts it away.
  await menu(CHART);
  v = await view();
  assert.equal(v.at, 0);
  assert.equal(v.active, CHART);
  assert.equal(v.tools.length, 3);

  // Standing keeps the panel small. Leaning in brings the math buttons, and Done brings you back.
  const buttons = () => page.locator('[data-tool="' + CHART + '"] :is(.strip, .dock):visible').count();
  assert.equal(await buttons(), 0, 'no math buttons while standing');
  const stood = v.camera;
  await tap((await tool(CHART)).rect);
  await page.waitForFunction((id) => garden.inspect().focused === id, CHART);
  await settled();
  assert.ok((await buttons()) > 0, 'the math buttons are in Focus');
  await press('#focusDone');
  await page.waitForFunction(() => !garden.inspect().focused);
  await settled();
  same((await view()).camera, stood, 'Done returns you');
  assert.equal((await view()).at, 0);

  // Place Value Blocks are free play. They drop wherever, whenever, and never move you.
  await menu(BLOCKS);
  same((await view()).camera, stood, 'the blocks leave the view alone');
  assert.equal((await tool(BLOCKS)).seat, null);
  assert.equal((await tool(BLOCKS)).state.selected, 0, 'a one is already in hand');
  const slot = (await view()).docks.slots[0];
  const c = Math.cos(slot.psi), s = Math.sin(slot.psi);
  const spot = (u, w) => page.evaluate((p) => garden.world(...p), [slot.pos[0] + c * u - s * w, slot.pos[1] + s * u + c * w, slot.pos[2]]);
  const open = [];
  for (const [u, w] of [[0, -slot.dims[1] / 2 - 3], [slot.dims[0] / 2 - 1, 0], [-slot.dims[0] / 2 + 1, 0], [0, slot.dims[1] / 2 + 6]]) {
    const p = await spot(u, w);
    if (p.x > 0 && p.x < width && (await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', p))) open.push(p);
  }
  assert.ok(open.length >= 3, 'floor and rim are both within reach');
  for (const [i, p] of open.entries()) {
    await tap(p);
    await page.waitForFunction(([id, n]) => garden.inspect().tools.find((t) => t.id === id).state.blocks.length === n, [BLOCKS, i + 1]);
    await settled();
    same((await view()).camera, stood, 'a drop leaves the view alone');
  }
  assert.equal(await page.locator('#picker').isHidden(), true, 'a pad is floor to a hand holding a block');

  // Tapping the floor hasn't moved you, so you are still standing. Once a hand has moved the view,
  // Step back returns you to standing. From there it shows the whole ring.
  assert.equal((await view()).at, 0);
  if (!touch) {
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.wheel(0, 7); // a touchpad's two fingers, a little
    await page.mouse.wheel(0, 23);
    await settled();
    assert.equal((await view()).at, null, 'a hand has moved you');
    await press('#stepBack');
    await settled();
    assert.equal((await view()).at, 0);
    same((await view()).camera, stood, 'Step back returns you to standing');
  }
  await press('#stepBack');
  await settled();
  v = await view();
  assert.equal(v.at, null);
  for (const t of v.tools.filter((t) => t.seat !== null)) assert.ok(onScreen(t.rect), t.id + ' is in the wide view');

  await menu(CHART, 'away');
  assert.equal(await tool(CHART), undefined);
  assert.equal((await tool(BLOCKS)).state.blocks.length, open.length, 'putting one tool away leaves the others');
  assert.deepEqual(errors, []);
  await page.close();
  console.log('PASS standing ' + label);
}
let failures = 0;
for (const size of sizes) await run(...size).catch((e) => { failures++; console.log('FAIL standing ' + size.join(' '), e); });
await browser.close();
process.exitCode = failures ? 1 : 0;
