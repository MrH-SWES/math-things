// Native Garden rebuild of apps/pattern-blocks/index.html. A floor tool: catalog row ['pattern-blocks', 'Pattern Blocks', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (K.G.6, 1.G.2, 2.G.1, 3.G.2, 4.MD.5–7): the six classic blocks share one edge, so
// they fit together, fill outlines, and show their angles. Here an edge is one Garden unit (10 cm), so
// the orange square is the Geoboard's unit square, and the blocks are thick enough to pick up. Six wells
// at the front hold the hexagon, trapezoid, blue rhombus, triangle, square and tan rhombus. Tap a well
// and a block comes out in a free spot on the mat; or pull one straight out. Let go of a block near
// another (or near an outline) and it settles corner to corner. Let go where it can't lie flat, on top of
// another block or across an outline's rim, and it stays right there, propped up, and shakes: nudge it and
// it drops into place (Will's app audit, Dec 22). Tap a block for its turning bead, and drag the bead to turn it in 30°
// steps. Press and hold a block, then drag, to lift its whole design. Pull a block back to the wells to
// put it away. ‹ › change the outline engraved in the middle of the mat (hexagon, large triangle, large
// rhombus, large square, large hexagon, star, six designs of hexagon cells, staircase, bridge), each
// one built from whole blocks. The eye shows the selected block's angles.
import * as THREE from 'three';
import { V3, buzz, refuse, phys, porcelain, mesh, box, decal, pointer, gestures, RECORD_CSS, EYE, CLEAR, button, glyph, FONT } from '../kit.js';

const H = Math.sqrt(3) / 2;
const c30 = Math.cos(Math.PI / 6),
  s30 = 0.5;
// the six classic blocks, unit edge, counterclockwise seen from above (y away from the viewer)
export const SHAPES = {
  hexagon: { name: 'hexagon', plural: 'hexagons', color: '#F2B705', pts: [...Array(6)].map((_, k) => [Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)]) },
  trapezoid: { name: 'trapezoid', plural: 'trapezoids', color: '#D7322B', pts: [[0, 0], [2, 0], [1.5, H], [0.5, H]] },
  rhombus: { name: 'blue rhombus', plural: 'blue rhombuses', color: '#2B5BB8', pts: [[0, 0], [1, 0], [1.5, H], [0.5, H]] },
  triangle: { name: 'triangle', plural: 'triangles', color: '#3D9A3A', pts: [[0, 0], [1, 0], [0.5, H]] },
  square: { name: 'square', plural: 'squares', color: '#F07A17', pts: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  thin: { name: 'tan rhombus', plural: 'tan rhombuses', color: '#D8B88A', pts: [[0, 0], [1, 0], [1 + c30, s30], [c30, s30]] },
};
export const ORDER = ['hexagon', 'trapezoid', 'rhombus', 'triangle', 'square', 'thin'];
for (const k of ORDER) {
  const sh = SHAPES[k],
    n = sh.pts.length;
  const cx = sh.pts.reduce((a, p) => a + p[0], 0) / n,
    cy = sh.pts.reduce((a, p) => a + p[1], 0) / n;
  sh.local = sh.pts.map((p) => ({ x: p[0] - cx, y: p[1] - cy }));
  sh.reach = Math.max(...sh.local.map((p) => Math.hypot(p.x, p.y)));
  sh.angles = sh.local.map((v, i) => {
    const a = sh.local[(i + n - 1) % n],
      b = sh.local[(i + 1) % n];
    const d = Math.atan2(a.y - v.y, a.x - v.x) - Math.atan2(b.y - v.y, b.x - v.x);
    return Math.round(Math.abs((((d * 180) / Math.PI + 540) % 360) - 180));
  });
}

// ── OUTLINES ── worked out in the original's screen coordinates (y down), then turned over to the floor's.
const oH = H;
const SH = {};
for (const k of ORDER) SH[k] = SHAPES[k].local.map((v) => ({ x: v.x, y: -v.y })); // the original's local corners
const ring = (n, r, a0 = 0) => [...Array(n)].map((_, k) => [Math.cos(a0 + (k * 2 * Math.PI) / n) * r, -Math.sin(a0 + (k * 2 * Math.PI) / n) * r]);
const hexCells = (cells) =>
  cells.flatMap(([q, r], i) => {
    const x = q * 1.5,
      y = (2 * r + q) * oH;
    if (i % 4 === 0) return [{ type: 'hexagon', x, y, rot: 0 }];
    if (i % 4 === 1)
      return [
        { type: 'trapezoid', x, y: y - oH / 2, rot: 0 },
        { type: 'trapezoid', x, y: y + oH / 2, rot: 180 },
      ];
    if (i % 4 === 2)
      return [...Array(3)].map((_, k) => {
        const a = (-k * 2 * Math.PI) / 3,
          c = Math.cos(a),
          sn = Math.sin(a);
        return { type: 'rhombus', x: x + 0.25 * c + (oH / 2) * sn, y: y + 0.25 * sn - (oH / 2) * c, rot: 120 + k * 120 };
      });
    return [...Array(6)].map((_, k) => {
      const a = (k * Math.PI) / 3;
      return { type: 'triangle', x: x + Math.cos(a + Math.PI / 6) / Math.sqrt(3), y: y - Math.sin(a + Math.PI / 6) / Math.sqrt(3), rot: k * 60 };
    });
  });
