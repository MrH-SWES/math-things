// One way to move, everywhere: the same fingers, touchpad and mouse do the same thing on the floor, over a
// tool, over its buttons, in the room and in Focus. Real touch and wheel events, on a clock the test steps
// itself, so a slow computer can't change what a gesture is.
//   node garden/tests/moves.mjs                                      phone, tablet, board, laptop
//   WIDTH=412 HEIGHT=915 TOUCH=1 node garden/tests/moves.mjs         one of them
//   TOOL=array-architect-3d node garden/tests/moves.mjs              over another tool
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const base = new URL('../', import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const env = process.env;
const sizes = env.WIDTH ? [[+env.WIDTH, +env.HEIGHT, !!env.TOUCH]] : [[412, 915, true], [1024, 768, true], [1920, 1080, true], [1366, 768, false]];
const tools = env.TOOL ? [env.TOOL] : ['volume-space', 'fraction-number-line'];
const DEG = 180 / Math.PI;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function clock() {
  const raf = window.requestAnimationFrame.bind(window), real = performance.now.bind(performance), wait = new Set();
  let t = 0, held = null, skew = 0;
  performance.now = () => (held ? t : real() + skew);
  window.requestAnimationFrame = (f) => {
    if (held) return held.push(f);
    const w = { f };
    wait.add(w);
    raf(() => wait.delete(w) && w.f(performance.now()));
    return 1;
  };
  window.hold = () => { t = performance.now(); held = [...wait].map((w) => w.f); wait.clear(); };
  window.step = (n) => { while (n--) { t += 16.7; const now = held; held = []; now.forEach((f) => f(t)); } };
  window.free = () => { skew = t - real(); const now = held; held = null; now.forEach((f) => window.requestAnimationFrame(f)); };
}

async function run(width, height, touch, id) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 250)));
  await page.addInitScript(clock);
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== 'http://garden.test') return route.abort();
    await route.fulfill({ path: fileURLToPath(new URL(u.pathname.slice(1) || 'index.html', base)) });
  });
  await page.goto('http://garden.test/?test&docks=on');
  await page.waitForFunction(() => window.garden);
  const ev = (f, a) => page.evaluate(f, a);
  const cdp = await page.context().newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
  const step = (n) => ev((n) => step(n), n);
  const tool = () => ev((id) => garden.inspect().tools.find((t) => t.id === id), id);
  const cam = async () => {
    const c = await ev(() => garden.inspect().camera), e = [0, 1, 2].map((i) => c[i] - c[7 + i]), d = Math.hypot(...e);
    return { eye: c.slice(0, 3), tilt: Math.asin(e[2] / d) * DEG, yaw: Math.atan2(e[0], -e[1]) };
  };
  const at = (p) => ev((p) => garden.world(...p), p);
  // What is under a spot: the tool, or else the floor.
  const under = (x, y) => ev(([x, y]) => garden.surface(x, y) ?? garden.floorAt(x, y), [x, y]);
  // Did (fn) turn, tilt or zoom, and where did what was under (x, y) go?
  async function did(fn, x, y) {
    const p = x === undefined ? null : await under(x, y), a = await cam();
    const o = p ?? (await tool()).position, far = ({ eye }) => Math.hypot(...eye.map((v, i) => v - o[i]));
    await fn();
    const b = await cam(), q = p && (await at(p));
    if (env.LOG) console.log(`${a.tilt.toFixed(1)} → ${b.tilt.toFixed(1)}°, turned ${(wrap(b.yaw - a.yaw) * DEG).toFixed(1)}°, ${(far(a) / far(b)).toFixed(2)} times as near`);
    return { tilt: b.tilt - a.tilt, turn: wrap(b.yaw - a.yaw) * DEG, zoom: far(a) / far(b), x: q && q.x - x, y: q && q.y - y };
  }
  // path(k) → where the fingers are, k from 0 to 1. The second one lands `late` frames after the first.
  async function fingers(path, { late = 0, n = 16 } = {}) {
    const p = (k) => path(k * k * (3 - 2 * k)).map(([x, y], i) => [x + Math.sin(k * 40 + i * 2) * 0.6, y + Math.cos(k * 33 + i) * 0.6]);
    await send('touchStart', p(0).slice(0, 1));
    if (late) await step(late);
    if (p(0).length > 1) await send('touchStart', p(0));
    for (let i = 1; i <= n; i++) {
      await send('touchMove', p(i / n));
      await step(1);
    }
    await step(4);
    if (p(1).length > 1) await send('touchEnd', p(1).slice(1)), await step(2);
    await send('touchEnd', []);
    await step(20);
  }
  const two = (x, y, dx, dy, o = {}) => fingers((k) => [[x + dx * k - 50, y + dy * k - 14], [x + dx * k + 50, y + dy * k + 14]], o);
  const pinch = (x, y, from, to) => fingers((k) => [-1, 1].map((s) => [x + (s * (from + (to - from) * k)) / 2.5, y - (s * (from + (to - from) * k)) / 3.4]));
  async function wheel(x, y, list, gap = 1) {
    for (const [deltaX, deltaY, more] of list) {
      await ev(([x, y, o]) => document.elementFromPoint(x, y).dispatchEvent(new WheelEvent('wheel', { clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true, wheelDeltaY: -Math.round(o.deltaY * 1.2), ...o })), [x, y, { deltaX, deltaY, ...more }]);
      await step(gap);
    }
    await step(20);
  }
  const swipe = (x, y, dx, dy, more) => wheel(x, y, Array.from({ length: 16 }, (_, i) => Math.sin((Math.PI * (i + 0.7)) / 16.4) / 10.2).map((w) => [+(dx * w).toFixed(2), +(dy * w).toFixed(2), more]));
  async function drag(x, y, dx, dy, button) {
    await page.mouse.move(x, y);
    await page.mouse.down({ button });
    for (let i = 1; i <= 12; i++) await page.mouse.move(x + (dx * i) / 12, y + (dy * i) / 12), await step(1);
    await step(9);
    await page.mouse.up({ button });
    await step(20);
  }

  await page.keyboard.press('g');
  await page.locator('#picker').waitFor({ state: 'visible' });
  // The menu still scrolls under one finger.
  if (touch) {
    const list = await ev(() => { const l = [...document.querySelectorAll('#picker *')].find((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)), r = l.getBoundingClientRect(); window.list = l; return [r.x + r.width / 2, r.y + r.height * 0.7]; });
    await send('touchStart', [list]);
    for (let i = 1; i <= 12; i++) await send('touchMove', [[list[0], list[1] - 20 * i]]), await page.waitForTimeout(16);
    await send('touchEnd', []);
    await page.waitForTimeout(300);
    assert.ok(await ev(() => list.scrollTop > 60), 'the menu scrolls under a finger');
  }
  await ev((id) => document.querySelector('#picker button[data-id="' + id + '"]').click(), id);
  await page.waitForFunction((id) => { const v = garden.inspect(), t = v.tools.find((t) => t.id === id); return t?.out && !t.moving && !v.framing; }, id);
  const state = JSON.stringify((await tool()).state);

  async function everything(where) {
    const { rect } = await tool();
    const x = Math.min(width - 130, Math.max(130, rect.x)), y = Math.min(height - 190, Math.max(190, rect.y));
    const note = (what, r) => where + ', ' + what + ': ' + JSON.stringify(r);
    const looks = (r, tilt, turn, what) => {
      for (const [got, want] of [[r.tilt, tilt], [r.turn, turn]]) assert.ok(want ? got * want > 0 && Math.abs(got) > 12 : Math.abs(got) < 6, note(what, r));
      assert.ok(r.zoom > 0.8 && r.zoom < 1.25, note(what, r)); // round the tool, no nearer to it
    };
    const holds = (r, dx, dy, what, near = 4) => {
      assert.ok(Math.abs(r.tilt) < 1 && Math.hypot(r.x - dx, r.y - dy) < near, note(what, r));
    };
    let r;
    if (touch) {
      const down = async () => looks(await did(() => two(x, y, 4, 110)), 1, 0, 'two fingers down, on the tool');
      const upward = async () => looks(await did(() => two(x, y, -4, -90, { late: 5 })), -1, 0, 'two fingers up, one of them late');
      // Begin the way there is room to tilt.
      for (const go of (await cam()).tilt > 45 ? [upward, down] : [down, upward]) await go();
      looks(await did(() => two(x, y, 110, 6)), 0, -1, 'two fingers right');
      looks(await did(() => two(x, y, -110, 0)), 0, 1, 'two fingers left');
      r = await did(() => pinch(x, y, 90, 170), x, y);
      assert.ok(r.zoom > 1.2 && r.zoom < 1.6, note('a pinch zooms, calmly', r));
      holds(r, 0, 0, 'a pinch holds what is under it');
      r = await did(() => pinch(x, y, 170, 90), x, y);
      assert.ok(r.zoom < 0.84, note('and back', r));
      r = await did(() => fingers((k) => [[x + 60 * k, y - 40 * k - 60], [x + 60 * k - 55, y - 40 * k + 30], [x + 60 * k + 55, y - 40 * k + 30]]), x, y);
      holds(r, 60, -40, 'three fingers slide it, tool and all', 14);
      // Over the tool's own buttons, or the bar below, two fingers are still two fingers.
      const spots = await ev(() => [...document.querySelectorAll('#docks'), ...[...document.querySelectorAll('[data-tool]')].flatMap((h) => [...(h.shadowRoot ?? h).querySelectorAll('.strip, .dock, #record')])].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 40 && r.height > 20 && r.x >= 0 && r.right <= innerWidth && r.y > 0 && r.bottom < innerHeight).map((r) => [r.x + r.width / 2, r.y + r.height / 2]));
      assert.ok(spots.length, where + ': something to land on');
      for (const [sx, sy] of spots) {
        await two(x, y, 0, 100);
        looks(await did(() => fingers((k) => [[sx, sy - 100 * k], [sx > width / 2 ? sx - 90 : sx + 90, sy - 30 - 100 * k]])), -1, 0, 'two fingers up from a button at ' + [sx, sy].map(Math.round));
      }
    } else {
      const down = async () => looks(await did(() => swipe(x, y, 0, -200)), 1, 0, 'swipe down on the tool');
      const upward = async () => looks(await did(() => swipe(x, y, 0, 200)), -1, 0, 'swipe up');
      for (const go of (await cam()).tilt > 45 ? [upward, down] : [down, upward]) await go();
      looks(await did(() => swipe(x, y, -200, 0)), 0, -1, 'swipe right');
      looks(await did(() => swipe(x, y, 200, 0)), 0, 1, 'swipe left');
      r = await did(() => wheel(x, y, Array(18).fill([0, -4.5, { ctrlKey: true }])), x, y);
      assert.ok(r.zoom > 1.2 && r.zoom < 1.6, note('a pinch on the touchpad', r));
      holds(r, 0, 0, 'which holds what is under the pointer');
      r = await did(() => wheel(x, y, Array(4).fill([0, 100, { wheelDeltaY: -120 }]), 5), x, y);
      assert.ok(r.zoom < 0.9 && r.zoom > 0.7, note('a mouse wheel', r));
      holds(r, 0, 0, 'which holds what is under the pointer');
      holds(await did(() => swipe(x, y, -90, 50, { shiftKey: true }), x, y), 90, -50, 'Shift and swipe', 14);
      looks(await did(() => drag(x, y, 90, 0, 'right')), 0, -1, 'right drag');
      for (const way of (await cam()).tilt > 45 ? [-1, 1] : [1, -1]) looks(await did(() => drag(x, y, 0, 70 * way, 'right')), way, 0, 'right drag ' + (way < 0 ? 'up' : 'down'));
      holds(await did(() => drag(x, y, 80, -40, 'middle'), x, y), 80, -40, 'middle drag', 9);
      const [bx, by] = await ev(() => { const r = document.querySelector('#docks').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      if (by > 0) looks(await did(() => swipe(bx, by, 0, -150)), 1, 0, 'a swipe over the Docks bar');
    }
    assert.equal(JSON.stringify((await tool()).state), state, where + ': the math is untouched');
  }
  await ev(() => hold());
  await everything('in the room');
  // One finger, or the mouse, slides the floor.
  {
    const spot = await ev(([w, h]) => { for (const x of [24, w - 24, 60]) for (const y of [h - 130, h - 60, h - 200]) if (document.elementFromPoint(x, y)?.tagName === 'CANVAS' && !garden.surface(x, y) && garden.floorAt(x, y)) return [x, y]; }, [width, height]);
    if (spot) {
      const dx = spot[0] < width / 2 ? 90 : -90;
      const r = await did(() => (touch ? fingers((k) => [[spot[0] + dx * k, spot[1] - 40 * k]]) : drag(...spot, dx, -40, 'left')), ...spot);
      assert.ok(Math.hypot(r.x - dx, r.y + 40) < 12 && Math.abs(r.tilt) < 0.01 && Math.abs(r.turn) < 0.01, 'one finger slides the floor: ' + JSON.stringify(r));
    }
  }
  await ev(() => free());
  // The menu turns you back to the tool. A tap on it goes in to Focus.
  await page.keyboard.press('g');
  await page.locator('#picker').waitFor({ state: 'visible' });
  await ev((id) => document.querySelector('#picker button[data-id="' + id + '"]').click(), id);
  await page.waitForTimeout(100);
  await page.waitForFunction(() => !garden.inspect().framing);
  await page.waitForTimeout(100);
  const { rect } = await tool();
  const [fx, fy] = [rect.x, rect.b - (rect.b - rect.top) * 0.12];
  await (touch ? page.touchscreen.tap(fx, fy) : page.mouse.click(fx, fy));
  await page.waitForFunction((id) => { const v = garden.inspect(); return v.focused === id && !v.framing; }, id);
  await ev(() => hold());
  await everything('in Focus');
  assert.deepEqual(errors, []);
  await page.close();
  console.log(`PASS moves ${touch ? 'touch' : 'touchpad and mouse'} ${width}x${height} over ${id}`);
}
let failures = 0;
for (const size of sizes) for (const id of tools) await run(...size, id).catch((e) => (failures++, console.log('FAIL moves ' + size.join(' ') + ' ' + id, e.message, e.stack?.split('\n').slice(1, 4).join('\n'))));
await browser.close();
process.exitCode = failures ? 1 : 0;
