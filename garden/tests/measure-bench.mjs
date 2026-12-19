// Model and direct-action checks for the native Measure Bench, with no browser. The real tool module
// runs against the vendored Three.js, a stub shadow DOM and a real perspective camera, as in
// protractor-balance.mjs. Pointer events are aimed at projected screen points.
//   node garden/tests/measure-bench.mjs
import { strict as assert } from 'node:assert';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
register(
  'data:text/javascript,' +
    encodeURIComponent(`
let vendor;
export function initialize(d) { vendor = d.vendor; }
export async function resolve(spec, context, next) {
  if (spec === 'three') return { url: vendor + 'build/three.module.min.js', shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: vendor + 'examples/jsm/' + spec.slice(13), shortCircuit: true };
  return next(spec, context);
}`),
  { parentURL: import.meta.url, data: { vendor: pathToFileURL(root + 'vendor/').href } },
);
const THREE = await import('three');
const V3 = THREE.Vector3;

globalThis.matchMedia = () => ({ matches: true }); // reduced motion: every change lands at once
globalThis.performance ??= { now: () => Date.now() };

// ── a stub shadow DOM, enough for the tools' controls ──
class El {
  constructor(id, html) {
    this.id = id;
    this.attrs = {};
    this.classes = new Set(((html.match(new RegExp(`id="${id}"[^>]*`)) || [''])[0].match(/class="([^"]*)"/) || [, ''])[1].split(/\s+/).filter(Boolean));
    this.dataset = {};
    const color = (html.match(new RegExp(`id="${id}"[^>]*data-color="(\\w+)"`)) || [])[1];
    if (color) this.dataset.color = color;
    this.listeners = {};
    this.hidden = new RegExp(`id="${id}"[^>]*\\bhidden\\b`).test(html);
    this.disabled = false;
    this.innerHTML = '';
    this.textContent = '';
    this.title = '';
    this.classList = {
      toggle: (c, on = !this.classes.has(c)) => (on ? this.classes.add(c) : this.classes.delete(c), on),
      contains: (c) => this.classes.has(c),
    };
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  getAttribute(k) {
    return this.attrs[k];
  }
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  click() {
    if (this.disabled) return;
    (this.listeners.click || []).forEach((fn) => fn({ target: this, currentTarget: this }));
  }
}
// Left-to-right pixels per local unit, from the camera's view of a tool at the origin.
function stage(id, width = 1000, height = 1000) {
  const group = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(35, width / height, 0.05, 6000);
  // The room's own heading: a raised oblique view from the front left.
  const home = new V3(-0.4045, -0.7006, 0.5878).normalize();
  const events = {};
  const els = new Map();
  let html = '';
  const ctx = {
    group,
    camera,
    MAX_ANISO: 1,
    canvas: { style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width, height }) },
    on: (type, fn) => (events[type] ??= []).push(fn),
    requestRender() {},
    controls(markup) {
      html = markup;
      return {
        host: {},
        getElementById: (i) => (els.has(i) ? els.get(i) : (els.set(i, new El(i, html)), els.get(i))),
      };
    },
    localRay(caster, ndc) {
      caster.setFromCamera(ndc, camera);
      caster.ray.applyMatrix4(group.matrixWorld.clone().invert());
    },
    // as the Garden: a local ray goes back into the room to meet the meshes
    hits(caster, objects, recursive = false) {
      const r = new THREE.Raycaster();
      r.ray.copy(caster.ray).applyMatrix4(group.matrixWorld);
      return r.intersectObjects(objects, recursive);
    },
  };
  return { ctx, group, camera, events, el: (i) => ctx.controls && els.get(i), els, home, width, height };
}
async function load(id, opts = {}) {
  const s = stage(id);
  const { mount } = await import(pathToFileURL(root + 'tools/' + id + '.js').href);
  const api = mount(s.ctx);
  // Aim at the middle of the tool from the room's usual angle, the way the Garden frames a tool.
  const aim = () => {
    const c = api.bounds().getCenter(new V3());
    s.camera.position.copy(s.home).multiplyScalar(opts.distance ?? 40).add(c);
    s.camera.lookAt(c);
    s.camera.updateMatrixWorld(true);
    s.camera.updateProjectionMatrix();
    s.group.updateMatrixWorld(true);
  };
  aim();
  const fire = (type, e) => (s.events[type] || []).forEach((fn) => fn({ pointerId: 1, pointerType: 'mouse', preventDefault() {}, ...e }));
  const screen = (p) => {
    const v = p.clone().applyMatrix4(s.group.matrixWorld).project(s.camera);
    return { x: ((v.x + 1) / 2) * s.width, y: ((1 - v.y) / 2) * s.height };
  };
  const at = (p) => screen(p instanceof V3 ? p : new V3(...p));
  const tap = (p) => {
    const { x, y } = at(p);
    fire('pointerdown', { clientX: x, clientY: y });
    fire('pointerup', { clientX: x, clientY: y });
  };
  const drag = (a, b, steps = 6) => {
    const A = at(a),
      B = at(b);
    fire('pointerdown', { clientX: A.x, clientY: A.y });
    for (let i = 1; i <= steps; i++)
      fire('pointermove', { clientX: A.x + ((B.x - A.x) * i) / steps, clientY: A.y + ((B.y - A.y) * i) / steps });
    fire('pointerup', { clientX: B.x, clientY: B.y });
  };
  const press = (id) => s.els.get(id)?.click();
  return { ...s, api, aim, fire, at, tap, drag, press, save: () => structuredClone(api.save()), ctx: s.ctx };
}

