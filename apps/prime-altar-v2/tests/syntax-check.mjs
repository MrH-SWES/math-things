// Run: node apps/prime-altar-v2/tests/syntax-check.mjs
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

const mods = ['primeBlock', 'mirrorOneCube', 'compositeBlock', 'primeDexShelf', 'obeliskFolding', 'altarRoom', 'accordion'];
for (const name of mods) {
  const f = path.join(root, 'modules', name + '.js');
  const copy = path.join(tmp, name + '.mjs');
  fs.copyFileSync(f, copy);
  check('modules/' + name + '.js', copy);
  const wired = new RegExp(`from '\\./modules/${name}\\.js'`).test(m[1]);
  if (!wired) { bad++; console.log('FAIL  ' + name + ' not imported by index.html'); } else console.log('  ok  ' + name + ' imported by index.html');
}
const lg = path.join(tmp, 'logic.mjs'); fs.copyFileSync(path.join(root, 'logic.js'), lg); check('logic.js', lg);
check('modules/shatterEffect.js (unused by the inverse moves)', path.join(root, 'modules/shatterEffect.js'));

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

// ── v2 feature wiring (static) ──
const src = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const ok = (cond, label) => console.log(cond ? '  ok  ' + label : (bad++, 'FAIL  ' + label));
const mirror = src('modules/mirrorOneCube.js'), dex = src('modules/primeDexShelf.js'), fold = src('modules/obeliskFolding.js'), inl = m[1];
ok(/mirror:\s*\{ color: 0xcfd7de, metalness: 0\.98, roughness: 0\.02, envIntensity: 1\.8 \}/.test(mirror) && /finish = 'mirror'/.test(mirror), 'mirror 1-cube: bright mirror finish is the default');
const edge = mirror.slice(mirror.indexOf('const edgeGlassMat'), mirror.indexOf('const plainMirrorMat'));
ok(edge.length > 50 && !/transmission/.test(edge), 'mirror 1-cube: edgeGlassMat has no transmission');
ok(/reflectionRig/.test(mirror) && /layers\.set\(/.test(mirror) && /PlaneGeometry\(22, 5\)/.test(mirror) && /z = 21|\[0, 4, 21\]/.test(mirror), 'mirror 1-cube: reflection-layer cavern with skylights + +Z front wall');
ok(/finish: 'mirror'/.test(inl), 'index.html builds the 1-cube with the mirror finish');
ok(/ExtrudeGeometry/.test(dex) && /bevelEnabled: true/.test(dex) && /fillText\('1'/.test(dex), 'PrimeDex 1: beveled plate-mirror with etched 1');
for (const [name, text] of [['obeliskFolding', fold], ['primeDexShelf', dex]]) {
  ok(/precision highp float;/.test(text) && !/precision mediump float;/.test(text), `${name}: fog shader is precision highp`);
  ok(/p = fract\(p \* vec2\(0\.3183099, 0\.3678794\) \+ 0\.1\);\s*p \*= 17\.0;\s*return fract\(p\.x \* p\.y \* \(p\.x \+ p\.y\)\);/.test(text) && !/sin\(dot\(/.test(text), `${name}: sin-free IQ hash`);
}
ok(/NUDGE_FIRST = 3\.5, NUDGE_EVERY = 4\.0, NUDGE_RISE = 0\.22, NUDGE_SETTLE = 0\.28, NUDGE_RAD = 0\.20/.test(fold) && /pivotSteps\[0\]/.test(fold), 'obelisk: idle lift nudge constants (3.5s / 4s, 0.20 rad, 0.22s + 0.28s)');
ok(/function foldCamX\(count, u\)/.test(inl) && /camTargetX = foldCamX\(/.test(inl), 'index.html: foldCamX(count, u) drives the camera at fold start');
const onFoldedBody = inl.slice(inl.indexOf('function onFolded('), inl.indexOf('function foldCamX('));
ok(onFoldedBody.length > 100 && !/camTargetX/.test(onFoldedBody), 'index.html: camera is not moved after the slam (onFolded)');
ok(/function trySwipeFold\(/.test(inl) && /chopHinge\(/.test(inl) && /function sliceFlash\(/.test(inl), 'index.html: karate-chop hinge swipe + slice flash');
const worldTapBody = inl.slice(inl.indexOf('function worldTap('), inl.indexOf('// NAVIGATION'));
ok(!/factorTap\(/.test(worldTapBody), 'factorTap() is a programmatic helper only (not called from input)');
ok(/\.nc\.locked/.test(html) && /factorUnlockedMax\(/.test(inl) && /isBuildUnlocked\(/.test(inl), 'grid: locked rooms are dimmed (Factor 12 at a time, Build by discovered primes)');

fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `\n${bad} problem(s)` : '\nall syntax/wiring checks passed');
process.exit(bad ? 1 : 0);
