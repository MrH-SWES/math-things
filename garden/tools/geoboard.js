// Native Garden rebuild of apps/geoboard/index.html. A floor tool: catalog row ['geoboard', 'Geoboard', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (3.MD.5–8, 4.MD.3, 6.G.1): shapes made by stretching bands over pegs, so length,
// perimeter and area can be counted in unit squares. A brushed metal plate holds an 11-by-11 grid of
// aluminium pegs one Garden unit (10 cm) apart: a ten-by-ten board of unit squares. Up to six rubber
// bands come out of the bin at the front. Pull a band's corner to another peg; pull the band itself and
// it hooks a new peg between two corners; hold the inside and slide the whole shape. Double-tap a corner
// to unhook it. Pull a band back over the bin to put it away. The eye shows each band's perimeter (when
// every side runs along the grid) and area (in halves as well), and marks its right angles.
import * as THREE from 'three';
import { V3, buzz, refuse, phys, aluminium, mesh, box, decal, pointer, gestures, RECORD_CSS, EYE, CLEAR, button, glyph } from '../kit.js';

export const N = 11; // pegs per side
// Bright rubber on a pale board, the brightest handed out first: charcoal on dark metal all but vanished
// (Will's app audit, Dec 22).
export const COLORS = ['#E5306B', '#0FA3A3', '#F0761D', '#7440C9', '#5B9A1E', '#2F3A56'];
export const MAX_BANDS = 6;
const PLATE = 0.12; // plate thickness; its top is z = 0
const PEG_H = 0.36,
  PEG_R = 0.1;
const BAND_Z = 0.2,
  BAND_R = 0.062;
const MARGIN = 0.6;
const LABEL_Z = PEG_H + 0.12; // the measures float just above the peg heads, so no peg hides them
const BIN = { x: (N - 1) / 2, y: -1.55, w: 3.2, d: 1.1 };
const same = (a, b) => a.c === b.c && a.r === b.r;

