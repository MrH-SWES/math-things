// Real dock launches, taps, drags, camera changes, resize and keyboard exits.
// Use GARDEN_URL=file:///.../Tool-Garden.html for a network-disabled run.
// With "roster", visit every dockable tool. An id runs just that entry.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { catalog } from '../catalog.js';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const base = new URL('../', import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const sizes = process.env.WIDTH ? [[+process.env.WIDTH, +process.env.HEIGHT]] : [[1920, 1080], [390, 844], [844, 390]];
const VOLUME = 'volume-space', BOARD = 'array-architect-3d', FRAME = 'ten-frame';
const filter = process.argv.slice(2);
const snapshot = (v) => v.tools.map(({ id, seat, state, position, yaw, scale }) => ({ id, seat, state, position, yaw, scale }));
let failures = 0;

async function run(width, height, touch) {
  const mode = touch ? 'touch' : 'mouse';
  const label = mode + '-' + width + 'x' + height;
  const page = await browser.newPage({
    viewport: { width, height }, hasTouch: touch, isMobile: touch,
    reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce', offline: process.env.GARDEN_URL?.startsWith('file:'),
  });
  page.setDefaultTimeout(20000);
  const cdp = await page.context().newCDPSession(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 250)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 250)); });
  if (!process.env.GARDEN_URL) await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== 'http://garden.test') return route.abort();
    const file = new URL(u.pathname.slice(1) || 'index.html', base);
    assert.ok(file.href.startsWith(base.href));
    await route.fulfill({ path: fileURLToPath(file) });
  });
  const view = () => page.evaluate(() => garden.inspect());
  const tool = async (id) => (await view()).tools.find((t) => t.id === id);
  const docks = () => page.evaluate(() => garden.docks());
  const camera = () => page.evaluate(() => garden.room().camera);
  const point = (id, ...p) => page.evaluate(([id, p]) => garden.point(id, ...p), [id, p]);
  const next = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))));
  const shot = async (name) => {
    if (process.env.OUTPUT) await page.screenshot({ path: resolve(process.env.OUTPUT, label + '-' + name + '.png') });
  };
  const press = (s) => touch ? page.locator(s).tap() : page.locator(s).click();
  const tap = ({ x, y }) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
  const fingers = (type, points) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(({ x, y }, i) => ({ x, y, id: i + 1 })),
  });
  async function drag(a, b) {
    if (touch) {
      await fingers('touchStart', [a]);
      for (let i = 1; i <= 6; i++)
        await fingers('touchMove', [{ x: a.x + (b.x - a.x) * i / 6, y: a.y + (b.y - a.y) * i / 6 }]);
      await fingers('touchEnd', []);
    } else {
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.move(b.x, b.y, { steps: 6 });
      await page.mouse.up();
    }
    await next();
  }
  async function choose(id, out = true) {
    if (await page.locator('#picker').isHidden()) await page.keyboard.press('g');
    await press('#picker button[data-' + (out ? 'id' : 'away') + '="' + id + '"]');
    await page.waitForFunction(([id, out]) => {
      const t = garden.inspect().tools.find((t) => t.id === id);
      return out ? t && !t.moving : !t;
    }, [id, out]);
    await next();
  }
  async function launch(id) {
    const slot = (await docks()).slots[0];
    assert.equal(slot.tool, null);
    await tap(await page.evaluate((p) => garden.world(...p), slot.pos));
    await page.locator('#picker').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#picker').getAttribute('aria-label'), 'Choose a tool for this dock');
    await choose(id);
    assert.equal((await tool(id)).seat, 0);
    assert.equal((await view()).focused, null, 'launch itself is not a second tap');
  }
  async function finished(id) {
    await page.waitForFunction((id) => garden.inspect().focused === id, id);
    await next();
    if (process.env.MOTION) await page.waitForTimeout(250);
  }
  async function checkFit(id) {
    const rect = (await tool(id)).rect;
    const { width: w, height: h } = page.viewportSize();
    assert.ok(rect.l >= 0 && rect.r <= w && rect.top >= 0 && rect.b <= h, id + ' clipped ' + JSON.stringify(rect));
    assert.ok(Math.max(rect.w / w, rect.h / h) >= 0.57, id + ' too small ' + JSON.stringify(rect));
    assert.ok(Math.abs(rect.x - w / 2) < w * 0.16 && Math.abs(rect.y - h / 2) < h * 0.21, id + ' off centre ' + JSON.stringify(rect));
    const button = await page.locator('#focusDone').boundingBox();
    assert.ok(button.x <= 20 && button.y <= 20 && button.width >= 86 && button.height >= 48);
    const boxes = await page.locator('[focused] :is(.accessory,.under,.slate):visible').evaluateAll((els) =>
      els.map((e) => e.getBoundingClientRect().toJSON()));
    for (const r of boxes) {
      assert.ok(r.left >= -1 && r.right <= w + 1 && r.top >= -1 && r.bottom <= h + 1, 'clipped control ' + JSON.stringify(r));
      assert.ok(r.left >= button.x + button.width || r.top >= button.y + button.height, 'covered Done');
    }
  }
  async function open(id, target) {
    const before = await view();
    const hardware = await camera();
    const pads = await docks();
    await tap(target);
    await finished(id);
    const after = await view();
    assert.equal(after.active, id);
    assert.notDeepEqual(after.camera, before.camera);
    assert.deepEqual(snapshot(after), snapshot(before), 'entry changed a tool');
    assert.deepEqual(after.tools.filter((t) => t.visible).map((t) => t.id), [id]);
    assert.equal((await docks()).visible, false);
    assert.equal(hardware, await camera());
    assert.equal(await page.locator('canvas').count(), 1);
    assert.equal(await page.locator('iframe').count(), 0);
    assert.equal(await page.locator('#docks:visible,#finish:visible,.move-grip:visible,.turn-grip:visible,.seat-dock:visible,.put-away:visible').count(), 0);
    await shot(id);
    await checkFit(id);
    return async (escape = false) => {
      const edited = await view();
      if (escape) await page.keyboard.press('Escape');
      else await press('#focusDone');
      await finished(null);
      const back = await view();
      assert.deepEqual(back.camera, before.camera, 'camera was not restored exactly');
      assert.equal(back.active, before.active, 'previous selection');
      assert.deepEqual(snapshot(back), snapshot(edited), 'exit lost an edit or moved a tool');
      // Edits can grow the working surface. The *pad*, yaw and root
      // beneath it, and every other station, must still be identical.
      const layout = (d) => ({ ...d, slots: d.slots.map((s) =>
        s.tool?.id === id ? { ...s, tool: { id, yaw: s.tool.yaw } } : s) });
      assert.deepEqual(layout(await docks()), layout(pads));
      assert.equal(hardware, await camera());
      assert.ok(back.tools.every((t) => t.visible));
      assert.ok(await page.locator('#focusDone').isHidden());
    };
  }
  async function workInFocus(id) {
    const targets = (await tool(id)).targets;
    const hit = async (p) => {
      await tap(p);
      await next();
    };
    switch (id) {
      case 'polygon-jig': {
        const corner = targets['0'], before = (await tool(id)).state.points;
        await drag(corner, { x: corner.x + 26, y: corner.y + 12 });
        const after = (await tool(id)).state.points;
        assert.notDeepEqual(after[0], before[0]);
        assert.deepEqual(after.slice(1), before.slice(1));
        break;
      }
      case 'plates-and-bags': {
        await hit(targets.plate0);
        await press('[focused] #bB');
        await next();
        if (process.env.MOTION) await page.waitForTimeout(750);
        await hit((await tool(id)).targets.bag0);
        const { B, done } = (await tool(id)).state;
        assert.deepEqual(B.placed, [0]);
        assert.deepEqual(done.P.c, [1, 0, 0]);
        assert.equal(done.B.r, 9);
        break;
      }
      case 'number-bond':
        await hit(targets.partA);
        await hit((await tool(id)).targets.partB);
        assert.deepEqual([(await tool(id)).state.a, (await tool(id)).state.b, (await tool(id)).state.whole], [1, 1, 2]);
        break;
      case 'hundred-chart':
        await hit(targets.n34);
        assert.deepEqual((await tool(id)).state.marks, [[34, ['teal'], false]]);
        break;
      case 'liquid-volume':
        await hit(targets.liter);
        assert.equal((await tool(id)).state.sink, 'liter');
        await hit((await tool(id)).targets.lever);
        assert.equal((await tool(id)).state.vessels.liter, 1);
        break;
      case 'money':
        await hit(targets.dime);
        assert.deepEqual((await tool(id)).state.left.pieces, { dime: 1 });
        break;
      case 'balance-scale':
        await hit(targets.n5);
        assert.deepEqual((await tool(id)).state.left, ['n5']);
        break;
      case 'place-value-cards':
        await hit(targets.d4);
        assert.deepEqual((await tool(id)).state.rail, ['4']);
        break;
      case 'rounding-blocks':
        await hit(targets.m1_0);
        assert.equal((await tool(id)).state.inFrame, 1);
        break;
      case 'rounding-waves':
        await drag(targets.ball, targets.peak);
        await page.waitForFunction((id) => garden.inspect().tools.find((t) => t.id === id).state.phase === 'settled', id);
        assert.equal((await tool(id)).state.result, 50);
        break;
      case 'line-up-the-ones':
        await hit(targets.s1);
        assert.notDeepEqual((await tool(id)).state.slots, undefined);
        break;
      case 'decimal-order':
        await hit(targets.card0);
        assert.ok((await tool(id)).state.rows.some((r) => r));
        break;
      case 'facts-table':
        await hit(targets.f3x4);
        assert.equal((await tool(id)).state.teal, 1);
        break;
      case 'division-machine':
        await hit(targets.lever);
        await page.waitForFunction((id) => garden.inspect().tools.find((t) => t.id === id).state.done, id);
        assert.deepEqual((await tool(id)).state.shares, [5, 5]);
        break;
      case 'area-model':
        await drag(targets.beadA, targets.a4);
        assert.deepEqual((await tool(id)).state.a, { n: 4, d: 3 });
        break;
      case 'geoboard':
        await hit(targets.bin);
        assert.equal((await tool(id)).state.bands.length, 1);
        break;
      case 'pattern-blocks':
        await hit(targets.w_square);
        assert.equal((await tool(id)).state.pieces.length, 1);
        break;
      case 'geo-lab':
        await hit(targets.d2_2);
        assert.deepEqual((await tool(id)).state.points, ['2_2']);
        break;
      case 'symmetry-fold':
        await hit(targets.tabPlus);
        await page.waitForFunction((id) => garden.inspect().tools.find((t) => t.id === id).state.folded, id);
        break;
      case 'coordinate-grid':
        await hit(targets.c3_4);
        assert.deepEqual((await tool(id)).state.points, [[3, 4]]);
        break;
      case 'solids':
        await hit(targets.w_sphere);
        assert.equal((await tool(id)).state.solids.length, 4);
        break;
      case 'cardinality-table':
        await hit(targets.seat0);
        await page.waitForFunction((id) => garden.inspect().tools.find((t) => t.id === id).state.total === 1, id);
        break;
      case 'spinner-dice':
        await hit(targets.d1x);
        assert.equal((await tool(id)).state.devices.length, 1);
        break;
      case 'color-sorter':
        // a bead can lie under another in a random mix, so go round the tubes a few times
        for (const c of Array(5).fill(['red', 'blue', 'yellow', 'green']).flat()) {
          await drag((await tool(id)).targets.b0, (await tool(id)).targets['t_' + c]);
          if ((await tool(id)).state.sorted) break;
        }
        assert.equal((await tool(id)).state.sorted, 1);
        break;
      case 'pair-sorter':
        await drag(targets.loose0, targets.pill0);
        assert.equal((await tool(id)).state.pills[0], 1);
        break;
      case 'graph-builder':
        await drag(targets.c0_3, targets.c0_7);
        assert.ok((await tool(id)).state.vals[0] > 6);
        break;
      case 'line-plot':
        await hit(targets.k3);
        await hit((await tool(id)).targets.k3);
        assert.equal((await tool(id)).state.marks['3/4'], 2);
        await hit((await tool(id)).targets.top3);
        assert.equal((await tool(id)).state.marks['3/4'], 1);
        break;
      case 'algebra-tiles':
        await hit(targets.well1);
        await page.waitForTimeout(400);
        assert.equal((await tool(id)).state.text, 'x');
        await hit((await tool(id)).targets.t1);
        await page.waitForTimeout(400);
        assert.equal((await tool(id)).state.text, '−x');
        break;
      case 'inequalities':
        await hit(targets.bead);
        assert.equal((await tool(id)).state.text, 'x ≥ 3');
        await drag((await tool(id)).targets.bead, targets.v7);
        assert.equal((await tool(id)).state.text, 'x ≥ 7');
        break;
      case 'double-number-line':
        await drag(targets.reader, targets.m4);
        assert.deepEqual((await tool(id)).state.reading, ['12', '20']);
        break;
      case 'nets':
        await hit(targets.solid);
        await page.waitForFunction(() => garden.inspect().tools.find((t) => t.id === 'nets').state.t === 1);
        break;
      case 'circles':
        await drag(targets.wheel, targets.at4);
        assert.ok(Math.abs((await tool(id)).state.t - 0.5) < 0.08);
        break;
      case 'crossing-lines':
        await drag(targets.b, targets.deg120);
        assert.ok(Math.abs((await tool(id)).state.b - 120) <= 2);
        break;
      case 'slicing-solids': {
        const y0 = (await tool(id)).state.yaw;
        await drag(targets.table, { x: targets.table.x + 120, y: targets.table.y });
        assert.ok(Math.abs((await tool(id)).state.yaw - y0) > 0.3);
        break;
      }
      case 'chance-lab':
        await hit(targets.maker0);
        assert.equal((await tool(id)).state.trials, 1);
        break;
      case 'euclids-playground':
        await hit(targets.g1_0);
        assert.equal((await tool(id)).state.points, 1);
        await press('[focused] #tool_segment');
        await drag((await tool(id)).targets.p0, targets.g3_2);
        assert.equal((await tool(id)).state.segments, 1);
        break;
      case 'puzzle-cube': {
        const q0 = (await tool(id)).state.q;
        await drag(targets.stand, { x: targets.stand.x + 120, y: targets.stand.y });
        assert.notDeepEqual((await tool(id)).state.q, q0);
        assert.ok((await tool(id)).state.solved);
        break;
      }
      case 'the-dial':
        await drag(targets.deg0, targets.deg90);
        assert.equal((await tool(id)).state.time, '12:15');
        break;
      case 'addition-machine':
        await hit(targets.lane0m);
        assert.equal((await tool(id)).state.phase, 'fuse');
        await hit((await tool(id)).targets.puck0);
        assert.deepEqual((await tool(id)).state.written.sum[0], 5);
        break;
      case 'multiplication-machine':
        await hit(targets.cell00);
        assert.equal((await tool(id)).state.bins.w[0], 24);
        await hit((await tool(id)).targets.puck0);
        assert.equal((await tool(id)).state.bins.w[0], 14);
        break;
      case 'subtraction-machine':
        await hit(targets.lane0m);
        assert.equal((await tool(id)).state.calling, 1);
        await hit((await tool(id)).targets.puck1);
        assert.deepEqual((await tool(id)).state.written.vals[0], [2, 12]);
        break;
      default:
        return;
    }
    assert.equal((await view()).focused, id);
    await shot(id + '-edited');
  }
  try {
    // Upper Garden tools show only with ?upper.
    const upper = catalog.some((t) => t.upper && filter.includes(t.id));
    await page.goto((process.env.GARDEN_URL || 'http://garden.test/') + '?test' + (upper ? '&upper' : ''));
    await page.waitForFunction(() => !!window.garden);
    await press('#dockToggle');
    if (filter.length) {
      const entries = catalog.filter((t) => t.dockable && (filter.includes('roster') || filter.includes(t.id)));
      assert.ok(entries.length);
      for (const { id } of entries) {
        await launch(id);
        await page.keyboard.press('Escape');
        await next();
        const t = await tool(id);
        const p = id === VOLUME || id === 'number-line' ? t.targets.x :
          id === 'exponent-understander' ? await point(id, 0, 0, 0) :
          { x: t.rect.x, y: Math.max(4, t.rect.y) };
        const close = await open(id, p);
        await workInFocus(id);
        await close();
        await choose(id, false);
        console.log('PASS', label, id);
      }
    } else {
      await launch(VOLUME);
      const stable = (await view()).camera;
      await drag((await tool(VOLUME)).targets.x, await point(VOLUME, 7, -0.22, 0.25));
      assert.equal((await tool(VOLUME)).state.n, 7, 'docked bead did not drag');
      assert.equal((await view()).focused, null);
      assert.deepEqual((await view()).camera, stable);
      await choose(FRAME);
      // A narrow screen turned to the new tool. The menu turns it back.
      if (width < height) await choose(VOLUME);
      const other = await tool(FRAME);
      await shot('before');
      const close = await open(VOLUME, (await tool(VOLUME)).targets.x);
      await page.keyboard.press('g');
      await tap({ x: width - 3, y: height - 3 });
      assert.ok(await page.locator('#picker').isHidden());
      assert.equal((await view()).active, VOLUME);
      await drag((await tool(VOLUME)).targets.x, await point(VOLUME, 9, -0.22, 0.25));
      assert.equal((await tool(VOLUME)).state.n, 9, 'drag whilst focused');
      const size = width > height ? { width: 390, height: 844 } : { width: 844, height: 390 };
      await page.setViewportSize(size);
      await next();
      await checkFit(VOLUME);
      await page.setViewportSize({ width, height });
      await next();
      const input = page.locator('[focused] #fx');
      await input.fill('35');
      await next();
      assert.equal((await tool(VOLUME)).state.n, 35, 'extend ruler beyond its pad');
      await checkFit(VOLUME);
      await shot('long-ruler');
      const eye = (await view()).camera;
      await drag({ x: 6, y: height - 15 }, { x: 89, y: height - 23 });
      assert.notDeepEqual((await view()).camera, eye, 'move the room whilst focused');
      await close();
      assert.deepEqual((await tool(FRAME)).state, other.state);
      await shot('returned');
      await choose(FRAME, false);
      await choose(VOLUME, false);
      await launch(BOARD);
      await page.keyboard.press('Escape');
      await next();
      const cell = () => point(BOARD, 3.5, -8.5, 0);
      const back = await open(BOARD, await cell());
      await tap(await cell());
      const math = (await tool(BOARD)).state;
      assert.deepEqual([math.x, math.y], [4, 8]);
      await back(true);
      assert.equal((await view()).active, null);
      assert.deepEqual((await tool(BOARD)).state, math);
      console.log('PASS', label, 'dock, drag, Focus, resize, other tool, edit, Done, Escape, exact camera');
    }
    assert.deepEqual(errors, []);
  } catch (e) {
    failures++;
    console.error('FAIL', label, e.stack.slice(0, 850), errors.slice(0, 4));
    const v = await view().catch(() => null);
    console.log('room', v?.active, v?.focused, v?.tools.map((t) => [t.id, t.seat, t.rect]));
    await shot('failed').catch(() => {});
  } finally { await page.close(); }
}
try {
  for (const [w, h] of sizes)
    for (const touch of [false, true])
      if (!process.env.ONLY || process.env.ONLY === (touch ? 'touch' : 'mouse')) await run(w, h, touch);
} finally { await browser.close(); }
process.exitCode = failures ? 1 : 0;
