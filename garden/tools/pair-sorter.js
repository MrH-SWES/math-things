// Native Garden rebuild of apps/pair-sorter/index.html. A floor tool: catalog row ['pair-sorter', 'Pair Sorter', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (2.OA.3): a number is even when its objects all pair up, and odd when one is left
// over. A porcelain mat holds a dish of crimson beads (1 to 20, eleven to start) and a ring of ten pair
// pills, each with two dimples. Drag the beads into the pills, two to a pill; a full pill glows gold and
// holds its pair. When every bead is sorted (with an odd count, the last one waiting alone in a pill),
// two plaques rise in front: all paired, or one left over. Choose the right one, and the pairs lay out
// in two rows on a board, one bead of each pair above the other, the leftover beside them, with the
// skip count over the columns (2, 4, 6 … +1) and the sentence 11 = 5 + 5 + 1.
import * as THREE from 'three';
import { V3, buzz, refuse, phys, porcelain, mesh, box, decal, relabel, pointer, gestures, tweens, scatter, RECORD_CSS, CLEAR, button, glyph, FONT, readout, PIC } from '../kit.js';

export const PAIR_SLOTS = 10;
const BEAD_R = 0.26;
const DISH_R = 1.9, // room for twenty beads side by side
  RING_R = 3.1;
