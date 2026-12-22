// Native Garden rebuild of apps/slicing-solids/index.html. An Upper Garden floor tool: catalog row ['slicing-solids', 'Slicing Solids', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (7.G.3): slicing a solid with a flat cut makes a flat shape, and which shape depends
// on the solid and how the cut lies. A solid stands on a turntable (a box, a triangular prism, a square
// pyramid, a cylinder, a cone or a sphere, each about 20 cm across), and a pale blue sheet passes through
// it. What lies below the sheet stays solid; what lies above it turns to glass; the cut face is red. The
// same red shape lies beside the turntable at true size, seen straight on. Drag the sheet up and down to
// move the cut, and drag the solid or the sheet sideways to turn it. The buttons above choose the solid, move the
// cut and tilt it from level to upright.
import * as THREE from 'three';
import { V3, buzz, phys, porcelain, steel, mesh, box, pointer, gestures, RECORD_CSS, button, glyph, FONT } from '../kit.js';

const CUT = 0xdc143c;
// built as in the original (y up), then stood on the turntable
export const SOLIDS = {
  box: { name: 'rectangular prism', color: 0x4169e1, geo: () => new THREE.BoxGeometry(2.4, 1.6, 1.5) },
  triprism: { name: 'triangular prism', color: 0x4cbb17, geo: () => new THREE.CylinderGeometry(1.1, 1.1, 2.4, 3).rotateX(-Math.PI / 2) },
  pyramid: { name: 'square pyramid', color: 0xff9f0a, geo: () => new THREE.ConeGeometry(1.35, 2, 4).rotateY(Math.PI / 4) },
  cylinder: { name: 'cylinder', color: 0x00a3a3, geo: () => new THREE.CylinderGeometry(0.95, 0.95, 2, 64) },
  cone: { name: 'cone', color: 0x7b00ff, geo: () => new THREE.ConeGeometry(1.05, 2, 64) },
  sphere: { name: 'sphere', color: 0xe8559b, geo: () => new THREE.SphereGeometry(1.1, 64, 40) },
};
export const KINDS = Object.keys(SOLIDS);
const CURVED = new Set(['cylinder', 'cone', 'sphere']);
const TABLE_R = 2.1,
  TABLE_H = 0.16,
  PLATE_X = 4.3;

