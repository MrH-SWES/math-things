// Geo Lab, redesigned Dec 22 (Will: "Build all 20"). A floor tool: catalog row ['geo-lab', 'Geo Lab', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up. One unit is 10 cm.
//
// The teaching move (4.G.1-2, 4.MD.5 and 7): one card of dots, and straight things you pull out of it.
//   Press a dot and pull to another: a rod runs between them, a line segment. (Tap one dot, then another,
//   does the same.) A blue arrow waits just past each end of the rod in hand: tap it or pull it and that end
//   runs on past the edge, a ray; both ends, a line. Push the arrowhead back in and it is a segment again.
//   Everything else is what straight things do to each other, so nothing has to be chosen from a menu:
//   rods that share a point are hinged there, and an angle opens between them. Swing one and the angle turns
//   from blue to green, and clicks into a purple square corner exactly at 90°. Rods that close up make a
//   shape, and its inside fills. Extended far enough, two lines meet, or they never do.
// The card turns over: square dots on one face, triangle dots on the other, so 90° and 60° are both exact.
// The eye adds the degrees, the arrows on parallel rods and, on a ledge behind the card, the name of what was
// just made. For a triangle the ledge also fits its three corners side by side: always one straight edge.
// Left out on purpose: the four word tabs. The Protractor measures angles, the Polygon Jig works a shape's
// properties; here they only turn up when rods make them. The original app stays at apps/geo-lab/.
import * as THREE from 'three';
import { V3, FONT, buzz, phys, porcelain, aluminium, mesh, box, decal, pointer, gestures, reduced, RECORD_CSS, EYE, CLEAR, button } from '../kit.js';

// ── THE CARD ── nine columns, seven rows of square dots; the triangle face fits the same space
export const W = 8,
  H = 6;
const TIP = 0.55, // how far past the last dots an arrowhead sits
  RIM = 0.95, // how far past the last dots the card runs
  LEDGE = 1.45; // how deep the ledge behind it is, when the eye is on
const TRI_V = Math.sqrt(3) / 2;
const MAX_RODS = 30;
export const FACES = ['square', 'triangle'];
export function lattice(face) {
  const out = [];
  if (face === 'square') for (let r = 0; r <= H; r++) for (let c = 0; c <= W; c++) out.push({ k: c + '_' + r, c, r, x: c, y: r });
  else for (let r = 0; r * TRI_V <= H + 0.1; r++) for (let c = 0; c + (r % 2) / 2 <= W; c++) out.push({ k: c + '_' + r, c, r, x: c + (r % 2) / 2, y: r * TRI_V });
  return out;
}

const ENAMEL = 0x315f72, // the Polygon Jig's enamel: the two are a family
  BLUE = 0x007aff,
  PURPLE = 0xaf52de,
  GREEN = 0x34c759,
  SLATE = 0x8e9198,
  BRASS = 0xc4933f;
const TINT = { acute: BLUE, right: PURPLE, obtuse: GREEN, straight: SLATE };
const TEXT = { acute: '#0060C7', right: '#8C35BC', obtuse: '#1B7F3B', straight: '#5A5D63' };