function tiledOutline(name, solution) {
  const edges = new Map(),
    key = (p) => `${Math.round(p[0] * 1e7)},${Math.round(p[1] * 1e7)}`;
  for (const tile of solution) {
    const a = (-tile.rot * Math.PI) / 180,
      c = Math.cos(a),
      sn = Math.sin(a);
    const vs = SH[tile.type].map((v) => [tile.x + v.x * c - v.y * sn, tile.y + v.x * sn + v.y * c]);
    vs.forEach((v, i) => {
      const w = vs[(i + 1) % vs.length],
        n = Math.round(Math.hypot(w[0] - v[0], w[1] - v[1]));
      for (let j = 0; j < n; j++) {
        const u = [v[0] + ((w[0] - v[0]) * j) / n, v[1] + ((w[1] - v[1]) * j) / n];
        const z = [v[0] + ((w[0] - v[0]) * (j + 1)) / n, v[1] + ((w[1] - v[1]) * (j + 1)) / n];
        const forward = key(u) + ':' + key(z),
          reverse = key(z) + ':' + key(u);
        if (edges.has(reverse)) edges.delete(reverse);
        else edges.set(forward, [u, z]);
      }
    });
  }
  const next = new Map([...edges.values()].map(([a, b]) => [key(a), b]));
  const first = edges.values().next().value[0],
    pts = [first];
  let cursor = next.get(key(first));
  while (key(cursor) !== key(first)) {
    pts.push(cursor);
    cursor = next.get(key(cursor));
    if (!cursor || pts.length > edges.size) throw new Error('Invalid tile boundary: ' + name);
  }
  if (pts.length !== edges.size) throw new Error('Disconnected or holed tray: ' + name);
  return { name, pts, solution };
}
export const OUTLINES = [
  null,
  { name: 'hexagon', pts: ring(6, 1) },
  { name: 'large triangle', pts: [[0, 0], [2, 0], [1, -2 * oH]] },
  { name: 'large rhombus', pts: [[0, 0], [2, 0], [3, -2 * oH], [1, -2 * oH]] },
  { name: 'large square', pts: [[0, 0], [2, 0], [2, -2], [0, -2]] },
  { name: 'large hexagon', pts: ring(6, 2) },
  {
    name: 'star',
    pts: [...Array(12)].map((_, k) => {
      const r = k % 2 ? Math.sqrt(3) : 1,
        a = (k * Math.PI) / 6;
      return [Math.cos(a) * r, -Math.sin(a) * r];
    }),
  },
];
const clusters = [
  ['flower', [[0, 0], [1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]],
  ['butterfly', [[0, 0], [-1, 0], [-1, 1], [-2, 0], [-2, 2], [1, -1], [1, 0], [2, -2], [2, 0]]],
  ['comet', [[0, 0], [1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1], [-2, 1], [-3, 2], [-4, 2]]],
  ['crown', [[-2, 1], [-1, 1], [0, 0], [1, 0], [2, -1], [-2, 0], [0, -1], [2, -2]]],
  ['lightning', [[-2, 0], [-1, 0], [0, 0], [1, -1], [0, 1], [1, 0], [2, 0], [3, 0]]],
  ['branching crystal', [[0, 0], [0, -1], [0, -2], [0, 1], [0, 2], [-1, 0], [-2, 0], [1, -1], [2, -2]]],
];
for (const [name, cells] of clusters) OUTLINES.push(tiledOutline(name, hexCells(cells)));
const squares = (rows) => rows.flatMap((row, y) => [...row].flatMap((v, x) => (v === '#' ? [{ type: 'square', x, y, rot: 0 }] : [])));
OUTLINES.push(tiledOutline('staircase', squares(['#....', '##...', '###..', '####.', '#####'])));
OUTLINES.push(tiledOutline('bridge', squares(['#######', '#######', '##...##', '##...##'])));
for (const o of OUTLINES)
  if (o) {
    const xs = o.pts.map((p) => p[0]),
      ys = o.pts.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2,
      cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    // turned over onto the floor: y away from the viewer
    o.local = o.pts.map((p) => ({ x: p[0] - cx, y: -(p[1] - cy) }));
    o.width = Math.max(...xs) - Math.min(...xs);
    o.height = Math.max(...ys) - Math.min(...ys);
    if (o.solution) o.solution = o.solution.map((p) => ({ type: p.type, x: p.x - cx, y: -(p.y - cy), rot: p.rot }));
  }

// ── GEOMETRY ──
export function verts(type, x, y, rot) {
  const a = (rot * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return SHAPES[type].local.map((v) => ({ x: x + v.x * c - v.y * s, y: y + v.x * s + v.y * c }));
}
const snapPoints = (type, vs) => (type === 'trapezoid' ? [...vs, { x: (vs[0].x + vs[1].x) / 2, y: (vs[0].y + vs[1].y) / 2 }] : vs.slice());
// Convex pieces overlap unless some edge direction separates them. Touching edges do not count.
export function overlaps(A, B, eps = 0.04) {
  for (const P of [A, B])
    for (let i = 0; i < P.length; i++) {
      const a = P[i],
        b = P[(i + 1) % P.length];
      const nx = a.y - b.y,
        ny = b.x - a.x,
        len = Math.hypot(nx, ny);
      let minA = Infinity,
        maxA = -Infinity,
        minB = Infinity,
        maxB = -Infinity;
      for (const v of A) {
        const d = (v.x * nx + v.y * ny) / len;
        minA = Math.min(minA, d);
        maxA = Math.max(maxA, d);
      }
      for (const v of B) {
        const d = (v.x * nx + v.y * ny) / len;
        minB = Math.min(minB, d);
        maxB = Math.max(maxB, d);
      }
      if (maxA - minB <= eps || maxB - minA <= eps) return false;
    }
  return true;
}
const signedArea = (vs) => vs.reduce((sum, v, i) => { const w = vs[(i + 1) % vs.length]; return sum + v.x * w.y - w.x * v.y; }, 0) / 2;
function clipToConvex(subject, clip) {
  let out = subject;
  const sign = Math.sign(signedArea(clip));
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i],
      b = clip[(i + 1) % clip.length];
    const side = (p) => sign * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
    const input = out;
    out = [];
    let prev = input[input.length - 1],
      dp = side(prev);
    for (const cur of input) {
      const dc = side(cur),
        inPrev = dp >= 0,
        inCur = dc >= 0;
      if (inPrev !== inCur) {
        const t = dp / (dp - dc);
        out.push({ x: prev.x + (cur.x - prev.x) * t, y: prev.y + (cur.y - prev.y) * t });
      }
      if (inCur) out.push(cur);
      prev = cur;
      dp = dc;
    }
  }
  return out;
}
// A block may lie wholly in the outline or wholly outside it, never across its rim.
export function trayBlocked(vs, tray) {
  if (!tray || !tray.length) return false;
  let intersection = 0;
  for (let i = 1; i < tray.length - 1; i++) intersection += signedArea(clipToConvex([tray[0], tray[i], tray[i + 1]], vs));
  const area = Math.abs(signedArea(vs)),
    inside = Math.abs(intersection);
  const tolerance = Math.max(1e-7, area * 1e-7);
  return inside > tolerance && area - inside > tolerance;
}

