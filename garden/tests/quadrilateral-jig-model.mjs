// Pure checks of the Quadrilateral Jig's locks and solvers. No browser: node garden/tests/quadrilateral-jig-model.mjs
import { strict as assert } from 'node:assert';
import { createJig, closure, resolveLocks, impossible, satisfies, familyOf, locks, challengeDeck, validConvex, validSimple, cosAt } from '../quadrilateral-jig-model.js';

let seed = 7;
const rng = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };

// ── The newest tap wins ──
const order = (shape, ...taps) => taps.reduce((o, [k, on]) => resolveLocks(shape, o, k, on), []);
const set = (shape, o) => [...closure(shape, o)].sort();
ok(set('tri', order('tri', ['twoSides', true])).join() === 'twoAngles,twoSides', '2 sides lights 2 angles');
ok(set('tri', order('tri', ['twoAngles', true])).join() === 'twoAngles,twoSides', '2 angles lights 2 sides');
ok(!closure('tri', order('tri', ['triRight', true], ['threeSides', true])).has('triRight'), '3 sides clears Right');
ok(!closure('tri', order('tri', ['obtuse', true], ['threeAngles', true])).has('obtuse'), '3 angles clears Obtuse');
ok(!closure('tri', order('tri', ['obtuse', true], ['triRight', true])).has('obtuse'), 'Right clears Obtuse');
ok(!closure('tri', order('tri', ['triRight', true], ['obtuse', true])).has('triRight'), 'Obtuse clears Right');
let o = order('tri', ['threeSides', true], ['triRight', true]);
ok(set('tri', o).join() === 'triRight,twoAngles,twoSides', 'Right on an equilateral leaves an isosceles right triangle: ' + o);
ok(o[0] === 'twoSides', 'and keeps the sides lock it came from');
o = order('tri', ['twoSides', true], ['triRight', true]);
ok(set('tri', o).join() === 'triRight,twoAngles,twoSides', '2 sides and Right sit together');
o = order('tri', ['threeSides', true], ['twoAngles', false]);
ok(o.length === 0, 'turning off 2 angles on an equilateral leaves a plain triangle');
o = order('quad', ['kite', true], ['oneParallel', true]);
ok(set('quad', o).join() === 'equal,kite,oneParallel,parallel', 'a kite with a parallel pair is a rhombus');
o = resolveLocks('quad', o, 'equal', false);
ok(o.join() === 'kite', 'turning off Equal drops the newest lock that brought it: ' + o);
o = order('quad', ['equal', true], ['parallel', false]);
ok(o.length === 0, 'turning off a pair that Equal brings drops Equal');
o = order('quad', ['equal', true], ['right', true], ['kite', false]);
ok(set('quad', o).join() === 'oneParallel,parallel,right', 'a square that loses its kite becomes a rectangle');
for (const shape of ['quad', 'tri'])
  for (let n = 0; n < 4000; n++) {
    let o = [];
    for (let k = 0; k < 6; k++) {
      const key = locks[shape][Math.floor(rng() * locks[shape].length)], on = rng() < 0.6;
      o = resolveLocks(shape, o, key, on);
      const f = closure(shape, o);
      ok(f.has(key) === on, `${shape} ${key} ${on}: the newest tap holds (${o})`);
      ok(!impossible(shape, f), 'no impossible set ' + o);
    }
  }

// ── Every toggle leaves a valid shape that meets every lock in force ──
function valid(jig) {
  const p = jig.state.points, loose = jig.family() === 'quadrilateral' || jig.family() === 'triangle';
  return (loose ? validSimple(p) : validConvex(p)) && satisfies(jig.state.shape, p, jig.inForce());
}
const families = new Set();
for (const shape of ['quad', 'tri']) {
  for (let n = 0; n < 1500; n++) {
    const jig = createJig({ rng });
    jig.setShape(shape);
    if (rng() < 0.4) { jig.randomShape(); if (jig.state.shape !== shape) jig.setShape(shape); }
    for (let k = 0; k < 6; k++) {
      if (rng() < 0.5) {
        const key = locks[shape][Math.floor(rng() * locks[shape].length)];
        const was = jig.inForce().has(key);
        jig.toggleConstraint(key);
        ok(jig.inForce().has(key) === !was, `toggle ${key} flips it`);
      } else {
        const i = Math.floor(rng() * jig.state.points.length), p = jig.state.points[i];
        jig.movePoint(i, { x: p.x + (rng() - 0.5) * 300, y: p.y + (rng() - 0.5) * 220 });
      }
      families.add(jig.family());
      ok(valid(jig), `${jig.family()} after step ${k} is valid and meets ${[...jig.inForce()]}: ${JSON.stringify(jig.state.points)}`);
    }
  }
}
const want = ['quadrilateral', 'trapezoid', 'parallelogram', 'kite', 'rhombus', 'rectangle', 'square', 'triangle', 'isosceles triangle', 'equilateral triangle', 'right triangle', 'obtuse triangle', 'isosceles right triangle', 'isosceles obtuse triangle'];
for (const f of want) ok(families.has(f), 'reached ' + f);
ok([...families].every((f) => want.includes(f)), 'only known families: ' + [...families]);

