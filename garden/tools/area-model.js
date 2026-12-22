// Native Garden rebuild of apps/area-model/index.html. A floor tool:
// catalog row ['area-model', 'Area Model', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (5.NF.4b, 5.NF.6): multiplying fractions is finding an area. A porcelain mat holds a
// unit square in a metal frame, with three more wholes ghosted beside it, so either factor can run to 2.
// A whole is as long as the Fraction Bars' whole bar (about 41 cm, a litre bar's length), so the two
// tools share one whole. The first factor rides a bead along the back track and tints whole columns;
// the second rides the left track and tints whole rows. Every cut of each factor runs across the mat,
// and where the two tints cross, outlined, is the product: 2/3 × 3/4 covers 6 of the 12 small pieces in
// a whole. Drag a bead from cut to cut; ‹ and › cut each whole into fewer or more parts (2 to 12), and
// the bead keeps as close as it can to where it was.
import * as THREE from 'three';
import { DISK_DEPTH, ONE_VOLUME } from '../units.js';
import { fractionColor } from '../math-things-fractions.js';
import { V3, buzz, refuse, phys, matte, mesh, box, decal, relabel, pointer, gestures, RECORD_CSS, EYE, CLEAR, button, glyph, FONT, readout, frac } from '../kit.js';

export const DENS = [2, 3, 4, 5, 6, 8, 10, 12];
export const MAX = 2;
// The Fraction Bars' whole (fraction-lab.js): a bar of one litre, 8 : 1.2 long to tall.
export const S = Math.sqrt(ONE_VOLUME / DISK_DEPTH / (8 / 1.2)) * (8 / 1.2);
const START = { a: { n: 2, d: 3 }, b: { n: 3, d: 4 } };
const TRACK = 0.7; // tracks stand this far off the mat
export function product(a, b) {
  return { n: a.n * b.n, d: a.d * b.d };
}
export function recut(f, dir) {
  const next = DENS[DENS.indexOf(f.d) + dir];
  if (!next) return null;
  return { n: Math.min(MAX * next, Math.round((f.n / f.d) * next)), d: next };
}
export function line(a, b) {
  const p = product(a, b);
  if (a.d === 10 && b.d === 10) return `${(a.n / 10).toFixed(1)} × ${(b.n / 10).toFixed(1)} = ${(p.n / 100).toFixed(2)}`;
  return `${a.n}/${a.d} × ${b.n}/${b.d} = ${p.n}/${p.d}`;
}

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Across the top">
${button('aLess', 'Fewer cuts in each whole, across the top', glyph('‹'))}
<span class="am-d" id="aRead"></span>
${button('aMore', 'More cuts in each whole, across the top', glyph('›'))}
</div>
<div class="tools" role="group" aria-label="Down the side">
${button('bLess', 'Fewer cuts in each whole, down the side', glyph('‹'))}
<span class="am-d" id="bRead"></span>
${button('bMore', 'More cuts in each whole, down the side', glyph('›'))}
</div>
<div class="tools" role="group" aria-label="View">
${button('recordBtn', 'Show the factors and the product', EYE, false)}
${button('clearBtn', 'Start over', CLEAR)}
</div>
</div>
<div class="record kit off" id="record"><div class="rec" id="rec"></div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.am-d { align-self: center; font: 700 14px ${FONT}; min-width: 2.2em; text-align: center; color: #3a3d42; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  const f = { a: { ...START.a }, b: { ...START.b } };
  const state = { record: false };
  const val = (s) => f[s].n / f[s].d;
  const NAMES = { 2: 'halves', 3: 'thirds', 4: 'fourths', 5: 'fifths', 6: 'sixths', 8: 'eighths', 10: 'tenths', 12: 'twelfths' };

  // ── THE MAT ── x runs across from the left edge, y runs from the back edge toward the viewer (−y)
  const L = MAX * S;
  const matMat = phys(0xf7f6f3, { roughness: 0.5, clearcoat: 0.3 });
  const firstMat = phys(0xffffff, { roughness: 0.4, clearcoat: 0.6 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xd5d7db, metalness: 0.65, roughness: 0.35 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xe8e9ec, metalness: 0.5, roughness: 0.3 });
  const lineMat = (o) => new THREE.LineBasicMaterial({ color: 0x3c3e44, transparent: true, opacity: o });
  const base = mesh(box(L + 0.3, L + 0.3, 0.08, 0.04), matMat, false);
  base.position.set(L / 2, -L / 2, -0.04);
  group.add(base);
  const frame = mesh(box(S + 0.24, S + 0.24, 0.05, 0.04), frameMat, false);
  frame.position.set(S / 2, -S / 2, -0.015);
  const first = mesh(new THREE.PlaneGeometry(S, S), firstMat, false);
  first.position.set(S / 2, -S / 2, 0.012);
  group.add(frame, first);
  const tints = new THREE.Group(),
    lines = new THREE.Group();
  group.add(tints, lines);
  const tintA = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.62, depthWrite: false, roughness: 0.6 }));
  const tintB = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.62, depthWrite: false, roughness: 0.6 }));
  tintA.renderOrder = 2;
  tintB.renderOrder = 3;
  tints.add(tintA, tintB);
  // the product's edge: a dark inlaid band, wide enough to see from across the room
  const outline = new THREE.Group();
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.5 });
  const edges = [0, 1, 2, 3].map(() => mesh(new THREE.BoxGeometry(1, 1, 0.012), edgeMat, false));
  outline.add(...edges);
  group.add(outline);
  const BAND = 0.05;

  // ── TRACKS AND BEADS ──
  const tracks = new THREE.Group();
  group.add(tracks);
  const railA = mesh(box(L + 0.2, 0.16, 0.14, 0.06), railMat);
  railA.position.set(L / 2, TRACK, 0.07);
  const railB = mesh(box(0.16, L + 0.2, 0.14, 0.06), railMat);
  railB.position.set(-TRACK, -L / 2, 0.07);
  tracks.add(railA, railB);
  const threadA = mesh(box(1, 0.1, 0.05, 0.02), new THREE.MeshStandardMaterial({ roughness: 0.5 }), false);
  const threadB = mesh(box(0.1, 1, 0.05, 0.02), new THREE.MeshStandardMaterial({ roughness: 0.5 }), false);
  tracks.add(threadA, threadB);
  const notches = new THREE.Group();
  tracks.add(notches);
  const beadMat = phys(0xdcdde0, { metalness: 0.85, roughness: 0.26 });
  const beadA = mesh(new THREE.SphereGeometry(0.28, 32, 20), beadMat);
  const beadB = mesh(new THREE.SphereGeometry(0.28, 32, 20), beadMat);
  beadA.userData.pick = { bead: 'a' };
  beadB.userData.pick = { bead: 'b' };
  // fingertip pads, so a bead is easy to catch
  for (const b of [beadA, beadB]) b.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), new THREE.MeshBasicMaterial({ visible: false })));
  group.add(beadA, beadB);
  const tagA = decal(' ', '#3A3D42', 0.9, 0.36, { weight: 800 }),
    tagB = decal(' ', '#3A3D42', 0.9, 0.36, { weight: 800 });
  const prodTag = decal(' ', '#1D1D1F', 4.5, 0.5, { weight: 800 });
  group.add(tagA, tagB, prodTag);

  function draw() {
    const a = val('a'),
      b = val('b');
    const ca = fractionColor(f.a.d),
      cb = fractionColor(f.b.d);
    // the first factor tints columns as tall as the wholes the second reaches; the second, rows as wide as the first's
    const tallB = Math.max(1, Math.ceil(b - 1e-9)),
      wideA = Math.max(1, Math.ceil(a - 1e-9));
    tintA.material.color.set(ca);
    tintA.visible = a > 0;
    tintA.scale.set(Math.max(1e-4, a * S), tallB * S, 1);
    tintA.position.set((a * S) / 2, -(tallB * S) / 2, 0.02);
    tintB.material.color.set(cb);
    tintB.visible = b > 0;
    tintB.scale.set(wideA * S, Math.max(1e-4, b * S), 1);
    tintB.position.set((wideA * S) / 2, -(b * S) / 2, 0.024);
    // cuts and wholes
    lines.clear();
    const cut = [],
      whole = [];
    for (let k = 1; k < MAX * f.a.d; k++) if (k % f.a.d) cut.push(new V3((k * S) / f.a.d, 0, 0.03), new V3((k * S) / f.a.d, -L, 0.03));
    for (let k = 1; k < MAX * f.b.d; k++) if (k % f.b.d) cut.push(new V3(0, -(k * S) / f.b.d, 0.03), new V3(L, -(k * S) / f.b.d, 0.03));
    for (let k = 1; k < MAX; k++) whole.push(new V3(k * S, 0, 0.031), new V3(k * S, -L, 0.031), new V3(0, -k * S, 0.031), new V3(L, -k * S, 0.031));
    lines.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cut), lineMat(0.3)), new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(whole), lineMat(0.6)));
    // the unit square's edge, heavier
    const sq = [0, 0, S, 0, S, 0, S, -S, S, -S, 0, -S, 0, -S, 0, 0];
    const pts = [];
    for (let i = 0; i < sq.length; i += 2) pts.push(new V3(sq[i], sq[i + 1], 0.032));
    lines.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat(0.95)));
    // the product: where the two cross, outlined
    if (a > 0 && b > 0) {
      const w = a * S,
        h = b * S,
        z = 0.04;
      edges[0].scale.set(w + BAND, BAND, 1);
      edges[0].position.set(w / 2, 0, z);
      edges[1].scale.set(w + BAND, BAND, 1);
      edges[1].position.set(w / 2, -h, z);
      edges[2].scale.set(BAND, h + BAND, 1);
      edges[2].position.set(0, -h / 2, z);
      edges[3].scale.set(BAND, h + BAND, 1);
      edges[3].position.set(w, -h / 2, z);
      outline.visible = true;
    } else outline.visible = false;
    // notches on the tracks: big at each whole, small at each cut
    notches.clear();
    for (let k = 0; k <= MAX * f.a.d; k++) {
      const big = k % f.a.d === 0;
      const n = mesh(box(0.04, big ? 0.5 : 0.32, 0.02, 0.008), frameMat, false);
      n.position.set((k * S) / f.a.d, TRACK, 0.145);
      notches.add(n);
    }
    for (let k = 0; k <= MAX * f.b.d; k++) {
      const big = k % f.b.d === 0;
      const n = mesh(box(big ? 0.5 : 0.32, 0.04, 0.02, 0.008), frameMat, false);
      n.position.set(-TRACK, -(k * S) / f.b.d, 0.145);
      notches.add(n);
    }
    // the tinted thread shows how much of each track the factor takes
    threadA.material.color.set(ca);
    threadA.scale.x = Math.max(1e-4, a * S);
    threadA.position.set((a * S) / 2, TRACK, 0.15);
    threadB.material.color.set(cb);
    threadB.scale.y = Math.max(1e-4, b * S);
    threadB.position.set(-TRACK, -(b * S) / 2, 0.15);
    beadA.position.set(a * S, TRACK, 0.3);
    beadB.position.set(-TRACK, -b * S, 0.3);
    // the record: each factor rides with its bead; the product sits under the mat
    relabel(tagA, `${f.a.n}/${f.a.d}`, '#3A3D42', { weight: 800 });
    tagA.position.set(a * S, TRACK + 0.8, 0.02);
    relabel(tagB, `${f.b.n}/${f.b.d}`, '#3A3D42', { weight: 800 });
    tagB.position.set(-TRACK - 0.75, -b * S, 0.02);
    relabel(prodTag, line(f.a, f.b), '#1D1D1F', { weight: 800 });
    prodTag.position.set(L / 2, -L - 0.55, 0.02);
    for (const t of [tagA, tagB, prodTag]) t.visible = state.record;
    readout($('aRead'), '', frac(1, f.a.d), NAMES[f.a.d]);
    readout($('bRead'), '', frac(1, f.b.d), NAMES[f.b.d]);
    $('aLess').disabled = f.a.d === DENS[0];
    $('aMore').disabled = f.a.d === DENS[DENS.length - 1];
    $('bLess').disabled = f.b.d === DENS[0];
    $('bMore').disabled = f.b.d === DENS[DENS.length - 1];
    $('rec').innerHTML = `<span>${line(f.a, f.b)}</span>`;
    $('record').classList.toggle('off', !state.record);
    $('recordBtn').setAttribute('aria-pressed', String(state.record));
    requestRender();
  }
  function announce() {
    clearTimeout(announce.t);
    announce.t = setTimeout(() => {
      const { a, b } = f;
      live.textContent =
        `Across: ${a.n} of ${a.d} parts. Down: ${b.n} of ${b.d} parts. The overlap is ${a.n * b.n} of the ${a.d * b.d} small pieces in each whole` + (state.record ? `: ${line(a, b)}.` : '.');
    }, 400);
  }
  function change(side, dir) {
    const r = recut(f[side], dir);
    if (!r) return refuse(ctx, $(side + (dir > 0 ? 'More' : 'Less')));
    f[side] = r;
    buzz(6);
    draw();
    announce();
  }
  $('aLess').onclick = () => change('a', -1);
  $('aMore').onclick = () => change('a', 1);
  $('bLess').onclick = () => change('b', -1);
  $('bMore').onclick = () => change('b', 1);
  $('recordBtn').onclick = () => ((state.record = !state.record), draw(), announce());
  $('clearBtn').onclick = () => {
    f.a = { ...START.a };
    f.b = { ...START.b };
    draw();
    announce();
    buzz(8);
  };

  // ── POINTER ── drag a bead along its track from cut to cut; a tap on the mat moves the nearer bead there
  const ptr = pointer(ctx);
  function setFrom(side, p) {
    const d = f[side].d;
    const raw = side === 'a' ? p.x / S : -p.y / S;
    const n = Math.max(0, Math.min(MAX * d, Math.round(raw * d)));
    if (n === f[side].n) return;
    f[side].n = n;
    buzz(n % d === 0 ? 8 : 3);
    draw();
  }
  gestures(ctx, {
    slop: 2,
    grab: (e) => {
      const o = ptr.pick(e.clientX, e.clientY, [beadA, beadB]);
      if (o) return { side: o.userData.pick.bead };
      const p = ptr.onZ(e.clientX, e.clientY, 0.02);
      if (p && p.x >= 0 && p.x <= L && p.y <= 0 && p.y >= -L) return { mat: p };
      return null;
    },
    move: (g, e) => {
      if (!g.side) return;
      const p = ptr.onZ(e.clientX, e.clientY, 0.3);
      if (p) setFrom(g.side, p);
    },
    drop: (g) => g.side && announce(),
    tap: (g) => {
      if (!g.mat) return;
      // a tap inside the mat sets both factors to reach that corner
      setFrom('a', g.mat);
      setFrom('b', g.mat);
      announce();
    },
  });
  // ← → move the top bead a cut, ↑ ↓ the side bead; with Shift they change the cuts.
  on('keydown', (e) => {
    const k = { ArrowRight: ['a', 1], ArrowLeft: ['a', -1], ArrowDown: ['b', 1], ArrowUp: ['b', -1] }[e.key];
    if (!k) return;
    e.preventDefault();
    const [side, step] = k;
    if (e.shiftKey) return change(side, step);
    const d = f[side].d;
    f[side].n = Math.max(0, Math.min(MAX * d, f[side].n + step));
    draw();
    announce();
  });

  draw();

  return {
    bounds: () => new THREE.Box3(new V3(-TRACK - 1.3, -L - 1.0, -0.08), new V3(L + 0.3, TRACK + 0.9, 0.6)),
    focusElevation: 1.05,
    // the unit square's corner, where both factors start: zero meets zero
    zero: () => new V3(0, 0, 0),
    directTap: (x, y) => !!ptr.pick(x, y, [beadA, beadB]) || !!(() => {
      const p = ptr.onZ(x, y, 0.02);
      return p && p.x >= 0 && p.x <= L && p.y <= 0 && p.y >= -L;
    })(),
    save: () => ({ a: { ...f.a }, b: { ...f.b }, product: product(f.a, f.b), record: state.record, whole: S }),
    targets: () => {
      const t = { beadA: beadA.position.clone(), beadB: beadB.position.clone() };
      for (let k = 0; k <= MAX * Math.max(f.a.d, f.b.d); k++) {
        t['a' + k] = new V3((k * S) / f.a.d, TRACK, 0.3);
        t['b' + k] = new V3(-TRACK, -(k * S) / f.b.d, 0.3);
      }
      // points on the mat, in wholes across and down from the shared corner
      t.mat11 = new V3(S, -S, 0.02);
      t.matHalf = new V3(S / 2, -S / 2, 0.02);
      t.mat32 = new V3(1.5 * S, -0.5 * S, 0.02);
      return t;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