// ── PURE GEOMETRY (shared with the tests) ──
const EPS = 1e-6;
const TAU = 2 * Math.PI;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const same = (a, b) => dist(a, b) < 1e-4;
const turn = (t) => ((t % TAU) + TAU) % TAU;
const deg = (t) => (t * 180) / Math.PI;
export const angleType = (d) => (Math.abs(d - 90) < 0.05 ? 'right' : Math.abs(d - 180) < 0.05 ? 'straight' : d < 90 ? 'acute' : 'obtuse');
// A triangle's three angles in whole degrees that still add to 180. When rounding leaves them one out, one
// gives way: the odd one of an isosceles triangle, so equal angles stay equal, otherwise the one that rounded worst.
export function wholeDegrees(list) {
  const out = list.map(Math.round),
    off = 180 - out[0] - out[1] - out[2];
  if (!off) return out;
  const odd = [0, 1, 2].find((i) => Math.abs(list[(i + 1) % 3] - list[(i + 2) % 3]) < 1e-6),
    worst = [0, 1, 2].sort((i, j) => (list[j] - out[j] - (list[i] - out[i])) * off)[0];
  out[odd ?? worst] += off;
  return out;
}
// how far from p along the unit vector d the frame lies where the arrowheads sit
export function toEdge(p, d) {
  let t = Infinity;
  if (d.x > EPS) t = Math.min(t, (W + TIP - p.x) / d.x);
  if (d.x < -EPS) t = Math.min(t, (-TIP - p.x) / d.x);
  if (d.y > EPS) t = Math.min(t, (H + TIP - p.y) / d.y);
  if (d.y < -EPS) t = Math.min(t, (-TIP - p.y) / d.y);
  return Math.max(0, t);
}
// Everything the rods do to each other. Each rod is { a, b }, its two points, and { p, q }, where it is
// drawn from and to. Returns the nodes (with the arms that leave each), the edges and the closed shapes.
export function arrange(rods) {
  const nodes = [],
    on = rods.map(() => []); // along each rod: [distance from p, node]
  const nodeAt = (pt) => {
    const i = nodes.findIndex((n) => same(n, pt));
    return i < 0 ? nodes.push({ x: pt.x, y: pt.y, ends: new Set(), rods: new Set() }) - 1 : i;
  };
  const len = rods.map((r) => dist(r.p, r.q));
  const dir = rods.map((r, i) => ({ x: (r.q.x - r.p.x) / (len[i] || 1), y: (r.q.y - r.p.y) / (len[i] || 1) }));
  const put = (i, n) => {
    if (on[i].some(([, m]) => m === n)) return;
    on[i].push([(nodes[n].x - rods[i].p.x) * dir[i].x + (nodes[n].y - rods[i].p.y) * dir[i].y, n]);
    nodes[n].rods.add(i);
  };
  const lies = (i, pt) => {
    const dx = pt.x - rods[i].p.x,
      dy = pt.y - rods[i].p.y,
      t = dx * dir[i].x + dy * dir[i].y;
    return Math.abs(dx * dir[i].y - dy * dir[i].x) < 1e-4 && t > -1e-4 && t < len[i] + 1e-4;
  };
  rods.forEach((r, i) => {
    for (const pt of [r.p, r.q]) {
      const n = nodeAt(pt);
      nodes[n].ends.add(i);
      put(i, n);
    }
    for (const pt of [r.a, r.b]) put(i, nodeAt(pt));
  });
  for (let i = 0; i < rods.length; i++)
    for (let j = i + 1; j < rods.length; j++) {
      const d = dir[i].x * dir[j].y - dir[i].y * dir[j].x;
      if (Math.abs(d) > 1e-7) {
        const wx = rods[j].p.x - rods[i].p.x,
          wy = rods[j].p.y - rods[i].p.y;
        const t = (wx * dir[j].y - wy * dir[j].x) / d,
          u = (wx * dir[i].y - wy * dir[i].x) / d;
        if (t > -1e-4 && t < len[i] + 1e-4 && u > -1e-4 && u < len[j] + 1e-4) {
          const n = nodeAt({ x: rods[i].p.x + t * dir[i].x, y: rods[i].p.y + t * dir[i].y });
          put(i, n);
          put(j, n);
        }
      } else
        for (const k of [i, j])
          for (const pt of [rods[k].p, rods[k].q, rods[k].a, rods[k].b])
            if (lies(i, pt) && lies(j, pt)) {
              put(i, nodeAt(pt));
              put(j, nodeAt(pt));
            }
    }
  // cut every rod at its nodes
  const edges = new Map(); // 'low,high' -> { u, v, rods }
  const edgeKey = (u, v) => Math.min(u, v) + ',' + Math.max(u, v);
  on.forEach((list, i) => {
    list.sort((a, b) => a[0] - b[0]);
    for (let k = 1; k < list.length; k++) {
      const u = list[k - 1][1],
        v = list[k][1],
        key = edgeKey(u, v);
      if (!edges.has(key)) edges.set(key, { u, v, rods: new Set() });
      edges.get(key).rods.add(i);
    }
  });
  const ways = nodes.map(() => new Map()); // node -> neighbour -> the way to it
  for (const { u, v } of edges.values()) {
    ways[u].set(v, turn(Math.atan2(nodes[v].y - nodes[u].y, nodes[v].x - nodes[u].x)));
    ways[v].set(u, turn(Math.atan2(nodes[u].y - nodes[v].y, nodes[u].x - nodes[v].x)));
  }
  nodes.forEach((n, i) => (n.arms = [...ways[i].values()].sort((a, b) => a - b)));
  // closed shapes: drop the loose ends, then walk round every inside, keeping it on the left
  for (let again = true; again; ) {
    again = false;
    ways.forEach((m, i) => {
      if (m.size !== 1) return;
      const [v] = m.keys();
      m.delete(v);
      ways[v].delete(i);
      again = true;
    });
  }
  const seen = new Set(),
    shapes = [];
  ways.forEach((m, u0) => {
    for (const v0 of m.keys()) {
      const walk = [];
      let u = u0,
        v = v0;
      while (!seen.has(u + '>' + v)) {
        seen.add(u + '>' + v);
        walk.push(u);
        // out of v by the next way clockwise from the way we came in
        const back = ways[v].get(u);
        let best = u,
          least = TAU;
        for (const [w, t] of ways[v]) if (w !== u && turn(back - t) < least) (least = turn(back - t)), (best = w);
        [u, v] = [v, best];
      }
      const n = walk.length;
      if (!n || u !== u0 || v !== v0) continue;
      let area = 0;
      walk.forEach((k, i) => (area += (nodes[k].x * nodes[walk[(i + 1) % n]].y - nodes[walk[(i + 1) % n]].x * nodes[k].y) / 2));
      if (area < 1e-4) continue;
      const used = new Set();
      walk.forEach((k, i) => edges.get(edgeKey(k, walk[(i + 1) % n])).rods.forEach((r) => used.add(r)));
      // its corners: a point an edge runs straight through is not one
      const corners = walk
        .map((k, i) => {
          const p = nodes[k],
            a = nodes[walk[(i + n - 1) % n]],
            b = nodes[walk[(i + 1) % n]];
          const out = Math.atan2(b.y - p.y, b.x - p.x),
            back = Math.atan2(a.y - p.y, a.x - p.x);
          return { node: k, x: p.x, y: p.y, from: turn(out), deg: deg(turn(back - out)) };
        })
        .filter((c) => Math.abs(c.deg - 180) > 0.02);
      shapes.push({ walk, corners, area, rods: used });
    }
  });
  return { nodes, edges, shapes };
}
export function classifyQuad(verts) {
  const sides = verts.map((v, i) => ({ x: verts[(i + 1) % 4].x - v.x, y: verts[(i + 1) % 4].y - v.y }));
  const len = sides.map((s) => Math.hypot(s.x, s.y));
  // exact, not nearly: a side a little off parallel is not parallel
  const eq = (p, q) => Math.abs(p - q) < 1e-4;
  const parallel = (i, j) => Math.abs(sides[i].x * sides[j].y - sides[i].y * sides[j].x) / (len[i] * len[j]) < 1e-4;
  const square = (i, j) => Math.abs(sides[i].x * sides[j].x + sides[i].y * sides[j].y) / (len[i] * len[j]) < 1e-4;
  const n = [parallel(0, 2), parallel(1, 3)].filter(Boolean).length;
  const allRight = [0, 1, 2, 3].every((i) => square(i, (i + 1) % 4)),
    allEq = eq(len[0], len[1]) && eq(len[1], len[2]) && eq(len[2], len[3]);
  const kite = (eq(len[0], len[1]) && eq(len[2], len[3])) || (eq(len[1], len[2]) && eq(len[3], len[0]));
  return allRight && allEq ? 'square' : allRight ? 'rectangle' : allEq ? 'rhombus' : n === 2 ? 'parallelogram' : n === 1 ? 'trapezoid' : kite ? 'kite' : 'quadrilateral';
}
export function nameShape(corners) {
  const n = corners.length;
  if (n === 3) {
    const s = corners.map((c, i) => dist(c, corners[(i + 1) % 3])),
      eq = (p, q) => Math.abs(p - q) < 1e-4;
    const equal = [eq(s[0], s[1]), eq(s[1], s[2]), eq(s[2], s[0])].filter(Boolean).length;
    if (equal === 3) return 'equilateral triangle';
    return `${equal ? 'isosceles' : 'scalene'} ${angleType(Math.max(...corners.map((c) => c.deg)))} triangle`;
  }
  if (n === 4) return corners.some((c) => c.deg > 180) ? 'quadrilateral' : classifyQuad(corners);
  return { 5: 'pentagon', 6: 'hexagon', 7: 'heptagon', 8: 'octagon', 9: 'nonagon', 10: 'decagon' }[n] ?? 'polygon';
}
export const kindOf = (r) => (r.ea && r.eb ? 'line' : r.ea || r.eb ? 'ray' : 'line segment');

