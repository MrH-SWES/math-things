// The floor's stone and its light, worked out once and kept in textures.
//
// The floor covers the whole screen, so whatever it computes is computed for every
// pixel of every frame. Scattering the terrazzo's chips means searching the cells
// around each pixel, and lighting it means a full physical material. Both used to
// run per pixel, which stalled classroom laptops, tablets and phones. Nothing about
// them changes from frame to frame, so they are drawn once here:
//
//   chips  a square of large chips and a square of small ones, each a tile. Every slab reads
//          them from its own offset, so no slab repeats its neighbour, and the joints
//          between slabs hide the cuts. Pulled back, each fades to the stone's average.
//   light  the room's sun, sky and studio on flat stone, for every direction it can be
//          seen from. Three's own material fills it in, so it matches the tools' light.
//   noise  one tile of random values for the broad clouding.
//
// `refresh` redraws them for a finish, or after the browser takes the graphics away.
import * as THREE from 'three';

const TILES = [5, 2.5]; // Garden units covered by each square of chips, large then small; a slab is 5
export const SLABS = 100; // slab offsets repeat after this many: 500 units, the fine origin's step
const CHIPS = 1024, LIGHT = 128, NOISE = 64;

export const HASH = /* glsl */ `
float archHash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 archHash2(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
`;

// The upper half of all directions, laid flat on a square: even steps in height near the
// horizon, where polished stone changes fastest. `e` runs from -1 to 1.
const OPEN = /* glsl */ `
vec3 stoneView(vec2 e){ vec2 t = vec2(e.x + e.y, e.x - e.y) * 0.5; return normalize(vec3(t, max(1.0 - abs(t.x) - abs(t.y), 0.0))); }
`;
// What the floor's shader needs. `v` points from the stone to the eye.
export const STONE = /* glsl */ `
uniform sampler2D uChips, uGrains, uLight, uNoise;
uniform vec4 uChipMean, uGrainMean, uChipFade;
// Up close, the chips. Pulled back, their average, so the floor stays calm behind the math.
vec4 stoneLayer(sampler2D tile, vec4 mean, vec2 fade, vec2 uv, vec2 dx, vec2 dy, float foot){
  if (foot >= fade.y) return mean;
  return mix(textureGrad(tile, uv, dx, dy), mean, smoothstep(fade.x, fade.y, foot));
}
vec3 stoneChips(vec3 col, vec2 p, vec2 slab, vec2 dx, vec2 dy, float foot){
  vec4 c = stoneLayer(uChips, uChipMean, uChipFade.xy, p * ${(1 / TILES[0]).toFixed(4)} + archHash2(slab + 3.1), dx * ${(1 / TILES[0]).toFixed(4)}, dy * ${(1 / TILES[0]).toFixed(4)}, foot);
  col = col * (1.0 - c.a) + c.rgb;
  c = stoneLayer(uGrains, uGrainMean, uChipFade.zw, p * ${(1 / TILES[1]).toFixed(4)} + archHash2(slab + 53.7), dx * ${(1 / TILES[1]).toFixed(4)}, dy * ${(1 / TILES[1]).toFixed(4)}, foot);
  return col * (1.0 - c.a) + c.rgb;
}
// Smooth value noise in one read: the sampler does the blending.
float stoneNoise(vec2 p){
  vec2 i = floor(p), f = p - i;
  return textureLod(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / ${NOISE.toFixed(1)}, 0.0).r;
}
void stoneLight(vec3 v, out vec3 sheen, out vec3 lit){
  vec2 p = v.xy / (abs(v.x) + abs(v.y) + max(v.z, 0.0));
  vec2 uv = (vec2(p.x + p.y, p.x - p.y) * 0.5 + 0.5) * ${((LIGHT - 1) / LIGHT).toFixed(6)} + ${(0.5 / LIGHT).toFixed(6)};
  uv.x *= 0.5;
  sheen = textureLod(uLight, uv, 0.0).rgb;
  lit = max(textureLod(uLight, uv + vec2(0.5, 0.0), 0.0).rgb - sheen, 0.0);
}
`;

