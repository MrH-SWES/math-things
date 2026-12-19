// compositeBlock.js — Standalone Three.js ES Module (Math Things. · Prime Altar)
// Heavy machined Pizza Steel / Brushed Aluminum composite block with front seams parting around
// high-legibility Enamel Inlay numerals and left-edge Bead Hinges.
// Usage:
//   import { createCompositeBlock } from './compositeBlock.js';
//   const obelisk = createCompositeBlock(THREE, { value: 12, units: 12, finish: 'steel' });
//   scene.add(obelisk.group);
//   // In your animation loop:
//   obelisk.update(elapsedSeconds);

export function createCompositeBlock(THREE, options = {}) {
  const {
    value = 12,
    units = 12,               // 1 = trinket, 4 = segment, 12 = obelisk
    unitSize = 1.0,
    finish = 'steel',         // 'steel' | 'aluminum' | 'bead'
    numeralStyle = 'enamel',  // 'enamel' | 'laser' | 'brass'
    allSides = false,
    showHinges = true,
    greenHandle = true,
    seamMargin = 0.08,
    seamDepth = 1.0,
  } = options;

  const FINISHES = {
    steel:    { base: '#434a54', grain: 0.14, metalness: 0.88, roughness: 0.36 },
    aluminum: { base: '#9aa4b0', grain: 0.12, metalness: 0.92, roughness: 0.28 },
    bead:     { base: '#707985', grain: 0.10, metalness: 0.94, roughness: 0.24 },
  };
  const NUM_STYLES = {
    enamel: { fill: '#edf2f7', rim: '#161a20', rough: 215, metal: 20, emissive: '#cfd8e3', emissiveIntensity: 0.16 },
    laser:  { fill: '#dbe4ee', rim: '#1a2028', rough: 145, metal: 185, emissive: '#b8c4d4', emissiveIntensity: 0.10 },
    brass:  { fill: '#e2bd74', rim: '#231b0e', rough: 120, metal: 215, emissive: '#c49b4f', emissiveIntensity: 0.10 },
  };

  const preset = FINISHES[finish] || FINISHES.steel;
  const nStyle = NUM_STYLES[numeralStyle] || NUM_STYLES.enamel;

  const group = new THREE.Group();
  group.name = `CompositeBlock_${value}`;

  const W = unitSize;
  const H = unitSize * units;
  const D = unitSize;

  // --- Procedural full-height face maps with unit seams parting cleanly around numeral ---
  function buildFaceTextures(includeNumeral) {
    const texW = 512;
    const texH = Math.min(4096, Math.max(512, units * 256));

    const makeCanvas = () => {
      const c = document.createElement('canvas');
      c.width = texW;
      c.height = texH;
      return [c, c.getContext('2d')];
    };

    const [colC, colCtx] = makeCanvas();
    const [rghC, rghCtx] = makeCanvas();
    const [metC, metCtx] = makeCanvas();
    const [bmpC, bmpCtx] = makeCanvas();
    const [emiC, emiCtx] = makeCanvas();

    colCtx.fillStyle = preset.base;
    colCtx.fillRect(0, 0, texW, texH);

    const baseR = Math.round(preset.roughness * 255);
    rghCtx.fillStyle = `rgb(${baseR},${baseR},${baseR})`;
    rghCtx.fillRect(0, 0, texW, texH);

    const baseM = Math.round(preset.metalness * 255);
    metCtx.fillStyle = `rgb(${baseM},${baseM},${baseM})`;
    metCtx.fillRect(0, 0, texW, texH);

    bmpCtx.fillStyle = '#808080';
    bmpCtx.fillRect(0, 0, texW, texH);

    emiCtx.fillStyle = '#000000';
    emiCtx.fillRect(0, 0, texW, texH);

    // Directional horizontal brushed metal grain
    for (let y = 0; y < texH; y += 2) {
      const v = (Math.random() - 0.5) * 255 * preset.grain;
      const alpha = Math.abs(v) / 255;
      colCtx.fillStyle = v > 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      colCtx.fillRect(0, y, texW, 2);
      bmpCtx.fillStyle = v > 0 ? `rgba(255,255,255,${alpha * 0.45})` : `rgba(0,0,0,${alpha * 0.45})`;
      bmpCtx.fillRect(0, y, texW, 1);
    }

    // Measure numeral bounding box so intersecting seams part cleanly around it
    const text = String(value);
    const fontSize = text.length >= 3 ? 170 : text.length === 2 ? 225 : 270;
    const fontStr = `800 ${fontSize}px "Lexend", system-ui, sans-serif`;
    colCtx.font = fontStr;
    const metrics = colCtx.measureText(text);
    const padX = texW * seamMargin;
    const textHalfW = metrics.width / 2 + padX;
    // The canvas and physical face have different aspect ratios. Pre-scale
    // only the engraving so a copied numeral stays square at every height.
    const glyphScale = texH / (texW * units);
    const textHalfH = (fontSize * 0.46 + 18) * glyphScale;
    const cx = texW / 2;
    const cy = texH / 2;

    // Draw horizontal machined unit seams across the face
    if (units > 1) {
      const seamPx = Math.max(4, Math.round(6 * seamDepth));
      for (let u = 1; u < units; u++) {
        const sy = Math.round((u / units) * texH);
        const hitsNumeral = includeNumeral && Math.abs(sy - cy) < textHalfH;
        const segments = hitsNumeral
          ? [[0, Math.max(0, cx - textHalfW)], [Math.min(texW, cx + textHalfW), texW]]
          : [[0, texW]];

        for (const [x0, x1] of segments) {
          const span = x1 - x0;
          if (span <= 2) continue;
          colCtx.fillStyle = 'rgba(10, 12, 16, 0.88)';
          colCtx.fillRect(x0, sy - seamPx / 2, span, seamPx);
          colCtx.fillStyle = 'rgba(215, 225, 238, 0.24)';
          colCtx.fillRect(x0, sy + seamPx / 2, span, 2);

          bmpCtx.fillStyle = '#181818';
          bmpCtx.fillRect(x0, sy - seamPx / 2, span, seamPx);
          bmpCtx.fillStyle = '#b4b4b4';
          bmpCtx.fillRect(x0, sy + seamPx / 2, span, 2);

          rghCtx.fillStyle = 'rgb(225,225,225)';
          rghCtx.fillRect(x0, sy - seamPx / 2, span, seamPx);

          metCtx.fillStyle = 'rgb(45,45,45)';
          metCtx.fillRect(x0, sy - seamPx / 2, span, seamPx);
        }
      }
    }

    // CNC-engraved high-legibility numeral
    if (includeNumeral) {
      const drawText = (ctx, fill, stroke, lw = 0) => {
        ctx.save();
        ctx.translate(0, cy);
        ctx.scale(1, glyphScale);
        ctx.font = fontStr;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (lw > 0 && stroke) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = lw;
          ctx.lineJoin = 'round';
          ctx.strokeText(text, cx, 8);
        }
        ctx.fillStyle = fill;
        ctx.fillText(text, cx, 8);
        ctx.restore();
      };

      drawText(colCtx, nStyle.fill, nStyle.rim, 14);
      drawText(rghCtx, `rgb(${nStyle.rough},${nStyle.rough},${nStyle.rough})`, 'rgb(95,95,95)', 12);
      drawText(metCtx, `rgb(${nStyle.metal},${nStyle.metal},${nStyle.metal})`, 'rgb(140,140,140)', 12);
      drawText(bmpCtx, '#3a3a3a', '#c8c8c8', 12);
      drawText(emiCtx, nStyle.emissive, null, 0);
    }

    const toTex = (c, isColor = false) => {
      const t = new THREE.CanvasTexture(c);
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
      emissiveMap: toTex(emiC, true),
    };
  }

  const frontMaps = buildFaceTextures(true);
  const plainMaps = buildFaceTextures(false);

  const makeMat = (maps, withEmissive) =>
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: maps.map,
      roughnessMap: maps.roughnessMap,
      metalnessMap: maps.metalnessMap,
      bumpMap: maps.bumpMap,
      bumpScale: 0.015,
      emissive: withEmissive ? new THREE.Color(nStyle.emissive) : new THREE.Color(0x000000),
      emissiveMap: withEmissive ? maps.emissiveMap : null,
      emissiveIntensity: withEmissive ? nStyle.emissiveIntensity : 0,
      metalness: 1.0,
      roughness: 1.0,
    });

  const numMat = makeMat(frontMaps, true);
  const plainMat = makeMat(plainMaps, false);

  const bodyGeo = new THREE.BoxGeometry(W, H, D);
  const materials = [
    allSides ? numMat : plainMat, // +X
    allSides ? numMat : plainMat, // -X
    plainMat,                     // +Y
    plainMat,                     // -Y
    numMat,                       // +Z (front)
    allSides ? numMat : plainMat, // -Z
  ];
  const bodyMesh = new THREE.Mesh(bodyGeo, materials);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // --- Horizontal Left-Edge Bead Hinges at proper divisors (counted down from top) ---
  const hingeMat = new THREE.MeshStandardMaterial({
    color: 0xbac4d0,
    metalness: 0.94,
    roughness: 0.22,
  });
  const hingeGeo = new THREE.CylinderGeometry(W * 0.085, W * 0.085, D * 0.94, 24);
  hingeGeo.rotateX(Math.PI / 2);

  if (showHinges && units > 1) {
    for (let d = 2; d < units; d++) {
      if (units % d !== 0) continue;
      const yFromTop = H / 2 - d * unitSize;
      const pin = new THREE.Mesh(hingeGeo, hingeMat);
      pin.position.set(-W / 2 - W * 0.015, yFromTop, 0);
      pin.castShadow = true;
      group.add(pin);
    }
  }

  // --- Breathing Green Top-Edge Handle Cue ---
  let handleMat = null;
  if (greenHandle) {
    handleMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: new THREE.Color(0x22c55e),
      emissiveIntensity: 1.4,
      roughness: 0.3,
      metalness: 0.1,
    });
    const handleGeo = new THREE.BoxGeometry(W * 0.84, 0.035, 0.035);
    const handleBar = new THREE.Mesh(handleGeo, handleMat);
    handleBar.position.set(0, H / 2 + 0.01, D / 2 - 0.02);
    group.add(handleBar);
  }

  function update(elapsed) {
    if (handleMat) {
      handleMat.emissiveIntensity = 0.8 + 0.9 * (0.5 + 0.5 * Math.sin(elapsed * 2.4));
    }
  }

  function dispose() {
    bodyGeo.dispose();
    hingeGeo.dispose();
    numMat.dispose();
    plainMat.dispose();
    hingeMat.dispose();
    if (handleMat) handleMat.dispose();
    Object.values(frontMaps).forEach((t) => t.dispose());
    Object.values(plainMaps).forEach((t) => t.dispose());
  }

  return { group, update, dispose };
}
