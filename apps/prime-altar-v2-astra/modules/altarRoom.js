// altarRoom.js — Standalone Three.js ES Module (Math Things. · Prime Altar)
// Brutalist concrete cavern, wide stage + semicircle step, zero-decay chiaroscuro lighting rig
// (ambient scalable all the way to 0.0), matte black soapstone foreground altar (up to 16 sorted
// factor trinkets), and sculpted 3D floating room numeral with 2 AM alley-neon green exit glow.
// Usage:
//   import { createAltarRoom } from './altarRoom.js';
//   const room = createAltarRoom(THREE, { roomNumber: 12, solved: false, ambientLevel: 0.22 });
//   scene.add(room.group);
//   // In your animation loop:
//   room.update(elapsedSeconds);

export function createAltarRoom(THREE_LIB, initialOptions = {}) {
  const opts = {
    roomNumber: 12,
    solved: false,
    ambientLevel: 0.22,    // 0.0 (pure spotlight chiaroscuro) to 1.5
    spotLevel: 2.2,
    altarFillLevel: 1.45,
    onExitTap: null,
    ...initialOptions,
  };

  const root = new THREE_LIB.Group();
  root.name = 'PrimeAltarRoom';

  // --- Procedural Poured Brutalist Concrete Texture (formwork seams + tie holes) ---
  function makeConcreteTexture() {
    const size = 1024;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#686f78';
    ctx.fillRect(0, 0, size, size);

    // Mottled aggregate grain
    for (let i = 0; i < 14000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const w = 1 + Math.random() * 3;
      const v = Math.random() > 0.5 ? 255 : 0;
      ctx.fillStyle = `rgba(${v},${v},${v},${0.02 + Math.random() * 0.045})`;
      ctx.fillRect(x, y, w, w);
    }

    // Formwork grid seams
    ctx.strokeStyle = 'rgba(20, 24, 28, 0.55)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      const p = (i / 4) * size;
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
    }

    // Recessed tie-rod holes in each panel
    for (let gx = 0; gx < 4; gx++) {
      for (let gy = 0; gy < 4; gy++) {
        const px = gx * 256;
        const py = gy * 256;
        const holes = [
          [px + 54, py + 54],
          [px + 202, py + 54],
          [px + 54, py + 202],
          [px + 202, py + 202],
        ];
        holes.forEach(([hx, hy]) => {
          ctx.fillStyle = 'rgba(18, 20, 24, 0.72)';
          ctx.beginPath();
          ctx.arc(hx, hy, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(210, 220, 232, 0.18)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        });
      }
    }

    const tex = new THREE_LIB.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE_LIB.RepeatWrapping;
    tex.repeat.set(3, 2);
    tex.colorSpace = THREE_LIB.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  function makeSoapstoneTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1b1f25';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = Math.random() > 0.5 ? 255 : 0;
      ctx.fillStyle = `rgba(${v},${v},${v},${0.02 + Math.random() * 0.035})`;
      ctx.fillRect(x, y, 2, 2);
    }
    const tex = new THREE_LIB.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE_LIB.RepeatWrapping;
    tex.repeat.set(4, 1);
    tex.colorSpace = THREE_LIB.SRGBColorSpace;
    return tex;
  }

  const concreteTex = makeConcreteTexture();
  const floorTex = concreteTex.clone();
  floorTex.needsUpdate = true;
  floorTex.repeat.set(6, 4);

  const concreteMat = new THREE_LIB.MeshStandardMaterial({
    color: 0xbcc4ce,
    map: concreteTex,
    roughness: 0.90,
    metalness: 0.05,
  });

  const floorMat = new THREE_LIB.MeshStandardMaterial({
    color: 0xaeb6c0,
    map: floorTex,
    roughness: 0.88,
    metalness: 0.06,
  });

  const soapstoneMat = new THREE_LIB.MeshStandardMaterial({
    color: 0x22272e,
    map: makeSoapstoneTexture(),
    roughness: 0.84,
    metalness: 0.10,
  });

  const steelMat = new THREE_LIB.MeshStandardMaterial({
    color: 0x8f9aa6,
    roughness: 0.32,
    metalness: 0.90,
  });

  // --- Wide Open Brutalist Floor, Back Wall & Continuous Stage + Semicircle Step ---
  const mainFloor = new THREE_LIB.Mesh(new THREE_LIB.PlaneGeometry(140, 80), floorMat);
  mainFloor.rotation.x = -Math.PI / 2;
  mainFloor.position.set(0, 0, -8);
  mainFloor.receiveShadow = true;
  root.add(mainFloor);

  const backWall = new THREE_LIB.Mesh(new THREE_LIB.PlaneGeometry(140, 64), concreteMat);
  // Center a concrete panel behind the glass, keeping the joint out of
  // the vertical axis where it could be mistaken for part of the object.
  backWall.position.set(140 / 24, 32, -14);
  backWall.receiveShadow = true;
  root.add(backWall);

  // Continuous full-width stage at z = -5.5
  const stageH = 0.42;
  const stageSlab = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(120, stageH, 14), concreteMat);
  stageSlab.position.set(0, stageH / 2, -11.5);
  stageSlab.receiveShadow = true;
  stageSlab.castShadow = true;
  root.add(stageSlab);

  // Semicircle step leading up to the stage
  const stepGeo = new THREE_LIB.CylinderGeometry(3.8, 4.0, stageH * 0.55, 48, 1, false, -Math.PI / 2, Math.PI);
  const stepMesh = new THREE_LIB.Mesh(stepGeo, concreteMat);
  stepMesh.position.set(0, stageH * 0.275, -4.5);
  stepMesh.receiveShadow = true;
  stepMesh.castShadow = true;
  root.add(stepMesh);

  // Anchor point where the obelisk stands on the stage
  const stageAnchor = new THREE_LIB.Group();
  stageAnchor.name = 'ObeliskStageAnchor';
  stageAnchor.position.set(0, stageH, -5.5);
  root.add(stageAnchor);

  // --- Foreground Matte Black Soapstone Altar Slab (wide enough for 16 uniform trinkets) ---
  const altarGroup = new THREE_LIB.Group();
  altarGroup.name = 'SoapstoneAltar';
  altarGroup.position.set(0, 0, 2.2);
  root.add(altarGroup);

  const altarW = 14.8;
  const altarH = 1.65;
  const altarD = 1.65;
  const topThick = 0.22;

  const altarBase = new THREE_LIB.Mesh(
    new THREE_LIB.BoxGeometry(altarW * 0.94, altarH - topThick, altarD * 0.86),
    concreteMat
  );
  altarBase.position.set(0, (altarH - topThick) / 2, 0);
  altarBase.castShadow = true;
  altarBase.receiveShadow = true;
  altarGroup.add(altarBase);

  const altarTop = new THREE_LIB.Mesh(
    new THREE_LIB.BoxGeometry(altarW, topThick, altarD),
    soapstoneMat
  );
  altarTop.position.set(0, altarH - topThick / 2, 0);
  altarTop.castShadow = true;
  altarTop.receiveShadow = true;
  altarGroup.add(altarTop);

  // Recessed brushed-steel PrimeDex docking rail tucked cleanly under the front lip
  const dockRail = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(altarW * 0.96, 0.06, 0.08), steelMat);
  dockRail.position.set(0, altarH - topThick - 0.04, altarD / 2 - 0.06);
  altarGroup.add(dockRail);

  const trinketLayer = new THREE_LIB.Group();
  trinketLayer.name = 'AltarTrinketLayer';
  trinketLayer.position.set(0, altarH, 0);
  altarGroup.add(trinketLayer);

  // --- Zero-Decay Chiaroscuro Lighting Rig (Ambient scalable down to 0.0) ---
  const hemiLight = new THREE_LIB.HemisphereLight(0xc8d4e3, 0x242930, opts.ambientLevel);
  root.add(hemiLight);

  const ambFill = new THREE_LIB.DirectionalLight(0xdbe6f2, opts.ambientLevel * 0.55);
  ambFill.position.set(-6, 14, 10);
  root.add(ambFill);

  // Overhead cold-neutral spotlight pool on the obelisk stage
  const stageSpot = new THREE_LIB.SpotLight(0xeef5ff, opts.spotLevel, 0, Math.PI / 4.8, 0.55, 0);
  stageSpot.position.set(0, 18, -3.5);
  stageSpot.target.position.set(0, stageH, -5.5);
  stageSpot.castShadow = true;
  stageSpot.shadow.mapSize.set(1024, 1024);
  stageSpot.shadow.bias = -0.0005;
  stageSpot.shadow.normalBias = 0.04;
  root.add(stageSpot, stageSpot.target);

  // Grazing spotlight on the back concrete wall behind the numeral
  const wallSpot = new THREE_LIB.SpotLight(0xd9e4f2, opts.spotLevel * 0.45, 0, Math.PI / 3.2, 0.72, 0);
  wallSpot.position.set(0, 16, -6.5);
  wallSpot.target.position.set(0, 8.5, -14);
  root.add(wallSpot, wallSpot.target);

  // Diffuse overhead fill on the foreground soapstone altar (controlled to prevent mirror glare)
  const altarSpot = new THREE_LIB.SpotLight(0xe6edf5, opts.altarFillLevel, 0, Math.PI / 3.0, 0.82, 0);
  altarSpot.position.set(0, 8.2, 3.6);
  altarSpot.target.position.set(0, altarH, 2.2);
  root.add(altarSpot, altarSpot.target);

  // --- Sculpted 3D Floating Room Numeral (10 stacked alpha-tested planes, no backing box) ---
  const numeralGroup = new THREE_LIB.Group();
  numeralGroup.name = 'RoomExitNumeral';
  numeralGroup.position.set(0, 10.2, -13.2);
  root.add(numeralGroup);

  let isSolved = Boolean(opts.solved);
  let numeralFrontMat = null;
  let numeralBodyMats = [];
  let numeralHitMesh = null;

  function buildRoomNumeral(num) {
    if (numeralHitMesh) {
      numeralHitMesh.geometry.dispose();
      numeralFrontMat.map.dispose();
      numeralFrontMat.dispose();
      numeralBodyMats.forEach(m => m.dispose());
    }
    while (numeralGroup.children.length > 0) numeralGroup.remove(numeralGroup.children[0]);
    numeralBodyMats = [];

    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);
    const txt = String(num);
    const fs = txt.length >= 3 ? 220 : txt.length === 2 ? 290 : 340;
    ctx.font = `800 ${fs}px "Lexend", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(txt, 256, 266);

    const tex = new THREE_LIB.CanvasTexture(c);
    tex.colorSpace = THREE_LIB.SRGBColorSpace;

    const span = 4.6;
    const layers = 10;
    const depth = 0.34;
    const planeGeo = new THREE_LIB.PlaneGeometry(span, span);

    for (let i = 0; i < layers; i++) {
      const isFront = i === layers - 1;
      const mat = new THREE_LIB.MeshStandardMaterial({
        color: isFront ? 0x6f7882 : 0x3a4048,
        map: tex,
        alphaMap: tex,
        alphaTest: 0.45,
        transparent: false,
        roughness: isFront ? 0.55 : 0.78,
        metalness: isFront ? 0.25 : 0.15,
        emissive: new THREE_LIB.Color(0x1db954),
        emissiveIntensity: 0,
      });
      const slice = new THREE_LIB.Mesh(planeGeo, mat);
      slice.position.z = (i / (layers - 1)) * depth;
      slice.userData = { kind: 'exitNumeral', roomNumber: num };
      numeralGroup.add(slice);
      if (isFront) {
        numeralFrontMat = mat;
        numeralHitMesh = slice;
      } else {
        numeralBodyMats.push(mat);
      }
    }
  }

  // --- Helper: Square 1:1 Unstretched Obelisk Numeral Plane (fixes vertical elongation) ---
  function createSquareObeliskNumeral(num, width = 0.82, isPrimeStyle = false) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    const txt = String(num);
    const fs = txt.length >= 3 ? 190 : txt.length === 2 ? 250 : 300;
    ctx.font = `800 ${fs}px "Lexend", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (isPrimeStyle) {
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 24;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(txt, 256, 266);
    } else {
      ctx.strokeStyle = '#14181e';
      ctx.lineWidth = 18;
      ctx.lineJoin = 'round';
      ctx.strokeText(txt, 256, 266);
      ctx.fillStyle = '#edf2f7';
      ctx.fillText(txt, 256, 266);
    }
    const tex = new THREE_LIB.CanvasTexture(c);
    tex.colorSpace = THREE_LIB.SRGBColorSpace;
    const mat = new THREE_LIB.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE_LIB.DoubleSide,
    });
    return new THREE_LIB.Mesh(new THREE_LIB.PlaneGeometry(width, width), mat);
  }

  // Keep the caller's order, including the spaces for missing factors.
  // Factor gives us the sorted factors. Build gives us the order of play.
  function layoutAltarTrinkets(trinketGroups) {
    const count = trinketGroups.length;
    const pitch = Math.min(0.92, (altarW - 0.8) / Math.max(1, count));
    const startX = -((count - 1) * pitch) / 2;
    trinketGroups.forEach((g, idx) => {
      g.position.set(startX + idx * pitch, 0.44, 0);
    });
  }

  function setAmbientLevel(level) {
    const v = Math.max(0, Math.min(1.5, level));
    hemiLight.intensity = v;
    ambFill.intensity = v * 0.55;
  }

  function setSpotLevel(level) {
    const v = Math.max(0, level);
    stageSpot.intensity = v;
    wallSpot.intensity = v * 0.45;
  }

  function setAltarFillLevel(level) {
    altarSpot.intensity = Math.max(0, level);
  }

  function setSolved(flag) {
    isSolved = Boolean(flag);
    if (!isSolved) {
      if (numeralFrontMat) {
        numeralFrontMat.emissiveIntensity = 0;
        numeralFrontMat.color.setHex(0x6f7882);
      }
      numeralBodyMats.forEach((m) => { m.emissiveIntensity = 0; });
    }
  }

  function setRoomNumber(num) {
    opts.roomNumber = num;
    buildRoomNumeral(num);
    setSolved(isSolved);
  }

  function update(elapsed) {
    if (!isSolved || !numeralFrontMat) return;
    // Grimy 2 AM alley-neon asymmetric breathing curve: lingers dim, swells briefly at apex
    const wave = Math.pow(0.5 + 0.5 * Math.sin(elapsed * 1.45), 4.0);
    numeralFrontMat.color.setHex(0x8be2a4);
    numeralFrontMat.emissiveIntensity = 0.22 + wave * 1.45;
    numeralBodyMats.forEach((m) => {
      m.emissiveIntensity = 0.10 + wave * 0.55;
    });
  }

  buildRoomNumeral(opts.roomNumber);

  return {
    group: root,
    stageAnchor,
    trinketLayer,
    numeralGroup,
    getExitHitMesh: () => numeralHitMesh,
    createSquareObeliskNumeral,
    layoutAltarTrinkets,
    setRoomNumber,
    setSolved,
    setAmbientLevel,
    setSpotLevel,
    setAltarFillLevel,
    update,
  };
}
