import { ONE_VOLUME, DISK_DEPTH as T, DISK_ARC as ARC, DISK_RADIUS as R, WELL_CLEARANCE as CLEAR, WELL_RADIUS, WELL_SEGMENTS } from '../units.js';
import { FRACTION_DENOMINATORS, fractionColor } from '../math-things-fractions.js';
// Adapted from apps/fraction-pieces/index.html @ d93c4eb. Coordinates are local to group.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mount(ctx) {
  const { group, canvas, camera, on } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="header-controls">
<div class="pv-toggle-wrap">
<svg class="pv-icon" width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true" focusable="false">
<rect x="1" y="1" width="20" height="20" rx="4" fill="#D1AE6C"/>
<text x="11" y="9.2" text-anchor="middle" font-family="Lexend, system-ui, sans-serif" font-size="8" font-weight="800" fill="#1D1D1F">1</text>
<rect x="6.5" y="10.4" width="9" height="1.3" rx=".6" fill="#1D1D1F"/>
<text x="11" y="19" text-anchor="middle" font-family="Lexend, system-ui, sans-serif" font-size="8" font-weight="800" fill="#1D1D1F">4</text>
</svg>
<label class="pv-pill" title="Show fractions on the pieces">
<input type="checkbox" id="labels" checked aria-label="Show fraction labels on the pieces">
<span class="pv-pill-track"><span class="pv-pill-thumb"></span></span>
</label>
</div>
<div class="wholes-wrap">
<svg class="pv-icon" width="30" height="18" viewBox="0 0 30 18" fill="none" aria-hidden="true" focusable="false">
<circle cx="8" cy="9" r="7" fill="#D1D1D6" stroke="#AEAEB2" stroke-width="1.2"/>
<rect x="17.5" y="5" width="11.5" height="8" rx="1.5" fill="#D1D1D6" stroke="#AEAEB2" stroke-width="1.2"/>
</svg>
<div class="tools" role="group" aria-label="Number of wholes">
<button class="tool" type="button" id="fewer" aria-label="One fewer whole">−</button>
<span class="count" id="wholeCount" aria-hidden="true">1</span>
<button class="tool" type="button" id="more" aria-label="One more whole">+</button>
</div>
</div>
<div class="tools">
<button class="tool" type="button" id="clear" aria-label="Put every piece away" title="Put every piece away">
<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><polyline points="3 3 3 9 9 9"/></svg>
</button>
</div>
</div>
</div>
<div class="sr-only" id="announce" aria-live="polite" role="status" aria-atomic="true"></div>`,
    ``,
  );
  const V3 = THREE.Vector3,
    TAU = Math.PI * 2,
    EPS = 1e-6;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  // Hundredths stay with the number line and decimal grids: a 1/100 wedge is a sliver.
  const DENS = FRACTION_DENOMINATORS.filter((d) => d !== 100);
  // Common thickness: equal volume means equal face area. Match the actual
  // polygon used by all the wedge meshes, not just the ideal circle formula.
  const BAR_ASPECT = 8 / 1.2;
  const wholeArea = ONE_VOLUME / T;
  const BAR_L = Math.sqrt(wholeArea * BAR_ASPECT);
  const BAR_H = wholeArea / BAR_L;
  const LIFT = 0.9; // height of a piece in the hand
  const MINI_WEDGE = 0.4,
    MINI_BAR = 0.45; // dispenser pieces are shown smaller
  const FONT = 'Lexend, system-ui, sans-serif';
  const state = { labels: true, wholes: 1 };
  // ── MATERIALS ──
  // Fully opaque enamel, exactly the number line's finish; colour from the shared palette.
  const enamel = (color) =>
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12 });
  const pieceMat = new Map(DENS.map((d) => [d, enamel(fractionColor(d))]));
  const tableMat = new THREE.MeshStandardMaterial({ color: 0xe5e5ea, roughness: 0.62 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xd1d1d6, roughness: 0.7 });
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0xdcdbdf, roughness: 0.66 });

  // ── LAYOUT ──
  // Wide screens: circles in a row on the left, bars stacked on the right (two or
  // three stacked bars stand about as tall as one circle), dispensers beneath.
  // Tall screens: circles, then bars, then dispensers. Adding a whole extends the
  // table; pieces never change size.
  const MAX_WHOLES = 3,
    PITCH = 2 * R + 0.8,
    ROW = BAR_H + 0.4;
  const isWide = () => window.innerWidth / window.innerHeight >= 1.15;
  function makeLayout(wide, n) {
    if (wide) {
      const barX = 0.7 + (n - 1) * PITCH,
        x1 = barX + BAR_L + 1;
      return {
        wide,
        n,
        circles: Array.from({ length: n }, (_, i) => ({ x: -4.6 + i * PITCH, y: 1.75 })),
        bars: Array.from({ length: n }, (_, j) => ({ x0: barX, y: 1.75 + ((n - 1) * ROW) / 2 - j * ROW })),
        wedgeSlots: DENS.map((d, i) => ({ x: -8.1 + (i % 5) * 1.85, y: -2.45 - Math.floor(i / 5) * 1.95 })),
        barSlots: DENS.map((d, i) => ({ x: 0.7 + Math.floor(i / 5) * 4.2, y: -1.75 - (i % 5) * 0.74 })),
        shelf: { x0: -9.25, x1: x1 - 0.45, y0: -5.45, y1: -1.1 },
        bounds: { x0: -9.7, x1, y0: -5.9, y1: 4.65 },
      };
    }
    const half = Math.max(5.25, (n * PITCH - 0.8) / 2 + 0.45),
      up = (n - 1) * ROW;
    return {
      wide,
      n,
      circles: Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * PITCH, y: 8.15 + up })),
      bars: Array.from({ length: n }, (_, j) => ({ x0: -BAR_L / 2, y: 4.6 + up - j * ROW })),
      wedgeSlots: DENS.map((d, i) => ({ x: -3.7 + (i % 5) * 1.85, y: 2.35 - Math.floor(i / 5) * 1.95 })),
      barSlots: DENS.map((d, i) => ({ x: -4.25 + Math.floor(i / 5) * 4.4, y: -1.15 - (i % 5) * 0.74 })),
      shelf: { x0: -half + 0.45, x1: half - 0.45, y0: -4.5, y1: 3.3 },
      bounds: { x0: -half, x1: half, y0: -4.95, y1: 11.05 + up },
    };
  }
  let L = makeLayout(isWide(), state.wholes);

  // ── GEOMETRY ──
  // All sections have their exact share of the solid, including the thinnest
  // fractions. A dark hairline draws each seam without subtracting material.
  const shapeGeos = new Map();
  const seamMat = new THREE.LineBasicMaterial({color: 0x402f40, transparent: true, opacity: 0.38, depthWrite: false});
  function fractionGeometry(kind, d) {
    const key = kind + d;
    if (shapeGeos.has(key)) return shapeGeos.get(key);
    let points;
    if (kind === 'wedge') {
      const n = ARC / d;
      if (!Number.isInteger(n)) throw new RangeError('Circle resolution must divide into equal sectors.');
      points = [new THREE.Vector2(0, 0)];
      for (let i = 0; i <= n; i++) {
        const angle = Math.PI / 2 + Math.PI / d - i * TAU / ARC;
        points.push(new THREE.Vector2(R * Math.cos(angle), R * Math.sin(angle)));
      }
    } else {
      const x = BAR_L / d, y = BAR_H / 2;
      points = [[0, -y], [0, y], [x, y], [x, -y]].map(([a,b]) => new THREE.Vector2(a,b));
    }
    const solid = new THREE.ExtrudeGeometry(new THREE.Shape(points), {depth: T, bevelEnabled: false});
    const outline = new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(p.x, p.y, T + 0.002)));
    const pair = {solid, outline};
    shapeGeos.set(key, pair);
    return pair;
  }
  // Centroid of a sector of angle 2π/d, measured from the apex.
  const wedgeCentroid = (d) => {
    const a = TAU / d;
    return (4 * R * Math.sin(a / 2)) / (3 * a);
  };

  // ── PRINTED LABELS ──
  const labelTex = new Map();
  function luminance(hex) {
    const c = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  // A stacked fraction, printed the way students write it. Repainted once Lexend loads.
  function paintFraction(g, n, d, ink) {
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    const draw = (t, y) => {
      g.font = `800 ${d > 9 && t === String(d) ? 92 : 104}px ${FONT}`;
      const m = g.measureText(t);
      g.fillText(t, 128, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      return m.width;
    };
    if (d === 1) draw(String(n), 128);
    else {
      const w = Math.max(draw(String(n), 68), draw(String(d), 190));
      g.fillRect(128 - w / 2 - 10, 124, w + 20, 12);
    }
  }
  function fractionTexture(n, d, ink) {
    const key = n + '/' + d + ink;
    if (labelTex.has(key)) return labelTex.get(key).tex;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const repaint = () => {
      paintFraction(cv.getContext('2d'), n, d, ink);
      tex.needsUpdate = true;
    };
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    repaint();
    labelTex.set(key, { tex, repaint });
    return tex;
  }
  const labelGeo = new THREE.PlaneGeometry(1, 1);
  const labels = new Set();
  function makeLabel(n, d, background, size) {
    const ink = d === 1 || luminance(background) > 0.38 ? 'rgba(29,29,31,.82)' : 'rgba(255,255,255,.95)';
    const m = new THREE.Mesh(
      labelGeo,
      new THREE.MeshBasicMaterial({
        map: fractionTexture(n, d, ink),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    m.scale.setScalar(size);
    m.raycast = () => {};
    m.visible = state.labels;
    labels.add(m);
    return m;
  }
  // Where a piece's label sits (in the piece's own frame) and how big it can be.
  function labelPlacement(kind, d) {
    if (kind === 'bar') {
      const w = BAR_L / d;
      return { x: w / 2, y: 0, size: Math.min(0.92, w * 0.8, BAR_H * 0.75) };
    }
    const half = Math.PI / d,
      rho = d <= 2 ? R * 0.48 : d <= 4 ? R * 0.58 : R * 0.66;
    return { x: 0, y: rho, size: Math.min(0.95, 2 * rho * Math.sin(half) * 0.78, (R - rho) * 1.4) };
  }

  // ── THE TABLE ──
  // One slab with every whole circle, every whole bar and the dispenser shelf cut into it.
  let tableParts = [];
  function rrect(path, x0, y0, x1, y1, r) {
    path.moveTo(x0 + r, y0);
    path.lineTo(x1 - r, y0);
    path.quadraticCurveTo(x1, y0, x1, y0 + r);
    path.lineTo(x1, y1 - r);
    path.quadraticCurveTo(x1, y1, x1 - r, y1);
    path.lineTo(x0 + r, y1);
    path.quadraticCurveTo(x0, y1, x0, y1 - r);
    path.lineTo(x0, y0 + r);
    path.quadraticCurveTo(x0, y0, x0 + r, y0);
  }
  function buildTable() {
    for (const p of tableParts) {
      group.remove(p);
      labels.delete(p);
    }
    tableParts = [];
    const b = L.bounds,
      sh = L.shelf;
    const top = new THREE.Shape();
    rrect(top, b.x0, b.y0, b.x1, b.y1, 0.45);
    for (const c of L.circles) {
      const h = new THREE.Path();
      h.absarc(c.x, c.y, WELL_RADIUS, 0, TAU, true);
      top.holes.push(h);
    }
    for (const bar of L.bars) {
      const h = new THREE.Path();
      rrect(h, bar.x0 - CLEAR, bar.y - BAR_H / 2 - CLEAR, bar.x0 + BAR_L + CLEAR, bar.y + BAR_H / 2 + CLEAR, 0.08);
      top.holes.push(h);
    }
    const shelfHole = new THREE.Path();
    rrect(shelfHole, sh.x0, sh.y0, sh.x1, sh.y1, 0.3);
    top.holes.push(shelfHole);
    const slab = new THREE.Mesh(
      new THREE.ExtrudeGeometry(top, { depth: T, bevelEnabled: false, curveSegments: WELL_SEGMENTS }),
      tableMat,
    );
    slab.position.z = -T;
    // Cavity floors: the base the slab sits on, seen through the cut-outs.
    const baseShape = new THREE.Shape();
    rrect(baseShape, b.x0, b.y0, b.x1, b.y1, 0.45);
    const base = new THREE.Mesh(new THREE.ExtrudeGeometry(baseShape, { depth: 0.12, bevelEnabled: false }), floorMat);
    base.position.z = -T - 0.12;
    // The shelf is a shallow tray: dispensers sit low, ready to be picked up.
    const shelfShape = new THREE.Shape();
    rrect(shelfShape, sh.x0, sh.y0, sh.x1, sh.y1, 0.3);
    const shelf = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shelfShape, { depth: T - 0.1, bevelEnabled: false }),
      shelfMat,
    );
    shelf.position.z = -T;
    for (const m of [slab, base, shelf]) {
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      tableParts.push(m);
    }
    // "1" printed beside each whole.
    const one = (x, y) => {
      const l = makeLabel(1, 1, '#E5E5EA', 0.62);
      l.position.set(x, y, 0.003);
      group.add(l);
      tableParts.push(l);
    };
    for (const c of L.circles) one(c.x - R * 0.92, c.y + R * 0.92);
    for (const bar of L.bars) one(bar.x0 - 0.45, bar.y);
  }

  // ── DISPENSERS ──
  // One per size and shape. Each shows its piece, smaller; pull and a full piece comes out.
  const minis = [];
  const miniGroup = new THREE.Group();
  group.add(miniGroup);
  function buildDispensers() {
    for (const m of minis) {
      miniGroup.remove(m);
      labels.delete(m.userData.label);
    }
    minis.length = 0;
    DENS.forEach((d, i) => {
      const wedge = pieceMesh('wedge', d);
      const ws = L.wedgeSlots[i];
      wedge.scale.setScalar(MINI_WEDGE);
      // centre each mini wedge's centroid on its slot
      wedge.position.set(ws.x, ws.y - wedgeCentroid(d) * MINI_WEDGE, -0.1);
      wedge.userData.mini = { kind: 'wedge', d };
      const bar = pieceMesh('bar', d);
      const bs = L.barSlots[i];
      bar.scale.setScalar(MINI_BAR);
      bar.position.set(bs.x, bs.y, -0.1);
      bar.userData.mini = { kind: 'bar', d };
      for (const m of [wedge, bar]) {
        miniGroup.add(m);
        minis.push(m);
      }
    });
  }

  function pieceMesh(kind, d) {
    const geo = fractionGeometry(kind, d);
    const m = new THREE.Mesh(geo.solid, pieceMat.get(d));
    m.add(new THREE.LineLoop(geo.outline, seamMat));
    m.castShadow = m.receiveShadow = true;
    const p = labelPlacement(kind, d);
    const label = makeLabel(1, d, fractionColor(d), p.size);
    label.position.set(p.x, p.y, T + 0.004);
    m.add(label);
    m.userData.label = label;
    return m;
  }

  // ── PIECES ON THE TABLE ──
  // A piece in a whole has `whole` (which circle or bar) and `slot`: where it sits,
  // in turns clockwise from 12 o'clock (circle) or in wholes from the left end (bar).
  // A loose piece has slot null.
  const pieces = [];
  const pieceGroup = new THREE.Group();
  group.add(pieceGroup);
  function addPiece(kind, d) {
    const mesh = pieceMesh(kind, d);
    const p = {
      kind,
      d,
      w: 1 / d,
      mesh,
      whole: 0,
      slot: null,
      target: new V3(),
      targetRot: 0,
      targetScale: 1,
      removing: false,
    };
    mesh.userData.piece = p;
    pieceGroup.add(mesh);
    pieces.push(p);
    return p;
  }
  function removePiece(p) {
    pieceGroup.remove(p.mesh);
    labels.delete(p.mesh.userData.label);
    pieces.splice(pieces.indexOf(p), 1);
  }
  function putAway(p) {
    // Back to the dispenser: the piece sinks and shrinks away.
    p.removing = true;
    p.slot = null;
    p.targetScale = 0.01;
    p.target.z = -0.2;
    if (active === p) active = null;
  }
  const slotRotation = (s, w) => -(s + w / 2) * TAU;
  function slotPosition(p, whole, s) {
    if (p.kind === 'wedge') {
      const c = L.circles[whole];
      return new V3(c.x, c.y, -T);
    }
    const b = L.bars[whole];
    return new V3(b.x0 + s * BAR_L, b.y, -T);
  }
  function placeInSlot(p, whole, s) {
    p.whole = whole;
    p.slot = s;
    p.target.copy(slotPosition(p, whole, s));
    p.targetRot = p.kind === 'wedge' ? slotRotation(s, p.w) : 0;
    if (active === p) active = null;
  }

  // Overlap of two arcs on the circle, in turns.
  const mod1 = (x) => ((x % 1) + 1) % 1;
  function fits(kind, whole, s, w, ignore) {
    if (kind === 'bar' && (s < -EPS || s + w > 1 + EPS)) return false;
    for (const q of pieces) {
      if (q === ignore || q.slot === null || q.kind !== kind || q.whole !== whole) continue;
      if (kind === 'wedge') {
        if (mod1(s - q.slot) < q.w - EPS || mod1(q.slot - s) < w - EPS) return false;
      } else if (s < q.slot + q.w - EPS && q.slot < s + w - EPS) return false;
    }
    return true;
  }
  // The slot nearest to where the student is aiming. Candidates are the piece's own
  // grid (1/d steps from 12 o'clock or the left end) plus every edge of the pieces
  // already in that whole, so mixed sizes pack against each other.
  function findSlot(p, whole, aim) {
    const cands = [];
    for (let k = 0; k < p.d; k++) cands.push(k * p.w);
    for (const q of pieces) {
      if (q === p || q.slot === null || q.kind !== p.kind || q.whole !== whole) continue;
      cands.push(q.slot + q.w, q.slot - p.w);
    }
    let best = null,
      bestDist = Infinity;
    for (let s of cands) {
      if (p.kind === 'wedge') s = mod1(s);
      if (!fits(p.kind, whole, s, p.w, p)) continue;
      const dist = p.kind === 'wedge' ? Math.abs(mod1(s + p.w / 2 - aim + 0.5) - 0.5) : Math.abs(s - aim);
      if (dist < bestDist - EPS) {
        best = s;
        bestDist = dist;
      }
    }
    return best;
  }

  // ── THE BEAD: turning a loose wedge ──
  // The neutral Math Things bead rides on the curved edge of the wedge last set down
  // loose. Drag it around and the wedge turns about its own centre.
  const BEAD_R = 0.17;
  const chrome = new THREE.MeshPhysicalMaterial({
    color: 0xd8d9dd,
    metalness: 1,
    roughness: 0.24,
    anisotropy: 0.8,
    clearcoat: 0.4,
    clearcoatRoughness: 0.2,
  });
  const groove = new THREE.MeshStandardMaterial({ color: 0x3a3a3f, metalness: 0.6, roughness: 0.5 });
  const bead = new THREE.Group();
  const beadBall = new THREE.Mesh(new THREE.SphereGeometry(BEAD_R, 32, 24), chrome);
  beadBall.castShadow = true;
  bead.add(beadBall);
  for (const off of [-0.07, 0, 0.07]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(Math.sqrt(BEAD_R * BEAD_R - off * off) + 0.002, 0.008, 6, 32),
      groove,
    );
    ring.position.z = off;
    bead.add(ring);
  }
  bead.visible = false;
  group.add(bead);
  let active = null; // the loose wedge carrying the bead
  function centroidOf(p) {
    const c = wedgeCentroid(p.d),
      r = p.targetRot;
    return new V3(p.target.x - c * Math.sin(r), p.target.y + c * Math.cos(r), 0);
  }
  function placeBead() {
    const p = active,
      m = p?.mesh;
    bead.visible = !!p && !drag && !p.removing && p.slot === null;
    if (!bead.visible) return;
    const r = m.rotation.z,
      rr = R - 0.32;
    bead.position.set(
      m.position.x - rr * Math.sin(r),
      m.position.y + rr * Math.cos(r),
      m.position.z + T + BEAD_R * 0.6,
    );
    bead.rotation.z = r;
  }

  // ── POINTER ──
  const ray = new THREE.Raycaster(),
    ndc = new THREE.Vector2();
  const tablePlane = new THREE.Plane(new V3(0, 0, 1), 0);
  function aimRay(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, (-(e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }
  function tablePoint(e) {
    aimRay(e);
    ray.ray.applyMatrix4(group.matrixWorld.clone().invert());
    return ray.ray.intersectPlane(tablePlane, new V3());
  }
  const circleAt = (pt) => L.circles.findIndex((c) => Math.hypot(pt.x - c.x, pt.y - c.y) < R + 0.35);
  const barAt = (pt) =>
    L.bars.findIndex((b) => pt.x > b.x0 - 0.35 && pt.x < b.x0 + BAR_L + 0.35 && Math.abs(pt.y - b.y) < ROW / 2);
  const overShelf = (pt) => pt.x > L.shelf.x0 && pt.x < L.shelf.x1 && pt.y > L.shelf.y0 && pt.y < L.shelf.y1;
  const offTable = (pt) => pt.x < L.bounds.x0 || pt.x > L.bounds.x1 || pt.y < L.bounds.y0 || pt.y > L.bounds.y1;

  // drag: {mode:'move', p, grab, id} or {mode:'turn', p, pivot, start, startRot, id}
  let drag = null;
  function hitPiece(e) {
    aimRay(e);
    if (bead.visible && ray.intersectObject(beadBall, false).length) return beadBall;
    const hit = ray.intersectObjects([...pieces.filter((p) => !p.removing).map((p) => p.mesh), ...minis], false)[0];
    return hit?.object || null;
  }
  on('pointerdown', (e) => {
    if (drag) return;
    const obj = hitPiece(e);
    if (!obj) {
      active = null;
      return;
    }
    const pt = tablePoint(e);
    if (!pt) return;
    if (obj === beadBall) {
      const p = active,
        pivot = centroidOf(p);
      drag = {
        mode: 'turn',
        p,
        pivot,
        start: Math.atan2(pt.y - pivot.y, pt.x - pivot.x),
        startRot: p.targetRot,
        apex: new V3(p.target.x - pivot.x, p.target.y - pivot.y, 0),
        id: e.pointerId,
      };
    } else {
      let p, grab;
      if (obj.userData.mini) {
        // A fresh piece rises out of the dispenser and grows to full size in the hand.
        const { kind, d } = obj.userData.mini;
        p = addPiece(kind, d);
        p.mesh.position.copy(obj.position);
        p.mesh.scale.copy(obj.scale);
        const c = kind === 'wedge' ? new V3(0, wedgeCentroid(d), 0) : new V3(BAR_L / d / 2, 0, 0);
        grab = c.negate();
      } else {
        p = obj.userData.piece;
        grab = new V3(p.mesh.position.x - pt.x, p.mesh.position.y - pt.y, 0);
        p.slot = null;
      }
      p.targetScale = 1;
      active = null;
      drag = { mode: 'move', p, grab, id: e.pointerId };
      moveTo(pt);
    }

    e.preventDefault();
  });
  // While held, a piece over a whole glides into the slot it would take there.
  function moveTo(pt) {
    const { p, grab } = drag;
    const pos = new V3(pt.x + grab.x, pt.y + grab.y, LIFT);
    drag.slot = null;
    if (p.kind === 'wedge') {
      const i = circleAt(pt);
      if (i >= 0) {
        const c = L.circles[i];
        const s = findSlot(p, i, mod1(Math.atan2(pt.x - c.x, pt.y - c.y) / TAU));
        if (s !== null) drag.slot = { whole: i, s };
      }
    } else {
      const j = barAt(pt);
      if (j >= 0) {
        const s = findSlot(p, j, (pos.x - L.bars[j].x0) / BAR_L);
        if (s !== null) drag.slot = { whole: j, s };
      }
    }
    if (drag.slot) {
      p.target.copy(slotPosition(p, drag.slot.whole, drag.slot.s)).setZ(LIFT * 0.55);
      p.targetRot = p.kind === 'wedge' ? slotRotation(drag.slot.s, p.w) : 0;
    } else {
      p.target.copy(pos);
      if (p.kind === 'bar') p.targetRot = 0;
    }
    drag.pt = pt;
  }
  // Turning: the wedge pivots on its centre, easing onto 15° steps so pieces line up.
  const STEP = Math.PI / 12,
    STICK = THREE.MathUtils.degToRad(4);
  function turnTo(pt) {
    const { p, pivot, start, startRot, apex } = drag;
    let rot = startRot + Math.atan2(pt.y - pivot.y, pt.x - pivot.x) - start;
    const snapped = Math.round(rot / STEP) * STEP;
    if (Math.abs(rot - snapped) < STICK) rot = snapped;
    const dr = rot - startRot,
      c = Math.cos(dr),
      s = Math.sin(dr);
    p.targetRot = rot;
    p.target.x = pivot.x + apex.x * c - apex.y * s;
    p.target.y = pivot.y + apex.x * s + apex.y * c;
  }
  on('pointermove', (e) => {
    if (!drag) {
      const o = hitPiece(e);
      canvas.style.cursor = o ? 'grab' : 'default';
      return;
    }
    if (e.pointerId !== drag.id) return;
    const pt = tablePoint(e);
    if (!pt) return;
    if (drag.mode === 'turn') turnTo(pt);
    else moveTo(pt);
  });
  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (d.mode === 'turn') {
      active = d.p;
      d.p.target.z = restingHeight(d.p);
      return;
    }
    const { p, slot, pt } = d;
    if (slot) placeInSlot(p, slot.whole, slot.s);
    else if (!pt || overShelf(pt) || offTable(pt)) putAway(p);
    else {
      p.target.z = restingHeight(p);
      if (p.kind === 'wedge') active = p;
    }
    announce();
  }
  on('pointerup', release);
  on('pointercancel', release);

  // A loose piece lies on the table, or on top of whatever loose pieces it lands on.
  const box = new THREE.Box3(),
    other = new THREE.Box3();
  function footprint(p, into) {
    const m = p.mesh,
      pos = m.position.clone(),
      rot = m.rotation.z,
      sc = m.scale.clone();
    m.position.set(p.target.x, p.target.y, 0);
    m.rotation.z = p.targetRot;
    m.scale.setScalar(1);
    m.updateMatrixWorld(true);
    into.setFromObject(m, true);
    m.position.copy(pos);
    m.rotation.z = rot;
    m.scale.copy(sc);
    m.updateMatrixWorld(true);
    into.expandByScalar(-0.06);
    return into;
  }
  function restingHeight(p) {
    footprint(p, box);
    let z = 0;
    for (const q of pieces) {
      if (q === p || q.slot !== null || q.removing) continue;
      footprint(q, other);
      if (box.min.x < other.max.x && other.min.x < box.max.x && box.min.y < other.max.y && other.min.y < box.max.y)
        z = Math.max(z, q.target.z + T);
    }
    return z;
  }

  // ── CONTROLS ──
  ui.getElementById('labels').addEventListener('change', (e) => {
    state.labels = e.target.checked;
    for (const l of labels) l.visible = state.labels;
  });
  ui.getElementById('clear').addEventListener('click', () => {
    for (const p of pieces) putAway(p);
    announce();
  });
  const fewer = ui.getElementById('fewer'),
    more = ui.getElementById('more');
  function setWholes(n) {
    n = clamp(n, 1, MAX_WHOLES);
    if (n === state.wholes) return;
    // Taking a whole away puts its pieces back in the dispensers.
    for (const p of pieces) if (p.slot !== null && p.whole >= n) putAway(p);
    state.wholes = n;
    relayout(true);
    announce();
  }
  function updateWholeControls() {
    ui.getElementById('wholeCount').textContent = state.wholes;
    fewer.disabled = state.wholes <= 1;
    more.disabled = state.wholes >= MAX_WHOLES;
  }
  fewer.addEventListener('click', () => setWholes(state.wholes - 1));
  more.addEventListener('click', () => setWholes(state.wholes + 1));

  // What the wholes hold altogether, as a mixed number, for screen readers.
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  function total(kind) {
    let n = 0,
      d = 1;
    for (const p of pieces) {
      if (p.kind !== kind || p.slot === null || p.removing) continue;
      n = n * p.d + d;
      d *= p.d;
      const g = gcd(n, d);
      n /= g;
      d /= g;
    }
    if (n === 0) return 'nothing';
    const w = Math.floor(n / d),
      r = n % d;
    return [w ? String(w) : '', r ? r + '/' + d : ''].filter(Boolean).join(' and ');
  }
  const announcer = ui.getElementById('announce');
  function announce() {
    const s = state.wholes > 1;
    announcer.textContent = `${s ? 'The circles hold' : 'The circle holds'} ${total('wedge')}. ${s ? 'The bars hold' : 'The bar holds'} ${total('bar')}.`;
  }

  function relayout(force) {
    const wide = isWide();
    if (force || wide !== L.wide) {
      L = makeLayout(wide, state.wholes);
      buildTable();
      buildDispensers();
      for (const p of pieces) {
        if (p.removing) continue;
        if (p.slot !== null) {
          placeInSlot(p, p.whole, p.slot);
          p.mesh.position.copy(p.target);
        } else {
          p.target.x = clamp(p.target.x, L.bounds.x0 + 0.5, L.bounds.x1 - 0.5);
          p.target.y = clamp(p.target.y, L.bounds.y0 + 0.5, L.bounds.y1 - 0.5);
        }
      }
      updateWholeControls();
    }
  }
  // Signed difference b − a, wrapped to (−π, π], so a wedge always turns the short way.
  const turn = (a, b) => ((((b - a) % TAU) + TAU * 1.5) % TAU) - Math.PI;
  function tick(now, dt) {
    let moving = false;
    const k = 1 - Math.exp(-dt * (drag ? 22 : 14));
    for (const p of [...pieces]) {
      const m = p.mesh;
      if (
        p.removing ||
        m.position.distanceTo(p.target) > 0.0001 ||
        Math.abs(turn(m.rotation.z, p.targetRot)) > 0.0001 ||
        Math.abs(m.scale.x - p.targetScale) > 0.0001
      )
        moving = true;
      m.position.lerp(p.target, k);
      m.rotation.z += turn(m.rotation.z, p.targetRot) * k;
      const s = m.scale.x + (p.targetScale - m.scale.x) * k;
      m.scale.setScalar(s);
      // Printed labels stay upright for the reader whichever way a wedge points.
      m.userData.label.rotation.z = -m.rotation.z;
      if (p.removing && s < 0.05) removePiece(p);
    }
    placeBead();

    return moving;
  }
  buildTable();
  buildDispensers();
  updateWholeControls();
  announce();
  return {
    // The left end of the whole bar: laid against a line, 0 meets 0.
    zero: () => new V3(L.bars[0].x0, 0, 0),
    bounds: () => new THREE.Box3(new V3(L.bounds.x0, L.bounds.y0, -T - 0.12), new V3(L.bounds.x1, L.bounds.y1, 1.15)),
    save: () => ({
      ...state,
      pieces: pieces
        .filter((p) => !p.removing)
        .map(({ kind, d, whole, slot, target, targetRot }) => ({
          kind,
          d,
          whole,
          slot,
          xyz: target.toArray(),
          targetRot,
        })),
    }),
    targets: () => ({
      half: new V3(L.wedgeSlots[0].x, L.wedgeSlots[0].y, 0),
      circle: new V3(L.circles[0].x, L.circles[0].y, 0),
    }),
    tick,
  };
}
