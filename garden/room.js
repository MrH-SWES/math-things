// The shared showroom. Constants, lighting and navigation from Volume Space.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createArchitecture } from './architecture.js';
import { createPace } from './pace.js';

const V3 = THREE.Vector3;
const normalReach = 1800;
export const floor = -0.14;
// Standing in the room: looking down gently enough to see where the floor meets the wall
// (Will, Dec 22). It was 36 degrees, which showed almost nothing but floor.
export const STANDING = (24 * Math.PI) / 180;
export const home = new V3(-0.5 * Math.cos(STANDING), -0.866 * Math.cos(STANDING), Math.sin(STANDING)).normalize();

// Maps-style navigation for a classroom touchscreen.
//   One finger (or the left mouse button) on bare floor grabs the floor: the
//   spot under the finger stays under the finger, and a flick glides.
//   Two fingers: the floor between them stays put while a pinch zooms and a
//   twist turns the room. Two fingers sliding up or down together tilt.
//   Right mouse button (or Shift/Ctrl + left) orbits; the wheel zooms.
const ray = new THREE.Raycaster(),
  ndc = new THREE.Vector2(),
  ground = new THREE.Plane(new V3(0, 0, 1), -floor),
  hitV = new V3(),
  stepV = new V3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

class RoomControls extends OrbitControls {
  settle() {
    this.flight = null;
    this._sphericalDelta.set(0, 0, 0);
    this._panOffset.set(0, 0, 0);
    this._scale = 1;
  }

  // The floor point under a screen position, or null near and above the
  // horizon, where one pixel spans so much floor that a grab would fling.
  floorAt(x, y, out = new V3()) {
    const r = this.domElement.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    this.object.updateMatrixWorld();
    ray.setFromCamera(ndc, this.object);
    const p = ray.ray.intersectPlane(ground, out);
    if (!p) return null;
    const d = this.object.position.distanceTo(this.target);
    return p.distanceTo(this.object.position) > Math.max(d * 8, 40) ? null : p;
  }

  // Slide the room so that the floor point `grab` sits under (x, y).
  _follow(grab, x, y) {
    const p = this.floorAt(x, y, hitV);
    if (!p) return false;
    stepV.subVectors(grab, p).setZ(0);
    this.target.add(stepV);
    this.object.position.add(stepV);
    this.object.updateMatrixWorld();
    return true;
  }

  _grabStart(x, y) {
    this.settle();
    this.grab = this.floorAt(x, y);
    this.trail = [[performance.now(), this.target.clone()]];
    this._panStart.set(x, y);
  }

  _grabMove(x, y) {
    if (!this.grab) {
      // Started above the horizon: take hold as soon as the finger meets floor.
      this.grab = this.floorAt(x, y);
      this._panStart.set(x, y);
      return;
    }
    if (!this._follow(this.grab, x, y)) return;
    const now = performance.now();
    this.trail.push([now, this.target.clone()]);
    while (this.trail.length > 2 && now - this.trail[0][0] > 100) this.trail.shift();
    this._panStart.set(x, y);
  }

  // A quick release keeps the floor gliding briefly, as on a map.
  _fling() {
    const trail = this.trail;
    this.trail = null;
    if (!trail || trail.length < 2) return;
    const now = performance.now();
    const [t1, p1] = trail[trail.length - 1];
    const [t0, p0] = trail[0];
    if (now - t1 > 60 || t1 - t0 < 16) return;
    const glide = p1.clone().sub(p0).multiplyScalar(140 / (t1 - t0));
    const d = this.object.position.distanceTo(this.target);
    if (glide.length() < d * 0.02) return;
    glide.clampLength(0, d * 0.6);
    this._panOffset.copy(glide);
  }

  _removePointer(event) {
    if (this._pointers.length === 1 && (this.state === 4 /* TOUCH_PAN */ || this.state === 2) /* PAN */) {
      if (event.type === 'pointerup') this._fling();
    }
    this.grab = null;
    super._removePointer(event);
  }

  _handleMouseDownPan(event) {
    this._grabStart(event.clientX, event.clientY);
  }

  _handleMouseMovePan(event) {
    this._grabMove(event.clientX, event.clientY);
    this.update();
  }

  _handleTouchStartPan(event) {
    if (this._pointers.length === 1) this._grabStart(event.pageX, event.pageY);
    else super._handleTouchStartPan(event);
  }

  _handleTouchMovePan(event) {
    if (this._pointers.length === 1) this._grabMove(event.pageX, event.pageY);
    else super._handleTouchMovePan(event);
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
    // OrbitControls also updates on input. Don't convert a stationary camera
    // back and forth through spherical coordinates on every rendered frame.
    const { theta, phi } = this._sphericalDelta;
    if (Math.abs(theta) + Math.abs(phi) < 1e-10 && this._panOffset.lengthSq() < 1e-18) return false;
    return this.update();
  }

  update(deltaTime) {
    if (this._pointers.length !== 2) return super.update(deltaTime);
    // Follow the pair directly and zoom about the target; the pair's own
    // floor anchor then slides the room back under the fingers.
    const damping = this.enableDamping,
      cursor = this.zoomToCursor;
    this.enableDamping = false;
    this.zoomToCursor = false;
    try {
      return super.update(deltaTime);
    } finally {
      this.enableDamping = damping;
      this.zoomToCursor = cursor;
    }
  }

