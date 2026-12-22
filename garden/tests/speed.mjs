// The Garden stays light: nothing is drawn at rest, turning the camera redraws no shadows,
// motion ends in a sharp picture, and losing the graphics is survivable.
//   node garden/tests/speed.mjs                       the front door, ../index.html
//   GARDEN_URL="file://$PWD/garden/Tool-Garden.html" node garden/tests/speed.mjs
// Set PLAYWRIGHT and CHROME as for the other browser tests.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const site = new URL('../../', import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 800, height: 500 }, reducedMotion: 'reduce' });
page.setDefaultTimeout(60000);
const errors = [], asked = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('request', (r) => asked.push(new URL(r.url()).pathname));
// Count what reaches the graphics card.
await page.addInitScript(() => {
  const tally = (window.tally = { draws: 0, targets: new Set() });
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, options) {
    const gl = get.call(this, type, options);
    if (!/webgl/.test(type) || !gl || tally.gl) return gl;
    tally.gl = gl;
    let target = null;
    const wrap = (name, before) => {
      const was = gl[name].bind(gl);
      gl[name] = (...a) => (before(...a), was(...a));
    };
    wrap('bindFramebuffer', (kind, buffer) => { if (kind !== gl.READ_FRAMEBUFFER) target = buffer; });
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'])
      wrap(name, () => { tally.draws++; if (target) tally.targets.add(target); });
    return gl;
  };
});
if (!process.env.GARDEN_URL)
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== 'http://garden.test') return route.abort();
    await route.fulfill({ path: fileURLToPath(new URL('.' + (u.pathname === '/' ? '/index.html' : u.pathname), site)) });
  });
const ok = (m) => console.log('ok  ', m);
const reset = () => page.evaluate(() => { tally.draws = 0; tally.targets.clear(); });
const read = () => page.evaluate(() => ({ draws: tally.draws, passes: tally.targets.size, ...garden.pace() }));
const rest = async () => {
  await page.waitForFunction(() => {
    const now = performance.now();
    if (tally.draws !== tally.seen) { tally.seen = tally.draws; tally.since = now; }
    return now - tally.since > 700 && !garden.pace().loose;
  }, null, { polling: 100 });
};
const middle = () => page.screenshot({ clip: { x: 100, y: 120, width: 600, height: 280 } });
async function summon(id) {
  await page.keyboard.press('g');
  await page.locator(`#picker button[data-id="${id}"]`).click();
  await page.waitForFunction((id) => garden.inspect().tools.some((t) => t.id === id && !t.moving), id);
  await rest();
}
try {
  await page.goto((process.env.GARDEN_URL || 'http://garden.test/') + '?test');
  await page.waitForFunction(() => window.garden);
  if (!process.env.GARDEN_URL) {
    const parked = asked.filter((p) => /altar|tools\//.test(p));
    assert.deepEqual(parked, [], 'the front door fetches no tool before it is wanted');
    ok('front door: ' + asked.length + ' small files, no tools until they are wanted');
  }
  await summon('volume-space');

  await reset();
  await page.waitForTimeout(1200);
  assert.equal((await read()).draws, 0);
  ok('nothing is drawn while the room is still');

  await page.evaluate(() => garden.redraw());
  await rest();
  const whole = await read();
  assert.ok(whole.passes >= 3, 'an edit refreshes sun shadows, contact shadows and their shade');
  await reset();
  // A real drag with the right button, long enough to be a run of frames.
  await page.mouse.move(400, 200);
  await page.mouse.down({ button: 'right' });
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(400 + i * 6, 200 + (i % 3));
    await page.waitForTimeout(30);
    const now = await read();
    assert.equal(now.passes, 0, 'turning the camera redrew a shadow');
  }
  const turning = await read();
  assert.ok(turning.draws > 0 && turning.loose);
  await page.mouse.up({ button: 'right' });
  ok('turning the camera draws the room once and no shadows');

  await rest();
  const still = await read();
  assert.ok(still.passes >= 3 && !still.loose);
  assert.ok(Math.abs(still.ratio - still.still) < 0.01, 'a still room is drawn at full sharpness');
  assert.ok(still.moving <= still.still + 1e-9);
  ok(`motion at ${still.moving.toFixed(2)} ends in one picture at ${still.ratio.toFixed(2)}`);

  // Browsers take the graphics away under memory pressure, or when a laptop sleeps.
  const before = await middle();
  await page.evaluate(async () => {
    const ext = tally.gl.getExtension('WEBGL_lose_context');
    const back = new Promise((ok) => document.querySelector('canvas').addEventListener('webglcontextrestored', ok, { once: true }));
    ext.loseContext();
    await new Promise((ok) => setTimeout(ok, 200));
    ext.restoreContext();
    await back;
  });
  await rest();
  const after = await middle();
  const apart = await page.evaluate(async ([a, b]) => {
    const pixels = async (s) => {
      const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob());
      const c = new OffscreenCanvas(image.width, image.height).getContext('2d');
      c.drawImage(image, 0, 0);
      return c.getImageData(0, 0, image.width, image.height).data;
    };
    const [p, q] = [await pixels(a), await pixels(b)];
    let sum = 0;
    for (let i = 0; i < p.length; i++) sum += Math.abs(p[i] - q[i]);
    return sum / p.length;
  }, [before.toString('base64'), after.toString('base64')]).catch((e) => String(e));
  assert.ok(apart < 1, 'the room came back different: ' + apart);
  ok('the room comes back whole after the browser drops its graphics');
  assert.deepEqual(errors, []);
  console.log('PASS speed');
} finally {
  await browser.close();
}
