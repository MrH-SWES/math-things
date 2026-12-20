// Focused acceptance test for Number Bond (Make 10) in the Garden.
// Real pointer and touch input only, in the style of garden/tests/acceptance.mjs.
// The ?test hook reads model values and projects target points; it never operates the tool.
//
//   node garden/tests/number-bond.test.mjs
//   GARDEN_URL="file:///…/Tool-Garden.html" ONLY=touch WIDTH=390 HEIGHT=844 node garden/tests/number-bond.test.mjs
//
// Add MOTION=1 for animation. node garden/tests/number-bond.mjs checks the same moves without a browser.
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
const ID = 'number-bond';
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
  // With motion on, wait until every counter has landed before reaching for one.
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
    if (process.env.OUTPUT) await page.screenshot({ path: resolve(process.env.OUTPUT, `${mode}-nb-${name}.png`) });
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

  try {
    // ── Joins the shared room: one canvas, no iframe, an empty bond ──
    await summon();
    assert.equal(await page.locator('canvas').count(), 1);
    assert.equal(await page.locator('iframe').count(), 0);
    let st = await state();
    assert.deepEqual([st.a, st.b, st.whole], [0, 0, 0]);
    const eq = page.locator(`[data-tool="${ID}"] #eq`);
    assert.equal((await eq.textContent()).replace(/\s/g, ''), '0+0=0');
    const cam = await camera();
    await shot('1-empty');

    // ── A tap on a part puts a counter in it; its twin appears in the whole ──
    for (let i = 0; i < 3; i++) await tap(await target('partA'));
    st = await state();
    assert.deepEqual([st.a, st.b, st.whole], [3, 0, 3]);
    assert.ok((await tool()).targets.w2 && !(await tool()).targets.w3, 'the whole holds exactly the three');
    for (let i = 0; i < 6; i++) await tap(await target('partB'));
    st = await state();
    assert.deepEqual([st.a, st.b, st.whole, st.solved], [3, 6, 9, false]);
    assert.ok(!(await eq.getAttribute('class')).includes('solved'));

    // ── Making 10 turns the record green ──
    await tap(await target('partB'));
    st = await state();
    assert.deepEqual([st.a, st.b, st.whole, st.solved], [3, 7, 10, true]);
    assert.equal((await eq.textContent()).replace(/\s/g, ''), '3+7=10');
    assert.ok((await eq.getAttribute('class')).includes('solved'), 'the record is green at 10');
    await shot('2-make-ten');

    // ── A tap on a counter takes it away, and its twin leaves the whole ──
    await tap(await target('a1'));
    st = await state();
    assert.deepEqual([st.a, st.b, st.whole, st.solved], [2, 7, 9, false]);
    assert.ok(!(await tool()).targets.w9, 'the whole lost one too');

    // ── Dragging a counter out of its part takes it away; dropping it back keeps it ──
    await drag(await target('b0'), await target('off'));
    st = await state();
    assert.deepEqual([st.a, st.b], [2, 6], 'dragged out: gone');
    await drag(await target('b0'), await target('partB'));
    st = await state();
    assert.deepEqual([st.a, st.b], [2, 6], 'dropped back in its own part: kept');

    // ── Keys: arrows add to a part, Backspace takes back the last ──
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowRight');
    st = await state();
    assert.deepEqual([st.a, st.b], [4, 7]);
    await page.keyboard.press('Backspace');
    st = await state();
    assert.deepEqual([st.a, st.b, st.whole, st.solved], [4, 6, 10, true], 'Backspace took back the last one added');

    // ── At most 15 in all: past that a part says "uh uh" and nothing is added ──
    for (let i = 0; i < 7; i++) await tap(await target('partA'));
    st = await state();
    assert.equal(st.whole, 15);
    assert.deepEqual([st.a, st.b], [9, 6]);
    assert.equal((await eq.textContent()).replace(/\s/g, ''), '9+6=15');
    await shot('3-full');

    // ── The record can be hidden and shown ──
    await press('bRec');
    assert.ok((await page.locator(`[data-tool="${ID}"] #record`).getAttribute('class')).includes('off'));
    await press('bRec');

    // ── Clear the desk ──
    await press('bR');
    st = await state();
    assert.deepEqual([st.a, st.b, st.whole], [0, 0, 0]);

    // ── Working the tool never moves the shared camera ──
    await sameCamera(cam, 'tool input');

    // ── Parks and returns with its work intact ──
    for (let i = 0; i < 4; i++) await tap(await target('partA'));
    for (let i = 0; i < 6; i++) await tap(await target('partB'));
    await summon(false);
    const parked = await page.evaluate((id) => window.garden.parked(id), ID);
    assert.deepEqual([parked.a, parked.b], [4, 6]);
    await summon();
    st = await state();
    assert.deepEqual([st.a, st.b, st.solved], [4, 6, true]);

    assert.deepEqual(errors, []);
    console.log('ok', mode);
  } catch (err) {
    failures++;
    await shot('failure');
    if (errors.length) console.log('page errors:', errors.join(' | ').slice(0, 1200));
    console.log('FAIL', mode, err.message, (err.stack || '').split('\n').find((l) => l.includes('number-bond.test.mjs')));
  }
  await page.close();
}

const only = process.env.ONLY;
if (!only || only === 'mouse') await run(false);
if (!only || only === 'touch') await run(true);
await browser.close();
process.exit(failures ? 1 : 0);
