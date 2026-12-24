// Native Garden rebuild of apps/chance-lab/index.html. An Upper Garden floor tool: catalog row ['chance-lab', 'Chance Lab', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (7.SP.5–8): a chance says what to expect in the long run, and many trials show it.
// One number maker (or two at once) stands on a tray: a spinner of 2 to 8 equal parts, a number cube, or a
// cloth bag of coloured marbles (up to 9 of each of four colours). Run it once, 10, 100 or 1,000 times;
// a results board stands behind and shows how often each result came up, as a share of all the trials. A
// result goes up on the board only when its maker has come to rest, so the board never gives it away.
// With two makers the board shows a grid of every pair, darker where a pair came up more. The eye adds
// each count, a dashed line where the chance says each bar should land, and the number of trials.
// Changing a maker starts the results over, because they belong to the old one.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V3, buzz, phys, porcelain, aluminium, mesh, box, pointer, gestures, reduced, RECORD_CSS, EYE, CLEAR, button, glyph, FONT, readout, PIC } from '../kit.js';

const SEG = ['#DC143C', '#4169E1', '#4CBB17', '#FF9F0A', '#7B00FF', '#00A3A3', '#E8559B', '#8B6A58'];
export const MARBLES = ['#DC143C', '#4169E1', '#4CBB17', '#FFC300'];
const COLOUR_NAMES = ['red', 'blue', 'green', 'yellow'];
export const RUNS = [1, 10, 100, 1000];
const SPIN_R = 1.1,
  DIE = 1.0,
  DEV_Y = -1.5,
  BOARD = { w: 8, h: 4.6, y: 1.1, z0: 0.5 };
const pipSpots = { 1: [[2, 2]], 2: [[1, 1], [3, 3]], 3: [[1, 1], [2, 2], [3, 3]], 4: [[1, 1], [3, 1], [1, 3], [3, 3]], 5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]], 6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]] };

// the outcomes of one maker, with their chances
export function outcomes(kind, sections, bag) {
  if (kind === 'spinner') return [...Array(sections)].map((_, i) => ({ key: i, label: String(i + 1), color: SEG[i], p: 1 / sections }));
  if (kind === 'cube') return [1, 2, 3, 4, 5, 6].map((v) => ({ key: v - 1, label: String(v), color: '#3A3D42', p: 1 / 6 }));
  const total = bag.reduce((a, b) => a + b, 0);
  return bag.map((n, i) => ({ key: i, label: '', color: MARBLES[i], p: n / total, n })).filter((o) => o.n > 0);
}

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const SPIN = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 2v12M2 8h12M8 8l3-4"/></svg>';
  const CUBE = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="2.5"/><circle cx="5.5" cy="5.5" r=".8"/><circle cx="8" cy="8" r=".8"/><circle cx="10.5" cy="10.5" r=".8"/></svg>';
  const BAG = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 4.5h5l-1 1.5c3 1 4 3.5 4 5.5 0 2-2 3-5.5 3s-5.5-1-5.5-3c0-2 1-4.5 4-5.5z"/><path d="M5.5 4.5 6.5 2h3l1 2.5"/></svg>';
  const PAIR = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="4.5" width="6" height="6" rx="1.5"/><rect x="8.5" y="5.5" width="6" height="6" rx="1.5"/></svg>';
  const bagRow = (c) =>
    `${button('bagLess' + c, 'One less ' + COLOUR_NAMES[c] + ' marble', glyph('−'))}<span class="cl-l" id="bagRead${c}" style="color:${MARBLES[c]}">0</span>${button('bagMore' + c, 'One more ' + COLOUR_NAMES[c] + ' marble', glyph('+'))}`;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Number maker">
