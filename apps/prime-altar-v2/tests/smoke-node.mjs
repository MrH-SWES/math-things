// Run: node apps/prime-altar-v2/tests/smoke-node.mjs     (no browser, no network, no GPU)
//
// Executes the REAL inline script of index.html + all 7 modules + logic.js under Node with
//   • a fake DOM (enough for the app),  • a virtual clock (timers + requestAnimationFrame),
//   • a THREE stub (scene graph + real Vector3 math + pinhole projection; everything else inert).
// Then runs tests/smoke-driver.js: Rooms 12 / 13 / 120, Build 16 / 32, fold + LIFO lift, hinge-up multiply, laser overshoot +
// shatter hookup + clean restore, undo, grid (144 open rooms), persistence — on phone-portrait and desktop viewports.
// It proves wiring + game logic. It does NOT prove pixels/shaders/60fps — those need a real GPU + real three.js.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VIEWS = [['phone-portrait', 390, 844], ['phone-portrait-small', 360, 740], ['desktop', 1280, 720]];
const only = process.env.VIEW;

async function runView(label, W, H) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pa-smoke-'));
  fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
  fs.mkdirSync(path.join(tmp, 'modules')); fs.mkdirSync(path.join(tmp, '.smoke')); fs.mkdirSync(path.join(tmp, 'node_modules/three'), { recursive: true });
  for (const f of fs.readdirSync(path.join(root, 'modules')).filter((x) => x.endsWith('.js'))) fs.copyFileSync(path.join(root, 'modules', f), path.join(tmp, 'modules', f));
  fs.copyFileSync(path.join(root, 'logic.js'), path.join(tmp, 'logic.js'));
  fs.copyFileSync(path.join(root, 'tests/smoke-driver.js'), path.join(tmp, '.smoke/driver.js'));

  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const script = html.match(/<script type="module">\n([\s\S]*?)<\/script>/)[1];
  fs.writeFileSync(path.join(tmp, 'index-inline.js'), script);

  const srcs = [html, ...fs.readdirSync(path.join(tmp, 'modules')).map((f) => fs.readFileSync(path.join(tmp, 'modules', f), 'utf8'))].join('\n');
  const names = new Set([...srcs.matchAll(/\bTHREE(?:_LIB)?\.([A-Z][A-Za-z0-9_]*)/g)].map((m) => m[1]));
  const special = new Set(['Vector3', 'Vector2', 'Quaternion', 'Raycaster', 'WebGLRenderer', 'Object3D']);
  let stub = fs.readFileSync(path.join(root, 'tests/three-stub.base.mjs'), 'utf8');
  for (const n of names) if (!special.has(n)) stub += `\nexport const ${n} = makeClass('${n}');`;
  fs.writeFileSync(path.join(tmp, 'node_modules/three/index.js'), stub);
  fs.writeFileSync(path.join(tmp, 'node_modules/three/package.json'), '{"name":"three","type":"module","main":"index.js"}');

  // ── virtual clock ──
  let vt = 0, tid = 1, timers = [], rafs = [];
  const realImmediate = setImmediate;
  globalThis.setTimeout = (fn, ms = 0, ...a) => { const t = { id: tid++, at: vt + Math.max(0, ms), fn, a }; timers.push(t); return t.id; };
  globalThis.clearTimeout = (i) => { const k = timers.findIndex((t) => t.id === i); if (k >= 0) timers.splice(k, 1); };
  globalThis.requestAnimationFrame = (fn) => { rafs.push(fn); return rafs.length; };
  Object.defineProperty(globalThis, 'performance', { value: { now: () => vt }, configurable: true, writable: true });
  const flush = () => new Promise((r) => realImmediate(r));

  // ── fake DOM ──
  const tokens = (el) => el.className.split(/\s+/).filter(Boolean);
  class El {
    constructor(tag) { this.tagName = tag; this.children = []; this.style = {}; this._l = {}; this.className = ''; this.textContent = ''; this._ih = ''; this.hidden = false; this.parent = null;
      this.classList = { add: (c) => { if (!tokens(this).includes(c)) this.className = (this.className + ' ' + c).trim(); }, remove: (c) => { this.className = tokens(this).filter((x) => x !== c).join(' '); },
        toggle: (c, f) => { const has = tokens(this).includes(c); (f ?? !has) ? this.classList.add(c) : this.classList.remove(c); }, contains: (c) => tokens(this).includes(c) }; }
    appendChild(c) { this.children.push(c); c.parent = this; return c; }
    append(...cs) { cs.forEach((c) => this.appendChild(c)); }
    addEventListener(t, f) { (this._l[t] ||= []).push(f); } removeEventListener() {}
    click() { (this._l.click || []).forEach((f) => f({})); }
    getBoundingClientRect() { return { left: 0, top: 0, width: W, height: H }; }
    setPointerCapture() {} releasePointerCapture() {} setAttribute() {}
    getContext() { return ctx2d; }
    set innerHTML(v) { this._ih = v; if (v === '') this.children = []; } get innerHTML() { return this._ih; }
  }
  const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 100 }) : /^create(Radial|Linear)Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const byId = {};
  for (const id of ['gl', 'home-btn', 'ledger', 'grid-screen', 'num-grid', 'gmt-factor', 'gmt-build', 'reset-btn', 'fade', 'flash', 'out']) byId[id] = new El('div');
  byId['grid-screen'].className = 'hidden';
  const doc = {
    getElementById: (id) => byId[id], createElement: (t) => new El(t), body: new El('body'), fonts: { load: async () => [] },
    querySelectorAll: (sel) => (sel === '#num-grid .nc' ? byId['num-grid'].children.filter((c) => tokens(c).includes('nc')) : []),
    querySelector: (sel) => (sel === '.nc.locked' ? byId['num-grid'].children.find((c) => tokens(c).includes('locked')) || null : null),
  };
  const store = new Map();
  Object.assign(globalThis, {
    window: globalThis, document: doc, innerWidth: W, innerHeight: H, devicePixelRatio: 2, confirm: () => true,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    addEventListener() {}, removeEventListener() {},
  });
  delete globalThis.__PA; delete globalThis.__PA_READY;

  await import(pathToFileURL(path.join(tmp, 'index-inline.js')).href);
  await import(pathToFileURL(path.join(tmp, '.smoke/driver.js')).href);

  const t0 = Date.now();
  while (!byId.out.textContent && vt < 900000 && Date.now() - t0 < 240000) {
    vt += 1000 / 60;
    timers.sort((a, b) => a.at - b.at);
    while (timers.length && timers[0].at <= vt) { const t = timers.shift(); t.fn(...t.a); await flush(); }
    const cbs = rafs; rafs = []; cbs.forEach((f) => f(vt)); await flush();
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  if (!byId.out.textContent) return { viewport: `${W}x${H}`, checks: [], errors: [], fatal: `driver did not finish (virtual ${Math.round(vt / 1000)}s, real ${Math.round((Date.now() - t0) / 1000)}s)` };
  return JSON.parse(byId.out.textContent);
}

let failed = 0;
for (const [label, w, h] of VIEWS) {
  if (only && only !== label) continue;
  const out = await runView(label, w, h);
  console.log(`\n=== ${label} ${w}x${h} ===`);
  for (const c of out.checks) { console.log((c.ok ? '  ok  ' : 'FAIL  ') + c.name + (c.ok ? '' : '  → ' + c.detail)); if (!c.ok) failed++; }
  if (out.errors.length) { failed += out.errors.length; console.log('FAIL  page errors:\n  ' + out.errors.slice(0, 8).join('\n  ')); }
  if (out.fatal) { failed++; console.log('FAIL  driver aborted: ' + out.fatal); }
  if (only) break;
}
console.log(failed ? `\n${failed} failure(s)` : '\nall smoke checks passed');
process.exit(failed ? 1 : 0);
