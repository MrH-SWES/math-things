// mirrorOneCube.js — Standalone Three.js ES Module (Math Things. · Prime Altar)
// Beveled bright architectural plate-mirror 1-cube with mobile-safe on-demand CubeCamera.
// The probe sees a reflection-layer cavern (bright skylights + front wall) so every side — +Z included — mirrors a lit room
// instead of the near-black scene background.
// Usage:
//   import { createMirrorOneCube } from './mirrorOneCube.js';
//   const oneCube = createMirrorOneCube(THREE, { finish: 'mirror', allSides: false });
//   scene.add(oneCube.group);
//   oneCube.updateReflection(renderer, scene); // call once after scene setup, or when scene changes

export function createMirrorOneCube(THREE, options = {}) {
  const {
    size = 1,
    finish = 'mirror',          // 'mirror' | 'smoked' | 'architectural' | 'silver'
    allSides = false,           // true = etch '1' on all 4 vertical sides
    etchOpacity = 0.88,
    bevelDepth = 0.045,
    cubeMapSize = 256,          // 256 is crisp & mobile/Chromebook-safe
    reflectionLayer = 1,        // optional layer for reflection-only objects (e.g. Watcher)
  } = options;

  const FINISHES = {
    mirror:        { color: 0xcfd7de, metalness: 0.98, roughness: 0.02, envIntensity: 1.8 },
    smoked:        { color: 0x6f767d, metalness: 0.94, roughness: 0.05, envIntensity: 1.25 },
    architectural: { color: 0x9aa3ab, metalness: 0.97, roughness: 0.03, envIntensity: 1.45 },
    silver:        { color: 0xd8e0e6, metalness: 1.00, roughness: 0.015, envIntensity: 1.65 },
  };
  const preset = FINISHES[finish] || FINISHES.mirror;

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

  // ── Reflection-only architectural cavern (layer `reflectionLayer`; the main camera never renders it) ──
  // Bright vertical gradient dome + overhead skylights + a lit front wall behind the viewer (+Z), so no direction is ever black.
  const reflectionRig = new THREE.Group();
  reflectionRig.name = 'MirrorReflectionRig';
  const rigMats = [];
  const rigGeos = [];
  function addRigMesh(geo, mat, pos, rot) {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(...pos);
    if (rot) m.rotation.set(...rot);
    m.layers.set(reflectionLayer === null ? 0 : reflectionLayer);
    reflectionRig.add(m);
    rigGeos.push(geo);
    rigMats.push(mat);
    return m;
  }
  function makeDomeTexture() {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 256;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 256);   // top of canvas = zenith
    g.addColorStop(0.00, '#f2f7ff');
    g.addColorStop(0.22, '#b9c8dc');
    g.addColorStop(0.50, '#6f8099');
    g.addColorStop(0.78, '#39485c');
    g.addColorStop(1.00, '#26303e');                    // floor bounce: dark but never #07090c
    x.fillStyle = g;
    x.fillRect(0, 0, 16, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function makeWallTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#8c9cb4';
    x.fillRect(0, 0, 256, 128);
    x.fillStyle = '#fbfdff';                            // tall bright clerestory windows
    for (let i = 0; i < 5; i++) x.fillRect(14 + i * 48, 16, 30, 70);
    x.fillStyle = '#4a586c';                            // piers + plinth give the reflection hard contrast
    x.fillRect(0, 100, 256, 28);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  addRigMesh(new THREE.SphereGeometry(40, 24, 12), new THREE.MeshBasicMaterial({ map: makeDomeTexture(), side: THREE.BackSide, toneMapped: false }));
  const skyMat = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(3.2), side: THREE.DoubleSide, toneMapped: false });
  // overhead skylights (rotation x = +90° faces the plane down toward the cube)
  addRigMesh(new THREE.PlaneGeometry(22, 5), skyMat(), [0, 17, 0], [Math.PI / 2, 0, 0]);
  addRigMesh(new THREE.PlaneGeometry(5, 18), skyMat(), [-11, 16, -2], [Math.PI / 2, 0, 0]);
  addRigMesh(new THREE.PlaneGeometry(5, 18), skyMat(), [11, 16, -2], [Math.PI / 2, 0, 0]);
  // front wall behind the viewer (+Z), facing the cube
  addRigMesh(new THREE.PlaneGeometry(34, 17), new THREE.MeshBasicMaterial({ map: makeWallTexture(), side: THREE.DoubleSide, toneMapped: false }), [0, 4, 21], [0, Math.PI, 0]);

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
    color: 0xdfe8ee,
    metalness: 0.9,
    roughness: 0.05,
    ior: 1.52,
    reflectivity: 0.9,
    envMap: cubeRenderTarget.texture,
    envMapIntensity: 1.6,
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
    if (reflectionRig.parent !== scene) scene.add(reflectionRig);
    group.getWorldPosition(reflectionRig.position);          // centre the cavern on the probe
    group.visible = false;
    cubeCamera.update(renderer, scene);
    group.visible = true;
  }

  function dispose() {
    cubeRenderTarget.dispose();
    if (reflectionRig.parent) reflectionRig.parent.remove(reflectionRig);
    rigGeos.forEach((g) => g.dispose());
    rigMats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
    plateGeo.dispose();
    coreMesh.geometry.dispose();
    coreMat.dispose();
    edgeGlassMat.dispose();
    plainMirrorMat.dispose();
    etchedMirrorMat.dispose();
    Object.values(etchedMaps).forEach((t) => t.dispose());
  }

  return { group, cubeCamera, reflectionRig, updateReflection, dispose };
}
