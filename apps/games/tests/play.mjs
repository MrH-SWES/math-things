// What the browser tests of the small board games share: sit down at a game, tap and drag by name, wait until it's
// still, and count what went wrong. See go-browser.mjs for how it is used.
import { open, SIZES } from './stage.mjs';
export async function play(id, { size = 'phone', seats = null } = {}) {
  const S = SIZES[size],
    g = await open({ ...S, dpr: 1, reduced: !!process.env.REDUCED });
  let bad = 0;
  const seen = new Set();
  const ok = (name, v, more = '') => {
    if (!v) bad++;
    if (v && seen.has(name)) return;
    seen.add(name);
    console.log(size, v ? 'ok  ' : 'FAIL', name, v ? '' : JSON.stringify(more).slice(0, 900));
  };
  const quiet = (ms) => g.ev((n) => { __blind(true); __step(n); __blind(false); }, Math.ceil(ms / 16.7));
  const save = () => g.save(id),
    at = async (k) => (typeof k === 'string' ? g.at(id, k) : k);
  const tap = async (k, ms = 60) => { await g.press(await at(k)); await quiet(ms); };
  const drag = async (...path) => {
    const pts = [];
    for (const k of path) pts.push(await at(k));
    S.touch ? await g.fingers('touchStart', [pts[0]]) : (await g.pg.mouse.move(pts[0].x, pts[0].y), await g.pg.mouse.down());
    for (let j = 1; j < pts.length; j++)
      for (let i = 1, p = pts[j - 1], q = pts[j]; i <= 6; i++) {
        const to = { x: p.x + ((q.x - p.x) * i) / 6, y: p.y + ((q.y - p.y) * i) / 6 };
        S.touch ? await g.fingers('touchMove', [to]) : await g.pg.mouse.move(to.x, to.y);
        await quiet(17);
      }
    S.touch ? await g.fingers('touchEnd', []) : await g.pg.mouse.up();
    await quiet(60);
  };
  // wait until nothing is under way
  const ready = async (ms = 15000) => { let s; for (let t = 0; t < ms; t += 150) { s = await save(); if (!s.busy) return s; await quiet(150); } ok('it comes to rest', false, s); return s; };
  const click = async (css) => { await g.pg.click('[active] ' + css, { timeout: 20000 }); await quiet(200); };
  await g.hold();
  await g.step(300);
  await g.ev((id) => place.enter(place.games.find((x) => x.id === id)), id);
  if (seats) await g.pg.click(`[data-seats=${seats}]`);
  await quiet(800);
  const cam = () => g.ev(() => [...place.camera.position.toArray(), ...place.controls.target.toArray()]),
    c0 = await cam();
  return {
    g, ok, quiet, save, at, tap, drag, ready, click, size, touch: S.touch,
    async end() {
      ok('the view has stayed put', (await cam()).every((v, i) => Math.abs(v - c0[i]) < 1e-3));
      ok('no errors', !g.errs.filter((e) => !/parallel_shader/.test(e)).length, g.errs);
      await g.close();
      process.exitCode = bad ? 1 : 0;
    },
  };
}
