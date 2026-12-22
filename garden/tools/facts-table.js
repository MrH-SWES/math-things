// Native Garden rebuild of apps/facts-table/index.html, built from the Hundred Chart's module.
// Catalog row ['facts-table', 'Facts Table', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up. The table runs 0 to 10
// each way; cell (row r, column c) is one Garden unit, spanning x = c to c + 1 and y = −r to −(r + 1),
// and holds r + c, or r × c in the multiplication table. The numbers being added or multiplied sit on
// a brushed-metal edge a step out from the porcelain: 0–10 along the back and down the left, the sign
// in the corner.
//
// The teaching move (1.OA.6, 2.OA.2, 3.OA.7, 3.OA.9): patterns in the facts. Lay translucent chips on
// facts (all the doubles, every sum of 10, the 5s column) or brushed-metal covers to hide a fact and
// recall it. A stroke that starts on a fact without the chosen chip lays it on every fact it crosses;
// one that starts on it lifts them. Tap an edge number to lay (or lift) the chip along its whole row or
// column. The sign button switches + and ×; the chips stay put, so a pattern can be seen in both
// tables. A dark groove runs after the 5s, so fives are easy to see without breaking the one-unit pitch.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { UNIT, CUBE_EDGE } from '../units.js';

// Translucent enamel chips; colours kept clear of the place-value palette, as in the source.
export const CHIPS = [
  { name: 'teal', color: '#12948B' },
  { name: 'plum', color: '#8A3D97' },
  { name: 'gold', color: '#C99A12' },
];
export const COVER = CHIPS.length; // the cover is the fourth thing in the tray
const SIDE = 11;
export const valueOf = (r, c, times) => (times ? r * c : r + c);
const TILE_H = 0.12; // porcelain tile thickness; its face is z = 0
const PLATE = 0.1; // the aluminium plate the tiles sit on
const M = 0.4; // frame around the grid
const EDGE = 1.12; // the metal edge holding the numbers 0–10: one cell and a step
const CHIP_R = 0.38 * UNIT,
  CHIP_H = 0.06;
const COVER_H = 0.08;
const PX = 160; // numeral texture pixels per unit
const FONT = 'Lexend, system-ui, sans-serif';

