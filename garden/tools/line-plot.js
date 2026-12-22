// Native Garden rebuild of apps/line-plot/index.html. A floor tool: catalog row ['line-plot', 'Line Plot', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (2.MD.9, 3.MD.4, 4.MD.4, 5.MD.2, 6.SP.4–5): a line plot shows how many of each
// measurement, in wholes and fractions of a whole. A steel number line lies on a ceramic strip, cut into
// wholes, halves, fourths or eighths. Tap above a tick and a stamped ✕ tile stacks there; tap the top
// tile of a stack to take it off. ‹ › change the cuts in each whole and the wholes on the line (a change
// that would strand a tile is refused). The box plot lays a box from quartile to quartile in front of
// the line, with whiskers to the ends and a bar at the median; the balance point sets a red fulcrum
// under the line at the mean. The eye reads the count, the total and the range, and with the box or
// the fulcrum out, the median and IQR or the mean and MAD.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V3, buzz, refuse, phys, porcelain, steel, mesh, box, decal, relabel, pointer, gestures, RECORD_CSS, EYE, CLEAR, button, glyph, FONT, readout, PIC, frac } from '../kit.js';

// Values are kept in eighths of a whole, so halves, fourths and eighths all share one scale.
export const CUTS = [1, 2, 4, 8],
  MAX_STACK = 12;
