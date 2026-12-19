// Run: node apps/prime-altar-v2/tests/smoke.mjs   (needs a local Chromium; no network)
//
// Loads the REAL index.html + all 7 modules + logic.js in headless Chromium, but swaps `three` for a tiny stub
// (a scene graph with real Vector3/projection math, everything else inert). That exercises all of the wiring and
// game logic, including the gestures and save migration. For real rendering,
// exact viewport sizes, and browser-generated gestures use tests/play.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'prime-altar-browser-'));
process.on('exit', () => fs.rmSync(temp, { recursive: true, force: true }));
const work = path.join(temp, '.smoke');
fs.mkdirSync(work);
fs.cpSync(path.join(root, 'modules'), path.join(temp, 'modules'), { recursive: true });
fs.copyFileSync(path.join(root, 'logic.js'), path.join(temp, 'logic.js'));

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
// --dump-dom advances virtual timers independently of compositor frames.
// Drive the stub on that clock too. tests/play.mjs uses actual WebGL and RAF.
if (!real) {
  html = html.replace(/<link href="https:\/\/fonts.googleapis[^>]+>/, '')
    .replace('<head>', '<head><script>window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 16);<\/script>');
}
html = html.replace(/"three":\s*"[^"]+"/, `"three": "${real || './.smoke/three.js'}"`);
html = html.replace('</body>', `<pre id="out"></pre><script type="module" src="./.smoke/driver.js"></script></body>`);
fs.writeFileSync(path.join(temp, 'index.html'), html);
fs.copyFileSync(path.join(root, 'tests', 'smoke-driver.js'), path.join(work, 'driver.js'));

const VIEWS = [['phone-portrait', 390, 844], ['desktop', 1280, 720]];
let failed = 0;
for (const [label, w, h] of VIEWS) {
  const r = spawnSync('chromium', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--allow-file-access-from-files',
    '--user-data-dir=' + path.join(temp, label), `--window-size=${w},${h}`, '--virtual-time-budget=240000', '--dump-dom', 'file://' + path.join(temp, 'index.html')],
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
console.log(failed ? `\n${failed} failure(s)` : '\nall smoke checks passed');
process.exit(failed ? 1 : 0);