  _handleTouchStartDollyPan(event) {
    this.settle();
    super._handleTouchStartDollyPan(event);
    const [a, b] = this._pointers.map((id) => this._pointerPositions[id]);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const spread = Math.max(1, a.distanceTo(b));
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    this.pair = {
      samples: new Set(),
      mode: null,
      mid0: mid.clone(),
      lastMid: mid,
      a0: a.clone(),
      b0: b.clone(),
      spread0: spread,
      spread,
      angle0: angle,
      zoom: false,
      twist: false,
      grab: this.floorAt(mid.x, mid.y),
    };
    const A = this.floorAt(a.x, a.y),
      B = this.floorAt(b.x, b.y);
    this.pair.phi0 = A && B ? Math.atan2(B.y - A.y, B.x - A.x) : undefined;
  }

  _handleTouchMoveDollyPan(event) {
    const [a, b] = this._pointers.map((id) => this._pointerPositions[id]);
    const pair = this.pair;
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const spread = Math.max(1, a.distanceTo(b));
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    // A browser reports the two fingers one at a time. Act only on complete
    // pairs: a half-updated pair looks like a pinch and a twist.
    pair.since ??= event.timeStamp;
    pair.samples.add(event.pointerId);
    if (pair.samples.size < 2 && event.timeStamp - pair.since < 48) return;
    pair.samples.clear();
    pair.since = null;
    if (!pair.mode) {
      const dx = mid.x - pair.mid0.x,
        dy = mid.y - pair.mid0.y;
      const travel = Math.hypot(dx, dy);
      const stretch = Math.abs(spread - pair.spread0);
      const arc = Math.abs(wrap(angle - pair.angle0)) * spread * 0.5;
      if (Math.max(travel, stretch, arc) < 10) return;
      // Both fingers moving up or down together, without much spread or
      // twist: tilt the view, as on a map.
      const ay = a.y - pair.a0.y,
        by = b.y - pair.b0.y;
      const together = ay * by > 0 && Math.min(Math.abs(ay), Math.abs(by)) > 0.5 * Math.max(Math.abs(ay), Math.abs(by));
      if (together && Math.abs(dy) > 2.2 * Math.abs(dx) && travel > 1.6 * Math.max(stretch, arc)) pair.mode = 'tilt';
      else {
        pair.mode = 'free';
        pair.zoom = stretch > Math.max(travel, arc) * 0.8;
        pair.twist = arc > Math.max(travel, stretch) * 1.2;
      }
      // Changes start from here, so nothing jumps when the gesture locks in.
      pair.spread = pair.zoom ? pair.spread0 : spread;
      if (pair.twist) pair.phi = pair.phi0;
      pair.lastMid = pair.mode === 'tilt' ? pair.mid0.clone() : mid.clone();
    }
    if (pair.mode === 'tilt') {
      const dy = mid.y - pair.lastMid.y;
      this._rotateUp(((2 * Math.PI * dy) / this.domElement.clientHeight) * this.rotateSpeed);
      pair.lastMid.copy(mid);
      return;
    }
    // Zoom and twist each wait for a clear intent, so a two-finger slide
    // stays a slide. Once engaged they follow the fingers exactly.
    if (!pair.zoom && Math.abs(Math.log(spread / pair.spread0)) > 0.12) {
      pair.zoom = true;
      pair.spread = spread;
    }
    if (!pair.twist && Math.abs(wrap(angle - pair.angle0)) > 0.22) pair.twist = true;
    if (pair.zoom && a.distanceTo(b) >= 2) {
      this._dollyOut(spread / pair.spread);
      pair.spread = spread;
    }
    this.update();
    if (pair.twist) {
      // Turn by the floor's own angle between the fingers, so the floor
      // under each finger follows it even on a steep, foreshortened view.
      const A = this.floorAt(a.x, a.y, new V3()),
        B = this.floorAt(b.x, b.y, new V3());
      if (A && B && A.distanceTo(B) > 1e-6) {
        const phi = Math.atan2(B.y - A.y, B.x - A.x);
        if (pair.phi === undefined) pair.phi = phi;
        else {
          const eye = this.object.position.clone().sub(this.target).applyAxisAngle(this.object.up, wrap(pair.phi - phi));
          this.object.position.copy(this.target).add(eye);
          this.object.lookAt(this.target);
          this.object.updateMatrixWorld();
        }
      }
    }
    if (pair.grab) this._follow(pair.grab, mid.x, mid.y);
    else pair.grab = this.floorAt(mid.x, mid.y);
    pair.lastMid.copy(mid);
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
  controls.addEventListener('start', () => controls.settle());
  Object.assign(controls, {
    enableDamping: true,
    dampingFactor: 0.12,
    zoomToCursor: true,
    // Dragging the floor slides the floor: the view pans over the ground plane.
    screenSpacePanning: false,
    rotateSpeed: 0.75,
    zoomSpeed: 1.1,
    minDistance: 1.5,
    maxDistance: normalReach,
    maxPolarAngle: Math.PI / 2 - 0.02,
    // Left drags the floor; right (or Shift/Ctrl + left) orbits.
    mouseButtons: { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE },
    touches: { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN },
  });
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
