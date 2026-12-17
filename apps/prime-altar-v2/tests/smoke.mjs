// Run: node apps/prime-altar-v2/tests/smoke.mjs   (needs a local Chromium; no network)
//
// Loads the REAL index.html + all 7 modules + logic.js in headless Chromium, but swaps `three` for a tiny stub
// (a scene graph with real Vector3/projection math, everything else inert). That exercises all of the wiring and
// game logic — mode switching, fold/lift, LIFO unspool, Build stack/hinge/overshoot/undo, shatter hookup, persistence —
// on phone-portrait and desktop viewports. It does NOT render pixels: GPU/visual checks still need the real Three.js
// (set THREE_URL=<url or file path> to run the same scenarios against it with a real browser).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = path.join(root, '.smoke');
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(work);

// ── generate the stub ──
const srcs = ['index.html', ...fs.readdirSync(path.join(root, 'modules')).filter((f) => f.endsWith('.js')).map((f) => 'modules/' + f)].map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
const names = new Set([...srcs.matchAll(/\bTHREE(?:_LIB)?\.([A-Z][A-Za-z0-9_]*)/g)].map((m) => m[1]));
const special = new Set(['Vector3', 'Vector2', 'Quaternion', 'Raycaster', 'WebGLRenderer', 'Object3D']);
let stub = fs.readFileSync(path.join(root, 'tests', 'three-stub.base.mjs'), 'utf8');
for (const n of names) if (!special.has(n) && !/export (class|const) /.test(n)) stub += `\nexport const ${n} = makeClass('${n}');`;
fs.writeFileSync(path.join(work, 'three.js'), stub);

// ── test page: index.html with the importmap pointed at the stub + a driver script ──
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const real = process.env.THREE_URL;
html = html.replace(/"three":\s*"[^"]+"/, `"three": "${real || './.smoke/three.js'}"`);
html = html.replace('</body>', `<pre id="out"></pre><script type="module" src="./.smoke/driver.js"></script></body>`);
fs.writeFileSync(path.join(root, '.smoke.html'), html);
fs.copyFileSync(path.join(root, 'tests', 'smoke-driver.js'), path.join(work, 'driver.js'));

const VIEWS = [['phone-portrait', 390, 844], ['desktop', 1280, 720]];
let failed = 0;
for (const [label, w, h] of VIEWS) {
  const r = spawnSync('chromium', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--allow-file-access-from-files',
    `--window-size=${w},${h}`, '--virtual-time-budget=240000', '--dump-dom', 'file://' + path.join(root, '.smoke.html')],
    { encoding: 'utf8', timeout: 240000, maxBuffer: 64 * 1024 * 1024 });
  const m = /<pre id="out">([\s\S]*?)<\/pre>/.exec(r.stdout || '');
  console.log(`\n=== ${label} ${w}x${h} ===`);
  if (!m) { failed++; console.log('FAIL  no driver output\n' + (r.stderr || '').split('\n').slice(-8).join('\n')); continue; }
  let out;
  try { out = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')); } catch (e) { failed++; console.log('FAIL  unparsable output: ' + m[1].slice(0, 300)); continue; }
  console.log(`viewport seen by page: ${out.viewport}`);
  for (const c of out.checks) { console.log((c.ok ? '  ok  ' : 'FAIL  ') + c.name + (c.ok ? '' : '  → ' + c.detail)); if (!c.ok) failed++; }
  if (out.errors.length) { failed += out.errors.length; console.log('FAIL  page errors:\n  ' + out.errors.join('\n  ')); }
  if (out.fatal) { failed++; console.log('FAIL  driver aborted: ' + out.fatal); }
}
fs.rmSync(work, { recursive: true, force: true });
fs.rmSync(path.join(root, '.smoke.html'), { force: true });
console.log(failed ? `\n${failed} failure(s)` : '\nall smoke checks passed');
process.exit(failed ? 1 : 0);
