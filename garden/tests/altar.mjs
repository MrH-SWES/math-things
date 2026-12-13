// Exhaustive arithmetic checks plus source and texture provenance. No browser.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Altar, GRID_MAX, isPrime, primeDex, getPrimeFactors, allFactors, properFactors } from '../altar-model.js';
import { skins } from '../altar-materials.js';

const src = readFileSync(new URL('../../apps/prime-altar/index.html', import.meta.url), 'utf8');
const normalized = (s) =>
  s
    .replace(/\s+/g, '')
    .replace(/\(n\)=>/g, 'n=>')
    .replace(/;}/g, '}');
for (const [name, fn] of Object.entries({ isPrime, getPrimeFactors, allFactors, properFactors })) {
  const literal = src.split('\n').find((line) => line.startsWith('const ' + name + ' = '));
  assert.ok(normalized(literal).includes(normalized(fn.toString())), name + ' changed in the original app');
}
assert.ok(src.includes('const GRID_MAX = ' + GRID_MAX + ';'));
const hash = createHash('sha256')
  .update(src.match(/<style>([\s\S]*?)<\/style>/)[1])
  .digest('hex');
assert.ok(
  readFileSync(new URL('../altar-materials.js', import.meta.url), 'utf8').includes(hash),
  're-bake the changed CSS',
);
for (const [key, data] of Object.entries(skins)) {
  const bytes = Buffer.from(data.split(',')[1], 'base64');
  assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a');
  if (key.startsWith('mirror')) {
    assert.ok(isPrime(Number(key.slice(6))));
    assert.equal(bytes.readUInt32BE(16), 72);
  }
}
assert.equal(primeDex.length, 34);
for (const p of primeDex) assert.ok(skins['mirror' + p]);
assert.ok(skins.composite && !skins.mirror10);
const S = new Altar();
for (const bad of [0, 1, 145, 2.7, -10, Infinity, NaN]) assert.equal(S.enter('build', bad), false);
for (let n = 1; n <= GRID_MAX; n++) {
  const factors = Array.from({ length: n }, (_, i) => i + 1).filter((k) => n % k === 0);
  assert.deepEqual(allFactors(n), factors);
  assert.equal(isPrime(n), factors.length === 2);
  assert.ok(S.enter('factor', n));
  for (const k of factors.slice(1, -1)) {
    assert.equal(S.solved, false);
    assert.ok(S.doFold(k));
    assert.equal(S.doFold(k), false);
    S.folded = 0;
  }
  assert.equal(S.solved, true);
  assert.deepEqual(S.fDiscMap[n], factors);
  if (n === 1) continue;
  assert.ok(S.enter('build', n));
  assert.equal(S.place(10), undefined, '10 has no mirror');
  let product = 1;
  for (const k of getPrimeFactors(n)) {
    assert.equal(S.place(k).overshoot, false);
    product *= k;
    assert.equal(S.bProduct, product);
  }
  assert.equal(S.solved, true);
  assert.equal(S.bProduct, n);
  assert.deepEqual(S.recipe, getPrimeFactors(n));
  const saved = structuredClone(S.save());
  assert.ok(S.place(2).overshoot);
  assert.deepEqual(S.save(), saved);
  while (S.bStack.length) assert.equal(S.undoBuild().prevProduct, S.bProduct);
  assert.equal(S.bProduct, 0);
  if (!isPrime(n)) {
    assert.equal(S.saved.value, n);
    assert.equal(S.place(n, true).overshoot, false);
    assert.deepEqual(S.recipe, getPrimeFactors(n));
    assert.equal(S.place(n, true), undefined);
  }
}
const build = new Altar();
build.place(5);
build.place(2);
build.enter('build', 50);
build.place(10, true);
build.place(5);
assert.equal(build.ledger, '10 × 5 = 50');
assert.deepEqual(build.recipe, [5, 2, 5]);
build.undoBuild();
assert.equal(build.bProduct, 10);
assert.deepEqual(build.recipe, [5, 2]);
assert.deepEqual(build.shelf, [
  { value: 10, recipe: [5, 2] },
  { value: 50, recipe: [5, 2, 5] },
]);
console.log(
  'PASS Prime Altar • 144 factor targets • 143 build targets • 34 prime mirrors • ' +
    Object.keys(skins).length +
    ' original CSS surfaces',
);