// ── CONTROLS ──
const dots16 = (list) => `<svg viewBox="0 0 16 16" aria-hidden="true">${list.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.35" style="fill:currentColor;stroke:none"/>`).join('')}</svg>`;
// the turn button shows the dots on the other side
const OTHER = {
  square: dots16([[8, 2.6], [4.9, 8], [11.1, 8], [1.8, 13.4], [8, 13.4], [14.2, 13.4]]),
  triangle: dots16([2.6, 8, 13.4].flatMap((y) => [2.6, 8, 13.4].map((x) => [x, y]))),
};
const UNDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>';
export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Geo Lab">
${button('turnBtn', 'Turn the card over to triangle dots', OTHER.square)}
${button('recordBtn', 'Show the degrees and names', EYE, false)}
${button('undoBtn', 'Undo', UNDO)}
${button('clearBtn', 'Clear the card', CLEAR)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + '.tools .tool { min-width: 44px; height: 44px; }',
  );
  const $ = (id) => ui.getElementById(id);
  const calm = reduced();

  // ── STATE ── each face of the card keeps its own work
  const GRID = Object.fromEntries(FACES.map((f) => [f, lattice(f)]));
  const DOT = Object.fromEntries(FACES.map((f) => [f, new Map(GRID[f].map((d) => [d.k, d]))]));
  const blank = () => ({ rods: [], pts: [] }); // rods: { a, b, ea, eb }, a and b are dot names; pts: points with no rod
  const work = { square: blank(), triangle: blank() },
    past = { square: [], triangle: [] };
  let face = 'square',
    record = false,
    hand = -1, // the rod in hand: the one just made, moved or tapped
    just = null, // what to name: { rod, why: 'kind' or 'made', at: which end to look at first }
    ready = null, // a tapped dot, waiting for a second
    hold = null, // what the finger is doing
    cursor = null, // the keyboard's dot
    turning = null, // the card on its way over
    touched = false; // the first move ends the invitation
  const S = () => work[face];
  const at = (k) => DOT[face].get(k);
  const empty = () => !S().rods.length && !S().pts.length;
  const usedDots = () => new Set([...S().pts, ...S().rods.flatMap((r) => [r.a, r.b])]);
  const keep = () => {
    past[face].push(JSON.stringify(work[face]));
    if (past[face].length > 60) past[face].shift();
  };

  // ── THE CARD ── a porcelain plate in a steel edge, with the dots printed on it
  const CX = W / 2,
    CY = H / 2,
    HALF = H / 2 + RIM;
  const plateG = new THREE.Group(), // everything that turns over together
    inner = new THREE.Group(),
    ink = new THREE.Group();
  group.add(plateG);
  plateG.add(inner);
  plateG.position.set(CX, CY, 0);
  inner.position.set(-CX, -CY, 0);
  const edge = mesh(box(W + 2 * RIM, H + 2 * RIM, 0.14, 0.05), phys(0xb4b8bf, { metalness: 0.75, roughness: 0.34 }), false);
  edge.position.set(CX, CY, -0.085);
  const white = porcelain();
  white.emissive.set(0xfffdf8); // the room's light alone leaves it grey, and the dots need the contrast
  white.emissiveIntensity = 0.16;
  const plate = mesh(box(W + 2 * RIM - 0.14, H + 2 * RIM - 0.14, 0.16, 0.05), white, false);
  plate.position.set(CX, CY, -0.08);
  inner.add(edge, plate);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0x8b8d94, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const dotG = {};
  for (const f of FACES) {
    const m = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075, 24), dotMat, GRID[f].length),
      o = new THREE.Object3D();
    GRID[f].forEach((d, i) => (o.position.set(d.x, d.y, 0.003), o.updateMatrix(), m.setMatrixAt(i, o.matrix)));
    m.frustumCulled = false;
    m.visible = f === face;
    inner.add((dotG[f] = m));
  }
  inner.add(ink);
  // The ledge stands behind the card while the eye is on. Its face is one canvas, drawn again when the words change.
  const LX = W + 2 * RIM - 0.14,
    LY = H + RIM + 0.08 + LEDGE / 2,
    PPU = 150;
  const ledge = new THREE.Group();
  ledge.visible = false;
  ledge.position.set(CX, LY, 0);
  const shelf = mesh(box(LX, LEDGE, 0.16, 0.05), white, false);
  shelf.position.z = -0.08;
  const paper = document.createElement('canvas');
  paper.width = Math.round(LX * PPU);
  paper.height = Math.round(LEDGE * PPU);
  const paperTex = new THREE.CanvasTexture(paper);
  paperTex.colorSpace = THREE.SRGBColorSpace;
  paperTex.anisotropy = ctx.MAX_ANISO ?? 4;
  const words = new THREE.Mesh(new THREE.PlaneGeometry(LX, LEDGE), new THREE.MeshBasicMaterial({ map: paperTex, transparent: true, depthWrite: false, toneMapped: false }));
  words.position.z = 0.006;
  words.renderOrder = 3;
  ledge.add(shelf, words);
  group.add(ledge);

  // ── PARTS ── shared shapes, scaled into place, so a drag builds nothing heavy
  const G = {
    rod: new THREE.CylinderGeometry(1, 1, 1, 18).rotateZ(-Math.PI / 2),
    cone: new THREE.ConeGeometry(1, 1, 24).rotateZ(-Math.PI / 2),
    ball: new THREE.SphereGeometry(1, 24, 16),
    ring: new THREE.RingGeometry(0.82, 1, 40),
    disc: new THREE.CircleGeometry(1, 32),
    strip: new THREE.PlaneGeometry(1, 1),
  };
  const shared = new Set(Object.values(G)),
    mats = new Map();
  const flat = (c, o = 1) => {
    const k = c + ':' + o;
    if (!mats.has(k)) mats.set(k, new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o === 1, toneMapped: false, side: THREE.DoubleSide }));
    return mats.get(k);
  };
  const pale = () => new THREE.MeshStandardMaterial({ color: ENAMEL, transparent: true, opacity: 0.32, depthWrite: false });
  const rodMat = phys(ENAMEL, { roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.14 }),
    offMat = pale(),
    askMat = pale(),
    beadMat = aluminium();
  const ROD_R = 0.095,
    BEAD_R = 0.19;
  const put = (geo, mat, x, y, z, sx, sy, sz, rot = 0, shadow = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.z = rot;
    m.castShadow = shadow;
    ink.add(m);
    return m;
  };
  const stick = (p, q, mat) => {
    const l = dist(p, q);
    if (l > 1e-3) put(G.rod, mat, (p.x + q.x) / 2, (p.y + q.y) / 2, ROD_R, l, ROD_R, ROD_R, Math.atan2(q.y - p.y, q.x - p.x), mat === rodMat);
  };
  const line = (p, q, w, mat, z) => {
    const l = dist(p, q);
    if (l > 1e-4) put(G.strip, mat, (p.x + q.x) / 2, (p.y + q.y) / 2, z, l + w, w, 1, Math.atan2(q.y - p.y, q.x - p.x)).renderOrder = 2;
  };
  const step = (p, t, r) => ({ x: p.x + Math.cos(t) * r, y: p.y + Math.sin(t) * r });
  const chevron = (p, t, size, w, mat, z, open = 0.74) => {
    const tip = step(p, t, size / 2);
    for (const s of [1, -1]) line(tip, step(tip, t + Math.PI - s * open, size), w, mat, z);
    return tip;
  };

  // ── WHAT IS ON THE CARD NOW ── the work, plus whatever the finger is changing
  const run = new Map(); // 'a:b:end' -> how far that end has run on, 0 to 1, while it is moving
  const runKey = (r, e) => r.a + ':' + r.b + ':' + e;
  function shown() {
    const h = hold;
    const place = (k, i) => {
      const d = at(k),
        mine = h && (!h.off || h.rod === i); // a rod held off the card has let go of its neighbours
      if (mine && h.type === 'swing' && k === h.key) return h.at;
      if (mine && h.type === 'slide' && (k === h.ka || k === h.kb)) return { x: d.x + h.d.x, y: d.y + h.d.y };
      return { x: d.x, y: d.y };
    };
    const list = S().rods.map((r, i) => ({ i, src: r, a: place(r.a, i), b: place(r.b, i), off: !!h?.off && h.rod === i }));
    if (h?.type === 'draw' && h.at) list.push({ i: list.length, src: null, a: at(h.key), b: h.at, off: h.off });
    return list
      .filter((r) => dist(r.a, r.b) > 1e-3)
      .map((r) => {
        const len = dist(r.a, r.b),
          u = { x: (r.b.x - r.a.x) / len, y: (r.b.y - r.a.y) / len },
          back = { x: -u.x, y: -u.y },
          far = { a: toEdge(r.a, back), b: toEdge(r.b, u) };
        const reach = (e) => {
          if (!r.src) return 0;
          if (h?.type === 'ext' && h.rod === r.i && h.end === e) return Math.min(far[e], h.len);
          return (run.get(runKey(r.src, e)) ?? (r.src['e' + e] ? 1 : 0)) * far[e];
        };
        const xa = reach('a'),
          xb = reach('b');
        return { ...r, u, len, far, xa, xb, p: { x: r.a.x - u.x * xa, y: r.a.y - u.y * xa }, q: { x: r.b.x + u.x * xb, y: r.b.y + u.y * xb } };
      });
  }
  // both ends of every rod: an arrow waits past one that stops, an arrowhead sits on one that runs on
  const ends = (rods) =>
    rods.flatMap((r) =>
      !r.src
        ? []
        : ['a', 'b'].map((e) => {
            const d = e === 'a' ? { x: -r.u.x, y: -r.u.y } : r.u,
              out = r.src['e' + e],
              p = out ? (e === 'a' ? r.p : r.q) : { x: r[e].x + d.x * 0.55, y: r[e].y + d.y * 0.55 };
            return { rod: r.i, end: e, dot: r.src[e], out, t: Math.atan2(d.y, d.x), x: p.x, y: p.y };
          }),
    );
  // the arrows wait on the rod in hand, or at a tapped point; a rod that has just closed a shape is left in peace
  const waiting = (rods) => (hold ? [] : ends(rods).filter((e) => !e.out && ((e.rod === hand && !scene.closed) || (ready && e.dot === ready))));
  const heads = (rods) => ends(rods).filter((e) => e.out);

  // ── ANGLES ── one for each worth seeing: where a rod ends at a point, and in the corners of a closed shape
  function findAngles(plan) {
    const out = [],
      corners = new Map();
    for (const s of plan.shapes) for (const c of s.corners) corners.set(c.node, [...(corners.get(c.node) ?? []), c]);
    plan.nodes.forEach((n, i) => {
      const k = n.arms.length;
      if (k < 2) return;
      const gaps = n.arms.map((t, j) => ({ node: i, x: n.x, y: n.y, from: t, deg: deg(turn(n.arms[(j + 1) % k] - t)) }));
      if (n.ends.size) {
        // two rods end to end make a straight angle; one rod passing through does not
        if (k === 2 && Math.abs(gaps[0].deg - 180) < 0.02) n.ends.size > 1 && out.push(gaps[0].from < Math.PI - 1e-6 ? gaps[0] : gaps[1]);
        else out.push(...gaps.filter((g) => g.deg < 179.98));
      } else if (corners.has(i)) out.push(...corners.get(i).filter((c) => c.deg < 179.98).map((c) => ({ ...c })));
      else {
        // rods that only cross: a square corner if they cross square, otherwise nothing
        const g = k === 4 && gaps.find((x) => Math.abs(x.deg - 90) < 0.02);
        if (g) out.push({ ...g, bare: true });
      }
    });
    for (const w of out) {
      w.type = angleType(w.deg);
      w.show = Math.round(w.deg);
      // it stays inside its shorter arm
      let least = Infinity;
      for (const e of plan.edges.values()) {
        if (e.u !== w.node && e.v !== w.node) continue;
        const o = plan.nodes[e.u === w.node ? e.v : e.u],
          t = turn(Math.atan2(o.y - w.y, o.x - w.x) - w.from);
        if (t < 1e-3 || t > TAU - 1e-3 || Math.abs(deg(t) - w.deg) < 0.05) least = Math.min(least, dist(o, w));
      }
      w.r = Math.min(0.85, 0.46 * least);
    }
    // a triangle's three always add to 180, in whole degrees too
    for (const s of plan.shapes)
      if (s.corners.length === 3) {
        s.whole = wholeDegrees(s.corners.map((c) => c.deg));
        s.corners.forEach((c, i) => {
          const w = out.find((v) => v.node === c.node && Math.min(turn(v.from - c.from), turn(c.from - v.from)) < 1e-3);
          if (w) w.show = s.whole[i];
        });
      }
    return out;
  }
  const own = (geo, mat, x, y, z, order) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.renderOrder = order;
    ink.add(m);
  };
  const outline = (list) => new THREE.ShapeGeometry(new THREE.Shape(list.map((v) => new THREE.Vector2(v.x, v.y))));
  function drawAngle(w) {
    const a = w.from,
      b = w.from + (w.deg * Math.PI) / 180,
      c = TINT[w.type];
    if (w.type === 'right') {
      const s = Math.max(0.16, w.r * 0.62),
        p = step(w, a, s),
        q = step(w, b, s),
        o = step(p, b, s);
      own(outline([w, p, o, q]), flat(c, 0.3), 0, 0, 0.012, 1);
      line(p, o, 0.05, flat(c), 0.02);
      line(o, q, 0.05, flat(c), 0.02);
    } else {
      own(new THREE.CircleGeometry(w.r, 40, a, b - a), flat(c, 0.28), w.x, w.y, 0.012, 1);
      own(new THREE.RingGeometry(w.r - 0.05, w.r, 40, 1, a, b - a), flat(c), w.x, w.y, 0.02, 2);
    }
    if (!record || w.bare) return;
    const h = w.r < 0.5 ? 0.28 : 0.44,
      out = w.type === 'right' ? Math.max(0.16, w.r * 0.62) * Math.SQRT2 + h * 0.62 : w.r + h * (w.deg < 40 ? 1.15 : 0.72);
    const lab = decal(w.show + '°', TEXT[w.type], h * 2.5, h, { w: 160, h: 64, weight: 900 }),
      p = step(w, (a + b) / 2, out);
    lab.position.set(p.x, p.y, 0.24);
    lab.renderOrder = 6;
    ink.add(lab);
  }

  // small brass arrows on rods that run the same way: › on the first family, ›› on the next
  const sameWay = (r, s) => Math.abs(r.u.x * s.u.y - r.u.y * s.u.x) < 1e-6;
  const oneLine = (r, s) => sameWay(r, s) && Math.abs((s.a.x - r.a.x) * r.u.y - (s.a.y - r.a.y) * r.u.x) < 1e-6;
  function families(rods) {
    const list = [];
    for (const r of rods) {
      const f = list.find((x) => sameWay(x[0], r));
      f ? f.push(r) : list.push([r]);
    }
    return list.filter((f) => f.some((r) => !oneLine(f[0], r)));
  }
  function drawParallels(rods, nodes) {
    const held = hold?.type === 'draw' ? S().rods.length : hold?.rod ?? -1;
    families(rods)
      .filter((f) => record || f.some((r) => r.i === held))
      .forEach((f, n) => {
        const more = Math.min(n, 2);
        for (const r of f) {
          // every arrow in a family points the same way
          const flip = r.u.x < -EPS || (Math.abs(r.u.x) < EPS && r.u.y < 0) ? Math.PI : 0,
            t = Math.atan2(r.u.y, r.u.x) + flip,
            on = (k) => ({ x: r.a.x + (r.b.x - r.a.x) * k, y: r.a.y + (r.b.y - r.a.y) * k }),
            clear = (q) => Math.min(...nodes.map((v) => dist(v, q)));
          // at the rod's middle, unless another rod meets it there
          const mid = on([0.5, 0.36, 0.64, 0.25, 0.75].find((k) => clear(on(k)) > 0.32) ?? 0.5);
          for (let k = 0; k <= more; k++) chevron(step(mid, t, (k - more / 2) * 0.2), t, 0.34, 0.07, flat(BRASS), 0.215);
        }
      });
  }

  // ── DRAWING ──
  let scene = { rods: [], plan: arrange([]), angles: [], note: null, closed: false },
    glow = 1; // the waiting arrows' slow breath
  function draw() {
    for (const o of ink.children) {
      if (!shared.has(o.geometry)) o.geometry.dispose();
      if (o.material.map) o.material.dispose();
    }
    ink.clear();
    const rods = shown(),
      solid = rods.filter((r) => !r.off),
      plan = arrange(solid),
      angles = findAngles(plan);
    for (const s of plan.shapes) own(outline(s.walk.map((n) => plan.nodes[n])), flat(ENAMEL, 0.13), 0, 0, 0.006, 0);
    angles.forEach(drawAngle);
    for (const r of rods) {
      const m = r.off ? offMat : rodMat;
      stick(r.p, r.q, m);
      for (const [x, end, d] of [[r.xa, r.p, -1], [r.xb, r.q, 1]])
        if (x > 0.02) put(G.cone, m, end.x + r.u.x * d * 0.05, end.y + r.u.y * d * 0.05, ROD_R * 1.1, 0.44, 0.21, 0.21, Math.atan2(r.u.y * d, r.u.x * d), !r.off);
    }
    if (record || (hold && hold.type !== 'ext')) drawParallels(solid, plan.nodes);
    // points: where rods end, the ones set down alone, and smaller ones where rods cross
    const beads = [...S().pts.map(at), ...solid.flatMap((r) => [r.a, r.b])];
    if (hold?.type === 'draw') beads.push(at(hold.key));
    if (ready) beads.push(at(ready));
    const points = beads.filter((p, i) => beads.findIndex((q) => same(p, q)) === i);
    for (const p of points) put(G.ball, beadMat, p.x, p.y, BEAD_R * 0.62, BEAD_R, BEAD_R, BEAD_R, 0, true);
    for (const n of plan.nodes) if (n.rods.size > 1 && !n.ends.size && !points.some((p) => same(p, n))) put(G.ball, beadMat, n.x, n.y, ROD_R, 0.13, 0.13, 0.13, 0, true);
    const ring = (k, c, r) => put(G.ring, c, at(k).x, at(k).y, 0.03, r, r, 1);
    if (ready) ring(ready, flat(BLUE), 0.36);
    if (cursor) ring(cursor, flat(0x1d1d1f, 0.5), 0.44);
    if (hold?.land && !hold.off) ring(hold.land, flat(BLUE, 0.55), 0.34); // where a pulled end will land
    scene.closed = just?.why === 'made' && plan.shapes.some((s) => s.rods.has(solid.findIndex((r) => r.i === hand)));
    for (const a of waiting(rods)) {
      const m = flat(BLUE, 0.4 + 0.6 * glow);
      put(G.disc, flat(BLUE, 0.13), a.x, a.y, 0.022, 0.3, 0.3, 1);
      line(step(a, a.t, -0.15), chevron(a, a.t, 0.3, 0.07, m, 0.03, 0.62), 0.07, m, 0.03);
    }
    drawInvite();
    Object.assign(scene, { rods, plan, angles, note: name(solid, plan, angles) });
    writeLedge();
    $('undoBtn').disabled = !past[face].length;
    $('clearBtn').disabled = empty();
    requestRender();
  }

  // ── NAMES ── only with the eye, and only for the thing just made or touched
  function name(rods, plan, angles) {
    const making = hold?.type === 'draw';
    if (!just && !making) return ready ? { text: 'point' } : null;
    const me = rods.findIndex((r) => r.i === (making ? S().rods.length : just.rod));
    if (me < 0) return null;
    const r = rods[me],
      kind = { text: kindOf({ ea: r.xa > 0.02, eb: r.xb > 0.02 }) };
    if (!making && just.why === 'kind') return kind;
    const shape = plan.shapes.filter((s) => s.rods.has(me)).sort((a, b) => a.area - b.area)[0];
    if (shape) return { text: nameShape(shape.corners), whole: shape.whole, types: shape.corners.map((c) => angleType(c.deg)) };
    // an angle at one of its ends: the hinge it swings on comes first
    const from = hold?.type === 'swing' ? (hold.end === 'a' ? 'b' : 'a') : making ? 'a' : (just.at ?? 'a');
    for (const e of [from, from === 'a' ? 'b' : 'a']) {
      const t = turn(Math.atan2(r.u.y, r.u.x) + (e === 'b' ? Math.PI : 0));
      const touches = (w) => [w.from, w.from + (w.deg * Math.PI) / 180].some((s) => Math.min(turn(s - t), turn(t - s)) < 1e-3);
      const near = angles.filter((w) => !w.bare && same(w, r[e]) && touches(w)).sort((a, b) => a.deg - b.deg)[0];
      if (near) return { text: near.type + ' angle', degrees: near.show };
    }
    const runs = (s) => (s.xa > 0.02) + (s.xb > 0.02),
      noun = (s) => (runs(s) === runs(r) ? [' segments', ' rays', ' lines'][runs(r)] : '');
    const others = rods.filter((s, j) => j !== me && !oneLine(r, s));
    const meets = others.filter((s) => plan.nodes.some((n) => n.rods.has(me) && n.rods.has(rods.indexOf(s))));
    const square = meets.find((s) => Math.abs(r.u.x * s.u.x + r.u.y * s.u.y) < 1e-6);
    if (square) return { text: 'perpendicular' + noun(square) };
    if (meets.length) return { text: 'intersecting' + noun(meets[0]) };
    const along = others.find((s) => sameWay(r, s));
    return along ? { text: 'parallel' + noun(along) } : kind;
  }
  // the ledge: the name, and a triangle's three corners fitted side by side on a straight edge
  let written = null;
  function writeLedge() {
    $('recordBtn').setAttribute('aria-pressed', String(record));
    ledge.visible = record;
    const n = scene.note,
      sum = n?.whole ? n.whole.map((d) => d + '°').join(' + ') + ' = 180°' : n?.degrees !== undefined ? n.degrees + '°' : '',
      now = JSON.stringify([n?.text, sum, n?.types]);
    if (!record || now === written) return;
    written = now;
    const g = paper.getContext('2d'),
      u = PPU,
      { width, height } = paper;
    g.clearRect(0, 0, width, height);
    paperTex.needsUpdate = true;
    if (!n) return;
    const print = (text, x, y, size, color, wide) => {
      g.fillStyle = color;
      do g.font = `800 ${size}px ${FONT}`;
      while ((g.measureText(text)?.width ?? 0) > wide && (size *= 0.94) > 10);
      g.fillText(text, x, y);
    };
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let mid = width / 2,
      wide = width - u;
    if (n.whole) {
      const R = 1.08 * u,
        x = 1.75 * u,
        y = height - 0.17 * u;
      let from = Math.PI;
      n.whole.forEach((d, i) => {
        const to = from + (d * Math.PI) / 180,
          half = (from + to) / 2,
          thin = d < 24;
        g.beginPath();
        g.moveTo(x, y);
        g.arc(x, y, R, from, to);
        g.closePath();
        g.globalAlpha = 0.32;
        g.fillStyle = '#' + TINT[n.types[i]].toString(16).padStart(6, '0');
        g.fill();
        g.globalAlpha = 1;
        g.strokeStyle = '#ffffff';
        g.lineWidth = 0.045 * u;
        g.stroke();
        print(d + '°', x + Math.cos(half) * R * (thin ? 0.84 : 0.64), y + Math.sin(half) * R * (thin ? 0.84 : 0.64), (thin ? 0.17 : 0.26) * u, TEXT[n.types[i]], R);
        from = to;
      });
      g.fillStyle = '#3a3d42';
      g.fillRect(x - 1.24 * u, y, 2.48 * u, 0.07 * u);
      mid = 6.25 * u;
      wide = 6.1 * u;
    }
    print(n.text, mid, height * (sum ? 0.36 : 0.52), (sum ? 0.56 : 0.76) * u, '#3a3d42', wide);
    if (sum) print(sum, mid, height * 0.74, 0.42 * u, '#5a5d63', wide);
  }
  function describe() {
    const many = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`,
      n = scene.note;
    if (empty()) return 'An empty card.';
    let out = [S().rods.length && many(S().rods.length, 'rod'), S().pts.length && many(S().pts.length, 'point'), scene.plan.shapes.length && many(scene.plan.shapes.length, 'closed shape')].filter(Boolean).join(', ') + '.';
    if (record && n) out += ` ${n.text}${n.whole ? `, ${n.whole.join(', ')} degrees` : n.degrees !== undefined ? `, ${n.degrees} degrees` : ''}.`;
    return out;
  }
  let liveTimer = 0;
  function changed() {
    draw();
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => ($('live').textContent = describe()), 400);
  }

  // ── THE INVITATION ── on an empty card one dot breathes, and a pale rod slips out of it to another dot and
  // back. That is the whole instruction set. The first time it starts near the top left, after that anywhere (Will, Apr 17).
  const PLAY = 2600,
    REST = 1700,
    PLAYS = 16;
  let invite = null,
    invited = 0;
  function askAgain() {
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    let from = at('2_4'),
      to = at('5_5');
    if (invited++ && !calm) {
      from = pick(GRID[face].filter((d) => d.x > 0.6 && d.x < W - 0.6 && d.y > 0.6 && d.y < H - 0.6));
      to = pick(GRID[face].filter((d) => dist(from, d) > 2.4 && dist(from, d) < 3.7));
    }
    touched = false;
    invite = { from, to, t0: null, k: calm ? 1 : 0, bead: calm ? 1 : 0, fade: 1, plays: 0 };
  }
  const inviting = () => !!invite && !touched && !hold && !ready && !cursor && empty();
  function drawInvite() {
    if (!inviting()) return;
    const { from, to, k, bead, fade } = invite;
    if (bead > 0.02) {
      put(G.ball, beadMat, from.x, from.y, BEAD_R * 0.62, BEAD_R * bead, BEAD_R * bead, BEAD_R * bead);
      put(G.ring, flat(BLUE, 0.6), from.x, from.y, 0.03, 0.2 + 0.18 * bead, 0.2 + 0.18 * bead, 1);
    }
    if (k < 0.02 || fade < 0.02) return;
    const p = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
    askMat.opacity = 0.32 * fade;
    stick(from, p, askMat);
    put(G.disc, flat(BLUE, 0.22), p.x, p.y, 0.21, 0.34 * fade, 0.34 * fade, 1);
  }
  function stepInvite(now) {
    if (calm || !inviting() || invite.plays >= PLAYS) return false;
    invite.t0 ??= now + 500;
    const t = now - invite.t0;
    if (t > PLAY + REST) (invite.t0 = now), invite.plays++;
    if (t < 0 || t > PLAY + 100) return false;
    const part = (a, b) => {
      const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
      return x * x * (3 - 2 * x);
    };
    invite.bead = part(0, 450) - part(2250, PLAY);
    invite.k = part(500, 1500);
    invite.fade = 1 - part(1950, 2400);
    draw();
    return true;
  }

  // ── CHANGING THE WORK ──
  let breath = null; // when the arrows started breathing
  function take(i, why, end) {
    hand = i;
    just = i < 0 ? null : { rod: i, why, at: end };
    breath = null;
  }
  function join(a, b) {
    const s = S(),
      had = s.rods.findIndex((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a));
    if (had >= 0) return had;
    keep();
    s.pts = s.pts.filter((k) => k !== a && k !== b);
    return s.rods.push({ a, b, ea: false, eb: false }) - 1;
  }
  // Move points. Rods that now share both dots become one; a rod with both ends on one dot is gone.
  function shift(moves, i) {
    keep();
    const s = S(),
      mine = s.rods[i],
      out = [];
    let where = -1;
    for (const r of s.rods) for (const e of ['a', 'b']) r[e] = moves[r[e]] ?? r[e];
    for (const r of s.rods) {
      if (r.a === r.b) continue;
      let n = out.findIndex((o) => (o.a === r.a && o.b === r.b) || (o.a === r.b && o.b === r.a));
      if (n < 0) n = out.push(r) - 1;
      else {
        const [x, y] = out[n].a === r.a ? ['ea', 'eb'] : ['eb', 'ea'];
        out[n].ea ||= r[x];
        out[n].eb ||= r[y];
      }
      if (r === mine) where = n;
    }
    s.rods = out;
    const used = new Set(out.flatMap((r) => [r.a, r.b]));
    s.pts = s.pts.filter((k) => !used.has(k));
    return where;
  }
  function takeOff(i) {
    keep();
    S().rods.splice(i, 1);
    take(-1);
    buzz([4, 20, 4]);
  }
  function runOn(i, e, out, from = out ? 0 : 1) {
    const r = S().rods[i];
    keep();
    r['e' + e] = out;
    if (!calm) run.set(runKey(r, e), from);
    take(i, 'kind');
    buzz(out ? 10 : 6);
  }
  function tapDot(k) {
    const s = S();
    if (ready === k) {
      // tapped twice: a lone point lifts off again
      if (s.pts.includes(k)) keep(), (s.pts = s.pts.filter((p) => p !== k));
      ready = null;
      return buzz(3);
    }
    if (ready) {
      if (s.rods.length >= MAX_RODS) return no();
      const i = join(ready, k);
      take(i, 'made', s.rods[i].a === k ? 'b' : 'a');
      ready = null;
      return buzz(8);
    }
    if (!usedDots().has(k)) keep(), s.pts.push(k);
    take(-1); // whatever was in hand is put down
    ready = k;
    buzz(4);
  }
  // the card gives a small shake for a move it can't make
  let shake = null;
  function no() {
    buzz([4, 30, 4]);
    if (!calm) shake = performance.now();
    requestRender();
  }

  // ── POINTER ──
  const ptr = pointer(ctx);
  const spot = (e) => ptr.onZ(e.clientX, e.clientY, 0);
  const onCard = (p, m = 0) => !!p && p.x > -RIM - m && p.x < W + RIM + m && p.y > -RIM - m && p.y < H + RIM + m;
  const nearest = (p, within = Infinity) => {
    let best = null;
    for (const d of GRID[face]) if (dist(d, p) < within) (within = dist(d, p)), (best = d);
    return best;
  };
  // What is under the finger. Points first, then the arrows, then dots, then rods; a dot always wins over the
  // rod lying across it, so a new rod can start anywhere. Slack is a fingertip's worth, whatever the zoom.
  function find(p) {
    const px = 15 * (ctx.unitsPerPixel?.(new V3(p.x, p.y, 0)) ?? 0.01),
      slack = (least, most) => Math.min(most, Math.max(least, px));
    const d = nearest(p),
      l = dist(d, p);
    if (l < slack(0.32, 0.42) && usedDots().has(d.k)) return { type: 'dot', k: d.k };
    const e = [...heads(scene.rods), ...waiting(scene.rods)].sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (e && dist(e, p) < slack(0.32, 0.42)) return { type: 'ext', rod: e.rod, end: e.end };
    if (l < 0.3) return { type: 'dot', k: d.k };
    let best = null,
      near = slack(0.24, 0.34);
    for (const r of scene.rods) {
      const t = Math.max(0, Math.min(dist(r.p, r.q), (p.x - r.p.x) * r.u.x + (p.y - r.p.y) * r.u.y)),
        o = dist(p, { x: r.p.x + r.u.x * t, y: r.p.y + r.u.y * t });
      if (o < near) (near = o), (best = { type: 'rod', rod: r.i, f: ((p.x - r.a.x) * r.u.x + (p.y - r.a.y) * r.u.y) / r.len });
    }
    return best ?? (l < 0.72 ? { type: 'dot', k: d.k } : null);
  }
  // a pulled end follows the finger and leans into a dot when it is close
  function follow(p) {
    hold.off = !onCard(p, 0.2);
    const d = nearest(p),
      land = hold.off || d.k === hold.far ? null : d.k,
      stuck = land && dist(d, p) < 0.34;
    if (stuck && land !== hold.stuck) buzz(2);
    hold.stuck = stuck ? land : null;
    hold.land = land;
    hold.at = stuck ? { x: d.x, y: d.y } : { x: p.x, y: p.y };
  }
  // the whole rod moves by whole steps, so it stays parallel to where it was
  function slideTo(p) {
    const a = at(hold.ka),
      b = at(hold.kb),
      d = { x: p.x - hold.from.x, y: p.y - hold.from.y };
    hold.off = !onCard(p, 0.2);
    let best = null,
      least = Infinity;
    for (const q of GRID[face]) {
      const v = { x: q.x - a.x, y: q.y - a.y },
        far = dist(v, d),
        z = far < least && nearest({ x: b.x + v.x, y: b.y + v.y }, 0.01);
      if (z) (least = far), (best = { d: v, a: q.k, b: z.k });
    }
    if (!hold.off && best.a !== (hold.to?.a ?? hold.ka)) buzz(2);
    hold.to = best;
    hold.d = hold.off ? d : best.d;
  }
  // right angles and closed shapes click as they come
  let clicks = 0;
  const count = () => scene.angles.filter((w) => w.type === 'right').length + scene.plan.shapes.length;
  gestures(ctx, {
    grab: (e) => {
      const p = !turning && spot(e);
      return p && onCard(p) ? { p, hit: find(p) } : null;
    },
    hover: (e) => !turning && onCard(spot(e)),
    start: (g, e) => {
      const h = g.hit,
        p = spot(e) ?? g.p;
      if (!h) return false;
      touched = true;
      cursor = ready = null;
      if (h.type === 'dot') {
        if (S().rods.length >= MAX_RODS) return (g.hit = null), no(), false;
        take(-1);
        hold = { type: 'draw', key: h.k, far: h.k, at: null, land: null };
      } else if (h.type === 'ext') {
        take(h.rod, 'kind');
        hold = { type: 'ext', rod: h.rod, end: h.end, len: 0, was: S().rods[h.rod]['e' + h.end] };
      } else {
        const r = S().rods[h.rod];
        take(h.rod, 'made');
        if (h.f > 0.32 && h.f < 0.68) hold = { type: 'slide', rod: h.rod, ka: r.a, kb: r.b, from: p, d: { x: 0, y: 0 }, to: null };
        else {
          const [end, other] = h.f <= 0.32 ? ['a', 'b'] : ['b', 'a'],
            P = at(r[end]),
            beyond = h.f < 0 || h.f > 1; // held where it has run on, the rod just points at the finger
          hold = { type: 'swing', rod: h.rod, end, key: r[end], far: r[other], grip: beyond ? { x: 0, y: 0 } : { x: P.x - p.x, y: P.y - p.y }, at: { x: P.x, y: P.y }, land: null };
        }
      }
      clicks = count();
    },
    move: (g, e) => {
      const p = spot(e);
      if (!hold || !p) return;
      if (hold.type === 'draw') follow(p);
      else if (hold.type === 'swing') follow({ x: p.x + hold.grip.x, y: p.y + hold.grip.y });
      else if (hold.type === 'slide') slideTo(p);
      else {
        const r = scene.rods.find((x) => x.i === hold.rod),
          s = hold.end === 'a' ? -1 : 1;
        hold.len = Math.max(0.05, ((p.x - r[hold.end].x) * r.u.x + (p.y - r[hold.end].y) * r.u.y) * s);
      }
      draw();
      const c = count();
      if (c > clicks) buzz(8);
      clicks = c;
    },
    drop: (g, e, cancelled) => {
      const h = hold;
      hold = null;
      if (h && !cancelled) {
        if (h.off && h.rod !== undefined) takeOff(h.rod); // pulled off the card, it's gone
        else if (h.type === 'draw' && h.land) {
          const i = join(h.key, h.land);
          take(i, 'made', S().rods[i].a === h.key ? 'a' : 'b');
          buzz(8);
        } else if (h.type === 'swing' && h.land && h.land !== h.key) take(shift({ [h.key]: h.land }, h.rod), 'made', h.end === 'a' ? 'b' : 'a');
        else if (h.type === 'slide' && h.to && h.to.a !== h.ka) take(shift({ [h.ka]: h.to.a, [h.kb]: h.to.b }, h.rod), 'made');
        else if (h.type === 'ext') {
          // pulled out it runs all the way to the edge; pushed back in it is a segment again
          const far = scene.rods.find((x) => x.i === h.rod).far[h.end],
            out = h.len > (h.was ? Math.min(far * 0.72, far - 0.3) : Math.min(0.75, far * 0.8));
          if (out !== h.was) runOn(h.rod, h.end, out, Math.min(1, h.len / far));
        }
      }
      changed();
    },
    tap: (g) => {
      const h = g.hit;
      if (!h || turning) return;
      touched = true;
      cursor = null;
      if (h.type === 'dot') tapDot(h.k);
      else {
        ready = null;
        if (h.type === 'ext') runOn(h.rod, h.end, !S().rods[h.rod]['e' + h.end]);
        else take(h.rod, 'kind'), buzz(4);
      }
      changed();
    },
  });

  // ── BUTTONS ──
  function fresh() {
    take(-1);
    ready = cursor = null;
    if (empty()) askAgain();
    changed();
  }
  function show(f) {
    face = f;
    for (const k of FACES) dotG[k].visible = k === f;
    run.clear();
    const b = $('turnBtn'),
      label = `Turn the card over to ${f === 'square' ? 'triangle' : 'square'} dots`;
    b.innerHTML = OTHER[f];
    b.setAttribute('aria-label', label);
    b.setAttribute('title', label);
    fresh();
  }
  $('turnBtn').onclick = () => {
    if (hold || turning) return;
    const to = face === 'square' ? 'triangle' : 'square';
    buzz(8);
    if (calm) return show(to);
    turning = { t0: null, to, over: false };
    requestRender();
  };
  $('recordBtn').onclick = () => {
    record = !record;
    changed();
    ctx.syncBounds?.(bounds());
  };
  $('undoBtn').onclick = () => {
    if (hold || turning || !past[face].length) return;
    work[face] = JSON.parse(past[face].pop());
    run.clear();
    buzz(5);
    fresh();
  };
  $('clearBtn').onclick = () => {
    if (hold || turning || empty()) return;
    keep(); // so undo brings it all back
    work[face] = blank();
    buzz(6);
    fresh();
  };

  // ── KEYS ── arrows walk the dots and Enter taps one; [ and ] run the rod's ends on or back; T turns the card
  on('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key?.toLowerCase() === 'z') return e.preventDefault?.(), $('undoBtn').onclick();
    if (e.ctrlKey || e.metaKey || e.altKey || hold || turning) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key],
      i = e.key === '[' ? 'a' : e.key === ']' ? 'b' : null;
    if (way) {
      const c = at(cursor ?? ready ?? invite?.from.k ?? '0_0'),
        lean = way[1] && face === 'triangle' ? (c.r % 2 ? -0.1 : 0.1) : 0;
      touched = true;
      cursor = cursor || ready ? nearest({ x: c.x + way[0] + lean, y: c.y + way[1] * (face === 'square' ? 1 : TRI_V) }).k : c.k;
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor) tapDot(cursor);
    else if ((e.key === 'Delete' || e.key === 'Backspace') && S().rods[hand]) takeOff(hand);
    else if (i && S().rods[hand]) runOn(hand, i, !S().rods[hand]['e' + i]);
    else if (e.key?.toLowerCase() === 't') return $('turnBtn').onclick();
    else return;
    e.preventDefault?.();
    changed();
  });

  // ── MOTION ──
  const TURN_MS = 620;
  function tick(now) {
    let busy = false;
    if (turning) {
      turning.t0 ??= now;
      const t = Math.min(1, (now - turning.t0) / TURN_MS),
        e = t * t * (3 - 2 * t);
      if (e >= 0.5 && !turning.over) (turning.over = true), show(turning.to);
      // over its long edge, lifted just clear of the floor; past half way the new face comes round
      plateG.rotation.x = (turning.over ? e - 1 : e) * Math.PI;
      plateG.position.z = Math.sin(e * Math.PI) * HALF;
      if (t >= 1) {
        turning = null;
        plateG.rotation.x = plateG.position.z = 0;
      }
      busy = true;
    }
    if (shake !== null) {
      const t = (now - shake) / 320;
      plateG.position.x = CX + (t < 1 ? Math.sin(t * 6 * Math.PI) * 0.09 * (1 - t) : 0);
      if (t >= 1) shake = null;
      busy = true;
    }
    if (run.size) {
      for (const [k, v] of run) {
        const [a, b, e] = k.split(':'),
          r = S().rods.find((x) => x.a === a && x.b === b),
          to = r?.['e' + e] ? 1 : 0,
          next = v + (to - v) * 0.26;
        if (!r || Math.abs(to - next) < 0.012) run.delete(k);
        else run.set(k, next);
      }
      draw();
      busy = true;
    }
    // the waiting arrows breathe three times, then hold still
    if (!calm && !hold && !turning && !busy && waiting(scene.rods).length) {
      breath ??= now;
      const t = (now - breath) / 900,
        next = t < 3 ? Math.round((0.5 + 0.5 * Math.cos(t * TAU)) * 8) / 8 : 1;
      if (next !== glow) (glow = next), draw();
      busy = t < 3;
    }
    return stepInvite(now) || busy;
  }

  const bounds = () => new THREE.Box3(new V3(-RIM, -RIM, -0.16), new V3(W + RIM, H + RIM + (record ? 0.08 + LEDGE : 0), 0.32));
  askAgain();
  changed();
  document.fonts?.load?.(`800 40px ${FONT}`).then(() => ((written = null), draw()), () => {});

  return {
    bounds,
    focusElevation: 1.2,
    // the front-left dot
    zero: () => new V3(0, 0, 0),
    directTap: (x, y) => onCard(ptr.onZ(x, y, 0)),
    tick,
    save: () => ({
      face,
      record,
      hand,
      ready,
      points: [...usedDots()],
      rods: S().rods.map((r) => [r.a, r.b, kindOf(r)]),
      angles: scene.angles.map((w) => ({ at: [w.x, w.y], degrees: w.show, type: w.type, bare: !!w.bare })),
      shapes: scene.plan.shapes.map((s) => nameShape(s.corners)),
      parallel: families(scene.rods).map((f) => f.length),
      note: scene.note,
      inviting: inviting(),
      other: work[face === 'square' ? 'triangle' : 'square'].rods.length,
    }),
    targets: () => {
      const t = {};
      for (const d of GRID[face]) t['d' + d.k] = new V3(d.x, d.y, 0);
      for (const e of waiting(scene.rods)) t[`arrow${e.rod}${e.end}`] = new V3(e.x, e.y, 0);
      for (const e of heads(scene.rods)) t[`tip${e.rod}${e.end}`] = new V3(e.x, e.y, 0);
      for (const r of scene.rods) for (const [n, f] of [['a', 0.2], ['m', 0.5], ['b', 0.8]]) t[`rod${r.i}${n}`] = new V3(r.a.x + (r.b.x - r.a.x) * f, r.a.y + (r.b.y - r.a.y) * f, 0);
      t.off = new V3(W + RIM + 1, H / 2, 0);
      return t;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
