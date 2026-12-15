// Run: node apps/prime-altar/tests/syntax-check.mjs
// Parses every ES module + the inline <script type="module"> in index.html, and confirms all 7 modules are imported.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pa-syntax-'));
let bad = 0;
const check = (label, file) => {
  try { execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' }); console.log('  ok  ' + label); }
  catch (e) { bad++; console.log('FAIL  ' + label + '\n' + String(e.stderr || e.message)); }
};

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const m = html.match(/<script type="module">\n([\s\S]*?)<\/script>/);
if (!m) { console.log('FAIL  no inline module script'); process.exit(1); }
const inline = path.join(tmp, 'inline.mjs');
fs.writeFileSync(inline, m[1]);
check('index.html inline module', inline);

const mods = ['primeBlock', 'mirrorOneCube', 'compositeBlock', 'primeDexShelf', 'obeliskFolding', 'altarRoom', 'shatterEffect'];
for (const name of mods) {
  const f = path.join(root, 'modules', name + '.js');
  const copy = path.join(tmp, name + '.mjs');
  fs.copyFileSync(f, copy);
  check('modules/' + name + '.js', copy);
  const wired = new RegExp(`from '\\./modules/${name}\\.js'`).test(m[1]);
  if (!wired) { bad++; console.log('FAIL  ' + name + ' not imported by index.html'); } else console.log('  ok  ' + name + ' imported by index.html');
}
const lg = path.join(tmp, 'logic.mjs'); fs.copyFileSync(path.join(root, 'logic.js'), lg); check('logic.js', lg);

// every ./modules or ./logic import path exists on disk
for (const mm of m[1].matchAll(/from '(\.\/[^']+)'/g)) {
  const ok = fs.existsSync(path.join(root, mm[1]));
  if (!ok) bad++;
  console.log((ok ? '  ok  ' : 'FAIL  ') + 'import target exists: ' + mm[1]);
}
// importmap three pinned to a CDN (Pages has no build step)
console.log(/"three":\s*"https:\/\/cdn\.jsdelivr\.net\/npm\/three@[\d.]+\//.test(html) ? '  ok  three importmap pinned to jsDelivr' : (bad++, 'FAIL  three importmap'));
console.log(/#num-grid\s*\{[^}]*grid-template-columns:\s*repeat\(12,/.test(html) ? '  ok  grid is a 12-column calendar' : (bad++, 'FAIL  12-column grid CSS'));
console.log(/Math\.min\(window\.devicePixelRatio \|\| 1, 2\)/.test(m[1]) ? '  ok  dpr capped at 2' : (bad++, 'FAIL  dpr cap'));
const frameBody = m[1].slice(m[1].indexOf('function frame('), m[1].indexOf('// BOOT'));
console.log(frameBody.length > 200 && !/updateReflection|refreshReflection|cubeCamera/.test(frameBody) ? '  ok  no CubeCamera update inside the per-frame loop (on-demand only)' : (bad++, 'FAIL  CubeCamera referenced in frame loop'));
// zero-text UI: no visible text nodes in the body markup outside <script>/<style>
const body = html.split('<body>')[1].replace(/<script[\s\S]*?<\/script>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '');
const visible = body.replace(/<[^>]+>/g, '').trim();
console.log(visible === '' ? '  ok  zero static text in markup' : (bad++, 'FAIL  static text found: ' + visible.slice(0, 80)));

fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `\n${bad} problem(s)` : '\nall syntax/wiring checks passed');
process.exit(bad ? 1 : 0);
