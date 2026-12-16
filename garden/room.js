// The shared showroom. Constants, lighting and navigation from Volume Space.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createArchitecture } from './architecture.js';

const V3 = THREE.Vector3;
const normalReach = 1800;
export const floor = -0.14;
export const home = new V3(-0.4045, -0.7006, 0.5878).normalize();

// The pinned OrbitControls normally applies dolly *and* rotation to each
// pointermove. A browser delivers the two fingers one at a time. Decide once
// from the pair, then call only the relevant handler for this gesture.
class RoomControls extends OrbitControls {
  settle() {
    this.flight = null;
    this._sphericalDelta.set(0, 0, 0);
    this._panOffset.set(0, 0, 0);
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
    // Follow the pair directly. A residual turn after lifting the fingers
    // would change the heading of the next pinch on a slow device.
    const damping = this.enableDamping;
    this.enableDamping = false;
    try {
      return super.update(deltaTime);
    } finally {
      this.enableDamping = damping;
    }
  }

  _handleTouchStartDollyRotate(event) {
    this.settle();
    super._handleTouchStartDollyRotate(event);
    this.pair = { samples: new Set(), mode: null, anchor: this._rotateStart.clone() };
  }

  _updateZoomParameters(x, y) {
    // A pair's two pointermove events arrive separately. Using the half-
    // updated midpoint would nudge a stationary mark sideways on every pinch.
    const a = this._pointers.length === 2 && this.pair?.mode === 'pinch' && this.pair.anchor;
    super._updateZoomParameters(a ? a.x : x, a ? a.y : y);
  }

  _handleTouchMoveDollyRotate(event) {
    const [a, b] = this._pointers.map((id) => this._pointerPositions[id]);
    const pair = this.pair;
    if (!pair.mode) {
      // Use complete pairs until we cross the threshold, even after a slow
      // start. If only one finger keeps moving, allow an anchored pinch.
      pair.since ??= event.timeStamp;
      pair.samples.add(event.pointerId);
      if (pair.samples.size < 2 && event.timeStamp - pair.since < 48) return;
      pair.samples.clear();
      pair.since = null;
      const travel = Math.hypot((a.x + b.x) / 2 - this._rotateStart.x, (a.y + b.y) / 2 - this._rotateStart.y);
      const spread = Math.abs(a.distanceTo(b) - this._dollyStart.y);
      if (spread > Math.max(6, travel * 1.25)) pair.mode = 'pinch';
      else if (travel > 4) pair.mode = 'orbit';
      else return;
    }
    if (pair.mode === 'orbit') this._handleTouchMoveRotate(event);
    else if (a.distanceTo(b) >= 2 && this._dollyStart.y >= 2) this._handleTouchMoveDolly(event);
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
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.clippingPlanes = [new THREE.Plane(new V3(0, 0, 1), -floor + 0.001)];
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studio = new RoomEnvironment();
  scene.environment = pmrem.fromScene(studio, 0.04).texture;
  pmrem.dispose();
  studio.dispose();
  scene.environmentIntensity = 0.36;
  scene.environmentRotation.set(Math.PI / 2, 0, 0);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd6cfc4, 0.38);
  const sun = new THREE.DirectionalLight(0xfff8ee, 0.9);
  const sunDir = new V3(-0.55, -0.42, 1.25).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  const floorWidth = 8000;
  const floorGeo = new THREE.PlaneGeometry(floorWidth, floorWidth);
  // The sun's shadow, unchanged: a shadow-only sheet over the stone floor.
  const ground = new THREE.Mesh(
    floorGeo,
    new THREE.ShadowMaterial({ color: 0x2b2116, opacity: 0.16 }),
  );
  ground.position.z = floor;
  ground.receiveShadow = true;
  ground.material.polygonOffset = true;
  ground.material.polygonOffsetFactor = -1;
  ground.material.polygonOffsetUnits = -1;
  scene.add(hemi, sun, sun.target, ground);
  // The room itself: world-fixed floor, luminous courts and contact shadows.
  const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)');
  const architecture = createArchitecture({ renderer, scene, floor, sunDir, reduced: reducedMotion });
  architecture.onFinish((name, f) => {
    ground.material.opacity = f.shadow;
    document.documentElement.dataset.finish = name;
  });
  architecture.setFinish(architecture.finish);
  let settling = false;
  const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 6000);
  camera.position.copy(home).multiplyScalar(Math.max(59, (camera.aspect < 1.14 ? 68 : 119) / camera.aspect));
  const controls = new RoomControls(camera, canvas);
  controls.addEventListener('start', () => {
    controls.flight = null;
  });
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
    // RoomControls splits the two-finger gesture into orbit or pinch.
    mouseButtons: { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE },
    touches: { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE },
  });
  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  resize();
  // Projection must be current before a tool clips its print to the
  // frustum, including the first frame after a reduced-motion jump.
  function updateProjection() {
    const d = camera.position.distanceTo(controls.target);
    camera.near = Math.max(0.01, Math.min(d / 300, 2), d / 3000);
    camera.far = Math.max(300, d * 30);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  function render(box, reach, parts = []) {
    const d = camera.position.distanceTo(controls.target);
    const { radius, center } = box.getBoundingSphere(new THREE.Sphere());
    const r = Math.max(1, radius + 1);
    // High powers can span thousands of cells. Extend the wheel/pinch
    // range without fitting the view, even when the last large tool leaves.
    controls.maxDistance = Math.max(normalReach, reach, d, (4 * r) / Math.min(1, camera.aspect));
    const extent = Math.max(Math.abs(center.x), Math.abs(center.y)) + 2 * r;
    const span = Math.max(1, (2 * extent) / floorWidth);
    ground.scale.set(span, span, 1);
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(sunDir, r * 2);
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: r * 4 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = THREE.MathUtils.clamp((0.012 * r) / 12, 0.008, 0.15);
    sun.target.updateMatrixWorld();
    settling = architecture.update({ camera, target: controls.target, box, parts: withDocks(parts) });
    architecture.renderContact(architecture.contactRegion(box, controls.target, d));
    renderer.render(scene, camera);
  }
  // Visible dock pads count as furniture: a court stays clear of them too.
  function withDocks(parts) {
    const pads = scene.getObjectByName('Docks');
    if (!pads?.visible) return parts;
    const all = parts.slice();
    for (const pad of pads.children) {
      const seam = pad.children[0];
      if (!seam) continue;
      seam.geometry.computeBoundingBox();
      pad.updateMatrixWorld(true);
      all.push([seam.geometry.boundingBox, seam.matrixWorld]);
    }
    return all;
  }
  return {
    camera,
    controls,
    scene,
    render,
    resize,
    updateProjection,
    architecture,
    settling: () => settling,
    aniso: renderer.capabilities.getMaxAnisotropy(),
  };
}