${button('kind_spinner', 'A spinner', SPIN, true)}
${button('kind_cube', 'A number cube', CUBE, false)}
${button('kind_bag', 'A bag of marbles', BAG, false)}
${button('pairBtn', 'Two at once', PAIR, false)}
</div>
<div class="tools" role="group" id="spinGroup" aria-label="Parts">
${button('partsLess', 'Fewer parts', glyph('‹'))}<span class="cl-l" id="partsRead"></span>${button('partsMore', 'More parts', glyph('›'))}
</div>
<div class="tools" role="group" id="bagGroup" aria-label="Marbles" hidden>
${[0, 1, 2, 3].map(bagRow).join('\n')}
</div>
<div class="tools" role="group" aria-label="Run">
${RUNS.map((n) => `<button class="tool cl-run" id="run${n}" aria-label="Run it ${n === 1 ? 'once' : n + ' times'}" title="Run it ${n === 1 ? 'once' : n + ' times'}">${n === 1000 ? '1,000' : n}</button>`).join('')}
${button('recordBtn', 'Show the counts', EYE, false)}
${button('clearBtn', 'Start over', CLEAR)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.cl-l { align-self: center; font: 800 13px ${FONT}; color: #3a3d42; min-width: 2.6em; text-align: center; } .cl-run { font: 800 13px ${FONT}; min-width: 2.6em; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let kind = 'spinner',
    sections = 4,
    bag = [3, 1, 0, 0],
    two = false,
    record = false,
    counts = new Map(),
    trials = 0,
    last = [null, null],
    seen = { counts, trials }, // what the board shows: a result goes up only once its maker has come to rest
    rand = Math.random;
  const outs = () => outcomes(kind, sections, bag);
  const pick = (os) => {
    let r = rand();
    for (const o of os) if ((r -= o.p) < 0) return o;
    return os[os.length - 1];
  };
  const keyOf = (a, b) => (two ? a.key + ',' + b.key : String(a.key));

  // ── THE TRAY AND THE RESULTS BOARD ──
  const tray = mesh(box(BOARD.w + 1, 3.4, 0.12, 0.12), porcelain(), false);
  tray.position.set(0, DEV_Y, -0.06);
  tray.receiveShadow = true;
  group.add(tray);
  // two feet hold the board up off the floor, clear of its printing
  for (const sx of [-1, 1]) {
    const foot = mesh(box(0.5, 0.9, BOARD.z0 + 0.3, 0.08), aluminium());
    foot.position.set(sx * (BOARD.w / 2 - 0.45), BOARD.y + 0.2, (BOARD.z0 + 0.3) / 2);
    group.add(foot);
  }
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 1600;
  boardCanvas.height = 920;
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  const boardMesh = mesh(box(BOARD.w, BOARD.h, 0.14, 0.1), [phys(0xf2f2f4), phys(0xf2f2f4), phys(0xf2f2f4), phys(0xf2f2f4), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.6 }), phys(0xf2f2f4)]);
  boardMesh.rotation.x = Math.PI / 2;
  boardMesh.position.set(0, BOARD.y, BOARD.z0 + BOARD.h / 2);
  // the face points at the viewer
  boardMesh.rotation.y = 0;
  group.add(boardMesh);

  // ── THE MAKERS ──
  const devG = new THREE.Group();
  group.add(devG);
  const devs = [{}, {}];
  const faceTex = new Map();
  function dieFace(v) {
    if (faceTex.has(v)) return faceTex.get(v);
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#FBFAF6';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#1D1D1F';
    for (const [x, y] of pipSpots[v]) g.beginPath(), g.arc((x * 256) / 4, (y * 256) / 4, 22, 0, 7), g.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    faceTex.set(v, t);
    return t;
  }
  function spinnerTex(n) {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d'),
      R = 250,
      m = 256;
    for (let i = 0; i < n; i++) {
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
      g.fillText(String(i + 1), m + R * 0.66 * Math.cos(am), m + R * 0.66 * Math.sin(am));
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const dieGeo = new RoundedBoxGeometry(DIE, DIE, DIE, 4, 0.14);
  const marbleGeo = new THREE.SphereGeometry(0.2, 24, 16),
    smallMarble = new THREE.SphereGeometry(0.085, 14, 10);
  const marbleMats = MARBLES.map((c) => phys(new THREE.Color(c), { roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 }));
  // the sack: turned from a profile, gathered at the neck
  const bagGeo = new THREE.LatheGeometry(
    [
      [0, 0],
      [0.8, 0.05],
      [1.05, 0.45],
      [1.0, 0.95],
      [0.7, 1.35],
      [0.36, 1.58],
      [0.3, 1.68],
      [0.42, 1.82],
      [0.3, 1.94],
      [0.001, 1.98],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    48,
  ).rotateX(Math.PI / 2);
  const bagMat = phys(0xd9c7a6, { roughness: 0.9, clearcoat: 0 });
  function buildDevices() {
    devG.traverse((o) => o !== devG && o.geometry && ![dieGeo, marbleGeo, smallMarble, bagGeo].includes(o.geometry) && o.geometry.dispose());
    devG.clear();
    const n = two ? 2 : 1;
    for (let i = 0; i < 2; i++) devs[i] = {};
    for (let i = 0; i < n; i++) {
      const d = devs[i],
        g = new THREE.Group();
      g.position.set(two ? (i ? 1.9 : -1.9) : 0, DEV_Y, 0);
      g.userData.pick = { run: true };
      devG.add(g);
      d.g = g;
      if (kind === 'spinner') {
        const base = mesh(new THREE.CylinderGeometry(SPIN_R + 0.12, SPIN_R + 0.16, 0.14, 64).rotateX(Math.PI / 2), aluminium());
        base.position.z = 0.07;
        const face = new THREE.Mesh(new THREE.CircleGeometry(SPIN_R, 64), new THREE.MeshStandardMaterial({ map: spinnerTex(sections), roughness: 0.5 }));
        face.position.z = 0.145;
        g.add(base, face);
        d.arrow = new THREE.Group();
        const shape = new THREE.Shape([new THREE.Vector2(0, SPIN_R * 0.86), new THREE.Vector2(0.1, 0), new THREE.Vector2(0, -SPIN_R * 0.22), new THREE.Vector2(-0.1, 0)]);
        const arrow = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.01, bevelSegments: 1 }), phys(0x2b2d31, { metalness: 0.6, roughness: 0.3 }));
        arrow.position.z = 0.17;
        const hub = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 20).rotateX(Math.PI / 2), aluminium());
        hub.position.z = 0.24;
        d.arrow.add(arrow, hub);
        d.angle = d.angle ?? 15;
        d.arrow.rotation.z = (-d.angle * Math.PI) / 180;
        g.add(d.arrow);
      } else if (kind === 'cube') {
        d.body = new THREE.Mesh(dieGeo, Array.from({ length: 6 }, () => new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6 })));
        d.body.castShadow = true;
        d.yaw = 0.3 + i * 0.5;
        paintDie(d, 6 - i * 3);
        d.body.position.z = DIE / 2 + 0.04;
        d.body.quaternion.setFromAxisAngle(new V3(0, 0, 1), d.yaw);
        g.add(d.body);
      } else {
        const sack = mesh(bagGeo, bagMat);
        sack.position.x = -0.35;
        g.add(sack);
        const tie = mesh(new THREE.TorusGeometry(0.31, 0.045, 10, 32), phys(0x8b5a2b, { roughness: 0.6 }));
        tie.position.set(-0.35, 0, 1.68);
        g.add(tie);
        // what's in the bag, as a little rack of marbles at its foot
        const flat = bag.flatMap((n, c) => Array(n).fill(c));
        flat.forEach((c, k) => {
          const m = mesh(smallMarble, marbleMats[c], false);
          m.position.set(-1.25 + (k % 9) * 0.2, -1.1 - Math.floor(k / 9) * 0.2, 0.085);
          g.add(m);
        });
        // the last marble drawn sits in a dish beside the bag
        const dish = mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.08, 32).rotateX(Math.PI / 2), porcelain(), false);
        dish.position.set(0.95, -0.1, 0.04);
        g.add(dish);
        d.marble = mesh(marbleGeo, marbleMats[0]);
        d.marble.position.set(0.95, -0.1, 0.28);
        d.marble.visible = false;
        g.add(d.marble);
      }
    }
  }
  function paintDie(d, v) {
    // the number on top, the others round the sides
    const others = [1, 2, 3, 4, 5, 6].filter((f) => f !== v);
    // face order: +x, −x, +y, −y, +z, −z
    const order = [others[0], others[1], others[2], others[3], v, others[4]];
    d.body.material.forEach((m, k) => ((m.map = dieFace(order[k])), (m.needsUpdate = true)));
  }

  // ── THE RESULTS BOARD ── drawn on its face
  function drawBoard() {
    const g = boardCanvas.getContext('2d'),
      W = boardCanvas.width,
      H = boardCanvas.height,
      os = outs(),
      { counts, trials } = seen;
    g.fillStyle = '#FBFAF7';
    g.fillRect(0, 0, W, H);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const mark = (o, x, y, s) => {
      if (kind === 'bag') return (g.fillStyle = o.color), g.beginPath(), g.arc(x, y, s * 0.42, 0, 7), g.fill();
      if (kind === 'cube') {
        g.fillStyle = '#FFFFFF';
        g.strokeStyle = '#3A3D42';
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(x - s / 2, y - s / 2, s, s, s * 0.18);
        g.fill();
        g.stroke();
        g.fillStyle = '#1D1D1F';
        for (const [px, py] of pipSpots[o.key + 1]) g.beginPath(), g.arc(x - s / 2 + (px * s) / 4, y - s / 2 + (py * s) / 4, s * 0.08, 0, 7), g.fill();
        return;
      }
      g.fillStyle = o.color;
      g.font = `800 ${Math.round(s * 0.8)}px ${FONT}`;
      g.fillText(o.label, x, y);
    };
    if (!two) {
      const n = os.length,
        left = 70,
        bw = (W - left - 40) / n,
        top = 70,
        base = H - 110;
      const maxShare = Math.max(...os.map((o) => Math.max(o.p, trials ? (counts.get(String(o.key)) || 0) / trials : 0)), 0.01);
      const yOf = (v) => base - (v / maxShare) * (base - top);
      g.strokeStyle = '#C7C7CC';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(left - 10, base);
      g.lineTo(W - 30, base);
      g.stroke();
      os.forEach((o, i) => {
        const c = counts.get(String(o.key)) || 0,
          share = trials ? c / trials : 0,
          x = left + i * bw;
        g.fillStyle = kind === 'cube' ? '#3A3D42' : o.color;
        if (share > 0) g.beginPath(), g.roundRect(x + bw * 0.14, yOf(share), bw * 0.72, base - yOf(share), [10, 10, 0, 0]), g.fill();
        mark(o, x + bw / 2, base + 52, Math.min(64, bw * 0.5));
        if (record) {
          g.setLineDash([16, 12]);
          g.strokeStyle = '#1D1D1F';
          g.lineWidth = 4;
          g.beginPath();
          g.moveTo(x + bw * 0.08, yOf(o.p));
          g.lineTo(x + bw * 0.92, yOf(o.p));
          g.stroke();
          g.setLineDash([]);
          g.fillStyle = '#1D1D1F';
          g.font = `800 ${Math.round(Math.min(44, bw * 0.3))}px ${FONT}`;
          g.fillText(String(c), x + bw / 2, Math.min(yOf(share), yOf(o.p)) - 30);
        }
      });
    } else {
      const n = os.length,
        cs = Math.min((W - 220) / n, (H - 170) / n),
        x0 = (W - n * cs) / 2 + 40,
        y0 = 110;
      let mx = 1;
      for (const v of counts.values()) mx = Math.max(mx, v);
      os.forEach((a, i) =>
        os.forEach((b, j) => {
          const c = counts.get(a.key + ',' + b.key) || 0;
          g.fillStyle = `rgba(65,105,225,${0.06 + 0.86 * (c / mx)})`;
          g.beginPath();
          g.roundRect(x0 + j * cs + 3, y0 + i * cs + 3, cs - 6, cs - 6, 8);
          g.fill();
          if (record) {
            g.fillStyle = c / mx > 0.55 ? '#FFFFFF' : '#1D1D1F';
            g.font = `800 ${Math.round(Math.min(40, cs * 0.34))}px ${FONT}`;
            g.fillText(String(c), x0 + j * cs + cs / 2, y0 + i * cs + cs / 2);
          }
        }),
      );
      os.forEach((o, k) => {
        mark(o, x0 + k * cs + cs / 2, y0 - 44, Math.min(54, cs * 0.6));
        mark(o, x0 - 50, y0 + k * cs + cs / 2, Math.min(54, cs * 0.6));
      });
    }
    if (record) {
      g.fillStyle = '#86868B';
      g.font = `700 40px ${FONT}`;
      g.fillText(`${trials.toLocaleString('en-US')} trials`, W / 2, H - 32);
    }
    boardTex.needsUpdate = true;
  }

  // ── RUNNING ──
  const anims = new Set();
  function show() {
    seen = { counts: new Map(counts), trials };
    drawBoard();
    live.textContent =
      `${trials} trials.` + (record && !two ? ' ' + outs().map((o) => `${o.label || COLOUR_NAMES[o.key]} ${counts.get(String(o.key)) || 0}`).join(', ') : '');
  }
  function run(n) {
    // asked again before the last one has landed: that one goes up now
    if (anims.size) show();
    const os = outs();
    for (let k = 0; k < n; k++) {
      const a = pick(os),
        b = two ? pick(os) : null;
      const key = keyOf(a, b);
      counts.set(key, (counts.get(key) || 0) + 1);
      trials++;
      last = [a, b];
    }
    // one trial turns in full; a batch gives a quicker turn that lands on its last result
    const ms = n === 1 ? 1200 : 600;
    devs.slice(0, two ? 2 : 1).forEach((d, i) => {
      const o = last[i];
      if (kind === 'spinner') {
        const from = d.angle,
          to = from - (from % 360) + (n === 1 ? 1080 : 360) + ((o.key + 0.2 + Math.random() * 0.6) * 360) / sections;
        d.angle = to;
        if (reduced()) d.arrow.rotation.z = (-to * Math.PI) / 180;
        else anims.add({ d, kind: 'spin', from, to, t0: performance.now(), ms });
      } else if (kind === 'cube') {
        paintDie(d, o.key + 1);
        d.yaw = Math.random() * Math.PI * 2;
        if (reduced()) d.body.quaternion.setFromAxisAngle(new V3(0, 0, 1), d.yaw);
        else anims.add({ d, kind: 'tumble', axis: new V3(Math.random() - 0.5, Math.random() - 0.5, 0.3).normalize(), t0: performance.now(), ms });
      } else {
        d.marble.material = marbleMats[o.key];
        d.marble.visible = true;
        if (reduced()) d.marble.position.set(0.95, -0.1, 0.28);
        else anims.add({ d, kind: 'draw', t0: performance.now(), ms: ms * 0.7 });
      }
    });
    if (!anims.size) show();
    buzz(n === 1 ? 6 : 12);
    requestRender();
  }
  function reset() {
    counts = new Map();
    trials = 0;
    last = [null, null];
    anims.clear();
    seen = { counts, trials };
    buildDevices();
    drawControls();
    drawBoard();
    requestRender();
  }
  function drawControls() {
    for (const k of ['spinner', 'cube', 'bag']) $('kind_' + k).setAttribute('aria-pressed', String(k === kind));
    $('pairBtn').setAttribute('aria-pressed', String(two));
    $('spinGroup').hidden = kind !== 'spinner';
    $('bagGroup').hidden = kind !== 'bag';
    readout($('partsRead'), PIC.parts, sections, `${sections} parts`);
    $('partsLess').disabled = sections <= 2;
    $('partsMore').disabled = sections >= 8;
    const total = bag.reduce((a, b) => a + b, 0);
    bag.forEach((n, c) => {
      $('bagRead' + c).textContent = String(n);
      $('bagLess' + c).disabled = n <= 0 || total <= 1;
      $('bagMore' + c).disabled = n >= 9;
    });
  }
  for (const k of ['spinner', 'cube', 'bag']) $('kind_' + k).onclick = () => ((kind = k), reset(), buzz(6));
  $('pairBtn').onclick = () => ((two = !two), reset(), buzz(6));
  $('partsLess').onclick = () => ((sections = Math.max(2, sections - 1)), reset(), buzz(5));
  $('partsMore').onclick = () => ((sections = Math.min(8, sections + 1)), reset(), buzz(5));
  for (let c = 0; c < 4; c++) {
    $('bagLess' + c).onclick = () => {
      if (bag[c] <= 0 || bag.reduce((a, b) => a + b, 0) <= 1) return;
      bag[c]--;
      reset();
      buzz(5);
    };
    $('bagMore' + c).onclick = () => {
      if (bag[c] >= 9) return;
      bag[c]++;
      reset();
      buzz(5);
    };
  }
  for (const n of RUNS) $('run' + n).onclick = () => run(n);
  $('recordBtn').onclick = () => ((record = !record), $('recordBtn').setAttribute('aria-pressed', String(record)), drawBoard(), requestRender());
  $('clearBtn').onclick = () => (reset(), buzz(8));

  // ── POINTER ── tap a maker to run it once
  const ptr = pointer(ctx);
  const grabAt = (x, y) => (ptr.pick(x, y, devG.children) ? { run: true } : null);
  gestures(ctx, {
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: () => false,
    tap: () => run(1),
  });
  // Space runs it once; 1, 2, 3 and 4 run it 1, 10, 100 and 1,000 times
  on('keydown', (e) => {
    if (e.key === ' ') e.preventDefault?.(), run(1);
    else if (['1', '2', '3', '4'].includes(e.key)) run(RUNS[+e.key - 1]);
  });

  function tick(now) {
    if (!anims.size) return false;
    for (const a of [...anims]) {
      const raw = Math.min(1, (now - a.t0) / a.ms),
        d = a.d;
      if (a.kind === 'spin') {
        const e = 1 - Math.pow(1 - raw, 3.2);
        d.arrow.rotation.z = (-(a.from + (a.to - a.from) * e) * Math.PI) / 180;
      } else if (a.kind === 'tumble') {
        const e = 1 - Math.pow(1 - raw, 3);
        const rest = new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), d.yaw);
        d.body.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromAxisAngle(a.axis, (1 - e) * Math.PI * 4));
        const hop = raw < 0.65 ? Math.sin((raw / 0.65) * Math.PI) * 0.8 : Math.sin(((raw - 0.65) / 0.35) * Math.PI) * 0.1;
        d.body.position.z = DIE / 2 + 0.04 + hop;
      } else {
        // the marble comes up out of the bag's neck and drops into the dish
        const e = 1 - (1 - raw) ** 3;
        d.marble.position.set(-0.35 + 1.3 * e, -0.1 * e, 0.28 + (1 - e) * 1.32 + Math.sin(Math.PI * e) * 0.6);
      }
      if (raw >= 1) anims.delete(a);
    }
    if (!anims.size) show();
    return true;
  }
  const bounds = () => new THREE.Box3(new V3(-BOARD.w / 2 - 0.5, DEV_Y - 1.7, -0.12), new V3(BOARD.w / 2 + 0.5, BOARD.y + 0.3, BOARD.z0 + BOARD.h));
  reset();

  return {
    bounds,
    focusElevation: 0.45,
    // the middle of the tray
    pivot: () => new V3(0, DEV_Y, 0),
    directTap: (x, y) => !!grabAt(x, y),
    tick,
    save: () => ({ kind, two, sections, bag: [...bag], record, trials, counts: Object.fromEntries(counts), board: { trials: seen.trials, counts: Object.fromEntries(seen.counts) }, last: last.map((o) => (o ? o.key : null)) }),
    targets: () => {
      const t = {};
      devs.slice(0, two ? 2 : 1).forEach((d, i) => d.g && (t['maker' + i] = d.g.position.clone().setZ(kind === 'cube' ? DIE : kind === 'bag' ? 0.9 : 0.15).add(new V3(kind === 'bag' ? -0.35 : 0, 0, 0))));
      return t;
    },
    useRandom: (fn) => (rand = fn),
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
