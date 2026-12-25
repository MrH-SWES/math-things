// The shared showroom. Constants, lighting and navigation from Volume Space.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createArchitecture } from './architecture.js';
import { createPace } from './pace.js';
import { createMoves } from './moves.js';

const V3 = THREE.Vector3;
const normalReach = 1800;
export const floor = -0.14;
// Standing in the room: looking down gently enough to see where the floor meets the wall
// (Will, Dec 22). It was 36 degrees, which showed almost nothing but floor.
export const STANDING = (24 * Math.PI) / 180;
export const home = new V3(-0.5 * Math.cos(STANDING), -0.866 * Math.cos(STANDING), Math.sin(STANDING)).normalize();

// The room's own camera, moved by the hands in moves.js. Three rules hold in the room and in Focus alike:
//   slide   the floor that was under the finger stays under it
//   look    you turn and tilt about the tool under your hand, or else the one nearest to it, so it never swings away
//   hold    what is between the fingers (or under the pointer) stays there while it grows and turns
const ray = new THREE.Raycaster(),
  ndc = new THREE.Vector2(),
  plane = new THREE.Plane(),
  up = new V3(0, 0, 1),
  eyeV = new V3(),
  dirV = new V3(),
  from = new V3(),
  to = new V3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = THREE.MathUtils.clamp;
const LOWEST = 0.02, // radians above the floor: as flat as the Garden itself may look, square at a board in Focus
  LOW = 0.07, // as flat as hands can tilt the room. Lower, the floor is a line and there is nothing to steer by
  HIGHEST = Math.PI / 2 - 0.001; // straight down
const CALM = 5; // near the horizon a pixel spans a lot of floor. One pixel never slides more than this many times what it would facing the floor.
const GLIDE = 130; // ms: how a flick of the floor eases out

class RoomControls extends THREE.EventDispatcher {
  constructor(camera, canvas) {
    super();
    this.object = camera;
    this.domElement = canvas;
    this.target = new V3();
    this.enabled = true;
    this.minDistance = 1.5;
    this.maxDistance = normalReach;
    this.flight = null; // a move the Garden makes itself: frame()
    this.glide = null;
    this.surface = null; // (x, y) → the point of a tool under that spot on the screen, or null (garden.js)
    this.subject = null; // (x, y) → what to turn about for a hand at that spot, or null for the middle of the view (garden.js)
    this.facing = false; // looking square at one tool: a slide follows the tool, not the floor (garden.js, Focus)
    this.seen = { position: new V3(Infinity), target: new V3() };
    this.moves = createMoves(
      {
        start: (...a) => this._start(...a),
        slide: (...a) => this._slide(...a),
        look: (...a) => this._look(...a),
        hold: (...a) => this._hold(...a),
        end: (...a) => this._end(...a),
      },
      { calm: () => matchMedia('(prefers-reduced-motion:reduce)').matches },
    );
    const on = (types, fn, options) => types.split(' ').forEach((type) => canvas.addEventListener(type, fn, options));
    on('pointerdown', (e) => this.take(e));
    on('pointermove', (e) => this.moves.move(e));
    on('pointerup pointercancel lostpointercapture', (e) => this.moves.up(e));
    on('contextmenu', (e) => e.preventDefault());
    on('wheel', (e) => this.wheel(e), { passive: false });
    on('gesturestart gesturechange gestureend', (e) => {
      e.preventDefault();
      if (this.enabled) this.moves.gesture(e);
    });
    this.update(); // look at the target from the start: the Garden measures its opening view through this camera
  }
  // A finger or the mouse is the view's from now on.
  take(e) {
    if (!this.enabled) return;
    try {
      this.domElement.setPointerCapture(e.pointerId);
    } catch {}
    this.moves.down(e);
  }
  wheel(e) {
    e.preventDefault(); // or a touchpad pinch would zoom the whole page
    if (this.enabled) this.moves.wheel(e);
  }
  // Stand still: no flight, no glide, and nothing left over from a swipe.
  settle() {
    this.flight = this.glide = null;
    this.moves.hush();
  }
  getDistance() {
    return this.object.position.distanceTo(this.target);
  }

