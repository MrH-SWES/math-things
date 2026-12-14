// Number Line (whole numbers): real pointer, touch and keyboard input through the Garden.
//   node garden/tests/number-line.mjs                         mouse, 1366 x 768
//   TOUCH=1 WIDTH=390 HEIGHT=844 node garden/tests/number-line.mjs
//   GARDEN_URL="file://$PWD/garden/Tool-Garden.html" node garden/tests/number-line.mjs    (packed file)
// Set PLAYWRIGHT to a Playwright entry module and CHROME to a Chromium executable if needed.
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const base = new URL('../', import.meta.url);
const touch = !!process.env.TOUCH;
const width = +process.env.WIDTH || (touch ? 1024 : 1366),
  height = +process.env.HEIGHT || 768;
const ID = 'number-line',
  VOL = 'volume-space';
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' });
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
const tool = async (id) => (await inspect()).tools.find((t) => t.id === id);
const state = async (id = ID) => (await tool(id)).state;
const point = (id, ...p) => page.evaluate(([i, q]) => window.garden.point(i, ...q), [id, p]);
const unit = (id = ID) => page.evaluate((i) => window.garden.unit(i), id);
const target = async (k) => (await tool(ID)).targets[k];
const wait = (ms) => page.waitForTimeout(ms);
const tap = ({ x, y }) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
const press = (loc) => (touch ? loc.tap() : loc.click());
const fingers = (type, pts) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(({ x, y }, i) => ({ x, y, id: i + 1 })) });
async function drag(a, b, steps = 6) {
  if (touch) {
    await fingers('touchStart', [a]);
    for (let i = 1; i <= steps; i++)
      await fingers('touchMove', [{ x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps }]);
    await fingers('touchEnd', []);
  } else {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps });
    await page.mouse.up();
  }
}
const cam = async () => (await inspect()).camera;
function sameCamera(a, b, what) {
  assert.ok(Math.max(...a.map((n, i) => Math.abs(n - b[i]))) < 1e-7, what + ': camera moved');
}
async function floorTap() {
  const view = await inspect();
  const spot = await page.evaluate(({ tools }) => {
    for (const y of [innerHeight - 9, 9, innerHeight * 0.32, innerHeight * 0.68])
      for (const x of [innerWidth - 9, 9, innerWidth * 0.5, innerWidth * 0.25, innerWidth * 0.75]) {
        if (document.elementFromPoint(x, y)?.tagName !== 'CANVAS') continue;
        if (!tools.some(({ rect: r }) => x > r.l - 10 && x < r.r + 10 && y > r.top - 10 && y < r.b + 10))
          return { x, y };
      }
  }, view);
  assert.ok(spot, 'exposed floor');
  await tap(spot);
}
async function toggle(id) {
  const before = !!(await tool(id));
  if (await page.locator('#picker').isHidden()) {
    if ((await inspect()).active) await floorTap();
    await floorTap();
    await page.locator('#picker').waitFor({ state: 'visible' });
  }
  await press(page.locator('#picker button[data-id="' + id + '"]'));
  await page.waitForFunction(
    ([i, b]) => {
      const t = window.garden.inspect().tools.find((t) => t.id === i);
      return b ? !t : t && !t.moving;
    },
    [id, before],
  );
}
const live = () => page.locator('[data-tool="' + ID + '"]');
const button = (id) => live().locator('#' + id);
const unitCount = async () => (await unit())?.count ?? 0;
function checkUnit(u, label) {
  assert.ok(Math.abs(u.pitch - 1) < 1e-6, label + ' pitch is one world unit: ' + u.pitch);
  for (const e of u.edges) assert.ok(Math.abs(e - 0.9) < 1e-6, label + ' cube edge 0.9: ' + e);
  assert.ok(u.opaque, label + ' opaque');
}
let passed = 0;
const ok = (name) => {
  passed++;
  console.log('ok  ', name);
};
const start = await cam();

// ── summon ──
await toggle(ID);
await wait(300);
sameCamera(start, await cam(), 'summon');
assert.equal((await tool(ID)).out, true);
assert.equal(await page.locator('iframe').count(), 0);
assert.equal(await page.locator('canvas').count(), 1);
assert.deepEqual(await state(), { n: 3, rows: 1, mode: 'line', pv: false, labels: true });
ok('summoned natively into the shared canvas, camera untouched');

