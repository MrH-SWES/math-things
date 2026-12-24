// Native Garden rebuild of apps/spinner-dice/index.html. A floor tool: catalog row ['spinner-dice', 'Spinner & Dice', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (K.CC, 1.OA, 2.OA games; 7.SP chance): three kinds of number maker on one felt tray,
// up to four at a time. A number cube tumbles and lands showing its number on top (dots 1–6, or
// numerals 1–6, 4–9 or 0–9). A spinner of 2 to 10 coloured sections spins its arrow and stops inside a
// section, never on a line. A deck of cards (0–10, 0–20, 1–100 or 1–120) deals the top card face up
// beside it; an empty deck is shuffled again. Tap a maker to use it; ‹ and › on its knob plate step
// through its settings; × puts it away. Roll all uses every maker at once, and the eye adds them up.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V3, buzz, refuse, phys, aluminium, mesh, box, decal, relabel, textTexture, pointer, gestures, reduced, RECORD_CSS, EYE, CLEAR, button, glyph, FONT } from '../kit.js';

export const KINDS = {
  spinner: [2, 3, 4, 5, 6, 8, 10].map((n) => ({ n, faces: n === 10 ? [...Array(10).keys()] : [...Array(n)].map((_, i) => i + 1) })),
  cube: [{ dots: true, faces: [1, 2, 3, 4, 5, 6] }, { faces: [1, 2, 3, 4, 5, 6] }, { faces: [4, 5, 6, 7, 8, 9] }, { faces: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] }],
  cards: [[0, 10], [0, 20], [1, 100], [1, 120]].map(([a, b]) => ({ a, b, faces: [...Array(b - a + 1)].map((_, i) => a + i) })),
};
const SEG = ['#DC143C', '#4169E1', '#4CBB17', '#FF9F0A', '#7B00FF', '#00A3A3', '#E8559B', '#8B6A58', '#64D2FF', '#C99A12'];
export const MAX_DEVICES = 4;
const SLOT = 3.3; // each maker's place on the tray
const DIE = 1.2,
  SPIN_R = 1.25,
  CARD = { w: 1.15, d: 1.6 };
