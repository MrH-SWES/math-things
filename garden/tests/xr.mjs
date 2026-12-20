// VR checks with no headset and no browser. The real xr.js runs against the
// vendored Three.js, a pretend WebXR runtime and a stub page. It checks scale,
// orientation, that a hand's ray reaches the room's pointer path at the same
// world point it touches, and that walking, turning and the tool grip behave.
//   node garden/tests/xr.mjs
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
  return next(spec, context);
}`),
  { parentURL: import.meta.url, data: { vendor: pathToFileURL(root + 'vendor/').href } },
);
const THREE = await import('three');
const V3 = THREE.Vector3;
THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
const near = (a, b, eps = 1e-6, msg = '') => assert.ok(Math.abs(a - b) < eps, `${msg} ${a} ≠ ${b}`);
const nearV = (a, b, eps = 1e-6, msg = '') => assert.ok(a.distanceTo(b) < eps, `${msg} ${a.toArray()} ≠ ${b.toArray()}`);

// ── a stub page ──
globalThis.innerWidth = 1280;
globalThis.innerHeight = 800;
globalThis.performance ??= { now: () => Date.now() };
const ctx2d = new Proxy({}, { get: (_, k) => (k === 'measureText' ? (s) => ({ width: s.length * 14 }) : () => {}) });
class El {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.dataset = {};
    this.attrs = {};
    this.listeners = {};
    this.style = {};
    this.hidden = false;
    this.width = 300;
    this.height = 150;
  }
  append(...c) {
    this.children.push(...c);
  }
  setAttribute(k, v) {
    this.attrs[k] = v;
  }
  addEventListener(t, f) {
    (this.listeners[t] ??= []).push(f);
  }
  querySelector() {
    return new El('span');
  }
  cloneNode() {
    return new El(this.tagName);
  }
  getContext() {
    return ctx2d;
  }
  setPointerCapture() {
    throw new Error('NotFoundError');
  }
  releasePointerCapture() {}
}
globalThis.document = { createElement: (t) => new El(t), body: new El('body') };

// ── a pretend WebXR runtime ──
let supported;
Object.defineProperty(globalThis, "navigator", { value: { xr: { isSessionSupported: async (m) => m === supported, requestSession: async () => ({}) } }, configurable: true });
class Controller extends THREE.Group {}
const xrListeners = {};
const controllers = [0, 1].map(() => ({ ray: new Controller(), grip: new THREE.Group(), hand: Object.assign(new THREE.Group(), { joints: {} }) }));
const eyesXR = new THREE.ArrayCamera([new THREE.PerspectiveCamera(), new THREE.PerspectiveCamera()]);
let headPose = new THREE.Matrix4(); // in the reference space: metres, Y up
const renderer = {
  domElement: new El('canvas'),
  xr: {
    enabled: false,
    isPresenting: false,
    cameraAutoUpdate: true,
    setReferenceSpaceType() {},
    async setSession() {},
    getSession: () => ({ end() {} }),
    getController: (i) => controllers[i].ray,
    getControllerGrip: (i) => controllers[i].grip,
    getHand: (i) => controllers[i].hand,
    addEventListener: (t, f) => (xrListeners[t] = f),
    updateCamera(user) {
      // The union camera: the user camera's parent times the head pose.
      eyesXR.matrixWorld.multiplyMatrices(user.parent.matrixWorld, headPose);
      eyesXR.matrixWorldInverse.copy(eyesXR.matrixWorld).invert();
    },
    getCamera: () => eyesXR,
  },
  setAnimationLoop(f) {
    this.loop = f;
  },
};

const { createXR, rigQuaternion, toPixel, rollOf, handheld, SCALE, POINTER_FOV } = await import('../xr.js');

// 0. VR and AR are offered on a headset or a computer, not on a phone.
{
  const quest = 'Mozilla/5.0 (X11; Linux x86_64; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/38.0 Chrome/130.0 VR Safari/537.36';
  const oldQuest = 'Mozilla/5.0 (Linux; Android 12; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/33.0 Chrome/126.0 Mobile VR Safari/537.36';
  const pixel = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
  const ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
  const desk = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
  assert.equal(handheld(quest), false, 'Quest Browser is a headset');
  assert.equal(handheld(oldQuest), false, 'older Quest Browser too');
  assert.equal(handheld(pixel), true, 'an Android phone is handheld');
  assert.equal(handheld(ipad, 5), true, 'an iPad is handheld');
  assert.equal(handheld(ipad, 0), false, 'a Mac is not');
  assert.equal(handheld(desk), false, 'a desktop is not');
}
const floor = -0.14;

// 1. The rig: metres to Garden units, Y-up to Z-up.
{
  const q = rigQuaternion(0);
  nearV(new V3(0, 0, -1).applyQuaternion(q), new V3(0, 1, 0), 1e-9, 'headset forward is Garden +Y');
  nearV(new V3(0, 1, 0).applyQuaternion(q), new V3(0, 0, 1), 1e-9, 'headset up is Garden up');
  const turned = rigQuaternion(Math.PI / 2);
  nearV(new V3(0, 0, -1).applyQuaternion(turned), new V3(-1, 0, 0), 1e-9, 'yaw turns about Garden up');
  assert.equal(SCALE, 10, 'one Garden unit is 10 cm');
}

// 2. A press: the virtual camera's middle pixel is the hand's own ray, and a
//    later hand pose maps to a pixel whose ray meets the drag plane at the
//    point the hand points to.
{
  const hand = new THREE.PerspectiveCamera(); // a camera looks down its own -Z, like a hand ray
  hand.position.set(1, -3, 12);
  hand.lookAt(2, 6, floor); // points down at the floor ahead
  hand.updateMatrixWorld(true);
  const cam = new THREE.PerspectiveCamera(POINTER_FOV, innerWidth / innerHeight, 0.01, 6000);
  cam.position.copy(hand.position);
  cam.quaternion.copy(hand.quaternion);
  cam.updateMatrixWorld(true);
  const caster = new THREE.Raycaster();
  caster.setFromCamera({ x: 0, y: 0 }, cam);
  const forward = new V3(0, 0, -1).transformDirection(hand.matrixWorld);
  nearV(caster.ray.direction, forward, 1e-9, 'centre pixel looks down the hand ray');
  const plane = new THREE.Plane(new V3(0, 0, 1), -floor);
  const start = caster.ray.intersectPlane(plane, new V3());
  const depth = start.distanceTo(hand.position);
  // Slide the hand 20 cm right and tip it a little: it now points elsewhere on the floor.
  hand.position.x += 2;
  hand.lookAt(4.5, 5, floor);
  hand.updateMatrixWorld(true);
  const ray = new THREE.Ray(hand.position.clone(), new V3(0, 0, -1).transformDirection(hand.matrixWorld));
  const aimed = ray.intersectPlane(plane, new V3());
  const at = ray.origin.clone().addScaledVector(ray.direction, depth);
  const px = toPixel(at, cam, innerWidth, innerHeight);
  caster.setFromCamera({ x: (px.x * 2) / innerWidth - 1, y: 1 - (px.y * 2) / innerHeight }, cam);
  const seen = caster.ray.intersectPlane(plane, new V3());
  // Exact on the plane through the touched depth; close for a small tip.
  assert.ok(seen.distanceTo(aimed) < 0.25, `drag lands within 2.5 cm of where the hand points (${seen.distanceTo(aimed).toFixed(3)})`);
}

// 3. Twisting the wrist clockwise (as you see it from behind) reads as positive roll.
{
  const o = new THREE.PerspectiveCamera();
  o.lookAt(0, 1, 0); // level, pointing +Y
  o.updateMatrixWorld(true);
  const a = rollOf(o.matrixWorld);
  o.rotateZ(-0.3); // clockwise seen from behind (camera looks down its own -Z)
  o.updateMatrixWorld(true);
  near(rollOf(o.matrixWorld) - a, 0.3, 1e-9, 'roll');
}

// 4. The whole headset path against a pretend room.
{
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 6000);
  camera.position.set(-10, -40, 30);
  const controls = { target: new V3(0, 0, floor), enabled: true, settle() {} };
  camera.lookAt(controls.target);
  const room = { viewer: { xr: null }, architecture: { group: new THREE.Group() }, resize() {} };
  // One tool: a 2 × 1 unit slab whose top face is the drag surface.
  const group = new THREE.Group(),
    toolRoot = new THREE.Group();
  toolRoot.add(group);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 0.4), new THREE.MeshBasicMaterial());
  slab.position.z = 0.2;
  group.add(slab);
  const tool = { id: 'slab', name: 'Slab', out: true, root: toolRoot, group, api: { bounds: () => new THREE.Box3(new V3(-1, -0.5, 0), new V3(1, 0.5, 0.4)) } };
  scene.add(toolRoot);
  const log = [];
  let owner = null,
    active = null;
  // The room's own hit test, through whatever `camera` is at the moment.
  const hit = (e) => {
    const c = new THREE.Raycaster();
    c.setFromCamera({ x: (e.clientX * 2) / innerWidth - 1, y: 1 - (e.clientY * 2) / innerHeight }, camera);
    return c.intersectObject(toolRoot, true).length ? tool : undefined;
  };
  const onTop = (e) => {
    const c = new THREE.Raycaster();
    c.setFromCamera({ x: (e.clientX * 2) / innerWidth - 1, y: 1 - (e.clientY * 2) / innerHeight }, camera);
    return c.ray.intersectPlane(new THREE.Plane(new V3(0, 0, 1), -(floor + 0.4)), new V3());
  };
  const env = {
    renderer,
    room,
    scene,
    camera,
    controls,
    floor,
    catalog: [{ id: 'slab', name: 'Slab' }],
    invalidate() {},
    live: () => [tool],
    active: () => active,
    owner: () => owner,
    hit,
    down: (e) => {
      owner = tool;
      active = tool;
      log.push(['down', e.pointerType, onTop(e)]);
    },
    move: (e) => log.push(['move', e.pointerType, onTop(e)]),
    up: (e) => {
      owner = null;
      log.push(['up', e.type]);
    },
    select: (t) => (active = t),
    release() {},
    turnTo: (t, c, yaw) => (t.root.rotation.z = yaw),
    centreOf: (t) => t.root.position.clone(),
    takePose: () => ({ position: camera.position.clone() }),
    restorePose: (p) => camera.position.copy(p.position),
    closePicker() {},
    summon: async () => {},
    step() {},
    draw() {},
    thumbnail: () => null,
    notice() {},
  };
  toolRoot.position.set(0, 0, floor);
  toolRoot.updateMatrixWorld(true);
  supported = 'immersive-vr';
  const xr = createXR(env);
  assert.equal(renderer.xr.enabled, true);
  assert.equal(renderer.xr.cameraAutoUpdate, false, 'the room computes the eyes itself under the scaled rig');
  renderer.domElement.setPointerCapture(1700); // a virtual pointer may not be captured: no throw

  // Start: you stand 1.6 m back from where the room was looking, facing it.
  headPose = new THREE.Matrix4().makeTranslation(0.2, 1.6, 0.1); // a head 1.6 m up, a little off-centre
  const desk = camera.position.clone();
  xrListeners.sessionstart();
  assert.equal(xr.presenting, true);
  assert.equal(room.viewer.xr?.isCamera, true, 'the headset eyes draw the room');
  assert.equal(controls.enabled, false, 'no orbiting from inside a headset');
  renderer.loop(1000);
  const head = new V3(...xr.inspect().head);
  near(head.z, floor + 16, 1e-6, 'eye height is 1.6 m above the Garden floor');
  const want = new V3(0, 0, floor).sub(new V3(camera.position.x, camera.position.y, floor)).normalize();
  near(Math.hypot(head.x - controls.target.x + want.x * 15, head.y - controls.target.y + want.y * 15), 0, 1e-6, 'look target sits 1.5 m ahead');
  const start = new V3(-want.x * 16, -want.y * 16, 0);
  near(Math.hypot(head.x - start.x, head.y - start.y), 0, 1e-6, 'standing 1.6 m back from the old view target');
  near(camera.position.distanceTo(head), 0, 1e-9, 'the room camera follows the head');
  assert.equal(xr.inspect().shelf, false, 'a room with a tool out does not open the shelf');

  // Point a controller at the slab from 60 cm above it and pull the trigger.
  const c = controllers[1].ray;
  c.dispatchEvent({ type: 'connected', data: { handedness: 'right', gamepad: { axes: [0, 0, 0, 0], buttons: [] } } });
  const rigInverse = xr.rig.matrixWorld.clone().invert();
  function aimFrom(world, at) {
    // Pose the controller in reference space so that, through the rig, it sits at `world` looking at `at`.
    const o = new THREE.PerspectiveCamera();
    o.up.set(0, 0, 1);
    o.position.copy(world);
    o.lookAt(at);
    o.updateMatrixWorld(true);
    const local = rigInverse.clone().multiply(o.matrixWorld);
    local.decompose(c.position, c.quaternion, c.scale);
    c.updateMatrixWorld(true);
  }
  aimFrom(new V3(0.2, -3, floor + 6), new V3(0.3, 0, floor + 0.4));
  renderer.loop(1016);
  c.dispatchEvent({ type: 'selectstart' });
  assert.equal(log[0]?.[0], 'down', 'the press reached the tool');
  assert.equal(log[0][1], 'pen');
  nearV(log[0][2], new V3(0.3, 0, floor + 0.4), 1e-4, 'the press lands where the ray touches');
  // A tiny wobble stays a tap.
  aimFrom(new V3(0.2, -3, floor + 6), new V3(0.31, 0, floor + 0.4));
  renderer.loop(1032);
  assert.equal(log.length, 1, 'a wobble inside the dead zone sends no move');
  // Now drag 40 cm along the slab.
  aimFrom(new V3(0.6, -3, floor + 6), new V3(0.7, 0.1, floor + 0.4));
  renderer.loop(1048);
  aimFrom(new V3(1.0, -3, floor + 6), new V3(-0.7, 0.2, floor + 0.4));
  renderer.loop(1064);
  const moves = log.filter((l) => l[0] === 'move');
  assert.ok(moves.length >= 2, 'the drag sends moves');
  nearV(moves.at(-1)[2], new V3(-0.7, 0.2, floor + 0.4), 0.05, 'the drag follows the hand along the tool');
  c.dispatchEvent({ type: 'selectend' });
  assert.deepEqual(log.at(-1), ['up', 'pointerup']);

  // The grip appears beside the active tool, between it and you.
  renderer.loop(1080);
  const g = xr.inspect().grip;
  assert.ok(g, 'a grip beside the tool you used');
  assert.ok(new V3(g[0], g[1], 0).distanceTo(new V3(head.x, head.y, 0)) < new V3(0, 0, 0).distanceTo(new V3(head.x, head.y, 0)), 'the grip is on your side');
  // Hold the grip and slide it 1 m: the tool comes along, at floor level.
  aimFrom(new V3(head.x, head.y, head.z - 4), new V3(g[0], g[1], floor));
  renderer.loop(1096);
  c.dispatchEvent({ type: 'selectstart' });
  assert.equal(xr.inspect().presses[1], 'move');
  aimFrom(new V3(head.x, head.y, head.z - 4), new V3(g[0] + 10, g[1], floor));
  renderer.loop(1112);
  near(toolRoot.position.x, 10, 0.05, 'the tool slid 1 m with the grip');
  near(toolRoot.position.z, floor, 1e-9, 'and stayed on the floor');
  c.dispatchEvent({ type: 'selectend' });

  // Walk: press on bare floor, hold, release.
  const before = new V3(...xr.inspect().head);
  const spot = new V3(before.x - 20, before.y + 5, floor);
  aimFrom(new V3(before.x, before.y, before.z - 4), spot);
  renderer.loop(1128);
  c.dispatchEvent({ type: 'selectstart' });
  assert.equal(xr.inspect().presses[1], 'walk');
  renderer.loop(1144);
  const t0 = performance.now();
  while (performance.now() - t0 < 160);
  c.dispatchEvent({ type: 'selectend' });
  renderer.loop(1160);
  const after = new V3(...xr.inspect().head);
  near(Math.hypot(after.x - spot.x, after.y - spot.y), 0, 1e-6, 'walked to the spot');
  near(after.z, before.z, 1e-9, 'at the same eye height');

  // Snap turn with the stick keeps your head where it is.
  const pad = { axes: [0, 0, 0.9, 0], buttons: [] };
  c.dispatchEvent({ type: 'disconnected' });
  c.dispatchEvent({ type: 'connected', data: { handedness: 'right', gamepad: pad } });
  const yaw0 = xr.inspect().rig.yaw;
  renderer.loop(1176);
  renderer.loop(1192); // held: still one step
  near(xr.inspect().rig.yaw - yaw0, -Math.PI / 6, 1e-9, 'one 30° snap turn per push');
  renderer.loop(1208);
  nearV(new V3(...xr.inspect().head), after, 1e-6, 'turning on the spot');

  // Zoom: both hands squeeze over bare floor, then spread apart.
  const L = controllers[0].ray;
  L.dispatchEvent({ type: 'connected', data: { handedness: 'left', gamepad: { axes: [0, 0, 0, 0], buttons: [] } } });
  c.dispatchEvent({ type: 'disconnected' });
  c.dispatchEvent({ type: 'connected', data: { handedness: 'right', gamepad: { axes: [0, 0, 0, 0], buttons: [] } } });
  // Hands in your own space (metres, Y up): 30 cm apart at chest height, pointing at the floor.
  const pose = (ctl, x) => {
    ctl.position.set(x, 1.2, -0.3);
    ctl.quaternion.setFromAxisAngle(new V3(1, 0, 0), -1);
    ctl.updateMatrixWorld(true);
  };
  pose(L, -0.15);
  pose(c, 0.15);
  renderer.loop(1220);
  xr.rig.updateMatrixWorld(true);
  const mid0 = xr.rig.localToWorld(new V3(0, 1.2, -0.3));
  L.dispatchEvent({ type: 'squeezestart' });
  c.dispatchEvent({ type: 'squeezestart' });
  pose(L, -0.3);
  pose(c, 0.3); // hands twice as far apart
  renderer.loop(1236);
  near(xr.inspect().zoom, 0.5, 1e-9, 'spreading your hands twice as far makes everything twice as big');
  near(xr.rig.position.z, floor, 1e-9, 'feet stay on the floor');
  const mid1 = xr.rig.localToWorld(new V3(0, 1.2, -0.3));
  near(Math.hypot(mid1.x - mid0.x, mid1.y - mid0.y), 0, 1e-6, 'the spot between your hands stays put');
  renderer.loop(1244); // the head reading catches up on the next frame
  near(new V3(...xr.inspect().head).z - floor, 8, 1e-6, 'eye height halves with you');
  pose(L, -0.155);
  pose(c, 0.155); // almost back: true size pulls you in
  renderer.loop(1252);
  assert.equal(xr.inspect().zoom, 1, 'true size is magnetic');
  pose(L, -0.06);
  pose(c, 0.06);
  renderer.loop(1268);
  near(xr.inspect().zoom, 2.5, 1e-9, 'closing your hands shrinks the room');
  L.dispatchEvent({ type: 'squeezeend' });
  pose(L, -0.3);
  pose(c, 0.3);
  renderer.loop(1284);
  near(xr.inspect().zoom, 2.5, 1e-9, 'letting go with one hand ends the zoom');
  c.dispatchEvent({ type: 'squeezeend' });
  assert.deepEqual(xr.inspect().presses, [null, null]);
  // True size from the shelf eases back smoothly, landing exactly.
  xr.zoomTo(1);
  const t1 = performance.now();
  renderer.loop(t1 + 200);
  const midway = xr.inspect().zoom;
  assert.ok(midway > 1 && midway < 2.5, `eases, no jump (${midway})`);
  renderer.loop(t1 + 500);
  assert.equal(xr.inspect().zoom, 1, 'lands on true size exactly');
  assert.equal(xr.rig.scale.x, 10, 'one Garden unit is 10 cm again');

  // Leaving puts the desktop view back exactly.
  xrListeners.sessionend();
  assert.equal(xr.presenting, false);
  assert.equal(controls.enabled, true);
  assert.equal(room.viewer.xr, null);
  near(camera.fov, 35, 1e-9, 'the desktop lens is back');
  nearV(camera.position, desk, 1e-9, 'the desktop view is back');

  // A start that fails partway leaves the room exactly as it was.
  camera.position.set(3, -50, 40);
  const desk2 = camera.position.clone();
  const lensNear = camera.near;
  const goodUpdate = renderer.xr.updateCamera;
  room.architecture.group.visible = true;
  env.docks = { on: true, inspect: () => { throw new Error('boom'); } };
  xrListeners.sessionstart();
  assert.equal(xr.presenting, false, 'a failed start does not leave the room presenting');
  nearV(camera.position, desk2, 1e-9, 'and the view is untouched');
  near(camera.near, lensNear, 1e-12, 'with its own lens');
  assert.equal(room.viewer.xr, null);
  assert.equal(controls.enabled, true);
  renderer.xr.updateCamera = goodUpdate;
}
console.log('xr: all checks pass');