export function createStone({ renderer, scene, hemi, sun, sunDir }) {
  const camera = new THREE.OrthographicCamera(0, 2, 1, 0, 0, 2);
  camera.position.z = 1;

  // ── Chips ── irregular chips in two sizes, coverage in alpha, colour already multiplied by it.
  const [chips, grains] = TILES.map(() => new THREE.WebGLRenderTarget(CHIPS, CHIPS, {
    colorSpace: THREE.SRGBColorSpace,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: Math.min(4, renderer.capabilities.getMaxAnisotropy()),
    depthBuffer: false,
  }));
  const chipMat = new THREE.ShaderMaterial({
    uniforms: {
      uFleck: { value: [0, 1, 2, 3].map(() => new THREE.Color()) },
      uCells: { value: 1 },
      uAmount: { value: 0 },
      uSeed: { value: 0 },
    },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy * 2.0 - 1.0, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      ${HASH}
      uniform vec3 uFleck[4];
      uniform float uCells, uAmount, uSeed;
      varying vec2 vP;
      void main(){
        vec2 q = vP * uCells, i = floor(q), f = q - i;
        float F1 = 9.0, F2 = 9.0; vec2 id = vec2(0.0);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(float(x), float(y));
          vec2 cell = mod(i + g, uCells) + uSeed;
          vec2 r = g + archHash2(cell) * 0.9 - f;
          float d = dot(r, r);
          if (d < F1) { F2 = F1; F1 = d; id = cell; } else if (d < F2) F2 = d;
        }
        float aa = uCells * ${(1 / CHIPS).toFixed(8)};
        float chip = smoothstep(0.16 - aa, 0.16 + aa, sqrt(F2) - sqrt(F1)) * step(archHash(id + 7.3), uAmount);
        float pick = archHash(id + 19.1);
        vec3 col = pick < 0.5 ? uFleck[0] : pick < 0.78 ? uFleck[1] : pick < 0.93 ? uFleck[2] : uFleck[3];
        gl_FragColor = vec4(min(col * (0.9 + 0.2 * archHash(id + 3.7)), 1.0) * chip, chip);
      }`,
  });
  const chipScene = new THREE.Scene();
  const sheet = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
  const chipMesh = new THREE.Mesh(sheet, chipMat);
  chipMesh.frustumCulled = false;
  chipScene.add(chipMesh);

  // ── Light ── the same flat stone twice: black on the left (only its sheen), white on the
  // right (sheen and full diffuse light). Any stone colour lies in between.
  const light = new THREE.WebGLRenderTarget(LIGHT * 2, LIGHT, { type: THREE.HalfFloatType, depthBuffer: false });
  const lightScene = new THREE.Scene();
  const lamp = new THREE.DirectionalLight(sun.color, sun.intensity);
  lamp.position.copy(sunDir);
  lightScene.add(hemi.clone(), lamp);
  const viewLine = /vec3 geometryViewDir = [^;]+;/;
  const slabs = [0x000000, 0xffffff].map((color, i) => {
    const mat = new THREE.MeshStandardMaterial({ color, metalness: 0, toneMapped: false, depthTest: false, depthWrite: false });
    mat.onBeforeCompile = (shader) => {
      const lights = THREE.ShaderChunk.lights_fragment_begin;
      if (!viewLine.test(lights)) throw new Error('stone.js: three.js moved geometryViewDir');
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSpot;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvSpot = position.xy;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSpot;\n' + OPEN)
        .replace(
          '#include <lights_fragment_begin>',
          lights.replace(viewLine, `vec3 geometryViewDir = stoneView((vSpot * ${LIGHT.toFixed(1)} - 0.5) / ${(LIGHT - 1).toFixed(1)} * 2.0 - 1.0);`),
        );
    };
    mat.customProgramCacheKey = () => 'garden-stone-light';
    const mesh = new THREE.Mesh(sheet, mat);
    mesh.position.x = i;
    mesh.frustumCulled = false;
    lightScene.add(mesh);
    return mat;
  });

  // ── Noise ── the same values every time the Garden opens.
  const values = new Uint8Array(NOISE * NOISE);
  for (let i = 0, seed = 20261221; i < values.length; i++) values[i] = ((seed = (seed * 16807) % 2147483647) / 2147483647) * 256;
  const noise = new THREE.DataTexture(values, NOISE, NOISE, THREE.RedFormat);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.minFilter = noise.magFilter = THREE.LinearFilter;
  noise.needsUpdate = true;

  function into(target, what) {
    const before = renderer.getRenderTarget(),
      clear = renderer.autoClear;
    renderer.autoClear = false; // both passes cover every texel
    renderer.setRenderTarget(target);
    what();
    renderer.setRenderTarget(before);
    renderer.autoClear = clear;
  }
  const borrow = () => {
    lightScene.environment = scene.environment;
    lightScene.environmentIntensity = scene.environmentIntensity;
    lightScene.environmentRotation.copy(scene.environmentRotation);
  };

  const uniforms = {
    uChips: { value: chips.texture },
    uGrains: { value: grains.texture },
    uLight: { value: light.texture },
    uNoise: { value: noise },
    uChipMean: { value: new THREE.Vector4() },
    uGrainMean: { value: new THREE.Vector4() },
    uChipFade: { value: new THREE.Vector4() },
  };
  // How much of the floor a layer covers on average, as a share of its amount.
  const COVER = 0.42, SHARE = [0.5, 0.28, 0.15, 0.07];
  return {
    uniforms,
    refresh(f) {
      const u = chipMat.uniforms;
      f.fleck.forEach((c, i) => u.uFleck.value[i].set(c));
      const mean = [0, 1, 2].map((k) => u.uFleck.value.reduce((sum, c, i) => sum + c.toArray()[k] * SHARE[i], 0));
      const fade = [];
      for (const [i, target] of [chips, grains].entries()) {
        const scale = f.chipScale[i], amount = f.chipAmount * (i ? 1 : 0.75);
        // A whole number of cells across the tile, or its edges would not meet.
        u.uCells.value = Math.round(TILES[i] / scale);
        u.uAmount.value = amount;
        u.uSeed.value = i * 131;
        into(target, () => renderer.render(chipScene, camera));
        const cover = amount * COVER;
        (i ? uniforms.uGrainMean : uniforms.uChipMean).value.set(...mean.map((v) => v * cover), cover);
        // Gone by the time a chip is only a few pixels wide.
        fade.push(0.05 * scale, 0.16 * scale);
      }
      uniforms.uChipFade.value.set(...fade);
      for (const m of slabs) m.roughness = f.rough;
      lamp.position.copy(sunDir);
      borrow();
      into(light, () => renderer.render(lightScene, camera));
    },
    // The room's light has turned. The chips are the same; only the light tile is drawn again.
    relight() {
      lamp.position.copy(sunDir);
      borrow();
      into(light, () => renderer.render(lightScene, camera));
    },
    // Hand the shaders to the driver without waiting for them.
    compile() {
      borrow();
      const jobs = [];
      into(chips, () => jobs.push(renderer.compileAsync(chipScene, camera)));
      into(light, () => jobs.push(renderer.compileAsync(lightScene, camera)));
      return Promise.all(jobs);
    },
  };
}
