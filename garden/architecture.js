// The architecture around the math: a world-fixed stone floor, nested courts of
// luminous walls with no ceiling, and contact shadows that follow each object's
// own scale. Nothing here moves, scales or tints a tool.
//
// Scale. The math runs from a 0.9-unit cube to a 10,000-unit trillion cube and a
// 1,000,000-unit wall. One room cannot be sized for both, so the floor carries
// square courts on a fixed ladder of half-widths (60, 180, 600 … 18,000,000),
// each 1.5 times as tall as it is half-wide. Every court is turned to face the
// home view and set back by a quarter of its size, so its back wall stands three
// quarters of a half-width beyond the origin and its side walls flank the work.
// Only one court stands at a time: the smallest one that holds every tool, the
// point the camera looks at and the camera itself. The others sink into the
// floor. Courts never follow the camera: pull back past a court's walls and it
// sinks while the next one up rises around you. Walls are single-sided, so a court seen from outside opens like
// an architect's cutaway instead of hiding the math. The floor slabs (5 units,
// then 50, 500 …) run parallel to the walls and land on them.
//
// Contact shadows. An orthographic pass looks up from the floor and records how
// close each surface is to the floor and how big its object is. The floor reads
// that record through a mip chain at a blur matched to each object's size, so a
// one-cube and a trillion cube both get a contact shadow at their own scale.
//
// Cost. The floor fills the screen, so its shader only looks things up: chips and light
// from stone.js, contact shade from a map worked out when something on the floor changes,
// joints for the two slab sizes that can show at this distance, and only the courts that
// are standing. Keep it that way. Work added per pixel here is paid by every school laptop
// on every frame.
import * as THREE from 'three';
import { createStone, HASH, SLABS, STONE } from './stone.js';

const V3 = THREE.Vector3;
export const COURTS = [60, 180, 600, 1800, 6000, 18000, 60000, 180000, 600000, 1.8e6, 6e6, 1.8e7];
// Court axes: forward is the home view's heading, right is 90 degrees clockwise.
export const YAW = -Math.PI / 6;
const FWD = new V3(-Math.sin(YAW), Math.cos(YAW), 0), RIGHT = new V3(Math.cos(YAW), Math.sin(YAW), 0);
const SETBACK = 1 / 4; // court centre sits this share of its half-width behind the origin
const RISE = 1.5; // wall height over half-width
const FINE = 500, COARSE = 5e6; // pattern origins, multiples of every joint module they serve
const CS_SIZE = 1024, SHADE_SIZE = 512;
const STANDING = 3; // courts drawn into the floor at once: one up, and any still rising or sinking

// Two finishes. Linear colours unless named sRGB. Only the room changes.
export const FINISHES = {
  ivory: {
    label: 'Satin ivory stone',
    sky: '#f4f1ec',
    base: 0xf0ebe2, base2: 0xe8e1d5, fleck: [0xebe5da, 0xe4ddd0, 0xf8f6f1, 0xddd5c7],
    chipAmount: 0.025, chipScale: [0.16, 0.055], mottle: 0.04, slabTone: 0.02,
    joint: 0xb8ae9f, jointMix: 0.6, jointWidth: 0.007,
    rough: 0.5, polish: 0.14, lift: 0.4,
    wallLow: 0xefebe4, wallHigh: 0xfffefb, wallGlow: 1, reveal: 0.07, cap: 0xd8d2c6,
    slot: 0x8f8779, spill: 0.05,
    shadow: 0.17, contact: 0.72,
  },
  terrazzo: {
    label: 'Polished dark terrazzo',
    sky: '#ecebe8',
    base: 0x232427, base2: 0x1c1d20, fleck: [0x99948b, 0x5f5d58, 0x746d63, 0x111113],
    chipAmount: 0.24, chipScale: [0.07, 0.026], mottle: 0.03, slabTone: 0.008,
    joint: 0x8f9196, jointMix: 0.6, jointWidth: 0.004,
    rough: 0.24, polish: 0.24, lift: 0.02,
    wallLow: 0xe2e1de, wallHigh: 0xffffff, wallGlow: 0.98, reveal: 0.09, cap: 0x4c4d52,
    slot: 0x050506, spill: 0.035,
    shadow: 0.34, contact: 0.8,
  },
};

