// Focused acceptance test for The Dial Garden candidate (an upright board).
// Real pointer, touch and keyboard input only. The ?test hook reads model values and
// projects named points on the face; it never operates the tool.
//
//   GARDEN_URL="file:///…/Tool-Garden.html" node the-dial.test.mjs
//   GARDEN_URL=… ONLY=touch WIDTH=390 HEIGHT=844 node the-dial.test.mjs
//
// GARDEN_URL must point at a Garden build whose catalog includes
// ['the-dial', 'The Dial', Math.PI / 2, true].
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
const ID = 'the-dial';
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
  page.setDefaultTimeout(20000);
  await page.goto(url + '?test');
  await page.waitForFunction(() => !!window.garden);
  const inspect = () => page.evaluate(() => window.garden.inspect());
  const tool = async () => (await inspect()).tools.find((t) => t.id === ID);
  const state = async () => (await tool()).state;
  const wait = (ms) => page.waitForTimeout(ms);
  const loc = (sel) => page.locator(`[data-tool="${ID}"] ${sel}`);
  const press = async (sel) => {
    await (touch ? loc(sel).tap() : loc(sel).click());
    await wait(60);
  };
  const cdp = await page.context().newCDPSession(page);
  const fingers = (type, pts) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(({ x, y }, i) => ({ x, y, id: i + 1 })) });
  // Turn the minute hand by dragging round the face, from one clock angle to another.
  // The face reports its own 30° marks on screen; a finger steps between neighbouring marks,
  // so a drag that starts and ends on a mark turns the hand by exactly that angle.
  async function turn(from, to) {
    const t = (await tool()).targets;
    const P = Array.from({ length: 12 }, (_, i) => t['deg' + i * 30]);
    const at = (deg) => {
      const d = ((deg % 360) + 360) % 360,
        k = Math.floor(d / 30),
        f = (d - 30 * k) / 30,
        a = P[k],
        b = P[(k + 1) % 12];
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    };
    const steps = Math.max(2, Math.ceil(Math.abs(to - from) / 8));
    const path = Array.from({ length: steps + 1 }, (_, i) => at(from + ((to - from) * i) / steps));
    if (touch) {
      await fingers('touchStart', [path[0]]);
      for (const p of path.slice(1)) await fingers('touchMove', [p]);
      await fingers('touchEnd', []);
    } else {
      await page.mouse.move(path[0].x, path[0].y);
      await page.mouse.down();
      for (const p of path.slice(1)) await page.mouse.move(p.x, p.y);
      await page.mouse.up();
    }
    await wait(80);
  }
  const shot = async (name) => {
    if (process.env.OUTPUT) await page.screenshot({ path: resolve(process.env.OUTPUT, `${mode}-dial-${name}.png`) });
  };
  async function summon(out = true) {
    if (await page.locator('#picker').isHidden()) {
      await page.keyboard.press('g');
      await page.locator('#picker').waitFor({ state: 'visible' });
    }
    const b = page.locator(`#picker button[data-${out ? 'id' : 'away'}="${ID}"]`);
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
    // ── Joins the shared room: one canvas, no iframe, at 10:10, with both hands in plain sight ──
    await summon();
    assert.equal(await page.locator('canvas').count(), 1);
    assert.equal(await page.locator('iframe').count(), 0);
    let st = await state();
    assert.equal(st.time, '10:10');
    const hands = [st.rotation % 360, (st.rotation / 12) % 360], apart = Math.abs(hands[0] - hands[1]);
    assert.ok(Math.min(apart, 360 - apart) > 60, 'neither hand hides the other: ' + hands);
    const cam = (await inspect()).camera;
    await shot('1-opens');
    await loc('#digHour').fill('12');
    await loc('#digMin').fill('00');
    await loc('#digMin').press('Enter');
    assert.equal((await state()).time, '12:00');

    // ── The geared hand: a quarter turn is a quarter past; a full turn moves the hour ──
    // Drags start and end on the face's own marks, so the hand lands within a fraction of a degree.
    const near = async (deg, why) => {
      const r = (await state()).rotation % 4320;
      assert.ok(Math.abs(r - deg) < 0.5, `${why}: hand at ${r.toFixed(1)}°, expected ${deg}°`);
    };
    await turn(0, 90);
    await near(90, 'a quarter turn');
    st = await state();
    assert.equal(st.time, '12:15');
    assert.equal(await loc('#digMin').inputValue(), '15');
    await turn(90, 450);
    await near(450, 'every turn counts');
    assert.equal((await state()).time, '1:15');
    await turn(450, 270);
    await near(270, 'turning back goes back an hour');
    assert.equal((await state()).time, '12:45');

    // ── Typed time: the hand goes the short way ──
    await loc('#digHour').fill('3');
    await loc('#digMin').fill('40');
    await loc('#digMin').press('Enter');
    st = await state();
    assert.equal(st.time, '3:40');
    assert.ok(Math.abs((st.rotation % 4320) - (3 * 360 + 240)) < 1e-6, 'typed time sets the hand');

    // ── Arrow keys step a minute, Shift five ──
    await page.locator('canvas').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    assert.equal((await state()).time, '3:46');
    await page.keyboard.press('ArrowLeft');
    assert.equal((await state()).time, '3:45');

    // ── Start pin and elapsed time: a band per full hour plus the hour in progress ──
    await press('#pinBtn');
    st = await state();
    assert.equal(st.elapsed, 0);
    await turn(270, 270 + 360 + 90);
    await near(3 * 360 + 270 + 360 + 90, 'a sweep past the hour');
    st = await state();
    assert.equal(st.time, '5:00');
    assert.equal(st.elapsed, 75);
    assert.equal((await loc('#elapsedChip').textContent()).trim(), '1 h 15 min');
    await shot('2-elapsed');

    // ── Target puck: a countdown from the hand to the target ──
    await press('#targetBtn');
    st = await state();
    assert.equal(st.target, 30, 'the target drops five minutes ahead');
    assert.equal((await loc('#countdownChip').textContent()).trim(), '5 min');
    await turn(0, 30);
    assert.equal((await loc('#countdownChip').textContent()).trim(), '0 min');

    // ── A wedge shades a fraction of the hour from the hand ──
    await press('button[aria-label="Half an hour"]');
    st = await state();
    assert.deepEqual(st.wedge, { deg: 180, start: st.rotation });
    await press('button[aria-label="Half an hour"]');
    assert.equal((await state()).wedge, null, 'choosing it again lifts it off');

    // ── Hiding the readout hides the digits and the elapsed record ──
    await press('#readoutBtn');
    assert.ok(await loc('#record').evaluate((el) => el.classList.contains('hidden')));
    assert.ok(await loc('#elapsedChip').isHidden());
    await press('#readoutBtn');

    // ── Random time: the pin comes out and the hand stops on a whole minute ──
    await press('#spinBtn');
    await wait(250);
    await press('#spinBtn');
    st = await state();
    assert.equal(st.spinning, false);
    assert.equal(st.pin, null);
    assert.ok(Math.abs(st.rotation / 6 - Math.round(st.rotation / 6)) < 1e-6);

    // ── Face toggles ──
    await press('#colorBtn');
    await press('#minuteBtn');
    await press('#minuteBtn');
    st = await state();
    assert.ok(st.colorCoded && st.minuteMode === 2);
    await shot('3-labels');

    // ── Working the clock never moves the shared camera ──
    const after = (await inspect()).camera;
    const delta = Math.max(...cam.map((n, i) => Math.abs(n - after[i])));
    assert.ok(delta < 1e-7, 'camera moved by ' + delta);

    // ── Parks and returns with its time intact ──
    const keep = (await state()).time;
    await summon(false);
    assert.equal((await page.evaluate((id) => window.garden.parked(id), ID)).time, keep);
    await summon();
    assert.equal((await state()).time, keep);

    assert.deepEqual(errors, []);
    console.log('ok', mode);
  } catch (err) {
    failures++;
    await shot('failure');
    if (errors.length) console.log('page errors:', errors.join(' | ').slice(0, 1200));
    console.log('FAIL', mode, err.message, (err.stack || '').split('\n').find((l) => l.includes('the-dial')));
  }
  await page.close();
}

const only = process.env.ONLY;
if (!only || only === 'mouse') await run(false);
if (!only || only === 'touch') await run(true);
await browser.close();
process.exit(failures ? 1 : 0);