  // ── Where a spot on the screen is in the room ──
  _aim(x, y) {
    const r = this.domElement.getBoundingClientRect();
    ndc.set(((x - r.left) / (r.width || 1)) * 2 - 1, -((y - r.top) / (r.height || 1)) * 2 + 1);
    this.object.updateMatrixWorld();
    ray.setFromCamera(ndc, this.object);
    return ray.ray;
  }
  _level(x, y, z, out) {
    return this._aim(x, y).intersectPlane(plane.set(up, -z), out);
  }
  _facing(x, y, through, out) {
    this.object.getWorldDirection(dirV);
    return this._aim(x, y).intersectPlane(plane.setFromNormalAndCoplanarPoint(dirV, through), out);
  }
  // The floor point under a spot, or null near and above the horizon.
  floorAt(x, y, out = new V3()) {
    const p = this._level(x, y, floor, out);
    return p && p.distanceTo(this.object.position) <= Math.max(this.getDistance() * 8, 40) ? p : null;
  }

  // ── The moves ──
  _start(kind, x, y) {
    this.flight = this.glide = null;
    this.dispatchEvent({ type: 'start' });
    this._reach();
    this.about = (kind === 'look' && this.subject?.(x, y)) || this.target.clone();
    this.last = { x, y };
    this.trail = [[performance.now(), this.target.clone()]];
    if (kind === 'hold') this._grip(x, y);
  }
  // How far off is what we look at? Slide `target` along the line of sight to whatever is in the middle
  // of the view. Nothing moves on the screen.
  _reach() {
    const { position } = this.object,
      r = this.domElement.getBoundingClientRect(),
      x = r.left + r.width / 2,
      y = r.top + r.height / 2;
    const d = this.getDistance();
    const p = this.surface?.(x, y) ?? this._level(x, y, floor, to);
    const away = p ? p.distanceTo(position) : Infinity;
    if (away > d * 0.15 && away < d * 1.6 && away >= this.minDistance) this.target.sub(position).multiplyScalar(away / d).add(position);
    this._ground();
  }
  // Never look at a point under the floor, or stand on it with your chin.
  _ground() {
    const { position } = this.object,
      low = floor + 0.25 - position.z;
    if (low > 0) {
      position.z += low;
      this.target.z += low;
    }
    if (this.target.z < floor) this.target.lerp(position, (floor - this.target.z) / (position.z - this.target.z));
  }
  // How far down the screen to read a spot that is too near the horizon.
  _drop(x, y) {
    const { position } = this.object,
      steep = Math.sqrt(Math.max(1e-6, position.z - floor) / (CALM * this.getDistance()));
    const ok = (dy) => -this._aim(x, y + dy).direction.z >= steep;
    if (ok(0)) return 0;
    let lo = 0,
      hi = this.domElement.clientHeight * 2;
    if (!ok(hi)) return null;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (ok(mid)) hi = mid;
      else lo = mid;
    }
    return hi;
  }
  _slide(x, y) {
    const { last } = this;
    this.last = { x, y };
    let a, b;
    const el = Math.asin(clamp((this.object.position.z - this.target.z) / this.getDistance(), -1, 1));
    if (this.facing && el < 0.45) {
      a = this._facing(last.x, last.y, this.target, from);
      b = this._facing(x, y, this.target, to);
    } else {
      const d0 = this._drop(last.x, last.y),
        d1 = this._drop(x, y);
      if (d0 === null || d1 === null) return;
      const drop = Math.max(d0, d1);
      a = this._level(last.x, last.y + drop, floor, from);
      b = this._level(x, y + drop, floor, to);
    }
    if (!a || !b) return;
    this._shift(a.sub(b));
    const now = performance.now(),
      { trail } = this;
    trail.push([now, this.target.clone()]);
    while (trail.length > 2 && now - trail[0][0] > 100) trail.shift();
  }
  _shift(by) {
    this.object.position.add(by);
    this.target.add(by);
    this._ground();
    this.update();
  }
  // The camera goes round `about` as one piece, so that point stays exactly where it is on the screen.
  _look(right, down) {
    const { position } = this.object,
      { target, about } = this;
    eyeV.copy(position).sub(target);
    const el = Math.asin(clamp(eyeV.z / eyeV.length(), -1, 1)),
      yaw = Math.atan2(eyeV.x, -eyeV.y);
    let tilt = clamp(el + down, Math.min(this.facing ? LOWEST : LOW, el), HIGHEST) - el;
    // Going round something far off to one side, the eye could dip under the floor before the view is flat.
    const far = position.distanceTo(about);
    if (far > 1e-6) {
      const lowest = Math.asin(clamp((floor + 0.3 - about.z) / far, -1, 1)) - Math.asin(clamp((position.z - about.z) / far, -1, 1));
      tilt = Math.max(tilt, Math.min(0, lowest));
    }
    dirV.set(Math.cos(yaw), Math.sin(yaw), 0); // the camera's right
    for (const p of [position, target]) p.sub(about).applyAxisAngle(dirV, -tilt).applyAxisAngle(up, -right).add(about);
    this._ground();
    this.update();
  }
  _place(yaw, el, d) {
    this.object.position.set(Math.sin(yaw) * Math.cos(el), -Math.cos(yaw) * Math.cos(el), Math.sin(el)).multiplyScalar(d).add(this.target);
  }
  // Take hold of what is under a spot: a tool, the floor, or far off just the air in that direction.
  _grip(x, y) {
    const { position } = this.object,
      reach = this.getDistance() * 1.6;
    const tool = this.surface?.(x, y);
    const p = tool ?? this._level(x, y, floor, new V3());
    const near = p && p.distanceTo(position) <= reach;
    this.grip = near ? p.clone() : this._aim(x, y).at(reach, new V3());
    this.level = near && !tool; // the floor slides level; a tool, up and down too
  }
  _hold(grow, twist, x, y) {
    const { position } = this.object,
      { grip, target } = this;
    if (grow !== 1) {
      const d = this.getDistance(),
        a = grip.distanceTo(position);
      const most = Math.max(1, Math.min(d / this.minDistance, a / (this.minDistance * 0.5))),
        least = Math.min(1, d / this.maxDistance);
      const s = clamp(grow, least, most);
      position.sub(grip).divideScalar(s).add(grip);
      target.sub(grip).divideScalar(s).add(grip);
      this._ground();
    }
    if (twist) {
      position.sub(grip).applyAxisAngle(up, twist).add(grip);
      target.sub(grip).applyAxisAngle(up, twist).add(grip);
    }
    if (x !== this.last.x || y !== this.last.y) {
      this.last = { x, y };
      this.object.lookAt(target);
      const p = this.level ? this._level(x, y, grip.z, to) : this._facing(x, y, grip, to);
      if (p && p.distanceTo(position) < this.getDistance() * 4) return this._shift(from.copy(grip).sub(p));
    }
    this.update();
  }
  // A quick flick keeps the floor gliding for a moment, as on a map. Turning, tilting and zooming stop dead.
  _end(kind, released) {
    const { trail } = this;
    this.trail = null;
    this.dispatchEvent({ type: 'end' });
    if (kind !== 'slide' || !released || !trail || trail.length < 2) return;
    const now = performance.now(),
      [t1, p1] = trail.at(-1),
      [t0, p0] = trail[0];
    if (now - t1 > 60 || t1 - t0 < 16) return;
    const glide = p1.clone().sub(p0).multiplyScalar(140 / (t1 - t0)),
      d = this.getDistance();
    if (glide.length() < d * 0.02) return;
    this.glide = { left: glide.clampLength(0, d * 0.6), t: now };
  }

  // Explicit camera commands only. Keep a positive radius through a turn
  // even when the user asks to return from the back of an instrument.
  frame(target, heading, elevation, distance, immediate) {
    this.settle();
    const eye = this.object.position.clone().sub(this.target);
    const yaw = Math.atan2(eye.x, -eye.y);
    const turn = Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw));
    const pitch = Math.atan2(eye.z, Math.hypot(eye.x, eye.y));
    this.flight = {
      from: this.target.clone(),
      target,
      yaw,
      turn,
      pitch,
      elevation,
      radius: eye.length(),
      distance,
      start: performance.now(),
      ms: immediate ? 0 : 460,
    };
  }

  advance(now) {
    this.moves.tick(now);
    const f = this.flight;
    if (f) {
      const p = f.ms ? THREE.MathUtils.clamp((now - f.start) / f.ms, 0, 1) : 1;
      const t = p * p * (3 - 2 * p);
      const yaw = f.yaw + f.turn * t;
      const angle = THREE.MathUtils.lerp(f.pitch, f.elevation, t);
      const radius = f.radius * (f.distance / f.radius) ** t;
      // On a long dolly, travel toward the new floor target in proportion
      // to the change in radius. Otherwise the target races out of sight
      // while the camera is still close to the original point.
      const travel = Math.abs(f.distance - f.radius) > 1e-6 ? (radius - f.radius) / (f.distance - f.radius) : t;
      this.target.lerpVectors(f.from, f.target, p === 1 ? 1 : travel);
      this.object.position
        .set(Math.sin(yaw) * Math.cos(angle), -Math.cos(yaw) * Math.cos(angle), Math.sin(angle))
        .multiplyScalar(radius)
        .add(this.target);
      if (p === 1) this.flight = null;
      this.update();
      return true;
    }
    const { glide } = this;
    if (glide) {
      const k = 1 - Math.exp(-clamp(now - glide.t, 0, 50) / GLIDE);
      glide.t = now;
      const by = glide.left.clone().multiplyScalar(k);
      glide.left.sub(by);
      if (glide.left.length() < this.getDistance() * 1e-4) this.glide = null;
      this._shift(by);
    }
    // Don't touch a camera nobody is moving: its pose stays the same to the last bit.
    const moved = this.moved;
    this.moved = false;
    return moved;
  }

  // Keep the camera within its limits and looking at its target, and say so if that changed the view.
  update() {
    const { position } = this.object,
      { target, seen } = this;
    eyeV.copy(position).sub(target);
    const d = eyeV.length() || 1,
      el = Math.asin(clamp(eyeV.z / d, -1, 1)),
      r = clamp(d, this.minDistance, this.maxDistance),
      e = clamp(el, LOWEST, HIGHEST);
    if (Math.abs(r - d) > d * 1e-9 || Math.abs(e - el) > 1e-9) this._place(Math.atan2(eyeV.x, -eyeV.y), e, r);
    this.object.lookAt(target);
    this.object.updateMatrixWorld();
    if (seen.position.equals(position) && seen.target.equals(target)) return false;
    seen.position.copy(position);
    seen.target.copy(target);
    this.moved = true;
    this.dispatchEvent({ type: 'change' });
    return true;
  }
}