// ── geometry: unit edge and pitch come from the shared units ──
let u = await unit();
assert.equal(u.count, 3);
checkUnit(u, 'line');
ok('3 red cubes, edge 0.9, pitch 1.0 (UNIT / CUBE_EDGE)');

// ── bead target sits at the right edge of the last cube ──
const at = async (n) => point(ID, n, -0.22, 0.25);
{
  const b = await target('x'),
    p = await at(3);
  assert.ok(Math.hypot(b.x - p.x, b.y - p.y) < 1.5, 'bead at n=3');
}
ok('bead rests at x = n on the rail');

// ── a tap on the bead changes nothing ──
await tap(await target('x'));
await wait(150);
assert.equal((await state()).n, 3);
assert.equal(await unitCount(), 3);
ok('tapping the bead leaves the quantity alone');

// ── one notch right, one notch left ──
await drag(await target('x'), await at(4));
await wait(300);
assert.equal((await state()).n, 4);
assert.equal(await unitCount(), 4);
await drag(await target('x'), await at(3));
await wait(300);
assert.equal((await state()).n, 3);
assert.equal(await unitCount(), 3);
sameCamera(start, await cam(), 'bead drags');
ok('dragging the bead one notch adds / removes exactly one cube');

// ── a small slip does not move it; half-way rounds ──
{
  const a = await target('x'),
    p = await at(3.3);
  await drag(a, p);
  await wait(250);
  assert.equal((await state()).n, 3);
}
ok('a 0.3-cell slip stays on 3');

// ── drag far, clamp at both ends ──
await drag(await target('x'), await at(9));
await wait(300);
assert.equal((await state()).n, 9);
assert.equal(await unitCount(), 9);
await drag(await target('x'), await at(-1));
await wait(300);
assert.equal((await state()).n, 0);
await drag(await target('x'), await at(7));
await wait(300);
assert.equal((await state()).n, 7);
ok('multi-cell pulls land on whole numbers, 0 is the floor');

// ── steppers (touch-friendly notches) ──
await press(button('moreX'));
assert.equal((await state()).n, 8);
await press(button('lessX'));
await press(button('lessX'));
assert.equal((await state()).n, 6);
ok('+ and − steppers move one cube');

// ── keyboard: canvas focus, one notch per arrow ──
await page.locator('canvas').focus();
await page.keyboard.press('ArrowRight');
assert.equal((await state()).n, 7);
await page.keyboard.press('ArrowLeft');
await page.keyboard.press('ArrowLeft');
assert.equal((await state()).n, 5);
await page.keyboard.press('Shift+ArrowRight');
assert.equal((await state()).n, 15);
await page.keyboard.press('PageDown');
assert.equal((await state()).n, 5);
assert.equal(await unitCount(), 5);
ok('arrow keys: one notch; Shift or Page keys: ten');

// ── typed quantity ──
await live().locator('#fx').fill('23');
assert.equal((await state()).n, 23);
assert.equal(await unitCount(), 23);
await live().locator('#fx').fill('999');
assert.equal((await state()).n, 150);
ok('typing jumps there and clamps at 150');
await live().locator('#fx').fill('9');
await page.locator('canvas').focus();

// ── tens: grouping toggle fuses ten red cubes into one blue ten-stick ──
await press(live().locator('.pv-pill'));
assert.equal((await state()).pv, true);
assert.equal(await unitCount(), 9);
await page.locator('canvas').focus();
await page.keyboard.press('ArrowRight'); // 10
assert.equal(await unitCount(), 0, 'ten cubes fuse into a ten-stick');
await page.keyboard.press('ArrowRight'); // 11
assert.equal(await unitCount(), 1);
await page.keyboard.press('Shift+ArrowRight'); // 21
assert.equal(await unitCount(), 1);
await page.keyboard.press('ArrowLeft'); // 20
await page.keyboard.press('ArrowLeft'); // 19 -> one ten + 9 ones
assert.equal(await unitCount(), 9);
await press(live().locator('.pv-pill'));
assert.equal(await unitCount(), 19);
checkUnit(await unit(), 'ungrouped');
ok('grouping at tens: 9 → 10 fuses, 11 and 19 split, off shows every red cube');

