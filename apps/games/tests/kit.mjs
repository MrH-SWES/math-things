// Lets node load the games: `three` comes from the Garden's own copy. No browser.
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
export { strict as assert } from 'node:assert';
const vendor = pathToFileURL(fileURLToPath(new URL('../../../garden/vendor/', import.meta.url))).href;
register(
  'data:text/javascript,' +
    encodeURIComponent(`
export async function resolve(spec, context, next) {
  if (spec === 'three') return { url: '${vendor}build/three.module.min.js', shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: '${vendor}examples/jsm/' + spec.slice(13), shortCircuit: true };
  return next(spec, context);
}`),
);
let failed = 0;
export async function check(name, fn) {
  try {
    const more = await fn();
    console.log('  ok  ' + name + (more ? ': ' + more : ''));
  } catch (err) {
    failed++;
    console.log('FAIL  ' + name + '\n      ' + (err.stack || err));
  }
}
export const done = () => process.exit(failed ? 1 : 0);
// The same random numbers every time.
export function seeded(n) {
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