let failures = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log('PASS', name);
  } catch (e) {
    failures++;
    console.log('FAIL', name, String(e.stack || e).slice(0, 700));
  }
}
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (±${tol})`);
const only = process.argv.slice(2);
const want = (suite) => !only.length || only.includes(suite);

// Canvas stand-in for printed faces and labels: every drawing call is a no-op.
const ctx2d = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {} })), set: (o, k, v) => ((o[k] = v), true) });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };

// ───────────────────────── MEASURE BENCH ─────────────────────────
const { INSTRUMENTS, IN, CM, CLIP, TAPE_MAX, reading, markOf } = await import(pathToFileURL(root + 'tools/measure-bench.js').href);
const tg = (t, k) => t.api.targets()[k];
const along = (t, row, cm) => tg(t, row).clone().setX(cm * CM); // a point on a bar's row, cm from zero
const by = (cm) => new V3(cm * CM, 0, 0);

await check('bench: instruments are true to size, one Garden unit to the decimetre', async () => {
  assert.equal(CM, 0.1);
  near(INSTRUMENTS.ruler.len, 30.48, 1e-9, 'ruler is 12 in');
  near(INSTRUMENTS.yardstick.len, 91.44, 1e-9, 'yardstick is 36 in');
  near(INSTRUMENTS.meter.len, 100, 1e-9, 'meter stick is 100 cm');
  assert.ok(INSTRUMENTS.meter.len > INSTRUMENTS.yardstick.len, 'a metre is longer than a yard');
  near(INSTRUMENTS.meter.len - INSTRUMENTS.yardstick.len, 8.56, 1e-9, 'by 8.56 cm');
  assert.equal(TAPE_MAX, 300);
});

await check('bench: readings round to the nearest mark and say so', async () => {
  assert.equal(reading(4 * IN, 'in', 'ruler').text, '4 in');
  assert.equal(reading(4.5 * IN, 'in', 'ruler').text, '4½ in');
  assert.equal(reading((3 + 5 / 16) * IN, 'in', 'ruler').text, '3 5/16 in');
  assert.equal(reading(0.75 * IN, 'in', 'yardstick').text, '¾ in');
  assert.equal(reading(10, 'cm', 'meter').text, '10 cm');
  assert.equal(reading(12.7, 'cm', 'ruler').text, '12.7 cm');
  assert.equal(reading(4 * IN, 'cm', 'ruler').text, '≈ 10.2 cm');
  assert.equal(reading(10, 'in', 'yardstick').text, '≈ 3⅞ in');
  near(markOf('in', 'yardstick'), IN / 8, 1e-12, 'yardstick marks eighths');
  near(markOf('in', 'tape'), IN / 16, 1e-12, 'tape marks sixteenths');
});

await check('bench: starts with the ruler, inches against two bars at zero, measure hidden', async () => {
  const t = await load('measure-bench', { distance: 7 });
  const s = t.save();
  assert.equal(s.front, 'ruler');
  assert.equal(s.back, null);
  assert.equal(s.frontScale, 'in');
  assert.equal(s.bars.length, 2);
  for (const b of s.bars) assert.equal(b.left, 0);
  assert.deepEqual(s.readings, [['4 in'], ['7 in']]);
  assert.equal(s.record, false);
  assert.equal(t.els.get('record').hidden, true);
  t.press('recordBtn');
  assert.equal(t.els.get('record').hidden, false);
  // the box starts at the front-left zero
  const b = t.api.bounds();
  assert.ok(b.min.x <= 0 && b.min.x > -0.1 && b.min.y <= 0 && b.min.y > -0.1, 'anchored front-left');
  near(b.max.x, INSTRUMENTS.ruler.len * CM + 0.04, 1e-9, 'a ruler is about three units long');
  t.press('front-meter');
  near(t.api.bounds().max.x, 10.04, 1e-9, 'a meter stick is ten units long');
});

await check('bench: dragging a bar end stretches it and stops on a sixteenth', async () => {
  const t = await load('measure-bench', { distance: 7 });
  t.drag(tg(t, 'Ar'), along(t, 'Arow', 6.2 * IN), 12);
  let s = t.save();
  near(s.bars[0].left, 0, 1e-9, 'left end stays at zero');
  const sixteenths = s.bars[0].length / (IN / 16);
  near(sixteenths, Math.round(sixteenths), 1e-3, 'ends on a mark');
  near(s.bars[0].length, 6.2 * IN, IN / 16, 'about where it was let go');
  assert.ok(!s.readings[0][0].startsWith('≈'), 'reads exactly: ' + s.readings[0][0]);
});

await check('bench: dragging the middle slides a bar off zero without changing its length', async () => {
  const t = await load('measure-bench', { distance: 7 });
  const before = t.save().bars[1].length;
  t.drag(tg(t, 'Bmid'), tg(t, 'Bmid').clone().add(by(2 * IN)), 10);
  const s = t.save();
  near(s.bars[1].left, 2 * IN, IN / 16, 'slid two inches');
  near(s.bars[1].length, before, 1e-9, 'same length');
  // it cannot slide past the end of the instrument
  t.drag(tg(t, 'Bmid'), tg(t, 'Bmid').clone().add(by(40)), 10);
  near(t.save().bars[1].right, INSTRUMENTS.ruler.len, 1e-6, 'stops at the end');
});

await check('bench: turning the ruler puts centimetres against the bars', async () => {
  const t = await load('measure-bench', { distance: 7 });
  t.press('turnBtn');
  let s = t.save();
  assert.equal(s.frontScale, 'cm');
  assert.deepEqual(s.readings, [['≈ 10.2 cm'], ['≈ 17.8 cm']]);
  // a bar end now stops on millimetres
  t.drag(tg(t, 'Ar'), along(t, 'Arow', 12.34), 12);
  s = t.save();
  near(s.bars[0].length * 10, Math.round(s.bars[0].length * 10), 1e-6, 'whole millimetres');
  assert.ok(!s.readings[0][0].startsWith('≈'));
  // single-scale instruments cannot turn
  t.press('front-meter');
  assert.equal(t.els.get('turnBtn').disabled, true);
  assert.equal(t.save().frontScale, 'cm');
  t.press('front-yardstick');
  assert.equal(t.save().frontScale, 'in');
});

await check('bench: a second instrument reads the same bars in the other system', async () => {
  const t = await load('measure-bench', { distance: 7 });
  t.press('front-yardstick');
  t.press('twoBtn');
  let s = t.save();
  assert.equal(s.back, 'meter');
  assert.equal(s.backScale, 'cm');
  assert.deepEqual(s.readings[0], ['4 in', '≈ 10.2 cm']);
  assert.equal(t.els.get('back').hidden, false);
  // a 36 in bar against the meter stick reads 91.4 cm
  t.drag(tg(t, 'Ar'), along(t, 'Arow', 36 * IN), 20);
  s = t.save();
  near(s.bars[0].right, 36 * IN, 1e-6, 'a yard');
  assert.deepEqual(s.readings[0], ['36 in', '≈ 91.4 cm']);
  // past the yardstick, against the meter stick: the yardstick can only say "more than"
  t.drag(tg(t, 'Ar'), along(t, 'Arow', 95), 20);
  s = t.save();
  near(s.bars[0].right / (IN / 8), Math.round(s.bars[0].right / (IN / 8)), 1e-6, 'stops on an eighth');
  near(s.bars[0].right, 95, IN / 8, 'reaches past the yard');
  assert.equal(s.readings[0][0], '> 36 in');
  assert.ok(/^≈? ?9[45]\.\d cm$/.test(s.readings[0][1]), 'reads on the meter stick: ' + s.readings[0][1]);
  // choosing the same instrument for both slots swaps the other one
  t.press('back-yardstick');
  s = t.save();
  assert.equal(s.back, 'yardstick');
  assert.equal(s.front, 'meter');
});

await check('bench: bars keep their length through a shorter instrument and get it back', async () => {
  const t = await load('measure-bench', { distance: 7 });
  t.press('front-meter');
  t.drag(tg(t, 'Ar'), along(t, 'Arow', 60), 20);
  near(t.save().bars[0].length, 60, 0.051, 'sixty centimetres');
  t.press('front-ruler');
  near(t.save().bars[0].right, INSTRUMENTS.ruler.len, 1e-9, 'shown to the end of the ruler');
  t.press('front-meter');
  near(t.save().bars[0].length, 60, 0.051, 'sixty again');
});

await check('bench: the tape pulls out by its case to whole centimetres, up to 3 m', async () => {
  const t = await load('measure-bench', { distance: 20 });
  t.press('front-tape');
  let s = t.save();
  assert.equal(s.front, 'tape');
  assert.equal(s.tape, 120);
  const c = tg(t, 'tapeCase');
  t.drag(c, c.clone().add(by(37.4)), 12);
  s = t.save();
  assert.ok(Math.abs(s.tape - 157) <= 1, 'pulled out: ' + s.tape);
  assert.equal(s.tape, Math.round(s.tape));
  // a bar may now reach to the end of the blade
  t.drag(tg(t, 'Ar'), along(t, 'Arow', 140), 20);
  near(t.save().bars[0].length, 140, IN / 16, 'a 140 cm bar');
  // the blade will not go back in past that bar
  const c2 = tg(t, 'tapeCase');
  t.drag(c2, c2.clone().add(by(-120)), 12);
  assert.ok(t.save().tape >= 140, 'kept out to the bar: ' + t.save().tape);
});

await check('bench: paper clips, end to end, measure in whole clips', async () => {
  assert.equal(CLIP, 3.2);
  near(INSTRUMENTS.clips.len, 96, 1e-9, 'thirty clips');
  assert.equal(reading(3 * CLIP, 'clip', 'clips').text, '3 clips');
  assert.equal(reading(CLIP, 'clip', 'clips').text, '1 clip');
  assert.equal(reading(4 * IN, 'clip', 'clips').text, '≈ 3 clips');
  const t = await load('measure-bench', { distance: 9 });
  t.press('front-clips');
  let s = t.save();
  assert.equal(s.frontScale, 'clip');
  assert.equal(t.els.get('turnBtn').disabled, true);
  assert.deepEqual(s.readings, [['≈ 3 clips'], ['≈ 6 clips']]);
  t.drag(tg(t, 'Ar'), along(t, 'Arow', 5.1 * CLIP), 12);
  s = t.save();
  near(s.bars[0].length, 5 * CLIP, 1e-6, 'stops on a whole clip');
  assert.equal(s.readings[0][0], '5 clips');
  // with the ruler behind, the same bar reads in inches
  t.press('twoBtn');
  t.press('back-ruler');
  s = t.save();
  assert.equal(s.backScale, 'in');
  assert.equal(s.readings[0][1], '≈ 6 5/16 in');
});

await check('bench: one to three bars, and start again', async () => {
  const t = await load('measure-bench', { distance: 7 });
  t.press('addBar');
  assert.equal(t.save().bars.length, 3);
  assert.equal(t.els.get('addBar').disabled, true);
  t.press('dropBar');
  t.press('dropBar');
  assert.equal(t.save().bars.length, 1);
  assert.equal(t.els.get('dropBar').disabled, true);
  t.press('front-tape');
  t.press('twoBtn');
  t.press('resetBtn');
  const s = t.save();
  assert.deepEqual([s.front, s.back, s.bars.length, s.tape], ['ruler', null, 2, 120]);
});

await check('bench: arrow keys move the last end by one mark', async () => {
  const t = await load('measure-bench', { distance: 7 });
  const key = (k, shift = false) => t.fire('keydown', { key: k, shiftKey: shift });
  key('ArrowRight');
  near(t.save().bars[0].length, 4 * IN + IN / 16, 1e-4, 'a sixteenth');
  key('ArrowRight', true);
  near(t.save().bars[0].length, 5 * IN + IN / 16, 1e-4, 'and an inch');
});

console.log(failures ? failures + ' failed' : 'all passed');
process.exitCode = failures ? 1 : 0;
