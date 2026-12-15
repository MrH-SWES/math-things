// The shared showroom. Constants, lighting and navigation from Volume Space.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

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
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd8c9b4, 0.38);
  const sun = new THREE.DirectionalLight(0xfff8ee, 0.9);
  const sunDir = new V3(-0.55, -0.42, 1.25).normalize();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  const floorWidth = 8000;
  const floorGeo = new THREE.PlaneGeometry(floorWidth, floorWidth);
  const groundUniforms = {
    uColor: { value: new THREE.Color(0xb89f84) },
    uRadius: { value: 60 },
    uWash: { value: 1 },
    uSeam: { value: new THREE.Color(0x7d6650) },
  };
  const groundSurface = new THREE.Mesh(
    floorGeo,
    new THREE.ShaderMaterial({
      uniforms: groundUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 vOffset;
        void main() {
          vOffset = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor, uSeam;
        uniform float uRadius, uWash;
        varying vec2 vOffset;
        void main() {
          float dist = length(vOffset);
          float wash = 1.0 - smoothstep(uRadius * 0.15, uRadius * 1.35, dist);
          // Faint floor seams every 6 units, so the ground reads as a ground even with no tool on it.
          vec2 cell = abs(fract(vOffset / 6.0 - 0.5) - 0.5) / fwidth(vOffset / 6.0);
          float seam = (1.0 - min(min(cell.x, cell.y), 1.0)) * (1.0 - smoothstep(uRadius * 0.1, uRadius * 0.9, dist));
          gl_FragColor = vec4(mix(uColor, uSeam, seam * 0.55), (0.42 + 0.2 * seam) * wash * uWash);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  groundSurface.position.z = floor;
  groundSurface.renderOrder = -1;
  const ground = new THREE.Mesh(
    floorGeo,
    new THREE.ShadowMaterial({ color: 0x2b2116, opacity: 0.18 }),
  );
  ground.position.z = floor;
  ground.receiveShadow = true;
  // The sky and the far floor, so a horizon always shows where the ground ends.
  // Warm showroom: a soft pale sky over a warm glow at the horizon, warm stone floor below it.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: {
        uSky: { value: new THREE.Color(0xe9ecea) },
        uHaze: { value: new THREE.Color(0xfdf6ec) },
        uFar: { value: new THREE.Color(0xc4ae95) },
        uNear: { value: new THREE.Color(0xd6c4ae) },
      },
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uSky, uHaze, uFar, uNear;
        varying vec3 vDir;
        void main() {
          float h = normalize(vDir).z;
          vec3 up = mix(uHaze, uSky, smoothstep(0.0, 0.5, h));
          vec3 down = mix(uFar, uNear, smoothstep(0.0, 0.35, -h));
          gl_FragColor = vec4(mix(down, up, smoothstep(-0.0025, 0.0025, h)), 1.0);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  sky.renderOrder = -2;
  sky.frustumCulled = false;
  scene.add(sky, hemi, sun, sun.target, groundSurface, ground);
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
  function render(box, reach) {
    const d = camera.position.distanceTo(controls.target);
    const { radius, center } = box.getBoundingSphere(new THREE.Sphere());
    const r = Math.max(1, radius + 1);
    // High powers can span thousands of cells. Extend the wheel/pinch
    // range without fitting the view, even when the last large tool leaves.
    controls.maxDistance = Math.max(normalReach, reach, d, (4 * r) / Math.min(1, camera.aspect));
    const extent = Math.max(Math.abs(center.x), Math.abs(center.y)) + 2 * r;
    const span = Math.max(1, (2 * extent) / floorWidth);
    ground.scale.set(span, span, 1);
    // Keep the matte wash local to the view, including at large X. Fade
    // out before its finite edges are visible from a high wall band.
    groundSurface.position.set(controls.target.x, controls.target.y, floor);
    groundUniforms.uRadius.value = Math.min(floorWidth / 2.7, Math.max(24, d * 0.95));
    groundUniforms.uWash.value = 1 - THREE.MathUtils.smoothstep(d, floorWidth / 4, floorWidth);
    sky.position.copy(camera.position);
    sky.scale.setScalar(camera.far * 0.8);
    sky.updateMatrixWorld();
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(sunDir, r * 2);
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: r * 4 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = THREE.MathUtils.clamp((0.012 * r) / 12, 0.008, 0.15);
    sun.target.updateMatrixWorld();
    renderer.render(scene, camera);
  }
  return { camera, controls, scene, render, resize, updateProjection, aniso: renderer.capabilities.getMaxAnisotropy() };
}
