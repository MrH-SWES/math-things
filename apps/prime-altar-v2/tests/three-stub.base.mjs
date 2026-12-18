// Minimal THREE stand-in for headless smoke tests: real Vector3 math + parent-chain world positions + camera projection,
// everything else is an inert chainable object. Appended to by smoke.mjs with `export const X = makeClass('X')` for every
// other THREE name the app/modules reference.

export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  setScalar(s) { this.x = this.y = this.z = s; return this; }
  setX(v) { this.x = v; return this; } setY(v) { this.y = v; return this; } setZ(v) { this.z = v; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  length() { return Math.sqrt(this.lengthSq()); }
  normalize() { const l = this.length() || 1; return this.multiplyScalar(1 / l); }
  applyQuaternion() { return this; }
  project(cam) {   // pinhole camera looking down -Z (what the app uses)
    const cp = cam.position, depth = cp.z - this.z, t = Math.tan((cam.fov * Math.PI) / 360);
    this.x = (this.x - cp.x) / (depth * t * cam.aspect); this.y = (this.y - cp.y) / (depth * t); this.z = 0; return this;
  }
}
export class Vector2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
export class Quaternion { constructor() { this.x = 0; this.y = 0; this.z = 0; this.w = 1; } }

const handler = {
  get(t, k, r) {
    if (k in t) return Reflect.get(t, k, r);
    if (typeof k === 'symbol' || k === 'then' || k === 'toJSON') return undefined;
    return (..._a) => r;     // unknown method → chainable no-op
  },
};

const LIGHTS = new Set(['PointLight', 'SpotLight', 'DirectionalLight', 'AmbientLight', 'HemisphereLight']);
export function makeClass(name) {
  const C = class {
    constructor(...args) {
      this.type = name;
      this.name = '';
      this.position = new Vector3(); this.rotation = new Vector3(); this.scale = new Vector3(1, 1, 1);
      this.children = []; this.parent = null; this.visible = true; this.userData = {};
      this.geometry = undefined; this.material = undefined; this.map = undefined;
      this.layers = { enable() {}, disable() {}, set() {}, test() { return true; } };
      this.castShadow = false; this.receiveShadow = false;
      this.repeat = { x: 1, y: 1, set() { return this; } }; this.offset = { x: 0, y: 0, set() { return this; } };
      this.shadow = { mapSize: { set() {} }, camera: {}, bias: 0 };
      if (/Geometry$/.test(name)) this.attributes = { position: { count: 0, getX() { return 0; }, getY() { return 0; } }, uv: { setXY() {}, needsUpdate: false } };
      if (args[0] && typeof args[0] === 'object' && !args[0].isColor && args[0].constructor === Object) Object.assign(this, args[0]);
      for (const k of ['color', 'emissive']) if (typeof this[k] === 'number') this[k] = { r: 1, g: 1, b: 1, setHex() { return this; }, set() { return this; }, copy() { return this; }, multiplyScalar() { return this; }, clone() { return this; } };
      if (LIGHTS.has(name) && typeof args[1] === 'number') this.intensity = args[1];
      if (LIGHTS.has(name)) this.target = { position: new Vector3() };
      if (/^(Mesh|LineSegments|Line|Points)$/.test(name)) { this.geometry = args[0]; this.material = args[1]; }
      if (name === 'Sprite') this.material = args[0];
      if (name === 'InstancedMesh') { this.geometry = args[0]; this.material = args[1]; }
      this.isCamera = /Camera$/.test(name) && name !== 'CubeCamera';
      return new Proxy(this, handler);
    }
    add(...os) { os.forEach((o) => { if (o.parent) o.parent.remove(o); o.parent = this; this.children.push(o); }); return this; }
    remove(...os) { os.forEach((o) => { const i = this.children.indexOf(o); if (i >= 0) { this.children.splice(i, 1); o.parent = null; } }); return this; }
    traverse(fn) { fn(this); this.children.slice().forEach((c) => c.traverse && c.traverse(fn)); }
    clone(recursive = true) {
      const c = new this.constructor();
      c.position.copy(this.position); c.rotation.copy(this.rotation); c.scale.copy(this.scale);
      c.visible = this.visible; c.geometry = this.geometry; c.material = this.material; c.userData = { ...this.userData };
      if (recursive) this.children.forEach((ch) => c.add(ch.clone ? ch.clone() : ch));
      return c;
    }
    getWorldPosition(v) {
      let x = 0, y = 0, z = 0, o = this;
      while (o) { x += o.position.x; y += o.position.y; z += o.position.z; o = o.parent; }
      return (v || new Vector3()).set(x, y, z);
    }
    updateMatrixWorld() {}
    lookAt() {}
  };
  Object.defineProperty(C, 'name', { value: name });
  return C;
}

export const Object3D = makeClass('Object3D');
export class Raycaster { setFromCamera() {} intersectObject() { return []; } }
export class WebGLRenderer {
  constructor() { this.calls = 0; this.info = {}; this.shadowMap = {}; }
  setPixelRatio(v) { this.pr = v; } setSize(w, h) { this.size = [w, h]; }
  render() { this.calls++; } clear() {} clearDepth() {} compile() {}
  getRenderTarget() { return null; } setRenderTarget() {}
}
