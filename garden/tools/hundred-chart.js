// Adapted from apps/hundred-chart/index.html @ a2ee141. Native Garden module.
// Coordinates are local to ctx.group: x across, y away from the viewer, z up. One number is one
// Garden unit (10 cm), so the board is a metre square and column c spans x = c − 1 to c, exactly
// like cube c of the Number Line. Lay the Number Line in front, zero to zero, and its 7th cube sits
// under 7, 17, 27, … (anchors.js).
//
// The teaching move: the regular arrangement of 1–100. Lay translucent chips on numbers to make
// patterns, or brushed-metal covers to hide a number and predict it (cover 34, what is under it?
// what is just below?). Ten more is one row down, one more is one step right. A stroke that starts
// on an empty number lays the chosen chip or cover on every number it crosses; one that starts on
// a chip lifts them. A covered number takes no chips until its cover comes off. Two or three
// colours on one number share the chip as wedges. Each hundred, 1–100 up to 901–1,000, is its own
// page with its own chips and covers.
//
// Five and ten stay visible without breaking the one-unit pitch: a dark groove runs between the
// fifth and sixth rows and columns, and the tens column is printed bold, as on the Number Line.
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
export const PAGES = 10; // 1–100 up to 901–1,000
const SIDE = 10;
const TILE_H = 0.12; // porcelain tile thickness; its face is z = 0
const PLATE = 0.1; // the aluminium plate the tiles sit on
const M = 0.4; // frame around the grid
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
<div class="tools" role="group" aria-label="Hundreds">
<button class="tool" id="pagePrev" aria-label="The hundred before" title="The hundred before"><span class="hc-glyph" aria-hidden="true">‹</span></button>
<button class="tool" id="pageNext" aria-label="The next hundred" title="The next hundred"><span class="hc-glyph" aria-hidden="true">›</span></button>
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

  // ── THE MATH ── each page holds, for each of its 100 numbers, the chip colours on it and its cover
  const blank = () => Array.from({ length: 100 }, () => ({ chips: new Set(), covered: false }));
  const pages = [blank()];
  const state = { page: 0, tool: 0, record: false, cursor: 0, cursorShown: false };
  let cells = pages[0];
  const numOf = (i, page = state.page) => page * 100 + i + 1;
  // Number i (0–99 on a page) sits in row ⌊i/10⌋ from the back and column i mod 10 from the left.
  const centre = (i) => new V3((i % SIDE) + 0.5, -(Math.floor(i / SIDE) + 0.5), 0);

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
  const plate = mesh(new RoundedBoxGeometry(W + 2 * M, W + 2 * M, PLATE, 3, 0.04), aluminium, false);
  plate.position.set(W / 2, -W / 2, -TILE_H - PLATE / 2);
  group.add(plate);
  // The frame stands just proud of the tiles, so the board reads as one tray.
  const rimW = M - 0.06;
  for (const [x, y, w, h] of [
    [W / 2, M - rimW / 2, W + 2 * M, rimW],
    [W / 2, -W - M + rimW / 2, W + 2 * M, rimW],
    [-M + rimW / 2, -W / 2, rimW, W + 2 * M - 2 * rimW],
    [W + M - rimW / 2, -W / 2, rimW, W + 2 * M - 2 * rimW],
  ]) {
    const bar = mesh(new RoundedBoxGeometry(w, h, TILE_H + 0.02, 2, 0.03), aluminium);
    bar.position.set(x, y, -(TILE_H - 0.02) / 2);
    group.add(bar);
  }
  // Grooves between the fifth and sixth rows and columns: fives and tens at a glance.
  const grooveV = mesh(new THREE.BoxGeometry(0.07, W, 0.01), grooveMat, false);
  grooveV.position.set(5, -W / 2, -TILE_H + 0.006);
  const grooveH = mesh(new THREE.BoxGeometry(W, 0.07, 0.01), grooveMat, false);
  grooveH.position.set(W / 2, -5, -TILE_H + 0.006);
  group.add(grooveV, grooveH);

  const tiles = new THREE.InstancedMesh(new RoundedBoxGeometry(CUBE_EDGE, CUBE_EDGE, TILE_H, 3, 0.035), porcelain, 100);
  tiles.castShadow = tiles.receiveShadow = true;
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 100; i++) {
    const c = centre(i);
    tiles.setMatrixAt(i, m4.makeTranslation(c.x, c.y, -TILE_H / 2));
  }
  group.add(tiles);

  // The numerals: one printed sheet per hundred, laid over the tile faces.
  const sheets = new Map();
  function sheet(page) {
    if (sheets.has(page)) return sheets.get(page);
    const cv = document.createElement('canvas');
    cv.width = cv.height = SIDE * PX;
    const g = cv.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < 100; i++) {
      const v = numOf(i, page),
        s = v.toLocaleString('en-US'),
        tens = v % 10 === 0;
      const size = PX * (tens ? 0.42 : 0.4) * (s.length >= 5 ? 0.62 : s.length === 3 ? 0.84 : 1);
      g.font = `${tens ? 800 : 500} ${Math.round(size)}px ${FONT}`;
      const w = g.measureText?.(s)?.width ?? 0;
      if (w > PX * 0.8) g.font = `${tens ? 800 : 500} ${Math.floor((size * PX * 0.8) / w)}px ${FONT}`;
      g.fillStyle = tens ? '#1D1D1F' : '#3A3D42';
      g.fillText(s, ((i % SIDE) + 0.5) * PX, (Math.floor(i / SIDE) + 0.5) * PX + PX * 0.03);
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = MAX_ANISO;
    sheets.set(page, t);
    return t;
  }
  const print = new THREE.Mesh(
    new THREE.PlaneGeometry(W, W),
    new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, map: sheet(0) }),
  );
  print.position.set(W / 2, -W / 2, 0.002);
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
  const chipEls = Array(100).fill(null),
    coverEls = Array(100).fill(null);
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
    for (let i = 0; i < 100; i++) drawCell(i);
    print.material.map = sheet(state.page);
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
    $('pagePrev').disabled = state.page === 0;
    $('pageNext').disabled = state.page === PAGES - 1;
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
  function turn(d) {
    const next = state.page + d;
    if (next < 0 || next >= PAGES) return (buzz([4, 30, 4]), ctx.refuse?.($(d < 0 ? 'pagePrev' : 'pageNext')), false);
    state.page = next;
    cells = pages[next] ??= blank();
    drawPage();
    changed(false);
    live.textContent = `${numOf(0)} to ${numOf(99)}.`;
    buzz(6);
    return true;
  }
  $('pagePrev').onclick = () => turn(-1);
  $('pageNext').onclick = () => turn(1);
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
    for (const pg of pages) pg?.forEach((c) => (c.chips.clear(), (c.covered = false)));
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
    return `${numOf(i)}` + (on.length ? `, ${on.join(' and ')} chip` : '');
  }
  on('keydown', (e) => {
    const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -10, ArrowDown: 10 }[e.key];
    const i = state.cursor;
    if (mv) {
      state.cursorShown = true;
      const n = i + mv;
      if (!((mv === -1 && i % 10 === 0) || (mv === 1 && i % 10 === 9) || n < 0 || n > 99)) moveCursor(n);
      else moveCursor(i);
      live.textContent = describe(state.cursor);
    } else if (e.key === ' ' || e.key === 'Enter') {
      state.cursorShown = true;
      moveCursor(i);
      apply(i, !holds(i));
      changed();
      live.textContent = describe(i);
    } else if (e.key === 'PageDown' || e.key === ']') turn(1);
    else if (e.key === 'PageUp' || e.key === '[') turn(-1);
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
  let stroke = null;
  on('pointerdown', (e) => {
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0) return (stroke = null);
    stroke = { id: e.pointerId, add: !holds(i), last: i, done: [], tool: state.tool, page: state.page };
    if (apply(i, stroke.add)) (stroke.done.push(i), changed());
    state.cursor = i;
    if (state.cursorShown) moveCursor(i);
  });
  on('pointermove', (e) => {
    if (e.pointerType === 'mouse' && ctx.canvas) ctx.canvas.style.cursor = cellAt(e.clientX, e.clientY) >= 0 ? 'pointer' : '';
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
    if (s.page !== state.page) return;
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
    bounds: () => new THREE.Box3(new V3(-M, -W - M, -TILE_H - PLATE), new V3(W + M, M, 0.3)),
    // Zero is the left edge of the first column: column c spans c − 1 to c, like the Number Line's cubes.
    zero: () => new V3(0, 0, 0),
    directTap: (x, y) => cellAt(x, y) >= 0,
    save: () => ({
      page: state.page,
      first: numOf(0),
      tool: state.tool === COVER ? 'cover' : CHIPS[state.tool].name,
      record: state.record,
      cursor: numOf(state.cursor),
      ...counts(),
      // every marked number on every page: [number, chip colours, covered]
      marks: pages.flatMap((pg, p) =>
        (pg || []).flatMap((c, i) => (c.chips.size || c.covered ? [[numOf(i, p), [...c.chips].sort().map((k) => CHIPS[k].name), c.covered]] : [])),
      ),
    }),
    // The centre of each tile face on the page in view, by its number: n1 … n100 (or n901 … n1000).
    targets: () => Object.fromEntries(Array.from({ length: 100 }, (_, i) => ['n' + numOf(i), centre(i).setZ(0.01)])),
    tick,
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
