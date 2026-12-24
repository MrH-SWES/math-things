// Native Garden rebuild of apps/graph-builder/index.html. A floor tool: catalog row ['graph-builder', 'Graph Builder', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (2.MD.10, 3.MD.3): a bar graph and a picture graph show the same counts, and a
// scale makes one step (or one picture) worth more than one. Enamel bars stand on a base in front of an
// upright board ruled in ten steps, with the scale printed up its axis. Each column is a category, told
// apart by colour and by the stamp on the metal plate at its foot. Drag a bar's white cap up or down;
// it snaps to whole steps, or half steps when half of the scale is a whole number. ‹ › change what a
// step is worth (1, 2, 5 or 10) and how many columns there are (2 to 6). The picture view stacks one
// stamped picture per step, and a half picture for half of one. The eye writes each column's count.
import * as THREE from 'three';
import { V3, buzz, refuse, phys, aluminium, mesh, box, decal, relabel, pointer, gestures, RECORD_CSS, EYE, CLEAR, button, glyph, FONT, readout, PIC } from '../kit.js';

export const SCALES = [1, 2, 5, 10],
  STEPS = 10;
export const CATS = [
  { color: '#DC143C', shape: 'circle' },
  { color: '#4169E1', shape: 'square' },
  { color: '#4CBB17', shape: 'triangle' },
  { color: '#FF9F0A', shape: 'star' },
  { color: '#7B00FF', shape: 'diamond' },
  { color: '#00A3A3', shape: 'heart' },
];
const STEP = 0.5, // one step of the axis is 5 cm
  CW = 1.7, // a column's width on the board
  BAR = 1.05,
  BASE_D = 1.8,
  BOARD_Y = 0.75;
