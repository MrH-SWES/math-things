// Acceptance test for the Garden Multiplication Machine. Real pointer and touch input only, in the style
// of algorithm-machines.test.mjs: the ?test hook reads model values and projects target points; it never
// operates the tool.
//
//   GARDEN_URL="file:///…/Tool-Garden.html" node multiplication-machine.test.mjs
//   ONLY=touch WIDTH=390 HEIGHT=844 … ; MOTION=1 … (animations on); OUTPUT=dir … (screenshots)
//   PLAYWRIGHT=playwright-core CHROME=/path/to/chrome …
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
const ID = 'multiplication-machine';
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
  page.setDefaultTimeout(12000);
  await page.goto(url + '?test');
  await page.waitForFunction(() => !!window.garden);
  const wait = (ms) => page.waitForTimeout(ms);
  const tool = async () => (await page.evaluate(() => window.garden.inspect())).tools.find((t) => t.id === 'multiplication-machine');
  const state = async () => (await tool()).state;
  const shot = async (name) => {
    if (process.env.OUTPUT) await page.screenshot({ path: resolve(process.env.OUTPUT, `${mode}-${ID}-${name}.png`), timeout: 90000 });
  };
  async function settled() {
    let last = '';
    for (let i = 0; i < 60; i++) {
      const now = JSON.stringify((await tool()).targets);
      if (now === last) return;
      last = now;
      await wait(90);
    }
  }
  const tap = async (k) => {
    if (process.env.MOTION) await settled();
    const p = (await tool()).targets[k];
    assert.ok(p && !p.behind, `no visible target ${k}`);
    assert.ok(p.x > 0 && p.x < width && p.y > 0 && p.y < height, `${k} is off screen (${Math.round(p.x)}, ${Math.round(p.y)})`);
    await (touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
    await wait(process.env.MOTION ? 200 : 70);
  };
  // Make whatever move is due, through the room, by tapping its target
  async function dueMove() {
    const { due } = await state();
    if (due.act === 'cell') await tap(`cell${due.r}${due.j}`);
    else if (due.act === 'puck') await tap(`puck${due.q}`);
    else if (due.act === 'lane') await tap(`lane${due.q}${due.why === 'sum' ? 'm' : 'w'}`);
    return due;
  }
  async function problem(a, b) {
    const A = page.locator(`[data-tool="${ID}"] #na`),
      B = page.locator(`[data-tool="${ID}"] #nb`);
    await A.fill(String(a));
    await B.fill(String(b));
    await B.press('Enter');
    await wait(300);
  }
  const cells = (sel) =>
    page.evaluate(
      ([id, sel]) => [...document.querySelector(`[data-tool="${id}"]`).shadowRoot.querySelectorAll('#record ' + sel)].map((c) => c.textContent.trim()),
      [ID, sel],
    );
  try {
    if (await page.locator('#picker').isHidden()) {
      await page.keyboard.press('g');
      await page.locator('#picker').waitFor({ state: 'visible' });
    }
    const b = page.locator(`#picker button[data-id="${ID}"]`);
    await (touch ? b.tap() : b.click());
    await page.waitForFunction((id) => {
      const t = window.garden.inspect().tools.find((t) => t.id === id);
      return t && !t.moving;
    }, ID);
    await wait(300);
    await shot('summoned');

    // The unit: a's ones stand on the rail at one Garden unit
    const unit = await page.evaluate((id) => garden.unit(id), ID);
    assert.ok(unit.opaque && unit.count >= 2);
    assert.ok(unit.edges.every((n) => Math.abs(n - 0.9) < 1e-5), 'one cube at world scale');
    assert.ok(Math.abs(unit.pitch - 1) < 1e-5, 'one unit pitch');

    // ── 134 × 26 (the default): two rows, then the sum ──
    let s = await state();
    assert.equal(s.a, 134);
    assert.equal(s.b, 26);
    assert.deepEqual(s.due, { act: 'cell', r: 0, j: 0, q: 0 });
    // a cell out of turn and the ones bin are refused
    await tap('cell01');
    assert.deepEqual((await state()).due, { act: 'cell', r: 0, j: 0, q: 0 });
    await tap('lane0w');
    assert.equal((await state()).written.rows[0], '');
    // 6 × 4 = 24 ones: too many for one place; the puck fuses ten twice
    await tap('cell00');
    s = await state();
    assert.equal(s.bins.w[0], 24);
    assert.equal(s.pieces.w[0], 24, '24 one-cubes in the ones bin');
    assert.deepEqual(s.due, { act: 'puck', q: 0, band: 'w' });
    await tap('puck1'); // the wrong puck
    assert.equal((await state()).bins.w[0], 24);
    await tap('puck0');
    await tap('puck0');
    s = await state();
    assert.deepEqual(s.written.rows[0], '4', '4 ones written');
    assert.equal(s.written.carry[0][1], 2, 'two tens carried over the 3');
    assert.equal(s.pieces.p0[0], 4);
    assert.equal(s.pieces.w[1], 2);
    await shot('carried');
    // 6 × 3 tens = 18 tens, + 2 = 20
    await tap('cell01');
    assert.equal((await state()).pieces.w[1], 20);
    await tap('puck1');
    await tap('puck1');
    // 6 × 1 hundred = 6 hundreds, + 2 = 8
    await tap('cell02');
    s = await state();
    assert.equal(s.written.rows[0], '804');
    // row 2: its 0 first, from the empty ones bin
    assert.deepEqual(s.due, { act: 'lane', q: 0, why: 'zero', r: 1 });
    assert.deepEqual(await cells('.x'), ['2', '2'], 'row 1 carries are struck');
    await tap('cell10');
    assert.equal((await state()).written.rows[1], '', 'no cell before the 0');
    await tap('lane0w');
    assert.equal((await state()).written.rows[1], '0');
    for (let i = 0; i < 12 && (await state()).phase === 'rows'; i++) await dueMove();
    s = await state();
    assert.equal(s.written.rows[1], '2680');
    assert.equal(s.phase, 'sum');
    await shot('two-rows');
    for (let i = 0; i < 12 && (await state()).phase === 'sum'; i++) await dueMove();
    s = await state();
    assert.equal(s.written.answer, '3484');
    assert.deepEqual(
      (await cells('[data-role^="t-"]')).filter(Boolean),
      ['3', '4', '8', '4'],
      'the answer is written under the line',
    );
    assert.equal(s.pieces.a.reduce((x, y) => x + y, 0), 3 + 4 + 8 + 4, 'the answer is there in pieces');
    await shot('3484');

    // Undo steps back one move, then the answer comes back
    await page.locator(`[data-tool="${ID}"] #undo`).click();
    s = await state();
    assert.equal(s.written.answer, '484');
    await dueMove();
    assert.equal((await state()).written.answer, '3484');

    // ── 3 digits × 2 into the ten-thousands: 234 × 56 = 13,104 ──
    await problem(234, 56);
    s = await state();
    assert.equal(s.a, 234);
    for (let i = 0; i < 60 && (await state()).due.act !== 'done'; i++) {
      const d = await dueMove();
      if (d.act === 'cell' && d.r === 1 && d.j === 2) {
        const t = await state();
        assert.equal(t.bins.w[3], 11, 'tens × hundreds: 10 thousands, and one carried');
        assert.equal(t.pieces.w[3], 11);
        await shot('thousands-tower');
      }
    }
    s = await state();
    assert.equal(s.written.rows[0], '1404');
    assert.equal(s.written.rows[1], '11700');
    assert.equal(s.written.answer, '13104');
    assert.equal(s.pieces.a[4], 1, 'one ten-thousand');
    await shot('13104');

    // ── one-digit b: the row is the answer; a zero in a ──
    await problem(406, 7);
    for (let i = 0; i < 30 && (await state()).due.act !== 'done'; i++) await dueMove();
    assert.equal((await state()).written.answer, '2842');
    // ── b ends in 0: row 1 is just 0 ──
    await problem(23, 50);
    s = await state();
    assert.deepEqual(s.due, { act: 'lane', q: 0, why: 'zero', r: 0 });
    for (let i = 0; i < 30 && (await state()).due.act !== 'done'; i++) await dueMove();
    s = await state();
    assert.deepEqual([s.written.rows[0], s.written.rows[1], s.written.answer], ['0', '1150', '1150']);

    // Out-of-range factors are refused in the fields
    await problem(0, 12);
    assert.ok(await page.locator(`[data-tool="${ID}"] #na.bad`).count(), 'a of 0 is marked');
    await problem(12, 0);
    assert.ok(await page.locator(`[data-tool="${ID}"] #nb.bad`).count(), 'b of 0 is marked');
    assert.equal(await page.locator(`[data-tool="${ID}"] #na`).getAttribute('maxlength'), '3');
    assert.equal(await page.locator(`[data-tool="${ID}"] #nb`).getAttribute('maxlength'), '2');

    assert.deepEqual(errors, []);
    console.log(`ok ${mode}`);
  } catch (err) {
    failures++;
    console.error(`FAIL ${mode}:`, err.message);
    await shot('failure');
  } finally {
    await page.close();
  }
}

for (const touch of process.env.ONLY === 'touch' ? [true] : process.env.ONLY === 'mouse' ? [false] : [false, true]) await run(touch);
await browser.close();
process.exit(failures ? 1 : 0);
