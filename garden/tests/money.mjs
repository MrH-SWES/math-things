// Model and direct-action checks for the native Money tool, with no browser. The real tool module
// runs against the vendored Three.js, a stub shadow DOM and a real perspective camera, as in
// liquid-volume.mjs. Pointer events are aimed at projected screen points.
//
//   node garden/tests/money.mjs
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
globalThis.innerWidth = 1000;
globalThis.innerHeight = 1000;
// Canvas stand-in for printed faces and labels: every drawing call is a no-op.
const ctx2d = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {} })), set: (o, k, v) => ((o[k] = v), true) });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };

const { catalog } = await import(pathToFileURL(root + 'catalog.js').href);
const { anchorOf } = await import(pathToFileURL(root + 'anchors.js').href);
const { KINDS, TRAYS, money, equation, compare, countOn, trade, stepOf, MAX_OUT } = await import(pathToFileURL(root + 'tools/money.js').href);

// ── a stub shadow DOM, enough for the tool's controls ──
class El {
  constructor(id, html) {
    this.id = id;
    this.attrs = {};
    this.classes = new Set(((html.match(new RegExp(`id="${id}"[^>]*`)) || [''])[0].match(/class="([^"]*)"/) || [, ''])[1].split(/\s+/).filter(Boolean));
    this.listeners = {};
    this.textContent = '';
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
  click() {
    if (this.onclick) this.onclick({ target: this });
  }
}

async function load() {
  const width = 1000,
    height = 1000;
  const group = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(35, width / height, 0.05, 6000);
  const home = new V3(-0.4045, -0.7006, 0.5878).normalize(); // the room's raised oblique view
  const events = {};
  const els = new Map();
  let html = '';
  const vibes = [];
  globalThis.navigator ??= {};
  try {
    globalThis.navigator.vibrate = (n) => vibes.push(n);
  } catch (_) {}
  const ctx = {
    group,
    camera,
    MAX_ANISO: 1,
    on: (type, fn) => (events[type] ??= []).push(fn),
    requestRender() {},
    controls(markup) {
      html = markup;
      return { getElementById: (i) => (els.has(i) ? els.get(i) : (els.set(i, new El(i, html)), els.get(i))) };
    },
    localRay(caster, ndc) {
      caster.setFromCamera(ndc, camera);
      caster.ray.applyMatrix4(group.matrixWorld.clone().invert());
    },
    hits(caster, objects, recursive = false) {
      const r = new THREE.Raycaster();
      r.ray.copy(caster.ray).applyMatrix4(group.matrixWorld);
      return r.intersectObjects(objects, recursive);
    },
  };
  const { mount } = await import(pathToFileURL(root + 'tools/money.js').href);
  const api = mount(ctx);
  const c = api.bounds().getCenter(new V3());
  camera.position.copy(home).multiplyScalar(40).add(c);
  camera.lookAt(c);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  group.updateMatrixWorld(true);
  // The room renders between inputs, which brings every new counter's world matrix up to date.
  const fire = (type, e) => (group.updateMatrixWorld(true), events[type] || []).forEach((fn) => fn({ pointerId: 1, pointerType: 'mouse', preventDefault() {}, type, ...e }));
  const screen = (p) => {
    const v = p.clone().applyMatrix4(group.matrixWorld).project(camera);
    return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height };
  };
  const tg = (k) => {
    const p = api.targets()[k];
    assert.ok(p, 'no target ' + k);
    return p;
  };
  const tap = (k) => {
    const { x, y } = screen(typeof k === 'string' ? tg(k) : k);
    fire('pointerdown', { clientX: x, clientY: y });
    fire('pointerup', { clientX: x, clientY: y });
  };
  const pt = (k) => (typeof k === 'string' ? tg(k) : k);
  const drag = (a, b, steps = 8) => {
    const A = screen(pt(a)),
      B = screen(pt(b));
    fire('pointerdown', { clientX: A.x, clientY: A.y });
    for (let i = 1; i <= steps; i++) fire('pointermove', { clientX: A.x + ((B.x - A.x) * i) / steps, clientY: A.y + ((B.y - A.y) * i) / steps });
    fire('pointerup', { clientX: B.x, clientY: B.y });
  };
  const key = (k) => fire('keydown', { key: k });
  const settle = () => api.tick(performance.now() + 5000, 1);
  const fireAt = (type, k) => { const { x, y } = screen(tg(k)); fire(type, { clientX: x, clientY: y }); };
  const press = (id) => els.get(id).click();
  return { api, group, els, tap, drag, key, tg, settle, vibes, fire, fireAt, screen, press, save: () => structuredClone(api.save()) };
}

let failures = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log('PASS', name);
  } catch (e) {
    failures++;
    console.log('FAIL', name, String(e.stack || e).slice(0, 900));
  }
}
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (±${tol})`);
const K = Object.fromEntries(KINDS.map((k, i) => [k.key, i]));
// A point on a tray's felt, from its middle: dx right, dy away.
const on = (t, tray, dx = 0, dy = 0) => t.tg(tray).clone().add(new V3(dx, dy, 0));
const runsOf = (t, tray) => t.save().runs.filter((r) => r[0] === tray);

await check('money: a floor tool in Measuring, held at the middle of its drawer and trays', async () => {
  const e = catalog.find((c) => c.id === 'money');
  assert.ok(e, 'catalogued');
  assert.equal(e.name, 'Money');
  assert.equal(e.section, 'Measuring');
  assert.equal(e.tilt, 0);
  assert.equal(e.board, false);
  const a = anchorOf({ ...e, api: {} });
  assert.equal(a.kind, 'pivot');
  assert.equal(a.point.x, 0);
  const t = await load();
  const b = t.api.bounds();
  near(b.min.x, -b.max.x, 1e-9, 'symmetric about its pivot');
  // the two trays mirror each other about x = 0
  near(TRAYS[0].x0, -TRAYS[1].x1, 1e-9, 'trays mirror');
});

await check('money: one is one: every coin and bill is its real size at 10 cm a unit', async () => {
  const mm = (k) => KINDS[K[k]].d * 100; // units → mm
  near(mm('penny'), 19.05, 1e-9, 'penny');
  near(mm('nickel'), 21.21, 1e-9, 'nickel');
  near(mm('dime'), 17.91, 1e-9, 'dime');
  near(mm('quarter'), 24.26, 1e-9, 'quarter');
  const t = await load();
  const { sizes } = t.api.inspect();
  for (const k of ['one', 'five', 'ten', 'twenty', 'fifty', 'hundred']) {
    near(sizes[k][0] * 100, 156, 1e-9, k + ' length');
    near(sizes[k][1] * 100, 66.3, 1e-9, k + ' width');
  }
  // the dime is the smallest coin and the quarter the biggest, as in a pocket
  assert.ok(mm('dime') < mm('penny') && mm('penny') < mm('nickel') && mm('nickel') < mm('quarter'));
  // a full row of quarters and a full row of dimes are each a dollar
  assert.equal(KINDS[K.quarter].row * 25, 100);
  assert.equal(KINDS[K.dime].row * 10, 100);
  assert.deepEqual(KINDS.map((k) => k.cents), [1, 5, 10, 25, 100, 500, 1000, 2000, 5000, 10000]);
});

await check('money: amounts, groups, comparisons and the count-on, as a second grader writes them', async () => {
  assert.equal(money(47), '47¢');
  assert.equal(money(100), '$1');
  assert.equal(money(4500), '$45');
  assert.equal(money(137), '$1.37');
  assert.equal(money(2085), '$20.85');
  assert.equal(money(0), '0¢');
  const c = (o) => KINDS.map((k) => o[k.key] || 0);
  assert.equal(equation(c({ dime: 3, nickel: 3, penny: 2 })), '30¢ + 15¢ + 2¢ = 47¢');
  assert.equal(equation(c({ twenty: 2, five: 1 })), '$40 + $5 = $45');
  assert.equal(equation(c({ nickel: 20 })), '$1');
  assert.equal(compare(47, 100), '47¢ < $1');
  assert.equal(compare(100, 100), '$1 = $1');
  assert.deepEqual(countOn(c({ quarter: 1, dime: 3, nickel: 2, penny: 4 })), ['25¢', '35¢', '45¢', '55¢', '60¢', '65¢', '66¢', '67¢', '68¢', '69¢']);
  // the drawer makes exact change only
  assert.equal(trade(5, K.nickel), 1);
  assert.equal(trade(25, K.nickel), 5);
  assert.equal(trade(100, K.one), 1);
  assert.equal(trade(100, K.penny), 100);
  assert.equal(trade(25, K.dime), 0, 'a quarter is not a whole number of dimes');
  assert.equal(trade(10000, K.penny), 0, `more than ${MAX_OUT} pieces`);
});

await check('money: tap the drawer and the pieces line up in rows in the tray; the eye counts on, greatest first', async () => {
  const t = await load();
  for (const k of ['dime', 'dime', 'dime', 'nickel', 'nickel', 'nickel', 'penny', 'penny']) t.tap(k);
  t.settle();
  assert.deepEqual(t.save().left, { cents: 47, pieces: { dime: 3, nickel: 3, penny: 2 } });
  assert.deepEqual(runsOf(t, 'left').map((r) => [r[1], r[2]]), [['dime', 3], ['nickel', 3], ['penny', 2]], 'one row of each kind');
  assert.equal(t.save().right.cents, 0);
  // nothing overlaps, and each kind starts its own row under the one before, at the tray's left edge
  const rs = t.api.inspect().runs;
  for (let i = 1; i < rs.length; i++) {
    near(rs[i].rect.x0, rs[0].rect.x0, 1e-9, 'left edge');
    assert.ok(rs[i].rect.y1 <= rs[i - 1].rect.y0, 'under the row before');
  }
  for (const a of rs) for (const b of rs) if (a !== b) assert.ok(a.rect.x1 <= b.rect.x0 || b.rect.x1 <= a.rect.x0 || a.rect.y1 <= b.rect.y0 || b.rect.y1 <= a.rect.y0, 'rows overlap');
  assert.equal(t.els.get('record').classes.has('off'), true, 'the record waits for the eye');
  t.press('recordBtn');
  assert.equal(t.save().text, '30¢ + 15¢ + 2¢ = 47¢');
  assert.equal(t.els.get('record').classes.has('off'), false);
  assert.deepEqual(t.api.inspect().tags, ['10¢', '20¢', '30¢', '35¢', '40¢', '45¢', '46¢', '47¢']);
  t.press('recordBtn');
  assert.deepEqual(t.api.inspect().tags, []);
});

await check('money: two trays compare; the tray you touched last takes the next piece (Ramla: 20 nickels and $1)', async () => {
  const t = await load();
  for (let i = 0; i < 20; i++) t.tap('nickel');
  t.tap('right');
  t.tap('one');
  t.settle();
  assert.equal(t.save().tray, 'right');
  assert.deepEqual(t.save().left.pieces, { nickel: 20 });
  assert.deepEqual(runsOf(t, 'left').map((r) => r[2]), [10, 10], 'nickels in two rows of ten');
  assert.deepEqual(t.save().right.pieces, { one: 1 });
  t.press('recordBtn');
  assert.equal(t.save().text, '$1 = $1');
  t.tap('dime');
  assert.equal(t.save().text, '$1 < $1.10');
});

await check('money: the drawer makes change: five pennies for a nickel, four quarters for a one, a one for ten dimes', async () => {
  const t = await load();
  for (let i = 0; i < 5; i++) t.tap('penny');
  t.settle();
  // the row of pennies, picked up by its first coin, dropped on the nickels
  t.drag('run0first', 'nickel');
  t.settle();
  assert.deepEqual(t.save().left.pieces, { nickel: 1 });
  t.press('clearBtn');
  for (let i = 0; i < 4; i++) t.tap('quarter');
  t.settle();
  t.drag('run0first', 'one');
  t.settle();
  assert.deepEqual(t.save().left.pieces, { one: 1 });
  t.drag('run0', 'dime');
  t.settle();
  assert.deepEqual(t.save().left.pieces, { dime: 10 });
  assert.deepEqual(runsOf(t, 'left').map((r) => r[2]), [10]);
  // and a one breaks into 100 pennies, ten rows of ten, all in the tray
  t.press('clearBtn');
  t.tap('one');
  t.settle();
  t.drag('run0', 'penny');
  t.settle();
  assert.deepEqual(t.save().left.pieces, { penny: 100 });
  assert.equal(runsOf(t, 'left').length, 10);
});

await check("money: the drawer won't take what it can't change exactly, and the piece stays", async () => {
  const t = await load();
  t.tap('quarter');
  t.settle();
  const before = t.api.inspect().runs[0];
  t.drag('run0', 'dime');
  t.settle();
  assert.deepEqual(t.save().left.pieces, { quarter: 1 });
  const after = t.api.inspect().runs[0];
  near(after.x, before.x, 1e-9, 'back where it was');
  near(after.y, before.y, 1e-9, 'back where it was');
  // dropped on its own compartment, it goes back in the drawer
  t.drag('run0', 'quarter');
  assert.deepEqual(t.save().left.pieces, {});
});

await check('money: drag a piece out of the drawer to a spot; the last piece of a row comes off by itself; a dropped piece joins a row', async () => {
  const t = await load();
  t.drag('twenty', on(t, 'right', -0.6, 0.8));
  t.settle();
  assert.deepEqual(t.save().right.pieces, { twenty: 1 });
  const r = t.api.inspect().runs[0];
  near(r.x, t.tg('right').x - 0.6, 0.02, 'lies where it was let go');
  t.drag('twenty', on(t, 'right', -0.6 + 0.21, 0.8));
  t.drag('five', on(t, 'right', -0.6, -1));
  t.settle();
  assert.deepEqual(runsOf(t, 'right').map((r) => [r[1], r[2]]), [['twenty', 2], ['five', 1]], 'the second twenty joined the first');
  assert.equal(t.save().right.cents, 4500);
  // pull the top twenty off and move it to the other tray
  t.drag('run0', on(t, 'left'));
  t.settle();
  assert.deepEqual(t.save().right.pieces, { twenty: 1, five: 1 });
  assert.deepEqual(t.save().left.pieces, { twenty: 1 });
  // let go off the tool: it goes back
  t.drag('run0', new V3(0, -8, 0.1));
  assert.deepEqual(t.save().right.pieces, { twenty: 1, five: 1 });
});

await check('money: rows hold ten (four quarters); sort lays each tray out greatest first from the back', async () => {
  const t = await load();
  for (let i = 0; i < 12; i++) t.tap('dime');
  for (let i = 0; i < 5; i++) t.tap('quarter');
  t.tap('penny');
  t.tap('ten');
  t.settle();
  const rows = runsOf(t, 'left').map((r) => [r[1], r[2]]);
  assert.deepEqual(rows.filter((r) => r[0] === 'dime').map((r) => r[1]).sort((a, b) => b - a), [10, 2]);
  assert.deepEqual(rows.filter((r) => r[0] === 'quarter').map((r) => r[1]).sort((a, b) => b - a), [4, 1]);
  t.press('sortBtn');
  t.settle();
  const rs = t.api.inspect().runs;
  assert.deepEqual(rs.map((r) => [r.kind, r.n]), [['ten', 1], ['quarter', 4], ['quarter', 1], ['dime', 10], ['dime', 2], ['penny', 1]]);
  for (let i = 1; i < rs.length; i++) assert.ok(rs[i].y < rs[i - 1].y || rs[i].x > rs[i - 1].x, 'reading order');
  assert.equal(t.save().left.cents, 1000 + 125 + 120 + 1);
  t.press('recordBtn');
  assert.equal(t.save().text, '$10 + $1.25 + $1.20 + 1¢ = $12.46');
});

await check('money: keyboard: choose a compartment and a tray, lay pieces, take one back, sort', async () => {
  const t = await load();
  // the ring starts on the ones; three steps left is the dime... ones → quarter → dime
  t.key('ArrowLeft');
  t.key('ArrowLeft');
  t.key('Enter');
  t.key('Enter');
  assert.deepEqual(t.save().left.pieces, { dime: 2 });
  t.fire('keydown', { key: 'ArrowRight', shiftKey: true });
  t.key(' ');
  assert.deepEqual(t.save().right.pieces, { dime: 1 });
  t.key('Backspace');
  assert.deepEqual(t.save().right.pieces, {});
  t.key('s');
  assert.deepEqual(t.save().left.pieces, { dime: 2 });
  assert.ok(t.els.get('live').textContent.length > 0, 'announced');
});

await check('money: clear puts everything back; a full tray refuses more', async () => {
  const t = await load();
  for (let i = 0; i < 6; i++) t.tap('hundred');
  t.press('clearBtn');
  assert.deepEqual(t.save().runs, []);
  // fill the tray with bills until no row fits
  let n = 0;
  while (n < 200) {
    const before = t.save().left.cents;
    t.tap('one');
    if (t.save().left.cents === before) break;
    n++;
  }
  assert.ok(n >= 30 && n < 200, `a tray holds ${n} one-dollar bills, then refuses`);
});

console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
