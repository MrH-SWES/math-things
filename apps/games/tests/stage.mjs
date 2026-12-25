// A browser on a clock the test steps itself, so a slow computer can't change what happened.
//   PLAYWRIGHT=/path/to/playwright-core/index.mjs CHROME=/path/to/chromium node apps/games/tests/browser.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
export const ROOT = process.env.ROOT || fileURLToPath(new URL('../../../', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png' };
export const sleep = (ms) => new Promise((k) => setTimeout(k, ms));
export const SIZES = { phone: { w: 390, h: 844, touch: true, dpr: 1.5 }, side: { w: 844, h: 390, touch: true, dpr: 1.5 }, tablet: { w: 820, h: 1180, touch: true }, laptop: { w: 1366, h: 768 }, board: { w: 1920, h: 1080, touch: true } };
export async function open({ w = 1366, h = 768, touch = false, dpr = 1, q = '?test', hash = '', reduced = false, root = ROOT, page = '/apps/games/index.html', wait = 'window.place' } = {}) {
  const srv = http.createServer((rq, rs) => { const f = path.join(root, decodeURIComponent(rq.url.split('?')[0])); try { const b = fs.readFileSync(f); rs.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); rs.end(b); } catch { rs.statusCode = 404; rs.end(); } });
  await new Promise((k) => srv.listen(0, k));
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], headless: true });
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', (e) => errs.push('ERR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join('|')));
  pg.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver|AudioContext/.test(m.text())) errs.push('CON ' + m.text().slice(0, 300)); });
  // a clock the test can hold and step, and no cross-fades (software drawing takes seconds over one)
  await pg.addInitScript({ content: `(() => { document.startViewTransition = undefined; const raf = window.requestAnimationFrame.bind(window), real = performance.now.bind(performance); let vt = 0, q = []; window.__manual = false;
    performance.now = () => (window.__manual ? vt : real() + (window.__skew || 0));
    const wait = new Set(); window.requestAnimationFrame = (f) => { if (window.__manual) return q.push(f); const w = { f }; wait.add(w); raf(() => { if (wait.delete(w)) w.f(performance.now()); }); return 1; };
    window.__hold = () => { vt = performance.now(); window.__manual = true; for (const w of wait) q.push(w.f); wait.clear(); };
    window.__step = (n = 1, ms = 16.7) => { for (let i = 0; i < n; i++) { vt += ms; const now = q; q = []; now.forEach((f) => f(vt)); } };
    window.__blind = (on) => { const r = place.room.renderer; r.__draw ??= r.render.bind(r); r.render = on ? () => {} : r.__draw; }; })();` });
  await pg.goto('http://localhost:' + srv.address().port + page + q + hash);
  if (wait) await pg.waitForFunction(wait, null, { timeout: 90000 });
  const cdp = await ctx.newCDPSession(pg);
  const ev = (f, a) => pg.evaluate(f, a);
  const at = (id, key) => ev(([id, key]) => { const g = place.games.find((g) => g.id === id); const p = g.api.targets()[key]; const s = g.ctx.screen(p); return { x: s.x, y: s.y }; }, [id, key]);
  const fingers = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })) });
  const press = async (p) => (touch ? pg.touchscreen.tap(p.x, p.y) : pg.mouse.click(p.x, p.y));
  const save = (id) => ev((id) => place.games.find((g) => g.id === id).api.save(), id);
  const until = async (fn, ms = 20000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(60); } throw new Error('waited too long for ' + fn); };
  const step = (ms, blind = true) => ev(([ms, blind]) => { __blind(blind); __step(Math.max(1, Math.round(ms / 16.7) - (blind ? 1 : 0))); if (blind) { __blind(false); place.invalidate(); __step(1); } }, [ms, blind]);
  const hold = () => ev(() => __hold());
  return { step, hold, pg, ctx, cdp, ev, at, fingers, press, save, until, errs, shot: (n) => pg.screenshot({ path: n }), close: async () => { await b.close(); srv.close(); } };
}