export function measures(P) {
  const n = P.length;
  if (n === 2) {
    const dc = Math.abs(P[0].c - P[1].c),
      dr = Math.abs(P[0].r - P[1].r);
    return { segment: true, length: dc === 0 || dr === 0 ? dc + dr : null };
  }
  let area2 = 0,
    per = 0,
    grid = true;
  for (let i = 0; i < n; i++) {
    const a = P[i],
      q = P[(i + 1) % n];
    area2 += a.c * q.r - q.c * a.r;
    const dc = q.c - a.c,
      dr = q.r - a.r;
    if (dc !== 0 && dr !== 0) grid = false;
    per += Math.hypot(dc, dr);
  }
  const right = [];
  for (let i = 0; i < n; i++) {
    const a = P[(i + n - 1) % n],
      v = P[i],
      q = P[(i + 1) % n];
    const u1 = { x: a.c - v.c, y: a.r - v.r },
      u2 = { x: q.c - v.c, y: q.r - v.r };
    if ((u1.x || u1.y) && (u2.x || u2.y) && u1.x * u2.x + u1.y * u2.y === 0) right.push(i);
  }
  return { area: Math.abs(area2) / 2, perimeter: grid ? Math.round(per) : null, right };
}
export const half = (v) => (Number.isInteger(v) ? String(v) : `${Math.floor(v) || ''}½`);
// Tidy a band after a move: a corner pulled onto the peg beside it lets go of one of them.
export function tidy(pts) {
  const out = [];
  for (const p of pts) if (!out.length || !same(out[out.length - 1], p)) out.push(p);
  while (out.length > 2 && same(out[0], out[out.length - 1])) out.pop();
  if (out.length < 2) {
    const p = out[0] || pts[0];
    out.push({ c: p.c < N - 1 ? p.c + 1 : p.c - 1, r: p.r });
  }
  return out;
}
// A new band hooks two neighbouring pegs in an open part of the board, nearest the middle.
export function newSpot(bands) {
  const used = new Set();
  bands.forEach((b) => b.pts.forEach((p) => used.add(p.c + ',' + p.r)));
  const mid = (N - 1) / 2;
  const spots = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N - 1; c++) spots.push({ c, r, d: Math.hypot(c + 0.5 - mid, r - mid) });
  spots.sort((a, b) => a.d - b.d);
  for (const s of spots) if (!used.has(s.c + ',' + s.r) && !used.has(s.c + 1 + ',' + s.r)) return [{ c: s.c, r: s.r }, { c: s.c + 1, r: s.r }];
  return [{ c: 0, r: 0 }, { c: 1, r: 0 }];
}

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ui = ctx.controls(
    `<div class="strip"><div class="tools" role="group" aria-label="Bands">
${button('newBtn', 'Hook a new band on the board', glyph('+'))}
${button('recordBtn', 'Show perimeter and area', EYE, false)}
${button('clearBtn', 'Take all the bands off', CLEAR)}
</div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let bands = []; // { id, color, pts, g, selV }
  let nextId = 1,
    record = false,
    current = null;

  // ── THE BOARD ──
  const span = N - 1 + 2 * MARGIN;
  const plateMat = phys(0xffffff, { roughness: 0.55, clearcoat: 0.25 });
  const plate = mesh(box(span, span, PLATE, 0.14), plateMat);
  plate.position.set((N - 1) / 2, (N - 1) / 2, -PLATE / 2);
  group.add(plate);
  const pegGeo = new THREE.CylinderGeometry(PEG_R, PEG_R, PEG_H, 18).rotateX(Math.PI / 2).translate(0, 0, PEG_H / 2);
  const headGeo = new THREE.SphereGeometry(PEG_R * 1.6, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.55);
  const pegMat = phys(0x8d939c, { metalness: 0.6, roughness: 0.35 });
  const pegs = new THREE.InstancedMesh(pegGeo, pegMat, N * N);
  const heads = new THREE.InstancedMesh(headGeo, phys(0x9aa0a9, { metalness: 0.6, roughness: 0.3 }), N * N);
  pegs.castShadow = heads.castShadow = true;
  const m4 = new THREE.Matrix4();
  for (let r = 0, k = 0; r < N; r++)
    for (let c = 0; c < N; c++, k++) {
      pegs.setMatrixAt(k, m4.makeTranslation(c, r, 0));
      heads.setMatrixAt(k, m4.makeTranslation(c, r, PEG_H));
    }
  group.add(pegs, heads);
  // The bin: a milled tray at the front holding a coil of bands. Tap it for a new band, or pull one out.
  const binMat = phys(0xdfe1e6, { metalness: 0.5, roughness: 0.4 });
  const bin = new THREE.Group();
  bin.position.set(BIN.x, BIN.y, 0);
  const floor = mesh(box(BIN.w, BIN.d, 0.06, 0.03), binMat);
  floor.position.z = -PLATE + 0.03;
  bin.add(floor);
  for (const [w, d, x, y] of [
    [BIN.w, 0.08, 0, BIN.d / 2],
    [BIN.w, 0.08, 0, -BIN.d / 2],
    [0.08, BIN.d, BIN.w / 2, 0],
    [0.08, BIN.d, -BIN.w / 2, 0],
  ]) {
    const wall = mesh(box(w, d, 0.22, 0.03), binMat);
    wall.position.set(x, y, -PLATE + 0.11);
    bin.add(wall);
  }
  COLORS.forEach((c, i) => {
    const coil = mesh(new THREE.TorusGeometry(0.3, BAND_R, 10, 32), phys(c, { roughness: 0.75, clearcoat: 0.1 }));
    coil.scale.set(1.35, 0.8, 1);
    coil.position.set(-1.15 + (i % 3) * 1.15, i < 3 ? 0.2 : -0.2, -PLATE + 0.1 + i * 0.03);
    coil.rotation.z = (i - 2.5) * 0.3;
    bin.add(coil);
  });
  const binPad = new THREE.Mesh(new THREE.BoxGeometry(BIN.w, BIN.d, 0.4), new THREE.MeshBasicMaterial({ visible: false }));
  binPad.position.z = 0.05;
  binPad.userData.pick = { bin: true };
  bin.add(binPad);
  group.add(bin);
  const coils = bin.children.filter((o) => o.geometry?.type === 'TorusGeometry');

  // ── BANDS ──
  const bandsG = new THREE.Group();
  group.add(bandsG);
  const pad = new THREE.MeshBasicMaterial({ visible: false });
  function bandMesh(b, override) {
    const g = new THREE.Group();
    const rubber = phys(b.color, { roughness: 0.72, clearcoat: 0.15 });
    const pts = b.pts.map((p, i) => (override && i === override.i ? override.at : new V3(p.c, p.r, BAND_Z)));
    const closed = pts.length > 2;
    const edges = closed ? pts.length : 1;
    for (let i = 0; i < edges; i++) {
      const a = pts[i],
        q = pts[(i + 1) % pts.length];
      const len = a.distanceTo(q);
      if (len < 1e-6) continue;
      const mid = a.clone().add(q).multiplyScalar(0.5);
      const dir = q.clone().sub(a).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), dir);
      const tube = mesh(new THREE.CylinderGeometry(BAND_R, BAND_R, len, 10), rubber);
      tube.position.copy(mid);
      tube.quaternion.copy(quat);
      g.add(tube);
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, Math.max(0.01, len - 0.5), 8), pad);
      hit.position.copy(mid);
      hit.quaternion.copy(quat);
      hit.userData.pick = { band: b.id, edge: i };
      g.add(hit);
    }
    pts.forEach((p, i) => {
      const knot = mesh(new THREE.SphereGeometry(BAND_R * 1.15, 12, 8), rubber);
      knot.position.copy(p);
      g.add(knot);
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), pad);
      hit.position.copy(p);
      hit.userData.pick = { band: b.id, v: i };
      g.add(hit);
    });
    if (b.selV != null && pts[b.selV]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.03, 8, 32), new THREE.MeshBasicMaterial({ color: 0x007aff }));
      ring.position.copy(pts[b.selV]);
      g.add(ring);
    }
    if (closed) {
      const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, p.y)));
      const fill = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: b.color, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
      fill.position.z = 0.006;
      fill.renderOrder = 1;
      g.add(fill);
      const hit = new THREE.Mesh(new THREE.ShapeGeometry(shape), pad);
      hit.position.z = BAND_Z;
      hit.userData.pick = { band: b.id, fill: true };
      g.add(hit);
    }
    return g;
  }
  function measureMesh(b) {
    const g = new THREE.Group();
    const m = measures(b.pts);
    const P = b.pts;
    if (m.segment) {
      if (m.length != null) {
        const vertical = P[0].c === P[1].c;
        const t = decal(String(m.length), '#3A3D42', 0.6, 0.48, { weight: 800 });
        t.position.set((P[0].c + P[1].c) / 2 + (vertical ? 0.5 : 0), (P[0].r + P[1].r) / 2 + (vertical ? 0 : 0.5), LABEL_Z);
        g.add(t);
      }
      return g;
    }
    const q = 0.28;
    const mark = new THREE.LineBasicMaterial({ color: b.color });
    for (const i of m.right) {
      const v = P[i],
        a = P[(i + P.length - 1) % P.length],
        c = P[(i + 1) % P.length];
      const ua = new V3(a.c - v.c, a.r - v.r, 0).normalize(),
        uc = new V3(c.c - v.c, c.r - v.r, 0).normalize();
      const o = new V3(v.c, v.r, 0.02);
      const geo = new THREE.BufferGeometry().setFromPoints([o.clone().addScaledVector(ua, q), o.clone().addScaledVector(ua, q).addScaledVector(uc, q), o.clone().addScaledVector(uc, q)]);
      g.add(new THREE.Line(geo, mark));
    }
    const top = Math.max(...P.map((p) => p.r)),
      cx = (Math.min(...P.map((p) => p.c)) + Math.max(...P.map((p) => p.c))) / 2;
    const label = (m.perimeter != null ? `P = ${m.perimeter}    ` : '') + `A = ${half(m.area)}`;
    const t = decal(label, '#3A3D42', 0.36 * label.length + 0.5, 0.6, { weight: 800 });
    t.position.set(cx, top + 0.5, LABEL_Z);
    g.add(t);
    return g;
  }
  function describe(b) {
    const m = measures(b.pts);
    return m.segment
      ? 'Band on 2 pegs' + (record && m.length != null ? `, length ${m.length}` : '')
      : `Band with ${b.pts.length} corners` + (record ? `, area ${half(m.area)}` + (m.perimeter != null ? `, perimeter ${m.perimeter}` : '') : '');
  }
  function draw(b, override) {
    if (b.g) {
      bandsG.remove(b.g);
      b.g.traverse((o) => o.geometry?.dispose?.());
    }
    b.g = bandMesh(b, override);
    if (record && !override) b.g.add(measureMesh(b));
    bandsG.add(b.g);
    requestRender();
  }
  let liveTimer = 0;
  function changed() {
    bands.forEach((b) => draw(b));
    coils.forEach((c, i) => (c.visible = i >= bands.length));
    $('newBtn').disabled = bands.length >= MAX_BANDS;
    $('recordBtn').setAttribute('aria-pressed', String(record));
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      live.textContent = bands.length ? bands.map((b, k) => `Band ${k + 1}: ` + describe(b).replace(/^Band /, '')).join('. ') + '.' : 'No bands on the board.';
    }, 400);
    requestRender();
  }
  function addBand(pts) {
    const used = new Set(bands.map((b) => b.color));
    const b = { id: nextId++, color: COLORS.find((c) => !used.has(c)) ?? COLORS[0], pts };
    bands.push(b);
    current = b;
    return b;
  }
  function removeBand(b) {
    bands = bands.filter((o) => o !== b);
    if (b.g) bandsG.remove(b.g);
    if (current === b) current = bands[bands.length - 1] ?? null;
    buzz(6);
  }
  function hookNew() {
    if (bands.length >= MAX_BANDS) return refuse(ctx, bin), null;
    const b = addBand(newSpot(bands));
    buzz(6);
    changed();
    return b;
  }
  $('newBtn').onclick = () => hookNew();
  $('recordBtn').onclick = () => ((record = !record), changed());
  $('clearBtn').onclick = () => {
    [...bands].forEach(removeBand);
    changed();
  };

  // ── POINTER ──
  const ptr = pointer(ctx);
  const pegAt = (p) => ({ c: Math.min(N - 1, Math.max(0, Math.round(p.x))), r: Math.min(N - 1, Math.max(0, Math.round(p.y))) });
  const onBoard = (p) => p && p.x > -0.7 && p.x < N - 1 + 0.7 && p.y > -0.7 && p.y < N - 1 + 0.7;
  const overBin = (p) => p && Math.abs(p.x - BIN.x) < BIN.w / 2 + 0.2 && Math.abs(p.y - BIN.y) < BIN.d / 2 + 0.2;
  const parts = (want) => {
    const out = [];
    bandsG.traverse((o) => o.userData.pick && want(o.userData.pick) && out.push(o));
    return out;
  };
  function grabAt(x, y) {
    // a corner before a side before an inside
    for (const want of [(u) => u.v != null, (u) => u.edge != null, (u) => u.fill]) {
      const o = ptr.pick(x, y, parts(want));
      if (o) return { ...o.userData.pick };
    }
    if (ptr.pick(x, y, [binPad])) return { bin: true };
    return null;
  }
  let lastTap = null;
  gestures(ctx, {
    slop: 5,
    grab: (e) => {
      const g = grabAt(e.clientX, e.clientY);
      if (g?.band) g.b = bands.find((o) => o.id === g.band);
      return g;
    },
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: (g, e) => {
      const p = ptr.onZ(e.clientX, e.clientY, BAND_Z);
      if (g.bin) {
        if (bands.length >= MAX_BANDS) return refuse(ctx, bin), false;
        const q = pegAt(p ?? new V3(BIN.x, 0, 0));
        q.r = Math.max(0, q.r);
        g.b = addBand([q, { c: q.c < N - 1 ? q.c + 1 : q.c - 1, r: q.r }]);
        g.v = 1;
      } else if (g.edge != null) {
        g.b.pts.splice(g.edge + 1, 0, pegAt(p));
        g.v = g.edge + 1;
      } else if (g.fill) {
        g.start = g.b.pts.map((q) => ({ ...q }));
        g.p0 = pegAt(p);
      }
      current = g.b;
      bandsG.children.forEach((o) => o !== g.b.g && (o.renderOrder = 0));
    },
    move: (g, e) => {
      const b = g.b;
      if (!b) return;
      const p = ptr.onZ(e.clientX, e.clientY, BAND_Z);
      if (g.v != null) {
        if (onBoard(p)) {
          const q = pegAt(p);
          if (!same(q, b.pts[g.v])) (b.pts[g.v] = q), buzz(2);
          g.off = null;
          draw(b);
        } else if (p) {
          // off the board the band stretches toward the finger
          g.off = p.clone().setZ(BAND_Z);
          draw(b, { i: g.v, at: g.off });
        }
      } else if (g.fill && p) {
        const q = pegAt(p);
        let dc = q.c - g.p0.c,
          dr = q.r - g.p0.r;
        const cs = g.start.map((s) => s.c),
          rs = g.start.map((s) => s.r);
        dc = Math.min(Math.max(dc, -Math.min(...cs)), N - 1 - Math.max(...cs));
        dr = Math.min(Math.max(dr, -Math.min(...rs)), N - 1 - Math.max(...rs));
        b.pts = g.start.map((s) => ({ c: s.c + dc, r: s.r + dr }));
        draw(b);
      }
    },
    drop: (g, e, cancelled) => {
      const b = g.b;
      if (!b || !bands.includes(b)) return;
      const p = ptr.onZ(e.clientX, e.clientY, BAND_Z);
      if (!cancelled && overBin(p) && (g.v != null || g.fill)) {
        removeBand(b);
        return changed();
      }
      if (g.off) b.pts[g.v] = pegAt(g.off);
      b.pts = tidy(b.pts);
      changed();
    },
    tap: (g) => {
      if (g.bin) return hookNew();
      if (!g.b) return;
      current = g.b;
      // double-tap a corner to unhook it from that peg
      if (g.v != null) {
        const now = performance.now();
        if (lastTap && lastTap.b === g.b && lastTap.v === g.v && now - lastTap.time < 380) {
          lastTap = null;
          if (g.b.pts.length > 2) {
            g.b.pts.splice(g.v, 1);
            buzz(6);
            changed();
          } else refuse(ctx, g.b.g);
        } else lastTap = { b: g.b, v: g.v, time: now };
      }
    },
  });

  // ── KEYBOARD ── the band last touched: arrows move it a peg at a time. Enter picks a corner (arrows then
  // move the corner), Escape lets go of it, + hooks a new corner after it, Delete unhooks it (or takes the
  // band off). N hooks a new band; Tab moves to the next band.
  on('keydown', (e) => {
    if (e.key === 'n' || e.key === 'N') return e.preventDefault?.(), hookNew();
    const b = current && bands.includes(current) ? current : bands[bands.length - 1];
    if (!b) return;
    if (e.key === 'Tab') {
      if (bands.length < 2) return;
      e.preventDefault();
      if (b.selV != null) (b.selV = null), (b.pts = tidy(b.pts));
      current = bands[(bands.indexOf(b) + (e.shiftKey ? bands.length - 1 : 1)) % bands.length];
      buzz(3);
      return changed();
    }
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (mv) {
      e.preventDefault();
      if (b.selV != null) {
        const p = b.pts[b.selV];
        b.pts[b.selV] = { c: Math.min(N - 1, Math.max(0, p.c + mv[0])), r: Math.min(N - 1, Math.max(0, p.r + mv[1])) };
      } else {
        const cs = b.pts.map((q) => q.c + mv[0]),
          rs = b.pts.map((q) => q.r + mv[1]);
        if (Math.min(...cs) >= 0 && Math.max(...cs) < N && Math.min(...rs) >= 0 && Math.max(...rs) < N) b.pts = b.pts.map((q) => ({ c: q.c + mv[0], r: q.r + mv[1] }));
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      b.selV = b.selV == null ? 0 : (b.selV + 1) % b.pts.length;
    } else if (e.key === 'Escape') {
      if (b.selV == null) return;
      b.selV = null;
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      const i = b.selV == null ? b.pts.length - 1 : b.selV,
        p = b.pts[i];
      b.pts.splice(i + 1, 0, { c: Math.min(N - 1, p.c + 1), r: Math.min(N - 1, p.r + 1) });
      b.selV = i + 1;
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      if (b.selV != null && b.pts.length > 2) {
        b.pts.splice(b.selV, 1);
        b.selV = null;
      } else {
        removeBand(b);
        return changed();
      }
    } else return;
    if (b.selV == null) b.pts = tidy(b.pts);
    changed();
  });

  changed();

  return {
    bounds: () => new THREE.Box3(new V3(-MARGIN, BIN.y - BIN.d / 2 - 0.2, -PLATE), new V3(N - 1 + MARGIN, N - 1 + MARGIN + 0.8, PEG_H + 0.1)),
    focusElevation: 1.1,
    // the front-left peg: grids anchor front-left at zero
    zero: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    save: () => ({ bands: bands.map((b) => ({ color: b.color, pts: b.pts.map((p) => [p.c, p.r]), ...measures(b.pts) })), record, current: current ? bands.indexOf(current) : -1 }),
    targets: () => {
      const t = { bin: new V3(BIN.x, BIN.y, 0.1) };
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) t[`p${c}_${r}`] = new V3(c, r, BAND_Z);
      bands.forEach((b, k) => {
        b.pts.forEach((p, i) => (t[`b${k}v${i}`] = new V3(p.c, p.r, BAND_Z)));
        const n = b.pts.length;
        for (let i = 0; i < (n > 2 ? n : 1); i++) {
          const a = b.pts[i],
            q = b.pts[(i + 1) % n];
          t[`b${k}e${i}`] = new V3((a.c + q.c) / 2, (a.r + q.r) / 2, BAND_Z);
        }
        if (n > 2) {
          // a point inside: the centroid of the first three corners works for the convex shapes a test makes
          const c = b.pts.slice(0, 3).reduce((s, p) => s.add(new V3(p.c, p.r, 0)), new V3()).multiplyScalar(1 / 3);
          t[`b${k}in`] = c.setZ(BAND_Z);
        }
      });
      return t;
    },
    hookNew,
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