// whole units allow a long line; finer cuts keep it shorter so ticks stay tappable
export const MAX_WHOLES = { 1: 20, 2: 12, 4: 6, 8: 6 };
const L = 12; // the line's length, as the original fits its line to the screen
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
// 13 eighths → "1 5/8"
export function mixed(e, den = 8) {
  const w = Math.floor(e / den),
    r = e % den;
  if (!r) return String(w);
  const g = gcd(r, den),
    part = `${r / g}/${den / g}`;
  return w ? `${w} ${part}` : part;
}
const median = (a) => (a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2);
export const five = (a) => ({ lo: a[0], q1: median(a.slice(0, Math.floor(a.length / 2))), med: median(a), q3: median(a.slice(Math.ceil(a.length / 2))), hi: a[a.length - 1] });
export const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length;

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const BOX = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 8h3M11.5 8h3M1.5 5.5v5M14.5 5.5v5"/><rect x="4.5" y="5" width="7" height="6" rx="1"/><path d="M8 5v6"/></svg>';
  const MEAN = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 6h13"/><path d="M8 7.5l-3 5h6z"/></svg>';
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Cuts in each whole">
${button('cutsLess', 'Fewer cuts in each whole', glyph('‹'))}
<span class="lp-l" id="cutsRead"></span>
${button('cutsMore', 'More cuts in each whole', glyph('›'))}
</div>
<div class="tools" role="group" aria-label="Wholes on the line">
${button('wholesLess', 'Shorter line', glyph('‹'))}
<span class="lp-l" id="wholesRead"></span>
${button('wholesMore', 'Longer line', glyph('›'))}
</div>
<div class="tools" role="group" aria-label="View">
${button('boxBtn', 'Box plot', BOX, false)}
${button('meanBtn', 'Balance point', MEAN, false)}
${button('recordBtn', 'Show the count, total and range', EYE, false)}
${button('clearBtn', 'Take every mark off', CLEAR)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.lp-l { align-self: center; font: 700 13px ${FONT}; color: #3a3d42; min-width: 2.8em; text-align: center; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let cuts = 4,
    wholes = 2,
    record = false,
    cursor = 0,
    boxOn = false,
    meanOn = false;
  const counts = new Map(); // eighths → how many marks
  const ticks = () => wholes * cuts;
  const step = () => L / ticks();
  const eighthsAt = (k) => (k * 8) / cuts;
  const xOf = (e) => (e / 8) * cuts * step();
  const tile = () => Math.min(0.42, step() * 0.85);

  // ── THE LINE ──
  const lineG = new THREE.Group(),
    marksG = new THREE.Group(),
    sumG = new THREE.Group();
  group.add(lineG, marksG, sumG);
  const strip = mesh(box(L + 1.4, 4.6, 0.12, 0.08), porcelain(), false);
  strip.position.set(L / 2, -1.2, -0.06);
  strip.receiveShadow = true;
  group.add(strip);
  const rail = mesh(box(L + 0.5, 0.16, 0.1, 0.05), steel(), false);
  rail.position.set(L / 2, 0, 0.05);
  group.add(rail);
  const recTag = decal(' ', '#1D1D1F', 9, 0.5, { weight: 800 }),
    recTag2 = decal(' ', '#1D1D1F', 9, 0.44, { weight: 800 });
  recTag.position.set(L / 2, -2.45, 0.01);
  recTag2.position.set(L / 2, -2.95, 0.01);
  group.add(recTag, recTag2);
  const inkMat = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.4 });
  function buildLine() {
    lineG.traverse((o) => o !== lineG && o.geometry?.dispose());
    lineG.clear();
    const n = ticks(),
      s = step();
    // the line's own printing: every whole, and as many cuts as there is room for
    const longest = mixed(eighthsAt(n - 1)).length;
    let every = 1;
    while (every < cuts && s * every < longest * 0.2 + 0.12) every *= 2;
    // whole numbers thin out too when the line is long: every one, every other, or every fifth
    const wholeEvery = [1, 2, 5].find((w) => s * cuts * w >= String(wholes).length * 0.32 + 0.15) || 5;
    for (let k = 0; k <= n; k++) {
      const x = k * s,
        e = eighthsAt(k),
        whole = e % 8 === 0;
      const t = mesh(box(whole ? 0.05 : 0.03, whole ? 0.5 : 0.32, 0.04, 0.01), inkMat, false);
      t.position.set(x, 0, 0.11);
      lineG.add(t);
      if ((whole && (e / 8) % wholeEvery === 0) || (!whole && every < cuts && k % every === 0)) {
        const text = mixed(e);
        const d = decal(text, whole ? '#1D1D1F' : '#5A5D63', 0.22 * text.length + 0.2, whole ? 0.42 : 0.32, { weight: whole ? 800 : 600 });
        d.position.set(x, -0.55, 0.01);
        lineG.add(d);
      }
      // a column above each tick takes the touch
      const pad = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.3, s * 0.95), 0.8, MAX_STACK * 0.42 + 0.4), new THREE.MeshBasicMaterial({ visible: false }));
      pad.position.set(x, 0, (MAX_STACK * 0.42 + 0.4) / 2);
      pad.userData.pick = { k };
      lineG.add(pad);
    }
    readout($('cutsRead'), '', cuts === 1 ? 1 : frac(1, cuts), { 1: 'wholes', 2: 'halves', 4: 'fourths', 8: 'eighths' }[cuts]);
    readout($('wholesRead'), PIC.line, wholes, `0 to ${wholes}`);
    ctx.syncBounds?.(bounds());
  }
  const xTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#F4F6FB';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#2B4C8C';
    g.lineWidth = 14;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(34, 34);
    g.lineTo(94, 94);
    g.moveTo(94, 34);
    g.lineTo(34, 94);
    g.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const tileMats = [phys(0xf4f6fb, { roughness: 0.4, clearcoat: 0.5 }), new THREE.MeshPhysicalMaterial({ map: xTex, roughness: 0.4, clearcoat: 0.5 })];
  let tileGeo = null,
    tileSize = 0;
  function drawMarks() {
    marksG.clear();
    const T = tile();
    if (T !== tileSize) (tileGeo = new RoundedBoxGeometry(T * 0.92, T * 0.92, T * 0.92, 2, T * 0.12)), (tileSize = T);
    // the ✕ faces the viewer and the sky
    const mats = [tileMats[0], tileMats[0], tileMats[0], tileMats[1], tileMats[1], tileMats[0]];
    for (const [e, c] of counts)
      for (let i = 0; i < c; i++) {
        const m = mesh(tileGeo, mats);
        m.position.set(xOf(e), 0, 0.1 + T / 2 + i * T);
        m.userData.pick = { k: Math.round((e * cuts) / 8), top: i === c - 1 };
        m.userData.at = e;
        marksG.add(m);
      }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.26, 32), new THREE.MeshBasicMaterial({ color: 0x007aff, transparent: true, opacity: 0.6 }));
    ring.position.set(cursor * step(), 0.42, 0.012);
    marksG.add(ring);
    drawSummary();
    drawRecord();
    ctx.syncBounds?.(bounds());
    $('cutsLess').disabled = cuts === CUTS[0];
    $('cutsMore').disabled = cuts === CUTS.at(-1);
    $('wholesLess').disabled = wholes <= 1;
    $('wholesMore').disabled = wholes >= MAX_WHOLES[cuts];
    for (const [id, onOff] of [['boxBtn', boxOn], ['meanBtn', meanOn], ['recordBtn', record]]) $(id).setAttribute('aria-pressed', String(onOff));
    requestRender();
  }
  // ── SHAPE OF THE DATA ──
  function data() {
    const a = [];
    for (const [e, c] of [...counts].sort((p, q) => p[0] - q[0])) for (let i = 0; i < c; i++) a.push(e);
    return a;
  }
  function drawSummary() {
    sumG.traverse((o) => o !== sumG && o.geometry?.dispose());
    sumG.clear();
    const a = data();
    // the box plot lies in front of the numbers: whiskers to the ends, a box from quartile to quartile, a bar at the median
    if (boxOn && a.length >= 2) {
      const f = five(a),
        y = -1.6,
        bar = (x0, x1, yy, w, color) => {
          const m = mesh(box(Math.max(0.02, Math.abs(x1 - x0)), w, 0.05, 0.01), new THREE.MeshStandardMaterial({ color, roughness: 0.4 }), false);
          m.position.set((x0 + x1) / 2, yy, 0.03);
          sumG.add(m);
        };
      bar(xOf(f.lo), xOf(f.q1), y, 0.05, 0x3a3d42);
      bar(xOf(f.q3), xOf(f.hi), y, 0.05, 0x3a3d42);
      bar(xOf(f.lo) - 0.025, xOf(f.lo) + 0.025, y, 0.32, 0x3a3d42);
      bar(xOf(f.hi) - 0.025, xOf(f.hi) + 0.025, y, 0.32, 0x3a3d42);
      const bx = mesh(box(Math.max(0.04, xOf(f.q3) - xOf(f.q1)), 0.42, 0.06, 0.03), phys(0xe7eeff, { roughness: 0.4 }), false);
      bx.position.set((xOf(f.q1) + xOf(f.q3)) / 2, y, 0.03);
      sumG.add(bx);
      for (const [x0, x1] of [[xOf(f.q1), xOf(f.q3)]]) {
        bar(x0, x1, y + 0.21, 0.04, 0x4169e1);
        bar(x0, x1, y - 0.21, 0.04, 0x4169e1);
        bar(x0 - 0.02, x0 + 0.02, y, 0.46, 0x4169e1);
        bar(x1 - 0.02, x1 + 0.02, y, 0.46, 0x4169e1);
      }
      bar(xOf(f.med) - 0.035, xOf(f.med) + 0.035, y, 0.46, 0x4169e1);
    }
    // the mean is the balance point: a red fulcrum stands just behind the line, its point at the mean
    if (meanOn && a.length) {
      // a flat red wedge in front of the numbers, pointing up a red hairline to the mean on the line
      const red = phys(0xdc143c, { roughness: 0.3, clearcoat: 0.8 });
      const shape = new THREE.Shape([new THREE.Vector2(-0.28, -0.42), new THREE.Vector2(0.28, -0.42), new THREE.Vector2(0, 0)]);
      const f = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }), red);
      f.position.set(xOf(mean(a)), -0.82, 0.005);
      const hair = mesh(box(0.03, 0.68, 0.02, 0.005), red, false);
      hair.position.set(xOf(mean(a)), -0.48, 0.012);
      sumG.add(hair);
      sumG.add(f);
    }
  }
  function stats() {
    let n = 0,
      total = 0,
      lo = Infinity,
      hi = -Infinity;
    for (const [e, c] of counts) (n += c), (total += e * c), (lo = Math.min(lo, e)), (hi = Math.max(hi, e));
    return { n, total, lo, hi };
  }
  function recordText() {
    const { n, total, lo, hi } = stats();
    if (!n) return ['', ''];
    const a = data(),
      d = (v) => String(+(v / 8).toFixed(2));
    const extra = [];
    if (boxOn && a.length >= 2) {
      const f = five(a);
      extra.push(`median ${d(f.med)}  IQR ${d(f.q3 - f.q1)}`);
    }
    if (meanOn && a.length) {
      const m = mean(a);
      extra.push(`mean ${d(m)}  MAD ${d(a.reduce((p, q) => p + Math.abs(q - m), 0) / a.length)}`);
    }
    return [`✕ ${n}    total ${mixed(total)}    ${mixed(lo)} to ${mixed(hi)}`, extra.join('    ')];
  }
  function drawRecord() {
    const [one, two] = recordText();
    recTag.visible = record && !!one;
    recTag2.visible = record && !!two;
    if (recTag.visible) relabel(recTag, one, '#1D1D1F', { weight: 800 });
    if (recTag2.visible) relabel(recTag2, two, '#4169E1', { weight: 800 });
  }
  let liveTimer = 0;
  function announce(extra) {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      const { n, total, lo, hi } = stats();
      live.textContent = (extra ? extra + ' ' : '') + (n ? `${n} marks.` + (record ? ` Total ${mixed(total)}, from ${mixed(lo)} to ${mixed(hi)}.` : '') : 'No marks.');
    }, 350);
  }
  // the tiles standing in the way of a change, to shake
  const tilesOf = (stuck) => marksG.children.filter((m) => m.userData.at !== undefined && stuck(m.userData.at));
  function add(k) {
    const e = eighthsAt(k),
      c = counts.get(e) || 0;
    if (c >= MAX_STACK) return refuse(ctx, ...tilesOf((t) => t === e));
    counts.set(e, c + 1);
    buzz(5);
    drawMarks();
    announce(`${mixed(e)}: ${c + 1}.`);
  }
  function remove(k) {
    const e = eighthsAt(k),
      c = counts.get(e) || 0;
    if (!c) return;
    if (c === 1) counts.delete(e);
    else counts.set(e, c - 1);
    buzz(3);
    drawMarks();
    announce(`${mixed(e)}: ${c - 1}.`);
  }
  function recut(id) {
    const ci = CUTS.indexOf(cuts);
    if (id === 'cuts-' || id === 'cuts+') {
      const next = CUTS[ci + (id === 'cuts+' ? 1 : -1)];
      if (!next) return refuse(ctx, $(id === 'cuts+' ? 'cutsMore' : 'cutsLess'));
      // fewer cuts can't drop marks that sit between the new ticks
      if (next < cuts && [...counts.keys()].some((e) => e % (8 / next))) return refuse(ctx, ...tilesOf((e) => e % (8 / next)));
      if (wholes > MAX_WHOLES[next]) return refuse(ctx, $('cutsMore'));
      const e = eighthsAt(cursor);
      cuts = next;
      cursor = Math.round((e * cuts) / 8);
    } else if (id === 'wholes+') {
      if (wholes >= MAX_WHOLES[cuts]) return;
      wholes++;
    } else {
      if (wholes <= 1) return refuse(ctx, $('wholesLess'));
      const past = tilesOf((e) => e > (wholes - 1) * 8);
      if (past.length) return refuse(ctx, ...past);
      wholes--;
      cursor = Math.min(cursor, ticks());
    }
    buzz(6);
    buildLine();
    drawMarks();
  }
  $('cutsLess').onclick = () => recut('cuts-');
  $('cutsMore').onclick = () => recut('cuts+');
  $('wholesLess').onclick = () => recut('wholes-');
  $('wholesMore').onclick = () => recut('wholes+');
  $('boxBtn').onclick = () => ((boxOn = !boxOn), drawMarks(), buzz(6));
  $('meanBtn').onclick = () => ((meanOn = !meanOn), drawMarks(), buzz(6));
  $('recordBtn').onclick = () => ((record = !record), drawMarks(), announce());
  $('clearBtn').onclick = () => (counts.clear(), drawMarks(), announce(), buzz(8));

  // ── POINTER ── a tap above a tick adds a mark; a tap on the top mark of a stack takes it off
  const ptr = pointer(ctx);
  const grabAt = (x, y) => {
    // marks first: the invisible column pads enclose them
    const o = ptr.pick(x, y, marksG.children.filter((m) => m.userData.pick)) || ptr.pick(x, y, lineG.children.filter((m) => m.userData.pick));
    return o ? { ...o.userData.pick } : null;
  };
  gestures(ctx, {
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: () => false,
    tap: (g) => {
      cursor = g.k;
      if (g.top) remove(g.k);
      else add(g.k);
    },
  });
  on('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault?.();
      cursor = Math.max(0, Math.min(ticks(), cursor + (e.key === 'ArrowRight' ? 1 : -1)));
      drawMarks();
      live.textContent = `${mixed(eighthsAt(cursor))}: ${counts.get(eighthsAt(cursor)) || 0}.`;
    } else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp') e.preventDefault?.(), add(cursor);
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === 'ArrowDown') e.preventDefault?.(), remove(cursor);
  });

  // the box grows with the tallest stack, so the view and anything docked on top follow the marks
  const bounds = () => new THREE.Box3(new V3(-0.7, -3.5, -0.12), new V3(L + 0.7, 1.1, 0.3 + tile() * Math.max(2, ...counts.values())));
  buildLine();
  drawMarks();
  announce();

  return {
    bounds,
    focusElevation: 0.75,
    // 0 on the line
    zero: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    save: () => ({ cuts, wholes, cursor, box: boxOn, mean: meanOn, record, marks: Object.fromEntries([...counts].sort((a, b) => a[0] - b[0]).map(([e, c]) => [mixed(e), c])), text: recordText() }),
    targets: () => {
      const t = {};
      for (let k = 0; k <= ticks(); k++) {
        const c = counts.get(eighthsAt(k)) || 0;
        t['k' + k] = new V3(k * step(), 0, 0.1 + tile() * (c + 1.6));
        if (c) t['top' + k] = new V3(k * step(), 0, 0.1 + tile() * (c - 0.5));
      }
      return t;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
