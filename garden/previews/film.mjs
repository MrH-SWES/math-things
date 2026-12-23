// Film a tool at work, from the tool itself, for its tile in the menu.
//   node garden/previews/film.mjs <id> [<id> ...]           the loop previews/<id>.webp and the picture thumbnails/<id>.webp
//   node garden/previews/film.mjs --sheet <id>              a quick contact sheet to look at first: /tmp/film-<id>.png
//   node garden/previews/film.mjs --sheet=1.2,1.4 <id>      the same, of those seconds only
//   node garden/previews/film.mjs --look <id>               what the tool holds, its handles and its buttons
// KEEP=<folder> keeps the frames there.
// Needs Playwright (PLAYWRIGHT=path to playwright-core's index.mjs), Chromium (CHROME=path) and Python with Pillow.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { films } from './films.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const FPS = 15;
const base = new URL('../', import.meta.url);
const args = process.argv.slice(2);
const sheet = args.find((a) => a.startsWith('--sheet')), look = args.includes('--look');
const python = (script, ...a) => execFileSync('python3', [fileURLToPath(new URL(script, import.meta.url)), ...a]).toString().trim();
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const id of args.filter((a) => !a.startsWith('--'))) {
  const { length, still = length } = films[id] ?? (sheet || look ? { length: 0.1 } : {});
  if (!length) throw new Error('no film for ' + id + ' in films/');
  const page = await browser.newPage({ viewport: { width: 1440, height: 880 } });
  page.on('pageerror', (e) => console.log(id, 'pageerror', e.message, e.stack?.split('\n')[1]?.trim() ?? ''));
  page.on('console', (m) => m.type() === 'log' && console.log(id, m.text()));
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== 'http://garden.test') return route.abort();
    await route.fulfill({ path: fileURLToPath(new URL(u.pathname.slice(1), base)) });
  });
  await page.goto('http://garden.test/previews/stage.html?' + new URLSearchParams({ id, sharp: 0.5 }));
  for (let i = 0; !(await page.evaluate(() => window.ready)); i++) {
    if (i > 240) throw new Error(id + ' never got ready');
    await new Promise((ok) => setTimeout(ok, 250));
  }
  if (look) {
    console.log(JSON.stringify(await page.evaluate(() => window.look()), null, 1).replace(/\[\s+([^\[\]{}]*?)\s+\]/g, (_, s) => '[' + s.replace(/\s+/g, ' ') + ']'));
    await page.close();
    continue;
  }
  const dir = process.env.KEEP ? join(process.env.KEEP, id) : mkdtempSync(join(tmpdir(), 'film-'));
  if (process.env.KEEP) (rmSync(dir, { recursive: true, force: true }), mkdirSync(dir, { recursive: true }));
  const shoot = async (second, name) => writeFileSync(join(dir, name + '.png'), Buffer.from((await page.evaluate((s) => window.frame(s), second)).split(',')[1], 'base64'));
  if (sheet) {
    const n = 12, asked = sheet.split('=')[1];
    const seconds = asked ? asked.split(',').map(Number) : Array.from({ length: n }, (_, i) => (i * (length - 1 / FPS)) / (n - 1));
    for (const s of seconds) await shoot(s, s.toFixed(2).padStart(6, '0'));
    console.log(python('to-loop.py', 'sheet', dir, join(tmpdir(), 'film-' + id + '.png')));
  } else {
    for (let i = 0; i < Math.round(length * FPS); i++) await shoot(i / FPS, String(i).padStart(4, '0'));
    const to = (folder) => fileURLToPath(new URL(folder + id + '.webp', base));
    console.log(python('to-loop.py', 'loop', dir, to('previews/'), String(FPS), String(Math.min(Math.round(still * FPS), Math.round(length * FPS) - 1)), to('thumbnails/')));
  }
  await page.close();
  if (!process.env.KEEP) rmSync(dir, { recursive: true });
}
await browser.close();