export function createRoom(canvas) {
  THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Shadows fall where the pieces are. Moving the camera doesn't move them.
  renderer.shadowMap.autoUpdate = false;
  renderer.clippingPlanes = [new THREE.Plane(new V3(0, 0, 1), -floor + 0.001)];
  const scene = new THREE.Scene();
  let studioLight;
  function lightStudio() {
    studioLight?.dispose();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const studio = new RoomEnvironment();
    studioLight = pmrem.fromScene(studio, 0.04);
    scene.environment = studioLight.texture;
    pmrem.dispose();
    studio.dispose();
  }
  lightStudio();
  scene.environmentIntensity = 0.36;
  scene.environmentRotation.set(Math.PI / 2, 0, 0);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd6cfc4, 0.38);
  const sun = new THREE.DirectionalLight(0xfff8ee, 0.9);
  const sunDir = new V3(-0.55, -0.42, 1.25).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  // The sun's shadow: a shadow-only sheet over the stone floor, just large enough to
  // catch every shadow. It is read pixel by pixel, so it covers no bare floor.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShadowMaterial({ color: 0x2b2116, opacity: 0.16 }),
  );
  ground.name = 'Shadows';
  ground.position.z = floor;
  ground.receiveShadow = true;
  scene.add(hemi, sun, sun.target, ground);
  // The room itself: world-fixed floor, luminous courts and contact shadows.
  const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)');
  const architecture = createArchitecture({ renderer, scene, floor, hemi, sun, sunDir, reduced: reducedMotion });
  architecture.onFinish((name, f) => {
    ground.material.opacity = f.shadow;
    document.documentElement.dataset.finish = name;
  });
  architecture.setFinish(architecture.finish);
  let settling = false;
  const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 6000);
  camera.position.copy(home).multiplyScalar(Math.max(59, (camera.aspect < 1.14 ? 68 : 119) / camera.aspect));
  const controls = new RoomControls(camera, canvas);
  const display = () => ({ width: innerWidth, height: innerHeight, density: devicePixelRatio || 1, memory: navigator.deviceMemory });
  const pace = createPace(display());
  renderer.setPixelRatio(pace.still);
  function resize() {
    pace.resize(display());
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  resize();
  // Projection must be current before a tool clips its print to the
  // frustum, including the first frame after a reduced-motion jump.
  function updateProjection() {
    const d = camera.position.distanceTo(controls.target);
    // Rounding grows with distance. Past the trillion cube a fixed hair's breadth would let
    // the clip bite into whatever lies on the floor. The floor hides anything below it.
    renderer.clippingPlanes[0].constant = -floor + Math.max(0.001, d * 1e-5);
    camera.near = Math.max(0.01, Math.min(d / 300, 2), d / 3000);
    camera.far = Math.max(300, d * 30);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  // `moving`: part of a run of frames, drawn at whatever sharpness keeps up.
  // `changed`: something in the room moved or changed, not only the camera.
  let loose = true; // the last picture was a moving one, or its shadows are waiting
  function render(box, reach, parts = [], { moving = false, changed = true } = {}) {
    const ratio = moving ? pace.moving : pace.still;
    if (!renderer.xr.isPresenting && Math.abs(renderer.getPixelRatio() - ratio) > 0.001) renderer.setPixelRatio(ratio);
    const d = camera.position.distanceTo(controls.target);
    const { radius, center } = box.getBoundingSphere(new THREE.Sphere());
    const r = Math.max(1, radius + 1);
    // High powers can span thousands of cells. Extend the wheel/pinch
    // range without fitting the view, even when the last large tool leaves.
    controls.maxDistance = Math.max(normalReach, reach, d, (4 * r) / Math.min(1, camera.aspect));
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(sunDir, r * 2);
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: r * 4 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = THREE.MathUtils.clamp((0.012 * r) / 12, 0.008, 0.15);
    sun.target.updateMatrixWorld();
    // Where the sun's square beam meets the floor.
    ground.visible = !box.isEmpty();
    ground.position.copy(center).addScaledVector(sunDir, (floor - center.z) / sunDir.z);
    // A hair above the stone and under the dock plates (docks.js), whatever the distance.
    ground.position.z = floor + Math.max(0.0015, d * 6e-5);
    ground.scale.set((2.9 * r) / sunDir.z, (2.9 * r) / sunDir.z, 1);
    settling = architecture.update({ camera, target: controls.target, box, parts: withDocks(parts) });
    architecture.renderContact(architecture.contactRegion(box, controls.target, d), changed);
    if (changed) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    loose = moving || !changed;
  }
  // Visible dock pads count as furniture: a court stays clear of them too.
  function withDocks(parts) {
    const pads = scene.getObjectByName('Docks');
    if (!pads?.visible) return parts;
    const all = parts.slice();
    for (const pad of pads.children) {
      const seam = pad.children[0];
      if (!seam) continue;
      if (!seam.geometry.boundingBox) seam.geometry.computeBoundingBox();
      pad.updateMatrixWorld(true);
      all.push([seam.geometry.boundingBox, seam.matrixWorld]);
    }
    return all;
  }
  // Let the driver build shaders in the background, so opening the page or a tool never
  // freezes the browser. If a driver is very slow, carry on and let it finish on first use.
  const soon = (work, ms) => Promise.race([work, new Promise((ok) => setTimeout(ok, ms))]).catch(() => {});
  const ready = (() => {
    // One empty picture first. Three keys its shaders on state that only drawing sets.
    renderer.render(new THREE.Scene(), camera);
    return soon(Promise.all([architecture.compile(), renderer.compileAsync(scene, camera)]), 8000);
  })();
  // The sun and the studio stand behind whoever faces `heading`, so a tool in the far dock shows
  // the same colours as one in the near dock: ones are red all the way around the ring. Only for
  // moves the Garden makes itself (a dock turned to, Focus). Following every frame of a drag would
  // redraw every shadow every frame.
  const homeHeading = Math.atan2(home.x, -home.y),
    homeSun = sunDir.clone();
  let lit = 0;
  function faceLight(heading) {
    const turn = wrap(heading - homeHeading);
    if (!Number.isFinite(turn) || Math.abs(wrap(turn - lit)) < 0.02) return false;
    lit = turn;
    sunDir.copy(homeSun).applyAxisAngle(new V3(0, 0, 1), turn);
    scene.environmentRotation.set(Math.PI / 2, 0, turn);
    architecture.turnLight();
    return true;
  }
  const warm = (object) => soon(renderer.compileAsync(object, camera, scene), 4000);
  canvas.addEventListener('webglcontextrestored', () => {
    lightStudio();
    architecture.restore();
  });
  return {
    renderer,
    pace,
    ready,
    warm,
    // A run of moving frames has ended and owes one sharp picture with fresh shadows.
    loose: () => loose,
    camera,
    controls,
    scene,
    render,
    resize,
    updateProjection,
    architecture,
    settling: () => settling,
    faceLight,
    // The heading the light is behind now.
    get lit() {
      return lit + homeHeading;
    },
    aniso: renderer.capabilities.getMaxAnisotropy(),
  };
}
