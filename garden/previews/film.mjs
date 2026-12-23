// Film a tool's menu preview from the tool itself: node garden/previews/film.mjs <id>
// Needs Playwright (PLAYWRIGHT=path to playwright-core's index.mjs), Chromium (CHROME=path) and Python with Pillow.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { films } from './films.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const FPS = 15;
const base = new URL('../', import.meta.url);
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const id of process.argv.slice(2)) {
  const { film, look, length } = films[id];
  const page = await browser.newPage({ viewport: { width: 1440, height: 880 } });
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== 'http://garden.test') return route.abort();
    await route.fulfill({ path: fileURLToPath(new URL(u.pathname.slice(1), base)) });
  });
  await page.goto('http://garden.test/thumbnails/shoot.html?' + new URLSearchParams({ id, look, film }));
  await page.waitForFunction(() => window.shot, null, { timeout: 120000 });
  const dir = mkdtempSync(join(tmpdir(), 'preview-'));
  for (let i = 0; i < Math.round(length * FPS); i++) {
    const data = await page.evaluate((s) => window.frame(s), 1 / FPS);
    writeFileSync(join(dir, String(i).padStart(4, '0') + '.png'), Buffer.from(data.split(',')[1], 'base64'));
  }
  await page.close();
  const out = fileURLToPath(new URL(id + '.webp', import.meta.url));
  console.log(execFileSync('python3', [fileURLToPath(new URL('to-loop.py', import.meta.url)), dir, out, String(FPS)]).toString().trim());
  if (!process.env.KEEP) rmSync(dir, { recursive: true });
  else console.log(dir);
}
await browser.close();
