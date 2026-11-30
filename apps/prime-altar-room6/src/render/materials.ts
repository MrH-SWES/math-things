import {
  CanvasTexture,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  type WebGLRenderer,
} from 'three';

/** Local, deterministic machining and mineral fields. No runtime image fetches. */
function noise(seed: number): () => number {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** Smooth periodic lattice noise; broad mineral variation must never form stripes. */
function field(cells: number, random: () => number): (x: number, y: number) => number {
  const samples = Array.from({ length: cells * cells }, () => random() - 0.5);
  const at = (x: number, y: number) => samples[(y % cells) * cells + (x % cells)];
  return (x, y) => {
    const sx = x * cells;
    const sy = y * cells;
    const ix = Math.floor(sx);
    const iy = Math.floor(sy);
    const fx = sx - ix;
    const fy = sy - iy;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const lower = at(ix, iy) * (1 - u) + at(ix + 1, iy) * u;
    const upper = at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u;
    return lower * (1 - v) + upper * v;
  };
}

function texture(
  size: number,
  sample: (x: number, y: number) => number,
  anisotropy: number,
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  const pixels = context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const value = Math.max(0, Math.min(255, sample(x, y)));
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
      pixels.data[i + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  const result = new CanvasTexture(canvas);
  result.wrapS = result.wrapT = RepeatWrapping;
  result.anisotropy = anisotropy;
  return result;
}

export function createMaterials(renderer?: WebGLRenderer) {
  const filtering = Math.min(4, renderer?.capabilities.getMaxAnisotropy() ?? 1);
  const random = noise(0x6a17a);
  const striation = Array.from({ length: 512 }, () => random() - 0.5);
  const longVariation = field(8, random);
  // Striations follow local +Y, so the brushing rotates with each rigid segment.
  const grain = texture(512, (x, y) => (
    128 + striation[x] * 35
    + longVariation(x / 512, y / 512) * 4
    + (random() - 0.5) * 5
  ), filtering);
  grain.repeat.set(3, 1);
  const grainRoughness = texture(512, (x, y) => (
    240 + striation[x] * 9 + longVariation(x / 512, y / 512) * 3
  ), filtering);
  grainRoughness.repeat.copy(grain.repeat);

  const broad = field(4, random);
  const medium = field(17, random);
  const fine = field(71, random);
  const mineral = texture(512, (x, y) => (
    204 + broad(x / 512, y / 512) * 9
    + medium(x / 512, y / 512) * 7
    + fine(x / 512, y / 512) * 4
    + (random() - 0.5) * 7
    - (random() > 0.998 ? 16 : 0)
  ), filtering);
  mineral.repeat.set(1, 1);
  mineral.colorSpace = SRGBColorSpace;
  const pores = texture(512, (x, y) => (
    128 + medium(x / 512, y / 512) * 5
    + fine(x / 512, y / 512) * 10
    + (random() - 0.5) * 9
    - (random() > 0.997 ? 25 : 0)
  ), filtering);

  const stoneField = texture(256, (x, y) => (
    188 + broad(x / 256, y / 256) * 6
    + medium(x / 256, y / 256) * 3
    + (random() - 0.5) * 4
  ), filtering);
  stoneField.repeat.set(1, 1);

  const steel = new MeshPhysicalMaterial({
    name: 'composite / satin longitudinal steel',
    color: 0xb9bcbe,
    metalness: 0.98,
    roughness: 0.37,
    roughnessMap: grainRoughness,
    bumpMap: grain,
    bumpScale: 0.00055,
    anisotropy: 0.28,
    anisotropyRotation: Math.PI / 2,
    envMapIntensity: 1.15,
  });
  const polished = new MeshPhysicalMaterial({
    name: 'hinge / polished pin steel',
    color: 0xdce0e2,
    metalness: 1,
    roughness: 0.12,
    envMapIntensity: 1.3,
  });
  const mirror = new MeshPhysicalMaterial({
    name: 'identity / pristine polished stainless',
    color: 0xf2f3f4,
    metalness: 1,
    roughness: 0.035,
    envMapIntensity: 1,
  });
  const concrete = new MeshStandardMaterial({
    name: 'architecture / cast concrete',
    color: 0x92918c,
    map: mineral,
    bumpMap: pores,
    bumpScale: 0.009,
    roughness: 0.92,
    metalness: 0,
  });
  const stone = new MeshStandardMaterial({
    name: 'altar / honed black stone',
    color: 0x252a2c,
    bumpMap: stoneField,
    bumpScale: 0.003,
    roughnessMap: stoneField,
    roughness: 0.58,
    metalness: 0.18,
    envMapIntensity: 0.6,
  });
  const darkMetal = new MeshStandardMaterial({
    name: 'mechanism / blackened steel',
    color: 0x33393c,
    metalness: 0.88,
    roughness: 0.4,
    envMapIntensity: 0.85,
  });
  const engraving = new MeshStandardMaterial({
    name: 'engraving / occluded cut floor',
    color: 0x45494b,
    metalness: 0.82,
    roughness: 0.48,
    envMapIntensity: 0.5,
  });
  const textures: Texture[] = [grain, grainRoughness, mineral, pores, stoneField];
  const all = { steel, polished, concrete, stone, darkMetal, engraving, mirror };
  return {
    ...all,
    /** RGBA mip-chain estimate; renderer targets are accounted for separately. */
    textureBytes: textures.reduce((sum, item) => {
      const source = item.image as HTMLCanvasElement;
      return sum + source.width * source.height * 4 * 4 / 3;
    }, 0),
    dispose() {
      Object.values(all).forEach((material) => material.dispose());
      textures.forEach((item) => item.dispose());
    },
  };
}

export type RoomMaterials = ReturnType<typeof createMaterials>;