const MAX_PIECES = 120;
const T = 0.3; // a block's thickness
const MW = 14,
  MD = 9.6; // the mat: the tallest outline and a finger's width around it
const WELL = { y: -MD / 2 - 1.36, w: 2.24, d: 1.98, gap: 2.32 };
const wellX = (k) => (k - 2.5) * WELL.gap;

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Outline">
${button('prevOutline', 'The outline before', glyph('‹'))}
<span class="pb-o" id="outlineName" role="img" aria-label="No outline"></span>
${button('nextOutline', 'The next outline', glyph('›'))}
</div>
<div class="tools" role="group" aria-label="View">
${button('recordBtn', 'Show the angles of the block you pick', EYE, false)}
${button('clearBtn', 'Put every block away', CLEAR)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.pb-o { align-self: center; display: grid; place-items: center; width: 44px; height: 36px; }
.pb-o svg { width: 40px; height: 32px; overflow: visible; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let pieces = []; // { id, type, x, y, rot, m }
  let nextId = 1,
    record = false,
    selected = null,
    outlineIx = 0;

  // ── THE MAT AND THE WELLS ──
  const matMesh = mesh(box(MW, MD, 0.1, 0.06), porcelain(), false);
  matMesh.position.z = -0.05;
  matMesh.receiveShadow = true;
  group.add(matMesh);
  const cabinetMat = phys(0xe3e5e9, { metalness: 0.45, roughness: 0.42 });
  const cabinet = mesh(box(6 * WELL.gap + 0.4, WELL.d + 0.4, 0.18, 0.08), cabinetMat);
  cabinet.position.set(0, WELL.y, -0.09);
  group.add(cabinet);
  const wellPads = [],
    wellStacks = {};
  const pieceGeo = {},
    pieceMat = {};
  ORDER.forEach((k, i) => {
    const well = mesh(box(WELL.w, WELL.d, 0.04, 0.12), phys(0xd5d8dd, { metalness: 0.35, roughness: 0.5 }), false);
    well.position.set(wellX(i), WELL.y, 0.01);
    group.add(well);
    // a little stack in each well, so the blocks' sizes compare
    for (let s = 0; s < 3; s++) {
      const b = new THREE.Mesh(geoFor(k), matFor(k));
      b.castShadow = true;
      b.position.set(wellX(i) + s * 0.05, WELL.y - s * 0.05, 0.03 + s * T);
      group.add(b);
      (wellStacks[k] ??= []).push(b);
    }
    const pad = new THREE.Mesh(new THREE.BoxGeometry(WELL.w, WELL.d, 1.2), new THREE.MeshBasicMaterial({ visible: false }));
    pad.position.set(wellX(i), WELL.y, 0.5);
    pad.userData.pick = { well: k };
    group.add(pad);
    wellPads.push(pad);
  });
  function geoFor(type) {
    if (pieceGeo[type]) return pieceGeo[type];
    // inset the outline a little so the bevel leaves blocks exactly one edge long, touching but not overlapping
    const L = SHAPES[type].local,
      n = L.length,
      d = 0.03;
    const inset = L.map((v, i) => {
      const a = L[(i + n - 1) % n],
        b = L[(i + 1) % n];
      const ua = new THREE.Vector2(a.x - v.x, a.y - v.y).normalize(),
        ub = new THREE.Vector2(b.x - v.x, b.y - v.y).normalize();
      const bis = ua.clone().add(ub).normalize();
      const half = Math.acos(Math.max(-1, Math.min(1, ua.dot(ub)))) / 2;
      return new THREE.Vector2(v.x + (bis.x * d) / Math.sin(half), v.y + (bis.y * d) / Math.sin(half));
    });
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(inset), { depth: T - 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2, curveSegments: 1 });
    geo.translate(0, 0, 0.025);
    return (pieceGeo[type] = geo);
  }
  function matFor(type) {
    return (pieceMat[type] ??= phys(SHAPES[type].color, { roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.2 }));
  }

  // ── THE OUTLINE ── an inset tray engraved in the middle of the mat
  const trayG = new THREE.Group();
  group.add(trayG);
  const trayVerts = () => (OUTLINES[outlineIx] ? OUTLINES[outlineIx].local : []);
  function outlinePoints() {
    const vs = trayVerts(),
      out = [];
    vs.forEach((a, i) => {
      const b = vs[(i + 1) % vs.length],
        n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y)));
      for (let k = 0; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
    });
    return out;
  }
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x8a7a64, roughness: 0.7 });
  function drawOutline() {
    trayG.clear();
    const vs = trayVerts();
    // the outline's own picture; an empty mat when there is none
    const o = OUTLINES[outlineIx],
      k = o ? Math.min(38 / o.width, 30 / o.height) : 0;
    $('outlineName').innerHTML = `<svg viewBox="-20 -16 40 32" aria-hidden="true">${
      o
        ? `<path d="M${o.local.map((v) => (v.x * k).toFixed(2) + ' ' + (-v.y * k).toFixed(2)).join('L')}Z" fill="#d6cec1" stroke="#6f604b" stroke-width="1.8" stroke-linejoin="round"/>`
        : '<rect x="-16" y="-11" width="32" height="22" rx="3" fill="#fff" stroke="#b9bbc1" stroke-width="1.8" stroke-dasharray="3.4 3"/>'
    }</svg>`;
    $('outlineName').setAttribute('aria-label', o ? `Outline: ${o.name}` : 'No outline');
    if (!vs.length) return;
    const shape = new THREE.Shape(vs.map((v) => new THREE.Vector2(v.x, v.y)));
    const fill = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: 0xd6cec1, roughness: 0.85 }));
    fill.position.z = 0.002;
    fill.receiveShadow = true;
    trayG.add(fill);
    vs.forEach((a, i) => {
      const b = vs[(i + 1) % vs.length],
        len = Math.hypot(b.x - a.x, b.y - a.y);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.04, 0.012), rimMat);
      rim.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, 0.006);
      rim.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
      trayG.add(rim);
    });
  }

  // ── PIECES ──
  const piecesG = new THREE.Group();
  group.add(piecesG);
  const pVerts = (p, x = p.x, y = p.y, rot = p.rot) => verts(p.type, x, y, rot);
  function place(p) {
    p.m.position.set(p.x, p.y, (p.lift ?? 0) + (p.up ?? 0));
    p.m.rotation.z = (p.rot * Math.PI) / 180;
  }
  function addPiece(type, x, y, rot = 0) {
    const p = { id: nextId++, type, x, y, rot };
    p.m = new THREE.Mesh(geoFor(type), matFor(type));
    p.m.castShadow = p.m.receiveShadow = true;
    p.m.userData.pick = { piece: p.id };
    piecesG.add(p.m);
    pieces.push(p);
    place(p);
    return p;
  }
  function removePiece(p) {
    pieces = pieces.filter((o) => o !== p);
    piecesG.remove(p.m);
    if (selected === p) select(null);
  }
  const touching = (A, B) => overlaps(A, B, -0.06);
  function designOf(p) {
    const out = [p];
    for (let i = 0; i < out.length; i++) {
      const vs = pVerts(out[i]);
      for (const o of pieces) if (!out.includes(o) && !!o.loose === !!p.loose && Math.hypot(o.x - out[i].x, o.y - out[i].y) < 3 && touching(vs, pVerts(o))) out.push(o);
    }
    return out;
  }
  const blockedAt = (p, x, y, rot) => {
    const vs = pVerts(p, x, y, rot);
    return trayBlocked(vs, trayVerts()) || pieces.some((o) => o !== p && !o.loose && overlaps(vs, pVerts(o)));
  };
  const groupBlocked = (g) => g.some((p) => { const vs = pVerts(p); return trayBlocked(vs, trayVerts()) || pieces.some((o) => !g.includes(o) && !o.loose && overlaps(vs, pVerts(o))); });
  // A block let go where it can't lie flat stays where the child put it, propped on whatever is under it, and
  // shakes. It waits there until it is moved, or until what was in its way is gone.
  function prop(list) {
    for (const p of list) p.loose = true;
    refuse(ctx, ...list.map((p) => p.m));
  }
  function settle() {
    for (const p of pieces) if (p.loose && !blockedAt(p, p.x, p.y, p.rot)) p.loose = false;
    for (const p of pieces) p.up = 0;
    const under = pieces.filter((p) => !p.loose);
    for (const p of pieces)
      if (p.loose) {
        const vs = pVerts(p);
        p.up = Math.max(0.06, ...under.filter((o) => overlaps(vs, pVerts(o))).map((o) => o.up + T + 0.02));
        under.push(p);
      }
  }
  // Blocks let go near other blocks or the outline settle corner to corner: the move that lines up the most corners wins.
  function snap(g) {
    const TT = 0.3,
      near = 0.06;
    const shapes = g.map((p) => pVerts(p)),
      mine = g.flatMap((p, i) => snapPoints(p.type, shapes[i]));
    const xs = mine.map((m) => m.x),
      ys = mine.map((m) => m.y),
      pad = TT + 2;
    const bx = { l: Math.min(...xs) - pad, r: Math.max(...xs) + pad, t: Math.min(...ys) - pad, b: Math.max(...ys) + pad };
    const others = pieces
      .filter((o) => !g.includes(o) && !o.loose)
      .map((o) => ({ o, vs: pVerts(o) }))
      .filter(({ vs }) => vs.some((v) => v.x > bx.l && v.x < bx.r && v.y > bx.t && v.y < bx.b));
    const theirs = others.flatMap(({ o, vs }) => snapPoints(o.type, vs)).concat(outlinePoints());
    let best = null;
    for (const a of mine)
      for (const b of theirs) {
        const dx = b.x - a.x,
          dy = b.y - a.y,
          d = Math.hypot(dx, dy);
        if (d > TT) continue;
        let score = 0;
        for (const m of mine) if (theirs.some((t) => Math.hypot(m.x + dx - t.x, m.y + dy - t.y) < near)) score++;
        if (!best || score > best.score || (score === best.score && d < best.d)) {
          const ok = shapes.every((vs) => {
            const moved = vs.map((v) => ({ x: v.x + dx, y: v.y + dy }));
            return !trayBlocked(moved, trayVerts()) && !others.some((o) => overlaps(moved, o.vs));
          });
          if (ok) best = { dx, dy, d, score };
        }
      }
    if (best) {
      for (const p of g) (p.x += best.dx), (p.y += best.dy);
      return true;
    }
    return false;
  }
  function onOutline(vs) {
    const o = trayVerts();
    if (!o.length) return false;
    const xs = o.map((v) => v.x),
      ys = o.map((v) => v.y);
    const l = Math.min(...xs),
      r = Math.max(...xs),
      b = Math.min(...ys),
      t = Math.max(...ys);
    return overlaps(vs, [{ x: l, y: b }, { x: r, y: b }, { x: r, y: t }, { x: l, y: t }], -0.2);
  }
  const inMat = (x, y, m = 0) => Math.abs(x) <= MW / 2 - m && Math.abs(y) <= MD / 2 - m;
  function freeSpot(type) {
    const m = SHAPES[type].reach + 0.1;
    for (let r = 0; r < 40; r++) {
      const steps = Math.max(1, r * 6);
      for (let k = 0; k < steps; k++) {
        // start just in front of the outline, nearest the wells
        const a = -Math.PI / 2 + (k / steps) * Math.PI * 2,
          x = Math.cos(a) * r * 0.7,
          y = Math.sin(a) * r * 0.7;
        if (!inMat(x, y, m)) continue;
        const vs = verts(type, x, y, 0);
        if (!pieces.some((o) => overlaps(vs, pVerts(o), -0.2)) && !onOutline(vs)) return { x, y };
      }
    }
    return null;
  }
  function fromWell(type) {
    const spot = pieces.length < MAX_PIECES && freeSpot(type);
    if (!spot) return refuse(ctx, ...wellStacks[type]), null;
    const p = addPiece(type, spot.x, spot.y);
    buzz(6);
    select(p);
    changed();
    return p;
  }

  // ── SELECTION, TURNING AND ANGLES ──
  const handleG = new THREE.Group();
  group.add(handleG);
  const bead = mesh(new THREE.SphereGeometry(0.2, 24, 16), phys(0xdcdde0, { metalness: 0.85, roughness: 0.26 }));
  bead.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshBasicMaterial({ visible: false })));
  bead.userData.pick = { handle: true };
  const arm = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 8), new THREE.MeshStandardMaterial({ color: 0x5d6067, roughness: 0.4, metalness: 0.5 }), false);
  handleG.add(bead, arm);
  const anglesG = new THREE.Group();
  group.add(anglesG);
  const armLen = (p) => SHAPES[p.type].reach + 0.8;
  function drawSelection() {
    handleG.visible = !!selected;
    anglesG.clear();
    if (!selected) return;
    const p = selected,
      a = (p.rot * Math.PI) / 180,
      L = armLen(p);
    // straight away from the viewer at 0°, turning counterclockwise with the block
    const hx = p.x - Math.sin(a) * L,
      hy = p.y + Math.cos(a) * L,
      z = T + 0.15 + (p.up ?? 0);
    bead.position.set(hx, hy, z);
    arm.scale.y = L;
    arm.position.set((p.x + hx) / 2, (p.y + hy) / 2, z);
    arm.rotation.z = a;
    if (!record) return;
    const vs = pVerts(p),
      sh = SHAPES[p.type],
      ink = new THREE.LineBasicMaterial({ color: 0x1d1d1f });
    vs.forEach((v, i) => {
      const A = vs[(i + vs.length - 1) % vs.length],
        B = vs[(i + 1) % vs.length];
      const ua = Math.atan2(A.y - v.y, A.x - v.x),
        ub = Math.atan2(B.y - v.y, B.x - v.x);
      const r = 0.2,
        zz = T + 0.01 + (p.up ?? 0);
      const pts = [];
      if (sh.angles[i] === 90) {
        const q = r * 0.8;
        pts.push(new V3(v.x + Math.cos(ua) * q, v.y + Math.sin(ua) * q, zz), new V3(v.x + (Math.cos(ua) + Math.cos(ub)) * q, v.y + (Math.sin(ua) + Math.sin(ub)) * q, zz), new V3(v.x + Math.cos(ub) * q, v.y + Math.sin(ub) * q, zz));
      } else {
        // sweep from one side to the other through the inside of the block
        let d = ub - ua;
        while (d <= -Math.PI) d += 2 * Math.PI;
        while (d > Math.PI) d -= 2 * Math.PI;
        for (let k = 0; k <= 16; k++) {
          const t = ua + (d * k) / 16;
          pts.push(new V3(v.x + Math.cos(t) * r, v.y + Math.sin(t) * r, zz));
        }
      }
      anglesG.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ink));
      // the number sits just outside the corner, on its bisector, so small blocks stay readable
      let bx = Math.cos(ua) + Math.cos(ub),
        by = Math.sin(ua) + Math.sin(ub);
      const bl = Math.hypot(bx, by) || 1;
      bx /= bl;
      by /= bl;
      if (bx * (p.x - v.x) + by * (p.y - v.y) < 0) (bx = -bx), (by = -by);
      const tag = decal(`${sh.angles[i]}°`, '#1D1D1F', 0.76, 0.42, { weight: 800 });
      tag.position.set(v.x - bx * 0.42, v.y - by * 0.42, T + 0.02 + (p.up ?? 0));
      anglesG.add(tag);
    });
  }
  function select(p) {
    selected = p;
    drawSelection();
    requestRender();
  }

  // ── RECORD ──
  let liveTimer = 0;
  function changed() {
    settle();
    pieces.forEach(place);
    drawSelection();
    $('recordBtn').setAttribute('aria-pressed', String(record));
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      const counts = ORDER.map((k) => [k, pieces.filter((p) => p.type === k).length]).filter((c) => c[1]);
      let s = counts.length ? counts.map(([k, n]) => `${n} ${n === 1 ? SHAPES[k].name : SHAPES[k].plural}`).join(', ') + ' on the mat.' : 'The mat is empty.';
      if (record && selected) s += ` The ${SHAPES[selected.type].name}'s angles: ${SHAPES[selected.type].angles.join(', ')} degrees.`;
      live.textContent = s;
    }, 400);
    requestRender();
  }
  function changeOutline(dir) {
    outlineIx = (outlineIx + dir + OUTLINES.length) % OUTLINES.length;
    drawOutline();
    settle();
    pieces.forEach(place);
    buzz(6);
    live.textContent = OUTLINES[outlineIx] ? `Outline: ${OUTLINES[outlineIx].name}.` : 'No outline.';
    requestRender();
  }
  $('prevOutline').onclick = () => changeOutline(-1);
  $('nextOutline').onclick = () => changeOutline(1);
  $('recordBtn').onclick = () => ((record = !record), changed());
  $('clearBtn').onclick = () => {
    [...pieces].forEach(removePiece);
    buzz(6);
    changed();
  };

  // ── POINTER ──
  const ptr = pointer(ctx);
  const overWells = (p) => p && p.y < -MD / 2 - 0.2 && p.y > WELL.y - WELL.d / 2 - 0.6 && Math.abs(p.x) < 3 * WELL.gap + 0.4;
  const pieceOf = (o) => pieces.find((p) => p.id === o.userData.pick.piece);
  function grabAt(x, y) {
    if (selected && ptr.pick(x, y, [bead])) return { handle: true };
    const o = ptr.pick(x, y, pieces.map((p) => p.m));
    if (o) return { p: pieceOf(o) };
    const w = ptr.pick(x, y, wellPads);
    if (w) return { well: w.userData.pick.well };
    return null;
  }
  let hold = null;
  const ctl = gestures(ctx, {
    slop: 5,
    grab: (e) => {
      const g = grabAt(e.clientX, e.clientY);
      if (!g) {
        // a tap on the bare mat lets go of the selected block
        const q = ptr.onZ(e.clientX, e.clientY, 0);
        if (selected && q && inMat(q.x, q.y)) return { bare: true };
        return null;
      }
      g.t0 = performance.now();
      if (g.p) hold = g;
      return g;
    },
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: (g, e) => {
      hold = null;
      const q = ptr.onZ(e.clientX, e.clientY, T);
      if (g.bare || !q) return false;
      if (g.well) {
        if (pieces.length >= MAX_PIECES) return refuse(ctx, ...wellStacks[g.well]), false;
        g.p = addPiece(g.well, q.x, q.y);
        g.fresh = true;
        g.off = { x: 0, y: 0 };
        buzz(4);
      } else if (g.handle) {
        g.p = selected;
        return;
      } else g.off = { x: g.p.x - q.x, y: g.p.y - q.y };
      if (g.lifted) {
        g.group = designOf(g.p);
        g.starts = g.group.map((p) => ({ x: p.x, y: p.y }));
        g.q0 = q;
      }
      if (selected && selected !== g.p) select(null);
    },
    move: (g, e) => {
      const p = g.p;
      if (!p) return;
      if (g.handle) {
        const q = ptr.onZ(e.clientX, e.clientY, T + 0.15);
        if (!q) return;
        const deg = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
        const rot = (((Math.round((deg - 90) / 30) * 30) % 360) + 360) % 360;
        if (rot !== ((p.rot % 360) + 360) % 360) (p.rot = rot), buzz(2), changed();
        return;
      }
      const q = ptr.onZ(e.clientX, e.clientY, T);
      if (!q) return;
      if (g.group) {
        g.group.forEach((o, i) => ((o.x = g.starts[i].x + q.x - g.q0.x), (o.y = g.starts[i].y + q.y - g.q0.y), (o.lift = 0.12), place(o)));
      } else {
        p.x = q.x + g.off.x;
        p.y = q.y + g.off.y;
        p.lift = 0.12;
        place(p);
      }
      if (selected) drawSelection();
      requestRender();
    },
    drop: (g, e, cancelled) => {
      const p = g.p;
      if (!p || !pieces.includes(p)) return;
      if (g.handle) {
        if (blockedAt(p, p.x, p.y, p.rot)) prop([p]);
        else if (snap([p])) buzz(8);
        return changed();
      }
      const q = ptr.onZ(e.clientX, e.clientY, T);
      const list = g.group ?? [p];
      list.forEach((o) => (o.lift = 0));
      if (!cancelled && overWells(q)) {
        list.forEach(removePiece);
        buzz(6);
        return changed();
      }
      // keep the block's middle on the mat
      const cx = Math.max(-MW / 2 + 0.2, Math.min(MW / 2 - 0.2, p.x)) - p.x,
        cy = Math.max(-MD / 2 + 0.2, Math.min(MD / 2 - 0.2, p.y)) - p.y;
      list.forEach((o) => ((o.x += cx), (o.y += cy)));
      if (snap(list)) buzz(8);
      if (g.group ? groupBlocked(list) : blockedAt(p, p.x, p.y, p.rot)) prop(list);
      changed();
    },
    tap: (g) => {
      hold = null;
      if (g.bare) return select(null), changed();
      if (g.well) return fromWell(g.well);
      if (g.handle) return;
      select(selected === g.p ? null : g.p);
      changed();
    },
  });

  // ── KEYBOARD ── the selected block: arrows slide it (Shift slides a whole edge, Alt its whole design
  // an edge), R turns it 30° (Shift+R the other way), Delete puts it away, Escape lets go; Tab picks the
  // next block, and 1–6 take a block from that well.
  on('keydown', (e) => {
    const k = '123456'.indexOf(e.key);
    if (k >= 0) return fromWell(ORDER[k]);
    if (e.key === 'Tab' && pieces.length) {
      e.preventDefault();
      const i = selected ? pieces.indexOf(selected) : -1;
      select(pieces[(i + (e.shiftKey ? pieces.length - 1 : 1) + pieces.length) % pieces.length]);
      return changed();
    }
    const p = selected;
    if (!p) return;
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (mv && e.altKey) {
      e.preventDefault();
      const g = designOf(p),
        starts = g.map((q) => ({ x: q.x, y: q.y }));
      g.forEach((q) => ((q.x += mv[0]), (q.y += mv[1])));
      if (groupBlocked(g) || g.some((q) => !inMat(q.x, q.y))) g.forEach((q, i) => ((q.x = starts[i].x), (q.y = starts[i].y))), refuse(ctx, ...g.map((q) => q.m));
    } else if (mv) {
      e.preventDefault();
      const step = e.shiftKey ? 1 : 0.25,
        x = p.x + mv[0] * step,
        y = p.y + mv[1] * step;
      // a block already propped up may slide across the others until it finds its place
      if (!inMat(x, y) || (!p.loose && blockedAt(p, x, y, p.rot))) return refuse(ctx, p.m);
      p.x = x;
      p.y = y;
      if (!e.shiftKey) snap([p]);
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      const rot = (((p.rot + (e.shiftKey ? -30 : 30)) % 360) + 360) % 360;
      if (!p.loose && blockedAt(p, p.x, p.y, rot)) return refuse(ctx, p.m);
      p.rot = rot;
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      removePiece(p);
    } else if (e.key === 'Escape') select(null);
    else return;
    changed();
  });

  drawOutline();
  changed();

  return {
    bounds: () => new THREE.Box3(new V3(-MW / 2, WELL.y - WELL.d / 2 - 0.2, -0.18), new V3(MW / 2, MD / 2, T + 1)),
    focusElevation: 1.1,
    // the middle of the mat, where every outline is centred
    pivot: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    tick(now) {
      // press and hold a block to lift its whole design
      if (hold && ctl.held && !ctl.held.moved && ctl.held.p === hold && !hold.lifted && now - hold.t0 > 450) {
        hold.lifted = true;
        designOf(hold.p).forEach((o) => ((o.lift = 0.12), place(o)));
        buzz(14);
        return true;
      }
      if (hold && !ctl.held) {
        if (hold.lifted) pieces.forEach((o) => ((o.lift = 0), place(o)));
        hold = null;
        return true;
      }
      return false;
    },
    save: () => ({
      pieces: pieces.map((p) => ({ type: p.type, x: +p.x.toFixed(4), y: +p.y.toFixed(4), rot: p.rot, ...(p.loose && { loose: true }) })),
      outline: OUTLINES[outlineIx]?.name ?? null,
      selected: selected ? pieces.indexOf(selected) : -1,
      record,
    }),
    targets: () => {
      const t = { mid: new V3(0, 0, T) };
      ORDER.forEach((k, i) => (t['w_' + k] = new V3(wellX(i), WELL.y, T * 3)));
      pieces.forEach((p, i) => (t['p' + i] = new V3(p.x, p.y, T + (p.up ?? 0))));
      trayVerts().forEach((v, i) => (t['o' + i] = new V3(v.x, v.y, T)));
      if (selected) t.handle = bead.position.clone();
      return t;
    },
    // for tests: lay a piece at a spot
    put: (type, x, y, rot = 0) => (addPiece(type, x, y, rot), changed(), pieces.length - 1),
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