// the finest a column can move: half a step when that is a whole number
export const unitOf = (scale) => (Number.isInteger(scale / 2) ? scale / 2 : scale);
export const snap = (v, scale) => Math.max(0, Math.min(scale * STEPS, Math.round(v / unitOf(scale)) * unitOf(scale)));
// a stamp's outline, radius r, as points
export function stampPoints(shape, r) {
  const ring = (k, rot, rr) => [...Array(k)].map((_, i) => { const a = rot + (i * 2 * Math.PI) / k, q = rr(i); return [q * Math.cos(a), q * Math.sin(a)]; });
  if (shape === 'circle') return ring(40, 0, () => r);
  if (shape === 'square') return [[-0.85 * r, -0.85 * r], [0.85 * r, -0.85 * r], [0.85 * r, 0.85 * r], [-0.85 * r, 0.85 * r]];
  if (shape === 'triangle') return ring(3, Math.PI / 2, () => r * 1.1).map(([x, y]) => [x, y - r * 0.15]);
  if (shape === 'star') return ring(10, Math.PI / 2, (i) => (i % 2 ? r * 0.48 : r * 1.08));
  if (shape === 'diamond') return ring(4, Math.PI / 2, () => r * 1.05);
  // a heart, from two cubic curves
  const pts = [];
  const cub = (p0, p1, p2, p3) => { for (let k = 0; k < 16; k++) { const t = k / 16, u = 1 - t; pts.push([u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0], u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1]]); } };
  cub([0, -0.9 * r], [-1.4 * r, 0.1 * r], [-0.6 * r, 1.2 * r], [0, 0.4 * r]);
  cub([0, 0.4 * r], [0.6 * r, 1.2 * r], [1.4 * r, 0.1 * r], [0, -0.9 * r]);
  return pts;
}
// the left half of an outline (a half picture), clipped at x = 0
export function leftHalf(pts) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const ina = a[0] <= 0, inb = b[0] <= 0;
    if (ina) out.push(a);
    if (ina !== inb) { const t = a[0] / (a[0] - b[0]); out.push([0, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const PICT = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="12.5" r="2"/><circle cx="8" cy="8" r="2"/><circle cx="8" cy="3.5" r="2"/></svg>';
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Scale">
${button('scaleLess', 'Each step worth less', glyph('‹'))}
<span class="gb-l" id="scaleRead"></span>
${button('scaleMore', 'Each step worth more', glyph('›'))}
</div>
<div class="tools" role="group" aria-label="Columns">
${button('colsLess', 'Fewer columns', glyph('‹'))}
<span class="gb-l" id="colsRead"></span>
${button('colsMore', 'More columns', glyph('›'))}
</div>
<div class="tools" role="group" aria-label="View">
${button('viewBtn', 'Picture graph', PICT, false)}
${button('recordBtn', 'Show each column’s count', EYE, false)}
${button('clearBtn', 'Empty every column', CLEAR)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.gb-l { align-self: center; font: 700 13px ${FONT}; color: #3a3d42; min-width: 3.6em; text-align: center; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let n = 4,
    scale = 2,
    picture = false,
    record = false,
    cursor = 0;
  const vals = [6, 9, 3, 5, 0, 0];
  const colX = (i) => (i + 0.5) * CW;
  const W = () => n * CW;

  // ── THE BASE AND THE BOARD ──
  const frameG = new THREE.Group(),
    colsG = new THREE.Group(),
    recG = new THREE.Group();
  group.add(frameG, colsG, recG);
  const tile = phys(0xf6f1e8, { roughness: 0.55, clearcoat: 0.5 });
  const ink = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o });
  function buildFrame() {
    frameG.traverse((o) => o !== frameG && o.geometry?.dispose());
    frameG.clear();
    const base = mesh(box(W() + 1.6, BASE_D, 0.14, 0.08), tile, false);
    base.position.set(W() / 2 - 0.2, 0, -0.07);
    base.receiveShadow = true;
    const H = STEPS * STEP;
    const board = mesh(box(W() + 1.6, 0.12, H + 0.6, 0.06), tile);
    board.position.set(W() / 2 - 0.2, BOARD_Y, (H + 0.6) / 2);
    frameG.add(base, board);
    const face = BOARD_Y - 0.061;
    // ruled steps, with the scale printed up the axis (every other number when the board is crowded)
    if (!picture)
      for (let k = 1; k <= STEPS; k++) {
        const l = new THREE.Mesh(new THREE.PlaneGeometry(W(), 0.018), ink(0x9a8c78, 0.6));
        l.rotation.x = Math.PI / 2;
        l.position.set(W() / 2, face, k * STEP);
        frameG.add(l);
      }
    for (let k = 0; k <= STEPS; k++) {
      if (picture && k) break;
      const t = decal(String(k * scale), '#5A5D63', 0.62, 0.34, { weight: k ? 600 : 800 });
      t.rotation.x = Math.PI / 2;
      // each number is centred on its line, but the 0 stands on the floor of the graph: half of it would be under it
      t.position.set(-0.42, face, k ? k * STEP : 0.13);
      frameG.add(t);
    }
    // the axes: up the left of the board and along its foot
    const axisMat = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.4 });
    const across = mesh(new THREE.CylinderGeometry(0.04, 0.04, W() + 0.1, 10).rotateZ(Math.PI / 2), axisMat, false);
    across.position.set(W() / 2, face - 0.02, 0.04);
    frameG.add(across);
    if (!picture) {
      const up = mesh(new THREE.CylinderGeometry(0.04, 0.04, H + 0.15, 10).rotateX(Math.PI / 2), axisMat, false);
      up.position.set(0, face - 0.02, H / 2 + 0.07);
      frameG.add(up);
    }
    // each column's own label: its stamp on a small metal plate at its foot, so it never reads as data
    for (let i = 0; i < n; i++) {
      const plate = mesh(box(0.8, 0.6, 0.08, 0.08), aluminium());
      plate.position.set(colX(i), -0.55, 0.04);
      const s = stamp(i, 0.2, false, 0.04);
      s.position.set(0, 0, 0.04);
      plate.add(s);
      frameG.add(plate);
    }
    // the key: a piece one step tall (or one picture), then what it is worth
    const key = decal(`= ${scale}`, '#1D1D1F', 1.2, 0.46, { weight: 800 });
    key.position.set(W() / 2 + 0.3, -BASE_D / 2 - 0.42, 0.01);
    const one = picture ? stamp(0, 0.2, false, 0.04) : mesh(box(BAR * 0.8, STEP * 0.8, 0.05, 0.05), phys(CATS[0].color, { roughness: 0.3, clearcoat: 0.8 }), false);
    one.position.set(W() / 2 - 0.62, -BASE_D / 2 - 0.42, 0.02);
    frameG.add(key, one);
    ctx.syncBounds?.(bounds());
  }
  const stampGeo = new Map();
  function stamp(i, r, half, depth = 0.1) {
    const key = `${i}:${r}:${half}:${depth}`;
    if (!stampGeo.has(key)) {
      let pts = stampPoints(CATS[i].shape, r);
      if (half) pts = leftHalf(pts);
      stampGeo.set(key, new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 4 }));
    }
    return mesh(stampGeo.get(key), phys(CATS[i].color, { roughness: 0.3, clearcoat: 0.8 }));
  }
  const yOf = (v) => (v / scale) * STEP;
  function drawCols() {
    colsG.traverse((o) => o !== colsG && o.geometry && ![...stampGeo.values()].includes(o.geometry) && o.geometry.dispose());
    colsG.clear();
    for (let i = 0; i < n; i++) {
      const v = vals[i],
        x = colX(i);
      if (!picture) {
        if (v) {
          const h = yOf(v);
          const bar = mesh(box(BAR, 0.6, h, Math.min(0.06, h / 3)), phys(CATS[i].color, { roughness: 0.3, clearcoat: 0.8 }));
          bar.position.set(x, BOARD_Y - 0.4, h / 2);
          bar.userData.col = i;
          colsG.add(bar);
        }
        // the white cap: grab it to raise or lower the bar
        const cap = mesh(box(BAR - 0.16, 0.66, 0.1, 0.05), phys(0xffffff, { roughness: 0.35, clearcoat: 0.6 }));
        cap.position.set(x, BOARD_Y - 0.4, yOf(v) + 0.05);
        cap.userData.col = i;
        colsG.add(cap);
      } else {
        // one picture per scale, standing up the column; a half picture for half of one
        const whole = Math.floor(v / scale),
          half = v % scale ? 1 : 0;
        for (let k = 0; k < whole + half; k++) {
          const s = stamp(i, STEP * 0.47, k === whole, 0.14);
          s.rotation.x = Math.PI / 2;
          s.position.set(x, BOARD_Y - 0.15, (k + 0.5) * STEP);
          s.userData.col = i;
          colsG.add(s);
        }
      }
      // the whole column takes a touch, so a near miss still moves it
      const pad = new THREE.Mesh(new THREE.BoxGeometry(CW * 0.95, 1, STEPS * STEP + 0.5), new THREE.MeshBasicMaterial({ visible: false }));
      pad.position.set(x, BOARD_Y - 0.4, (STEPS * STEP + 0.5) / 2);
      pad.userData.pick = { col: i };
      colsG.add(pad);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.58, 40), ink(0x007aff, 0.55));
    ring.position.set(colX(cursor), -0.55, 0.09);
    colsG.add(ring);
    // the record: each column's count over it
    recG.clear();
    if (record)
      for (let i = 0; i < n; i++) {
        const v = vals[i],
          top = picture ? Math.ceil(v / scale) * STEP : yOf(v);
        const t = decal(String(v), '#1D1D1F', 0.8, 0.46, { weight: 800 });
        t.rotation.x = Math.PI / 2;
        t.position.set(colX(i), BOARD_Y - 0.75, top + 0.35);
        recG.add(t);
      }
    readout($('scaleRead'), picture ? PICT : PIC.step, '= ' + scale, `Each ${picture ? 'picture' : 'step'} is worth ${scale}`);
    readout($('colsRead'), PIC.columns, n, `${n} columns`);
    $('scaleLess').disabled = scale === SCALES[0];
    $('scaleMore').disabled = scale === SCALES.at(-1);
    $('colsLess').disabled = n <= 2;
    $('colsMore').disabled = n >= CATS.length;
    $('viewBtn').setAttribute('aria-pressed', String(picture));
    $('viewBtn').setAttribute('aria-label', picture ? 'Bar graph' : 'Picture graph');
    $('recordBtn').setAttribute('aria-pressed', String(record));
    requestRender();
  }
  let liveTimer = 0;
  const say = (t) => (clearTimeout(liveTimer), (liveTimer = setTimeout(() => (live.textContent = t), 300)));
  const describe = (i) => `Column ${i + 1}: ${picture ? `${Math.floor(vals[i] / scale)}${vals[i] % scale ? ' and a half' : ''} pictures` : `${vals[i] / scale} steps`}` + (record ? `, ${vals[i]}.` : '.');
  function setVal(i, v) {
    v = snap(v, scale);
    if (v === vals[i]) return;
    vals[i] = v;
    buzz(3);
    drawCols();
    say(describe(i));
  }
  function act(id) {
    const si = SCALES.indexOf(scale);
    if (id === 'scale-' || id === 'scale+') {
      const next = SCALES[si + (id === 'scale+' ? 1 : -1)];
      // a smaller scale can't hold what is already graphed
      if (!next) return refuse(ctx, $(id === 'scale+' ? 'scaleMore' : 'scaleLess'));
      const stuck = vals.slice(0, n).flatMap((v, i) => (v > next * STEPS || v % unitOf(next) ? [i] : []));
      // the columns that don't fit the new step shake their heads
      if (stuck.length) return refuse(ctx, ...colsG.children.filter((m) => stuck.includes(m.userData.col)));
      scale = next;
    } else if (id === 'cols+') {
      if (n >= CATS.length) return;
      n++;
    } else if (id === 'cols-') {
      if (n <= 2) return;
      n--;
      vals[n] = 0;
      cursor = Math.min(cursor, n - 1);
    }
    buzz(6);
    buildFrame();
    drawCols();
    say(`Each ${picture ? 'picture' : 'step'} is ${scale}. ${n} columns.`);
  }
  $('scaleLess').onclick = () => act('scale-');
  $('scaleMore').onclick = () => act('scale+');
  $('colsLess').onclick = () => act('cols-');
  $('colsMore').onclick = () => act('cols+');
  $('viewBtn').onclick = () => ((picture = !picture), buildFrame(), drawCols(), buzz(6));
  $('recordBtn').onclick = () => ((record = !record), drawCols());
  $('clearBtn').onclick = () => (vals.fill(0), drawCols(), buzz(8), say('Empty.'));

  // ── POINTER ── a column follows the finger up and down its board
  const ptr = pointer(ctx);
  const plane = new THREE.Plane(new V3(0, 1, 0), -(BOARD_Y - 0.4));
  const heightAt = (x, y) => ptr.onPlane(x, y, plane)?.z;
  const grabAt = (x, y) => {
    const o = ptr.pick(x, y, colsG.children.filter((c) => c.userData.pick));
    return o ? { i: o.userData.pick.col } : null;
  };
  gestures(ctx, {
    slop: 3,
    grab: (e) => {
      const g = grabAt(e.clientX, e.clientY);
      if (g) cursor = g.i;
      return g;
    },
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    move: (g, e) => {
      const z = heightAt(e.clientX, e.clientY);
      if (z != null) setVal(g.i, (z / STEP) * scale);
    },
    tap: (g, e) => {
      const z = heightAt(e.clientX, e.clientY);
      if (z != null) setVal(g.i, (z / STEP) * scale);
      drawCols();
    },
  });
  on('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault?.();
      cursor = Math.max(0, Math.min(n - 1, cursor + (e.key === 'ArrowRight' ? 1 : -1)));
      drawCols();
      say(describe(cursor));
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault?.();
      setVal(cursor, vals[cursor] + (e.key === 'ArrowUp' ? unitOf(scale) : -unitOf(scale)));
    }
  });

  const bounds = () => new THREE.Box3(new V3(-1.1, -BASE_D / 2 - 0.7, -0.14), new V3(W() + 0.6, BOARD_Y + 0.1, STEPS * STEP + 0.7));
  buildFrame();
  drawCols();

  return {
    bounds,
    focusElevation: 0.55,
    // the axes' corner, where the count starts at 0
    zero: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    save: () => ({ n, scale, picture, record, cursor, vals: vals.slice(0, n) }),
    targets: () => {
      const t = {};
      for (let i = 0; i < n; i++) for (let k = 0; k <= STEPS; k++) t[`c${i}_${k}`] = new V3(colX(i), BOARD_Y - 0.4, k * STEP);
      return t;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
