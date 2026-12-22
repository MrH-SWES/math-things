// Native Garden rebuild of apps/euclids-playground/index.html. An Upper Garden floor tool: catalog row ['euclids-playground', 'Euclid’s Playground', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (G-CO.12–13, and 7.G.2 before it): constructions with a straightedge and a compass.
// A drafting board lies on the floor, 1.4 m by 90 cm, with a faint base line across its middle. Four
// tools: the pin sets a point; the straightedge draws a segment from one point to another; the compass
// draws a circle about one point through another; the eraser takes away what it touches. Every new
// point snaps to a point already there, to where lines and circles cross, or onto the base line, so a
// construction is exact. The board marks what it finds: equal segments get matching red ticks, equal
// angles matching blue arcs (a right angle a small square), parallel segments matching gold arrows, and
// the compass circles and their crossings stay as faint guides. Each kind of mark can be turned off.
import * as THREE from 'three';
import { V3, buzz, phys, porcelain, steel, mesh, box, pointer, gestures, RECORD_CSS, CLEAR, button } from '../kit.js';

export const BOARD = { w: 14, d: 9 };
const PX = 200; // canvas pixels to a Garden unit
const SNAP = 0.35;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angDiff = (a, b) => {
  const d = Math.abs(a - b) % 180;
  return Math.min(d, 180 - d);
};

