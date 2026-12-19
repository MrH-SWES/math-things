// primeBlock.js — Standalone Three.js ES Module (Math Things. · Prime Altar)
// Frameless thick-glass containment cube/segment housing silky, ink-in-water billowing primal
// fluid fog (triple-nested 3D FBM domain warp, Beer-Lambert absorption, 1-step self-shadowing
// from the white-hot Lexend 800 numeral epicenter, pink/magenta & cyan/blue plumes with
// restrained white/red/purple accents, and barely-contained pressure swells).
// Usage:
//   import { createPrimeBlock } from './primeBlock.js';
//   const prime = createPrimeBlock(THREE, { value: 7, form: 'cube' });
//   scene.add(prime.group);
//   // In your animation loop:
//   prime.update(elapsedSeconds);

export function createPrimeBlock(THREE, options = {}) {
  const {
    value = 7,
    form = 'cube',         // 'cube' (1x1x1) | 'segment' (1xHx1)
    height = null,
    width = 1.0,
    diffusion = 1.0,       // cloud softness / plume billow scale
    tension = 0.85,        // containment pressure swell & micro-tremor intensity
    accentMix = 0.45,      // restrained white/crimson/purple accent strength
    includeLights = true,
  } = options;

  const isCube = form === 'cube';
  const blockW = width;
  const blockH = height !== null ? height : isCube ? width : Math.max(2, Number(value) || 3) * width;
  const blockD = width;

  const group = new THREE.Group();
  group.name = `PrimeBlock_${value}`;

  // Inner group for subtle barely-contained micro-tremor jitter
  const vesselGroup = new THREE.Group();
  group.add(vesselGroup);

  // --- Procedural Lightly-Seeded Thick Glass Maps ---
  function createSeededGlassMaps() {
    const size = 512;
    const rCanvas = document.createElement('canvas');
    rCanvas.width = size;
    rCanvas.height = size;
    const rCtx = rCanvas.getContext('2d');
    rCtx.fillStyle = 'rgb(18,18,18)';
    rCtx.fillRect(0, 0, size, size);

    const bCanvas = document.createElement('canvas');
    bCanvas.width = size;
    bCanvas.height = size;
    const bCtx = bCanvas.getContext('2d');
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 360; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const rad = 0.5 + Math.random() * 1.6;
      rCtx.fillStyle = 'rgba(115,115,115,0.40)';
      rCtx.beginPath();
      rCtx.arc(x, y, rad, 0, Math.PI * 2);
      rCtx.fill();

      bCtx.fillStyle = 'rgba(205,205,205,0.48)';
      bCtx.beginPath();
      bCtx.arc(x, y, rad, 0, Math.PI * 2);
      bCtx.fill();
    }

    const roughnessMap = new THREE.CanvasTexture(rCanvas);
    roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(bCanvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    return { roughnessMap, bumpMap };
  }

  const glassMaps = createSeededGlassMaps();

  // --- 48-Step 3D Volumetric Ink-in-Water Swirling Fluid Fog Shader ---
  const fogVertexShader = /* glsl */ `
    varying vec3 vLocalPos;
    void main() {
      vLocalPos = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;

  const fogFragmentShader = /* glsl */ `
    precision highp float;
    varying vec3 vLocalPos;

    uniform float uTime;
    uniform float uDiffusion;
    uniform float uTension;
    uniform float uAccentMix;
    uniform float uPressure;
    uniform vec3 uHalfExtents;
    uniform mat4 uInvModelMatrix;

    float hash(vec3 p) {
      p = fract(p * 0.3183099 + 0.1);
      p *= 17.0;
      return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
    }

    float noise(vec3 x) {
      vec3 i = floor(x);
      vec3 f = fract(x);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
            mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
        mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
            mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
        f.z
      );
    }

    float fbm(vec3 p) {
      float sum = 0.0;
      float amp = 0.52;
      float freq = 1.0;
      for (int i = 0; i < 4; i++) {
        sum += noise(p * freq) * amp;
        freq *= 2.03;
        amp *= 0.49;
      }
      return sum;
    }

    // Soft rounded-box containment mask so plumes press right up against all 6 glass walls
    float boxContain(vec3 q) {
      vec3 d = abs(q) - vec3(0.86 + uPressure * 0.08);
      float sdf = length(max(d, 0.0)) + min(max(d.x, max(d.y, d.z)), 0.0);
      return smoothstep(0.16, -0.18, sdf);
    }

    // IQ-style triple-nested domain-warped silky fluid fog density
    void sampleCloud(vec3 q, out float dens, out float warpField, out float swirlArm) {
      float r = length(q.xz);
      float a = atan(q.z, q.x);
      float twist = a + r * 2.4 - uTime * 0.38;
      vec3 sp = vec3(cos(twist) * r, q.y * 0.92, sin(twist) * r);

      float scale = 1.65 / max(0.55, uDiffusion);
      vec3 p = sp * scale;

      vec3 qWarp = vec3(
        fbm(p + vec3(0.0, uTime * 0.14, 0.0)),
        fbm(p + vec3(5.2, -uTime * 0.11, 1.3)),
        fbm(p + vec3(-2.8, 3.1, uTime * 0.13))
      );

      vec3 rWarp = vec3(
        fbm(p + 2.35 * qWarp + vec3(1.7, 9.2, -uTime * 0.16)),
        fbm(p + 2.35 * qWarp + vec3(8.3, 2.8, uTime * 0.12)),
        fbm(p + 2.35 * qWarp + vec3(-4.1, -3.5, 2.1))
      );

      float f = fbm(p + 1.85 * rWarp);
      swirlArm = 0.5 + 0.5 * cos(3.0 * (a + log(r + 0.18) * 1.9) - uTime * 0.48);
      float contain = boxContain(q);

      float billow = smoothstep(0.24, 0.84, f * (0.72 + 0.45 * swirlArm) + uPressure * 0.10);
      dens = billow * contain * (1.15 + uPressure * 0.45);
      warpField = rWarp.x;
    }

    vec2 intersectBox(vec3 ro, vec3 rd, vec3 rad) {
      vec3 m = 1.0 / rd;
      vec3 n = m * ro;
      vec3 k = abs(m) * rad;
      vec3 t1 = -n - k;
      vec3 t2 = -n + k;
      float tN = max(max(t1.x, t1.y), t1.z);
      float tF = min(min(t2.x, t2.y), t2.z);
      if (tN > tF || tF < 0.0) return vec2(-1.0);
      return vec2(max(tN, 0.0), tF);
    }

    void main() {
      vec3 ro = (uInvModelMatrix * vec4(cameraPosition, 1.0)).xyz;
      vec3 rd = normalize(vLocalPos - ro);
      vec2 hit = intersectBox(ro, rd, uHalfExtents);
      if (hit.x < 0.0) discard;

      const int STEPS = 48;
      float dt = (hit.y - hit.x) / float(STEPS);
      float t = hit.x + dt * 0.5;

      vec3 accum = vec3(0.0);
      float transmittance = 1.0;

      // Palette: silky rose-pink / magenta & electric cobalt / cyan, with deep plum shadows,
      // restrained crimson fold creases, and soft white-hot backlight.
      vec3 rosePink  = vec3(0.98, 0.24, 0.62);
      vec3 blushPink = vec3(1.00, 0.62, 0.80);
      vec3 cobalt    = vec3(0.14, 0.46, 0.98);
      vec3 cyanMist  = vec3(0.18, 0.86, 1.00);
      vec3 deepPlum  = vec3(0.18, 0.05, 0.28);
      vec3 crimson   = vec3(0.88, 0.10, 0.24);
      vec3 hotWhite  = vec3(1.00, 0.96, 0.98);

      for (int i = 0; i < STEPS; i++) {
        vec3 p = ro + rd * t;
        vec3 q = p / uHalfExtents;

        float dens, warpField, swirlArm;
        sampleCloud(q, dens, warpField, swirlArm);

        if (dens > 0.01) {
          // 1-step volumetric self-shadowing toward the numeral epicenter at (0,0,0)
          vec3 toCore = normalize(-q + vec3(0.0001));
          float shadowDens, _w, _a;
          sampleCloud(q + toCore * 0.24, shadowDens, _w, _a);
          float lit = exp(-shadowDens * 1.45);

          float coreDist = length(q);
          float coreGlow = exp(-coreDist * coreDist * 4.5);

          // Separate silky pink & blue curtains with deep plum shadow valleys
          float pinkVsBlue = smoothstep(0.32, 0.68, warpField);
          vec3 pinkCurtain = mix(rosePink, blushPink, smoothstep(0.35, 0.85, lit));
          vec3 blueCurtain = mix(cobalt, cyanMist, smoothstep(0.30, 0.85, lit));
          vec3 baseCol = mix(blueCurtain, pinkCurtain, pinkVsBlue);

          // Restrained purple shadow troughs & crimson ember fold creases
          baseCol = mix(deepPlum, baseCol, clamp(0.38 + 0.72 * lit, 0.0, 1.0));
          float crease = smoothstep(0.62, 0.92, dens) * (1.0 - lit) * uAccentMix;
          baseCol = mix(baseCol, crimson, crease * 0.55);

          // Restrained incandescent white-hot inner backlight & wispy pressure filaments
          float whiteWisp = pow(clamp(swirlArm * lit, 0.0, 1.0), 4.0) * uAccentMix * 0.55;
          vec3 emitCol = baseCol * (0.75 + 0.85 * lit) + hotWhite * (coreGlow * 1.15 + whiteWisp);

          // Beer-Lambert optical absorption for real cloud depth
          float stepAlpha = 1.0 - exp(-dens * dt * 2.65);
          accum += transmittance * emitCol * stepAlpha;
          transmittance *= (1.0 - stepAlpha);
          if (transmittance < 0.025) break;
        }
        t += dt;
      }

      float alpha = clamp(1.0 - transmittance, 0.0, 0.98);
      gl_FragColor = vec4(accum, alpha);
    }
  `;

  const innerW = blockW * 0.94;
  const innerH = blockH * 0.94;
  const innerD = blockD * 0.94;

  const coreMat = new THREE.ShaderMaterial({
    vertexShader: fogVertexShader,
    fragmentShader: fogFragmentShader,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uDiffusion: { value: diffusion },
      uTension: { value: tension },
      uAccentMix: { value: accentMix },
      uPressure: { value: 0 },
      uHalfExtents: { value: new THREE.Vector3(innerW / 2, innerH / 2, innerD / 2) },
      uInvModelMatrix: { value: new THREE.Matrix4() },
    },
  });

  const coreGeo = new THREE.BoxGeometry(innerW, innerH, innerD);
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  // Cloned vessels share the shader. Each one needs its own ray origin.
  coreMesh.onBeforeRender = function () {
    coreMat.uniforms.uInvModelMatrix.value.copy(this.matrixWorld).invert();
    coreMat.uniformsNeedUpdate = true;
  };
  coreMesh.renderOrder = 1;
  vesselGroup.add(coreMesh);

  // --- Obsidian Lexend 800 Numeral Epicenter with Luminous White Halo (1:1 Square Unstretched) ---
  const numCanvas = document.createElement('canvas');
  numCanvas.width = 512;
  numCanvas.height = 512;
  const nCtx = numCanvas.getContext('2d');
  nCtx.clearRect(0, 0, 512, 512);
  const txt = String(value);
  const fs = txt.length >= 3 ? 190 : txt.length === 2 ? 245 : 305;
  nCtx.font = `800 ${fs}px "Lexend", system-ui, sans-serif`;
  nCtx.textAlign = 'center';
  nCtx.textBaseline = 'middle';
  nCtx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  nCtx.lineWidth = 14;
  nCtx.lineJoin = 'round';
  nCtx.shadowColor = 'rgba(255, 255, 255, 0.92)';
  nCtx.shadowBlur = 24;
  nCtx.strokeText(txt, 256, 266);
  nCtx.shadowBlur = 6;
  nCtx.fillStyle = '#111520';
  nCtx.fillText(txt, 256, 266);

  const numTex = new THREE.CanvasTexture(numCanvas);
  numTex.colorSpace = THREE.SRGBColorSpace;
  const numMat = new THREE.MeshBasicMaterial({
    map: numTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const numSize = Math.min(blockW, blockH) * 0.68;
  const numMesh = new THREE.Mesh(new THREE.PlaneGeometry(numSize, numSize), numMat);
  numMesh.position.z = 0.01;
  numMesh.renderOrder = 2;
  vesselGroup.add(numMesh);

  // --- Frameless Thick-Glass Vessel (No Black Endcaps) ---
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf4ff,
    transparent: true,
    opacity: 0.16,
    roughness: 0.08,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
  });

  const vesselGeo = new THREE.BoxGeometry(blockW, blockH, blockD);
  const vesselMesh = new THREE.Mesh(vesselGeo, glassMat);
  vesselMesh.castShadow = true;
  vesselMesh.renderOrder = 3;
  vesselGroup.add(vesselMesh);

  // --- Additive Fresnel Crystal Rim & Containment Stress-Edge Shell ---
  const rimMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPressure: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      precision mediump float;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      uniform float uPressure;
      uniform float uTime;
      void main() {
        float fresnel = pow(1.0 - abs(dot(vNormal, vViewDir)), 2.8);
        vec3 col = mix(vec3(0.45, 0.85, 1.0), vec3(1.0, 0.38, 0.78), 0.5 + 0.5 * sin(uTime * 1.4));
        float alpha = fresnel * (0.38 + uPressure * 0.42);
        gl_FragColor = vec4(col * (0.9 + uPressure * 0.6), alpha);
      }
    `,
  });
  const rimMesh = new THREE.Mesh(new THREE.BoxGeometry(blockW * 1.004, blockH * 1.004, blockD * 1.004), rimMat);
  rimMesh.renderOrder = 4;
  vesselGroup.add(rimMesh);

  // Crisp subtle glass edge wireframe that brightens on pressure surges
  const edgeGeo = new THREE.EdgesGeometry(vesselGeo);
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.34,
  });
  const edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
  edgeLines.renderOrder = 5;
  vesselGroup.add(edgeLines);

  // --- Dual Orbiting Internal Point Lights ---
  let lightPink = null;
  let lightBlue = null;
  if (includeLights) {
    lightPink = new THREE.PointLight(0xff3898, 1.7, 5.5, 2);
    lightBlue = new THREE.PointLight(0x28b8ff, 1.5, 5.5, 2);
    vesselGroup.add(lightPink, lightBlue);
  }

  function update(elapsed) {
    // Periodic barely-contained pressure surge + subtle micro-tremor jitter
    const surge = Math.pow(0.5 + 0.5 * Math.sin(elapsed * 1.65), 4.0) * tension;
    coreMat.uniforms.uTime.value = elapsed;
    coreMat.uniforms.uPressure.value = surge;
    rimMat.uniforms.uTime.value = elapsed;
    rimMat.uniforms.uPressure.value = surge;
    edgeMat.opacity = 0.28 + surge * 0.52;

    if (surge > 0.35) {
      const jit = (surge - 0.35) * 0.012;
      vesselGroup.position.set(
        (Math.random() - 0.5) * jit,
        (Math.random() - 0.5) * jit,
        (Math.random() - 0.5) * jit
      );
    } else {
      vesselGroup.position.set(0, 0, 0);
    }

    if (lightPink && lightBlue) {
      const r = blockW * 0.30;
      lightPink.position.set(Math.cos(elapsed * 0.8) * r, Math.sin(elapsed * 0.55) * blockH * 0.18, Math.sin(elapsed * 0.8) * r);
      lightBlue.position.set(-Math.cos(elapsed * 0.8) * r, -Math.sin(elapsed * 0.55) * blockH * 0.18, -Math.sin(elapsed * 0.8) * r);
      lightPink.intensity = 1.6 + surge * 1.1;
      lightBlue.intensity = 1.4 + surge * 0.9;
    }
  }

  function dispose() {
    coreGeo.dispose();
    coreMat.dispose();
    vesselGeo.dispose();
    glassMat.dispose();
    rimMesh.geometry.dispose();
    rimMat.dispose();
    edgeGeo.dispose();
    edgeMat.dispose();
    numMesh.geometry.dispose();
    numMat.dispose();
    numTex.dispose();
    glassMaps.roughnessMap.dispose();
    glassMaps.bumpMap.dispose();
  }

  return { group, update, dispose };
}