// ── Every family can still be dragged, and stays itself ──
for (const [shape, keys] of [['quad', ['kite']], ['quad', ['oneParallel']], ['quad', ['equal']], ['quad', ['right']], ['quad', ['equal', 'right']], ['tri', ['triRight']], ['tri', ['obtuse']], ['tri', ['twoSides', 'triRight']], ['tri', ['twoSides', 'obtuse']], ['tri', ['twoSides']], ['tri', ['threeSides']]]) {
  const jig = createJig({ rng });
  jig.setShape(shape);
  for (const k of keys) jig.setConstraint(k, true);
  const name = jig.family();
  const moved = [0, 0, 0, 0];
  for (let n = 0; n < 400; n++) {
    const i = n % jig.state.points.length, p = jig.state.points[i];
    if (jig.movePoint(i, { x: p.x + (rng() - 0.5) * 60, y: p.y + (rng() - 0.5) * 60 })) moved[i]++;
    ok(jig.family() === name && valid(jig), `${name} stays a valid ${name} while dragged`);
  }
  ok(moved.slice(0, jig.state.points.length).every((m) => m > 20), `${name}: every corner can be dragged (${moved})`);
}

// ── Obtuse means obtuse, right means right ──
{
  const jig = createJig({ rng });
  jig.setShape('tri');
  jig.setConstraint('obtuse', true);
  ok(cosAt(jig.state.points, 0) < -0.16, 'the obtuse lock opens the apex past 90°');
  jig.setConstraint('triRight', true);
  ok(Math.abs(cosAt(jig.state.points, 0)) < 1e-9 && jig.family() === 'right triangle', 'Right replaces Obtuse and squares the corner');
  jig.setConstraint('threeSides', true);
  ok(jig.family() === 'equilateral triangle', '3 sides replaces Right');
}

// ── The quiz deals only shapes that are what they are called ──
for (const [shape, name, choices] of challengeDeck)
  for (const keys of choices) {
    ok(familyOf(shape, Object.fromEntries(keys.map((k) => [k, true]))) === name, `${keys} names ${name}`);
    const jig = createJig({ rng });
    for (let n = 0; n < 60; n++) {
      const p = jig.challengePoints(name);
      ok((keys.length ? validConvex(p) : validSimple(p)) && satisfies(shape, p, closure(shape, keys)), `${name} challenge meets ${keys}`);
    }
  }
{
  const jig = createJig({ rng }), seen = new Set();
  for (let n = 0; n < 400; n++) { const r = jig.randomShape(); seen.add(r.name); ok(jig.family() === r.name && valid(jig) && !jig.state.names, 'random ' + r.name); }
  ok(seen.size === challengeDeck.length, 'the quiz deals every category');
}

// ── Snapshots, including ones saved before the new locks existed ──
{
  const jig = createJig({ rng });
  jig.setConstraint('kite', true); jig.setShape('tri'); jig.setConstraint('obtuse', true);
  const snap = JSON.parse(JSON.stringify(jig.snapshot()));
  const again = createJig({ rng }); again.load(snap);
  ok(again.family() === 'obtuse triangle' && again.state.order.join() === 'obtuse', 'triangle reloads');
  again.setShape('quad');
  ok(again.family() === 'kite', 'the parked quadrilateral reloads');
  const old = createJig({ rng });
  old.load({ shape: 'quad', names: true, points: jig.saved.quad.points, jigs: { oneParallel: false, parallel: true, equal: false, right: false }, tri: { points: [{ x: 348, y: 115 }, { x: 690, y: 390 }, { x: 218, y: 411 }], jigs: { twoAngles: false, threeAngles: false, twoSides: true, threeSides: false } } });
  ok(old.family() === 'parallelogram' && old.state.order.join() === 'parallel' && 'kite' in old.state.jigs, 'an older snapshot loads');
}
console.log('ok', checks, 'checks');
