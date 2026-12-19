// obeliskFolding.js — Standalone Three.js ES Module (Math Things. · Prime Altar)
// Chops into groups from the top, keeping every remaining unit on the floor.
// The same hinges unfold for a lift or a Build multiplication.
// Usage:
//   import { createFoldableObelisk } from './obeliskFolding.js';
//   const obelisk = createFoldableObelisk(THREE, { value: 12, unitSize: 0.72, autoUpright: true });
//   scene.add(obelisk.group);
//   obelisk.foldBy(3); // folds 12 into 4 segments of 3 (prime ignition on slam!)
//   obelisk.liftBackUp(); // after the slam, return to the intact 12
//   // In your animation loop:
//   obelisk.update(deltaSeconds, elapsedSeconds);

import { isPrime, trialSizes, chop, clamp, floorCell } from '../logic.js';
import { createAccordion } from './accordion.js';

export function createFoldableObelisk(THREE_LIB, initialOptions = {}) {
  const opts = {
    value: 12,
    unitSize: 0.72,
    autoUpright: true,
    foldSpeed: 1.0,
    onSlam: null,
    onFused: null,
    tried: new Set(),
    makeOne: null,
    ...initialOptions,
  };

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
  let active = null;
  let intact, ring, rack, hingePins, handleHitMesh;
  let segNodes = [], pivotSteps = [], loose = [];
  let progress = 0, animation = null;
  let foldedScale = 1;
  let marks = [];
  let autoUpright = opts.autoUpright;
  let foldSpeed = opts.foldSpeed;
  // Idle lift nudge: while folded, the first hinge hops up a touch to hint "pull the green handle".
  const NUDGE_FIRST = 3.5, NUDGE_EVERY = 4.0, NUDGE_RISE = 0.22, NUDGE_SETTLE = 0.28, NUDGE_RAD = 0.20;
  let idleClock = 0, idleDelay = NUDGE_FIRST, nudgeT = -1;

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


  function clearPart(part) {
    if (!part) return;
    root.remove(part);
    const geos = new Set(), mats = new Set();
    part.traverse(o => {
      if (o.userData.keep) return; // the mirrored units share the reflection probe
      if (o.geometry) geos.add(o.geometry);
      if (o.material) mats.add(o.material);
    });
    geos.forEach(g => g.dispose());
    mats.forEach(m => {
      if ([primeCoreMat, glassVesselMat, hingeMat, handleMat].includes(m)) return;
      m.map?.dispose?.();
      m.dispose();
    });
  }

  function refreshMarks() {
    for (const { d, scratch, pin } of marks) {
      const attempted = opts.tried.has(d);
      scratch.visible = attempted && currentValue % d !== 0;
      pin.material = attempted && !scratch.visible ? handleMat : hingeMat;
      pin.userData.attempted = attempted;
    }
  }

  function buildIntact(val) {
    currentValue = val;
    clearPart(intact);
    intact = new THREE_LIB.Group();
    root.add(intact);
    marks = [];
    hingePins = [];
    const H = val * W;
    // A candidate prime is indistinguishable from an untested composite.
    const body = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(W, H, D),
      new THREE_LIB.MeshStandardMaterial({ color: 0xffffff, map: makeSteelTexture(val), metalness: 0.88, roughness: 0.36 }));
    body.position.y = H / 2;
    body.castShadow = body.receiveShadow = true;
    const label = makeNumeralMesh(val, false);
    label.position.y = H * (val === 4 ? 0.375 : 0.5);
    label.material.opacity = 1;
    label.renderOrder = 3;
    intact.add(body, label);

    // The collar sits at sqrt(N), measured down from the very same top
    // edge as the pins. A seam exactly on the collar is playable.
    const boundary = Math.sqrt(val);
    ring = new THREE_LIB.Mesh(new THREE_LIB.TorusGeometry(W * 0.78, W * 0.047, 10, 56),
      new THREE_LIB.MeshStandardMaterial({ color: 0xf3d28d, metalness: 0.76, roughness: 0.22,
        emissive: 0xf8b153, emissiveIntensity: 0.5 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = H - boundary * W;
    ring.userData = { kind: 'boundary', size: boundary };
    ring.visible = val >= 4;
    intact.add(ring);

    const pinGeo = new THREE_LIB.CylinderGeometry(W * 0.095, W * 0.095, D * 1.08, 20);
    pinGeo.rotateX(Math.PI / 2);
    for (const d of trialSizes(val)) {
      const y = H - d * W;
      const pin = new THREE_LIB.Mesh(pinGeo, hingeMat);
      pin.position.set(-W * 0.55, y, 0);
      pin.userData = { kind: 'hinge', divisor: d };
      hingePins.push(pin);

      const scratch = new THREE_LIB.Group();
      scratch.position.set(0, y, D * 0.524);
      scratch.rotation.z = 0.23;
      const cut = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(W * 0.94, W * 0.08, W * 0.018),
        new THREE_LIB.MeshBasicMaterial({ color: 0x10141a }));
      const edge = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(W * 0.92, W * 0.032, W * 0.018),
        new THREE_LIB.MeshBasicMaterial({ color: 0xffbb74 }));
      edge.position.y = -W * 0.043;
      scratch.add(cut, edge);
      scratch.userData = { kind: 'scratch', divisor: d };
      marks.push({ d, pin, scratch });
      intact.add(pin, scratch);
    }
    refreshMarks();
    state = 'intact';
  }

  function buildSegmentedTree(trial) {
    const { size, count, remainder } = trial;
    const h = size * W;
    // No prime material (or award) on a failed trial.
    const ignite = !remainder && isPrime(size);
    const steelMat = new THREE_LIB.MeshStandardMaterial({
      color: 0xffffff, map: makeSteelTexture(size), metalness: 0.88, roughness: 0.36,
    });
    const steelGeo = new THREE_LIB.BoxGeometry(W, h, D);
    const numeral = makeNumeralMesh(size, ignite);
    numeral.renderOrder = 3;
    rack = createAccordion(THREE_LIB, count, W, h);
    pivotSteps = rack.steps;
    intact.visible = false;
    root.add(rack.group);
    segNodes = rack.segments.map(center => {
      const body = new THREE_LIB.Mesh(steelGeo, steelMat);
      body.castShadow = body.receiveShadow = true;
      const label = numeral.clone();
      label.renderOrder = 3;
      center.add(body, label);
      let prime = null;
      if (ignite) {
        prime = new THREE_LIB.Group();
        prime.visible = false;
        const core = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(W * 0.86, h * 0.94, D * 0.86), primeCoreMat);
        core.renderOrder = 1;
        const vessel = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(W, h, D), glassVesselMat);
        vessel.renderOrder = 2;
        prime.add(core, vessel);
        center.add(prime);
      }
      center.userData = { kind: 'group', units: size };
      return { body, prime, label };
    });

    handleHitMesh = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(W * 0.91, Math.max(0.065, W * 0.108), D * 0.15), handleMat);
    handleHitMesh.position.set(0, h / 2 + W * 0.05, D * 0.48);
    handleHitMesh.userData = { kind: 'handle' };
    rack.segments[count - 1].add(handleHitMesh);

    // The top-down chop leaves the short end at the foot. These are the
    // actual remaining units. They travel out and come back with the lift.
    loose = Array.from({ length: remainder }, (_, i) => {
      const one = opts.makeOne ? opts.makeOne(W) : new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(W, W, D), hingeMat);
      one.userData.kind = 'remainder';
      one.userData.units = 1;
      root.add(one);
      return one;
    });
    pose(0);
  }

  function pose(t) {
    progress = t;
    rack.pose(t, autoUpright);
    // The base remains planted. Interpolating inverse scale tracks the
    // shrinking height of the accordion without a jump after the slam.
    const scale = 1 / (1 - t + t / foldedScale);
    root.scale.setScalar(scale);
    if (!loose.length) return;
    const slide = Math.min(1, t * 4);
    const settle = clamp((t - 0.25) * 2.6, 0, 1);
    rack.group.position.y = loose.length * W * (1 - settle * settle);
    loose.forEach((one, i) => {
      const cell = floorCell(i);
      one.position.set(W * cell.x * (1 - (1 - slide) ** 2),
        W * (0.5 + i * (1 - settle * settle)), -cell.row * Math.min(7 * W, 3.85 / scale) * slide);
    });
  }

  function revealNumeralsAndIgnite(show) {
    cancelNudge();
    for (const node of segNodes) {
      node.label.material.opacity = show ? 1 : 0;
      if (node.prime) {
        node.body.visible = !show;
        node.prime.visible = show;
      }
    }
  }

  function finishPose() {
    animation = null;
    if (progress === 1) {
      state = 'folded';
      revealNumeralsAndIgnite(true);
    } else {
      state = 'intact';
      clearPart(rack.group);
      loose.forEach(clearPart);
      rack = active = handleHitMesh = null;
      segNodes = []; pivotSteps = []; loose = [];
      intact.visible = true;
      refreshMarks();
      opts.onFused?.({ value: currentValue });
    }
  }

  function animateTo(to) {
    const seconds = to === 1 ? 0.42 : 0.36;
    const duration = Math.min(2.2, seconds * pivotSteps.length) / foldSpeed;
    animation = { from: progress, to, t: 0, duration: duration * Math.abs(to - progress) };
    state = to === 1 ? 'folding' : 'lifting';
    if (!animation.duration) finishPose();
  }

  function foldBy(d) {
    const trial = chop(currentValue, d);
    if (!trial || state !== 'intact') return false;
    active = trial;
    buildSegmentedTree(trial);
    animateTo(1);
    return true;
  }

  function liftBackUp() {
    if (state !== 'folded') return false;
    revealNumeralsAndIgnite(false);
    animateTo(0);
    return true;
  }

  function beginManualLift() {
    if (state !== 'folded') return false;
    state = 'manual_lift';
    revealNumeralsAndIgnite(false);
    return true;
  }

  function setLiftProgress(p) {
    if (state === 'manual_lift') pose(1 - clamp(p, 0, 1));
  }

  function endManualLift(p) {
    if (state === 'manual_lift') animateTo(p >= 0.42 ? 0 : 1);
  }

  function update(dt, elapsed) {
    primeUniforms.uTime.value = elapsed;
    const pulse = 0.55 + 0.45 * Math.sin(elapsed * 2.4);
    hingeMat.emissiveIntensity = 0.15 + pulse * 0.45;
    const folded = state === 'folded';
    handleMat.emissiveIntensity = folded ? 0.9 + pulse * 1.3 : 0.7 + pulse * 0.9;
    if (handleHitMesh) handleHitMesh.scale.set(1, folded ? 1 + 0.45 * pulse : 1, 1);
    updateNudge(dt);

    if (!animation) return;
    const a = animation;
    a.t = Math.min(1, a.t + dt / a.duration);
    const before = Math.floor(progress * pivotSteps.length);
    pose(a.t === 1 ? a.to : a.from + (a.to - a.from) * a.t);
    if (a.from === 0 && Math.floor(progress * pivotSteps.length) > before) {
      opts.onSlam?.({ segSize: active.size, isPrime: !active.remainder && isPrime(active.size) });
    }
    if (a.t === 1) finishPose();
  }

  buildIntact(opts.value);
  return {
    group: root, foldBy, liftBackUp, beginManualLift, setLiftProgress, endManualLift, update,
    dispose() {
      clearPart(intact);
      clearPart(rack?.group);
      loose.forEach(clearPart);
      for (const m of [primeCoreMat, glassVesselMat, hingeMat, handleMat]) m.dispose();
    },
    setValue: n => {
      if (rack) { pose(0); finishPose(); }
      buildIntact(n);
    },
    setAutoUpright: flag => { autoUpright = Boolean(flag); if (rack) pose(progress); },
    setFoldSpeed: spd => { foldSpeed = Math.max(0.25, spd); },
    setFoldedScale: scale => { foldedScale = scale; if (rack) pose(progress); },
    getState: () => state,
    getTrial: () => active,
    getGroups: () => rack?.segments ?? [],
    getRemainders: () => loose,
    getBoundary: () => ring,
    getNudgeLift: () => (state === 'folded' && pivotSteps[0] ? Math.abs(pivotSteps[0].targetAngle - pivotSteps[0].pivot.rotation.z) : 0),
    getInteractiveObjects: () => (state === 'intact' ? hingePins : handleHitMesh ? [handleHitMesh] : []),
  };
}