const lin = (hex) => new THREE.Color(hex);
const srgb = (css) => new THREE.Color(css).convertLinearToSRGB();

const COMMON = /* glsl */ `
uniform float uFloorZ, uCamD, uFogK;
uniform vec3 uSky;
uniform vec3 uWallLow, uWallHigh;
uniform float uWallGlow;
uniform vec2 uFwd, uRight;
uniform float uSetback;
// World xy into the courts' frame, then into court k's own centred frame.
vec2 archQ(vec2 w){ return vec2(dot(w, uRight), dot(w, uFwd)); }
vec2 archLocal(vec2 w, float W){ vec2 q = archQ(w); return vec2(q.x, q.y + uSetback * W); }
// Luminance of a wall at height share t (0 floor … 1 top): grounded at the base,
// lifting into light, so the top meets the sky and no ceiling appears.
vec3 wallLight(float t){ return mix(uWallLow, uWallHigh, smoothstep(0.0, 0.85, t)) * uWallGlow; }
// Post-tonemap aerial haze toward the page's sky colour. Scaled to the view.
float archFog(float dist){ float x = dist / (uFogK * uCamD); return 1.0 - exp(-x * x); }
`;

// Reading the finished shade: one lookup, for the floor and the dock plates.
const CONTACT = /* glsl */ `
uniform sampler2D uShade;
uniform mat4 uCSMatrix;
uniform float uCSOn, uCSStrength;
float contactShade(vec3 w){
  vec4 p = uCSMatrix * vec4(w.xy, uFloorZ, 1.0);
  vec2 uv = p.xy * 0.5 + 0.5;
  vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
  return textureLod(uShade, uv, 0.0).r * inside.x * inside.y * uCSStrength * uCSOn;
}
`;

// Working the shade out from the height record, once per change.
const RESOLVE = /* glsl */ `
uniform sampler2D uCS;
varying vec2 vUv;
// Five taps around a mip level: smooth, without the mip's blocky footprint.
float csTap(vec2 uv, float lod){
  // A 3 x 3 tent one level finer, spread over the coarser level's footprint.
  float l = max(lod - 1.0, 0.0);
  vec2 o = exp2(lod) * 0.6 / vec2(textureSize(uCS, 0));
  float s = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    float w = (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0);
    s += textureLod(uCS, uv + vec2(float(x), float(y)) * o, l).r * w;
  }
  return s / 16.0;
}
void main(){
  vec2 uv = vUv;
  vec2 edge = min(uv, 1.0 - uv);
  float inside = smoothstep(0.0, 0.12, min(edge.x, edge.y));
  // A coarse look tells how big the nearby objects are, in texels (log2 / 16).
  // Smooth everywhere: no threshold, so the blur never jumps between zones.
  vec4 c = textureLod(uCS, uv, 6.0);
  float g = c.g / max(c.r, 1e-3);
  // Where the coarse look finds almost nothing, that size is a guess, so the shade fades out there.
  inside *= smoothstep(0.0, 0.015, c.r);
  // Two lobes at the object's own scale: a crisp line where it meets the floor,
  // and a wide soft occlusion around it.
  float size = g * 16.0;
  float tight = csTap(uv, clamp(size - 3.2, 0.0, 9.0));
  float wide = csTap(uv, clamp(size - 0.5, 0.0, 9.0));
  gl_FragColor = vec4(clamp(tight * 0.8 + wide * 1.5, 0.0, 1.0) * inside, 0.0, 0.0, 1.0);
}
`;