const BOARD = { y: -5.6, top: -5.0, bottom: -6.0, spacing: 0.95 };
export const slotAt = (i) => {
  const a = Math.PI / 2 - (2 * Math.PI * i) / PAIR_SLOTS; // the first pill at the far side, then clockwise
  return { x: Math.cos(a) * RING_R, y: Math.sin(a) * RING_R, a };
};
export const sentence = (n) => {
  const p = Math.floor(n / 2);
  return n % 2 ? `${n} = ${p} + ${p} + 1` : `${n} = ${p} + ${p}`;
};

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const SPLIT = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="4" cy="4.5" r="1.5"/><circle cx="8" cy="4.5" r="1.5"/><circle cx="12" cy="4.5" r="1.5"/><circle cx="4" cy="11.5" r="1.5"/><circle cx="8" cy="11.5" r="1.5"/><circle cx="12" cy="11.5" r="1.5"/></svg>';
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Beads">
${button('fewer', 'Fewer beads', glyph('‹'))}
<span class="ps-l" id="countRead"></span>
${button('more', 'More beads', glyph('›'))}
</div>
<div class="tools" role="group" aria-label="Pairs">
${button('splitBtn', 'Lay the pairs out in two rows', SPLIT)}
${button('resetBtn', 'Start over', CLEAR)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.ps-l { align-self: center; font: 700 13px ${FONT}; color: #3a3d42; min-width: 3.4em; text-align: center; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let count = 11,
    beads = [], // { m, slot: null | index, home: its own place in the dish }
    slots = [], // { m, beads: [] }
    complete = false,
    split = false,
    rand = Math.random;
  const tw = tweens();

  // ── THE MAT, THE DISH AND THE PILLS ──
  const matMesh = mesh(new THREE.CylinderGeometry(RING_R + 0.95, RING_R + 0.95, 0.12, 96).rotateX(Math.PI / 2), porcelain(), false);
  matMesh.position.z = -0.06;
  matMesh.receiveShadow = true;
  const dish = mesh(new THREE.CylinderGeometry(DISH_R, DISH_R * 0.92, 0.12, 64).rotateX(Math.PI / 2), phys(0xe9e2d6, { roughness: 0.6, clearcoat: 0.3 }), false);
  dish.position.z = 0.02;
  dish.receiveShadow = true;
  group.add(matMesh, dish);
  const pillGeo = box(1.25, 0.66, 0.1, 0.3);
  const pillMat = () => phys(0xf6f3ee, { roughness: 0.5, clearcoat: 0.4 });
  for (let i = 0; i < PAIR_SLOTS; i++) {
    const s = slotAt(i);
    const m = mesh(pillGeo, pillMat(), false);
    m.position.set(s.x, s.y, 0.04);
    m.rotation.z = s.a + Math.PI / 2;
    m.receiveShadow = true;
    for (const dx of [-0.3, 0.3]) {
      const dimple = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), new THREE.MeshStandardMaterial({ color: 0xd9d2c6, roughness: 0.7 }));
      dimple.position.set(dx, 0, 0.051);
      m.add(dimple);
    }
    const glow = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.74, 48).scale(1, 0.62, 1), new THREE.MeshBasicMaterial({ color: 0xffd60a, transparent: true, opacity: 0.75 }));
    glow.position.z = 0.052;
    glow.scale.x = 1.05;
    glow.visible = false;
    m.add(glow);
    m.userData.glow = glow;
    group.add(m);
    slots.push({ m, beads: [] });
  }
  const beadGeo = new THREE.SphereGeometry(BEAD_R, 28, 18);
  const beadMat = phys(0xdc143c, { roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 });
  const beadsG = new THREE.Group();
  group.add(beadsG);
  // where a bead sits in a pill: its first bead left, its second right
  const seatIn = (si, k) => {
    const s = slotAt(si),
      t = new V3(Math.cos(s.a + Math.PI / 2), Math.sin(s.a + Math.PI / 2), 0);
    return new V3(s.x, s.y, 0.09 + BEAD_R).addScaledVector(t, k ? 0.3 : -0.3);
  };

  // ── THE CHOICE AND THE PROOF ──
  const choiceG = new THREE.Group();
  group.add(choiceG);
  function plaqueTex(odd) {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 200;
    const g = c.getContext('2d');
    g.fillStyle = '#FBFAF6';
    g.fillRect(0, 0, 320, 200);
    g.fillStyle = 'rgba(29,29,31,0.08)';
    for (const y of [60, 140]) g.beginPath(), g.roundRect(30, y - 24, 220, 48, 24), g.fill();
    g.fillStyle = '#DC143C';
    const dot = (x, y) => (g.beginPath(), g.arc(x, y, 18, 0, 7), g.fill());
    for (let k = 0; k < 3; k++) dot(70 + k * 70, 60);
    for (let k = 0; k < (odd ? 2 : 3); k++) dot(70 + k * 70, 140);
    if (odd) dot(280, 100);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const plaques = ['even', 'odd'].map((kind, i) => {
    const m = mesh(box(2.4, 1.5, 0.16, 0.14), phys(0xffffff, { roughness: 0.4, clearcoat: 0.6 }));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.375), new THREE.MeshStandardMaterial({ map: plaqueTex(kind === 'odd'), roughness: 0.6 }));
    face.position.z = 0.081;
    m.add(face);
    m.position.set(i ? 1.5 : -1.5, -RING_R - 1.9, 0.08);
    m.userData.pick = { choice: kind };
    m.userData.kind = kind;
    choiceG.add(m);
    return m;
  });
  choiceG.visible = false;
  const proofG = new THREE.Group();
  group.add(proofG);
  const board = mesh(box(11, 2.9, 0.14, 0.12), phys(0xb98552, { roughness: 0.45, clearcoat: 0.5 }), false);
  board.position.set(0, BOARD.y, -0.07);
  board.receiveShadow = true;
  proofG.add(board);
  for (const y of [BOARD.top, BOARD.bottom]) {
    const groove = mesh(box(9.4, 0.12, 0.02, 0.05), new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 0.7 }), false);
    groove.position.set(-0.5, y - BEAD_R * 0.1, 0.005);
    proofG.add(groove);
  }
  const dock = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 32).rotateX(Math.PI / 2), phys(0xfff3b8, { roughness: 0.4 }), false);
  dock.position.set(4.7, BOARD.y, 0.02);
  proofG.add(dock);
  const chips = new THREE.Group(),
    equation = decal(' ', '#1D1D1F', 5, 0.7, { weight: 800 });
  equation.position.set(0, BOARD.y - 2.1, 0.02);
  proofG.add(chips, equation);
  proofG.visible = false;

  // ── STATE ──
  function build() {
    complete = split = false;
    choiceG.visible = proofG.visible = false;
    for (const b of beads) beadsG.remove(b.m);
    beads = [];
    slots.forEach((s) => (s.beads = []));
    for (const { x, y } of scatter(count, DISH_R - BEAD_R - 0.06, 2 * BEAD_R, rand)) {
      const b = { slot: null, m: mesh(beadGeo, beadMat), home: new V3(x, y, 0.08 + BEAD_R) };
      b.m.position.copy(b.home);
      b.m.userData.pick = { bead: b };
      beadsG.add(b.m);
      beads.push(b);
    }
    paint();
    readout($('countRead'), PIC.bead, count, `${count} bead${count === 1 ? '' : 's'}`);
    $('fewer').disabled = count <= 1;
    $('more').disabled = count >= 20;
    live.textContent = `${count} beads in the dish.`;
  }
  function paint() {
    slots.forEach((s) => {
      const g = s.m.userData.glow;
      g.visible = !split && s.beads.length > 0;
      g.material.color.set(s.beads.length === 2 ? 0xffd60a : complete ? 0xffd60a : 0xc7c7cc);
      g.material.opacity = s.beads.length === 2 ? 0.8 : complete ? 0.95 : 0.5;
      s.m.material.color.set(complete && s.beads.length === 1 ? 0xfff6cc : 0xf6f3ee);
    });
    $('splitBtn').disabled = !complete || split;
    requestRender();
  }
  const isLocked = (b) => complete || (b.slot != null && slots[b.slot].beads.length === 2);
  function detach(b) {
    if (b.slot == null) return;
    const s = slots[b.slot];
    s.beads = s.beads.filter((x) => x !== b);
    s.beads.forEach((x, k) => tw.add(x.m, seatIn(b.slot, k), 160));
    b.slot = null;
  }
  function addTo(b, si) {
    const s = slots[si];
    s.beads.push(b);
    b.slot = si;
    tw.add(b.m, seatIn(si, s.beads.length - 1), 180);
    buzz(s.beads.length === 2 ? 10 : 4);
  }
  function check() {
    const paired = slots.reduce((n, s) => n + (s.beads.length === 2 ? 2 : 0), 0);
    const waiting = slots.filter((s) => s.beads.length === 1).length;
    const loose = beads.filter((b) => b.slot == null).length;
    const odd = count % 2 === 1;
    // with an odd count, the last bead has to be sorted into an empty pill before the choice comes
    if (loose === 0 && paired === (odd ? count - 1 : count) && waiting === (odd ? 1 : 0)) {
      complete = true;
      choiceG.visible = true;
      plaques.forEach((p) => p.scale.setScalar(1));
      live.textContent = 'Every bead is sorted. All paired, or one left over?';
      buzz([8, 40, 8]);
    }
    paint();
  }
  function choose(kind) {
    if (!complete || split) return;
    const right = count % 2 ? 'odd' : 'even';
    if (kind !== right) {
      refuse(ctx, plaques.find((p) => p.userData.kind === kind));
      live.textContent = 'Look again at the pills.';
      return;
    }
    buzz(25);
    splitPairs();
  }
  function splitPairs() {
    if (!complete || split) return;
    split = true;
    choiceG.visible = false;
    proofG.visible = true;
    const pairs = slots.filter((s) => s.beads.length === 2).map((s) => s.beads);
    const n = pairs.length,
      sp = Math.min(BOARD.spacing, 8.6 / Math.max(1, n)),
      start = -0.5 - ((Math.max(1, n) - 1) * sp) / 2;
    pairs.forEach((p, i) => {
      tw.add(p[0].m, new V3(start + i * sp, BOARD.top, BEAD_R), 300 + i * 55);
      tw.add(p[1].m, new V3(start + i * sp, BOARD.bottom, BEAD_R), 300 + i * 55);
    });
    const left = beads.filter((b) => b.slot == null || slots[b.slot].beads.length === 1);
    dock.visible = left.length > 0;
    if (left.length) tw.add(left[0].m, new V3(4.7, BOARD.y, BEAD_R + 0.04), 300 + n * 55 + 160);
    // the skip count over the columns, and +1 over the leftover
    chips.clear();
    for (let v = 2; v <= n * 2; v += 2) {
      const c = decal(String(v), '#3A3D42', 0.7, 0.5, { weight: 800 });
      c.position.set(start + (v / 2 - 1) * sp, BOARD.top + 0.72, 0.02);
      chips.add(c);
    }
    if (count % 2) {
      const c = decal('+1', '#B8860B', 0.7, 0.5, { weight: 800 });
      c.position.set(4.7, BOARD.top + 0.72, 0.02);
      chips.add(c);
    }
    relabel(equation, sentence(count), '#1D1D1F', { weight: 800 });
    live.textContent = sentence(count).replace('=', 'equals') + '.';
    ctx.syncBounds?.(bounds());
    paint();
  }
  $('fewer').onclick = () => ((count = Math.max(1, count - 1)), build(), buzz(4));
  $('more').onclick = () => ((count = Math.min(20, count + 1)), build(), buzz(4));
  $('splitBtn').onclick = splitPairs;
  $('resetBtn').onclick = () => (build(), buzz(8));

  // ── POINTER ──
  const ptr = pointer(ctx);
  function grabAt(x, y) {
    if (complete && !split) {
      const o = ptr.pick(x, y, plaques);
      if (o) return { choice: o.userData.pick.choice };
    }
    if (split) return null;
    const o = ptr.pick(x, y, beads.filter((b) => !isLocked(b)).map((b) => b.m));
    return o ? { bead: o.userData.pick.bead } : null;
  }
  const nearestOpen = (p) => {
    let best = -1,
      bd = Infinity;
    slots.forEach((s, i) => {
      if (s.beads.length >= 2) return;
      const q = slotAt(i),
        d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < bd) (bd = d), (best = i);
    });
    return bd < 1.1 ? best : -1;
  };
  gestures(ctx, {
    slop: 4,
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: (g) => {
      if (g.choice) return false;
      detach(g.bead);
    },
    move: (g, e) => {
      const p = ptr.onZ(e.clientX, e.clientY, 0.7);
      if (!p) return;
      g.at = p;
      g.bead.m.position.copy(p);
      requestRender();
    },
    drop: (g) => {
      const i = g.at ? nearestOpen(g.at) : -1;
      if (i > -1) addTo(g.bead, i);
      else tw.add(g.bead.m, g.bead.home, 220); // back to its own place, which no other bead takes
      check();
    },
    tap: (g) => g.choice && choose(g.choice),
  });
  // E and O choose; Space lays out the rows; R starts over
  on('keydown', (e) => {
    if (e.key === 'e' || e.key === 'E') choose('even');
    else if (e.key === 'o' || e.key === 'O') choose('odd');
    else if (e.key === ' ') e.preventDefault?.(), splitPairs();
    else if (e.key === 'r' || e.key === 'R') build();
  });

  const bounds = () => new THREE.Box3(new V3(-RING_R - 1.1, split ? BOARD.y - 2.6 : -RING_R - 2.9, -0.14), new V3(split ? 5.6 : RING_R + 1.1, RING_R + 1.1, 1));
  build();

  return {
    bounds,
    focusElevation: 1.15,
    // the middle of the dish
    pivot: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    tick: (now) => tw.tick(now),
    save: () => ({
      count,
      complete,
      split,
      pills: slots.map((s) => s.beads.length),
      loose: beads.filter((b) => b.slot == null).length,
      sentence: split ? sentence(count) : null,
    }),
    targets: () => {
      const t = {};
      beads.forEach((b, i) => (t['b' + i] = b.m.position.clone()));
      // the loose beads still in the dish, topmost first, so a drag picks the one it aims at
      beads.filter((b) => b.slot == null).sort((a, b) => b.m.position.z - a.m.position.z).forEach((b, k) => (t['loose' + k] = b.m.position.clone()));
      for (let i = 0; i < PAIR_SLOTS; i++) {
        const s = slotAt(i);
        t['pill' + i] = new V3(s.x, s.y, 0.7);
      }
      t.even = plaques[0].position.clone().setZ(0.16);
      t.odd = plaques[1].position.clone().setZ(0.16);
      return t;
    },
    useRandom: (fn) => ((rand = fn), build()),
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
