// Native Garden rebuild of apps/color-sorter/index.html. A floor tool: catalog row ['color-sorter', 'Color Sorter', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (K.MD.3, 1.MD.4): sort objects into categories, count each, and put the categories
// in order by count. A ceramic dish holds a well of mixed glass beads in the middle and clear tubes around
// its far side, one for each colour, each with a coloured foot, so no tube stands between a child and the beads. Drag a bead into the tube of its own
// colour and it drops in and stacks; a bead let go anywhere else rolls back into the well. When every
// bead is sorted, the tubes come free: stand them in the rack beside the dish, from fewest to most. A
// tube in its right place gets a gold ring on top of the rack; a wrong one shakes its head. When all are
// right the rings light up in turn and a check appears in front of each. (Gold, because two of the tubes are red and green.) The tubes then make a bar graph of the sort. 3 to 5 colours, 6 up to 7 beads a colour.
import * as THREE from 'three';
import { V3, buzz, refuse, phys, porcelain, mesh, box, decal, pointer, gestures, scatter, reduced, RECORD_CSS, CLEAR, button, glyph, FONT, readout, PIC } from '../kit.js';

export const COLORS = { red: '#DC143C', blue: '#4169E1', yellow: '#FFD700', green: '#4CBB17', orange: '#FF9F0A' };
export const BASE = Object.keys(COLORS);
export const MAX_PER_COLOR = 7;
const BEAD_R = 0.24;
const TUBE_R = 0.32,
  TUBE_H = MAX_PER_COLOR * 2 * BEAD_R + 0.45;
const DISH_R = 3.5,
  WELL_R = 2.1, // room for 35 beads side by side
  RING_R = 2.65;