export function mount(ctx) {
  const { group, on, requestRender, MAX_ANISO } = ctx;
  const V3 = THREE.Vector3;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const buzz = (n) => {
    try {
      if (!reduced() && navigator.vibrate) navigator.vibrate(n);
    } catch (_) {}
  };

  // ── CONTROLS ── the buttons go to the room's top-left panel; the record stays beside the tool
  const chipSwatch = (c) =>
    `<svg viewBox="-12 -12 24 24" width="24" height="24" aria-hidden="true"><circle r="9.5" fill="${c}" fill-opacity="0.55" stroke="${c}" stroke-width="1.6"/><circle cx="-3" cy="-3.5" r="3.2" fill="#fff" fill-opacity="0.5"/></svg>`;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Chips and covers">
${CHIPS.map((c, k) => `<button class="tool bin" id="bin${k}" data-k="${k}" aria-pressed="${k === 0}" aria-label="${c.name[0].toUpperCase() + c.name.slice(1)} chips" title="${c.name[0].toUpperCase() + c.name.slice(1)} chips">${chipSwatch(c.color)}</button>`).join('\n')}
<button class="tool bin" id="bin${COVER}" data-k="${COVER}" aria-pressed="false" aria-label="Cover tiles" title="Cover tiles"><svg viewBox="-12 -12 24 24" width="24" height="24" aria-hidden="true"><rect x="-9" y="-9" width="18" height="18" rx="3" fill="#cfd2d7" stroke="#6e7076" stroke-width="1.2"/><circle r="2.4" fill="#8e9197"/></svg></button>
</div>
<div class="tools" role="group" aria-label="Table">
<button class="tool" id="opBtn" aria-pressed="false" aria-label="Multiplication table" title="Multiplication table"><span class="hc-glyph" id="opGlyph" aria-hidden="true">×</span></button>
</div>
<div class="tools" role="group" aria-label="View">
<button class="tool" id="recordBtn" aria-pressed="false" aria-label="Show chip counts" title="Show chip counts"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 8s2.6-4.6 7-4.6S15 8 15 8s-2.6 4.6-7 4.6S1 8 1 8z"/><circle cx="8" cy="8" r="2.3"/></svg></button>
<button class="tool" id="clearBtn" aria-label="Take all the chips and covers off" title="Take all the chips and covers off"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.6 6.2A5.6 5.6 0 1 1 2.4 9.6"/><path d="M2.2 2.6v3.8h3.8"/></svg></button>
</div>
</div>
<div class="record hc off" id="record"><div class="hc-rec" id="rec"></div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    `.tools svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.bin svg { width: 24px; height: 24px; stroke: none; }
.bin svg [stroke] { stroke-linecap: round; }
.hc-glyph { font-weight: 600; font-size: 24px; line-height: 1; }
.record.hc { padding: 3px 14px; border-radius: 16px; background: #f9f9f8db; border: 1px solid #fff9; box-shadow: 0 2px 6px #463f3210, 0 10px 27px #463f320c; backdrop-filter: blur(16px); }
.hc-rec { display: flex; align-items: center; gap: 16px; font-weight: 800; font-size: clamp(20px, 2.6vw, 30px); color: #3a3d42; font-variant-numeric: tabular-nums; min-height: 1.3em; }
.hc-rec span { display: inline-flex; align-items: center; gap: 6px; }
.hc-rec i { width: 0.7em; height: 0.7em; border-radius: 50%; display: block; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');

  // ── THE MATH ── each fact holds the chip colours on it and its cover
  const N = SIDE * SIDE;
  const cells = Array.from({ length: N }, () => ({ chips: new Set(), covered: false }));
  const state = { times: false, tool: 0, record: false, cursor: 0, cursorShown: false };
  const rowOf = (i) => Math.floor(i / SIDE),
    colOf = (i) => i % SIDE;
  const numOf = (i) => valueOf(rowOf(i), colOf(i), state.times);
  // Fact i sits in row ⌊i/11⌋ from the back and column i mod 11 from the left.
  const centre = (i) => new V3(colOf(i) + 0.5, -(rowOf(i) + 0.5), 0);
  // the edge numbers: row headers down the left (r), column headers along the back (c)
  const headCentre = (kind, k) => (kind === 'c' ? new V3(k + 0.5, EDGE - 0.5, 0) : new V3(-EDGE + 0.5, -(k + 0.5), 0));

  // ── MATERIALS ──
  const porcelain = new THREE.MeshPhysicalMaterial({ color: 0xfbfaf7, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.18 });
  const aluminium = new THREE.MeshStandardMaterial({ color: 0xd9dbe0, metalness: 0.55, roughness: 0.42 });
  const grooveMat = new THREE.MeshStandardMaterial({ color: 0x55585f, roughness: 0.7 });
  const coverMat = new THREE.MeshStandardMaterial({ color: 0xcfd2d7, metalness: 0.7, roughness: 0.34 });
  const knobMat = new THREE.MeshStandardMaterial({ color: 0x8e9197, metalness: 0.7, roughness: 0.4 });
  const chipMats = CHIPS.map(
    (c) =>
      // No shine: a glossy chip near the front of the board caught the light and lost its colour.
      new THREE.MeshStandardMaterial({
        color: c.color,
        roughness: 0.95,
        envMapIntensity: 0.6,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
      }),
  );
  const cursorMat = new THREE.MeshBasicMaterial({ color: 0x007aff });
  const mesh = (geo, mat, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  };

  // ── THE BOARD ── an aluminium plate with a raised frame, a hundred porcelain tiles, two grooves
  const W = SIDE * UNIT;
  const FW = W + EDGE; // the tray holds the table and its metal edge
  const plate = mesh(new RoundedBoxGeometry(FW + 2 * M, FW + 2 * M, PLATE, 3, 0.04), aluminium, false);
  plate.position.set((W - EDGE) / 2, -(W - EDGE) / 2, -TILE_H - PLATE / 2);
  group.add(plate);
  // the brushed-metal edge: 0–10 along the back and down the left, the sign in the corner
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xd5d7db, metalness: 0.7, roughness: 0.34 });
  const heads = new THREE.InstancedMesh(new RoundedBoxGeometry(CUBE_EDGE, CUBE_EDGE, TILE_H + 0.03, 3, 0.035), edgeMat, 2 * SIDE + 1);
  heads.castShadow = heads.receiveShadow = true;
  {
    const m4h = new THREE.Matrix4();
    let k = 0;
    for (let i = 0; i < SIDE; i++) {
      const a = headCentre('c', i),
        b = headCentre('r', i);
      heads.setMatrixAt(k++, m4h.makeTranslation(a.x, a.y, -TILE_H / 2 + 0.015));
      heads.setMatrixAt(k++, m4h.makeTranslation(b.x, b.y, -TILE_H / 2 + 0.015));
    }
    heads.setMatrixAt(k++, m4h.makeTranslation(-EDGE + 0.5, EDGE - 0.5, -TILE_H / 2 + 0.015));
  }
  group.add(heads);
  // The frame stands just proud of the tiles, so the board reads as one tray.
  const rimW = M - 0.06;
  const cx0 = (W - EDGE) / 2;
  for (const [x, y, w, h] of [
    [cx0, EDGE + M - rimW / 2, FW + 2 * M, rimW],
    [cx0, -W - M + rimW / 2, FW + 2 * M, rimW],
    [-EDGE - M + rimW / 2, -cx0, rimW, FW + 2 * M - 2 * rimW],
    [W + M - rimW / 2, -cx0, rimW, FW + 2 * M - 2 * rimW],
  ]) {
    const bar = mesh(new RoundedBoxGeometry(w, h, TILE_H + 0.02, 2, 0.03), aluminium);
    bar.position.set(x, y, -(TILE_H - 0.02) / 2);
    group.add(bar);
  }
  // Grooves between the fifth and sixth rows and columns: fives and tens at a glance.
  const grooveV = mesh(new THREE.BoxGeometry(0.07, W, 0.01), grooveMat, false);
  grooveV.position.set(6, -W / 2, -TILE_H + 0.006);
  const grooveH = mesh(new THREE.BoxGeometry(W, 0.07, 0.01), grooveMat, false);
  grooveH.position.set(W / 2, -6, -TILE_H + 0.006);
  group.add(grooveV, grooveH);

  const tiles = new THREE.InstancedMesh(new RoundedBoxGeometry(CUBE_EDGE, CUBE_EDGE, TILE_H, 3, 0.035), porcelain, N);
  tiles.castShadow = tiles.receiveShadow = true;
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < N; i++) {
    const c = centre(i);
    tiles.setMatrixAt(i, m4.makeTranslation(c.x, c.y, -TILE_H / 2));
  }
  group.add(tiles);

  // The numerals: one printed sheet per table (+ or ×), the edge numbers and the sign included.
  const sheets = new Map();
  function sheet(times) {
    if (sheets.has(times)) return sheets.get(times);
    const cv = document.createElement('canvas');
    cv.width = cv.height = Math.round(FW * PX);
    const g = cv.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const put = (s, x, y, weight, ink) => {
      g.font = `${weight} ${Math.round(PX * (s.length >= 3 ? 0.34 : 0.42))}px ${FONT}`;
      g.fillStyle = ink;
      // sheet pixel (0, 0) is the tray's back-left corner at x = −EDGE, y = EDGE
      g.fillText(s, (x + EDGE) * PX, (EDGE - y) * PX + PX * 0.03);
    };
    for (let i = 0; i < N; i++) {
      const c = centre(i);
      put(String(valueOf(rowOf(i), colOf(i), times)), c.x, c.y, rowOf(i) === colOf(i) ? 700 : 500, '#3A3D42');
    }
    for (let k = 0; k < SIDE; k++) {
      const a = headCentre('c', k),
        b = headCentre('r', k);
      put(String(k), a.x, a.y, 800, '#1D1D1F');
      put(String(k), b.x, b.y, 800, '#1D1D1F');
    }
    put(times ? '×' : '+', -EDGE + 0.5, EDGE - 0.5, 800, '#1D1D1F');
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = MAX_ANISO;
    sheets.set(times, t);
    return t;
  }
  const print = new THREE.Mesh(
    new THREE.PlaneGeometry(FW, FW),
    new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, map: sheet(false) }),
  );
  print.position.set((W - EDGE) / 2, -(W - EDGE) / 2, 0.032);
  print.receiveShadow = true;
  print.renderOrder = 1; // the printed numbers draw before the chips over them
  group.add(print);

  // ── CHIPS AND COVERS ──
  // A chip alone is a disc. Two or three colours on one number share it as wedges.
  const wedgeGeo = new Map();
  function wedge(i, n) {
    const key = i + '/' + n;
    if (!wedgeGeo.has(key)) {
      const gap = n > 1 ? 0.05 : 0,
        span = (2 * Math.PI) / n;
      wedgeGeo.set(key, new THREE.CylinderGeometry(CHIP_R, CHIP_R, CHIP_H, 64, 1, false, Math.PI + i * span + gap / 2, span - gap).rotateX(Math.PI / 2));
    }
    return wedgeGeo.get(key);
  }
  const coverGeo = new RoundedBoxGeometry(CUBE_EDGE + 0.04, CUBE_EDGE + 0.04, COVER_H, 3, 0.03);
  const knobGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.05, 32).rotateX(Math.PI / 2);
  const pieces = new THREE.Group();
  group.add(pieces);
  const chipEls = Array(N).fill(null),
    coverEls = Array(N).fill(null);
  const anims = [];

  function drawCell(i, pop = null) {
    const c = centre(i),
      cell = cells[i];
    for (const list of [chipEls, coverEls]) if (list[i]) (pieces.remove(list[i]), (list[i] = null));
    const on = [...cell.chips].sort();
    if (on.length) {
      const g = new THREE.Group();
      on.forEach((k, j) => {
        // Translucent enamel: the number shows through, so a chip casts no solid shadow on it.
        const w = mesh(wedge(j, on.length), chipMats[k], false);
        w.renderOrder = 2;
        g.add(w);
      });
      g.position.set(c.x, c.y, CHIP_H / 2 + 0.004);
      g.userData = { i, kind: 'chips', colors: on };
      pieces.add(g);
      chipEls[i] = g;
    }
    if (cell.covered) {
      const g = new THREE.Group();
      const knob = mesh(knobGeo, knobMat);
      knob.position.z = COVER_H / 2 + 0.02;
      g.add(mesh(coverGeo, coverMat), knob);
      g.position.set(c.x, c.y, COVER_H / 2 + 0.004);
      g.userData = { i, kind: 'cover' };
      pieces.add(g);
      coverEls[i] = g;
    }
    const el = pop === COVER ? coverEls[i] : pop !== null ? chipEls[i] : null;
    if (el && !reduced()) {
      el.userData.rest = el.position.z;
      el.position.z += 0.35;
      anims.push({ el, t0: performance.now() });
    }
  }
  function drawPage() {
    for (let i = 0; i < N; i++) drawCell(i);
    print.material.map = sheet(state.times);
    print.material.needsUpdate = true;
  }

  // Lay or lift the chosen chip or cover on number i. Returns whether anything changed.
  const holds = (i, k = state.tool) => (k === COVER ? cells[i].covered : cells[i].chips.has(k));
  function apply(i, add, k = state.tool) {
    const cell = cells[i];
    if (k === COVER) {
      if (cell.covered === add) return false;
      cell.covered = add;
    } else {
      // a covered number takes no chips until its cover comes off
      if (cell.covered || cell.chips.has(k) === add) return false;
      if (add) cell.chips.add(k);
      else cell.chips.delete(k);
    }
    drawCell(i, add ? k : null);
    buzz(add ? 4 : 3);
    return true;
  }

  // ── RECORD ── how many numbers each colour is on, and how many carry two or more colours
  const counts = () => ({
    ...Object.fromEntries(CHIPS.map((c, k) => [c.name, cells.filter((x) => x.chips.has(k)).length])),
    shared: cells.filter((x) => x.chips.size > 1).length,
    covered: cells.filter((x) => x.covered).length,
  });
  let liveTimer = 0;
  function changed(speak = true) {
    const n = counts();
    const items = CHIPS.filter((c) => n[c.name]).map((c) => `<span><i style="background:${c.color}"></i>${n[c.name]}</span>`);
    if (n.shared) {
      const on = [...new Set(cells.filter((x) => x.chips.size > 1).flatMap((x) => [...x.chips]))].sort();
      const stops = on.map((k, j) => `${CHIPS[k].color} ${(j * 100) / on.length}% ${((j + 1) * 100) / on.length}%`).join(',');
      items.push(`<span><i style="background:conic-gradient(${stops})"></i>${n.shared}</span>`);
    }
    $('rec').innerHTML = items.join('');
    $('record').classList.toggle('off', !state.record);
    requestRender();
    if (!speak) return;
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      const parts = CHIPS.filter((c) => n[c.name]).map((c) => `${c.name} on ${n[c.name]}`);
      if (n.covered) parts.push(`${n.covered} covered`);
      live.textContent = parts.length ? 'Chips: ' + parts.join(', ') + '.' : 'The chart is clear.';
    }, 500);
  }

  // ── BUTTONS ──
  function choose(k) {
    state.tool = k;
    for (let j = 0; j <= COVER; j++) $('bin' + j).setAttribute('aria-pressed', String(j === k));
    buzz(4);
  }
  for (let k = 0; k <= COVER; k++) $('bin' + k).onclick = () => choose(k);
  // + and ×: the chips stay put, so a pattern can be seen in both tables
  function setTimes(on) {
    state.times = on;
    $('opBtn').setAttribute('aria-pressed', String(on));
    $('opBtn').setAttribute('aria-label', on ? 'Addition table' : 'Multiplication table');
    $('opBtn').title = on ? 'Addition table' : 'Multiplication table';
    $('opGlyph').textContent = on ? '+' : '×';
    drawPage();
    changed(false);
    live.textContent = on ? 'Multiplication table.' : 'Addition table.';
    buzz(6);
  }
  $('opBtn').onclick = () => setTimes(!state.times);
  // An edge number lays (or lifts) the chosen chip along its whole row or column.
  function layLine(kind, k) {
    const line = Array.from({ length: SIDE }, (_, j) => (kind === 'r' ? k * SIDE + j : j * SIDE + k));
    const add = !line.every((i) => holds(i));
    let any = false;
    for (const i of line) any = apply(i, add) || any;
    if (any) changed(), buzz(10);
    return any;
  }
  function setRecord(on) {
    state.record = on;
    $('recordBtn').setAttribute('aria-pressed', String(on));
    changed(false);
    if (on) {
      const n = counts();
      live.textContent = 'Counts: ' + CHIPS.map((c) => `${c.name} ${n[c.name]}`).join(', ') + `, shared ${n.shared}.`;
    }
  }
  $('recordBtn').onclick = () => setRecord(!state.record);
  function clearAll() {
    cells.forEach((c) => (c.chips.clear(), (c.covered = false)));
    drawPage();
    buzz(8);
    changed();
  }
  $('clearBtn').onclick = clearAll;

  // ── KEYBOARD ── arrows move a ring from number to number, Space lays or lifts there
  const cursor = new THREE.Mesh(
    (() => {
      const o = 0.5,
        n = CUBE_EDGE / 2 + 0.015;
      const s = new THREE.Shape([new THREE.Vector2(-o, -o), new THREE.Vector2(o, -o), new THREE.Vector2(o, o), new THREE.Vector2(-o, o)]);
      s.holes.push(new THREE.Path([new THREE.Vector2(-n, -n), new THREE.Vector2(-n, n), new THREE.Vector2(n, n), new THREE.Vector2(n, -n)]));
      return new THREE.ShapeGeometry(s);
    })(),
    cursorMat,
  );
  cursor.visible = false;
  group.add(cursor);
  function moveCursor(i) {
    state.cursor = i;
    const c = centre(i);
    cursor.position.set(c.x, c.y, 0.006);
    cursor.visible = state.cursorShown;
    requestRender();
  }
  function describe(i) {
    const c = cells[i];
    if (c.covered) return 'Covered.';
    const on = [...c.chips].sort().map((k) => CHIPS[k].name);
    return `${rowOf(i)} ${state.times ? 'times' : 'plus'} ${colOf(i)}, ${numOf(i)}` + (on.length ? `, ${on.join(' and ')} chip` : '');
  }
  on('keydown', (e) => {
    const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -SIDE, ArrowDown: SIDE }[e.key];
    const i = state.cursor;
    if (mv) {
      state.cursorShown = true;
      const n = i + mv;
      if (!((mv === -1 && i % SIDE === 0) || (mv === 1 && i % SIDE === SIDE - 1) || n < 0 || n >= N)) moveCursor(n);
      else moveCursor(i);
      live.textContent = describe(state.cursor);
    } else if (e.key === ' ' || e.key === 'Enter') {
      state.cursorShown = true;
      moveCursor(i);
      apply(i, !holds(i));
      changed();
      live.textContent = describe(i);
    } else if (e.key === 'x' || e.key === 'X' || e.key === '*') setTimes(!state.times);
    else if (['1', '2', '3', '4'].includes(e.key)) choose(+e.key - 1);
    else return;
    e.preventDefault();
  });

  // ── POINTER ── the Garden hands this tool every pointer that starts on it.
  // Tap or drag across numbers with the chosen chip or cover. The first number decides: a stroke that
  // starts on a number without it lays it, one that starts on it lifts it.
  const caster = new THREE.Raycaster();
  const face = new THREE.Plane(new V3(0, 0, 1), 0);
  function cellAt(x, y) {
    const r = ctx.canvas?.getBoundingClientRect?.() ?? { left: 0, top: 0, width: innerWidth, height: innerHeight };
    ctx.localRay(caster, new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2));
    const p = caster.ray.intersectPlane(face, new V3());
    if (!p) return -1;
    const col = Math.floor(p.x),
      row = Math.floor(-p.y);
    return col >= 0 && col < SIDE && row >= 0 && row < SIDE ? row * SIDE + col : -1;
  }
  // an edge number under the point: { kind: 'r' | 'c', k }
  function headAt(x, y) {
    const r = ctx.canvas?.getBoundingClientRect?.() ?? { left: 0, top: 0, width: innerWidth, height: innerHeight };
    ctx.localRay(caster, new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2));
    const p = caster.ray.intersectPlane(new THREE.Plane(new V3(0, 0, 1), -0.03), new V3());
    if (!p) return null;
    if (p.y > 0.05 && p.y < EDGE && p.x >= 0 && p.x < SIDE) return { kind: 'c', k: Math.floor(p.x) };
    if (p.x < -0.05 && p.x > -EDGE && -p.y >= 0 && -p.y < SIDE) return { kind: 'r', k: Math.floor(-p.y) };
    return null;
  }
  let stroke = null;
  on('pointerdown', (e) => {
    const h = headAt(e.clientX, e.clientY);
    if (h) {
      stroke = null;
      layLine(h.kind, h.k);
      return;
    }
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0) return (stroke = null);
    stroke = { id: e.pointerId, add: !holds(i), last: i, done: [], tool: state.tool };
    if (apply(i, stroke.add)) (stroke.done.push(i), changed());
    state.cursor = i;
    if (state.cursorShown) moveCursor(i);
  });
  on('pointermove', (e) => {
    if (e.pointerType === 'mouse' && ctx.canvas) ctx.canvas.style.cursor = cellAt(e.clientX, e.clientY) >= 0 || headAt(e.clientX, e.clientY) ? 'pointer' : '';
    if (!stroke || e.pointerId !== stroke.id) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0 || i === stroke.last) return;
    stroke.last = i;
    if (apply(i, stroke.add)) (stroke.done.push(i), changed());
  });
  on('pointerup', (e) => {
    if (stroke && e.pointerId === stroke.id) stroke = null;
  });
  // A stroke the room takes back (a second finger joins to pan) leaves the chart as it was.
  on('pointercancel', (e) => {
    if (!stroke || e.pointerId !== stroke.id) return;
    const s = stroke;
    stroke = null;
    for (const i of s.done) apply(i, !s.add, s.tool);
    changed();
  });

  // ── MOTION ── a laid chip or cover drops the last few centimetres and settles
  function tick(now) {
    if (!anims.length) return false;
    for (let k = anims.length - 1; k >= 0; k--) {
      const a = anims[k],
        t = Math.min(1, (now - a.t0) / 180);
      const z = a.el.userData.rest;
      a.el.position.z = z + 0.35 * (1 - t) * (1 - t);
      if (t >= 1 || !a.el.parent) {
        a.el.position.z = z;
        anims.splice(k, 1);
      }
    }
    return true;
  }

  drawPage();
  moveCursor(0);
  changed(false);

  return {
    bounds: () => new THREE.Box3(new V3(-EDGE - M, -W - M, -TILE_H - PLATE), new V3(W + M, EDGE + M, 0.3)),
    // Zero is the left edge of the 0 column: column c spans c to c + 1, like the Number Line's cubes.
    zero: () => new V3(0, 0, 0),
    directTap: (x, y) => cellAt(x, y) >= 0 || !!headAt(x, y),
    save: () => ({
      times: state.times,
      tool: state.tool === COVER ? 'cover' : CHIPS[state.tool].name,
      record: state.record,
      cursor: [rowOf(state.cursor), colOf(state.cursor)],
      ...counts(),
      // every marked fact: [row, column, value, chip colours, covered]
      marks: cells.flatMap((c, i) => (c.chips.size || c.covered ? [[rowOf(i), colOf(i), numOf(i), [...c.chips].sort().map((k) => CHIPS[k].name), c.covered]] : [])),
    }),
    // the centre of each fact's tile, f<r>x<c>, and each edge number, r<k> (down the left) and c<k> (along the back)
    targets: () => {
      const t = {};
      for (let i = 0; i < N; i++) t[`f${rowOf(i)}x${colOf(i)}`] = centre(i).setZ(0.04);
      for (let k = 0; k < SIDE; k++) (t['r' + k] = headCentre('r', k).setZ(0.04)), (t['c' + k] = headCentre('c', k).setZ(0.04));
      return t;
    },
    tick,
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
