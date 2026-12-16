// Focused acceptance test for the Addition and Subtraction Machine Garden candidates.
// Real pointer and touch input only, in the style of garden/tests/acceptance.mjs.
// The ?test hook reads model values and projects target points; it never operates a tool.
//
//   GARDEN_URL="file:///…/Tool-Garden.html" node algorithm-machines.test.mjs
//   GARDEN_URL=… ONLY=touch WIDTH=390 HEIGHT=844 node algorithm-machines.test.mjs
//   GARDEN_URL=… MOTION=1 node algorithm-machines.test.mjs        (animations on)
//
// GARDEN_URL must point at a Garden build whose catalog includes both machines.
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
  page.setDefaultTimeout(9000);
  await page.goto(url + '?test');
  await page.waitForFunction(() => !!window.garden);
  const inspect = () => page.evaluate(() => window.garden.inspect());
  const wait = (ms) => page.waitForTimeout(ms);
  const camera = async () => (await inspect()).camera;
  async function checkUnits(id) {
    const unit = await page.evaluate((id) => garden.unit(id), id);
    assert.ok(unit.opaque && unit.count >= 2);
    assert.ok(unit.edges.every((n) => Math.abs(n - 0.9) < 1e-5), 'one cube at world scale');
    assert.ok(Math.abs(unit.pitch - 1) < 1e-5, 'one unit pitch');
  }
  const sameCamera = async (before, what) => {
    const after = await camera();
    const delta = Math.max(...before.map((n, i) => Math.abs(n - after[i])));
    assert.ok(delta < 1e-7, what + ': camera moved by ' + delta);
  };

  function machine(ID) {
    const tool = async () => (await inspect()).tools.find((t) => t.id === ID);
    const state = async () => (await tool()).state;
    async function settled() {
      let last = '';
      for (let i = 0; i < 40; i++) {
        const now = JSON.stringify((await tool()).targets);
        if (now === last) return;
        last = now;
        await wait(90);
      }
    }
    const target = async (k) => {
      if (process.env.MOTION) await settled();
      const p = (await tool()).targets[k];
      assert.ok(p && !p.behind, `${ID}: no visible target ${k}`);
      assert.ok(p.x > 0 && p.x < width && p.y > 0 && p.y < height, `${ID}: ${k} is off screen`);
      return p;
    };
    const tap = async (k) => {
      const { x, y } = await target(k);
      if (process.env.TRACE) {
        const hit = await page.evaluate(([x, y]) => {
          const el = document.elementFromPoint(x, y);
          const child = el.shadowRoot?.elementFromPoint(x, y) ?? el;
          return [child.localName, child.id, child.className];
        }, [x, y]);
        console.log('tap', k, [x, y].map(Math.round), hit);
      }
      await (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
      await wait(process.env.MOTION ? 160 : 60);
      if (process.env.TRACE) {
        const { a, b, phase, work, calling } = await state();
        console.log({ a, b, phase, work, calling });
      }
    };
    const press = async (id) => {
      const loc = page.locator(`[data-tool="${ID}"] #${id}`);
      await (touch ? loc.tap() : loc.click());
      await wait(80);
    };
    const record = () => page.locator(`[data-tool="${ID}"] #record`);
    const cells = (sel) =>
      page.evaluate(
        ([id, sel]) =>
          [...document.querySelector(`[data-tool="${id}"]`).shadowRoot.querySelectorAll('#record ' + sel)].map((c) =>
            c.textContent.trim(),
          ),
        [ID, sel],
      );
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
      await wait(200);
    }
    async function problem(a, b) {
      const A = page.locator(`[data-tool="${ID}"] #na`),
        B = page.locator(`[data-tool="${ID}"] #nb`);
      await A.fill(String(a));
      await B.fill(String(b));
      await B.press('Enter');
      await wait(250);
    }
    const shot = async (name) => {
      if (process.env.OUTPUT) await page.screenshot({ path: resolve(process.env.OUTPUT, `${mode}-${ID}-${name}.png`) });
    };
    return { tool, state, tap, press, record, cells, summon, problem, shot, settled };
  }

  try {
    // ═══ ADDITION ═══
    const A = machine('addition-machine');
    await A.summon();
    await checkUnits('addition-machine');
    assert.equal(await page.locator('canvas').count(), 1);
    assert.equal(await page.locator('iframe').count(), 0);
    const cam = await camera();
    let st = await A.state();
    assert.deepEqual([st.a, st.b, st.work, st.phase], [457, 268, 0, 'combine']);
    assert.deepEqual(st.rows.slice(0, 3), [
      { c: 0, a: 7, b: 8, s: 0 },
      { c: 0, a: 5, b: 6, s: 0 },
      { c: 0, a: 4, b: 2, s: 0 },
    ]);
    assert.ok(await A.record().isVisible(), 'the written record is out');
    assert.deepEqual((await A.cells('.ln')).join(''), '', 'nothing written under the line yet');
    await A.shot('1-start');

    // Ones first: a closed column and an idle puck both refuse
    await A.tap('lane1m');
    await A.tap('puck0');
    st = await A.state();
    assert.deepEqual([st.phase, st.rows[0].s, st.rows[1].s], ['combine', 0, 0], 'refused moves change nothing');

    // 7 + 8: fifteen ones slide under the line, and nothing can be written yet
    await A.tap('lane0m');
    st = await A.state();
    assert.deepEqual([st.phase, st.calling, st.rows[0].s, st.written.sum[0]], ['fuse', 0, 15, null]);
    await A.tap('lane0m'); // "uh uh" again
    assert.equal((await A.state()).rows[0].s, 15);
    await A.shot('2-fifteen');

    // The puck fuses ten ones into a ten: it rides to the tens' carry pocket; 1 and 5 are written
    await A.tap('puck0');
    st = await A.state();
    assert.deepEqual([st.rows[0].s, st.rows[1].c, st.written.carry[1], st.written.sum[0]], [5, 1, true, 5]);
    assert.equal(st.work, 1);

    // Undo steps back one move; the record follows the pieces
    await A.press('undo');
    st = await A.state();
    assert.deepEqual(
      [st.phase, st.rows[0].s, st.rows[1].c, st.written.carry[1], st.written.sum[0]],
      ['fuse', 15, 0, false, null],
    );
    await A.tap('puck0');

    // Tens: 1 + 5 + 6 = 12 → fuse → a hundred to the hundreds' pocket; hundreds: 1 + 4 + 2 = 7
    await A.tap('lane1m');
    assert.deepEqual([(await A.state()).rows[1].s, (await A.state()).phase], [12, 'fuse']);
    await A.tap('puck1');
    await A.tap('lane2m');
    st = await A.state();
    assert.deepEqual([st.phase, st.written.answer, st.written.carry.slice(1, 3)], ['done', '725', [true, true]]);
    assert.deepEqual(
      st.rows.slice(0, 3).map((r) => r.s),
      [5, 2, 7],
    );
    if (process.env.MOTION) await wait(2200); // chips land
    assert.equal((await A.cells('.ln')).join(''), '725');
    assert.deepEqual(await A.cells('.sm'), ['1', '1']);
    await A.shot('3-done');
    await sameCamera(cam, 'addition input');

    // A carry past the top digit opens the next place: 7 + 5
    await A.problem(7, 5);
    st = await A.state();
    assert.deepEqual([st.a, st.b, st.rows[0].a, st.rows[0].b], [7, 5, 7, 5]);
    await A.tap('lane0m');
    await A.tap('puck0');
    await A.tap('lane1m');
    st = await A.state();
    assert.deepEqual([st.phase, st.written.answer], ['done', '12']);

    // Two carries into a new thousand: 999 + 999
    await A.problem(999, 999);
    for (const p of [0, 1, 2]) {
      await A.tap(`lane${p}m`);
      await A.tap(`puck${p}`);
    }
    await A.tap('lane3m');
    st = await A.state();
    assert.deepEqual([st.phase, st.written.answer, st.rows[3].s], ['done', '1998', 1]);
    await A.shot('4-thousand');

    // Parks and returns with its work intact
    await A.problem(46, 38);
    await A.tap('lane0m');
    await A.summon(false);
    const parked = await page.evaluate(() => window.garden.parked('addition-machine'));
    assert.deepEqual([parked.a, parked.b, parked.phase, parked.rows[0].s], [46, 38, 'fuse', 14]);
    await A.summon();
    st = await A.state();
    assert.deepEqual([st.phase, st.rows[0].s], ['fuse', 14]);
    await A.summon(false);

    // ═══ SUBTRACTION ═══
    const S = machine('subtraction-machine');
    await S.summon();
    await checkUnits('subtraction-machine');
    const cam2 = await camera();
    st = await S.state();
    assert.deepEqual([st.a, st.b, st.phase], [432, 157, 'short']);
    assert.deepEqual(
      st.rows.slice(0, 3).map((r) => r.a),
      [2, 3, 4],
    );
    await S.shot('1-start');

    // Not enough ones to take 7: "uh uh", and the tens' puck calls
    await S.tap('lane0m');
    st = await S.state();
    assert.deepEqual([st.phase, st.calling, st.rows[0].a, st.rows[0].b], ['short', 1, 2, 0]);
    // The hundreds' puck is not the one to use while the tens have pieces
    await S.tap('puck2');
    assert.deepEqual((await S.state()).written.vals.slice(0, 3), [[2], [3], [4]]);

    // Break a ten: 3 is crossed out for 2, and 2 for 12
    await S.tap('puck1');
    st = await S.state();
    assert.deepEqual(st.written.vals.slice(0, 3), [[2, 12], [3, 2], [4]]);
    assert.deepEqual([st.rows[0].a, st.rows[1].a, st.phase], [12, 2, 'take']);

    // Take 7 of the 12: they turn to glass in the outlines; 5 drop under the line
    await S.tap('lane0m');
    st = await S.state();
    assert.deepEqual([st.rows[0].a, st.rows[0].b, st.rows[0].s, st.written.diff[0]], [0, 7, 5, 5]);

    // Tens: 2 < 5 → hundreds' puck → 12 tens → take 5 → 7; hundreds: 3 − 1 = 2
    await S.tap('lane1m');
    assert.equal((await S.state()).calling, 2);
    await S.tap('puck2');
    await S.tap('lane1m');
    await S.tap('lane2m');
    st = await S.state();
    assert.deepEqual([st.phase, st.written.answer], ['done', '275']);
    assert.deepEqual(st.written.vals.slice(0, 3), [
      [2, 12],
      [3, 2, 12],
      [4, 3],
    ]);
    if (process.env.MOTION) await wait(2200);
    assert.equal((await S.cells('.x')).length, 4, 'four crossed-out counts');
    assert.equal((await S.cells('.ln')).join(''), '275');
    await S.shot('2-done');
    await sameCamera(cam2, 'subtraction input');

    // Borrowing through a zero: 402 − 157. The empty tens can't be broken; the hundreds can.
    await S.problem(402, 157);
    await S.tap('lane0m');
    assert.equal((await S.state()).calling, 2);
    await S.tap('puck1'); // nothing to break there
    assert.deepEqual((await S.state()).written.vals.slice(0, 3), [[2], [0], [4]]);
    await S.tap('puck2');
    assert.equal((await S.state()).calling, 1, 'now the tens can break one');
    await S.tap('puck1');
    for (const p of [0, 1, 2]) await S.tap(`lane${p}m`);
    st = await S.state();
    assert.deepEqual([st.written.answer, st.written.vals[1]], ['245', [0, 10, 9]]);

    // A leading zero is left blank: 432 − 357 = 75
    await S.problem(432, 357);
    await S.tap('puck1');
    await S.tap('lane0m');
    await S.tap('puck2');
    for (const p of [1, 2]) await S.tap(`lane${p}m`);
    st = await S.state();
    assert.deepEqual([st.phase, st.written.answer, st.written.diff[2]], ['done', '75', '']);

    // Taking away more than there is is refused at the door
    await S.problem(157, 432);
    st = await S.state();
    assert.ok(st.b !== 432 && st.b <= st.a, 'never set up a take-away bigger than the start');
    assert.ok(await page.locator('[data-tool="subtraction-machine"] #nb.bad').count(), 'the bottom number is marked');

    assert.deepEqual(errors, []);
    console.log('ok', mode, `${width}x${height}`, process.env.MOTION ? 'motion' : 'reduced');
  } catch (err) {
    failures++;
    if (process.env.OUTPUT) await page.screenshot({ path: resolve(process.env.OUTPUT, `${mode}-failure.png`) });
    if (errors.length) console.log('page errors:', errors.join(' | ').slice(0, 1200));
    console.log(
      'FAIL',
      mode,
      err.message,
      (err.stack || '').split('\n').find((l) => l.includes('algorithm-machines')),
    );
  }
  await page.close();
}

const only = process.env.ONLY;
if (!only || only === 'mouse') await run(false);
if (!only || only === 'touch') await run(true);
await browser.close();
process.exit(failures ? 1 : 0);