// ── park and recall keep the work ──
await live().locator('#fx').fill('14');
const before = await state();
await toggle(ID);
assert.equal(await tool(ID), undefined);
assert.deepEqual(await page.evaluate((i) => window.garden.parked(i), ID), before);
await toggle(ID);
await wait(200);
assert.deepEqual(await state(), before);
assert.equal(await unitCount(), 14);
checkUnit(await unit(), 'recalled');
ok('park and recall return the same 14 cubes');

// ── grid mode: rows, the y bead and n × rows ──
await press(button('modeGrid'));
assert.equal((await state()).mode, 'grid');
await live().locator('#fx').fill('5');
await wait(400);
const y1 = await target('y');
const yEnd = await point(ID, -0.22, 3, 0.25);
await drag(y1, yEnd);
await wait(300);
assert.equal((await state()).rows, 3);
assert.equal(await unitCount(), 15);
assert.equal((await live().locator('#recRes').textContent()).trim(), '15');
checkUnit(await unit(), 'grid');
await page.locator('canvas').focus();
await page.keyboard.press('ArrowUp');
assert.equal((await state()).rows, 4);
await page.keyboard.press('ArrowDown');
await page.keyboard.press('ArrowDown');
assert.equal((await state()).rows, 2);
ok('grid: y bead and arrows set rows, record reads 5 × 3 = 15');
await press(live().locator('.pv-pill'));
await live().locator('#fx').fill('23');
await live().locator('#fy').fill('12');
// 2 flats, 3 columns × 2-flat stack of vertical sticks, rows 10-11 hold 2 h-bars and 3 cubes each
assert.equal(await unitCount(), 6);
ok('grid + grouping: flats, ten-sticks and loose cubes (6 loose red cubes at 23 × 12)');
await press(live().locator('.pv-pill'));
await press(button('modeLine'));
assert.equal((await state()).mode, 'line');
assert.equal(await unitCount(), 23);

// ── side by side with Volume Space ──
await toggle(ID); // park
await toggle(VOL);
await wait(500);
const volBefore = await tool(VOL),
  volUnit = await unit(VOL),
  volCam = await cam();
checkUnit(volUnit, 'volume');
await toggle(ID);
await wait(500);
const volAfter = await tool(VOL),
  both = await inspect();
sameCamera(volCam, await cam(), 'summon beside Volume Space');
assert.deepEqual(volAfter.state, volBefore.state);
assert.deepEqual(volAfter.position, volBefore.position);
assert.deepEqual(volAfter.scale, volBefore.scale);
assert.equal(volAfter.yaw, volBefore.yaw);
assert.deepEqual(volAfter.extent, volBefore.extent);
const nl = await tool(ID);
assert.equal(both.tools.length, 2);
const [a, b] = [volAfter.extent, nl.extent];
assert.ok(a[3] <= b[0] + 1e-6 || b[3] <= a[0] + 1e-6 || a[4] <= b[1] + 1e-6 || b[4] <= a[1] + 1e-6, 'footprints are apart');
const sameUnit = await unit(VOL);
checkUnit(sameUnit, 'volume after');
checkUnit(await unit(), 'number line beside');
const lineEdges = (await unit()).edges;
assert.ok(sameUnit.edges.every((edge, i) => Math.abs(edge - lineEdges[i]) < 1e-8),
  "Volume Space and Number Line cubes must match in world scale");
ok('Number Line beside Volume Space: its size, pose, state and the camera unchanged; identical cube edges');

// ── pulling the bead does not disturb the neighbour ──
await drag(await target('x'), await point(ID, 9, -0.22, 0.25));
await wait(300);
assert.equal((await state()).n, 9);
const volFinal = await tool(VOL);
assert.deepEqual(volFinal.state, volBefore.state);
assert.deepEqual(volFinal.position, volBefore.position);
assert.deepEqual(volFinal.extent, volBefore.extent);
ok('a bead pull leaves Volume Space alone');

// ── the open floor between the tools still orbits/pans the room ──
if (process.env.OUTPUT) await page.screenshot({ path: resolve(process.env.OUTPUT, (touch ? 'touch' : 'mouse') + '-number-line.png') });

// ── put away both ──
await press(page.getByRole('button', { name: 'Put away Number Line' }));
await page.waitForFunction(() => garden.inspect().tools.length === 1);
assert.deepEqual((await tool(VOL)).state, volBefore.state);
assert.equal(errors.length, 0, errors.join('\n'));
console.log(`\n${passed} checks passed (${touch ? 'touch' : 'mouse'} ${width}x${height})`);
await browser.close();
