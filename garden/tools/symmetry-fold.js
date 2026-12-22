// Native Garden rebuild of apps/symmetry-fold/index.html. A floor tool: catalog row ['symmetry-fold', 'Symmetry Fold', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (4.G.3, 8.G.1): a line of symmetry is a fold that lands a figure on itself. A square
// sheet of paper (60 cm) lies on a drafting board with a crease through its middle. Draw on it in pencil,
// or take a shape from the wells in front: it is drawn across the middle of the crease. Lift a metal tab
// and that half really folds over the crease, through upright, until it lies on the other half; the
// paper is thin enough to see its marks through. Turn the crease by the beads at its ends, 15° at a time.
// While folded, pencil on the folded half goes on its back, so unfolding shows the mirror image. The hand
// slides shapes; one let go near the middle settles there.
import * as THREE from 'three';
import { V3, buzz, refuse, phys, porcelain, aluminium, mesh, box, pointer, gestures, tweens, reduced, RECORD_CSS, CLEAR, button, glyph } from '../kit.js';

export const L = 6; // the sheet's side, in Garden units
const H3 = Math.sqrt(3) / 2;
// in sheet units (the sheet is 1 across), centred on their corners' average; y away from the viewer
export const SHAPES = [
  { name: 'square', pts: [[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]] },
  { name: 'rectangle', pts: [[-0.27, -0.15], [0.27, -0.15], [0.27, 0.15], [-0.27, 0.15]] },
  { name: 'equilateral triangle', pts: [[-0.23, -(0.46 * H3) / 3], [0.23, -(0.46 * H3) / 3], [0, (0.46 * H3 * 2) / 3]] },
  { name: 'right triangle', pts: [[0, 0], [0.44, 0], [0, 0.28]] },
  { name: 'parallelogram', pts: [[-0.27, -0.13], [0.13, -0.13], [0.27, 0.13], [-0.13, 0.13]] },
  { name: 'kite', pts: [[0, 0.28], [0.17, 0.08], [0, -0.26], [-0.17, 0.08]] },
].map((s) => {
  const n = s.pts.length,
    cx = s.pts.reduce((a, p) => a + p[0], 0) / n,
    cy = s.pts.reduce((a, p) => a + p[1], 0) / n;
  return { name: s.name, local: s.pts.map((p) => ({ x: p[0] - cx, y: p[1] - cy })) };
});
// geometry of the crease, in sheet units from the sheet's middle
export const creaseDir = (deg) => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });
export const across = (deg, p) => { const d = creaseDir(deg); return -d.y * p.x + d.x * p.y; };
export const mirror = (deg, p) => { const d = creaseDir(deg), n = { x: -d.y, y: d.x }, k = 2 * across(deg, p); return { x: p.x - k * n.x, y: p.y - k * n.y }; };
// the sheet cut along the crease: the part on one side
export function half(deg, sign) {
  const c = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map((p) => ({ x: p[0], y: p[1] }));
  const out = [];
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4], da = sign * across(deg, a), db = sign * across(deg, b);
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) { const t = da / (da - db); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
  }
  return out;
}
const inSheet = (p) => Math.abs(p.x) <= 0.5 && Math.abs(p.y) <= 0.5;
const WELLS = { y: -L / 2 - 1.3, gap: 1.25 };

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const PENCIL = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 13.5l1-3.5 7.5-7.5 2.5 2.5-7.5 7.5z"/><path d="M9.5 4l2.5 2.5"/></svg>';
  const HAND = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 14c-2-2-3-4-2.4-4.8.5-.6 1.4 0 2 .8V3.5a1 1 0 0 1 2 0V8V2.5a1 1 0 0 1 2 0V8V3.2a1 1 0 0 1 2 0V8.5V5a1 1 0 0 1 2 0v5c0 2.5-1.5 4-4 4z"/></svg>';
  const GRID = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="4" cy="4" r=".8"/><circle cx="8" cy="4" r=".8"/><circle cx="12" cy="4" r=".8"/><circle cx="4" cy="8" r=".8"/><circle cx="8" cy="8" r=".8"/><circle cx="12" cy="8" r=".8"/><circle cx="4" cy="12" r=".8"/><circle cx="8" cy="12" r=".8"/><circle cx="12" cy="12" r=".8"/></svg>';
  const ui = ctx.controls(
    `<div class="strip"><div class="tools" role="group" aria-label="Tools">
${button('pencilBtn', 'Pencil', PENCIL, true)}
${button('handBtn', 'Hand: move shapes', HAND, false)}
${button('gridBtn', 'Dot grid', GRID, false)}
${button('foldBtn', 'Fold the sheet', glyph('⟲'))}
${button('clearBtn', 'A new sheet', CLEAR)}
</div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let angle = 90, // the crease, in degrees from across: 90 runs straight away from the viewer
    side = 1, // which half folds: +1 or −1 across the crease
    s = 1, // the folding half: 1 flat, 0 standing up, −1 folded over
    tool = 'pencil',
    gridOn = false;
  const strokes = [], // [{ pts: [{x, y}] }] in sheet units
    shapes = []; // [{ id, type, x, y }]
  let nextShape = 1;
  const folded = () => s < 0;

  // ── THE BOARD AND THE WELLS ──
  const board = mesh(box(L + 0.9, L + 0.9, 0.16, 0.08), phys(0xaab1bb, { metalness: 0.3, roughness: 0.5 }), false);
  board.position.z = -0.1;
  board.receiveShadow = true;
  group.add(board);
  const shelf = mesh(box(6 * WELLS.gap + 0.4, 1.5, 0.14, 0.07), phys(0xdcdfe4, { metalness: 0.35, roughness: 0.45 }), false);
  shelf.position.set(0, WELLS.y, -0.09);
  group.add(shelf);
  const INK = '#2B4C8C',
    LEAD = '#3A3D42';
  const wells = SHAPES.map((sh, k) => {
    const tile = mesh(box(1.05, 1.05, 0.1, 0.06), porcelain());
    tile.position.set((k - 2.5) * WELLS.gap, WELLS.y, 0.02);
    const s2 = new THREE.Shape(sh.local.map((v) => new THREE.Vector2(v.x * 1.7, v.y * 1.7)));
    const ink = new THREE.Mesh(new THREE.ShapeGeometry(s2), new THREE.MeshStandardMaterial({ color: INK, transparent: true, opacity: 0.85, roughness: 0.6 }));
    ink.position.z = 0.051;
    tile.add(ink);
    tile.userData.pick = { well: k };
    group.add(tile);
    return tile;
  });

  // ── THE SHEET ── one canvas of marks, seen on the front of both halves and faintly through their backs
  const RES = 1024;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = RES; return c; };
  const front = mk(),
    back = mk();
  const texFront = new THREE.CanvasTexture(front),
    texBack = new THREE.CanvasTexture(back);
  for (const t of [texFront, texBack]) (t.colorSpace = THREE.SRGBColorSpace), (t.anisotropy = ctx.MAX_ANISO ?? 4);
  const paperFront = new THREE.MeshStandardMaterial({ map: texFront, roughness: 0.92, side: THREE.FrontSide });
  const paperBack = new THREE.MeshStandardMaterial({ map: texBack, roughness: 0.92, side: THREE.BackSide });
  const toCanvas = (p) => [(p.x + 0.5) * RES, (0.5 - p.y) * RES];
  function paint(c, faint) {
    const g = c.getContext('2d');
    g.globalAlpha = 1;
    g.fillStyle = faint ? '#EEEDE8' : '#FBFAF6';
    g.fillRect(0, 0, RES, RES);
    g.globalAlpha = faint ? 0.38 : 1;
    if (gridOn) {
      g.fillStyle = 'rgba(60,70,90,0.45)';
      for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) { g.beginPath(); g.arc((i * RES) / 20, (j * RES) / 20, 3.4, 0, 7); g.fill(); }
    }
    g.lineJoin = g.lineCap = 'round';
    for (const sh of shapes) {
      g.beginPath();
      SHAPES[sh.type].local.forEach((v, i) => { const [x, y] = toCanvas({ x: sh.x + v.x, y: sh.y + v.y }); i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.closePath();
      g.fillStyle = 'rgba(43,76,140,0.07)';
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 7;
      g.stroke();
    }
    g.strokeStyle = g.fillStyle = LEAD;
    g.lineWidth = 7;
    for (const st of strokes) {
      if (st.pts.length === 1) { const [x, y] = toCanvas(st.pts[0]); g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); continue; }
      g.beginPath();
      st.pts.forEach((p, i) => { const [x, y] = toCanvas(p); i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke();
    }
  }
  function repaint() {
    paint(front, false);
    paint(back, true);
    texFront.needsUpdate = texBack.needsUpdate = true;
  }
  // the two halves: the one that stays, and the one on a hinge along the crease
  const stay = new THREE.Group(),
    hinge = new THREE.Group();
  group.add(stay, hinge);
  function halfMesh(sign, z) {
    const pts = half(angle, sign).map((p) => new THREE.Vector2(p.x * L, p.y * L));
    const geo = new THREE.ShapeGeometry(new THREE.Shape(pts));
    const pos = geo.attributes.position,
      uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / L + 0.5, pos.getY(i) / L + 0.5);
    const g = new THREE.Group();
    const f = new THREE.Mesh(geo, paperFront),
      b = new THREE.Mesh(geo, paperBack);
    f.receiveShadow = true;
    f.castShadow = b.castShadow = true;
    g.add(f, b);
    g.position.z = z;
    return g;
  }
  const crease = new THREE.Group();
  group.add(crease);
  const beads = [1, -1].map((k) => {
    const b = mesh(new THREE.SphereGeometry(0.2, 24, 16), phys(0xdcdde0, { metalness: 0.85, roughness: 0.26 }));
    b.add(new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), new THREE.MeshBasicMaterial({ visible: false })));
    b.userData.pick = { bead: k };
    group.add(b);
    return b;
  });
  const tabGeo = box(1.1, 0.34, 0.06, 0.05);
  const tabs = [1, -1].map((k) => {
    const t = mesh(tabGeo, aluminium());
    t.add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.5), new THREE.MeshBasicMaterial({ visible: false })));
    t.userData.pick = { tab: k };
    return t;
  });
  function build() {
    for (const g of [stay, hinge]) {
      g.children.forEach((c) => c.children.forEach((m) => m.geometry.dispose()));
      g.clear();
    }
    stay.add(halfMesh(-side, 0.002));
    // the folding half sits a hair low while flat, so once turned over it lies a hair above the other
    hinge.add(halfMesh(side, -0.004));
    crease.clear();
    const d = creaseDir(angle),
      t = 0.5 / Math.max(Math.abs(d.x), Math.abs(d.y));
    const a = new V3(d.x * t * L, d.y * t * L, 0.006),
      b = new V3(-d.x * t * L, -d.y * t * L, 0.006);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(a.distanceTo(b), 0.025), new THREE.MeshBasicMaterial({ color: 0x8a7f72, transparent: true, opacity: 0.5 }));
    line.position.copy(a).add(b).multiplyScalar(0.5);
    line.rotation.z = Math.atan2(d.y, d.x);
    crease.add(line);
    beads.forEach((bd, i) => {
      const k = i ? -1 : 1;
      bd.position.set(d.x * k * (t * L + 0.4), d.y * k * (t * L + 0.4), 0.22);
    });
    // the tabs ride on their halves' outer edges; the folding half's tab goes over with it
    const n = { x: -d.y, y: d.x },
      reach = 0.5 / Math.max(Math.abs(n.x), Math.abs(n.y));
    tabs.forEach((tb, i) => {
      const k = i ? -1 : 1;
      tb.removeFromParent();
      (k === side ? hinge : stay).add(tb);
      tb.position.set(n.x * k * (reach * L + 0.12), n.y * k * (reach * L + 0.12), 0.03 * (k === side ? -1 : 1));
      tb.rotation.z = Math.atan2(n.y, n.x) + Math.PI / 2;
    });
    pose();
  }
  // the hinge turns about the crease: θ runs from 0 (flat) through a quarter turn (upright) to a half turn
  function pose() {
    const d = creaseDir(angle),
      th = ((1 - s) * Math.PI) / 2;
    hinge.quaternion.setFromAxisAngle(new V3(d.x, d.y, 0), side * th);
    beads.forEach((b) => (b.visible = s === 1));
    tabs[side === 1 ? 1 : 0].visible = s === 1; // the staying half's tab shows only while flat
    requestRender();
  }
  const tw = tweens();
  let foldAnim = null;
  function foldTo(target, k = side) {
    if (s === 1 && k !== side) (side = k), build();
    foldAnim = { from: s, to: target, t0: performance.now(), ms: reduced() ? 0 : 520 };
    if (!foldAnim.ms) (s = target), (foldAnim = null), pose(), settled();
  }
  function settled() {
    buzz(s < 0 ? 12 : 6);
    $('foldBtn').setAttribute('aria-pressed', String(folded()));
    $('foldBtn').setAttribute('aria-label', folded() ? 'Unfold the sheet' : 'Fold the sheet');
    announce();
  }
  function announce() {
    live.textContent = folded() ? `Folded along the crease at ${angle % 180} degrees.` : `Unfolded. Crease at ${angle % 180} degrees.`;
  }
  const setTool = (k) => {
    tool = k;
    $('pencilBtn').setAttribute('aria-pressed', String(k === 'pencil'));
    $('handBtn').setAttribute('aria-pressed', String(k === 'hand'));
    buzz(4);
  };
  $('pencilBtn').onclick = () => setTool('pencil');
  $('handBtn').onclick = () => setTool('hand');
  $('gridBtn').onclick = () => {
    gridOn = !gridOn;
    $('gridBtn').setAttribute('aria-pressed', String(gridOn));
    repaint();
    requestRender();
  };
  $('foldBtn').onclick = () => foldTo(s > 0 ? -1 : 1);
  $('clearBtn').onclick = () => {
    strokes.length = 0;
    shapes.length = 0;
    repaint();
    if (s !== 1) foldTo(1);
    buzz(8);
    live.textContent = 'A new sheet.';
    requestRender();
  };
  function addShape(k) {
    if (s !== 1) return refuse(ctx, hinge); // the folded half is in the way
    // a new shape is drawn across the middle of the crease
    shapes.push({ id: nextShape++, type: k, x: 0, y: 0 });
    repaint();
    buzz(6);
    live.textContent = `${SHAPES[k].name[0].toUpperCase() + SHAPES[k].name.slice(1)} on the sheet, across the crease.`;
    requestRender();
  }

  // ── POINTER ──
  const ptr = pointer(ctx);
  const sheetAt = (x, y) => { const p = ptr.onZ(x, y, 0); return p && { x: p.x / L, y: p.y / L }; };
  function inPoly(p, vs) {
    let inside = false;
    for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
      const a = vs[i], b = vs[j];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }
  const shapeAt = (p) => [...shapes].reverse().find((sh) => inPoly(p, SHAPES[sh.type].local.map((v) => ({ x: sh.x + v.x, y: sh.y + v.y }))));
  function grabAt(x, y) {
    const o = ptr.pick(x, y, [...beads.filter((b) => b.visible), ...tabs.filter((t) => t.visible), ...wells]);
    if (o) return { ...o.userData.pick };
    if (s !== 1 && s !== -1) return null;
    const p = sheetAt(x, y);
    if (!p) return null;
    if (tool === 'hand' && s === 1) { const sh = shapeAt(p); return sh ? { shape: sh, off: { x: sh.x - p.x, y: sh.y - p.y } } : null; }
    if (tool === 'pencil' && inSheet(p)) return { draw: true, p };
    return null;
  }
  gestures(ctx, {
    slop: 3,
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: (g) => {
      if (g.well != null) return false;
      if (g.draw) {
        // While folded, a mark made on the folded-over half is made on its back: it belongs to that half.
        let p = g.p;
        g.onTop = folded() && side * across(angle, p) < 0 && inSheet(mirror(angle, p));
        if (g.onTop) p = mirror(angle, p);
        g.st = { pts: [p] };
        strokes.push(g.st);
      }
      if (g.tab != null) {
        if (s === 1 && g.tab !== side) (side = g.tab), build();
        foldAnim = null;
      }
    },
    move: (g, e) => {
      const p = sheetAt(e.clientX, e.clientY);
      if (!p) return;
      if (g.draw) {
        let q = g.onTop ? mirror(angle, p) : p;
        q = { x: Math.max(-0.5, Math.min(0.5, q.x)), y: Math.max(-0.5, Math.min(0.5, q.y)) };
        const last = g.st.pts[g.st.pts.length - 1];
        if (Math.hypot(q.x - last.x, q.y - last.y) * L < 0.03) return;
        g.st.pts.push(q);
        repaint();
      } else if (g.bead != null) {
        // turn the crease in 15° steps; a line has no direction, so 0–165°
        let deg = (Math.atan2(p.y * g.bead, p.x * g.bead) * 180) / Math.PI;
        deg = (((Math.round(deg / 15) * 15) % 180) + 180) % 180;
        if (deg !== angle % 180) (angle = deg), buzz(3), build();
      } else if (g.tab != null) {
        // the tab follows the finger: its distance across the crease sets how far the half has turned
        const d = creaseDir(angle),
          n = { x: -d.y, y: d.x },
          reach = 0.5 / Math.max(Math.abs(n.x), Math.abs(n.y));
        s = Math.max(-1, Math.min(1, (side * across(angle, p)) / reach));
        pose();
      } else if (g.shape) {
        g.shape.x = Math.max(-0.45, Math.min(0.45, p.x + g.off.x));
        g.shape.y = Math.max(-0.45, Math.min(0.45, p.y + g.off.y));
        repaint();
      }
      requestRender();
    },
    drop: (g) => {
      if (g.tab != null) foldTo(s < 0 ? -1 : 1);
      else if (g.bead != null) announce();
      else if (g.shape) {
        // a shape let go near the crease's middle settles on it
        if (Math.hypot(g.shape.x, g.shape.y) < 0.05) (g.shape.x = 0), (g.shape.y = 0), buzz(8), repaint();
      } else if (g.draw) buzz(2);
      requestRender();
    },
    tap: (g) => {
      if (g.well != null) return addShape(g.well);
      if (g.tab != null) return foldTo(s > 0 ? -1 : 1, s === 1 ? g.tab : side);
      if (g.draw) {
        let p = g.p;
        if (folded() && side * across(angle, p) < 0 && inSheet(mirror(angle, p))) p = mirror(angle, p);
        strokes.push({ pts: [p] });
        repaint();
        requestRender();
      }
    },
  });
  // F folds or unfolds; [ and ] turn the crease; Ctrl+Z takes back the last pencil stroke; P and H pick the tool.
  on('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
      if (strokes.length) e.preventDefault?.(), strokes.pop(), repaint(), requestRender();
      return;
    }
    if (e.key === 'f' || e.key === 'F') return foldTo(s > 0 ? -1 : 1);
    if ((e.key === '[' || e.key === ']') && s === 1) {
      angle = (((angle + (e.key === '[' ? 15 : -15)) % 180) + 180) % 180;
      build();
      return announce();
    }
    if (e.key === 'p' || e.key === 'P') return setTool('pencil');
    if (e.key === 'h' || e.key === 'H') return setTool('hand');
    const k = '123456'.indexOf(e.key);
    if (k >= 0) addShape(k);
  });

  repaint();
  build();
  announce();

  return {
    bounds: () => new THREE.Box3(new V3(-L / 2 - 0.9, WELLS.y - 0.85, -0.18), new V3(L / 2 + 0.9, L / 2 + 0.9, L / 2 + 0.2)),
    focusElevation: 1.15,
    // the middle of the sheet, where the crease turns
    pivot: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    tick(now) {
      if (!foldAnim) return tw.tick(now);
      const t = foldAnim.ms ? Math.min(1, (now - foldAnim.t0) / foldAnim.ms) : 1,
        e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      s = foldAnim.from + (foldAnim.to - foldAnim.from) * e;
      if (t >= 1) (s = foldAnim.to), (foldAnim = null), pose(), settled();
      else pose();
      return true;
    },
    save: () => ({
      angle,
      side,
      s,
      folded: folded(),
      tool,
      grid: gridOn,
      strokes: strokes.map((st) => st.pts.map((p) => [+p.x.toFixed(4), +p.y.toFixed(4)])),
      shapes: shapes.map((sh) => ({ name: SHAPES[sh.type].name, x: +sh.x.toFixed(4), y: +sh.y.toFixed(4) })),
    }),
    targets: () => {
      const t = {};
      wells.forEach((w, k) => (t['well' + k] = w.position.clone().setZ(0.1)));
      beads.forEach((b, i) => (t[i ? 'beadB' : 'beadA'] = b.getWorldPosition(new V3()).applyMatrix4(group.matrixWorld.clone().invert())));
      tabs.forEach((tb, i) => (t[i ? 'tabMinus' : 'tabPlus'] = tb.getWorldPosition(new V3()).applyMatrix4(group.matrixWorld.clone().invert())));
      for (const [k, x, y] of [['mid', 0, 0], ['left', -0.3, 0.1], ['right', 0.3, 0.1], ['leftLow', -0.3, -0.2], ['rightHigh', 0.3, 0.3], ['nearMid', 0.03, 0.02], ['up', 0, 0.4], ['upRight', 0.4, 0.4]]) t[k] = new V3(x * L, y * L, 0);
      return t;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
