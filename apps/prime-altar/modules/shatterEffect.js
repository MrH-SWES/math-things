// shatterEffect.js — Standalone Three.js ES Module (Math Things. · Prime Altar)
// Dual high-impact shatter system:
//   1. triggerPrimeShatter(origin, sizeVec)  — 65ms crack hit-stop -> shockwave rings, 20 escaping
//      billowing pink/blue fog wisps, and 56 faceted glass shards bouncing on the floor.
//   2. triggerCeilingShatter(origin, sizeVec) — 65ms laser impact freeze -> 64 streaking sparks
//      and 44 heavy Pizza Steel chunks bouncing with secondary spark pops.
// Usage:
//   import { createShatterSystem } from './shatterEffect.js';
//   const shatter = createShatterSystem(THREE, { floorY: 0.42 });
//   scene.add(shatter.group);
//   shatter.triggerCeilingShatter(new THREE.Vector3(0, 6, -5.5), new THREE.Vector3(0.8, 2.4, 0.8));
//   // In your animation loop:
//   shatter.update(deltaSeconds);

export function createShatterSystem(THREE, options = {}) {
  const {
    floorY = 0,
    gravity = 24,
    forceScale = 1.0,
    timeScale = 1.0,
    onShake = null,
  } = options;

  const group = new THREE.Group();
  group.name = 'PrimeAltarShatterSystem';

  const activeEffects = [];
  let currentTimeScale = timeScale;
  let currentForceScale = forceScale;

  // Shared materials
  const glassShardMat = new THREE.MeshPhysicalMaterial({
    color: 0xeef6ff,
    transmission: 0.85,
    transparent: true,
    opacity: 0.78,
    roughness: 0.08,
    metalness: 0.1,
    ior: 1.52,
    side: THREE.DoubleSide,
  });

  const steelChunkMat = new THREE.MeshStandardMaterial({
    color: 0x464e58,
    metalness: 0.88,
    roughness: 0.36,
  });

  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  function makeWispTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.45, 'rgba(255,140,210,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const wispTex = makeWispTexture();

  // Irregular faceted shard geometries
  const shardGeos = [
    new THREE.TetrahedronGeometry(0.14, 0),
    new THREE.OctahedronGeometry(0.11, 0),
    new THREE.DodecahedronGeometry(0.10, 0),
  ];
  const sparkGeo = new THREE.BoxGeometry(0.035, 0.035, 0.28);

  function spawnBurst({ kind, origin, sizeVec }) {
    const isPrime = kind === 'prime';
    const fxGroup = new THREE.Group();
    group.add(fxGroup);

    // Core flash light
    const flashLight = new THREE.PointLight(isPrime ? 0xff4da6 : 0xff4422, isPrime ? 6.5 : 5.0, 12, 1.5);
    flashLight.position.copy(origin);
    fxGroup.add(flashLight);

    // Expanding shockwave ring
    const ringGeo = new THREE.RingGeometry(0.15, 0.32, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: isPrime ? 0xff70c2 : 0xff5533,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.copy(origin);
    ringMesh.rotation.x = Math.PI / 2;
    fxGroup.add(ringMesh);

    const pieces = [];
    const wisps = [];
    const sparks = [];

    const shardCount = isPrime ? 56 : 44;
    const halfX = (sizeVec?.x || 1) * 0.5;
    const halfY = (sizeVec?.y || 1) * 0.5;
    const halfZ = (sizeVec?.z || 1) * 0.5;

    for (let i = 0; i < shardCount; i++) {
      const geo = shardGeos[i % shardGeos.length];
      const mesh = new THREE.Mesh(geo, isPrime ? glassShardMat : steelChunkMat);
      const lx = (Math.random() * 2 - 1) * halfX;
      const ly = (Math.random() * 2 - 1) * halfY;
      const lz = (Math.random() * 2 - 1) * halfZ;
      mesh.position.set(origin.x + lx, origin.y + ly, origin.z + lz);
      mesh.scale.set(
        0.5 + Math.random() * 1.1,
        0.3 + Math.random() * 0.9,
        0.5 + Math.random() * 1.1
      );
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      mesh.castShadow = true;
      fxGroup.add(mesh);

      const dir = new THREE.Vector3(lx, ly + (isPrime ? 0.45 : -0.15), lz).normalize();
      if (dir.lengthSq() < 0.01) dir.set(Math.random() - 0.5, 0.5, Math.random() - 0.5).normalize();
      const speed = (isPrime ? 5.0 + Math.random() * 6.5 : 3.5 + Math.random() * 5.2) * currentForceScale;
      pieces.push({
        mesh,
        vel: dir.multiplyScalar(speed),
        angVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        bounced: false,
      });
    }

    if (isPrime) {
      // 20 escaping silky pink/blue fog wisps
      for (let i = 0; i < 20; i++) {
        const isBlue = i % 2 === 0;
        const mat = new THREE.SpriteMaterial({
          map: wispTex,
          color: isBlue ? 0x26c6ff : 0xff2e93,
          transparent: true,
          opacity: 0.82,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(mat);
        sp.position.copy(origin);
        const s = 0.65 + Math.random() * 0.85;
        sp.scale.set(s, s, 1);
        fxGroup.add(sp);
        wisps.push({
          sprite: sp,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 4.5,
            1.2 + Math.random() * 3.8,
            (Math.random() - 0.5) * 4.5
          ).multiplyScalar(currentForceScale),
          growRate: 1.4 + Math.random() * 1.2,
        });
      }
    } else {
      // 64 streaking metallic impact sparks
      for (let i = 0; i < 64; i++) {
        const mesh = new THREE.Mesh(sparkGeo, sparkMat.clone());
        mesh.position.set(
          origin.x + (Math.random() - 0.5) * halfX * 1.2,
          origin.y + halfY * 0.6,
          origin.z + (Math.random() - 0.5) * halfZ * 1.2
        );
        fxGroup.add(mesh);
        sparks.push({
          mesh,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 12,
            -1.0 + Math.random() * 6.5,
            (Math.random() - 0.5) * 12
          ).multiplyScalar(currentForceScale),
          life: 0.45 + Math.random() * 0.55,
          age: 0,
        });
      }
    }

    if (typeof onShake === 'function') {
      onShake(isPrime ? 0.32 : 0.24);
    }

    activeEffects.push({
      fxGroup,
      flashLight,
      ringMesh,
      pieces,
      wisps,
      sparks,
      hitStop: 0.065, // 65ms tactile impact freeze
      age: 0,
      maxAge: 2.6,
    });
  }

  function triggerPrimeShatter(origin, sizeVec) {
    spawnBurst({ kind: 'prime', origin: origin.clone(), sizeVec });
  }

  function triggerCeilingShatter(origin, sizeVec) {
    spawnBurst({ kind: 'ceiling', origin: origin.clone(), sizeVec });
  }

  function update(rawDt) {
    const dt = Math.min(0.05, rawDt) * currentTimeScale;

    for (let i = activeEffects.length - 1; i >= 0; i--) {
      const fx = activeEffects[i];

      if (fx.hitStop > 0) {
        fx.hitStop -= rawDt;
        continue;
      }

      fx.age += dt;
      const u = Math.min(1, fx.age / fx.maxAge);

      // Flash & shockwave ring decay
      fx.flashLight.intensity = Math.max(0, fx.flashLight.intensity * Math.pow(0.015, dt));
      const rScale = 1 + fx.age * 11.5;
      fx.ringMesh.scale.set(rScale, rScale, 1);
      fx.ringMesh.material.opacity = Math.max(0, 0.9 * (1 - fx.age * 2.2));

      // Shards / chunks ballistic physics with floor bounce
      for (const p of fx.pieces) {
        p.vel.y -= gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.angVel.x * dt;
        p.mesh.rotation.y += p.angVel.y * dt;
        p.mesh.rotation.z += p.angVel.z * dt;

        if (p.mesh.position.y < floorY + 0.06) {
          p.mesh.position.y = floorY + 0.06;
          p.vel.y = Math.abs(p.vel.y) * 0.42;
          p.vel.x *= 0.72;
          p.vel.z *= 0.72;
          p.angVel.multiplyScalar(0.65);
          p.bounced = true;
        }
        if (u > 0.72) {
          const shrink = Math.max(0.001, 1 - (u - 0.72) / 0.28);
          p.mesh.scale.multiplyScalar(Math.pow(shrink, dt * 8));
        }
      }

      // Escaping fog wisps
      for (const w of fx.wisps) {
        w.sprite.position.addScaledVector(w.vel, dt);
        w.vel.multiplyScalar(Math.pow(0.25, dt));
        w.sprite.scale.x += w.growRate * dt;
        w.sprite.scale.y += w.growRate * dt;
        w.sprite.material.opacity = Math.max(0, 0.82 * (1 - u * 1.25));
      }

      // Streaking sparks
      for (const s of fx.sparks) {
        s.age += dt;
        s.vel.y -= gravity * 0.65 * dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        if (s.vel.lengthSq() > 0.01) {
          s.mesh.lookAt(s.mesh.position.clone().add(s.vel));
        }
        s.mesh.material.opacity = Math.max(0, 1 - s.age / s.life);
      }

      if (fx.age >= fx.maxAge) {
        fx.ringMesh.geometry.dispose();
        fx.ringMesh.material.dispose();
        fx.wisps.forEach((w) => w.sprite.material.dispose());
        fx.sparks.forEach((s) => s.mesh.material.dispose());
        group.remove(fx.fxGroup);
        activeEffects.splice(i, 1);
      }
    }
  }

  function clear() {
    while (activeEffects.length > 0) {
      const fx = activeEffects.pop();
      group.remove(fx.fxGroup);
    }
  }

  return {
    group,
    triggerPrimeShatter,
    triggerCeilingShatter,
    setTimeScale: (s) => { currentTimeScale = Math.max(0.1, s); },
    setForceScale: (f) => { currentForceScale = Math.max(0.25, f); },
    clear,
    update,
  };
}
