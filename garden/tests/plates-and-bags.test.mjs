// Focused acceptance test for the Plates & Bags Garden candidate.
// Real pointer and touch input only, in the style of garden/tests/acceptance.mjs.
// The ?test hook reads model values and projects target points; it never operates the tool.
//
//   GARDEN_URL="file:///…/Tool-Garden.html" node tests/plates-and-bags.mjs
//   GARDEN_URL=… ONLY=touch WIDTH=1024 HEIGHT=768 node tests/plates-and-bags.mjs
//
// GARDEN_URL must point at a Garden build whose catalog includes 'plates-and-bags'.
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
const ID = 'plates-and-bags';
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
  // With motion on, wait until every counter and container has landed before reaching for one.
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
    if (process.env.OUTPUT) await page.screenshot({ path: resolve(process.env.OUTPUT, `${mode}-pb-${name}.png`) });
  };
  const counts = (st) => [...Array(st.D).keys()].map((g) => st.P.own.filter((o) => o === g).length);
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

  try {
    // ── Joins the shared room: one canvas, no iframe, the default 12 ÷ 3 ──
    await summon();
    assert.equal(await page.locator('canvas').count(), 1);
    assert.equal(await page.locator('iframe').count(), 0);
    let st = await state();
    assert.equal(st.N, 12);
    assert.equal(st.D, 3);
    assert.equal(st.mode, 'P');
    assert.deepEqual(counts(st), [0, 0, 0]);
    const cam = await camera();
    await shot('1-plates-empty');

    // ── Plates: a tap on a plate gives it one counter; a tray tap deals one round ──
    await tap(await target('plate0'));
    assert.deepEqual(counts(await state()), [1, 0, 0]);
    await tap(await target('tray'));
    assert.deepEqual(counts(await state()), [2, 1, 1]);
    await press('bU');
    assert.deepEqual(counts(await state()), [1, 0, 0], 'undo takes back the whole round');
    await press('bR');
    for (let i = 0; i < 4; i++) await tap(await target('tray'));
    st = await state();
    assert.deepEqual(counts(st), [4, 4, 4]);
    assert.ok(st.done.P.done && st.done.P.q === 4 && st.done.P.r === 0);
    assert.equal(await page.locator(`[data-tool="${ID}"] #vQ`).textContent(), '4');
    assert.ok(await page.locator(`[data-tool="${ID}"] #bC`).isDisabled(), 'compare waits for both pictures');
    await shot('2-plates-done');

    // ── Bags: packed bags of 3 go onto a tray of 12 spots whole; how many bags fill it ──
    await press('bB');
    st = await state();
    assert.equal(st.mode, 'B');
    assert.deepEqual(st.B.placed, [], 'the tray starts empty');
    assert.ok(st.B.shelf > 4, 'the shelf holds more bags than fit, so it does not give the answer away');
    await shot('3a-bags-start');
    await tap(await target('bag0'));
    assert.deepEqual((await state()).B.placed, [0], 'a tapped bag goes onto the tray whole');
    await drag(await target('bag2'), await target('tray'));
    assert.deepEqual((await state()).B.placed, [0, 2], 'a dragged bag lands on the tray');
    await drag(await target('bag2'), await target('off'));
    assert.deepEqual((await state()).B.placed, [0], 'a bag dragged off the tray goes back to the shelf');
    await press('bU');
    assert.deepEqual((await state()).B.placed, [0, 2], 'undo puts it back');
    for (let i = 0; i < 2; i++) await tap(await target('tray'));
    st = await state();
    assert.equal(st.B.placed.length, 4);
    assert.ok(st.done.B.done && st.done.B.q === 4 && st.done.B.r === 0);
    await tap(await target('tray'));
    const spare = [...Array(st.B.shelf).keys()].find((id) => !st.B.placed.includes(id));
    await drag(await target('bag' + spare), await target('tray'));
    assert.equal((await state()).B.placed.length, 4, 'a fifth bag will not fit, by tap or by drag');
    assert.equal(await page.locator(`[data-tool="${ID}"] #vQ`).textContent(), '4');
    assert.deepEqual(counts(await state()), [4, 4, 4], 'the plates picture is kept');
    await shot('3-bags-done');

    // ── Compare: both pictures of 12 ÷ 3 side by side ──
    assert.ok(!(await page.locator(`[data-tool="${ID}"] #bC`).isDisabled()));
    await press('bC');
    st = await state();
    assert.ok(st.compare);
    assert.ok(await page.locator(`[data-tool="${ID}"] #eqTwo`).isVisible());
    await shot('4-compare');
    await press('bP');
    assert.ok(!(await state()).compare);

    // ── Remainder: 13 ÷ 3 leaves one counter that cannot go around ──
    await page.locator(`[data-tool="${ID}"] .st[data-k="N"][data-d="1"]`)[touch ? 'tap' : 'click']();
    await wait(80);
    st = await state();
    assert.equal(st.N, 13);
    assert.deepEqual(counts(st), [0, 0, 0], 'a new problem starts empty');
    for (let i = 0; i < 5; i++) await tap(await target('tray'));
    st = await state();
    assert.deepEqual(counts(st), [4, 4, 4], 'the fifth round cannot go around');
    assert.ok(st.done.P.done && st.done.P.r === 1);
    assert.equal(await page.locator(`[data-tool="${ID}"] #vR`).textContent(), 'R 1');
    await press('bB');
    for (let i = 0; i < 6; i++) await tap(await target('tray'));
    st = await state();
    assert.ok(st.done.B.done && st.done.B.q === 4 && st.done.B.r === 1);
    await shot('5-bags-remainder');

    // ── Working the tool never moves the shared camera ──
    await sameCamera(cam, 'tool input');

    // ── Parks and returns with its work intact ──
    await summon(false);
    const parked = await page.evaluate((id) => window.garden.parked(id), ID);
    assert.equal(parked.N, 13);
    await summon();
    st = await state();
    assert.equal(st.N, 13);
    assert.ok(st.done.B.done && st.done.P.done);

    assert.deepEqual(errors, []);
    console.log('ok', mode);
  } catch (err) {
    failures++;
    await shot('failure');
    if (errors.length) console.log('page errors:', errors.join(' | ').slice(0, 1200));
    console.log('FAIL', mode, err.message, (err.stack || '').split('\n').find((l) => l.includes('plates-and-bags.mjs')));
  }
  await page.close();
}

const only = process.env.ONLY;
if (!only || only === 'mouse') await run(false);
if (!only || only === 'touch') await run(true);
await browser.close();
process.exit(failures ? 1 : 0);
