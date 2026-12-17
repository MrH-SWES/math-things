// obeliskFolding.js — Standalone Three.js ES Module (Math Things. · Prime Altar)
// Alternating-side nested accordion pivot tree, LIFO unspooling, decoupled Auto-Upright Numerals,
// and Prime spiral-nebula ignition on slam.
// Usage:
//   import { createFoldableObelisk } from './obeliskFolding.js';
//   const obelisk = createFoldableObelisk(THREE, { value: 12, unitSize: 0.72, autoUpright: true });
//   scene.add(obelisk.group);
//   obelisk.foldBy(3); // folds 12 into 4 segments of 3 (prime ignition on slam!)
//   obelisk.liftBackUp(); // LIFO unspool back to intact 12
//   // In your animation loop:
//   obelisk.update(deltaSeconds, elapsedSeconds);

export function createFoldableObelisk(THREE_LIB, initialOptions = {}) {
  const opts = {
    value: 12,
    unitSize: 0.72,
    autoUpright: true,
    foldSpeed: 1.0,
    onSlam: null,
    onFused: null,
    ...initialOptions,
  };

  function isPrime(n) {
    if (n < 2) return false;
    if (n === 2) return true;
    if (n % 2 === 0) return false;
    for (let i = 3; i * i <= n; i += 2) if (n % i === 0) return false;
    return true;
  }

  function getDivisors(n) {
    const out = [];
    for (let d = 2; d < n; d++) if (n % d === 0) out.push(d);
    return out;
  }

  const root = new THREE_LIB.Group();
  root.name = `FoldableObelisk_${opts.value}`;

  const W = opts.unitSize;
  const D = opts.unitSize;

  // --- Shared Prime Ink-in-Water Swirling Fluid Fog Shader ---
  const primeUniforms = { uTime: { value: 0 } };
  const primeCoreMat = new THREE_LIB.ShaderMaterial({
    uniforms: primeUniforms,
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

  const hingeMat = new THREE_LIB.MeshStandardMaterial({
    color: 0xbac4d0,
    metalness: 0.92,
    roughness: 0.24,
    emissive: new THREE_LIB.Color(0x22c55e),
    emissiveIntensity: 0.35,
  });

  const handleMat = new THREE_LIB.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: new THREE_LIB.Color(0x22c55e),
    emissiveIntensity: 1.2,
    roughness: 0.25,
    metalness: 0.1,
  });

  function makeSteelTexture(units) {
    const texW = 256;
    const texH = Math.min(2048, Math.max(256, units * 128));
    const c = document.createElement('canvas');
    c.width = texW;
    c.height = texH;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#454c56';
    ctx.fillRect(0, 0, texW, texH);

    for (let y = 0; y < texH; y += 2) {
      const v = (Math.random() - 0.5) * 30;
      ctx.fillStyle = v > 0 ? `rgba(255,255,255,${v / 255})` : `rgba(0,0,0,${-v / 255})`;
      ctx.fillRect(0, y, texW, 2);
    }

    if (units > 1) {
      for (let u = 1; u < units; u++) {
        const sy = Math.round((u / units) * texH);
        ctx.fillStyle = 'rgba(10,12,16,0.88)';
        ctx.fillRect(0, sy - 3, texW, 6);
        ctx.fillStyle = 'rgba(215,225,238,0.22)';
        ctx.fillRect(0, sy + 3, texW, 2);
      }
    }

    const tex = new THREE_LIB.CanvasTexture(c);
    tex.colorSpace = THREE_LIB.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function makeNumeralMesh(num, isPrimeStyle) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    const txt = String(num);
    const fs = txt.length >= 3 ? 102 : txt.length === 2 ? 132 : 158;
    ctx.font = `800 ${fs}px "Lexend", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (isPrimeStyle) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 8;
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(255, 255, 255, 0.92)';
      ctx.shadowBlur = 14;
      ctx.strokeText(txt, 128, 134);
      ctx.shadowBlur = 4;
      ctx.fillStyle = '#111520';
      ctx.fillText(txt, 128, 134);
    } else {
      ctx.strokeStyle = '#15191f';
      ctx.lineWidth = 10;
      ctx.lineJoin = 'round';
      ctx.strokeText(txt, 128, 134);
      ctx.fillStyle = '#edf2f7';
      ctx.fillText(txt, 128, 134);
    }
    const tex = new THREE_LIB.CanvasTexture(c);
    tex.colorSpace = THREE_LIB.SRGBColorSpace;
    const mat = new THREE_LIB.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE_LIB.DoubleSide,
    });
    const mesh = new THREE_LIB.Mesh(new THREE_LIB.PlaneGeometry(W * 0.78, W * 0.78), mat);
    mesh.position.z = D * 0.515;
    return mesh;
  }

  // --- State ---
  let currentValue = opts.value;
  let state = 'intact'; // 'intact' | 'folding' | 'folded' | 'lifting'
  let activeSegSize = currentValue;
  let segNodes = [];
  let pivotSteps = []; // ordered top-down during fold; reversed LIFO during lift
  let hingePins = [];
  let handleHitMesh = null;
  let animQueue = [];
  let currentAnim = null;
  let autoUpright = opts.autoUpright;
  let foldSpeed = opts.foldSpeed;
  // Idle lift nudge: while folded, the first hinge hops up a touch to hint "pull the green handle".
  const NUDGE_FIRST = 3.5, NUDGE_EVERY = 4.0, NUDGE_RISE = 0.22, NUDGE_SETTLE = 0.28, NUDGE_RAD = 0.20;
  let idleClock = 0, idleDelay = NUDGE_FIRST, nudgeT = -1;
  const _worldQuat = new THREE_LIB.Quaternion();
  const _worldUp = new THREE_LIB.Vector3();

  function cancelNudge() {
    if (nudgeT >= 0 && pivotSteps[0]) pivotSteps[0].pivot.rotation.z = pivotSteps[0].targetAngle;
    nudgeT = -1;
    idleClock = 0;
    idleDelay = NUDGE_FIRST;
  }

  function updateNudge(dt) {
    if (state !== 'folded' || !pivotSteps.length) { nudgeT = -1; return; }
    const step = pivotSteps[0];
    if (nudgeT < 0) {
      idleClock += dt;
      if (idleClock < idleDelay) return;
      nudgeT = 0;
      idleClock = 0;
      idleDelay = NUDGE_EVERY;
    }
    nudgeT += dt;
    let h;
    if (nudgeT < NUDGE_RISE) {
      const u = nudgeT / NUDGE_RISE;
      h = 1 - Math.pow(1 - u, 2);                       // quick hop up
    } else if (nudgeT < NUDGE_RISE + NUDGE_SETTLE) {
      const u = (nudgeT - NUDGE_RISE) / NUDGE_SETTLE;
      h = 1 - u * u * (3 - 2 * u);                      // soft settle back down
    } else {
      h = 0;
      nudgeT = -1;                                      // state stays 'folded'; numerals untouched
    }
    // lifting = rotating back toward 0 (unfold direction)
    step.pivot.rotation.z = step.targetAngle - Math.sign(step.targetAngle) * NUDGE_RAD * h;
  }

  function clearRoot() {
    nudgeT = -1;
    idleClock = 0;
    idleDelay = NUDGE_FIRST;
    while (root.children.length > 0) root.remove(root.children[0]);
    segNodes = [];
    pivotSteps = [];
    hingePins = [];
    handleHitMesh = null;
    animQueue = [];
    currentAnim = null;
  }

  function buildIntact(val) {
    clearRoot();
    currentValue = val;
    activeSegSize = val;
    state = 'intact';

    const H = val * opts.unitSize;
    const isP = isPrime(val);

    const group = new THREE_LIB.Group();
    if (isP) {
      const core = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(W * 0.86, H * 0.94, D * 0.86), primeCoreMat);
      core.position.y = H / 2;
      core.renderOrder = 1;
      const vessel = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(W, H, D), glassVesselMat);
      vessel.position.y = H / 2;
      vessel.renderOrder = 2;
      group.add(core, vessel);
    } else {
      const steelTex = makeSteelTexture(val);
      const bodyMat = new THREE_LIB.MeshStandardMaterial({
        color: 0xffffff,
        map: steelTex,
        metalness: 0.88,
        roughness: 0.36,
      });
      const body = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(W, H, D), bodyMat);
      body.position.y = H / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);
    }

    const label = makeNumeralMesh(val, isP);
    label.position.y = H / 2;
    label.material.opacity = 1;
    label.renderOrder = 3;
    group.add(label);
    root.add(group);

    // Left-edge Bead Hinges at every proper divisor (counted down from top)
    if (!isP) {
      const pinGeo = new THREE_LIB.CylinderGeometry(W * 0.095, W * 0.095, D * 0.96, 20);
      pinGeo.rotateX(Math.PI / 2);
      getDivisors(val).forEach((d) => {
        const yFromTop = H - d * opts.unitSize;
        const pin = new THREE_LIB.Mesh(pinGeo, hingeMat);
        pin.position.set(-W * 0.52, yFromTop, 0);
        pin.userData = { kind: 'hinge', divisor: d };
        root.add(pin);
        hingePins.push(pin);
      });
    }
  }

  function buildSegmentedTree(segSize) {
    clearRoot();
    activeSegSize = segSize;
    const count = Math.round(currentValue / segSize);
    const segH = segSize * opts.unitSize;
    const segIsPrime = isPrime(segSize);
    const steelTex = makeSteelTexture(segSize);

    let parentContainer = root;

    for (let i = 0; i < count; i++) {
      let pivot = null;
      let sideDir = 0;
      let targetAngle = 0;

      if (i > 0) {
        // Alternating-side accordion fold:
        // Odd index (1, 3, 5...) hinges on LEFT (-W/2) and rotates +PI (CCW)
        // Even index (2, 4, 6...) hinges on RIGHT (+W/2) and rotates -PI (CW)
        const isOdd = i % 2 === 1;
        sideDir = isOdd ? -1 : 1;
        targetAngle = isOdd ? Math.PI : -Math.PI;

        pivot = new THREE_LIB.Group();
        pivot.position.set(sideDir * (W * 0.5), segH, 0);
        parentContainer.add(pivot);
      }

      const segGroup = new THREE_LIB.Group();
      if (pivot) {
        segGroup.position.set(-sideDir * (W * 0.5), 0, 0);
        pivot.add(segGroup);
      } else {
        // Base Seg 0 stays anchored at x=0, y=0
        parentContainer.add(segGroup);
      }

      const steelMat = new THREE_LIB.MeshStandardMaterial({
        color: 0xffffff,
        map: steelTex,
        metalness: 0.88,
        roughness: 0.36,
      });
      const steelMesh = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(W, segH, D), steelMat);
      steelMesh.position.y = segH / 2;
      steelMesh.castShadow = true;
      steelMesh.receiveShadow = true;
      segGroup.add(steelMesh);

      let primeGroup = null;
      if (segIsPrime) {
        primeGroup = new THREE_LIB.Group();
        primeGroup.visible = false;
        const core = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(W * 0.86, segH * 0.94, D * 0.86), primeCoreMat);
        core.position.y = segH / 2;
        core.renderOrder = 1;
        const vessel = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(W, segH, D), glassVesselMat);
        vessel.position.y = segH / 2;
        vessel.renderOrder = 2;
        primeGroup.add(core, vessel);
        segGroup.add(primeGroup);
      }

      // Decoupled numeral plane — hidden mid-air, auto-corrected on slam
      const numeralMesh = makeNumeralMesh(segSize, segIsPrime);
      numeralMesh.position.y = segH / 2;
      numeralMesh.material.opacity = 0;
      numeralMesh.renderOrder = 3;
      segGroup.add(numeralMesh);

      // Breathing green lift handle on the top edge of the outermost segment
      if (i === count - 1) {
        const handleBar = new THREE_LIB.Mesh(
          new THREE_LIB.BoxGeometry(W * 0.86, 0.045, 0.05),
          handleMat
        );
        handleBar.position.set(0, segH + 0.015, D * 0.48);
        handleBar.userData = { kind: 'handle' };
        segGroup.add(handleBar);
        handleHitMesh = handleBar;
      }

      const node = { index: i, segGroup, steelMesh, primeGroup, numeralMesh, segIsPrime };
      segNodes.push(node);

      if (pivot) {
        pivotSteps.push({ pivot, targetAngle, index: i });
      }

      parentContainer = segGroup;
    }
  }

  function revealNumeralsAndIgnite() {
    cancelNudge();
    root.updateMatrixWorld(true);
    segNodes.forEach((node) => {
      if (node.segIsPrime && node.primeGroup) {
        node.steelMesh.visible = false;
        node.primeGroup.visible = true;
      }
      // Auto-Upright Numerals: inspect world +Y axis after all nested folds settle
      node.segGroup.getWorldQuaternion(_worldQuat);
      _worldUp.set(0, 1, 0).applyQuaternion(_worldQuat);
      const isInverted = _worldUp.y < 0;
      node.numeralMesh.rotation.z = autoUpright && isInverted ? Math.PI : 0;
      node.numeralMesh.material.opacity = 1;
    });
  }

  function foldBy(divisor) {
    if (state !== 'intact') return false;
    if (currentValue % divisor !== 0 || divisor < 2 || divisor >= currentValue) return false;

    buildSegmentedTree(divisor);
    state = 'folding';

    // Top-down fold order: highest pivot folds first, then next down, etc.
    const stepsTopDown = [...pivotSteps].reverse();
    animQueue = stepsTopDown.map((step) => ({
      pivot: step.pivot,
      from: 0,
      to: step.targetAngle,
      t: 0,
      duration: 0.42 / foldSpeed,
      mode: 'fold',
    }));
    currentAnim = animQueue.shift() || null;
    return true;
  }

  function liftBackUp() {
    if (state !== 'folded') return false;
    cancelNudge();
    state = 'lifting';

    // Hide numerals immediately on lift
    segNodes.forEach((node) => {
      node.numeralMesh.material.opacity = 0;
      if (node.primeGroup) {
        node.primeGroup.visible = false;
        node.steelMesh.visible = true;
      }
    });

    // LIFO unspool: bottom-most pivot lifts first (reverse of fold order)
    animQueue = pivotSteps.map((step) => ({
      pivot: step.pivot,
      from: step.targetAngle,
      to: 0,
      t: 0,
      duration: 0.36 / foldSpeed,
      mode: 'lift',
    }));
    currentAnim = animQueue.shift() || null;
    return true;
  }

  function beginManualLift() {
    if (state !== 'folded') return false;
    cancelNudge();
    state = 'manual_lift';
    segNodes.forEach((node) => {
      node.numeralMesh.material.opacity = 0;
      if (node.primeGroup) {
        node.primeGroup.visible = false;
        node.steelMesh.visible = true;
      }
    });
    return true;
  }

  function setLiftProgress(p) {
    if (state !== 'manual_lift') return;
    const progress = Math.max(0, Math.min(1, p));
    const scaled = progress * pivotSteps.length;
    pivotSteps.forEach((step, index) => {
      const localP = Math.max(0, Math.min(1, scaled - index));
      step.pivot.rotation.z = step.targetAngle * (1 - localP);
    });
  }

  function endManualLift(p) {
    if (state !== 'manual_lift') return;
    const progress = Math.max(0, Math.min(1, p));
    if (progress >= 0.42) {
      state = 'lifting';
      animQueue = pivotSteps
        .filter((step) => Math.abs(step.pivot.rotation.z) > 1e-6)
        .map((step) => ({
          pivot: step.pivot,
          from: step.pivot.rotation.z,
          to: 0,
          t: 0,
          duration: 0.36 / foldSpeed,
          mode: 'lift',
        }));
      currentAnim = animQueue.shift() || null;
      if (!currentAnim) {
        buildIntact(currentValue);
        if (typeof opts.onFused === 'function') opts.onFused({ value: currentValue });
      }
      return;
    }

    state = 'folding';
    animQueue = [...pivotSteps].reverse()
      .filter((step) => Math.abs(step.pivot.rotation.z - step.targetAngle) > 1e-6)
      .map((step) => ({
        pivot: step.pivot,
        from: step.pivot.rotation.z,
        to: step.targetAngle,
        t: 0,
        duration: 0.42 / foldSpeed,
        mode: 'rollback',
      }));
    currentAnim = animQueue.shift() || null;
    if (!currentAnim) {
      state = 'folded';
      revealNumeralsAndIgnite();
    }
  }

  function update(dt, elapsed) {
    primeUniforms.uTime.value = elapsed;
    const pulse = 0.55 + 0.45 * Math.sin(elapsed * 2.4);
    hingeMat.emissiveIntensity = 0.15 + pulse * 0.45;
    const folded = state === 'folded';
    handleMat.emissiveIntensity = folded ? 0.9 + pulse * 1.3 : 0.7 + pulse * 0.9;   // keep the green handle breathing while folded
    if (handleHitMesh) handleHitMesh.scale.set(1, folded ? 1 + 0.45 * pulse : 1, folded ? 1 + 0.3 * pulse : 1);
    updateNudge(dt);

    if (!currentAnim) return;

    currentAnim.t = Math.min(1, currentAnim.t + dt / currentAnim.duration);
    const u = currentAnim.t;
    // Heavy gravity ease-in for folds/rollbacks; crisp mechanical ease-out for lifts
    const eased = currentAnim.mode === 'fold' || currentAnim.mode === 'rollback'
      ? u * u * u
      : 1 - Math.pow(1 - u, 3);
    currentAnim.pivot.rotation.z =
      currentAnim.from + (currentAnim.to - currentAnim.from) * eased;

    if (currentAnim.t >= 1) {
      currentAnim.pivot.rotation.z = currentAnim.to;
      if (currentAnim.mode === 'fold' && typeof opts.onSlam === 'function') {
        opts.onSlam({ segSize: activeSegSize, isPrime: isPrime(activeSegSize) });
      }
      currentAnim = animQueue.shift() || null;
      if (!currentAnim) {
        if (state === 'folding') {
          state = 'folded';
          revealNumeralsAndIgnite();
        } else if (state === 'lifting') {
          buildIntact(currentValue);
          if (typeof opts.onFused === 'function') opts.onFused({ value: currentValue });
        }
      }
    }
  }

  buildIntact(opts.value);

  return {
    group: root,
    foldBy,
    liftBackUp,
    beginManualLift,
    setLiftProgress,
    endManualLift,
    setValue: (n) => buildIntact(n),
    setAutoUpright: (flag) => {
      autoUpright = Boolean(flag);
      if (state === 'folded') revealNumeralsAndIgnite();
    },
    setFoldSpeed: (spd) => { foldSpeed = Math.max(0.25, spd); },
    getState: () => state,
    /** How far (radians) the idle nudge currently has the first hinge hopped up; 0 when at rest. */
    getNudgeLift: () => (state === 'folded' && pivotSteps[0] ? Math.abs(pivotSteps[0].targetAngle - pivotSteps[0].pivot.rotation.z) : 0),
    getInteractiveObjects: () => (state === 'intact' ? hingePins : handleHitMesh ? [handleHitMesh] : []),
    update,
  };
}