const KNOB_Y = -1.85;
export const sum = (vals) => (vals.length > 1 ? `${vals.join(' + ')} = ${vals.reduce((a, b) => a + b, 0)}` : vals.length ? String(vals[0]) : '');

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const SPIN = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 8l3.5-3.5"/><path d="M8 2v6h6"/></svg>';
  const CUBE = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="2.2"/><circle cx="5.6" cy="5.6" r=".8"/><circle cx="8" cy="8" r=".8"/><circle cx="10.4" cy="10.4" r=".8"/></svg>';
  const CARDS = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="7.5" height="10.5" rx="1.4"/><rect x="6.5" y="2" width="7.5" height="10.5" rx="1.4"/></svg>';
  const ROLL = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8a5 5 0 0 1 9-3"/><path d="M12.5 2v3.2H9.3"/><path d="M13 8a5 5 0 0 1-9 3"/><path d="M3.5 14v-3.2h3.2"/></svg>';
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Add a number maker">
${button('addSpinner', 'Add a spinner', SPIN)}
${button('addCube', 'Add a number cube', CUBE)}
${button('addCards', 'Add a deck of cards', CARDS)}
</div>
<div class="tools" role="group" aria-label="Tray">
${button('rollBtn', 'Use every number maker', ROLL)}
${button('recordBtn', 'Add up the numbers', EYE, false)}
${button('clearBtn', 'Start over with two cubes', CLEAR)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let devices = [],
    nextId = 1,
    record = false,
    rand = Math.random;
  const pickOf = (arr) => arr[Math.floor(rand() * arr.length)];

  // ── THE TRAY ── it grows and shrinks with the makers on it, two places at least
  const trayG = new THREE.Group();
  group.add(trayG);
  const feltMat = new THREE.MeshStandardMaterial({ color: 0x2e6b4f, roughness: 0.95 }),
    wood = phys(0x8a5a33, { roughness: 0.45, clearcoat: 0.5 });
  let trayW = 0;
  function buildTray() {
    const w = Math.max(2, devices.length) * SLOT + 0.6;
    if (w === trayW) return;
    trayW = w;
    trayG.traverse((o) => o !== trayG && o.geometry?.dispose());
    trayG.clear();
    const felt = mesh(box(trayW, 5.3, 0.08, 0.05), feltMat, false);
    felt.position.set(0, -0.55, 0);
    felt.receiveShadow = true;
    trayG.add(felt);
    // a wooden rim around the felt, standing a little proud of it
    for (const [rw, d, x, y] of [[trayW + 0.6, 0.3, 0, 2.25], [trayW + 0.6, 0.3, 0, -3.35], [0.3, 5.9, trayW / 2 + 0.15, -0.55], [0.3, 5.9, -trayW / 2 - 0.15, -0.55]]) {
      const r = mesh(box(rw, d, 0.26, 0.1), wood);
      r.position.set(x, y, 0.05);
      trayG.add(r);
    }
    const under = mesh(box(trayW + 0.6, 5.9, 0.1, 0.05), wood, false);
    under.position.set(0, -0.55, -0.08);
    trayG.add(under);
    ctx.syncBounds?.(bounds());
  }
  const bounds = () => new THREE.Box3(new V3(-trayW / 2 - 0.3, -3.5, -0.26), new V3(trayW / 2 + 0.3, 2.4, 2.2));
  const sumTag = decal(' ', '#FFFFFF', 6, 0.7, { weight: 800 });
  sumTag.position.set(0, -2.85, 0.05);
  sumTag.visible = false;
  group.add(sumTag);
  const devG = new THREE.Group();
  group.add(devG);

  // ── MAKERS ──
  const pipSpots = { 1: [[2, 2]], 2: [[1, 1], [3, 3]], 3: [[1, 1], [2, 2], [3, 3]], 4: [[1, 1], [3, 1], [1, 3], [3, 3]], 5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]], 6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]] };
  const faceTex = new Map();
  function dieFace(v, dots) {
    const key = (dots ? 'd' : 'n') + v;
    if (faceTex.has(key)) return faceTex.get(key);
    let t;
    if (dots) {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const g = c.getContext('2d');
      g.fillStyle = '#FBFAF6';
      g.fillRect(0, 0, 256, 256);
      g.fillStyle = '#1D1D1F';
      for (const [x, y] of pipSpots[v] || []) g.beginPath(), g.arc((x * 256) / 4, (y * 256) / 4, 22, 0, 7), g.fill();
      t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
    } else t = textTexture(String(v), '#1D1D1F', { w: 256, h: 256, bg: '#FBFAF6', fill: 0.62 });
    faceTex.set(key, t);
    return t;
  }
  function spinnerTex(n) {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d'),
      R = 250,
      m = 256;
    for (let i = 0; i < n; i++) {
      // section i runs clockwise from the top, as the original draws it
      const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / n,
        a1 = a0 + (2 * Math.PI) / n,
        am = (a0 + a1) / 2;
      g.beginPath();
      g.moveTo(m, m);
      g.arc(m, m, R, a0, a1);
      g.closePath();
      g.fillStyle = SEG[i];
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 4;
      g.stroke();
      g.fillStyle = '#fff';
      g.font = `800 ${Math.round(Math.min(90, 300 / n + 34))}px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(KINDS.spinner.find((k) => k.n === n).faces[i]), m + R * 0.66 * Math.cos(am), m + R * 0.66 * Math.sin(am));
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const dieGeo = new RoundedBoxGeometry(DIE, DIE, DIE, 4, 0.16);
  const knobGeo = box(0.72, 0.72, 0.16, 0.14);
  const knobMat = aluminium();
  function knob(d, act, x, label) {
    const k = mesh(knobGeo, knobMat);
    k.position.set(x, KNOB_Y, 0.12);
    const t = decal(label, '#3A3D42', 0.5, 0.5, { weight: 800 });
    t.position.z = 0.081;
    k.add(t);
    k.userData.pick = { d, act };
    return k;
  }
  const pip = new THREE.MeshBasicMaterial({ color: 0xffffff });
  function fiveDots() {
    const g = new THREE.Group();
    for (const [x, y] of [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]]) {
      const m = mesh(new THREE.CircleGeometry(0.052, 20), pip, false);
      m.position.set(x * 0.13, y * 0.13, 0);
      g.add(m);
    }
    return g;
  }
  function settingLabel(d) {
    if (d.kind === 'spinner') return String(KINDS.spinner[d.set].n);
    if (d.kind === 'cube') { const k = KINDS.cube[d.set]; return k.dots ? '' : `${k.faces[0]}–${k.faces.at(-1)}`; }
    const k = KINDS.cards[d.set];
    return `${k.a}–${k.b}`;
  }
  function build(d) {
    if (d.g) devG.remove(d.g);
    const g = new THREE.Group();
    d.g = g;
    g.position.x = d.x ?? 0;
    // the knob plate: ‹ setting › and × to put it away
    const plate = mesh(box(SLOT - 0.3, 0.86, 0.08, 0.06), phys(0xd5d8dd, { metalness: 0.4, roughness: 0.45 }), false);
    plate.position.set(0, KNOB_Y, 0.04);
    g.add(plate);
    // the setting in figures: how many parts, or the lowest and highest number; a dotted cube shows dots
    const text = settingLabel(d);
    const lab = text ? decal(text, '#FFFFFF', 1.2, 0.42, { weight: 800 }) : fiveDots();
    lab.position.set(-0.2, KNOB_Y, 0.125);
    lab.renderOrder = 2;
    const labBack = mesh(box(1.15, 0.5, 0.04, 0.08), new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.5 }), false);
    labBack.position.set(-0.2, KNOB_Y, 0.1);
    g.add(labBack, lab);
    if (d.set > 0) g.add(knob(d, '-', -1.2, '‹'));
    if (d.set < KINDS[d.kind].length - 1) g.add(knob(d, '+', 0.78, '›'));
    g.add(knob(d, 'x', 1.4, '×'));
    if (d.kind === 'cube') {
      const k = KINDS.cube[d.set];
      d.body = new THREE.Mesh(dieGeo, Array.from({ length: 6 }, () => new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6 })));
      d.body.castShadow = true;
      paintDie(d, d.value, k);
      d.body.position.set(0, 0, DIE / 2 + 0.05);
      d.body.quaternion.setFromAxisAngle(new V3(0, 0, 1), d.yaw ?? 0.3);
      d.body.userData.pick = { d, act: 'go' };
      g.add(d.body);
    } else if (d.kind === 'spinner') {
      const k = KINDS.spinner[d.set];
      const base = mesh(new THREE.CylinderGeometry(SPIN_R + 0.12, SPIN_R + 0.16, 0.14, 64).rotateX(Math.PI / 2), aluminium());
      base.position.z = 0.07;
      const face = new THREE.Mesh(new THREE.CircleGeometry(SPIN_R, 64), new THREE.MeshStandardMaterial({ map: spinnerTex(k.n), roughness: 0.5 }));
      face.position.z = 0.145;
      face.receiveShadow = true;
      g.add(base, face);
      d.arrow = new THREE.Group();
      const shape = new THREE.Shape([new THREE.Vector2(0, SPIN_R * 0.86), new THREE.Vector2(0.11, 0), new THREE.Vector2(0, -SPIN_R * 0.22), new THREE.Vector2(-0.11, 0)]);
      const arrow = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.01, bevelSegments: 1 }), phys(0x2b2d31, { metalness: 0.6, roughness: 0.3 }));
      arrow.position.z = 0.17;
      const hub = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 24).rotateX(Math.PI / 2), aluminium());
      hub.position.z = 0.23;
      d.arrow.add(arrow, hub);
      d.arrow.rotation.z = (-(d.angle ?? 0) * Math.PI) / 180;
      g.add(d.arrow);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(SPIN_R + 0.2, SPIN_R + 0.2, 0.6, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false }));
      pad.position.z = 0.3;
      pad.userData.pick = { d, act: 'go' };
      g.add(pad);
    } else {
      const k = KINDS.cards[d.set],
        left = d.deck ? d.deck.length : k.faces.length;
      // the stack thins as cards are drawn; the drawn card lies face up beside it
      const h = 0.04 + (0.36 * left) / k.faces.length;
      const back = mesh(new RoundedBoxGeometry(CARD.w, CARD.d, h, 2, 0.02), phys(0x4169e1, { roughness: 0.45, clearcoat: 0.4 }));
      back.position.set(-0.7, 0, 0.04 + h / 2);
      back.userData.pick = { d, act: 'go' };
      g.add(back);
      if (d.value != null) {
        d.card = mesh(new RoundedBoxGeometry(CARD.w, CARD.d, 0.03, 2, 0.012), phys(0xfbf8ee, { roughness: 0.4, clearcoat: 0.4 }));
        const n = decal(String(d.value), '#1D1D1F', 1.0, 0.8, { weight: 800 });
        n.position.z = 0.016;
        d.card.add(n);
        d.card.position.set(0.72, 0, 0.06);
        d.card.userData.pick = { d, act: 'go' };
        g.add(d.card);
      } else d.card = null;
    }
    devG.add(g);
    requestRender();
  }
  // a cube shows its number on top; the other five faces carry other values of the set
  function paintDie(d, v, k) {
    const rest = k.faces.filter((f) => f !== v);
    while (rest.length < 5) rest.push(...rest);
    const others = rest.sort(() => rand() - 0.5).slice(0, 5);
    // RoundedBoxGeometry groups: +x, −x, +y, −y, +z (top), −z
    const order = [others[0], others[1], others[2], others[3], v, others[4]];
    d.body.material.forEach((m, i) => ((m.map = dieFace(order[i], !!k.dots)), (m.needsUpdate = true)));
  }
  function layout() {
    buildTray();
    devices.forEach((d, i) => {
      d.x = (i - (devices.length - 1) / 2) * SLOT;
      if (d.g) d.g.position.x = d.x;
    });
    drawRecord();
    $('addSpinner').disabled = $('addCube').disabled = $('addCards').disabled = devices.length >= MAX_DEVICES;
  }
  // an arrow not yet spun rests a quarter of the way into the first part: clear of the line and of the number
  const restAngle = (kind, set) => (kind === 'spinner' ? 90 / KINDS.spinner[set].n : 0);
  function add(kind, set = 0) {
    if (devices.length >= MAX_DEVICES) return refuse(ctx, devG), null;
    const d = { id: nextId++, kind, set, value: kind === 'cube' ? KINDS.cube[set].faces[0] : null, angle: restAngle(kind, set), deck: null };
    devices.push(d);
    build(d);
    layout();
    return d;
  }
  function remove(d) {
    devices = devices.filter((x) => x !== d);
    devG.remove(d.g);
    layout();
    buzz(6);
  }
  function step(d, dir) {
    const next = d.set + dir;
    if (next < 0 || next >= KINDS[d.kind].length) return;
    d.set = next;
    d.deck = null;
    d.drawn = false;
    d.value = d.kind === 'cube' ? KINDS.cube[next].faces[0] : null;
    d.angle = restAngle(d.kind, next);
    build(d);
    drawRecord();
    buzz(4);
  }

  // ── MAKING A NUMBER ──
  const anims = new Map();
  function go(d) {
    if (anims.has(d)) return;
    const now = performance.now(),
      slow = !reduced();
    if (d.kind === 'spinner') {
      const k = KINDS.spinner[d.set],
        i = Math.floor(rand() * k.n);
      // land inside section i, never on a line, after a few whole turns
      const target = ((i + 0.2 + rand() * 0.6) * 360) / k.n;
      const from = d.angle;
      d.angle = d.angle - (d.angle % 360) + 360 * (slow ? 4 : 1) + target;
      d.value = k.faces[i];
      buzz(8);
      anims.set(d, { kind: 'spin', from, to: d.angle, t0: now, ms: slow ? 1600 : 900 });
    } else if (d.kind === 'cube') {
      const k = KINDS.cube[d.set];
      d.value = pickOf(k.faces);
      paintDie(d, d.value, k);
      d.yaw = (rand() - 0.5) * 0.9;
      const axis = new V3(rand() - 0.5, rand() - 0.5, 0.3).normalize();
      buzz(6);
      anims.set(d, { kind: 'tumble', axis, t0: now, ms: slow ? 1200 : 650 });
    } else {
      const k = KINDS.cards[d.set];
      if (!d.deck || !d.deck.length) {
        // an empty deck is shuffled again
        d.deck = [...k.faces].sort(() => rand() - 0.5);
        if (d.value !== null && d.drawn) {
          d.value = null;
          d.drawn = false;
          build(d);
          buzz(10);
          live.textContent = 'Shuffled.';
          return drawRecord();
        }
      }
      d.value = d.deck.pop();
      d.drawn = true;
      build(d);
      if (slow && d.card) anims.set(d, { kind: 'deal', t0: now, ms: 260 });
      buzz(5);
      settled(d);
      return;
    }
    if (!slow) finish(d);
  }
  function finish(d) {
    const a = anims.get(d);
    anims.delete(d);
    if (d.kind === 'spinner') d.arrow.rotation.z = (-d.angle * Math.PI) / 180;
    if (d.kind === 'cube') d.body.quaternion.setFromAxisAngle(new V3(0, 0, 1), d.yaw), (d.body.position.z = DIE / 2 + 0.04);
    if (a && a.kind !== 'deal') buzz(4);
    settled(d);
  }
  function settled(d) {
    drawRecord();
    live.textContent = String(d.value);
    requestRender();
  }
  function drawRecord() {
    const vals = devices.filter((d) => !anims.has(d) || anims.get(d).kind === 'deal').map((d) => d.value).filter((v) => v !== null);
    const text = sum(vals);
    sumTag.visible = record && !!text;
    if (text) {
      relabel(sumTag, text, '#FFFFFF', { weight: 800 });
    }
    $('recordBtn').setAttribute('aria-pressed', String(record));
    requestRender();
  }
  $('addSpinner').onclick = () => add('spinner', 2) && buzz(8); // a new spinner starts with 4 sections
  $('addCube').onclick = () => add('cube') && buzz(8);
  $('addCards').onclick = () => add('cards') && buzz(8);
  $('rollBtn').onclick = () => devices.forEach(go);
  $('recordBtn').onclick = () => ((record = !record), drawRecord());
  $('clearBtn').onclick = () => {
    devices.forEach((d) => devG.remove(d.g));
    devices = [];
    anims.clear();
    add('cube');
    add('cube');
    buzz(8);
  };

  // ── POINTER ──
  const ptr = pointer(ctx);
  const pickables = () => {
    const out = [];
    devG.traverse((o) => o.userData.pick && out.push(o));
    return out;
  };
  const grabAt = (x, y) => {
    const o = ptr.pick(x, y, pickables());
    return o ? o.userData.pick : null;
  };
  gestures(ctx, {
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: () => false,
    tap: (g) => {
      if (g.act === 'go') go(g.d);
      else if (g.act === 'x') remove(g.d);
      else step(g.d, g.act === '+' ? 1 : -1);
    },
  });
  // Space or R uses every maker; 1–4 use one
  on('keydown', (e) => {
    if (e.key === ' ' || e.key === 'r' || e.key === 'R' || e.key === 'Enter') return e.preventDefault?.(), devices.forEach(go);
    const k = '1234'.indexOf(e.key);
    if (k >= 0 && devices[k]) go(devices[k]);
  });

  add('cube');
  add('cube');

  return {
    bounds,
    focusElevation: 1.1,
    // the middle of the tray
    pivot: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    tick(now) {
      if (!anims.size) return false;
      for (const [d, a] of [...anims]) {
        const raw = Math.min(1, (now - a.t0) / a.ms);
        if (a.kind === 'spin') {
          const e = 1 - Math.pow(1 - raw, 3.2);
          d.arrow.rotation.z = (-(a.from + (a.to - a.from) * e) * Math.PI) / 180;
        } else if (a.kind === 'tumble') {
          // a few turns about a tipped axis, winding down to rest showing the number on top
          const e = 1 - Math.pow(1 - raw, 3);
          const rest = new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), d.yaw);
          d.body.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromAxisAngle(a.axis, (1 - e) * Math.PI * 4));
          const hop = raw < 0.65 ? Math.sin((raw / 0.65) * Math.PI) * 0.9 : Math.sin(((raw - 0.65) / 0.35) * Math.PI) * 0.12;
          d.body.position.z = DIE / 2 + 0.04 + hop + (1 - e) * 0.15;
        } else if (a.kind === 'deal' && d.card) {
          const e = 1 - (1 - raw) ** 3;
          d.card.position.x = -0.7 + 1.42 * e;
          d.card.scale.x = 0.1 + 0.9 * e;
          d.card.position.z = 0.06 + Math.sin(raw * Math.PI) * 0.3;
        }
        if (raw >= 1) {
          if (a.kind === 'deal') d.card && (d.card.position.set(0.72, 0, 0.06), d.card.scale.set(1, 1, 1)), anims.delete(d);
          else finish(d);
        }
      }
      if (!anims.size) drawRecord();
      return true;
    },
    save: () => ({ devices: devices.map((d) => ({ kind: d.kind, set: d.set, value: d.value, left: d.deck ? d.deck.length : null })), record, sum: sum(devices.map((d) => d.value).filter((v) => v !== null)) }),
    targets: () => {
      const t = {};
      devices.forEach((d, i) => {
        t['d' + i] = new V3(d.x + (d.kind === 'cards' ? -0.7 : 0), 0, d.kind === 'cube' ? DIE : 0.3);
        t[`d${i}less`] = new V3(d.x - 1.2, KNOB_Y, 0.2);
        t[`d${i}more`] = new V3(d.x + 0.78, KNOB_Y, 0.2);
        t[`d${i}x`] = new V3(d.x + 1.4, KNOB_Y, 0.2);
      });
      return t;
    },
    // tests can pass their own random numbers
    useRandom: (fn) => (rand = fn),
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