function courtGeometry(W, H) {
  // Four inward-facing walls. Single-sided: seen from outside, a court opens.
  const pos = [], nrm = [], idx = [];
  const walls = [
    [new V3(W, -W, 0), new V3(W, W, 0), new V3(-1, 0, 0)],
    [new V3(W, W, 0), new V3(-W, W, 0), new V3(0, -1, 0)],
    [new V3(-W, W, 0), new V3(-W, -W, 0), new V3(1, 0, 0)],
    [new V3(-W, -W, 0), new V3(W, -W, 0), new V3(0, 1, 0)],
  ];
  for (const [a, b, n] of walls) {
    const i = pos.length / 3;
    for (const p of [a, b, b.clone().setZ(H), a.clone().setZ(H)]) {
      pos.push(p.x, p.y, p.z);
      nrm.push(n.x, n.y, n.z);
    }
    // Counter-clockwise as seen from inside.
    idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

export function createArchitecture({ renderer, scene, floor, hemi, sun, sunDir, reduced }) {
  const group = new THREE.Group();
  group.name = 'Architecture';
  group.userData.roomFixture = true;
  scene.add(group);

  // Shared uniforms. Every material below reads the same objects.
  const U = {
    uFloorZ: { value: floor },
    uCamD: { value: 60 },
    uFogK: { value: 7 },
    uSky: { value: new THREE.Color() },
    uWallLow: { value: new THREE.Color() },
    uWallHigh: { value: new THREE.Color() },
    uWallGlow: { value: 1 },
    uSun: { value: sunDir.clone() },
    uFwd: { value: new THREE.Vector2(FWD.x, FWD.y) },
    uRight: { value: new THREE.Vector2(RIGHT.x, RIGHT.y) },
    uSetback: { value: SETBACK },
    uShade: { value: null },
    uCSMatrix: { value: new THREE.Matrix4() },
    uCSOn: { value: 0 },
    uCSStrength: { value: 0.5 },
  };
  const stone = createStone({ renderer, scene, hemi, sun, sunDir });
  const F = {
    ...stone.uniforms,
    uBase: { value: new THREE.Color() },
    uBase2: { value: new THREE.Color() },
    uMottle: { value: 0 },
    uSlabTone: { value: 0 },
    uJoint: { value: new THREE.Color() },
    uJointMix: { value: 0 },
    uJointWidth: { value: 0.01 },
    uPolish: { value: 0 },
    uSlot: { value: new THREE.Color() },
    uSpill: { value: 0 },
    uPix: { value: 0.001 },
    uLift: { value: 0 },
    uFine: { value: new THREE.Vector2() },
    uCoarse: { value: new THREE.Vector2() },
    uSpan: { value: 1 },
    // The standing courts, smallest first: half-width and how far each has risen.
    uStanding: { value: Array.from({ length: STANDING }, () => new THREE.Vector2()) },
  };
  const W_ = {
    uReveal: { value: 0.2 },
    uCap: { value: new THREE.Color() },
  };

  // ── Floor ── a quad that stays under the camera; its pattern is fixed to the world.
  const floorMat = new THREE.ShaderMaterial({
    uniforms: { ...U, ...F },
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    vertexShader: /* glsl */ `
uniform vec2 uFine, uCoarse, uFwd, uRight; uniform float uSpan;
varying vec3 vArchWorld; varying vec2 vFineP, vCoarseP;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vArchWorld = w.xyz;
  vec2 lp = position.xy * uSpan;
  vec2 rq = vec2(dot(lp, uRight), dot(lp, uFwd));
  vFineP = uFine + rq;
  vCoarseP = uCoarse + rq;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `
${COMMON}
${HASH}
${STONE}
${CONTACT}
uniform vec3 uBase, uBase2, uJoint, uSlot;
uniform vec2 uStanding[${STANDING}];
uniform float uPix, uMottle, uSlabTone, uJointMix, uJointWidth, uPolish, uSpill, uLift;
varying vec3 vArchWorld; varying vec2 vFineP, vCoarseP;
// Joints at module M. Every level has the same physical width as a slab joint
// up close; a level that spans the view may widen to about a pixel so it stays.
float archGrid(vec2 p, float M, float foot){
  float w = min(M * uJointWidth, max(5.0 * uJointWidth, 0.9 * foot));
  // Exact near the origin even for a five-million-unit module.
  vec2 q = abs(p - M * floor(p / M + 0.5));
  float wd = max(w, foot);
  vec2 l = (1.0 - smoothstep(vec2(wd - foot) * 0.5, vec2(wd + foot) * 0.5, q)) * (w / wd);
  // A line widened only to stay visible is drawn lighter than a true joint.
  return max(l.x, l.y) * smoothstep(7.0, 26.0, M / foot) * clamp(5.0 * uJointWidth / w, 0.35, 1.0);
}
float archJoints(float foot){
  // Slabs every 5 units, then every 50, 500 … 5,000,000. Each size is drawn only while it
  // spans enough pixels, and the larger ones lie on the smaller, so the finest that shows
  // and the next one up are the whole pattern. Fine sizes read the fine origin.
  float n = foot * 1.4;
  float M = n < 1.0 ? 5.0 : n < 10.0 ? 50.0 : n < 100.0 ? 500.0 : n < 1000.0 ? 5000.0 : n < 10000.0 ? 50000.0 : n < 100000.0 ? 500000.0 : 5000000.0;
  float j = archGrid(M < 1000.0 ? vFineP : vCoarseP, M, foot);
  if (M < 5000000.0) { M *= 10.0; j = max(j, archGrid(M < 1000.0 ? vFineP : vCoarseP, M, foot)); }
  return j;
}
void main(){
  // Scale before squaring: at the wall's scale the raw squares overflow a
  // GPU's medium-precision floats and the whole floor turns to static.
  vec3 toEye = cameraPosition - vArchWorld;
  float big = max(max(abs(toEye.x), abs(toEye.y)), max(abs(toEye.z), 1e-6));
  vec3 v = toEye / big;
  float len = length(v), dist = big * len;
  v /= len;
  // How much floor one pixel covers here, from the eye's distance and angle.
  // Screen-space derivatives of the pattern coordinates break down once the room
  // is pulled out to the wall's scale; this stays exact at every scale.
  float across = dist * uPix, foot = across / max(abs(v.z), 0.03);

  // ── Stone ──
  vec2 p = vFineP;
  vec2 slab = mod(floor(p / 5.0), ${SLABS.toFixed(1)});
  float lum = 1.0 + (archHash(slab + 0.37) - 0.5) * 2.0 * uSlabTone * smoothstep(5.0, 20.0, 5.0 / foot);
  // Each pattern below meets itself where the fine origin steps, 500 units on.
  float m = stoneNoise(p * 0.512) * 0.6 + stoneNoise(p * 1.92 + 4.1) * 0.4;
  lum += (m - 0.5) * 2.0 * uMottle * (1.0 - smoothstep(0.3, 1.2, foot * 1.9));
  // The broad clouding, smoothed away once it is only a few pixels across.
  float cloud = mix(0.5, stoneNoise(p * 0.128 + 9.0), 1.0 - smoothstep(1.2, 3.0, foot));
  vec3 col = mix(uBase2, uBase, smoothstep(0.25, 0.75, cloud)) * lum;
  // A pixel's own footprint on the floor: narrow across the view, long away from it.
  vec2 away = archQ(toEye.xy);
  float al = length(away / big);
  away = al > 1e-4 ? away / (big * al) : vec2(0.0, 1.0);
  col = stoneChips(col, p, slab, vec2(-away.y, away.x) * across, away * foot, foot);
  col = mix(col, uJoint, archJoints(foot) * uJointMix);

  // ── Courts ── the slot each stands in, the light it spills, its mirror in the polish.
  vec2 q = archQ(vArchWorld.xy);
  vec2 dir = archQ(-v.xy);
  float rl = length(dir);
  vec3 refl = uSky;
  float spill = 0.0;
  bool open = rl > 1e-5;
  dir = open ? dir / rl : vec2(1.0, 0.0);
  dir = vec2(abs(dir.x) < 1e-6 ? 1e-6 : dir.x, abs(dir.y) < 1e-6 ? 1e-6 : dir.y);
  for (int k = 0; k < ${STANDING}; k++) {
    float W = uStanding[k].x, rise = uStanding[k].y;
    if (rise <= 0.0) continue;
    vec2 L = vec2(q.x, q.y + uSetback * W);
    float r = max(abs(L.x), abs(L.y));
    // The slot closes as a court sinks.
    float w = W * 0.004, wd = max(w, foot);
    float s = (1.0 - smoothstep((wd - foot) * 0.5, (wd + foot) * 0.5, abs(r - W - w * 0.5))) * (w / wd);
    col = mix(col, uSlot, s * smoothstep(4.0, 16.0, W / foot * 0.05) * 0.85 * rise);
    if (r >= W) continue;
    spill += rise * exp((r - W) / (0.07 * W));
    if (!open) continue;
    // Exact for the walls, softened by height.
    vec2 t2 = (sign(dir) * W - L) / dir;
    float h = min(t2.x, t2.y) * v.z / rl, H = W * ${RISE.toFixed(2)};
    if (h < H * rise) { refl = wallLight(h / H); open = false; }
  }

  // ── Light ──
  vec3 sheen, lit;
  stoneLight(v, sheen, lit);
  float shade = contactShade(vArchWorld);
  float fres = 0.04 + 0.96 * pow(1.0 - clamp(v.z, 0.0, 1.0), 5.0);
  vec3 light = col * lit * (1.0 - shade * 0.95);
  light += (sheen + uWallHigh * spill * uSpill + col * uLift + refl * fres * uPolish * 0.85) * (1.0 - shade);
  gl_FragColor = vec4(light, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uSky, archFog(dist));
}`,
  });
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), floorMat);
  floorMesh.position.z = floor;
  floorMesh.renderOrder = -2;
  floorMesh.frustumCulled = false;
  group.add(floorMesh);

  // ── Courts ── luminous inner faces; a dark reveal at the base, a cap at the top.
  const wallMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.FrontSide });
  wallMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U, W_);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vArchWorld; varying vec3 vArchN; varying vec3 vArchNW;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vArchWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
vArchN = normal;
vArchNW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
${COMMON}
uniform vec3 uSun, uCap;
uniform float uReveal, uCourtSize, uCourtUp;
varying vec3 vArchWorld; varying vec3 vArchN; varying vec3 vArchNW;
float wallLine(float u, float M, float w){
  float px = fwidth(u);
  float q = abs(fract(u / M + 0.5) - 0.5) * M;
  float wd = max(w, px);
  return (1.0 - smoothstep(wd * 0.5 - px * 0.5, wd * 0.5 + px * 0.5, q)) * (w / wd) * smoothstep(5.0, 18.0, M / px);
}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{
  float W = uCourtSize;
  float H = W * ${RISE.toFixed(2)};
  float h = vArchWorld.z - uFloorZ + (1.0 - uCourtUp) * H;
  float t = clamp(h / H, 0.0, 1.0);
  vec2 L = archLocal(vArchWorld.xy, W);
  float u = abs(vArchN.x) > 0.5 ? L.y : L.x;
  vec3 c = wallLight(t);
  // Panels W/2.5 wide, each a touch brighter in its middle, like backlit stone.
  float M = W / 2.5;
  float q = abs(fract(u / M + 0.5) - 0.5) * 2.0;
  c *= 1.0 - 0.025 * smoothstep(0.6, 1.0, q) * smoothstep(5.0, 18.0, M / fwidth(u));
  c *= 1.0 - uReveal * wallLine(u, M, W * 0.0025);
  float pxh = fwidth(h);
  // Grounded: a little deeper near the floor, then the shadow gap of the slot.
  c *= mix(0.9, 1.0, smoothstep(0.0, H * 0.08, h));
  c *= mix(0.5, 1.0, smoothstep(0.0, max(W * 0.003, pxh * 1.5), h));
  // Daylight from above lifts the walls that face it.
  c *= 0.93 + 0.07 * max(dot(vArchNW, uSun), 0.0);
  // Machined cap along the top.
  float cap = smoothstep(H - W * 0.006 - pxh, H - W * 0.006 + pxh, h);
  c = mix(c, uCap, cap);
  diffuseColor.rgb = c;
}`,
      )
      .replace(
        '#include <colorspace_fragment>',
        `#include <colorspace_fragment>
{
  float H = uCourtSize * ${RISE.toFixed(2)};
  float h = vArchWorld.z - uFloorZ + (1.0 - uCourtUp) * H;
  float lift = smoothstep(0.3, 1.0, h / H) * 0.72 * (1.0 - smoothstep(H - uCourtSize * 0.007, H - uCourtSize * 0.006, h));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uSky, max(lift, archFog(distance(cameraPosition, vArchWorld))));
}`,
      );
  };
  const courts = COURTS.map((W, k) => {
    const H = W * RISE;
    const mat = wallMat.clone();
    const state = { W, H, k, rise: 1, goal: 1, e: 1 };
    mat.onBeforeCompile = (shader) => {
      wallMat.onBeforeCompile(shader);
      shader.uniforms.uCourtSize = { value: W };
      shader.uniforms.uCourtUp = { get value() { return state.e; } };
    };
    mat.customProgramCacheKey = () => 'garden-court-v2';
    const mesh = new THREE.Mesh(courtGeometry(W, H), mat);
    mesh.rotation.z = YAW;
    mesh.position.copy(FWD).multiplyScalar(-SETBACK * W).setZ(floor);
    mesh.frustumCulled = false;
    mesh.renderOrder = -1.5;
    group.add(mesh);
    return Object.assign(state, { mesh });
  });

  // ── Contact shadows ──
  const rt = new THREE.WebGLRenderTarget(CS_SIZE, CS_SIZE, {
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
  });
  // The finished shade. Half the record's size: everything in it is already soft.
  const shade = new THREE.WebGLRenderTarget(SHADE_SIZE, SHADE_SIZE, { depthBuffer: false });
  U.uShade.value = shade.texture;
  const resolveMat = new THREE.ShaderMaterial({
    uniforms: { uCS: { value: rt.texture } },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: RESOLVE,
  });
  const resolveScene = new THREE.Scene();
  const resolveMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), resolveMat);
  resolveMesh.frustumCulled = false;
  resolveScene.add(resolveMesh);
  const csCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  csCam.up.set(0, 1, 0);
  const csFade = { value: 1 };
  const csTexel = { value: 1 };
  const csMat = new THREE.ShaderMaterial({
    uniforms: { uFade: csFade, uTexel: csTexel, uFloorZ: U.uFloorZ },
    vertexShader: /* glsl */ `
      varying float vH;
      void main() {
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
        p = instanceMatrix * p;
        #endif
        vec4 w = modelMatrix * p;
        vH = w.z;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uFade, uTexel, uFloorZ;
      varying float vH;
      void main() {
        float h = vH - uFloorZ;
        if (h < -0.002 * uFade) discard;
        float d = clamp(1.0 - max(h, 0.0) / uFade, 0.0, 1.0);
        d *= d;
        // Object size in texels, log2 over 16, premultiplied so mips average it.
        float g = clamp(log2(max(uFade / uTexel, 1.0)) / 16.0, 0.0, 1.0);
        gl_FragColor = vec4(d, g * d, 0.0, 1.0);
      }`,
    side: THREE.DoubleSide,
  });
  const box3 = new THREE.Box3(), size3 = new V3();
  function fadeFor(mesh) {
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    g.boundingBox.getSize(size3);
    const s = mesh.getWorldScale(new V3());
    const dims = [Math.abs(size3.x * s.x), Math.abs(size3.y * s.y), Math.abs(size3.z * s.z)].sort((a, b) => a - b);
    return Math.max(0.02, dims[1] * 0.32);
  }
  function hidden(o) {
    if (o.isLine || o.isPoints || o.isSprite) return true;
    if (!o.isMesh) return false;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    return ms.some((m) => !m || m.transparent || m.depthWrite === false || m.opacity < 1 || m.colorWrite === false || m.visible === false);
  }
  // The record goes stale when something on the floor changes, or when the view has moved
  // far enough that a big object's region no longer matches. Turning the camera is neither.
  let held = null;
  function holds(region) {
    if (!region || !held) return region === held;
    return Math.abs(region.half / held.half - 1) < 0.12 && Math.hypot(region.cx - held.cx, region.cy - held.cy) < held.half * 0.06;
  }
  function renderContact(region, changed = true) {
    if (!changed && holds(region)) return;
    held = region;
    if (!region) {
      U.uCSOn.value = 0;
      return;
    }
    const { cx, cy, half } = region;
    csTexel.value = (2 * half) / CS_SIZE;
    const maxFade = half * 0.9;
    Object.assign(csCam, { left: -half, right: half, top: half, bottom: -half, near: 0, far: maxFade + 0.02 });
    csCam.position.set(cx, cy, floor - 0.01);
    csCam.lookAt(cx, cy, floor + 1);
    csCam.updateProjectionMatrix();
    csCam.updateMatrixWorld();
    U.uCSMatrix.value.multiplyMatrices(csCam.projectionMatrix, csCam.matrixWorldInverse);
    const restore = [];
    for (const child of scene.children) {
      if (child.userData.roomFixture || child.isLight) {
        if (child.visible) restore.push([child, 'visible', true]);
        child.visible = false;
        continue;
      }
      child.traverseVisible((o) => {
        if (hidden(o)) {
          restore.push([o, 'visible', true]);
          o.visible = false;
        } else if (o.isMesh) {
          const fade = Math.min(fadeFor(o), maxFade);
          restore.push([o, 'onBeforeRender', o.onBeforeRender]);
          o.onBeforeRender = () => {
            csFade.value = fade;
            csMat.uniformsNeedUpdate = true;
          };
        }
      });
    }
    const prevTarget = renderer.getRenderTarget();
    const prevClear = renderer.getClearColor(new THREE.Color());
    const prevAlpha = renderer.getClearAlpha();
    const prevAuto = renderer.shadowMap.autoUpdate;
    const prevOverride = scene.overrideMaterial;
    const prevTone = renderer.toneMapping;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.NoToneMapping;
    scene.overrideMaterial = csMat;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, false);
    renderer.render(scene, csCam);
    scene.overrideMaterial = null;
    renderer.setRenderTarget(shade);
    renderer.render(resolveScene, csCam);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClear, prevAlpha);
    renderer.shadowMap.autoUpdate = prevAuto;
    renderer.toneMapping = prevTone;
    scene.overrideMaterial = prevOverride;
    for (let i = restore.length - 1; i >= 0; i--) {
      const [o, key, v] = restore[i];
      o[key] = v;
    }
    U.uCSOn.value = 1;
  }

  // ── Per frame ──
  let finish = 'ivory',
    stale = true; // the baked stone, not the math
  let last = performance.now();
  const bufSize = new THREE.Vector2();
  // Court k's own frame: x across, y forward, centred on the court.
  const local = (p, W) => [p.x * RIGHT.x + p.y * RIGHT.y, p.x * FWD.x + p.y * FWD.y + SETBACK * W];
  // Each part is a local box and its world matrix: the tool's own footprint,
  // not a world-axis box around it, so a turned tool is not inflated.
  const corner = new V3();
  function inside(parts, target, W) {
    const [tx, ty] = local(target, W);
    if (Math.max(Math.abs(tx), Math.abs(ty)) > W * 0.9) return false;
    // Nothing may cross a wall. A small margin keeps the slot and its shadow gap clear.
    const lim = W - (0.02 * W + 0.6);
    for (const [box, matrix] of parts) {
      if (box.isEmpty()) continue;
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(matrix);
        const [u, v] = local(corner, W);
        if (Math.abs(u) > lim || Math.abs(v) > lim) return false;
      }
    }
    return true;
  }
  // Returns true while a court is still rising or sinking.
  function update({ camera, target, parts = [], now = performance.now() }) {
    const d = camera.position.distanceTo(target);
    U.uCamD.value = d;
    if (stale) {
      stone.refresh(FINISHES[finish]);
      stale = false;
    }
    // Floor quad under the eye, out to the far plane. Pattern origins in doubles.
    const span = Math.max(600, camera.far * 2.2);
    floorMesh.position.set(camera.position.x, camera.position.y, floor);
    floorMesh.scale.set(span, span, 1);
    F.uSpan.value = span;
    // World size of one pixel at unit distance, for the floor's own antialiasing.
    renderer.getDrawingBufferSize(bufSize);
    F.uPix.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / Math.max(1, bufSize.y / (camera.zoom || 1));
    const snap = (v, m) => v - Math.round(v / m) * m;
    const qx = camera.position.x * RIGHT.x + camera.position.y * RIGHT.y;
    const qy = camera.position.x * FWD.x + camera.position.y * FWD.y;
    F.uFine.value.set(snap(qx, FINE), snap(qy, FINE));
    F.uCoarse.value.set(snap(qx, COARSE), snap(qy, COARSE));
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    let moving = false;
    // One court at a time: the smallest that holds the work, the point the camera
    // looks at and the camera itself. Seen from inside, a room never shows another
    // room's walls standing in it as partitions.
    let pick = courts.length - 1;
    for (let i = 0; i < courts.length; i++) {
      const W = courts[i].W;
      const [cx, cy] = local(camera.position, W);
      if (Math.max(Math.abs(cx), Math.abs(cy)) < W * 0.92 && inside(parts, target, W)) { pick = i; break; }
    }
    for (const c of courts) {
      c.goal = c.k === pick ? 1 : 0;
      if (reduced?.matches) c.rise = c.goal;
      else if (c.rise !== c.goal) {
        c.rise = THREE.MathUtils.clamp(c.rise + Math.sign(c.goal - c.rise) * dt * 1.6, 0, 1);
        moving ||= c.rise !== c.goal;
      }
      const e = (c.e = c.rise * c.rise * (3 - 2 * c.rise));
      c.mesh.position.z = floor - c.H * (1 - e);
      c.mesh.visible = c.rise > 0;
    }
    // Never more than a few at once. Past that, the least risen are all but gone.
    const up = courts.filter((c) => c.e > 0.001).sort((a, b) => b.e - a.e).slice(0, STANDING).sort((a, b) => a.W - b.W);
    F.uStanding.value.forEach((v, i) => v.set(up[i]?.W ?? 1, up[i]?.e ?? 0));
    return moving;
  }

  // Region for the contact pass: the content, but never far beyond the view.
  function contactRegion(box, target, d) {
    if (box.isEmpty()) return null;
    const reach = Math.max(4, d * 2.4);
    const minX = Math.max(box.min.x, target.x - reach), maxX = Math.min(box.max.x, target.x + reach);
    const minY = Math.max(box.min.y, target.y - reach), maxY = Math.min(box.max.y, target.y + reach);
    if (minX > maxX || minY > maxY) return null;
    const span = Math.max(maxX - minX, maxY - minY);
    // Room for the softest shadow to fade out well inside the edge.
    const half = Math.max(2, span * 1.1 + 0.8);
    return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, half };
  }

  // ── Finishes ──
  const listeners = new Set();
  function setFinish(name) {
    const f = FINISHES[name];
    if (!f) return finish;
    finish = name;
    stale = true;
    U.uSky.value.copy(srgb(f.sky));
    U.uWallLow.value.copy(lin(f.wallLow));
    U.uWallHigh.value.copy(lin(f.wallHigh));
    U.uWallGlow.value = f.wallGlow;
    U.uCSStrength.value = f.contact;
    F.uBase.value.copy(lin(f.base));
    F.uBase2.value.copy(lin(f.base2));
    F.uMottle.value = f.mottle;
    F.uSlabTone.value = f.slabTone;
    F.uJoint.value.copy(lin(f.joint));
    F.uJointMix.value = f.jointMix;
    F.uJointWidth.value = f.jointWidth;
    F.uLift.value = f.lift;
    F.uPolish.value = f.polish;
    F.uSlot.value.copy(lin(f.slot));
    F.uSpill.value = f.spill;
    W_.uReveal.value = f.reveal;
    W_.uCap.value.copy(lin(f.cap));
    for (const fn of listeners) fn(name, f);
    return finish;
  }
  setFinish('ivory');

  return {
    group,
    courts,
    update,
    renderContact,
    contactRegion,
    setFinish,
    compile: () => stone.compile(),
    // `sunDir` has turned to stand behind the viewer. One small texture is redrawn.
    turnLight() {
      U.uSun.value.copy(sunDir);
      stone.relight();
    },
    // The browser took the graphics away and gave them back empty.
    restore() {
      stale = true;
      held = null;
    },
    get finish() { return finish; },
    onFinish: (fn) => listeners.add(fn),
    uniforms: U,
    contactChunk: 'uniform float uFloorZ;\n' + CONTACT,
    inspect: () => ({
      finish,
      courts: courts.map((c) => ({ W: c.W, rise: c.rise, goal: c.goal })),
      contact: U.uCSOn.value ? { matrix: U.uCSMatrix.value.toArray() } : null,
    }),
  };
}
