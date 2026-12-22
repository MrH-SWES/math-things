// Real Chromium input for the Garden proofs. The test hook only projects
// points and reports the model and the rendered world transforms.
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Box3, BoxGeometry, Mesh } from '../vendor/build/three.module.min.js';
import { UNIT } from '../units.js';
const args = Object.fromEntries(process.argv.slice(2).map((s) => s.split('=')));
const { chromium } = await import(args.playwright || process.env.PLAYWRIGHT || 'playwright');
const root = new URL('../', import.meta.url);
const launch = () =>
  chromium.launch({
    executablePath: args.chrome || process.env.CHROME || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
const out = args.output || process.env.OUTPUT;
if (out) mkdirSync(out, { recursive: true });
const layouts = {
  desktop: [1366, 768, false],
  portrait: [390, 844, true],
  wide: [844, 390, true],
  tablet: [1024, 768, true],
};
if (args.size) layouts.custom = [...args.size.split('x').map(Number), true];
const LINE = 'zooming-number-line';
const near = (n, v, eps = 1e-6) => assert.ok(Math.abs(n - v) <= eps, n + ' vs ' + v);
const dist = (c) => Math.hypot(c[0] - c[7], c[1] - c[8], c[2] - c[9]);
const same = (a, b, eps) => {
  assert.equal(a.length, b.length);
  a.forEach((v, i) => near(v, b[i], eps));
};
// Full cell envelopes, separate from the inset enamel. No calibration
// pieces are added to the live scene. Compare to measured mesh edges.
function checkLengths({ floor, bands }) {
  const boundary = (place) => bands.find((b) => b.place === place).low;
  function fixture(x, y, z, bottom) {
    const piece = new Mesh(new BoxGeometry(x * UNIT, y * UNIT, z * UNIT));
    piece.position.z = bottom + (z * UNIT) / 2;
    const box = new Box3().setFromObject(piece, true);
    near(box.min.z, bottom);
    return box.max.z;
  }
  near(fixture(1, 1, 1, floor), boundary(0));
  const ten = fixture(1, 1, 10, floor);
  near(ten, boundary(1));
  let stack = ten;
  for (let i = 1; i < 10; i++) stack = fixture(1, 1, 10, stack);
  near(stack, boundary(2));
  near(fixture(10, 10, 1, floor), boundary(0), 1e-6);
  near(fixture(10, 1, 10, floor), boundary(1), 1e-6);
}
let failed = 0;
async function run(browser, name, which) {
  const [W, H, touch] = layouts[name];
  const page = await browser.newPage({
    viewport: { width: W, height: H },
    hasTouch: touch,
    isMobile: touch,
    offline: !!args.offline,
    reducedMotion: args.motion ? 'no-preference' : 'reduce',
    deviceScaleFactor: +args.dpr || 1,
  });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('PAGE ERROR', e.message.slice(0, 200));
  });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 240));
  });
  page.setDefaultTimeout(8000);
  const cdp = await page.context().newCDPSession(page);
  const wait = (ms) => page.waitForTimeout(ms);
  const get = () => page.evaluate(() => window.garden.inspect());
  const tool = async (id) => (await get()).tools.find((t) => t.id === id);
  const point = async (id, ...pos) => page.evaluate(([id, pos]) => window.garden.point(id, ...pos), [id, pos]);
  const shot = async (s) => out && page.screenshot({ path: join(out, which + '-' + name + '-' + s + '.png') });
  // Read a rendered pixel in the interior of the band, well away from
  // the boundary. A colourful hairline on clear glass must fail this test.
  async function checkPaint(y, hex) {
    const data = await page.screenshot({ clip: { x: Math.floor(W * 0.6), y: Math.round(y), width: 2, height: 2 } });
    const rgb = await page.evaluate(async (png) => {
      const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(1, 1).getContext('2d');
      canvas.drawImage(bitmap, 0, 0, 1, 1);
      bitmap.close();
      return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
    }, data.toString('base64'));
    const centre = (v) => v.map((n) => n - (v[0] + v[1] + v[2]) / 3);
    const a = centre(rgb), b = centre(hex.match(/../g).map((n) => parseInt(n, 16)));
    const cosine = a.reduce((sum, v, i) => sum + v * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b));
    assert.ok(Math.max(...rgb) - Math.min(...rgb) > 30 && cosine > 0.9, rgb + ' expected a visible tint of #' + hex);
  }
  const press = async (l) => {
    await (touch ? l.tap() : l.click());
    await wait(130);
  };
  const tap = async (p) => {
    await (touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
    await wait(160);
  };
  const btn = (id, k) => page.locator('[data-tool="' + id + '"] #' + k);
  const viewReady = async () => {
    await wait(120);
    await page.waitForFunction(() => !window.garden.inspect().framing);
    await wait(120);
  };
  async function toggle(id) {
    const was = !!(await tool(id));
    if (await page.locator('#picker').isHidden()) await page.keyboard.press('g');
    await press(page.locator('#picker button[data-id="' + id + '"]'));
    await page.waitForFunction(
      ([id, was]) => {
        const t = garden.inspect().tools.find((t) => t.id === id);
        return was ? !t : t && !t.moving;
      },
      [id, was],
    );
    await wait(190);
  }
  const fingers = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(({ x, y }, i) => ({ x, y, id: i + 1 })) });
  const slide = (a, b, f) => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
  async function drag(a, b, right = false) {
    if (touch) {
      await fingers('touchStart', [a]);
      for (let i = 1; i <= 6; i++) await fingers('touchMove', [slide(a, b, i / 6)]);
      await fingers('touchEnd', []);
    } else {
      const button = right ? 'right' : 'left';
      await page.mouse.move(a.x, a.y);
      await page.mouse.down({ button });
      await page.mouse.move(b.x, b.y, { steps: 7 });
      await page.mouse.up({ button });
    }
    await wait(180);
  }
  async function pair(from, to) {
    await fingers('touchStart', from);
    for (let i = 1; i <= 6; i++)
      await fingers(
        'touchMove',
        from.map((p, k) => slide(p, to[k], i / 6)),
      );
    await fingers('touchEnd', []);
    await wait(225);
  }
  try {
    const url =
      args.url ||
      process.env.GARDEN_URL ||
      (args.offline ? new URL('Tool-Garden.html', root).href : 'http://garden.test/');
    if (url === 'http://garden.test/')
      await page.route('**/*', (route) => {
        const u = new URL(route.request().url());
        if (u.origin !== 'http://garden.test') return route.abort();
        const file = new URL(u.pathname.slice(1) || 'index.html', root);
        assert.ok(file.href.startsWith(root.href));
        return route.fulfill({ path: fileURLToPath(file) });
      });
    await page.goto(url + '?test');
    await page.waitForFunction(() => !!window.garden);
    const initial = await get();
    assert.equal(initial.tools.length, 0);
    if (args.thumbnail) {
      assert.ok(out);
      await toggle(args.thumbnail);
      if (args.thumbnail === 'prime-altar') {
        const t = await tool(args.thumbnail);
        await drag(t.targets.prime2, t.targets.stage);
        await drag(t.targets.prime5, t.targets.stage);
      }
      await page.keyboard.press('Escape');
      await page.addStyleTag({ content: 'html,body,main { background:transparent !important; }' });
      await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
      await wait(400);
      const r = (await tool(args.thumbnail)).rect;
      const width = Math.max(r.w + 70, ((r.h + 60) * 360) / 220);
      const clip = {
        x: r.x - width / 2,
        y: r.y - (width * 110) / 360,
        width,
        height: (width * 220) / 360,
        scale: 360 / width,
      };
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'webp', quality: 97, clip });
      writeFileSync(join(out, args.thumbnail + '.webp'), Buffer.from(data, 'base64'));
      return;
    }
    if (which === 'line') {
      const read = () => tool(LINE);
      await toggle(LINE);
      const t = await read();
      const g = t.geometry;
      const cam = (await get()).camera;
      same(cam, initial.camera);
      await shot('initial');
      console.log(
        name,
        'line',
        JSON.stringify({
          floor: g.floor,
          heights: g.bands.map((b) => b.low - g.floor),
          step: g.step,
          bead: t.targets.bead,
          position: t.position,
        }),
      );
      assert.equal(t.state.value, 1);
      assert.ok(
        t.targets.bead.x > 24 && t.targets.bead.x < W - 24 && t.targets.bead.y > 24 && t.targets.bead.y < H - 24,
        'bead out of reach',
      );
      near(g.floor, -0.14);
      const expected = [0.001, 0.01, 0.1, 1, 10, 100, 1000, 10000, 100000, 1000000];
      same(g.bands.map((b) => b.low - g.floor), expected);
      same(g.bands.map((b) => b.high - g.floor), expected.map((n) => n * 10));
      assert.deepEqual(g.bands.map((b) => b.color),
        ['7b00ff', 'ff9f0a', '64d2ff', 'dc143c', '4169e1', 'ffd700', '4cbb17', 'ff7f00', '6b3fa0', 'ff00ff']);
      assert.ok(g.bands.every((b) => b.opacity > 0 && !b.shadow));
      checkLengths(g);
      const one = g.marks.find(([n]) => n === 1);
      assert.ok(one && g.step === 1);
      if (touch) {
        // One finger lands on the bead, but the second arrives before it
        // moves. The same gesture must now belong entirely to the room.
        const b = t.targets.bead;
        await pair(
          [b, { x: b.x + 50, y: b.y }],
          [
            { x: b.x - 43, y: b.y },
            { x: b.x + 93, y: b.y },
          ],
        );
        const pinch = await read();
        assert.equal(pinch.state.value, 1);
        assert.ok(!pinch.geometry.dragging);
        same(pinch.geometry.bead, g.bead);
        assert.ok(dist((await get()).camera) < dist(cam) * 0.75, 'pinch starting on bead');
      }
      await press(btn(LINE, 'overview'));
      await viewReady();
      await shot('overview');
      near((await get()).camera[9], g.floor);
      for (const z of [1, 10, 100]) {
        const edge = await point(LINE, 0, 0, z);
        assert.ok(!edge.behind && edge.y > 0 && edge.y < H, 'overview lost ' + z);
      }
      await press(btn(LINE, 'findBtn'));
      await viewReady();
      await shot('find');
      const at = (await read()).targets.bead;
      assert.equal((await read()).geometry.step, 1, 'before pinch, show whole units');
      near(at.x, W / 2, 1);
      near(at.y, H / 2, 1);
      const before = (await get()).camera;
      if (touch) {
        const around = (s) => [
          { x: at.x - s, y: at.y },
          { x: at.x + s, y: at.y },
        ];
        await pair(around(32), around(119));
      } else {
        await page.mouse.move(at.x, at.y);
        await page.mouse.wheel(0, -2260);
        await wait(250);
      }
      await shot('tenths');
      const close = await read();
      const zoomed = (await get()).camera;
      console.log(
        name,
        'close',
        JSON.stringify({ old: dist(before), now: dist(zoomed), step: close.geometry.step, at: close.targets.bead }),
      );
      assert.ok(dist(zoomed) < dist(before) * 0.6, 'pinch did not move the room camera');
      same(close.geometry.bead, g.bead);
      assert.equal(close.state.value, 1);
      const afterOne = close.geometry.marks.find(([n]) => n === 1);
      same(afterOne[1], one[1]);
      near(close.targets.bead.x, at.x, 1);
      near(close.targets.bead.y, at.y, 1);
      assert.ok(close.geometry.step <= 0.1);
      for (const n of [0.9, 1.1]) {
        const other = close.geometry.marks.find((m) => m[0] === n);
        assert.ok(other, 'missing ' + n);
        near(Math.hypot(...other[1].slice(0, 2).map((v, i) => v - one[1][i])), 0.1);
      }
      const target = (n) => point(LINE, n, -0.27, 0.17);
      await drag(close.targets.bead, await target(1.3));
      assert.equal((await read()).state.value, 1.3, 'drag by three tenths');
      same((await get()).camera, zoomed);
      if (touch) {
        // Start dragging, then introduce a second finger without lifting.
        const first = (await read()).targets.bead;
        const last = await target(1.1);
        await fingers('touchStart', [first]);
        await fingers('touchMove', [last]);
        await wait(100);
        const dragState = await read();
        assert.ok(dragState.geometry.dragging);
        assert.equal(dragState.state.value, 1.1);
        const second = { x: last.x - 116, y: last.y };
        await fingers('touchStart', [last, second]);
        for (let k = 1; k <= 5; k++)
          await fingers('touchMove', [
            { x: last.x - k * 6, y: last.y },
            { x: second.x + k * 6, y: last.y },
          ]);
        await fingers('touchEnd', []);
        await wait(160);
        const handed = await read();
        assert.equal(handed.geometry.dragging, false);
        assert.equal(handed.state.value, 1.1, 'second finger changed the value');
        same(handed.geometry.bead, dragState.geometry.bead);
        assert.ok(dist((await get()).camera) > dist(zoomed) * 1.35, 'second finger did not zoom the room');
        const settled = (await get()).camera;
        await drag(handed.targets.bead, await target(1.5));
        assert.equal((await read()).state.value, 1.5, 'drag after pinch');
        same((await get()).camera, settled);
      }
      const moved = await read();
      const pose = (await get()).camera;
      const start = { x: W * 0.28, y: H * 0.77 };
      if (touch)
        await pair(
          [start, { x: start.x + 65, y: start.y }],
          [
            { x: start.x + 45, y: start.y },
            { x: start.x + 110, y: start.y },
          ],
        );
      else await drag(start, { x: start.x + 90, y: start.y });
      const stop = async () => {
        await page.keyboard.press('g');
        await page.keyboard.press('Escape');
        await wait(110);
      };
      await stop();
      const panned = (await get()).camera;
      assert.notDeepEqual(panned.slice(7), pose.slice(7));
      same(panned.slice(3, 7), pose.slice(3, 7));
      same((await read()).geometry.bead, moved.geometry.bead);
      if (touch) {
        // Twist two fingers to turn the room.
        const c = { x: start.x + 32.5, y: start.y };
        const at = (t) => [-1, 1].map((k) => ({ x: c.x + k * 32.5 * Math.cos(t), y: c.y + k * 32.5 * Math.sin(t) }));
        await pair(at(0), at(0.6));
      } else await drag(start, { x: start.x + W * 0.12, y: start.y - 12 }, true);
      await stop();
      const orbited = (await get()).camera;
      assert.notDeepEqual(orbited.slice(3, 7), panned.slice(3, 7));
      near(dist(panned), dist(orbited));
      assert.deepEqual((await read()).state, moved.state);
      same((await read()).geometry.bead, moved.geometry.bead);
      // Hide controls and move well beyond the bead. Recover via the picker.
      await tap({ x: W * 0.83, y: H * 0.89 });
      assert.equal((await get()).active, null);
      for (let i = 0; i < 3; i++) {
        const edge = (x) => [0.82, 0.69].map((y) => ({ x: W * x, y: H * y }));
        if (touch) await pair(edge(0.06), edge(0.92));
        else await drag(edge(0.06)[0], edge(0.92)[0]);
      }
      await tap({ x: W * 0.06, y: H * 0.9 });
      const away = (await read()).targets.bead;
      assert.ok(away.behind || away.x < 0 || away.x > W || away.y < 0 || away.y > H, 'pan did not leave the bead');
      await press(page.locator('#findInRoom'));
      await viewReady();
      const back = await read();
      near(back.targets.bead.x, W / 2, 1);
      near(back.targets.bead.y, H / 2, 1);
      assert.deepEqual(back.state, moved.state);
      same(back.geometry.bead, moved.geometry.bead);
      await shot('back');
      await toggle(LINE);
      await toggle(LINE);
      assert.deepEqual((await read()).state, moved.state);
      same((await read()).geometry.bead, moved.geometry.bead);
      const field = btn(LINE, 'numberInput');
      await field.fill('1844');
      await field.press('Enter');
      await viewReady();
      const large = await read();
      assert.equal(large.state.value, 1844);
      near(large.targets.bead.x, W / 2, 1);
      const bigCam = (await get()).camera;
      const next = W < 450 ? 1846 : 1847;
      await drag(large.targets.bead, await target(next));
      assert.equal((await read()).state.value, next, 'large number drag');
      same((await get()).camera, bigCam);
      await shot('large');
      assert.ok(await field.isVisible(), 'the working end lost the controls');
      await press(btn(LINE, 'overview'));
      await viewReady();
      await press(btn(LINE, 'findBtn'));
      await viewReady();
      assert.equal((await read()).state.value, next);
      near((await read()).targets.bead.x, W / 2, 1);
      await toggle(LINE);
      assert.equal((await get()).tools.length, 0);
    } else if (which === 'wall') {
      const volume = 'volume-space';
      const read = () => tool(LINE);
      const room = () => page.evaluate(() => window.garden.room());
      const unit = () => page.evaluate((id) => window.garden.unit(id), volume);
      const ruler = (n) => point(LINE, n, -0.27, 0.17);
      const home = await room();
      await toggle(volume);
      const prism = await tool(volume);
      const sample = await unit();
      await toggle(LINE);
      const nearView = await read();
      const local = await room();
      const canvas = await page.locator('canvas').elementHandle();
      assert.equal(local.camera, home.camera);
      assert.ok(local.shadow[4] < 100, 'unexpectedly wide shadow frustum');
      assert.ok(local.floor[0] < 400, 'the sheet that catches shadows stays by the work');
      same((await get()).camera, initial.camera);
      near(nearView.extent[5] - nearView.extent[2], 10.55);
      checkLengths(nearView.geometry);
      await shot('near');
      const unchanged = async () => {
        assert.ok(await canvas.evaluate((el) => el === document.querySelector('canvas')));
        const now = await tool(volume);
        for (const key of ['state', 'scale', 'position', 'yaw', 'extent']) assert.deepEqual(now[key], prism[key], key);
        assert.deepEqual(await unit(), sample);
        assert.deepEqual(await room(), local);
        const line = await read();
        for (const key of ['scale', 'position', 'yaw', 'extent']) assert.deepEqual(line[key], nearView[key], key);
      };
      const choose = async (p) => {
        const button = page.locator('[data-tool="' + LINE + '"] [data-power="' + p + '"]');
        await press(button);
        await viewReady();
        assert.equal(await button.getAttribute('aria-pressed'), 'true');
      };
      const view = async (id) => {
        await press(btn(LINE, id));
        await viewReady();
      };
      await view('overview');
      let lastD = 0;
      for (const p of [0, 1, 2, 3, 4, 5, 6]) {
        await choose(p);
        const line = await read();
        const { bead } = line.targets;
        await shot('height-' + p);
        const edge = line.geometry.bands.find((b) => b.place === p);
        const ref = await point(LINE, 1, 0, 10 ** p);
        const cam = (await get()).camera;
        console.log(name, 'wall height', 10 ** p, 'radius', dist(cam), 'step', line.geometry.step);
        assert.ok(dist(cam) > lastD * 7, 'camera did not move back by a decade');
        lastD = dist(cam);
        near(cam[9], line.geometry.floor);
        assert.ok(edge.label && !ref.behind && ref.y > 64 && ref.y < H / 2, 'missing height ' + 10 ** p);
        near(edge.label.y, ref.y);
        const mid = await point(LINE, 1, 0, 0.55 * 10 ** p);
        await checkPaint(mid.y, line.geometry.bands.find((b) => b.place === p - 1).color);
        await checkPaint(ref.y - 18, edge.color);
        assert.ok(!bead.behind && bead.x > 24 && bead.x < W - 24 && bead.y > H / 2 && bead.y < H - 80);
        assert.equal(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y).tagName, bead), 'CANVAS');
        assert.ok(line.geometry.flag && line.geometry.marks.length >= 3 && line.geometry.marks.length <= 420);
        assert.deepEqual(line.state, nearView.state);
        same(line.geometry.bead, nearView.geometry.bead);
        checkLengths(line.geometry);
        await unchanged();
      }
      if (touch && W !== H) {
        for (const [width, height] of [[H, W], [W, H]]) {
          await page.setViewportSize({ width, height });
          await viewReady();
          const line = await read();
          const bead = line.targets.bead;
          assert.ok(bead.x > 24 && bead.x < width - 24 && bead.y < height - 80,
            'rotating the screen lost the bead at ' + JSON.stringify(bead));
          assert.ok(line.geometry.bands.find((b) => b.place === 6).label, 'lost the height on rotation');
          assert.deepEqual(line.state, nearView.state);
          await unchanged();
        }
      }
      // The same room must still take a real pinch or wheel input up here.
      const middle = { x: W * 0.55, y: H * 0.43 };
      if (touch) {
        const around = (s) => [{ x: middle.x - s, y: middle.y }, { x: middle.x + s, y: middle.y }];
        await pair(around(42), around(96));
      } else {
        await page.mouse.move(middle.x, middle.y);
        await page.mouse.wheel(0, -1270);
        await wait(240);
      }
      assert.ok(dist((await get()).camera) < lastD * 0.75);
      same((await read()).geometry.bead, nearView.geometry.bead);
      assert.equal(await page.locator('#heights button[aria-pressed=true]').count(), 0, 'manual zoom keeps a stale preset');
      if (touch) {
        const manual = (await get()).camera;
        await page.setViewportSize({ width: H, height: W });
        await viewReady();
        same((await get()).camera, manual);
        await page.setViewportSize({ width: W, height: H });
        await viewReady();
        same((await get()).camera, manual);
      }
      await unchanged();
      await view('overview');
      same((await get()).camera, initial.camera);
      await unchanged();
      await shot('returned');
      // Both instruments must still work on the exact floor we left.
      await drag((await tool(volume)).targets.x, await point(volume, 7, -0.22, 0.25));
      await wait(450);
      assert.equal((await tool(volume)).state.n, 7, 'Volume Space drag after high band');
      assert.deepEqual((await read()).state, nearView.state);
      await drag((await tool(volume)).targets.x, await point(volume, 4, -0.22, 0.25));
      await wait(450);
      await unchanged();
      await drag((await read()).targets.bead, await ruler(4));
      assert.equal((await read()).state.value, 4, 'drag after returning from a million');
      const before = await read();
      await view('overview');
      await choose(6);
      await tap({ x: W * 0.5, y: H * 0.45 });
      assert.equal((await get()).active, null);
      assert.ok(await btn(LINE, 'heights').isHidden());
      await tap((await read()).targets.bead);
      assert.equal((await get()).active, LINE);
      assert.ok(await btn(LINE, 'heights').isVisible());
      await view('findBtn');
      const found = await read();
      same(found.geometry.bead, before.geometry.bead);
      assert.deepEqual(found.state, before.state);
      near(found.targets.bead.x, W / 2, 1);
      near(found.targets.bead.y, H / 2, 1);
      assert.equal(found.geometry.step, 1);
      await unchanged();
      await shot('found');
      const field = btn(LINE, 'numberInput');
      await field.fill('123');
      await view('findBtn');
      assert.equal((await read()).state.value, 4, 'Find committed an unfinished input');
      assert.equal(await field.inputValue(), '4');
      for (const invalid of ['-1', '10000000', '1.1234', '1,23', '1e3']) {
        await field.fill(invalid);
        assert.ok(await btn(LINE, 'apply').isDisabled());
        await field.press('Enter');
        assert.equal((await read()).state.value, 4);
      }
      await field.fill('9,999,998.125');
      await view('apply');
      const large = await read();
      assert.equal(large.state.value, 9999998.125);
      near(large.targets.bead.x, W / 2, 1);
      near(large.targets.bead.y, H / 2, 1);
      await shot('large');
      await view('overview');
      await choose(6);
      await shot('far-end');
      await view('findBtn');
      assert.deepEqual((await read()).state, large.state);
      await unchanged();
      // The GPU's float precision at ten million would merge tenths
      // without a local origin for the visible instanced ticks.
      const at = large.targets.bead;
      if (touch) {
        const around = (s) => [{ x: at.x - s, y: at.y }, { x: at.x + s, y: at.y }];
        await pair(around(32), around(119));
      } else {
        await page.mouse.move(at.x, at.y);
        await page.mouse.wheel(0, -2260);
        await wait(250);
      }
      const far = await read();
      const farMark = (n) => far.geometry.marks.find(([v]) => v === n)[1];
      near(Math.hypot(...farMark(9999998.2).map((v, i) => v - farMark(9999998.1)[i])), 0.1);
      await drag(far.targets.bead, await ruler(9999998.4));
      assert.equal((await read()).state.value, 9999998.4);
      await shot('far-tenths');
      const leftMark = await page.evaluate((id) => {
        const line = garden.inspect().tools.find((tool) => tool.id === id);
        return line.geometry.marks
          .map(([n]) => ({ n, ...garden.point(id, n, -0.27, 0.17) }))
          .find((mark) => mark.x >= 9 && mark.x < 50);
      }, LINE);
      assert.ok(leftMark);
      await drag((await read()).targets.bead, leftMark);
      const edge = await read();
      assert.equal(edge.state.value, leftMark.n);
      assert.ok(edge.geometry.flag.left >= 0 && edge.geometry.flag.right < W, 'clipped bead numeral');
      await shot('edge');
      await field.fill('1');
      await field.press('Enter');
      await viewReady();
      assert.equal((await read()).state.value, 1);
      await unchanged();
      await view('overview');
      await choose(6);
      const high = await read();
      const highCamera = (await get()).camera;
      const flag = high.geometry.flag;
      const from = { x: high.targets.bead.x, y: flag.top + 14 };
      const to = await ruler(high.geometry.step * 3);
      await drag(from, { x: to.x, y: from.y });
      assert.equal((await read()).state.value, high.geometry.step * 3, 'use the rail directly at a million');
      same((await get()).camera, highCamera);
      await view('findBtn');
      assert.equal((await read()).state.value, high.geometry.step * 3);
      await unchanged();
      if (!touch) {
        await page.locator('canvas').focus();
        await page.keyboard.press('PageUp');
        await viewReady();
        assert.ok((await read()).geometry.bands.find((b) => b.place === 2).label);
        await page.keyboard.press('PageDown');
        await viewReady();
        assert.ok((await read()).geometry.bands.find((b) => b.place === 1).label);
        await page.keyboard.press('0');
        await viewReady();
        near((await read()).targets.bead.x, W / 2, 1);
        assert.equal((await read()).state.value, high.geometry.step * 3);
      }
      await toggle(LINE);
      assert.equal((await room()).camera, home.camera);
      await toggle(volume);
      assert.equal((await get()).tools.length, 0);
    } else if (which === 'prime') {
      const id = 'prime-altar',
        read = () => tool(id);
      await toggle(id);
      await wait(350);
      const t = await read();
      console.log(name, 'first mirror', t.targets.prime2, 'plinth', t.geometry.plinth);
      same(initial.camera, (await get()).camera);
      await shot('initial');
      assert.equal(t.state.n, 10);
      assert.equal(t.state.bProduct, 0);
      assert.equal(t.state.mode, 'build');
      assert.deepEqual(t.geometry.bank, ['mirror2', 'mirror3', 'mirror5', 'mirror7', 'mirror11']);
      const field = btn(id, 'altarTarget');
      const status = async () => (await read()).geometry;
      const ready = async () => {
        await page.waitForFunction(
          () => window.garden.inspect().tools.find((t) => t.id === 'prime-altar')?.geometry.phase === 'idle',
        );
        await wait(190);
        return read();
      };
      async function drop(key) {
        const { targets } = await read();
        assert.ok(targets[key], key + ' absent');
        assert.ok(
          targets[key].x > 0 && targets[key].x < W && targets[key].y > 0 && targets[key].y < H,
          key + ' offscreen',
        );
        await drag(targets[key], targets.stage);
        return ready();
      }
      async function target(n) {
        await field.fill(String(n));
        await field.press('Enter');
        const t = await ready();
        assert.equal(t.state.n, n);
        return t;
      }
      async function hitTarget(key) {
        const p = (await read()).targets[key];
        assert.ok(p, 'missing ' + key);
        await tap(p);
        return ready();
      }
      function pillar(t, n, kind = 'steel') {
        assert.equal(t.state.bProduct, n);
        assert.equal(t.geometry.parts.length, 1);
        const part = t.geometry.parts[0];
        near(part.bottom, t.geometry.plinth);
        near(part.height, n);
        if (kind) assert.equal(part.surface, kind);
        near(part.top - part.bottom, n);
        if (t.state.solved) near(part.top, t.geometry.ceiling);
      }
      async function recall() {
        const a = await read(),
          cam = (await get()).camera;
        await press(page.locator('[data-tool="' + id + '"] .put-away'));
        await page.waitForFunction(() => !window.garden.inspect().tools.some((t) => t.id === 'prime-altar'));
        assert.deepEqual(await page.evaluate(() => garden.parked('prime-altar')), a.state);
        await toggle(id);
        const b = await ready();
        same(b.position, a.position);
        near(b.yaw, a.yaw);
        assert.deepEqual(b.state, a.state);
        assert.deepEqual(b.geometry.parts, a.geometry.parts);
        same(cam, (await get()).camera);
        return b;
      }
      await hitTarget('nextPage');
      assert.ok((await read()).targets.prime13);
      await hitTarget('prevPage');
      const rejected = await drop('prime11');
      assert.equal(rejected.geometry.feedback, 'shatter');
      assert.deepEqual(rejected.state, t.state);
      const two = await drop('prime2');
      await shot('two');
      pillar(two, 2, 'ember2');
      assert.equal(two.geometry.feedback, 'count');
      const over = await drop('prime7');
      assert.equal(over.geometry.feedback, 'shatter');
      assert.deepEqual(over.state, two.state);
      const six = await drop('prime3');
      pillar(six, 6);
      await drag(six.targets.last, { x: six.targets.last.x, y: six.targets.last.y + 53 });
      assert.deepEqual((await ready()).state, two.state);
      const ten = await drop('prime5');
      await shot('ten');
      pillar(ten, 10);
      assert.equal(ten.state.ledger, '2 × 5 = 10');
      assert.equal(ten.geometry.feedback, 'multiply');
      assert.deepEqual(ten.state.shelf, [{ value: 10, recipe: [2, 5] }]);
      pillar(await hitTarget('undo'), 2, 'ember2');
      assert.deepEqual((await drop('prime5')).state, ten.state);
      const empty = await target(50);
      assert.equal(empty.state.bProduct, 0);
      assert.ok(empty.geometry.bank.includes('composite'));
      const reused = await drop('saved10');
      pillar(reused, 10);
      assert.equal(reused.geometry.feedback, 'reuse');
      assert.deepEqual(reused.state.recipe, [2, 5]);
      assert.equal(reused.state.bStack.length, 1);
      await drag(reused.targets.prime5, reused.targets.stage);
      if (args.motion) {
        await wait(670);
        await shot('mirrors');
      }
      const fifty = await ready();
      pillar(fifty, 50);
      assert.equal(fifty.state.ledger, '10 × 5 = 50');
      assert.deepEqual(fifty.state.recipe, [2, 5, 5]);
      assert.equal(fifty.state.solved, true);
      assert.equal(fifty.state.shelf.length, 2);
      same(initial.camera, (await get()).camera);
      await shot('fifty');
      const saved = await recall();
      pillar(saved, 50);
      console.log(
        name,
        saved.state.ledger,
        'restored',
        saved.state.recipe,
        'world height',
        saved.geometry.parts[0].height,
      );
      await press(btn(id, 'fit'));
      await viewReady();
      const fit = await read();
      assert.ok(fit.targets.top.y > 0 && fit.targets.stage.y < H, 'frame entire altar');
      const bar = await page.locator('[data-tool="' + id + '"] .toolbar').boundingBox();
      assert.ok(
        bar &&
          (bar.y + bar.height < fit.targets.top.y ||
            bar.x > fit.targets.top.x ||
            bar.x + bar.width < fit.targets.top.x),
        'toolbar obscures framed pillar',
      );
      near(fit.geometry.parts[0].height, 50);
      await shot('fit');
      const pairedCamera = (await get()).camera;
      await toggle(LINE);
      assert.equal((await get()).tools.length, 2);
      assert.equal(await page.locator('canvas').count(), 1);
      const wall = await tool(LINE);
      assert.equal(wall.state.value, 1);
      near(wall.geometry.ten[1] - wall.geometry.ten[0], 10);
      await drag(wall.targets.bead, await point(LINE, 10, -0.27, 0.17));
      assert.equal((await tool(LINE)).state.value, 10);
      await tap({ x: 12, y: H - 28 });
      assert.equal((await get()).active, null);
      assert.deepEqual((await read()).state, fifty.state);
      same(pairedCamera, (await get()).camera);
      await shot('together');
      await toggle(LINE);
      await tap((await read()).targets.stage);
      assert.equal((await get()).active, id);
      await press(btn(id, 'fit'));
      await viewReady();
      await target(10);
      await press(btn(id, 'factor'));
      const factor = await ready();
      assert.equal(factor.state.mode, 'factor');
      near(factor.geometry.parts[0].height, 10);
      const cam = (await get()).camera;
      await shot('hinges');
      const folded = await hitTarget('hinge2');
      assert.equal(folded.state.folded, 2);
      assert.deepEqual(folded.state.fDiscMap[10], [1, 2, 10]);
      assert.equal(folded.geometry.parts.length, 5);
      for (const part of folded.geometry.parts) near(part.height, 2);
      await shot('folded');
      async function pull(t, pct) {
        const h = t.targets.handle;
        const y = Math.max(8, h.y - Math.abs(t.targets.stage.y - t.targets.top.y) * 1.22 * pct);
        await drag(h, { x: h.x, y });
        return ready();
      }
      assert.deepEqual((await pull(folded, 0.22)).state, folded.state);
      const unspooled = await pull(folded, 1);
      assert.equal(unspooled.state.folded, 0);
      const second = await hitTarget('hinge5');
      assert.deepEqual(second.state.fDiscMap[10], [1, 2, 5, 10]);
      assert.equal(second.state.solved, true);
      assert.equal(second.state.folded, 5);
      assert.equal(second.geometry.parts.length, 2);
      const foldedAgain = await recall();
      assert.equal((await pull(foldedAgain, 1)).state.folded, 0);
      same(cam, (await get()).camera);
      await tap({ x: 12, y: H - 28 });
      assert.equal((await get()).active, null);
      await tap((await read()).targets.stage);
      assert.equal((await get()).active, id);
      await press(btn(id, 'build'));
      const idle = await ready();
      if (touch) {
        const p = idle.targets.prime2;
        const q = slide(p, idle.targets.stage, 0.4);
        const r = { x: q.x + 54, y: q.y };
        await fingers('touchStart', [p]);
        await fingers('touchMove', [q]);
        assert.equal((await status()).drag, 'prime');
        await fingers('touchStart', [q, r]);
        const spread = [
          { ...q, x: q.x - 26 },
          { ...r, x: r.x + 26 },
        ];
        await fingers('touchMove', spread);
        await fingers('touchEnd', []);
        await wait(200);
        assert.equal((await status()).drag, null);
        assert.deepEqual((await read()).state, idle.state);
        const zoomed = (await get()).camera;
        assert.ok(dist(zoomed) < dist(cam) * 0.8, 'room got pinch');
        // The tray can leave the screen at 2×. Pinch back at the same
        // anchor, then use the same prime without a stray drop or a reframe.
        await pair(spread, [q, r]);
        const after = (await get()).camera;
        // Off-centre dolly projects the orbit centre back onto the floor each
        // frame. Check the direction and heading, not a reversible radius.
        assert.ok(dist(after) > dist(zoomed) * 1.4, 'room got reverse pinch');
        same(after.slice(3, 7), cam.slice(3, 7));
        assert.deepEqual((await read()).state, idle.state);
        pillar(await drop('prime2'), 2, 'ember2');
        same(after, (await get()).camera);
      }
      await toggle(id);
      assert.equal((await get()).tools.length, 0);
    } else throw new Error('Unexpected proof ' + which);
    assert.deepEqual(errors, []);
    console.log('PASS', which, name);
  } catch (err) {
    failed++;
    console.error('FAIL', which, name, err.stack?.slice(0, 640), errors);
    await shot('failed').catch(() => {});
  } finally {
    await page.close();
  }
}
// Each browser.newPage creates an isolated context. Share the Chromium
// process across layouts to avoid repeatedly starting its GPU process.
const browser = await launch();
try {
  for (const which of (args.test || (args.thumbnail ? 'line' : 'line,wall')).split(','))
    for (const name of (args.layout || Object.keys(layouts).join(',')).split(',')) await run(browser, name, which);
} finally {
  await browser.close();
}
process.exitCode = failed ? 1 : 0;
