// A browser-free harness for the native tools built in the Dec 22 migration. It mounts a real tool
// module against the vendored Three.js, a stub shadow DOM and a real perspective camera at the room's
// raised oblique view, and aims pointer events at projected screen points (as money.mjs does).
//   import { load, check, done } from './native-kit.mjs';
import { strict as assert } from 'node:assert';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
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
export const THREE = await import('three');
const V3 = THREE.Vector3;

globalThis.matchMedia = () => ({ matches: true }); // reduced motion: every change lands at once
globalThis.performance ??= { now: () => Date.now() };
globalThis.innerWidth = 1000;
globalThis.innerHeight = 1000;
const ctx2d = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {}, width: 10 })), set: (o, k, v) => ((o[k] = v), true) });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };
globalThis.navigator ??= {};

export const { catalog, sections } = await import(pathToFileURL(root + 'catalog.js').href);
export const { anchorOf, ANCHORS } = await import(pathToFileURL(root + 'anchors.js').href);
export const module = (id) => import(pathToFileURL(root + 'tools/' + id + '.js').href);

class El {
  constructor(id, html) {
    this.id = id;
    this.attrs = {};
    this.style = { setProperty() {} };
    this.dataset = {};
    this.hidden = new RegExp(`id="${id}"[^>]*\\shidden`).test(html);
    this.classes = new Set(((html.match(new RegExp(`id="${id}"[^>]*`)) || [''])[0].match(/class="([^"]*)"/) || [, ''])[1].split(/\s+/).filter(Boolean));
    this.textContent = '';
    this.innerHTML = '';
    this.value = '';
    this.classList = {
      toggle: (c, on = !this.classes.has(c)) => (on ? this.classes.add(c) : this.classes.delete(c), on),
      add: (c) => this.classes.add(c),
      remove: (c) => this.classes.delete(c),
      contains: (c) => this.classes.has(c),
    };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  removeAttribute(k) { delete this.attrs[k]; }
  toggleAttribute(k, on) { if (on ?? !(k in this.attrs)) this.attrs[k] = ''; else delete this.attrs[k]; }
  addEventListener(type, fn) { if (type === 'click') this.onclick = fn; else this['on' + type] = fn; }
  querySelectorAll() { return []; }
  append() {}
  click() { if (this.onclick) this.onclick({ target: this, currentTarget: this }); }
}

// canvas: true gives the tool a stand-in for the room's canvas, for the older tools that measure it.
export async function load(id, { size = 1000, distance = 40, canvas = false } = {}) {
  const width = size, height = size;
  const group = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(35, width / height, 0.05, 6000);
  const home = new V3(-0.4045, -0.7006, 0.5878).normalize();
  const events = {};
  const els = new Map();
  let html = '';
  const vibes = [];
  try { globalThis.navigator.vibrate = (n) => vibes.push(n); } catch (_) {}
  const ctx = {
    group, camera, MAX_ANISO: 1,
    canvas: canvas ? { style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width, height }), setPointerCapture() {}, releasePointerCapture() {} } : undefined,
    on: (type, fn) => (events[type] ??= []).push(fn),
    requestRender() {},
    syncBounds() {},
    frame() {},
    unitsPerPixel: () => 0.01,
    sizeHandle() {},
    screen(p) {
      const v = p.clone().applyMatrix4(group.matrixWorld).project(camera);
      return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height, behind: v.z > 1 };
    },
    nearest(objects, x, y, radius) {
      let best;
      group.updateMatrixWorld(true);
      for (const o of objects) {
        const v = o.getWorldPosition(new V3()).project(camera);
        const d = Math.hypot(x - ((v.x + 1) / 2) * width, y - ((1 - v.y) / 2) * height);
        if (d < radius) (best = o), (radius = d);
      }
      return best;
    },
    controls(markup) {
      html = markup;
      return { getElementById: (i) => (els.has(i) ? els.get(i) : (els.set(i, new El(i, html)), els.get(i))), querySelectorAll: () => [], querySelector: () => new El('', ''), host: new El('host', ''), addEventListener() {}, dispatchEvent() {}, append() {}, appendChild() {} };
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
  const { mount } = await module(id);
  const api = mount(ctx);
  const c = api.bounds().getCenter(new V3());
  const r = api.bounds().getSize(new V3()).length();
  camera.position.copy(home).multiplyScalar(Math.max(distance, r * 2.2)).add(c);
  camera.lookAt(c);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  group.updateMatrixWorld(true);
  const fire = (type, e) => (group.updateMatrixWorld(true), events[type] || []).forEach((fn) => fn({ pointerId: 1, pointerType: 'mouse', preventDefault() {}, type, ...e }));
  const screen = (p) => {
    const v = p.clone().applyMatrix4(group.matrixWorld).project(camera);
    return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height };
  };
  const tg = (k) => {
    const p = api.targets()[k];
    assert.ok(p, 'no target ' + k + ' (have ' + Object.keys(api.targets()).join(',') + ')');
    return p;
  };
  const pt = (k) => (typeof k === 'string' ? tg(k) : k);
  const tap = (k) => {
    const { x, y } = screen(pt(k));
    fire('pointerdown', { clientX: x, clientY: y });
    fire('pointerup', { clientX: x, clientY: y });
  };
  const drag = (a, b, steps = 8) => {
    const A = screen(pt(a)), B = screen(pt(b));
    fire('pointerdown', { clientX: A.x, clientY: A.y });
    for (let i = 1; i <= steps; i++) fire('pointermove', { clientX: A.x + ((B.x - A.x) * i) / steps, clientY: A.y + ((B.y - A.y) * i) / steps });
    fire('pointerup', { clientX: B.x, clientY: B.y });
  };
  const key = (k, o = {}) => fire('keydown', { key: k, ...o });
  const settle = () => { for (let i = 0; i < 4; i++) api.tick?.(performance.now() + 5000 * (i + 1), 1); };
  const press = (id) => { assert.ok(els.has(id) || html.includes(`id="${id}"`), 'no button ' + id); ctx.controls; (els.get(id) ?? (els.set(id, new El(id, html)), els.get(id))).click(); };
  const el = (id) => els.get(id) ?? (els.set(id, new El(id, html)), els.get(id));
  return { api, ctx, group, els, el, html: () => html, tap, drag, key, tg, settle, vibes, fire, screen, press, save: () => structuredClone(api.save()) };
}

let failures = 0;
export async function check(name, fn) {
  try {
    await fn();
    console.log('PASS', name);
  } catch (e) {
    failures++;
    console.log('FAIL', name, String(e.stack || e).slice(0, 900));
  }
}
export function done() {
  if (failures) {
    console.log(failures + ' failed');
    process.exit(1);
  }
}
export const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (±${tol})`);
// The shared catalogue checks every migrated tool must pass.
export function catalogued(id, name, section, kind) {
  const e = catalog.find((c) => c.id === id);
  assert.ok(e, id + ' catalogued');
  assert.equal(e.name, name);
  assert.equal(e.section, section);
  if (kind) assert.equal(anchorOf({ ...e, api: { zero: () => new V3() } })?.kind, kind, id + ' anchor');
  return e;
}
export { assert, V3 };
