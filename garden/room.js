// The shared showroom. Constants, lighting and navigation from Volume Space.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const V3 = THREE.Vector3;
const normalReach = 1800;
export const floor = -0.14;
export const home = new V3(-0.4045, -0.7006, 0.5878).normalize();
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
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(floorWidth, floorWidth),
    new THREE.ShadowMaterial({ color: 0x2b2116, opacity: 0.16 }),
  );
  ground.position.z = floor;
  ground.receiveShadow = true;
  scene.add(hemi, sun, sun.target, ground);
  const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 6000);
  camera.position.copy(home).multiplyScalar(Math.max(59, (camera.aspect < 1.14 ? 68 : 119) / camera.aspect));
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enableDamping: true,
    dampingFactor: 0.12,
    zoomToCursor: true,
    screenSpacePanning: true,
    rotateSpeed: 0.75,
    zoomSpeed: 1.1,
    minDistance: 1.5,
    maxDistance: normalReach,
    maxPolarAngle: Math.PI / 2 - 0.02,
    mouseButtons: { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN },
    touches: { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN },
  });
  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  resize();
  function render(box) {
    const d = camera.position.distanceTo(controls.target);
    camera.near = THREE.MathUtils.clamp(d / 300, 0.01, 2);
    camera.far = Math.max(300, d * 30);
    camera.updateProjectionMatrix();
    const { radius, center } = box.getBoundingSphere(new THREE.Sphere());
    const r = Math.max(1, radius + 1);
    // High powers can span thousands of cells. Extend the wheel/pinch
    // range without fitting the view, even when the last large tool leaves.
    controls.maxDistance = Math.max(normalReach, d, (4 * r) / Math.min(1, camera.aspect));
    const extent = Math.max(Math.abs(center.x), Math.abs(center.y)) + 2 * r;
    const span = Math.max(1, (2 * extent) / floorWidth);
    ground.scale.set(span, span, 1);
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(sunDir, r * 2);
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: r * 4 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = THREE.MathUtils.clamp((0.012 * r) / 12, 0.008, 0.15);
    sun.target.updateMatrixWorld();
    renderer.render(scene, camera);
  }
  return { camera, controls, scene, render, resize, aniso: renderer.capabilities.getMaxAnisotropy() };
}