// where the compass circles and the segments cross one another
export function intersections(segments, guides) {
  const out = [];
  guides.forEach((c1, i) =>
    guides.slice(i + 1).forEach((c2) => {
      const d = dist(c1.p1, c2.p1),
        r1 = dist(c1.p1, c1.p2),
        r2 = dist(c2.p1, c2.p2);
      if (d > r1 + r2 || d < Math.abs(r1 - r2) || d === 0) return;
      const a = (r1 ** 2 - r2 ** 2 + d ** 2) / (2 * d),
        h = Math.sqrt(Math.max(0, r1 ** 2 - a ** 2)),
        x2 = c1.p1.x + (a * (c2.p1.x - c1.p1.x)) / d,
        y2 = c1.p1.y + (a * (c2.p1.y - c1.p1.y)) / d;
      out.push({ x: x2 + (h * (c2.p1.y - c1.p1.y)) / d, y: y2 - (h * (c2.p1.x - c1.p1.x)) / d }, { x: x2 - (h * (c2.p1.y - c1.p1.y)) / d, y: y2 + (h * (c2.p1.x - c1.p1.x)) / d });
    }),
  );
  segments.forEach((s1, i) => {
    segments.slice(i + 1).forEach((s2) => {
      const den = (s1.p1.x - s1.p2.x) * (s2.p1.y - s2.p2.y) - (s1.p1.y - s1.p2.y) * (s2.p1.x - s2.p2.x);
      if (Math.abs(den) < 1e-12) return;
      const t = ((s1.p1.x - s2.p1.x) * (s2.p1.y - s2.p2.y) - (s1.p1.y - s2.p1.y) * (s2.p1.x - s2.p2.x)) / den,
        u = -((s1.p1.x - s1.p2.x) * (s1.p1.y - s2.p1.y) - (s1.p1.y - s1.p2.y) * (s1.p1.x - s2.p1.x)) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) out.push({ x: s1.p1.x + t * (s1.p2.x - s1.p1.x), y: s1.p1.y + t * (s1.p2.y - s1.p1.y) });
    });
    guides.forEach((g) => {
      const r = dist(g.p1, g.p2),
        dx = s1.p2.x - s1.p1.x,
        dy = s1.p2.y - s1.p1.y,
        fx = s1.p1.x - g.p1.x,
        fy = s1.p1.y - g.p1.y;
      const a = dx * dx + dy * dy,
        b = 2 * (fx * dx + fy * dy),
        c = fx * fx + fy * fy - r * r;
      let d = b * b - 4 * a * c;
      if (d < 0) return;
      d = Math.sqrt(d);
      for (const t of [(-b - d) / (2 * a), (-b + d) / (2 * a)]) if (t >= 0 && t <= 1) out.push({ x: s1.p1.x + t * dx, y: s1.p1.y + t * dy });
    });
  });
  return out;
}
// segments of the same length, and segments of the same direction, in groups of two or more
export function groups(segments) {
  const len = [],
    slope = [];
  for (const s of segments) {
    const l = dist(s.p1, s.p2);
    if (l < 0.05) continue;
    let b = len.find((x) => Math.abs(x.key - l) < 0.02);
    if (!b) len.push((b = { key: l, items: [] }));
    b.items.push(s);
    let a = (Math.atan2(s.p2.y - s.p1.y, s.p2.x - s.p1.x) * 180) / Math.PI;
    a = ((a % 180) + 180) % 180;
    let sb = slope.find((x) => angDiff(x.key, a) < 1.5);
    if (!sb) slope.push((sb = { key: a, items: [] }));
    sb.items.push(s);
  }
  return { len: len.filter((b) => b.items.length > 1), slope: slope.filter((b) => b.items.length > 1) };
}

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const I = {
    point: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="2.6" fill="currentColor"/></svg>',
    segment: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 13.5 13.5 2.5"/><circle cx="2.5" cy="13.5" r="1.4"/><circle cx="13.5" cy="2.5" r="1.4"/></svg>',
    circle: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" stroke-dasharray="2 2"/><path d="M8 8h5.5"/></svg>',
    erase: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 13.5h8M3 10.5l6-6 4 4-5 5H6z"/></svg>',
    len: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h12M7 5.5v5M9 5.5v5"/></svg>',
    ang: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 13.5h11M2.5 13.5 11 4"/><path d="M8 13.5a5.5 5.5 0 0 0-1.5-3.8"/></svg>',
    par: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 5.5h12M2 10.5h12M7 3.5l2 2-2 2M7 8.5l2 2-2 2"/></svg>',
    inc: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="6" cy="8" r="4" stroke-dasharray="2 2"/><circle cx="10" cy="8" r="4" stroke-dasharray="2 2"/></svg>',
  };
  const NAMES = { point: 'Pin: set a point', segment: 'Straightedge: draw a segment', circle: 'Compass: draw a circle', erase: 'Eraser' };
  const MARKS = { len: 'Equal lengths', ang: 'Equal angles', par: 'Parallel lines', inc: 'Compass circles and crossings' };
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Tools">
${Object.keys(NAMES).map((k) => button('tool_' + k, NAMES[k], I[k], k === 'point')).join('\n')}
</div>
<div class="tools" role="group" aria-label="Marks">
${Object.keys(MARKS).map((k) => button('mark_' + k, MARKS[k], I[k], true)).join('\n')}
${button('clearBtn', 'Clear the board', CLEAR)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let tool = 'point',
    points = [],
    segments = [],
    guides = [],
    active = null,
    dragAt = null;
  const marks = { len: true, ang: true, par: true, inc: true };

  // ── THE BOARD ── paper on a porcelain board; the drawing is ink on the paper
  const base = mesh(box(BOARD.w + 0.5, BOARD.d + 0.5, 0.12, 0.12), porcelain(), false);
  base.position.z = -0.06;
  base.receiveShadow = true;
  group.add(base);
  const paper = document.createElement('canvas');
  paper.width = BOARD.w * PX;
  paper.height = BOARD.d * PX;
  const tex = new THREE.CanvasTexture(paper);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w, BOARD.d), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
  sheet.position.z = 0.004;
  sheet.receiveShadow = true;
  sheet.userData.pick = { board: true };
  group.add(sheet);
  const pinsG = new THREE.Group();
  group.add(pinsG);
  const pinHead = new THREE.SphereGeometry(0.1, 18, 12),
    pinMat = steel(),
    pinHot = phys(0x007aff, { roughness: 0.3, clearcoat: 1 });
  const toPx = (p) => ({ x: (p.x + BOARD.w / 2) * PX, y: (BOARD.d / 2 - p.y) * PX });
  const inBoard = (p) => Math.abs(p.x) <= BOARD.w / 2 - 0.1 && Math.abs(p.y) <= BOARD.d / 2 - 0.1;

  function ensurePoint(s) {
    let p = points.find((q) => dist(q, s) < 1e-3);
    if (p) return p;
    p = { x: s.x, y: s.y };
    points.push(p);
    // a point set on a segment splits it in two
    segments.forEach((sg, i) => {
      const d1 = dist(sg.p1, p),
        d2 = dist(sg.p2, p),
        dt = dist(sg.p1, sg.p2);
      if (Math.abs(d1 + d2 - dt) < 0.005 && d1 > 0.02 && d2 > 0.02) segments.splice(i, 1, { p1: sg.p1, p2: p }, { p1: p, p2: sg.p2 });
    });
    return p;
  }
  function findSnap(w) {
    let { x, y } = w;
    if (Math.abs(y) < SNAP * 0.8) y = 0; // onto the base line
    const near = [...points, ...intersections(segments, guides)].filter((q) => dist(q, { x, y }) < SNAP).sort((a, b) => dist(a, { x, y }) - dist(b, { x, y }))[0];
    return near ? { x: near.x, y: near.y } : { x, y };
  }
  function erase(w) {
    const pi = points.findIndex((p) => dist(p, w) < 0.22);
    if (pi > -1) {
      const p = points[pi];
      segments = segments.filter((s) => s.p1 !== p && s.p2 !== p);
      guides = guides.filter((g) => g.p1 !== p && g.p2 !== p);
      points.splice(pi, 1);
      return true;
    }
    const si = segments.findIndex((s) => Math.abs(dist(s.p1, w) + dist(s.p2, w) - dist(s.p1, s.p2)) < 0.03);
    if (si > -1) return segments.splice(si, 1), true;
    const gi = guides.findIndex((g) => Math.abs(dist(g.p1, w) - dist(g.p1, g.p2)) < 0.12);
    if (gi > -1) return guides.splice(gi, 1), true;
    return false;
  }
  function finish(end) {
    const final = ensurePoint(findSnap(end));
    if (final === active) return;
    if (tool === 'segment') {
      // a segment through points already on its way is drawn in pieces, point to point
      const on = points.filter((p) => p !== active && p !== final && Math.abs(dist(active, p) + dist(final, p) - dist(active, final)) < 0.005).sort((a, b) => dist(active, a) - dist(active, b));
      let cur = active;
      on.forEach((p) => (segments.push({ p1: cur, p2: p }), (cur = p)));
      segments.push({ p1: cur, p2: final });
    } else guides.push({ p1: active, p2: final });
    buzz(6);
  }

  // ── DRAWING ──
  function draw() {
    const g = paper.getContext('2d'),
      W = paper.width,
      H = paper.height;
    g.fillStyle = '#FFFFFF';
    g.fillRect(0, 0, W, H);
    // the base line
    g.strokeStyle = '#E5E5EA';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(0, H / 2);
    g.lineTo(W, H / 2);
    g.stroke();
    if (marks.inc) {
      g.setLineDash([22, 18]);
      g.strokeStyle = '#AEAEB2';
      g.lineWidth = 6;
      for (const c of guides) {
        const p = toPx(c.p1);
        g.beginPath();
        g.arc(p.x, p.y, dist(c.p1, c.p2) * PX, 0, Math.PI * 2);
        g.stroke();
      }
      g.setLineDash([]);
      g.strokeStyle = 'rgba(0,122,255,0.3)';
      for (const q of intersections(segments, guides)) {
        const p = toPx(q);
        g.beginPath();
        g.arc(p.x, p.y, 26, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.strokeStyle = '#1D1D1F';
    g.lineWidth = 12;
    g.lineCap = 'round';
    for (const s of segments) {
      const a = toPx(s.p1),
        b = toPx(s.p2);
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
    const { len, slope } = groups(segments);
    if (marks.len)
      len.forEach((b, idx) =>
        b.items.forEach((s) => {
          const p1 = toPx(s.p1),
            p2 = toPx(s.p2),
            mx = (p1.x + p2.x) / 2,
            my = (p1.y + p2.y) / 2,
            a = Math.atan2(p2.y - p1.y, p2.x - p1.x) + Math.PI / 2;
          g.beginPath();
          g.strokeStyle = '#DC143C';
          g.lineWidth = 8;
          for (let i = 0; i <= idx; i++) {
            const off = (i - idx / 2) * 22,
              ox = Math.cos(a - Math.PI / 2) * off,
              oy = Math.sin(a - Math.PI / 2) * off;
            g.moveTo(mx + ox - Math.cos(a) * 26, my + oy - Math.sin(a) * 26);
            g.lineTo(mx + ox + Math.cos(a) * 26, my + oy + Math.sin(a) * 26);
          }
          g.stroke();
        }),
      );
    if (marks.par)
      slope.forEach((b, idx) =>
        b.items.forEach((s) => {
          const p1 = toPx(s.p1),
            p2 = toPx(s.p2),
            mx = (p1.x + p2.x) / 2,
            my = (p1.y + p2.y) / 2,
            a = Math.atan2(p2.y - p1.y, p2.x - p1.x);
          g.beginPath();
          g.strokeStyle = '#E0B000';
          g.lineWidth = 8;
          for (let i = 0; i <= idx; i++) {
            const off = (i - idx / 2) * 28 + 60,
              ox = mx + Math.cos(a) * off,
              oy = my + Math.sin(a) * off;
            g.moveTo(ox - Math.cos(a + 0.5) * 28, oy - Math.sin(a + 0.5) * 28);
            g.lineTo(ox, oy);
            g.lineTo(ox - Math.cos(a - 0.5) * 28, oy - Math.sin(a - 0.5) * 28);
          }
          g.stroke();
        }),
      );
    // the angles at each point between neighbouring segments: right angles get a square, equal ones matching arcs
    const angleBuckets = [];
    angles = [];
    for (const v of points) {
      const vs = toPx(v);
      const conn = segments
        .filter((s) => s.p1 === v || s.p2 === v)
        .map((s) => {
          const o = s.p1 === v ? s.p2 : s.p1,
            op = toPx(o);
          return { len: dist(v, o), a: Math.atan2(op.y - vs.y, op.x - vs.x) };
        })
        .sort((a, b) => a.a - b.a);
      for (let i = 0; i < conn.length; i++) {
        const s1 = conn[i],
          s2 = conn[(i + 1) % conn.length];
        let d = s2.a - s1.a;
        if (d < 0) d += Math.PI * 2;
        if (d > Math.PI || conn.length < 2) continue;
        const deg = (d * 180) / Math.PI;
        if (deg < 5 || deg > 175) continue;
        angles.push(Math.round(deg));
        if (Math.abs(deg - 90) < 1.8) {
          if (!marks.ang) continue;
          const v1 = { x: Math.cos(s1.a), y: Math.sin(s1.a) },
            v2 = { x: Math.cos(s2.a), y: Math.sin(s2.a) };
          g.beginPath();
          g.strokeStyle = '#007AFF';
          g.lineWidth = 6;
          g.moveTo(vs.x + v1.x * 56, vs.y + v1.y * 56);
          g.lineTo(vs.x + v1.x * 56 + v2.x * 56, vs.y + v1.y * 56 + v2.y * 56);
          g.lineTo(vs.x + v2.x * 56, vs.y + v2.y * 56);
          g.stroke();
        } else if (Math.min(s1.len, s2.len) >= 0.2) {
          let ab = angleBuckets.find((x) => Math.abs(x.key - deg) < 2);
          if (!ab) angleBuckets.push((ab = { key: deg, items: [] }));
          ab.items.push({ vs, s1, s2 });
        }
      }
    }
    if (marks.ang)
      angleBuckets.forEach((b, idx) => {
        if (b.items.length < 2) return;
        b.items.forEach((a) => {
          const midA = (a.s1.a + a.s2.a) / 2,
            rad = 84;
          g.beginPath();
          g.strokeStyle = '#007AFF';
          g.lineWidth = 6;
          g.arc(a.vs.x, a.vs.y, rad, a.s1.a, a.s2.a);
          g.stroke();
          for (let i = 0; i < idx; i++) {
            const off = (i - (idx - 1) / 2) * 20,
              ang = midA + off / rad;
            g.beginPath();
            g.moveTo(a.vs.x + Math.cos(ang) * (rad - 18), a.vs.y + Math.sin(ang) * (rad - 18));
            g.lineTo(a.vs.x + Math.cos(ang) * (rad + 18), a.vs.y + Math.sin(ang) * (rad + 18));
            g.stroke();
          }
        });
      });
    // what the straightedge or compass would draw now
    if (active && dragAt) {
      const a = toPx(active),
        b = toPx(findSnap(dragAt));
      g.beginPath();
      g.strokeStyle = 'rgba(0,122,255,0.5)';
      g.lineWidth = 8;
      if (tool === 'segment') g.moveTo(a.x, a.y), g.lineTo(b.x, b.y);
      else g.arc(a.x, a.y, Math.hypot(b.x - a.x, b.y - a.y), 0, Math.PI * 2);
      g.stroke();
    }
    tex.needsUpdate = true;
    // a steel pin at every point
    pinsG.clear();
    for (const p of points) {
      const m = mesh(pinHead, p === active ? pinHot : pinMat);
      m.position.set(p.x, p.y, 0.1);
      pinsG.add(m);
    }
    requestRender();
  }
  let angles = [];

  const press = (id, v) => $(id).setAttribute('aria-pressed', String(v));
  for (const k of Object.keys(NAMES)) $('tool_' + k).onclick = () => ((tool = k), Object.keys(NAMES).forEach((t) => press('tool_' + t, t === k)));
  for (const k of Object.keys(MARKS)) $('mark_' + k).onclick = () => ((marks[k] = !marks[k]), press('mark_' + k, marks[k]), draw());
  $('clearBtn').onclick = () => ((points = []), (segments = []), (guides = []), draw(), buzz(8));

  // ── POINTER ── on the paper: set a pin, or draw from one point to another
  const ptr = pointer(ctx);
  const at = (e) => {
    const p = ptr.onZ(e.clientX, e.clientY, 0.004);
    return p && inBoard(p) ? { x: p.x, y: p.y } : null;
  };
  gestures(ctx, {
    slop: 3,
    grab: (e) => (ptr.pick(e.clientX, e.clientY, [sheet, ...pinsG.children]) && at(e) ? { w: at(e) } : null),
    hover: (e) => !!ptr.pick(e.clientX, e.clientY, [sheet]),
    start: (g) => {
      if (tool === 'point' || tool === 'erase') return false;
      active = ensurePoint(findSnap(g.w));
      dragAt = g.w;
      draw();
    },
    move: (g, e) => {
      const w = at(e);
      if (w) (dragAt = w), draw();
    },
    drop: (g, e, cancelled) => {
      if (!cancelled && dragAt) finish(dragAt);
      active = dragAt = null;
      draw();
      say();
    },
    tap: (g) => {
      if (tool === 'erase') erase(g.w) && buzz(8);
      else ensurePoint(findSnap(g.w)), buzz(4);
      draw();
      say();
    },
  });
  const say = () => (live.textContent = `${points.length} points, ${segments.length} segments, ${guides.length} circles.`);
  // P, S, C and E choose the pin, straightedge, compass and eraser
  on('keydown', (e) => {
    const k = { p: 'point', s: 'segment', c: 'circle', e: 'erase' }[e.key?.toLowerCase?.()];
    if (k) $('tool_' + k).onclick();
  });

  draw();
  return {
    bounds: () => new THREE.Box3(new V3(-BOARD.w / 2 - 0.25, -BOARD.d / 2 - 0.25, -0.12), new V3(BOARD.w / 2 + 0.25, BOARD.d / 2 + 0.25, 0.2)),
    focusElevation: 1.25,
    // the middle of the board, on the base line
    pivot: () => new V3(0, 0, 0),
    directTap: (x, y) => !!ptr.pick(x, y, [sheet]),
    save: () => {
      const { len, slope } = groups(segments);
      return { tool, points: points.length, segments: segments.length, circles: guides.length, equal: len.map((b) => b.items.length), parallel: slope.map((b) => b.items.length), angles: [...angles], marks: { ...marks } };
    },
    targets: () => {
      const t = {};
      for (let x = -6; x <= 6; x++) for (let y = -4; y <= 4; y++) t[`g${x}_${y}`.replace(/-/g, 'm')] = new V3(x, y, 0.004);
      points.forEach((p, i) => (t['p' + i] = new V3(p.x, p.y, 0.004)));
      intersections(segments, guides).forEach((p, i) => (t['i' + i] = new V3(p.x, p.y, 0.004)));
      return t;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
