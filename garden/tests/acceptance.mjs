// Real pointer input only. The ?test hook reads model values and projects known
// grip locations. It never invokes an operation or changes the viewpoint.
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const base = new URL('../', import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const tests = process.argv.slice(2);
let failures = 0;
const slug = [
  'volume-space',
  'array-architect-3d',
  'division-architect-3d',
  'bar-model-3d',
  'multiple-stacks',
  'exponent-understander',
  'fraction-number-line',
  'fraction-pieces',
  'partial-quotients',
  'fair-share',
  'fair-share-estimate',
  'zooming-number-line',
];
const take = (name) => !tests.length || tests.includes(name);
function checkCamera(a, b, context) {
  const delta = Math.max(...a.map((n, i) => Math.abs(n - b[i])));
  assert.ok(delta < 1e-7, context + ' camera changed by ' + delta);
}

async function run(touch) {
  const mode = touch ? 'touch' : 'mouse';
  const width = +process.env.WIDTH || (touch ? 1024 : 1366),
    height = +process.env.HEIGHT || 768;
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: touch,
    offline: process.env.GARDEN_URL?.startsWith('file:'),
    reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce',
  });
  const cdp = await page.context().newCDPSession(page);
  const errors = new Set();
  if (process.env.TRACE) {
    await page.addInitScript(() => {
      for (const k of ['pointerdown', 'pointercancel', 'pointerup', 'lostpointercapture', 'click', 'change']) {
        document.addEventListener(
          k,
          (e) => {
            const t = e.composedPath()[0];
            console.log('INPUT', k, t.dataset?.id || t.id || t.tagName, e.pointerId, e.detail, e.clientX, e.clientY);
          },
          true,
        );
      }
    });
    page.on('console', (m) => {
      if (m.text().startsWith('INPUT')) console.log(m.text());
    });
  }
  page.on('pageerror', (e) => {
    if (!errors.has(e.message)) console.log('ERROR', e.stack?.slice(0, 520));
    errors.add(e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error' && !errors.has(m.text())) {
      console.log(m.text().slice(0, 420));
      errors.add(m.text());
    }
  });
  page.setDefaultTimeout(7000);
  if (!process.env.GARDEN_URL) {
    // Static HTTP responses, with no external network or running server needed.
    await page.route('**/*', async (route) => {
      const u = new URL(route.request().url());
      if (u.origin !== 'http://garden.test') return route.abort();
      const file = new URL(u.pathname.slice(1) || 'index.html', base);
      assert.ok(file.href.startsWith(base.href));
      await route.fulfill({ path: fileURLToPath(file) });
    });
  }
  const url = process.env.GARDEN_URL || 'http://garden.test/';
  await page.goto(url + '?test');
  await page.waitForFunction(() => !!window.garden);
  const inspect = () => page.evaluate(() => window.garden.inspect());
  const tool = async (i) => (await inspect()).tools.find((t) => t.id === slug[i]);
  const state = async (i) => (await tool(i)).state;
  const parked = (i) => page.evaluate((id) => window.garden.parked(id), slug[i]);
  const target = async (i, k) => (await tool(i)).targets[k];
  const point = (i, ...v) => page.evaluate(([id, p]) => window.garden.point(id, ...p), [slug[i], v]);
  const shot = async (name) => {
    if (process.env.OUTPUT) await page.screenshot({ path: resolve(process.env.OUTPUT, mode + '-' + name + '.png') });
  };
  const wait = (ms) => page.waitForTimeout(ms);
  const press = (loc) => (touch ? loc.tap() : loc.click());
  const tap = ({ x, y }) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  const button = (i, id) => page.locator('[data-tool="' + slug[i] + '"] #' + id);
  const fingers = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(({ x, y }, i) => ({ x, y, id: i + 1 })) });
  async function drag(a, b, kind = 'left') {
    if (touch) {
      await fingers('touchStart', [a]);
      for (let i = 1; i <= 6; i++)
        await fingers('touchMove', [{ x: a.x + ((b.x - a.x) * i) / 6, y: a.y + ((b.y - a.y) * i) / 6 }]);
      await fingers('touchEnd', []);
    } else {
      await page.mouse.move(a.x, a.y);
      await page.mouse.down({ button: kind });
      await page.mouse.move(b.x, b.y, { steps: 6 });
      await page.mouse.up({ button: kind });
    }
  }
  async function floorTap() {
    const view = await inspect();
    const spot = await page.evaluate(({ tools }) => {
      for (const y of [innerHeight - 9, 9, innerHeight * 0.32, innerHeight * 0.68]) {
        for (const x of [innerWidth - 9, 9, innerWidth * 0.5, innerWidth * 0.25, innerWidth * 0.75]) {
          if (document.elementFromPoint(x, y)?.tagName !== 'CANVAS') continue;
          if (!tools.some(({ rect: r }) => x > r.l - 10 && x < r.r + 10 && y > r.top - 10 && y < r.b + 10))
            return { x, y };
        }
      }
    }, view);
    assert.ok(spot, 'no exposed floor for tap');
    await tap(spot);
  }
  async function hideControls() {
    await floorTap();
    assert.equal((await inspect()).active, null);
    assert.ok(await page.locator('#picker').isHidden());
    assert.equal(
      await page
        .locator('.accessory:visible,.under:visible,.pin:visible,.slate:visible,.move-grip:visible,.chip:visible')
        .count(),
      0,
    );
  }
  async function toggle(i, keyboard = false) {
    const before = !!(await tool(i));
    if (await page.locator('#picker').isHidden()) {
      if (keyboard) await page.keyboard.press('g');
      else {
        if ((await inspect()).active) await hideControls();
        await floorTap();
      }
      await page.locator('#picker').waitFor({ state: 'visible' });
    }
    await press(page.locator('#picker button[data-id="' + slug[i] + '"]'));
    await page.waitForFunction(
      ([id, before]) => {
        const t = window.garden.inspect().tools.find((t) => t.id === id);
        return before ? !t : t && !t.moving;
      },
      [slug[i], before],
    );
    if (!before) expectedCamera = (await inspect()).camera;
  }
  const initial = await inspect();
  assert.deepEqual(initial.tools, []);
  let originalCanvas = await page.locator('canvas').elementHandle();
  async function sameRoom() {
    assert.equal(await page.locator('canvas').count(), 1);
    assert.equal(await page.locator('iframe').count(), 0);
    assert.ok(await originalCanvas.evaluate((el) => el === document.querySelector('canvas')));
    assert.ok(await page.locator('#picker').isHidden());
    assert.deepEqual((await inspect()).tools, []);
    assert.equal(await page.locator('[data-tool]:visible').count(), 0);
  }
  await sameRoom();
  await shot('start');
  let expectedCamera = initial.camera;
  const stable = async () => checkCamera(expectedCamera, (await inspect()).camera, mode);
  async function core() {
    await drag({ x: width * 0.5, y: height * 0.5 }, { x: width * 0.5 + 2, y: height * 0.5 + 1 });
    assert.ok(await page.locator('#picker').isVisible());
    await stable();
    if (process.env.OUTPUT) {
      await page.locator('#picker').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      await shot('picker');
    }
    await toggle(0);
    await wait(600);
    for (const [axis, end] of [
      ['x', [7, -0.22, 0.25]],
      ['y', [-0.22, 4, 0.25]],
      ['z', [7.4, -0.22, 3]],
    ]) {
      await drag(await target(0, axis), await point(0, ...end));
      await wait(400);
      await stable();
    }
    const prism = await state(0);
    assert.deepEqual([prism.n, prism.rows, prism.layers], [7, 4, 3]);
    const pos = (await tool(0)).position;
    await shot('prism');
    await toggle(1);
    await stable();
    const a = await tool(0);
    assert.deepEqual(pos, a.position);
    await tap(await point(1, 7.5, -6.5, 0));
    const array = await state(1);
    assert.deepEqual([array.x, array.y], [8, 6]);
    await stable();
    await press(button(1, 'modeMul'));
    await wait(450);
    const built = await state(1);
    assert.deepEqual([built.x, built.y, built.notation], [8, 6, 'mul']);
    await shot('pair');
    await toggle(0);
    await stable();
    assert.deepEqual(await parked(0), prism);
    assert.deepEqual(await state(1), built);
    await toggle(0);
    await stable();
    assert.deepEqual(await state(1), built);
    assert.deepEqual(await state(0), prism);
    assert.deepEqual((await tool(0)).position, pos);
    assert.equal((await tool(0)).yaw, a.yaw);
    await shot('restored');
    await toggle(1);
    await tap(await target(0, 'x'));
    await press(page.getByRole('button', { name: 'Put away Volume Space' }));
    await page.waitForFunction(() => garden.inspect().tools.length === 0);
    await stable();
    await sameRoom();
    await shot('empty');
  }
  // Measure a pair of *rendered* instances. The sample includes the cell,
  // the tray, all ancestor transforms and the actual geometry's inset.
  const unit = (i) => page.evaluate((id) => window.garden.unit(id), slug[i]);
  async function sharedScale() {
    await toggle(0);
    await toggle(1);
    const before = await state(1);
    const prism = await unit(0);
    const array = await unit(1);
    function checkUnits(sample) {
      assert.ok(sample.count >= 2);
      assert.ok(Math.abs(sample.pitch - 1) < 1e-6, 'world cell pitch');
      for (let i = 0; i < 3; i++) {
        assert.ok(Math.abs(sample.edges[i] - 0.9) < 1e-6, 'rendered enamel edge');
        assert.ok(Math.abs(sample.edges[i] - prism.edges[i]) < 1e-6, 'prism and array edge lengths');
      }
    }
    checkUnits(prism);
    checkUnits(array);
    const initialPrism = await state(0);
    await tap(await target(0, 'x'));
    assert.deepEqual(await state(0), initialPrism);
    await drag(await target(0, 'x'), await point(0, 9, -0.22, 0.25));
    await wait(550);
    const resized = await state(0);
    assert.equal(resized.n, 9);
    assert.notEqual(initialPrism.n, resized.n);
    checkUnits(await unit(0));
    await stable();
    // With menus hidden the first tap only reveals the board's controls.
    await hideControls();
    await tap(await point(1, 3.5, -4.5, 0));
    assert.deepEqual(await state(1), before);
    const grip = page.getByRole('button', { name: 'Move Array Board' });
    const box = await grip.boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, 'move grip has a generous hit area');
    const origin = (await tool(1)).position;
    const a = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const dx = -width * 0.033,
      dy = height * 0.055;
    await drag(a, { x: a.x + dx, y: a.y + dy });
    const moved = await tool(1);
    assert.ok(Math.hypot(moved.position[0] - origin[0], moved.position[1] - origin[1]) > 0.3);
    assert.equal(moved.position[2], origin[2]);
    assert.deepEqual(moved.state, before);
    assert.deepEqual(await state(0), resized);
    const placed = await unit(1);
    checkUnits(placed);
    for (let i = 0; i < 3; i++)
      assert.ok(Math.abs(placed.center[i] - array.center[i] - (moved.position[i] - origin[i])) < 1e-6);
    await stable();
    await hideControls();
    await shot('shared-scale');
    assert.equal((await inspect()).tools.length, 2);
    await tap(await point(1, 2.5, -2.5, 0));
    assert.equal((await inspect()).active, slug[1]);
    assert.deepEqual(await state(1), before);
    await hideControls();
    await toggle(0);
    assert.deepEqual(await parked(0), resized);
    assert.deepEqual((await tool(1)).position, moved.position);
    await toggle(0);
    assert.deepEqual(await state(0), resized);
    checkUnits(await unit(0));
    checkUnits(await unit(1));
    await press(page.getByRole('button', { name: 'Put away Volume Space' }));
    await page.waitForFunction(() => garden.inspect().tools.length === 1);
    await tap(await point(1, 1.5, -2.5, 0));
    assert.deepEqual(await state(1), before);
    await press(page.getByRole('button', { name: 'Put away Array Board' }));
    await page.waitForFunction(() => garden.inspect().tools.length === 0);
    await sameRoom();
    await stable();
  }
  const operations = {
    2: async () => {
      const p = await target(2, 'slider');
      await drag(p, { x: p.x, y: p.y + 116 });
      const d = await state(2);
      assert.equal(d.rows, 4);
      assert.equal(d.quotient, 4);
      assert.equal(d.remainder, 0);
    },
    3: async () => {
      await tap(await point(3, 8, 0, 0.46));
      assert.deepEqual((await state(3)).bars[0].cuts, [5, 8]);
      await press(button(3, 'undo'));
      assert.deepEqual((await state(3)).bars[0].cuts, [5]);
      await press(button(3, 'askTool'));
      await tap(await point(3, 2, 0, 0.46));
      assert.deepEqual((await state(3)).bars[0].ask, [0]);
    },
    4: async () => {
      const cell = await target(4, 6);
      await tap(cell);
      await wait(320);
      await press(page.locator('[data-f="3"]'));
      await tap(cell);
      assert.deepEqual((await state(4)).stacks[6], [2, 3]);
      await tap(await target(4, 7));
      assert.deepEqual((await state(4)).stacks[7], []);
    },
    5: async () => {
      await press(button(5, 'plusBtn'));
      await press(button(5, 'sepBtn'));
      const d = await state(5);
      assert.equal(d.power, 4);
      assert.equal(d.expand, true);
      assert.match(await button(5, 'expoEq').innerText(), /81/);
      assert.match(await button(5, 'multEq').innerText(), /12/);
    },
    6: async () => {
      await drag(await target(6, 'bead'), await point(6, 0.75, -0.22, 0.165));
      let d = await state(6);
      assert.equal(d.numerator / d.denominator, 0.75);
      await press(button(6, 'decimalMode'));
      d = await state(6);
      assert.equal(d.mode, 'decimal');
      assert.equal(d.numerator / d.denominator, 0.75);
    },
    7: async () => {
      const c = await target(7, 'circle');
      await drag(await target(7, 'half'), c);
      const d = await state(7);
      assert.equal(d.pieces[0].d, 2);
      assert.notEqual(d.pieces[0].slot, null);
      await press(button(7, 'more'));
      assert.equal((await state(7)).wholes, 2);
      assert.equal((await state(7)).pieces[0].d, 2);
    },
    8: async () => {
      for (const k of [20, 5, 1]) {
        await tap(await target(8, k));
        await wait(220);
      }
      const d = await state(8);
      assert.deepEqual(
        d.steps.map((s) => s.p),
        [120, 30, 6],
      );
      await press(button(8, 'undo'));
      await press(button(8, 'mType'));
      await button(8, 'groups').fill('1');
      await press(button(8, 'dropBtn'));
      assert.deepEqual(
        (await state(8)).steps.map((s) => s.p),
        [120, 30, 6],
      );
      await press(button(8, 'mChoose'));
    },
    9: async () => {
      await tap(await target(9, 'deal2'));
      await wait(500);
      assert.deepEqual((await state(9)).bank, [7, 5, 1]);
      await tap(await target(9, 'trade2'));
      assert.deepEqual((await state(9)).bank, [7, 15, 0]);
      for (let n = 0; n < 5; n++) {
        await wait(160);
        await tap(await target(9, 'deal1'));
      }
      assert.deepEqual((await state(9)).bank, [7, 0, 0]);
      await tap(await target(9, 'trade1'));
      await wait(200);
      for (let n = 0; n < 3; n++) {
        await tap(await target(9, 'deal0'));
        await wait(150);
      }
      const d = await state(9);
      assert.deepEqual(d.bank, [1, 0, 0]);
      assert.equal(d.phase, 'done');
      assert.ok(d.plates.every((p) => p[2] === 1 && p[1] === 5 && p[0] === 2));
      await press(button(9, 'pv'));
      assert.ok((await state(9)).colors);
    },
    10: async () => {
      await tap(await target(10, 'trade2'));
      await wait(500);
      assert.deepEqual((await state(10)).bank, [2, 83, 0, 0]);
      await button(10, 'rounds').fill('3');
      await press(button(10, 'dealBtn'));
      const d = await state(10);
      assert.deepEqual(d.bank, [2, 5, 0, 0]);
      assert.ok(d.plates.every((p) => p[1] === 3));
      assert.ok(!d.colors);
      await wait(590);
      await tap(await target(10, 'trade1'));
      await wait(350);
      assert.deepEqual((await state(10)).bank, [52, 0, 0, 0]);
      await button(10, 'rounds').fill('2');
      await press(button(10, 'dealBtn'));
      await wait(260);
      await tap(await target(10, 'deal0'));
      const done = await state(10);
      assert.ok(done.plates.every((p) => p[1] === 3 && p[0] === 2));
      assert.equal(done.phase, 'done');
      assert.deepEqual(done.bank, [0, 0, 0, 0]);
    },
    11: async () => {
      // The bead now uses the Garden scale. Only a drag edits the value.
      // proofs.mjs exercises intentional room zoom in its own session.
      const before = await tool(11);
      assert.equal(before.state.value, 1);
      await drag(before.targets.bead, await point(11, 4, -0.27, 0.17));
      const line = await tool(11);
      assert.equal(line.state.value, 4);
      const { floor, bands } = line.geometry;
      for (const band of bands) {
        assert.ok(Math.abs(band.low - floor - 10 ** band.place) < 1e-6);
        assert.ok(Math.abs(band.high - floor - 10 ** (band.place + 1)) < 1e-6);
      }
      assert.deepEqual(line.position, before.position);
      assert.equal(line.yaw, before.yaw);
    },
  };
  // The full-size sharing boards can extend past the edge of the room's
  // initial view. Zoom the room with real input, including a pinch whose
  // first finger is over a board. No direct camera manipulation in tests.
  async function seeBoard(i) {
    const before = await tool(i);
    const size = before.rect;
    const amount = Math.max(1.6, Math.min(4.8, 1.28 * Math.max(size.w / width, size.h / height)));
    const oldPose = (await inspect()).camera;
    const distance = ({ camera: c }) => Math.hypot(c[0] - c[7], c[1] - c[8], c[2] - c[9]);
    if (touch) {
      // The written record can occupy the middle of a portrait screen.
      // Start both fingers on the canvas and keep the pinch centered.
      const spread = await page.evaluate(() => {
        const canvas = document.querySelector('canvas');
        const onCanvas = (x) => document.elementFromPoint(x, innerHeight / 2) === canvas;
        return [0.2, 0.3, 0.4].map((f) => innerWidth * f)
          .find((s) => onCanvas(innerWidth / 2 - s) && onCanvas(innerWidth / 2 + s));
      });
      assert.ok(spread, 'no clear canvas for the room pinch');
      const pair = (s) => [
        { x: width * 0.5 - s, y: height * 0.5 },
        { x: width * 0.5 + s, y: height * 0.5 },
      ];
      // The view follows a pinch gently, so a big change takes a few of them.
      for (let k = 0, left = 1; k < 12 && left > 0; k++) {
        await fingers('touchStart', pair(spread));
        for (let n = 1; n <= 6; n++) {
          await fingers('touchMove', pair(spread / Math.pow(2.2, n / 6)));
          await wait(20);
        }
        await fingers('touchEnd', []);
        await wait(40);
        left = amount * distance({ camera: oldPose }) - distance(await inspect());
      }
    } else {
      // A scrollable record can sit across the middle of a phone.
      // Wheel over the nearest exposed canvas, never through the slate.
      const at = await page.evaluate(() => {
        const canvas = document.querySelector('canvas');
        for (let d = 0; d < Math.max(innerWidth, innerHeight) / 2; d += 8) {
          for (const [dx, dy] of [[0, d], [0, -d], [d, 0], [-d, 0]]) {
            const x = innerWidth / 2 + dx, y = innerHeight / 2 + dy;
            if (document.elementFromPoint(x, y) === canvas) return { x, y };
          }
        }
      });
      assert.ok(at, 'no clear canvas for the room wheel');
      await page.mouse.move(at.x, at.y);
      for (let k = 0; k < 60 && distance(await inspect()) < amount * distance({ camera: oldPose }); k++) {
        await page.mouse.wheel(0, 120); // one notch
        await wait(20);
      }
    }
    await wait(500);
    // Stop any residual pan with the normal picker.
    await page.keyboard.press('g');
    await page.keyboard.press('Escape');
    const after = await tool(i);
    assert.notDeepEqual((await inspect()).camera, oldPose);
    assert.deepEqual(after.position, before.position);
    assert.deepEqual(after.scale, before.scale);
    assert.deepEqual(after.state, before.state);
  }
  async function other(i) {
    await toggle(i);
    if (i === 9 || i === 10) await seeBoard(i);
    const pose = (await inspect()).camera;
    const stationary = async () => checkCamera(pose, (await inspect()).camera, mode + ' ' + slug[i]);
    await operations[i]();
    await stationary();
    await wait(430);
    await shot(slug[i]);
    const { state: after, position, yaw } = await tool(i);
    await toggle(i);
    await stationary();
    assert.deepEqual(await parked(i), after);
    await toggle(i);
    const back = await tool(i);
    assert.deepEqual(back.state, after);
    assert.deepEqual(back.position, position);
    assert.equal(back.yaw, yaw);
    const recalled = (await inspect()).camera;
    await toggle(i);
    checkCamera(recalled, (await inspect()).camera, 'park recalled tool');
    await sameRoom();
  }
  async function details() {
    await toggle(0);
    for (const [axis, n] of [
      ['x', 10],
      ['y', 3],
      ['z', 2],
    ])
      await button(0, 'f' + axis).fill(String(n));
    assert.equal(await button(0, 'recRes').innerText(), '60');
    await press(button(0, 'pvToggle'));
    await wait(360);
    assert.ok((await state(0)).pv);
    await press(button(0, 'sepBtn'));
    await wait(530);
    assert.ok((await state(0)).separate);
    await shot('separated');
    await press(button(0, 'modeGrid'));
    assert.ok(await button(0, 'fz').isHidden());
    assert.ok(!(await state(0)).separate);
    assert.equal(await button(0, 'recRes').innerText(), '30');
    await press(button(0, 'modeSolid'));
    await wait(550);
    const from = await tool(0);
    const grip = await page.getByRole('button', { name: 'Move Volume Space' }).boundingBox();
    const p = { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 };
    await drag(p, { x: p.x + width * 0.075, y: p.y + height * 0.048 });
    const after = await tool(0);
    assert.notDeepEqual(after.position, from.position);
    assert.deepEqual(after.state, from.state);
    await stable();
    await toggle(0);
    await toggle(0);
    assert.deepEqual((await tool(0)).position, after.position);
    assert.deepEqual(await state(0), from.state);
    await toggle(0);

    await toggle(1);
    await button(1, 'dialNum').fill('24');
    await button(1, 'dialNum').press('Enter');
    let s = await state(1);
    assert.deepEqual([s.x, s.y, s.lock], [4, 6, 'total']);
    await press(button(1, 'pivotBtn'));
    await wait(750);
    s = await state(1);
    assert.deepEqual([s.x, s.y, s.lock], [6, 4, 'total']);
    await press(button(1, 'lockTotal'));
    await drag(await target(1, 'x'), await point(1, 8.5, 1.95, 0.35));
    s = await state(1);
    assert.deepEqual([s.x, s.y, s.lock], [9, 4, null]);
    await press(button(1, 'lockY'));
    await tap(await point(1, 4.5, -8.5, 0));
    s = await state(1);
    assert.deepEqual([s.x, s.y, s.lock], [5, 4, 'y']);
    await press(button(1, 'lockY'));
    await toggle(1);
    await stable();
  }
  async function together() {
    const ids = [0, 1, 2, 4, 7, 5];
    const poses = new Map();
    // A tablet can bring out the entire set using only the floor picker.
    // Exercise the keyboard shortcut in the desktop run.
    for (const i of ids) {
      await toggle(i, !touch);
      const now = await inspect();
      for (const t of now.tools) {
        assert.ok(
          t.scale.every((s) => Math.abs(s - 1) < 1e-7),
          t.id + ' changed scale',
        );
        if (poses.has(t.id)) assert.deepEqual(t.position, poses.get(t.id));
        else poses.set(t.id, t.position);
      }
      if (now.tools.length === 4) await shot('four');
      await stable();
    }
    const saved = await inspect();
    assert.equal(saved.tools.length, 6);
    if (touch) await hideControls();
    else await page.keyboard.press('Escape');
    assert.equal(await page.locator('[data-tool][active]').count(), 0);
    await shot('six');
    const x = (await state(1)).x;
    await tap(await point(1, 1.5, -3.5, 0));
    assert.equal((await state(1)).x, x);
    await tap(await point(1, 1.5, -3.5, 0));
    assert.notEqual((await state(1)).x, x);
    for (const i of [0, 2, 4, 7, 5]) {
      assert.deepEqual(await state(i), saved.tools.find((t) => t.id === slug[i]).state);
    }
    await stable();
    for (const i of [2, 5, 1, 7, 4, 0]) await toggle(i, !touch);
    await sameRoom();
    await stable();
  }
  async function navigation() {
    await toggle(0);
    await toggle(1);
    const before = await inspect();
    const math = before.tools.map((t) => t.state);
    const distance = ({ camera: c }) => Math.hypot(c[0] - c[7], c[1] - c[8], c[2] - c[9]);
    const floor = { x: width * 0.09, y: height * 0.93 };
    const shift = Math.min(50, height * 0.075);
    if (touch) {
      const pts = (d) => [
        { x: floor.x + d, y: floor.y - d / 3 },
        { x: floor.x + 72 + d, y: floor.y - d / 3 },
      ];
      await fingers('touchStart', pts(0));
      await fingers('touchMove', pts(shift / 2));
      await fingers('touchMove', pts(shift));
      await fingers('touchEnd', []);
    } else await drag(floor, { x: floor.x + shift, y: floor.y - shift / 3 });
    await wait(420);
    await page.keyboard.press('g');
    await page.keyboard.press('Escape');
    const pan = await inspect();
    assert.notDeepEqual(pan.camera.slice(-3), before.camera.slice(-3));
    checkCamera(before.camera.slice(3, 7), pan.camera.slice(3, 7), 'pan changed angle');
    assert.ok(Math.abs(distance(pan) - distance(before)) < 1e-7);
    assert.deepEqual(
      pan.tools.map((t) => t.state),
      math,
    );
    if (touch) {
      // Twist two fingers on the open floor to turn the room.
      const c = { x: floor.x + 36, y: floor.y };
      const pts = (t) => [-1, 1].map((k) => ({ x: c.x + k * 36 * Math.cos(t), y: c.y + k * 36 * Math.sin(t) }));
      await fingers('touchStart', pts(0));
      for (let i = 1; i <= 6; i++) await fingers('touchMove', pts((0.5 * i) / 6));
      await fingers('touchEnd', []);
    } else await drag(floor, { x: floor.x + width * 0.05, y: floor.y - height * 0.025 }, 'right');
    await wait(400);
    const orb = await inspect();
    assert.notDeepEqual(orb.camera.slice(3, 7), pan.camera.slice(3, 7));
    // Turning goes round the tool nearest the hand, so the middle of the view may move with it.
    assert.ok(Math.abs(distance(pan) - distance(orb)) < 1e-7, 'orbit changed distance');
    assert.deepEqual(
      orb.tools.map((t) => t.state),
      math,
    );
    await shot('navigation');
    await page.keyboard.press('g');
    const pose = (await inspect()).camera;
    await toggle(0, true);
    await toggle(1, true);
    checkCamera(pose, (await inspect()).camera, 'park after moving');
    await toggle(1, true);
    assert.deepEqual(await state(1), math[1]);
    await tap(await point(1, 2.5, -3.5, 0));
    assert.equal((await state(1)).x, 3);
    await toggle(1, true);
    assert.notDeepEqual((await inspect()).camera, pose, 'recall frames the tool in its own orientation');
  }
  for (const [test, fn] of [
    ['core', core],
    ['shared-scale', sharedScale],
    ...Object.keys(operations)
      .filter((k) => k !== '9' && k !== '10')
      .map((k) => [k, () => other(+k)]),
    ['details', details],
    ['together', together],
    ['navigation', navigation],
    ['9', () => other(9)],
    ['10', () => other(10)],
  ]) {
    if (!take(test)) continue;
    try {
      await fn();
      console.log('PASS', mode, test, slug[test] || '');
    } catch (e) {
      failures++;
      console.error('FAIL', mode, test, e.stack.slice(0, 700));
      await shot('failed-' + test);
      console.log(JSON.stringify((await inspect()).tools).slice(0, 750));
      await page.reload();
      await page.waitForFunction(() => !!window.garden);
      originalCanvas = await page.locator('canvas').elementHandle();
    }
  }
  failures += errors.size;
  await page.close();
}
try {
  if (process.env.ONLY !== 'touch') await run(false);
  if (process.env.ONLY !== 'mouse') await run(true);
} finally {
  await browser.close();
}
process.exitCode = failures ? 1 : 0;
