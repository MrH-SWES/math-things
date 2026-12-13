import { strict as assert } from 'node:assert';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { assertDecimalGeometry } from '../decimal-geometry.js';

assertDecimalGeometry();
console.log('assertDecimalGeometry: ok');

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(import.meta.dirname, '../..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': mime[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();

const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});

try {
  for (const target of [`http://127.0.0.1:${port}/garden/index.html?test`, `http://127.0.0.1:${port}/garden/Tool-Garden.html?test`]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(target, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.garden));

    // Open picker and summon Fraction & Decimal Space
    await page.keyboard.press('g');
    await page.locator('#picker').waitFor({ state: 'visible' });
    await page.click('#picker button[data-id="fraction-number-line"]');
    await page.waitForFunction(() => {
      const t = window.garden.inspect().tools.find((t) => t.id === 'fraction-number-line');
      return t && !t.moving;
    });

    const stateOf = () => page.evaluate(() => window.garden.inspect().tools.find((t) => t.id === 'fraction-number-line'));
    const recPieces = () =>
      page.evaluate(() => {
        const host = document.querySelector('[data-tool="fraction-number-line"]');
        return host.shadowRoot.getElementById('record').dataset.decimalPieces;
      });
    const setDec = async (val) => {
      await page.evaluate((v) => {
        const sr = document.querySelector('[data-tool="fraction-number-line"]').shadowRoot;
        const dec = sr.getElementById('decIn');
        dec.value = v;
        dec.dispatchEvent(new Event('input', { bubbles: true }));
      }, val);
    };

    // 1. Quarters unchanged in fraction mode
    let t = await stateOf();
    assert.equal(t.state.mode, 'fraction');
    assert.equal(t.state.numerator, 1);
    assert.equal(t.state.denominator, 4);
    assert.equal(await recPieces(), '0,0,0');

    // 2. Switch to decimal mode & hundredths, set 0.10
    await page.evaluate(() => {
      const sr = document.querySelector('[data-tool="fraction-number-line"]').shadowRoot;
      sr.getElementById('decimalMode').click();
      const sel = sr.getElementById('partition');
      sel.value = '100';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await setDec('0.10');
    t = await stateOf();
    assert.equal(t.state.mode, 'decimal');
    assert.equal(t.state.denominator, 100);
    assert.ok(Math.abs(t.state.numerator / t.state.denominator - 0.1) < 1e-9);
    assert.equal(await recPieces(), '0,1,0');
    const xBundled = t.targets.bead.x;

    // 3. Unbundle 0.10 -> 10 orange rods at unchanged value & endpoint
    await page.evaluate(() => {
      document.querySelector('[data-tool="fraction-number-line"]').shadowRoot.getElementById('bundle').click();
    });
    t = await stateOf();
    assert.ok(Math.abs(t.state.numerator / t.state.denominator - 0.1) < 1e-9);
    assert.equal(await recPieces(), '0,0,10');
    assert.ok(Math.abs(t.targets.bead.x - xBundled) < 1e-9);

    // 4. Remove one to 0.09 (9 rods)
    await page.evaluate(() => {
      document.querySelector('[data-tool="fraction-number-line"]').shadowRoot.getElementById('less').click();
    });
    t = await stateOf();
    assert.ok(Math.abs(t.state.numerator / t.state.denominator - 0.09) < 1e-9);
    assert.equal(await recPieces(), '0,0,9');

    // 5. Reverse back to 0.10 (10 rods) and re-bundle (1 tenth slab)
    await page.evaluate(() => {
      document.querySelector('[data-tool="fraction-number-line"]').shadowRoot.getElementById('more').click();
    });
    t = await stateOf();
    assert.ok(Math.abs(t.state.numerator / t.state.denominator - 0.1) < 1e-9);
    assert.equal(await recPieces(), '0,0,10');
    await page.evaluate(() => {
      document.querySelector('[data-tool="fraction-number-line"]').shadowRoot.getElementById('bundle').click();
    });
    assert.equal(await recPieces(), '0,1,0');

    // 6. Test 1 -> 0.9 in tenths mode
    await page.evaluate(() => {
      const sr = document.querySelector('[data-tool="fraction-number-line"]').shadowRoot;
      const sel = sr.getElementById('partition');
      sel.value = '10';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await setDec('1.0');
    assert.equal(await recPieces(), '1,0,0');
    await page.evaluate(() => {
      document.querySelector('[data-tool="fraction-number-line"]').shadowRoot.getElementById('less').click();
    });
    t = await stateOf();
    assert.ok(Math.abs(t.state.numerator / t.state.denominator - 0.9) < 1e-9);
    assert.equal(await recPieces(), '0,9,0');

    // 7. Camera zoom does not resize math objects
    const unitBefore = await page.evaluate(() => window.garden.unit('fraction-number-line'));
    await page.mouse.move(640, 400);
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(100);
    const unitAfter = await page.evaluate(() => window.garden.unit('fraction-number-line'));
    assert.deepEqual(unitAfter, unitBefore);

    assert.deepEqual(errors, []);
    await page.close();
    console.log('verified:', target);
  }
} finally {
  await browser.close();
  server.close();
}
