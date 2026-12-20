// Browser acceptance test for the Polygon Jig in the Garden (real pointer and touch input).
// The geometry and stub-DOM checks live in polygon-jig.mjs; this one drives the board in a real Garden page.
// Real pointer and touch input only, in the style of garden/tests/acceptance.mjs.
// The ?test hook reads model values and projects target points; it never operates the tool.
//
//   GARDEN_URL="file:///…/Tool-Garden.html" node polygon-jig.browser.mjs
//   GARDEN_URL=… ONLY=touch WIDTH=1024 HEIGHT=768 node polygon-jig.browser.mjs
//
// GARDEN_URL must point at a Garden build whose catalog includes 'polygon-jig'.
import { strict as assert } from 'node:assert';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = process.env.PLAYWRIGHT
  ? await import(process.env.PLAYWRIGHT)
  : createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const ID = 'polygon-jig';
let failures = 0;

async function run(touch) {
  const mode = touch ? 'touch' : 'mouse';
  const width = +process.env.WIDTH || (touch ? 1024 : 1366),
    height = +process.env.HEIGHT || 768;
  const url = process.env.GARDEN_URL || new URL('../Tool-Garden.html', import.meta.url).href;
  const page = await browser.newPage({
    offline: url.startsWith('file:'),
    viewport: { width, height },
    hasTouch: touch,
    reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.setDefaultTimeout(7000);
  await page.goto(url + '?test');
  await page.waitForFunction(() => !!window.garden);
  const inspect = () => page.evaluate(() => window.garden.inspect());
  const tool = async () => (await inspect()).tools.find((t) => t.id === ID);
  const state = async () => (await tool()).state;
  // With motion on, wait until the board has settled before reaching for a corner.
  async function settled() {
    let last = '';
    for (let i = 0; i < 40; i++) {
      const now = JSON.stringify((await tool()).targets);
      if (now === last) return;
      last = now;
      await page.waitForTimeout(90);
    }
  }
  const target = async (k) => {
    if (process.env.MOTION) await settled();
    const p = (await tool()).targets[k];
    assert.ok(p && !p.behind, 'no visible target ' + k);
    return p;
  };
  const wait = (ms) => page.waitForTimeout(ms);
  const tap = async ({ x, y }) => {
    await (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    await wait(60);
  };
  const press = async (id) => {
    const loc = page.locator(`[data-tool="${ID}"] #${id}`);
    await (touch ? loc.tap() : loc.click());
    await wait(60);
  };
  const cdp = await page.context().newCDPSession(page);
  const fingers = (type, pts) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(({ x, y }, i) => ({ x, y, id: i + 1 })) });
  async function drag(a, b) {
    if (touch) {
      await fingers('touchStart', [a]);
      for (let i = 1; i <= 8; i++) await fingers('touchMove', [{ x: a.x + ((b.x - a.x) * i) / 8, y: a.y + ((b.y - a.y) * i) / 8 }]);
      await fingers('touchEnd', []);
    } else {
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.move(b.x, b.y, { steps: 8 });
      await page.mouse.up();
    }
    await wait(80);
  }
  const shot = async (name) => {
    if (process.env.OUTPUT) await page.screenshot({ path: resolve(process.env.OUTPUT, `${mode}-jig-${name}.png`) });
  };
  const camera = async () => (await inspect()).camera;
  const sameCamera = async (before, ctx) => {
    const after = await camera();
    const delta = Math.max(...before.map((n, i) => Math.abs(n - after[i])));
    assert.ok(delta < 1e-7, ctx + ': camera moved by ' + delta);
  };

  // Choosing the thumbnail brings the tool out, or puts it away when it is already out.
  async function summon(out = true) {
    if (await page.locator('#picker').isHidden()) {
      await page.keyboard.press('g');
      await page.locator('#picker').waitFor({ state: 'visible' });
    }
    const b = page.locator(`#picker button[data-id="${ID}"]`);
    await (touch ? b.tap() : b.click());
    await page.waitForFunction(
      ([id, out]) => {
        const t = window.garden.inspect().tools.find((t) => t.id === id);
        return out ? t && !t.moving : !t;
      },
      [ID, out],
    );
  }

  // Parallel and equal checks in the source's own pixel plane (y down).
  const P = (st) => st.points;
  const vec = (a, b) => ({ x: b.x - a.x, y: b.y - a.y });
  const crossOf = (u, v) => u.x * v.y - u.y * v.x;
  const lenOf = (u) => Math.hypot(u.x, u.y);
  const parallel = (u, v) => Math.abs(crossOf(u, v)) / (lenOf(u) * lenOf(v)) < 1e-6;
  const right = (u, v) => Math.abs(u.x * v.x + u.y * v.y) / (lenOf(u) * lenOf(v)) < 1e-6;
  const sides = (p) => p.map((a, i) => vec(a, p[(i + 1) % p.length]));
  const by = async (k, dx, dy) => {
    const a = await target(k);
    await drag(a, { x: a.x + dx, y: a.y + dy });
  };
  const moved = (a, b) => a.points.some((p, i) => Math.hypot(p.x - b.points[i].x, p.y - b.points[i].y) > 2);

  try {
    // ── Joins the shared room as an upright board: one canvas, no iframe, a loose quadrilateral ──
    await summon();
    assert.equal(await page.locator('canvas').count(), 1);
    assert.equal(await page.locator('iframe').count(), 0);
    let st = await state();
    assert.equal(st.sides, 4);
    assert.equal(st.family, 'quadrilateral');
    assert.equal(st.names, false, 'the name starts hidden');
    const cam = await camera();
    await shot('1-loose');

    // ── Dragging a corner moves just that corner of a loose quadrilateral ──
    let before = await state();
    await by('0', -60, -30);
    st = await state();
    assert.ok(moved(st, before), 'corner 0 moved');
    assert.deepEqual(st.points.slice(1), before.points.slice(1), 'only corner 0 moved');

    // ── Both pairs parallel: a drag keeps it a parallelogram ──
    await press('parallelJig');
    st = await state();
    assert.equal(st.family, 'parallelogram');
    before = st;
    await by('2', 70, 25);
    st = await state();
    assert.ok(moved(st, before), 'the parallelogram moved');
    let s = sides(P(st));
    assert.ok(parallel(s[0], s[2]) && parallel(s[1], s[3]), 'opposite sides stay parallel after a drag');

    // ── Add right angles: a rectangle, and it stays one ──
    await press('rightJig');
    st = await state();
    assert.equal(st.family, 'rectangle');
    await by('1', 40, -30);
    s = sides(P((st = await state())));
    assert.ok(s.every((v, i) => right(v, s[(i + 1) % 4])), 'every corner stays right after a drag');
    await press('namesToggle');
    st = await state();
    assert.equal(st.names, true, 'Aa shows the name');
    await shot('2-rectangle-named');

    // ── One pair parallel alone: a trapezoid ──
    await press('resetJigs');
    await press('oneParallelJig');
    st = await state();
    assert.equal(st.family, 'trapezoid');
    await by('3', -40, 20);
    s = sides(P((st = await state())));
    assert.ok(parallel(s[0], s[2]), 'the locked pair stays parallel');

    // ── Random Shape hides the name every time; Aa reveals it; nothing is scored ──
    if (!(await state()).names) await press('namesToggle');
    assert.equal((await state()).names, true, 'the name is showing before the quiz');
    for (let k = 0; k < 6; k++) {
      await press('randomShape');
      st = await state();
      assert.equal(st.names, false, 'Random Shape hides the name');
    }
    await press('namesToggle');
    assert.equal((await state()).names, true, 'the teacher reveals it');
    await shot('3-quiz-revealed');

    // ── Triangle mode: three equal sides stays equilateral through a drag ──
    await press('resetJigs');
    if ((await state()).sides !== 3) await press('sides3');
    await press('resetJigs');
    st = await state();
    assert.equal(st.sides, 3);
    await press('threeSidesJig');
    st = await state();
    assert.equal(st.family, 'equilateral triangle');
    await by('1', 50, 20);
    const t = P(await state());
    const L = sides(t).map(lenOf);
    assert.ok(Math.abs(L[0] - L[1]) < 1e-6 && Math.abs(L[1] - L[2]) < 1e-6, 'all three sides stay equal after a drag');
    await shot('4-equilateral');

    // ── A regular octagon, both locks on, stays regular through a drag ──
    await press('sides8');
    await press('resetJigs');
    await press('sidesEqualJig');
    await press('anglesEqualJig');
    st = await state();
    assert.equal(st.family, 'regular octagon');
    await by('2', 30, -25);
    const o = P(await state());
    const OL = sides(o).map(lenOf);
    assert.ok(OL.every((l) => Math.abs(l - OL[0]) < 1e-6), 'all eight sides stay equal after a drag');
    await shot('5-regular-octagon');
    await press('sides3');

    // ── Keys from the source: N toggles the name ──
    const n0 = (await state()).names;
    await page.keyboard.press('n');
    assert.equal((await state()).names, !n0);

    // ── Working the tool never moves the shared camera ──
    await sameCamera(cam, 'tool input');

    // ── Parks and returns with its work intact ──
    const kept = await state();
    await summon(false);
    const parked = await page.evaluate((id) => window.garden.parked(id), ID);
    assert.equal(parked.sides, 3);
    await summon();
    st = await state();
    assert.equal(st.family, kept.family);
    assert.deepEqual(st.points, kept.points);

    assert.deepEqual(errors, []);
    console.log('ok', mode);
  } catch (err) {
    failures++;
    await shot('failure');
    if (errors.length) console.log('page errors:', errors.join(' | ').slice(0, 1200));
    console.log('FAIL', mode, err.message, (err.stack || '').split('\n').find((l) => l.includes('browser.mjs')));
  }
  await page.close();
}

const only = process.env.ONLY;
if (!only || only === 'mouse') await run(false);
if (!only || only === 'touch') await run(true);
await browser.close();
process.exit(failures ? 1 : 0);
