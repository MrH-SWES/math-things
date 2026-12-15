// mirrorOneCube.js — Standalone Three.js ES Module (Math Things. · Prime Altar)
// Beveled smoked architectural plate-mirror 1-cube with mobile-safe on-demand CubeCamera.
// Usage:
//   import { createMirrorOneCube } from './mirrorOneCube.js';
//   const oneCube = createMirrorOneCube(THREE, { finish: 'smoked', allSides: false });
//   scene.add(oneCube.group);
//   oneCube.updateReflection(renderer, scene); // call once after scene setup, or when scene changes

export function createMirrorOneCube(THREE, options = {}) {
  const {
    size = 1,
    finish = 'smoked',          // 'smoked' | 'architectural' | 'silver'
    allSides = false,           // true = etch '1' on all 4 vertical sides
    etchOpacity = 0.88,
    bevelDepth = 0.045,
    cubeMapSize = 256,          // 256 is crisp & mobile/Chromebook-safe
    reflectionLayer = 1,        // optional layer for reflection-only objects (e.g. Watcher)
  } = options;

  const FINISHES = {
    smoked:        { color: 0x6f767d, metalness: 0.94, roughness: 0.05, envIntensity: 1.25 },
    architectural: { color: 0x9aa3ab, metalness: 0.97, roughness: 0.03, envIntensity: 1.45 },
    silver:        { color: 0xd8e0e6, metalness: 1.00, roughness: 0.015, envIntensity: 1.65 },
  };
  const preset = FINISHES[finish] || FINISHES.smoked;

  const group = new THREE.Group();
  group.name = 'MirrorOneCube';

  const cubeRenderTarget = new THREE.WebGLCubeRenderTarget(cubeMapSize, {
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    type: THREE.HalfFloatType,
  });
  const cubeCamera = new THREE.CubeCamera(0.05, 80, cubeRenderTarget);
  cubeCamera.layers.enable(0);
  if (reflectionLayer !== null) cubeCamera.layers.enable(reflectionLayer);
  group.add(cubeCamera);

  function createEtchedTextures() {
    const res = 1024;
    const makeCanvas = () => {
      const c = document.createElement('canvas');
      c.width = res;
      c.height = res;
      return [c, c.getContext('2d')];
    };

    const [colC, colCtx] = makeCanvas();
    const [rghC, rghCtx] = makeCanvas();
    const [metC, metCtx] = makeCanvas();
    const [bmpC, bmpCtx] = makeCanvas();

    const baseHex = `#${preset.color.toString(16).padStart(6, '0')}`;
    colCtx.fillStyle = baseHex;
    colCtx.fillRect(0, 0, res, res);

    const baseR = Math.round(preset.roughness * 255);
    rghCtx.fillStyle = `rgb(${baseR},${baseR},${baseR})`;
    rghCtx.fillRect(0, 0, res, res);

    const baseM = Math.round(preset.metalness * 255);
    metCtx.fillStyle = `rgb(${baseM},${baseM},${baseM})`;
    metCtx.fillRect(0, 0, res, res);

    bmpCtx.fillStyle = '#808080';
    bmpCtx.fillRect(0, 0, res, res);

    const drawGlyph = (ctx, fill, stroke, lineWidth = 0) => {
      ctx.save();
      ctx.font = '800 540px "Lexend", system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (lineWidth > 0 && stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.lineJoin = 'round';
        ctx.strokeText('1', res / 2, res / 2 + 18);
      }
      ctx.fillStyle = fill;
      ctx.fillText('1', res / 2, res / 2 + 18);
      ctx.restore();
    };

    drawGlyph(colCtx, `rgba(226, 234, 240, ${etchOpacity})`, 'rgba(35, 42, 48, 0.55)', 10);
    drawGlyph(rghCtx, 'rgb(218, 218, 218)', 'rgb(160, 160, 160)', 8);
    drawGlyph(metCtx, 'rgb(38, 38, 38)', 'rgb(90, 90, 90)', 8);
    drawGlyph(bmpCtx, '#525252', '#a8a8a8', 10);

    const toTex = (canvas, isColor = false) => {
      const t = new THREE.CanvasTexture(canvas);
      if (isColor) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.needsUpdate = true;
      return t;
    };

    return {
      map: toTex(colC, true),
      roughnessMap: toTex(rghC),
      metalnessMap: toTex(metC),
      bumpMap: toTex(bmpC),
    };
  }

  const etchedMaps = createEtchedTextures();

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e11,
    roughness: 0.85,
    metalness: 0.15,
  });

  const edgeGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x2b4c46,
    metalness: 0.15,
    roughness: 0.08,
    transmission: 0.35,
    ior: 1.52,
    reflectivity: 0.9,
    envMap: cubeRenderTarget.texture,
    envMapIntensity: 1.1,
  });

  const plainMirrorMat = new THREE.MeshPhysicalMaterial({
    color: preset.color,
    metalness: preset.metalness,
    roughness: preset.roughness,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMap: cubeRenderTarget.texture,
    envMapIntensity: preset.envIntensity,
  });

  const etchedMirrorMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: etchedMaps.map,
    roughnessMap: etchedMaps.roughnessMap,
    metalnessMap: etchedMaps.metalnessMap,
    bumpMap: etchedMaps.bumpMap,
    bumpScale: 0.008,
    metalness: 1.0,
    roughness: 1.0,
    clearcoat: 0.65,
    clearcoatRoughness: 0.08,
    envMap: cubeRenderTarget.texture,
    envMapIntensity: preset.envIntensity,
  });

  const coreSize = size * 0.91;
  const coreMesh = new THREE.Mesh(new THREE.BoxGeometry(coreSize, coreSize, coreSize), coreMat);
  group.add(coreMesh);

  const plateSpan = size * 0.91;
  const plateThickness = size * 0.025;
  const bevel = size * bevelDepth;

  const shape = new THREE.Shape();
  const half = (plateSpan - bevel * 2) / 2;
  shape.moveTo(-half, -half);
  shape.lineTo(half, -half);
  shape.lineTo(half, half);
  shape.lineTo(-half, half);
  shape.closePath();

  const plateGeo = new THREE.ExtrudeGeometry(shape, {
    depth: plateThickness,
    bevelEnabled: true,
    bevelThickness: bevel * 0.45,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  plateGeo.center();

  const pos = plateGeo.attributes.position;
  const uv = plateGeo.attributes.uv;
  const invSpan = 1 / plateSpan;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * invSpan + 0.5, pos.getY(i) * invSpan + 0.5);
  }
  uv.needsUpdate = true;

  const offset = size / 2 - plateThickness * 0.65;
  const faces = [
    { pos: [0, 0, offset],  rot: [0, 0, 0],            etched: true },
    { pos: [0, 0, -offset], rot: [0, Math.PI, 0],      etched: allSides },
    { pos: [offset, 0, 0],  rot: [0, Math.PI / 2, 0],  etched: allSides },
    { pos: [-offset, 0, 0], rot: [0, -Math.PI / 2, 0], etched: allSides },
    { pos: [0, offset, 0],  rot: [-Math.PI / 2, 0, 0], etched: false },
    { pos: [0, -offset, 0], rot: [Math.PI / 2, 0, 0],  etched: false },
  ];

  faces.forEach(({ pos: p, rot: r, etched }) => {
    const faceMat = etched ? etchedMirrorMat : plainMirrorMat;
    const plate = new THREE.Mesh(plateGeo, [faceMat, edgeGlassMat]);
    plate.position.set(...p);
    plate.rotation.set(...r);
    plate.castShadow = true;
    plate.receiveShadow = true;
    group.add(plate);
  });

  function updateReflection(renderer, scene) {
    group.visible = false;
    cubeCamera.update(renderer, scene);
    group.visible = true;
  }

  function dispose() {
    cubeRenderTarget.dispose();
    plateGeo.dispose();
    coreMesh.geometry.dispose();
    coreMat.dispose();
    edgeGlassMat.dispose();
    plainMirrorMat.dispose();
    etchedMirrorMat.dispose();
    Object.values(etchedMaps).forEach((t) => t.dispose());
  }

  return { group, cubeCamera, updateReflection, dispose };
}
