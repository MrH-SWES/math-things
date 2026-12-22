// Native Garden rebuild of apps/algebra-tiles/index.html. An Upper Garden floor tool: catalog row ['algebra-tiles', 'Algebra Tiles', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (6.EE.3–4, 7.EE.1, 6.EE.7): an expression is a collection of tiles. The yellow unit
// tile is 1 by 1; the green x tile is 1 by x, and x is a length that isn't a whole number of units, so an
// x can't be counted out in ones; the blue x² tile is x by x. Every tile is two-sided, red underneath:
// tap a tile and it turns over to its opposite. Lay a tile on its opposite (the same kind, other colour)
// and the zero pair leaves the mat. The record reads the mat as it lies, largest tiles first, nothing
// combined for you. The equation mat sets a steel equals bar down the middle and reads the two sides
// as an equation. Here a unit tile is half a Garden unit (5 cm), so x² is a 17 cm tile you can lift.
// Three wells in front of the mat hold the tiles: tap a well and a tile comes out onto the mat, or pull
// one out; pull a tile back to the wells to put it away.
import * as THREE from 'three';
import { V3, buzz, phys, porcelain, steel, mesh, box, decal, relabel, pointer, gestures, tweens, reduced, RECORD_CSS, EYE, CLEAR, button, FONT } from '../kit.js';

export const U = 0.5; // a unit tile's edge
export const X = 3.4; // x, in unit tiles, as in the original
export const KINDS = [
  { name: 'unit', w: 1, d: 1, color: 0xf5c518, label: '1' },
  { name: 'x', w: 1, d: X, color: 0x3ba55c, label: 'x' },
  { name: 'x squared', w: X, d: X, color: 0x4169e1, label: 'x²' },
];
const NEG = 0xdc143c;
const T = 0.14; // tile thickness
export const MAT = { w: 15, d: 9.5 };
const WELL_Y = -1.45;
const WELL_X = [10.6, 7.4, 3.2]; // unit, x, x² wells
const size = (k) => ({ w: KINDS[k].w * U, d: KINDS[k].d * U });

