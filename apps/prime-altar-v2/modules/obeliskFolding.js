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

  // --- Shared Prime Spiral Nebula Shader ---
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
      precision mediump float;
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        float spiral = 0.5 + 0.5 * cos(3.0 * (a + log(r + 0.14) * 2.5) - uTime * 1.5);
        float arm = pow(spiral, 1.8) * exp(-r * r * 1.6);
        vec3 cyan = vec3(0.0, 0.88, 1.0);
        vec3 pink = vec3(1.0, 0.14, 0.58);
        vec3 col = mix(cyan, pink, 0.5 + 0.5 * sin(a * 2.0 - uTime * 0.8));
        float core = exp(-r * r * 9.0);
        gl_FragColor = vec4(col * arm * 1.5 + vec3(1.0, 0.96, 0.95) * core * 1.35, 0.96);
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
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#ffffff';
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
  const _worldQuat = new THREE_LIB.Quaternion();
  const _worldUp = new THREE_LIB.Vector3();

  function clearRoot() {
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
    handleMat.emissiveIntensity = 0.7 + pulse * 0.9;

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
    getInteractiveObjects: () => (state === 'intact' ? hingePins : handleHitMesh ? [handleHitMesh] : []),
    update,
  };
}
