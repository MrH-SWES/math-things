// Draw a native tool's picker thumbnail from the tool itself: node garden/thumbnails/shoot.mjs <id> [yaw] [pad] [script]
// Needs Playwright (PLAYWRIGHT=path to playwright-core's index.mjs) and Chromium (CHROME=path).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const [id, yaw = '0', pad = '0.95', script = '', el = ''] = process.argv.slice(2);
const base = new URL('../', import.meta.url);
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 880 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.route('**/*', async (route) => {
  const u = new URL(route.request().url());
  if (u.origin !== 'http://garden.test') return route.abort();
  await route.fulfill({ path: fileURLToPath(new URL(u.pathname.slice(1), base)) });
});
const qs = new URLSearchParams({ id, yaw, pad, ...(script ? { script } : {}), ...(el ? { el } : {}) });
await page.goto('http://garden.test/thumbnails/shoot.html?' + qs);
await page.waitForFunction(() => window.shot, null, { timeout: 120000 });
const data = await page.evaluate(() => window.shot);
const out = process.env.SHOT_OUT || fileURLToPath(new URL(id + '.png', 'file:///tmp/'));
writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
await browser.close();
console.log(out);