// Read one side as it lies: the tiles of each kind, largest first, positive before negative, nothing combined.
export function sideText(list) {
  const parts = [];
  for (const k of [2, 1, 0])
    for (const neg of [false, true]) {
      const n = list.filter((t) => t.kind === k && t.neg === neg).length;
      if (!n) continue;
      parts.push({ neg, term: k === 0 ? String(n) : (n === 1 ? '' : n) + (k === 2 ? 'x²' : 'x') });
    }
  if (!parts.length) return '0';
  return parts.map((p, i) => (i ? (p.neg ? ' − ' : ' + ') : p.neg ? '−' : '') + p.term).join('');
}

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const SPLIT = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6.5 6.8h3M6.5 9.2h3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Algebra tiles">
${button('matBtn', 'Equation mat', SPLIT, false)}
${button('recordBtn', 'Show the record', EYE, false)}
${button('clearBtn', 'Clear the mat', CLEAR)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.at-l { font: 700 13px ${FONT}; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let split = false,
    record = false,
    nextId = 1,
    selected = null;
  const tiles = new Map(); // id → { id, kind, neg, m }
  const tw = tweens();
  const anims = []; // turning and vanishing, run from tick

  // ── THE MAT AND THE WELLS ──
  const mat = mesh(box(MAT.w, MAT.d, 0.12, 0.1), porcelain(), false);
  mat.position.set(MAT.w / 2, MAT.d / 2, -0.06);
  mat.receiveShadow = true;
  group.add(mat);
  const bar = new THREE.Group();
  for (const dy of [-0.16, 0.16]) {
    const b = mesh(box(0.1, MAT.d - 0.6, 0.06, 0.03), steel(), false);
    b.position.set(MAT.w / 2 + dy, MAT.d / 2, 0.03);
    bar.add(b);
  }
  bar.visible = false;
  group.add(bar);
  const recTag = decal(' ', '#1D1D1F', 12, 0.8, { weight: 800 });
  recTag.position.set(MAT.w / 2, MAT.d + 1.35, 0.01);
  recTag.visible = false;
  group.add(recTag);
  const tray = mesh(box(MAT.w, 2.3, 0.16, 0.1), phys(0xdadce1, { roughness: 0.5, clearcoat: 0.4 }), false);
  tray.position.set(MAT.w / 2, WELL_Y, -0.08);
  tray.receiveShadow = true;
  group.add(tray);
  const wells = KINDS.map((K, k) => {
    const { w, d } = size(k),
      dd = Math.min(d, 1.8);
    const well = mesh(box(w + 0.28, dd + 0.28, 0.04, 0.08), phys(0xc4c7ce, { roughness: 0.6 }), false);
    well.position.set(WELL_X[k], WELL_Y, 0.01);
    well.userData.pick = { well: k };
    const sample = tileMesh(k);
    sample.scale.y = dd / d;
    sample.position.set(0, 0, 0.02 + T / 2);
    well.add(sample);
    group.add(well);
    return well;
  });

  // ── TILES ── coloured on top, red underneath, with the label on both faces
  function tileMesh(k) {
    const K = KINDS[k],
      { w, d } = size(k);
    const side = phys(0xf4f1ea, { roughness: 0.5, clearcoat: 0.3 });
    const top = phys(K.color, { roughness: 0.45, clearcoat: 0.25 }),
      under = phys(NEG, { roughness: 0.45, clearcoat: 0.25 });
    const m = mesh(box(w - 0.02, d - 0.02, T, 0.035), [side, side, side, side, top, under]);
    const s = Math.min(w, 0.75) * 0.8;
    const up = decal(K.label, k === 0 ? '#3A3000' : '#FFFFFF', s, s, { weight: 800 });
    up.position.z = T / 2 + 0.002;
    const down = decal('−' + K.label, '#FFFFFF', s * 1.3, s, { weight: 800 });
    down.rotation.y = Math.PI;
    down.position.z = -T / 2 - 0.002;
    m.add(up, down);
    return m;
  }
  const tilesG = new THREE.Group();
  group.add(tilesG);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x007aff, transparent: true, opacity: 0.7, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1, 1.12, 4, 1, Math.PI / 4), ringMat);
  ring.visible = false;
  group.add(ring);

  const rect = (t, at = t.m.position) => {
    const { w, d } = size(t.kind);
    return { l: at.x - w / 2, r: at.x + w / 2, b: at.y - d / 2, f: at.y + d / 2 };
  };
  const overlap = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.f, b.f) - Math.max(a.b, b.b));
  function clampXY(t, p) {
    const { w, d } = size(t.kind);
    p.x = Math.max(w / 2 + 0.15, Math.min(MAT.w - w / 2 - 0.15, p.x));
    p.y = Math.max(d / 2 + 0.15, Math.min(MAT.d - d / 2 - 0.15, p.y));
    return p;
  }
  // a tile rests on the mat, or on top of whatever tiles it lies across
  function settle() {
    const list = [...tiles.values()].filter((t) => !t.gone && !t.held).sort((a, b) => a.m.position.z - b.m.position.z);
    const done = [];
    for (const t of list) {
      const r = rect(t);
      let z = 0;
      for (const o of done) if (overlap(r, rect(o)) > 1e-4) z = Math.max(z, o.rest + T);
      t.rest = z;
      t.m.position.z = z + T / 2;
      done.push(t);
    }
  }
  function add(k, at) {
    const t = { id: nextId++, kind: k, neg: false, m: tileMesh(k), rest: 0 };
    t.m.userData.pick = { tile: t };
    t.m.position.copy(at);
    tilesG.add(t.m);
    tiles.set(t.id, t);
    return t;
  }
  // a tapped well sets its tile out in rows above the wells: x² on the left, x in the middle, units on the right
  function homeSpot(k) {
    const n = [...tiles.values()].filter((o) => !o.gone && o.kind === k).length;
    const { w, d } = size(k),
      per = split ? [3, 4, 1][k] : [8, 6, 2][k];
    const left = split ? [5.1, 2.3, 0.3] : [9.0, 4.6, 0.4];
    return clampXY({ kind: k }, new V3(left[k] + w / 2 + (n % per) * (w + 0.15), 0.35 + d / 2 + Math.floor(n / per) * (d + 0.15), T / 2));
  }
  function setOut(k) {
    const at = homeSpot(k);
    const t = add(k, new V3(WELL_X[k], WELL_Y, 0.4));
    t.rest = 0;
    t.m.position.z = at.z;
    tw.add(t.m, at, 220, () => (settle(), requestRender()));
    select(t);
    buzz(5);
    changed();
    return t;
  }
  function flip(t) {
    t.neg = !t.neg;
    const to = t.neg ? Math.PI : 0;
    if (reduced()) t.m.rotation.y = to;
    else anims.push({ t, kind: 'turn', from: t.m.rotation.y, to, t0: performance.now(), ms: 260 });
    buzz(6);
    changed();
  }
  function vanish(t) {
    t.gone = true;
    tiles.delete(t.id);
    if (selected === t) select(null);
    if (reduced()) tilesG.remove(t.m);
    else anims.push({ t, kind: 'gone', t0: performance.now(), ms: 260 });
  }
  // a tile laid across its opposite (same kind, other colour) makes a zero pair: both leave the mat
  function zeroPair(t) {
    const a = rect(t),
      area = (a.r - a.l) * (a.f - a.b);
    for (const o of tiles.values()) {
      if (o === t || o.kind !== t.kind || o.neg === t.neg) continue;
      if (overlap(a, rect(o)) > area * 0.4) {
        vanish(t);
        vanish(o);
        buzz([8, 40, 8]);
        live.textContent = 'A zero pair.';
        return true;
      }
    }
    return false;
  }
  function select(t) {
    selected = t;
    ring.visible = !!t;
    if (t) {
      const { w, d } = size(t.kind);
      ring.scale.set((w / 2 + 0.12) * Math.SQRT2, (d / 2 + 0.12) * Math.SQRT2, 1);
      ring.position.set(t.m.position.x, t.m.position.y, 0.006);
    }
    requestRender();
  }

  // ── THE RECORD ──
  const sides = () => {
    const all = [...tiles.values()].filter((t) => !t.gone);
    return split ? [sideText(all.filter((t) => t.m.position.x < MAT.w / 2)), sideText(all.filter((t) => t.m.position.x >= MAT.w / 2))] : [sideText(all)];
  };
  const text = () => sides().join(' = ');
  function changed() {
    const s = text();
    recTag.visible = record;
    if (record) relabel(recTag, s, '#1D1D1F', { weight: 800 }), (recTag.scale.x = Math.min(1, (0.62 * s.length) / 12 + 0.1));
    clearTimeout(changed.t);
    changed.t = setTimeout(() => (live.textContent = s.replace(/−/g, ' minus ')), 400);
    requestRender();
  }
  const press = (id, v) => $(id).setAttribute('aria-pressed', String(v));
  $('matBtn').onclick = () => ((split = !split), (bar.visible = split), press('matBtn', split), changed(), buzz(6));
  $('recordBtn').onclick = () => ((record = !record), press('recordBtn', record), changed());
  $('clearBtn').onclick = () => ([...tiles.values()].forEach(vanish), changed(), buzz(8));

  // ── POINTER ── tap a well for a tile; pull one out; drag a tile; tap a tile to turn it over
  const ptr = pointer(ctx);
  const grabAt = (x, y) => {
    const o = ptr.pick(x, y, [...[...tiles.values()].filter((t) => !t.gone).map((t) => t.m), ...wells]);
    return o ? { ...o.userData.pick } : null;
  };
  const LIFT = 0.45;
  gestures(ctx, {
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: (g, down) => {
      if (g.well !== undefined) {
        const p = ptr.onZ(down.clientX, down.clientY, T) || new V3(WELL_X[g.well], WELL_Y, T);
        g.tile = add(g.well, p);
        g.off = new V3();
      } else {
        g.off = (ptr.onZ(down.clientX, down.clientY, T) || g.tile.m.position.clone()).sub(g.tile.m.position);
        g.off.z = 0;
      }
      g.tile.held = true;
      select(g.tile);
      settle();
    },
    move: (g, e) => {
      // the footprint follows the finger across the mat; the tile rides a little above it
      const p = ptr.onZ(e.clientX, e.clientY, T);
      if (!p) return;
      p.sub(g.off);
      g.at = p.clone();
      g.tile.m.position.set(p.x, p.y, LIFT + g.tile.rest);
      select(g.tile);
    },
    drop: (g) => {
      const t = g.tile;
      t.held = false;
      // back to the wells: put away
      if (!g.at || g.at.y < -0.2) {
        vanish(t);
        settle();
        buzz(4);
        changed();
        return;
      }
      clampXY(t, t.m.position);
      t.m.position.z = 10; // lay it on top of what it lands on
      settle();
      if (!zeroPair(t)) buzz(3);
      settle();
      select(t.gone ? null : t);
      changed();
    },
    tap: (g) => {
      if (g.well !== undefined) setOut(g.well);
      else select(g.tile), flip(g.tile);
    },
  });
  // ← → ↑ ↓ move the chosen tile (Shift for bigger steps); Space turns it over; Delete puts it away;
  // Tab chooses the next tile; 1, X and S (or 2) set out a unit, an x or an x²
  on('keydown', (e) => {
    const t = selected;
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (mv && t) {
      e.preventDefault?.();
      const s = (e.shiftKey ? 4 : 1) * U;
      clampXY(t, t.m.position.set(t.m.position.x + mv[0] * s, t.m.position.y + mv[1] * s, 10));
      settle();
      select(t);
      changed();
    } else if ((e.key === ' ' || e.key === 'Enter') && t) e.preventDefault?.(), flip(t);
    else if ((e.key === 'Delete' || e.key === 'Backspace') && t) e.preventDefault?.(), vanish(t), settle(), changed();
    else if (e.key === 'Tab') {
      const list = [...tiles.values()];
      if (!list.length) return;
      e.preventDefault?.();
      const i = list.indexOf(t);
      select(list[(i + (e.shiftKey ? list.length - 1 : 1)) % list.length]);
    } else if (e.key === '1') setOut(0);
    else if (e.key === 'x' || e.key === 'X') setOut(1);
    else if (e.key === 's' || e.key === 'S' || e.key === '2') setOut(2);
  });

  function tick(now) {
    let busy = tw.tick(now);
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i],
        k = Math.min(1, (now - a.t0) / a.ms),
        e = 1 - (1 - k) ** 3;
      if (a.kind === 'turn') {
        a.t.m.rotation.y = a.from + (a.to - a.from) * e;
        a.t.m.position.z = a.t.rest + T / 2 + Math.sin(Math.PI * k) * (size(a.t.kind).w / 2);
      } else {
        a.t.m.scale.setScalar(Math.max(0.001, 1 - e));
        a.t.m.position.z = a.t.rest + T / 2 - e * T;
        if (k >= 1) tilesG.remove(a.t.m);
      }
      if (k >= 1) anims.splice(i, 1);
      busy = true;
    }
    return busy;
  }
  const bounds = () => new THREE.Box3(new V3(-0.1, WELL_Y - 1.2, -0.16), new V3(MAT.w + 0.1, MAT.d + 1.9, 0.6));
  changed();

  return {
    bounds,
    focusElevation: 1.0,
    // the mat's front-left corner
    zero: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    tick,
    save: () => ({
      split,
      record,
      text: text(),
      tiles: [...tiles.values()].filter((t) => !t.gone).map((t) => ({ id: t.id, kind: KINDS[t.kind].name, neg: t.neg, x: +t.m.position.x.toFixed(2), y: +t.m.position.y.toFixed(2) })),
    }),
    targets: () => {
      const t = {};
      wells.forEach((w, k) => (t['well' + k] = w.position.clone().setZ(0.2)));
      for (const o of tiles.values()) if (!o.gone) t['t' + o.id] = o.m.position.clone().setZ(o.rest + T);
      t.left = new V3(MAT.w / 4, MAT.d * 0.6, T);
      t.right = new V3((MAT.w * 3) / 4, MAT.d * 0.6, T);
      t.mid = new V3(MAT.w / 2, MAT.d * 0.6, T);
      return t;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