const RACK = { left: 3.25, gap: 1.05, top: 0.3, seat: 0.14 }; // its left end clears the tubes round the dish; a tube's foot sits `seat` up, in its hole
const rackMid = (n) => Math.max(5.6, RACK.left + (n * RACK.gap + 0.5) / 2);
// how many beads of each colour: at least one each, the rest spread at random, never more than 7 a colour
export function makePool(colors, total, rand = Math.random) {
  const counts = new Array(colors).fill(1);
  let rem = total - colors;
  while (rem > 0) {
    const i = Math.floor(rand() * colors);
    if (counts[i] < MAX_PER_COLOR) counts[i]++, rem--;
  }
  const pool = [];
  BASE.slice(0, colors).forEach((c, i) => {
    for (let k = 0; k < counts[i]; k++) pool.push(c);
  });
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}
// drop a tube into the rack at i: the others close up around it, in order
export function insertAt(slots, i, tube) {
  const out = slots.slice();
  const at = out.indexOf(tube);
  if (at > -1) out[at] = null;
  if (!out[i]) return (out[i] = tube), out;
  const order = [...out.slice(0, i).filter(Boolean), tube, ...out.slice(i).filter(Boolean)].slice(0, out.length);
  return out.map((_, k) => order[k] ?? null);
}

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Colours">
${button('fewerColors', 'Fewer colours', glyph('‹'))}
<span class="cs-l" id="colorRead"></span>
${button('moreColors', 'More colours', glyph('›'))}
</div>
<div class="tools" role="group" aria-label="Beads">
${button('fewerBeads', 'Fewer beads', glyph('‹'))}
<span class="cs-l" id="beadRead"></span>
${button('moreBeads', 'More beads', glyph('›'))}
</div>
<div class="tools" role="group" aria-label="Round">${button('resetBtn', 'A new mix of beads', CLEAR)}</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.cs-l { align-self: center; font: 700 13px ${FONT}; color: #3a3d42; min-width: 3.4em; text-align: center; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let nColors = 4,
    nBeads = 16,
    rand = Math.random;
  let beads = [], // { color, m, tube: null | tube, x, y }
    tubes = [], // { color, m, count, home: {x, y}, slot: null | i }
    slots = [],
    phase = 1,
    done = false,
    checks = [],
    glowAt = 0;

  // ── THE DISH AND THE RACK ──
  const dish = mesh(new THREE.CylinderGeometry(DISH_R, DISH_R * 0.96, 0.16, 96).rotateX(Math.PI / 2), porcelain(), false);
  dish.position.z = -0.08;
  dish.receiveShadow = true;
  const well = mesh(new THREE.CylinderGeometry(WELL_R, WELL_R, 0.02, 72).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe4ddd2, roughness: 0.7 }), false);
  well.position.z = 0.002;
  well.receiveShadow = true;
  group.add(dish, well);
  const rackG = new THREE.Group();
  group.add(rackG);
  const wood = phys(0x6f4a2c, { roughness: 0.45, clearcoat: 0.5 }); // walnut, so gold shows on it
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transmission: 0.0, transparent: true, opacity: 0.22, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide });
  const beadMats = Object.fromEntries(BASE.map((c) => [c, phys(COLORS[c], { roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.06 })]));
  const beadGeo = new THREE.SphereGeometry(BEAD_R, 24, 16);
  const beadsG = new THREE.Group(),
    tubesG = new THREE.Group(),
    fx = new THREE.Group();
  group.add(beadsG, tubesG, fx);
  const rackX = (i) => rackMid(nColors) + (i - (nColors - 1) / 2) * RACK.gap;
  function buildRack() {
    rackG.clear();
    const w = nColors * RACK.gap + 0.5;
    const plank = mesh(box(w, 1.7, RACK.top, 0.1), wood);
    plank.position.set(rackMid(nColors), -0.25, RACK.top / 2);
    rackG.add(plank);
    checks = [];
    for (let i = 0; i < nColors; i++) {
      const hole = new THREE.Mesh(new THREE.CircleGeometry(TUBE_R + 0.05, 32), new THREE.MeshStandardMaterial({ color: 0x2e1d10, roughness: 0.8 }));
      hole.position.set(rackX(i), 0, RACK.top + 0.002);
      rackG.add(hole);
      const check = decal('✓', '#FFD60A', 0.62, 0.62, { weight: 900 });
      check.position.set(rackX(i), -0.76, RACK.top + 0.006);
      check.visible = false;
      rackG.add(check);
      checks.push(check);
    }
  }
  function tubeMesh(color) {
    const g = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(TUBE_R, TUBE_R, TUBE_H, 32, 1, true).rotateX(Math.PI / 2), glass);
    wall.position.z = TUBE_H / 2;
    wall.renderOrder = 3;
    const foot = mesh(new THREE.CylinderGeometry(TUBE_R + 0.04, TUBE_R + 0.06, 0.16, 32).rotateX(Math.PI / 2), phys(COLORS[color], { roughness: 0.3, clearcoat: 0.8 }));
    foot.position.z = 0.08;
    const lip = mesh(new THREE.TorusGeometry(TUBE_R, 0.025, 8, 32), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.1, transparent: true, opacity: 0.5 }), false);
    lip.position.z = TUBE_H;
    // a gold ring that rests on top of the rack, round the tube
    const glow = new THREE.Mesh(new THREE.TorusGeometry(TUBE_R + 0.125, 0.05, 12, 48), new THREE.MeshBasicMaterial({ color: 0xffd60a, toneMapped: false }));
    glow.position.z = RACK.top - RACK.seat + 0.05;
    glow.visible = false;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(TUBE_R + 0.25, TUBE_R + 0.25, TUBE_H, 12).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false }));
    pad.position.z = TUBE_H / 2;
    g.add(wall, foot, lip, glow, pad);
    g.userData.glow = glow;
    return g;
  }
  const beadZ = (k) => 0.16 + BEAD_R + k * 2 * BEAD_R;

  // ── A ROUND ──
  function newRound() {
    for (const b of beads) beadsG.remove(b.m);
    for (const t of tubes) tubesG.remove(t.m);
    fx.clear();
    beads = [];
    tubes = [];
    phase = 1;
    done = false;
    slots = new Array(nColors).fill(null);
    buildRack();
    BASE.slice(0, nColors).forEach((c, i) => {
      // from the dish's left side round the back to its right: the front stays open over the beads
      const a = Math.PI * 1.08 - (Math.PI * 1.16 * i) / (nColors - 1);
      const t = { color: c, count: 0, home: { x: Math.cos(a) * RING_R, y: Math.sin(a) * RING_R }, slot: null };
      t.m = tubeMesh(c);
      t.m.position.set(t.home.x, t.home.y, 0);
      t.m.userData.pick = { tube: t };
      tubesG.add(t.m);
      tubes.push(t);
    });
    const pool = makePool(nColors, nBeads, rand);
    scatter(nBeads, WELL_R - BEAD_R - 0.05, 2 * BEAD_R, rand).forEach((p, i) => {
      const c = pool[i];
      const b = { color: c, tube: null, x: p.x, y: p.y };
      b.m = mesh(beadGeo, beadMats[c]);
      b.m.position.set(p.x, p.y, BEAD_R + 0.01);
      b.m.userData.pick = { bead: b };
      beadsG.add(b.m);
      beads.push(b);
    });
    readout($('colorRead'), PIC.colors, nColors, `${nColors} colours`);
    readout($('beadRead'), PIC.bead, nBeads, `${nBeads} beads`);
    $('fewerColors').disabled = nColors <= 3;
    $('moreColors').disabled = nColors >= 5;
    $('fewerBeads').disabled = nBeads <= 6;
    $('moreBeads').disabled = nBeads >= nColors * MAX_PER_COLOR;
    live.textContent = `${nBeads} beads in ${nColors} colours to sort.`;
    ctx.syncBounds?.(bounds());
    requestRender();
  }
  const sorted = () => beads.filter((b) => b.tube).length;
  function intoTube(b, t) {
    b.tube = t;
    b.m.position.set(t.m.position.x, t.m.position.y, beadZ(t.count));
    t.count++;
    buzz(6);
    if (sorted() === beads.length) {
      phase = 2;
      buzz([8, 40, 8]);
      live.textContent = 'All sorted. Stand the tubes in the rack, from fewest to most.';
    } else live.textContent = `${t.count} ${t.color}.`;
  }
  // beads ride in their tube
  const carry = (t) => beads.filter((b) => b.tube === t).forEach((b, k) => b.m.position.set(t.m.position.x, t.m.position.y, t.m.position.z + beadZ(k)));
  const order = () => tubes.map((t) => t.count).sort((a, b) => a - b);
  function placeTubes() {
    for (const t of tubes) {
      t.slot = slots.indexOf(t);
      if (t.slot < 0) t.slot = null;
      if (t.slot != null) t.m.position.set(rackX(t.slot), 0, RACK.seat);
      else t.m.position.set(t.home.x, t.home.y, 0);
      carry(t);
    }
    // a tube in its right place gets its gold ring
    const want = order();
    for (const t of tubes) t.m.userData.glow.visible = t.slot != null && t.count === want[t.slot];
    const right = slots.every((t, i) => t && t.count === want[i]);
    if (right && !done) {
      done = true;
      glowAt = performance.now();
      buzz([10, 60, 10, 60, 20]);
      live.textContent = 'In order, fewest to most: ' + slots.map((t) => `${t.count} ${t.color}`).join(', ') + '.';
      if (reduced()) checks.forEach((c) => (c.visible = true));
    }
    requestRender();
  }
  const slotNear = (p) => {
    if (!p || Math.abs(p.y) > 1.4 || p.x < rackX(0) - 0.9 || p.x > rackX(nColors - 1) + 0.9) return -1;
    let best = 0;
    for (let i = 1; i < nColors; i++) if (Math.abs(p.x - rackX(i)) < Math.abs(p.x - rackX(best))) best = i;
    return best;
  };
  function step(which, d) {
    if (which === 'colors') {
      nColors = Math.max(3, Math.min(5, nColors + d));
      nBeads = Math.min(nBeads, nColors * MAX_PER_COLOR);
    } else nBeads = Math.max(6, Math.min(nColors * MAX_PER_COLOR, nBeads + d));
    buzz(4);
    newRound();
  }
  $('fewerColors').onclick = () => step('colors', -1);
  $('moreColors').onclick = () => step('colors', 1);
  $('fewerBeads').onclick = () => step('beads', -1);
  $('moreBeads').onclick = () => step('beads', 1);
  $('resetBtn').onclick = () => (buzz(8), newRound());

  // ── POINTER ── beads to tubes while sorting; tubes to the rack once all are sorted
  const ptr = pointer(ctx);
  function grabAt(x, y) {
    if (done) return null;
    if (phase === 1) {
      const o = ptr.pick(x, y, beads.filter((b) => !b.tube).map((b) => b.m));
      return o ? { bead: o.userData.pick.bead } : null;
    }
    const o = ptr.pick(x, y, tubes.map((t) => t.m));
    return o ? { tube: o.userData.pick.tube } : null;
  }
  gestures(ctx, {
    slop: 4,
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: (g) => {
      if (g.tube) {
        slots = slots.map((t) => (t === g.tube ? null : t));
        g.tube.slot = null;
      }
    },
    move: (g, e) => {
      const p = ptr.onZ(e.clientX, e.clientY, g.bead ? 0.9 : 0.6);
      if (!p) return;
      g.at = p;
      if (g.bead) g.bead.m.position.set(p.x, p.y, 0.9);
      else {
        g.tube.m.position.set(p.x, p.y, 0.6);
        carry(g.tube);
      }
      requestRender();
    },
    drop: (g) => {
      const p = g.at;
      if (g.bead) {
        const t = p && tubes.find((t) => Math.hypot(t.m.position.x - p.x, t.m.position.y - p.y) < TUBE_R + 0.45);
        if (t && t.color === g.bead.color) return intoTube(g.bead, t), requestRender();
        // anywhere else it rolls back to its own place in the well, which no other bead takes
        g.bead.m.position.set(g.bead.x, g.bead.y, BEAD_R + 0.01);
        // the wrong tube shakes its head, with everything already in it
        if (t) refuse(ctx, t.m, ...beads.filter((b) => b.tube === t).map((b) => b.m));
        return requestRender();
      }
      const i = slotNear(p);
      if (i > -1) (slots = insertAt(slots, i, g.tube)), buzz(6);
      placeTubes();
      if (g.tube.slot != null && !g.tube.m.userData.glow.visible) refuse(ctx, g.tube.m, ...beads.filter((b) => b.tube === g.tube).map((b) => b.m));
    },
    tap: () => {},
  });
  // R starts a new round
  on('keydown', (e) => {
    if (e.key === 'r' || e.key === 'R') newRound();
  });

  const bounds = () => new THREE.Box3(new V3(-DISH_R - 0.3, -DISH_R - 0.3, -0.16), new V3(rackX(nColors - 1) + 0.9, DISH_R + 0.3, TUBE_H + 0.5));
  newRound();

  return {
    bounds,
    focusElevation: 1.0,
    // the middle of the dish
    pivot: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    tick(now) {
      if (!done || reduced() || !glowAt) return false;
      // the rack lights up one tube at a time, left to right: its ring swells and its check appears
      const t = now - glowAt;
      slots.forEach((tube, i) => {
        const k = (t - i * 520) / 520;
        if (k > 0) checks[i].visible = true;
        tube.m.userData.glow.scale.setScalar(1 + 0.14 * Math.sin(Math.min(1, Math.max(0, k)) * Math.PI));
      });
      if (t > slots.length * 520) return (glowAt = 0), true;
      return true;
    },
    save: () => ({
      colors: nColors,
      beads: nBeads,
      phase,
      done,
      sorted: sorted(),
      tubes: tubes.map((t) => ({ color: t.color, count: t.count, slot: t.slot })),
      rack: slots.map((t) => (t ? t.color : null)),
    }),
    targets: () => {
      const t = {};
      beads.forEach((b, i) => (t['b' + i] = b.m.position.clone()));
      // a tube is aimed at where a held bead is carried (0.9 up), or where a held tube rides (0.6)
      tubes.forEach((tb) => (t['t_' + tb.color] = tb.m.position.clone().setZ(phase === 1 ? 0.9 : 0.6)));
      for (let i = 0; i < nColors; i++) t['rack' + i] = new V3(rackX(i), 0, 0.6);
      return t;
    },
    // tests can pass their own random numbers
    useRandom: (fn) => ((rand = fn), newRound()),
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