// convex hull of points in the plane (monotone chain), with near-duplicates merged
export function hull(P) {
  const key = (p) => p[0] + ',' + p[1],
    seen = new Set();
  P = P.map((p) => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5])
    .filter((p) => !seen.has(key(p)) && seen.add(key(p)))
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return P;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [],
    upper = [];
  for (const p of P) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-6) lower.pop();
    lower.push(p);
  }
  for (const p of P.slice().reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-6) upper.pop();
    upper.push(p);
  }
  let H = lower.slice(0, -1).concat(upper.slice(0, -1));
  H = H.filter((p, i) => {
    const q = H[(i + 1) % H.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3;
  });
  return H.filter((p, i) => {
    const a = H[(i - 1 + H.length) % H.length],
      b = H[(i + 1) % H.length];
    return Math.abs(cross(a, p, b)) > 1e-4 * Math.hypot(b[0] - a[0], b[1] - a[1]);
  });
}
// the triangles of a solid on one side of a plane (n·p ≤ d when below), each one trimmed at the plane
function clipped(verts, n, d, below) {
  const out = [],
    side = (p) => (below ? d - p.dot(n) : p.dot(n) - d);
  for (let i = 0; i < verts.length; i += 3) {
    const poly = [verts[i], verts[i + 1], verts[i + 2]],
      keep = [];
    for (let k = 0; k < 3; k++) {
      const A = poly[k],
        B = poly[(k + 1) % 3],
        sa = side(A),
        sb = side(B);
      if (sa >= 0) keep.push(A);
      if (sa >= 0 !== sb >= 0) keep.push(A.clone().lerp(B, sa / (sa - sb)));
    }
    for (let k = 1; k < keep.length - 1; k++) out.push(keep[0], keep[k], keep[k + 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.flatMap((p) => [p.x, p.y, p.z]), 3));
  g.computeVertexNormals();
  return g;
}

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ICON = {
    box: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 5.5 8 3l5.5 2.5v6L8 14l-5.5-2.5z"/><path d="M2.5 5.5 8 8l5.5-2.5M8 8v6"/></svg>',
    triprism: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 12.5 5.5 4h6l3 8.5z"/><path d="M5.5 4 8.5 12.5"/></svg>',
    pyramid: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5 2 11.5l6 2.5 6-2.5z"/><path d="M8 2.5V14"/></svg>',
    cylinder: '<svg viewBox="0 0 16 16" aria-hidden="true"><ellipse cx="8" cy="4" rx="5" ry="1.8"/><path d="M3 4v8c0 1 2.2 1.8 5 1.8s5-.8 5-1.8V4"/></svg>',
    cone: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2 3 12.2c0 1 2.2 1.8 5 1.8s5-.8 5-1.8z"/></svg>',
    sphere: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6"/><ellipse cx="8" cy="8" rx="6" ry="2"/></svg>',
  };
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Solid">
${KINDS.map((k) => button('kind_' + k, 'A ' + SOLIDS[k].name, ICON[k], k === 'box')).join('\n')}
</div>
<div class="tools" role="group" aria-label="The cut">
${button('lower', 'Move the cut down', glyph('‹'))}
<span class="sl-l" id="hRead">move</span>
${button('higher', 'Move the cut up', glyph('›'))}
${button('level', 'Tilt the cut toward level', glyph('‹'))}
<span class="sl-l" id="tRead">level</span>
${button('upright', 'Tilt the cut toward upright', glyph('›'))}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.sl-l { align-self: center; font: 700 13px ${FONT}; color: #3a3d42; min-width: 4.2em; text-align: center; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let kind = 'box',
    h = 45, // 0 to 100: where the cut lies, end to end through the solid
    tilt = 0, // 0 level to 90 upright
    yaw = 0.6,
    lastHull = [];

  // ── THE TURNTABLE AND THE PLATE ──
  const table = mesh(new THREE.CylinderGeometry(TABLE_R, TABLE_R * 1.03, TABLE_H, 72).rotateX(Math.PI / 2), porcelain(), false);
  table.position.z = TABLE_H / 2;
  table.receiveShadow = true;
  table.userData.pick = { solid: true };
  group.add(table);
  const plateBase = mesh(box(3.2, 3.2, 0.1, 0.12), phys(0xf3f1ec, { roughness: 0.5, clearcoat: 0.4 }), false);
  plateBase.position.set(PLATE_X, 0, 0.05);
  plateBase.receiveShadow = true;
  group.add(plateBase);
  const plate = mesh(new THREE.BufferGeometry(), phys(CUT, { roughness: 0.35, clearcoat: 0.8 }), false);
  plate.position.set(PLATE_X, 0, 0.1);
  group.add(plate);

  // ── THE SOLID, ITS GHOST, THE CUT AND THE SHEET ── in the original's frame (y up), turned by yaw
  const stand = new THREE.Group();
  stand.rotation.x = Math.PI / 2;
  group.add(stand);
  const world = new THREE.Group();
  world.userData.pick = { solid: true };
  stand.add(world);
  let verts = [],
    floorY = 0,
    solid,
    ghost,
    edges,
    cutMesh,
    sheet;
  function build() {
    world.traverse((o) => o !== world && o.geometry?.dispose());
    world.clear();
    const S = SOLIDS[kind],
      geo = S.geo();
    geo.computeBoundingBox();
    // the solid stands on the turntable
    stand.position.set(0, 0, TABLE_H - geo.boundingBox.min.y);
    const tri = geo.index ? geo.toNonIndexed() : geo,
      pos = tri.attributes.position;
    verts = [];
    for (let i = 0; i < pos.count; i++) verts.push(new V3().fromBufferAttribute(pos, i));
    solid = mesh(new THREE.BufferGeometry(), phys(S.color, { roughness: 0.45, clearcoat: 0.5, side: THREE.DoubleSide }));
    ghost = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshPhysicalMaterial({ color: S.color, roughness: 0.2, transparent: true, opacity: 0.16, depthWrite: false }));
    edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), new THREE.LineBasicMaterial({ color: 0x1d1d1f, transparent: true, opacity: 0.3 }));
    cutMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: CUT, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    // the sheet stops at the turntable's top, so a tilted cut never passes through the table
    floorY = geo.boundingBox.min.y;
    sheet = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x9ec5ff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
    sheet.add(new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x4169e1, transparent: true, opacity: 0.6 })));
    sheet.userData.pick = { sheet: true };
    world.add(solid, ghost, edges, cutMesh, sheet);
    for (const k of KINDS) $('kind_' + k).setAttribute('aria-pressed', String(k === kind));
    cut();
  }
  // The sheet leans by `tilt` (0 is level, 90 is upright) and slides along its own up direction,
  // its slide mapped onto the solid end to end so it always passes through.
  const normal = () => {
    const t = (tilt * Math.PI) / 180;
    return new V3(0, Math.cos(t), Math.sin(t)).normalize();
  };
  function cut() {
    world.rotation.y = yaw;
    const n = normal();
    // the plane turns with the viewer, not with the solid: measure the solid in the turned frame
    const turned = verts.map((v) => v.clone().applyAxisAngle(new V3(0, 1, 0), yaw));
    let lo = Infinity,
      hi = -Infinity;
    for (const v of turned) {
      const dd = v.dot(n);
      lo = Math.min(lo, dd);
      hi = Math.max(hi, dd);
    }
    const d = lo + 0.02 + ((hi - lo - 0.04) * h) / 100;
    // in the solid's own frame the plane's normal is turned back by yaw
    const nl = n.clone().applyAxisAngle(new V3(0, 1, 0), -yaw);
    solid.geometry.dispose();
    solid.geometry = clipped(verts, nl, d, true);
    ghost.geometry.dispose();
    ghost.geometry = clipped(verts, nl, d, false);
    // where the plane crosses each triangle edge; for these convex solids the cut is the convex hull of those points
    const pts = [];
    for (let i = 0; i < verts.length; i += 3)
      for (const [a, b] of [
        [0, 1],
        [1, 2],
        [2, 0],
      ]) {
        const A = verts[i + a],
          B = verts[i + b],
          da = A.dot(nl) - d,
          db = B.dot(nl) - d;
        if (da < 0 !== db < 0) pts.push(A.clone().lerp(B, da / (da - db)));
      }
    // two directions in the plane: one level across, and one up the plane
    const across = new V3(1, 0, 0).applyAxisAngle(new V3(0, 1, 0), -yaw),
      up = new V3().crossVectors(nl, across).normalize();
    const H = hull(pts.map((p) => [p.dot(across), p.dot(up)]));
    drawSheet(nl.clone().multiplyScalar(d), across, up);
    lastHull = H;
    const g = new THREE.BufferGeometry(),
      flatShape = new THREE.Shape();
    if (H.length >= 3) {
      const o = nl.clone().multiplyScalar(d),
        pos = [];
      for (let k = 1; k < H.length - 1; k++)
        for (const q of [H[0], H[k], H[k + 1]]) {
          const p = o.clone().addScaledVector(across, q[0]).addScaledVector(up, q[1]);
          pos.push(p.x, p.y, p.z);
        }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      // the true shape, laid flat on the plate, centred
      const cx = H.reduce((s, p) => s + p[0], 0) / H.length,
        cy = H.reduce((s, p) => s + p[1], 0) / H.length;
      H.forEach(([x, y], i) => (i ? flatShape.lineTo(x - cx, y - cy) : flatShape.moveTo(x - cx, y - cy)));
      flatShape.closePath();
    }
    cutMesh.geometry.dispose();
    cutMesh.geometry = g;
    plate.geometry.dispose();
    plate.geometry = H.length >= 3 ? new THREE.ExtrudeGeometry(flatShape, { depth: 0.06, bevelEnabled: false, curveSegments: 1 }) : new THREE.BufferGeometry();
    plate.visible = H.length >= 3;
    $('hRead').textContent = `${Math.round(h)}%`;
    $('tRead').textContent = tilt === 0 ? 'level' : tilt === 90 ? 'upright' : `${tilt}°`;
    $('lower').disabled = h <= 0;
    $('higher').disabled = h >= 100;
    $('level').disabled = tilt <= 0;
    $('upright').disabled = tilt >= 90;
    requestRender();
  }
  function drawSheet(o, across, up) {
    let poly = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([a, b]) => o.clone().addScaledVector(across, a * 2.2).addScaledVector(up, b * 2.2));
    // keep what lies above the turntable's top
    const out = [];
    poly.forEach((A, i) => {
      const B = poly[(i + 1) % poly.length],
        sa = A.y - floorY - 0.01,
        sb = B.y - floorY - 0.01;
      if (sa >= 0) out.push(A);
      if (sa >= 0 !== sb >= 0) out.push(A.clone().lerp(B, sa / (sa - sb)));
    });
    poly = out;
    const tri = [];
    for (let k = 1; k < poly.length - 1; k++) for (const p of [poly[0], poly[k], poly[k + 1]]) tri.push(p.x, p.y, p.z);
    sheet.geometry.dispose();
    sheet.geometry = new THREE.BufferGeometry();
    sheet.geometry.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
    const line = sheet.children[0];
    line.geometry.dispose();
    line.geometry = new THREE.BufferGeometry().setFromPoints(poly);
  }
  const sides = () => (CURVED.has(kind) ? 'curved' : lastHull.length);
  const say = () => {
    const n = sides();
    live.textContent = n === 'curved' ? 'The cut has a curved edge.' : `The cut has ${n} sides.`;
  };
  for (const k of KINDS)
    $('kind_' + k).onclick = () => {
      kind = k;
      build();
      buzz(6);
      live.textContent = `A ${SOLIDS[k].name} and a cutting sheet.`;
    };
  const setH = (v) => ((h = Math.max(0, Math.min(100, v))), cut());
  const setTilt = (v) => {
    const was = tilt;
    tilt = Math.max(0, Math.min(90, Math.round(v)));
    if (tilt !== was && (tilt === 0 || tilt === 90)) buzz(6);
    cut();
  };
  $('lower').onclick = () => (setH(Math.round(h / 5) * 5 - 5), say());
  $('higher').onclick = () => (setH(Math.round(h / 5) * 5 + 5), say());
  $('level').onclick = () => (setTilt(Math.round(tilt / 15) * 15 - 15), say());
  $('upright').onclick = () => (setTilt(Math.round(tilt / 15) * 15 + 15), say());

  // ── POINTER ── drag the sheet up and down to move the cut; drag the solid sideways to turn it
  const ptr = pointer(ctx);
  const grabAt = (x, y) => {
    const o = ptr.pick(x, y, [sheet, solid, ghost, table]);
    return o ? (o === sheet ? { sheet: true } : { solid: true }) : null;
  };
  gestures(ctx, {
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: (g, down) => {
      g.x = down.clientX;
      g.y = down.clientY;
      g.h = h;
      g.yaw = yaw;
    },
    move: (g, e) => {
      // sideways always turns the solid; up and down on the sheet moves the cut
      yaw = g.yaw + (e.clientX - g.x) / 120;
      if (g.sheet) setH(g.h + (g.y - e.clientY) / 2.4);
      else cut();
    },
    drop: () => say(),
  });
  // ↑ ↓ move the cut; ← → turn the solid; [ and ] tilt the cut
  on('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault?.(), setH(h + (e.key === 'ArrowUp' ? 5 : -5)), say();
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.preventDefault?.(), (yaw += e.key === 'ArrowLeft' ? -0.2 : 0.2), cut();
    else if (e.key === '[' || e.key === ']') setTilt(tilt + (e.key === ']' ? 15 : -15)), say();
  });

  const bounds = () => new THREE.Box3(new V3(-TABLE_R - 0.2, -TABLE_R - 0.4, 0), new V3(PLATE_X + 1.7, TABLE_R + 0.3, 2.9));
  build();

  return {
    bounds,
    focusElevation: 0.55,
    // the middle of the turntable
    pivot: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    save: () => ({ kind, h: Math.round(h), tilt, yaw: +yaw.toFixed(2), sides: sides() }),
    setCut: (hh, tt) => ((h = hh), (tilt = tt), cut()),
    targets: () => ({ solid: new V3(0, -0.4, 1.2), sheetFront: new V3(0, -1.6, 1.2), table: new V3(0, -TABLE_R + 0.2, TABLE_H) }),
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
