// primeDexShelf.js — Standalone Three.js ES Module (Math Things. · Prime Altar)
// 144-slot open-faced matte soapstone sliding PrimeDex tray on twin brushed-steel rails.
// Open toward camera (+Z) and open on top (+Y); bottom floor, far back wall (-Z), 145 dividers.
// Usage:
//   import { createPrimeDexShelf } from './primeDexShelf.js';
//   const shelf = createPrimeDexShelf(THREE, { discoveredPrimes: [2, 3, 5, 7, 11, 13] });
//   scene.add(shelf.group);
//   // In your animation loop:
//   shelf.update(deltaSeconds, elapsedSeconds);

export function createPrimeDexShelf(THREE_LIB, initialOptions = {}) {
  const opts = {
    slotCount: 144,
    slotPitch: 1.24,
    wellSize: 1.08,
    wellDepth: 0.96,
    discoveredPrimes: [2, 3, 5, 7, 11, 13],
    sealedComposites: false,
    onEvent: null,
    ...initialOptions,
  };

  function isPrime(n) {
    if (n < 2) return false;
    if (n === 2) return true;
    if (n % 2 === 0) return false;
    for (let i = 3; i * i <= n; i += 2) if (n % i === 0) return false;
    return true;
  }

  const root = new THREE_LIB.Group();
  root.name = 'PrimeDexShelf';

  const trayGroup = new THREE_LIB.Group();
  trayGroup.name = 'SlidingStoneTray';
  root.add(trayGroup);

  const ceremonyGroup = new THREE_LIB.Group();
  ceremonyGroup.name = 'CeremonyLayer';
  root.add(ceremonyGroup);

  const dispenserGroup = new THREE_LIB.Group();
  dispenserGroup.name = 'DispenserLayer';
  root.add(dispenserGroup);

  const totalLength = opts.slotCount * opts.slotPitch + 0.56;
  const backWallThick = 0.20;
  const baseThick = 0.16;
  const trayDepth = opts.wellSize + backWallThick;
  const trayHeight = opts.wellDepth + baseThick;
  const trayCenterZ = -backWallThick * 0.5;

  function makeStoneTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1b1e23';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 6000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = Math.random() > 0.5 ? 255 : 0;
      ctx.fillStyle = `rgba(${v},${v},${v},${0.025 + Math.random() * 0.035})`;
      ctx.fillRect(x, y, 2, 2);
    }
    const tex = new THREE_LIB.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE_LIB.RepeatWrapping;
    tex.repeat.set(16, 2);
    tex.colorSpace = THREE_LIB.SRGBColorSpace;
    return tex;
  }

  const stoneTex = makeStoneTexture();
  const soapstoneMat = new THREE_LIB.MeshStandardMaterial({
    color: 0x22262c,
    map: stoneTex,
    roughness: 0.86,
    metalness: 0.08,
  });

  const spacerMat = new THREE_LIB.MeshStandardMaterial({
    color: 0x15181d,
    roughness: 0.92,
    metalness: 0.05,
  });

  const steelMat = new THREE_LIB.MeshStandardMaterial({
    color: 0x9aa4b0,
    roughness: 0.30,
    metalness: 0.92,
  });

  const trayCenterX = ((opts.slotCount - 1) * opts.slotPitch) / 2;

  const baseSlab = new THREE_LIB.Mesh(
    new THREE_LIB.BoxGeometry(totalLength, baseThick, trayDepth),
    soapstoneMat
  );
  baseSlab.position.set(trayCenterX, -opts.wellDepth - baseThick / 2, trayCenterZ);
  baseSlab.receiveShadow = true;
  baseSlab.castShadow = true;
  trayGroup.add(baseSlab);

  const backWall = new THREE_LIB.Mesh(
    new THREE_LIB.BoxGeometry(totalLength, opts.wellDepth, backWallThick),
    soapstoneMat
  );
  backWall.position.set(
    trayCenterX,
    -opts.wellDepth / 2,
    -opts.wellSize / 2 - backWallThick / 2
  );
  backWall.receiveShadow = true;
  backWall.castShadow = true;
  trayGroup.add(backWall);

  const divThick = opts.slotPitch - opts.wellSize;
  const divGeo = new THREE_LIB.BoxGeometry(divThick, opts.wellDepth, opts.wellSize);
  const divMesh = new THREE_LIB.InstancedMesh(divGeo, soapstoneMat, opts.slotCount + 1);
  divMesh.castShadow = true;
  divMesh.receiveShadow = true;
  const dummy = new THREE_LIB.Object3D();
  for (let i = 0; i <= opts.slotCount; i++) {
    dummy.position.set(i * opts.slotPitch - opts.slotPitch / 2, -opts.wellDepth / 2, 0);
    dummy.updateMatrix();
    divMesh.setMatrixAt(i, dummy.matrix);
  }
  divMesh.instanceMatrix.needsUpdate = true;
  trayGroup.add(divMesh);

  const compositeSlots = [];
  for (let n = 4; n <= opts.slotCount; n++) {
    if (!isPrime(n)) compositeSlots.push(n);
  }
  const spacerGeo = new THREE_LIB.BoxGeometry(opts.wellSize * 0.96, opts.wellDepth * 0.86, opts.wellSize * 0.94);
  const spacerMesh = new THREE_LIB.InstancedMesh(spacerGeo, spacerMat, compositeSlots.length);
  compositeSlots.forEach((n, idx) => {
    dummy.position.set((n - 1) * opts.slotPitch, -opts.wellDepth / 2, 0);
    dummy.updateMatrix();
    spacerMesh.setMatrixAt(idx, dummy.matrix);
  });
  spacerMesh.instanceMatrix.needsUpdate = true;
  spacerMesh.visible = opts.sealedComposites;
  trayGroup.add(spacerMesh);

  const railSpan = 30;
  const railGeo = new THREE_LIB.CylinderGeometry(0.04, 0.04, railSpan, 16);
  railGeo.rotateZ(Math.PI / 2);
  const railFront = new THREE_LIB.Mesh(railGeo, steelMat);
  railFront.position.set(0, -trayHeight - 0.045, opts.wellSize * 0.28);
  const railBack = new THREE_LIB.Mesh(railGeo, steelMat);
  railBack.position.set(0, -trayHeight - 0.045, -opts.wellSize * 0.42);
  root.add(railFront, railBack);

  const notchMat = new THREE_LIB.MeshStandardMaterial({
    color: 0xcbd5e1,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.35,
    metalness: 0.9,
    roughness: 0.25,
  });
  const notch = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(0.16, 0.05, 0.22), notchMat);
  notch.position.set(0, -trayHeight - 0.02, opts.wellSize * 0.5 + 0.06);
  root.add(notch);

  // Beveled reflective plate-mirror "1" (PrimeDex slot 1 + altar bench): extruded bevelled block, bright mirror finish,
  // frosted etched numeral on the front plate. Reflections come from the HUD scene environment map.
  function createMirrorTrinket() {
    const g = new THREE_LIB.Group();
    g.userData = { slotNumber: 1, kind: 'mirror' };
    const sz = 0.88;
    const bevel = sz * 0.07;
    const res = 512;

    const makeCanvas = () => {
      const c = document.createElement('canvas');
      c.width = res;
      c.height = res;
      return [c, c.getContext('2d')];
    };
    const [colC, colCtx] = makeCanvas();
    const [rghC, rghCtx] = makeCanvas();

    const grad = colCtx.createLinearGradient(0, 0, res, res);   // soft architectural sheen across the plate
    grad.addColorStop(0, '#f4f8fb');
    grad.addColorStop(0.45, '#cfd7de');
    grad.addColorStop(0.55, '#e6edf2');
    grad.addColorStop(1, '#b4bfc9');
    colCtx.fillStyle = grad;
    colCtx.fillRect(0, 0, res, res);
    colCtx.strokeStyle = 'rgba(60,72,84,0.45)';                 // inset plate edge line
    colCtx.lineWidth = 6;
    colCtx.strokeRect(30, 30, res - 60, res - 60);
    rghCtx.fillStyle = 'rgb(5,5,5)';
    rghCtx.fillRect(0, 0, res, res);

    const glyph = (ctx, fill, stroke, lw) => {
      ctx.font = '800 300px "Lexend", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      if (lw) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.strokeText('1', 256, 270); }
      ctx.fillStyle = fill;
      ctx.fillText('1', 256, 270);
    };
    glyph(colCtx, 'rgba(238,244,248,0.92)', 'rgba(30,38,46,0.6)', 10);   // etched '1'
    glyph(rghCtx, 'rgb(210,210,210)', 'rgb(150,150,150)', 8);            // frosted (rough) where etched

    const mapTex = new THREE_LIB.CanvasTexture(colC);
    mapTex.colorSpace = THREE_LIB.SRGBColorSpace;
    const roughTex = new THREE_LIB.CanvasTexture(rghC);

    const mirrorColor = 0xcfd7de;
    const frontMat = new THREE_LIB.MeshPhysicalMaterial({
      color: 0xffffff,
      map: mapTex,
      roughnessMap: roughTex,
      metalness: 0.98,
      roughness: 1.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.8,
    });
    const sideMat = new THREE_LIB.MeshPhysicalMaterial({
      color: mirrorColor,
      metalness: 0.98,
      roughness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.8,
    });

    const half = (sz - bevel * 2) / 2;
    const shape = new THREE_LIB.Shape();
    shape.moveTo(-half, -half);
    shape.lineTo(half, -half);
    shape.lineTo(half, half);
    shape.lineTo(-half, half);
    shape.closePath();
    const geo = new THREE_LIB.ExtrudeGeometry(shape, {
      depth: sz - bevel * 1.8,
      bevelEnabled: true,
      bevelThickness: bevel * 0.9,
      bevelSize: bevel,
      bevelSegments: 3,
    });
    geo.center();
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / sz + 0.5, pos.getY(i) / sz + 0.5);
    uv.needsUpdate = true;

    const mesh = new THREE_LIB.Mesh(geo, [frontMat, sideMat]);   // group 0 = front/back caps, group 1 = bevelled sides
    mesh.castShadow = true;
    g.add(mesh);
    return g;
  }

  const primeShaderUniforms = { uTime: { value: 0 } };
  const primeCoreMat = new THREE_LIB.ShaderMaterial({
    uniforms: primeShaderUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec2 vUv;
      uniform float uTime;

      // sin-free IQ hash: stable on mobile GPUs (no precision-collapse into a flat lavender wash)
      float hash(vec2 p) {
        p = fract(p * vec2(0.3183099, 0.3678794) + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * (p.x + p.y));
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float sum = 0.0;
        float amp = 0.52;
        for (int i = 0; i < 4; i++) {
          sum += noise(p) * amp;
          p = p * 2.03 + vec2(1.7, 9.2);
          amp *= 0.49;
        }
        return sum;
      }

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        float twist = a + r * 1.55 - uTime * 0.36;
        vec2 sp = vec2(cos(twist), sin(twist)) * r * 1.55;

        vec2 q = vec2(
          fbm(sp + vec2(0.0, uTime * 0.14)),
          fbm(sp + vec2(5.2, -uTime * 0.11))
        );
        vec2 rw = vec2(
          fbm(sp + 2.2 * q + vec2(1.7, -uTime * 0.15)),
          fbm(sp + 2.2 * q + vec2(8.3, uTime * 0.12))
        );
        float f = fbm(sp + 1.8 * rw);

        vec3 rosePink  = vec3(0.98, 0.24, 0.62);
        vec3 blushPink = vec3(1.00, 0.66, 0.84);
        vec3 cobalt    = vec3(0.16, 0.48, 0.98);
        vec3 cyanMist  = vec3(0.24, 0.88, 1.00);
        vec3 deepPlum  = vec3(0.17, 0.03, 0.30);
        vec3 crimson   = vec3(0.88, 0.12, 0.28);
        vec3 hotWhite  = vec3(1.00, 0.96, 0.99);

        float pinkVsBlue = smoothstep(0.36, 0.64, rw.x);
        float lit = smoothstep(0.22, 0.80, f);
        vec3 pinkCurtain = mix(rosePink, blushPink, lit);
        vec3 blueCurtain = mix(cobalt, cyanMist, lit);
        vec3 col = mix(blueCurtain, pinkCurtain, pinkVsBlue);

        col = mix(deepPlum, col, clamp(0.26 + 0.86 * lit, 0.0, 1.0));
        float crease = smoothstep(0.58, 0.88, f) * (1.0 - lit) * 0.35;
        col = mix(col, crimson, crease);

        float coreGlow = exp(-r * r * 2.4) * 0.22;
        float rimGlow = smoothstep(0.62, 1.05, max(abs(p.x), abs(p.y))) * 0.14;
        col = col * (0.92 + 0.25 * lit) + hotWhite * (coreGlow + rimGlow);
        col = clamp(col, 0.0, 1.0);
        col = col * col * (3.0 - 2.0 * col);   // S-curve: deeper plum, hotter pink/cyan

        gl_FragColor = vec4(col, 0.96);
      }
    `,
    transparent: true,
  });

  const glassVesselMat = new THREE_LIB.MeshPhysicalMaterial({
    color: 0xeaf4ff,
    transparent: true,
    opacity: 0.18,
    roughness: 0.10,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    depthWrite: false,
  });

  function createPrimeTrinket(n) {
    const g = new THREE_LIB.Group();
    g.userData = { slotNumber: n, kind: 'prime' };
    const sz = 0.86;

    const core = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(sz * 0.84, sz * 0.84, sz * 0.84), primeCoreMat);
    core.renderOrder = 1;
    g.add(core);

    const glass = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(sz, sz, sz), glassVesselMat);
    glass.renderOrder = 2;
    g.add(glass);

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const txt = String(n);
    const fs = txt.length >= 3 ? 98 : txt.length === 2 ? 128 : 154;
    ctx.font = `800 ${fs}px "Lexend", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 8;
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(255, 255, 255, 0.92)';
    ctx.shadowBlur = 14;
    ctx.strokeText(txt, 128, 134);
    ctx.shadowBlur = 4;
    ctx.fillStyle = '#111520';
    ctx.fillText(txt, 128, 134);
    const tex = new THREE_LIB.CanvasTexture(c);
    tex.colorSpace = THREE_LIB.SRGBColorSpace;
    const label = new THREE_LIB.Mesh(
      new THREE_LIB.PlaneGeometry(sz * 0.74, sz * 0.74),
      new THREE_LIB.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
    );
    label.position.z = sz * 0.51;
    label.renderOrder = 3;
    g.add(label);

    return g;
  }

  const discovered = new Set();
  const trinketMeshes = new Map();
  const restY = -opts.wellDepth + 0.44;

  const mirrorCube = createMirrorTrinket();
  mirrorCube.position.set(0, restY, 0);
  trayGroup.add(mirrorCube);
  trinketMeshes.set(1, mirrorCube);

  function addPrimeImmediate(n) {
    if (!isPrime(n) || n > opts.slotCount || discovered.has(n)) return;
    discovered.add(n);
    const t = createPrimeTrinket(n);
    t.position.set((n - 1) * opts.slotPitch, restY, 0);
    trayGroup.add(t);
    trinketMeshes.set(n, t);
  }

  opts.discoveredPrimes.forEach(addPrimeImmediate);

  let scrollX = 0;
  let velocityX = 0;
  let targetScrollX = null;
  const maxScrollX = (opts.slotCount - 1) * opts.slotPitch;

  function scrollToSlot(slotNumber, immediate = false) {
    const clamped = Math.max(1, Math.min(opts.slotCount, Math.round(slotNumber)));
    targetScrollX = (clamped - 1) * opts.slotPitch;
    if (immediate) {
      scrollX = targetScrollX;
      trayGroup.position.x = -scrollX;
      targetScrollX = null;
    }
    velocityX = 0;
  }

  function applyDragDelta(worldDx) {
    targetScrollX = null;
    scrollX = Math.max(0, Math.min(maxScrollX, scrollX - worldDx));
    velocityX = -worldDx * 14;
  }

  const activeDrops = [];
  function registerPrime(n) {
    if (!isPrime(n) || n > opts.slotCount) return false;
    scrollToSlot(n);
    if (discovered.has(n)) return false;
    discovered.add(n);

    const dropMesh = createPrimeTrinket(n);
    trinketMeshes.set(n, dropMesh);
    const targetLocalX = (n - 1) * opts.slotPitch;
    ceremonyGroup.add(dropMesh);

    activeDrops.push({
      n,
      mesh: dropMesh,
      targetLocalX,
      t: 0,
      duration: 0.95,
    });
    return true;
  }

  function dispensePrime(n) {
    if (n !== 1 && !discovered.has(n)) return null;
    // The shelf owns the material, label texture and geometry. Repeated
    // drags and bench copies should never rebake the same glyph.
    const copy = trinketMeshes.get(n).clone();
    copy.rotation.set(0, 0, 0);
    const slotX = (n - 1) * opts.slotPitch - scrollX;
    copy.position.set(slotX, restY + 1.15, opts.wellSize * 0.9);
    dispenserGroup.add(copy);
    if (typeof opts.onEvent === 'function') opts.onEvent('dispense', { n, mesh: copy });
    return copy;
  }

  function setSealedComposites(flag) {
    spacerMesh.visible = Boolean(flag);
  }

  function settleDrop(d) {
    ceremonyGroup.remove(d.mesh);
    d.mesh.position.set(d.targetLocalX, restY, 0);
    d.mesh.rotation.set(0, 0, 0);
    trayGroup.add(d.mesh);
    if (typeof opts.onEvent === 'function') opts.onEvent('registered', { n: d.n });
  }

  function finishDrops() {
    // A discovery belongs to this room even if we leave during the arc.
    activeDrops.splice(0).forEach(settleDrop);
  }

  function update(dt, elapsed) {
    primeShaderUniforms.uTime.value = elapsed;

    if (targetScrollX !== null) {
      const diff = targetScrollX - scrollX;
      scrollX += diff * Math.min(1, dt * 8.5);
      if (Math.abs(diff) < 0.002) {
        scrollX = targetScrollX;
        targetScrollX = null;
      }
    } else if (Math.abs(velocityX) > 0.002) {
      scrollX = Math.max(0, Math.min(maxScrollX, scrollX + velocityX * dt));
      velocityX *= Math.pow(0.06, dt);
      if (Math.abs(velocityX) < 0.15) {
        const nearest = Math.round(scrollX / opts.slotPitch) * opts.slotPitch;
        scrollX += (nearest - scrollX) * Math.min(1, dt * 10);
      }
    }

    trayGroup.position.x = -scrollX;

    for (let i = activeDrops.length - 1; i >= 0; i--) {
      const d = activeDrops[i];
      d.t = Math.min(1, d.t + dt / d.duration);
      const u = d.t;
      const ease = 1 - Math.pow(1 - u, 3);
      const worldTargetX = d.targetLocalX - scrollX;
      const arcY = restY + Math.sin(u * Math.PI) * 3.1 + (1 - ease) * 1.4;
      d.mesh.position.set(worldTargetX, arcY, (1 - ease) * 1.6);
      d.mesh.rotation.y = (1 - ease) * Math.PI * 2;
      if (d.t >= 1) {
        activeDrops.splice(i, 1);
        settleDrop(d);
      }
    }
  }

  return {
    group: root,
    trayGroup,
    scrollToSlot,
    applyDragDelta,
    registerPrime,
    finishDrops,
    dispensePrime,
    setSealedComposites,
    getScrollSlot: () => Math.round(scrollX / opts.slotPitch) + 1,
    update,
  };
}
