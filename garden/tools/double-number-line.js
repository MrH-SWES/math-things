// Native Garden rebuild of apps/double-number-line/index.html. An Upper Garden floor tool: catalog row ['double-number-line', 'Double Number Line', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (6.RP.3a–b, 7.RP.2): two number lines share their tick marks. The far (blue) line
// counts by one number, the near (red) line by another, so every pair of ticks is the same ratio: 3 to 5,
// 6 to 10, 9 to 15. Cut each space into equal parts and the cuts find a unit rate (1 to 1 2/3). A glass
// reader stands across both lines; drag it and it snaps to the ticks and the cuts. Only 0 and the first
// pair are printed; the eye prints the rest, and the reader's two values at its ends. Both lines are
// 1.2 m long whatever their count, so more spaces means closer ticks, as in the original.
import * as THREE from 'three';
import { V3, buzz, refuse, phys, porcelain, steel, mesh, box, decal, relabel, pointer, gestures, RECORD_CSS, EYE, CLEAR, button, glyph, FONT, readout, PIC } from '../kit.js';

export const L = 12;
const Y_TOP = 1.0,
  Y_BOT = -1.0,
  ROD_Z = 0.1;
const TOP = '#4169E1',
  BOT = '#DC143C';
const START = { a: 3, b: 5, n: 6, cuts: 1, pos: 2 };
export const LIMITS = { a: [1, 50], b: [1, 50], n: [2, 12], cuts: [1, 10] };
const gcd = (p, q) => (q ? gcd(q, p % q) : p);
// a count times a position (in spaces, a multiple of 1/cuts), as a whole number, a mixed number or a fraction
export function val(per, p, cuts) {
  const num = Math.round(per * p * cuts),
    g = gcd(num, cuts),
    n = num / g,
    d = cuts / g;
  if (d === 1) return String(n);
  const w = Math.floor(n / d);
  return w ? `${w} ${n % d}/${d}` : `${n}/${d}`;
}

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Far line">
${button('aLess', 'Far line counts by less', glyph('‹'))}
<span class="dn-l" id="aRead" style="color:${TOP}">+3</span>
${button('aMore', 'Far line counts by more', glyph('›'))}
</div>
<div class="tools" role="group" aria-label="Near line">
${button('bLess', 'Near line counts by less', glyph('‹'))}
<span class="dn-l" id="bRead" style="color:${BOT}">+5</span>
${button('bMore', 'Near line counts by more', glyph('›'))}
</div>
<div class="tools" role="group" aria-label="Spaces and cuts">
${button('nLess', 'Fewer spaces', glyph('‹'))}
<span class="dn-l" id="nRead"></span>
${button('nMore', 'More spaces', glyph('›'))}
${button('cutsLess', 'Fewer cuts in each space', glyph('‹'))}
<span class="dn-l" id="cutsRead"></span>
${button('cutsMore', 'More cuts in each space', glyph('›'))}
</div>
<div class="tools" role="group" aria-label="Record">
${button('recordBtn', 'Show the record', EYE, false)}
${button('clearBtn', 'Start over', CLEAR)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.dn-l { align-self: center; font: 700 13px ${FONT}; color: #3a3d42; min-width: 3.6em; text-align: center; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let st = { ...START },
    record = false;
  const step = () => L / st.n;

  // ── THE BOARD AND THE LINES ──
  const board = mesh(box(L + 2.4, 6.4, 0.12, 0.1), porcelain(), false);
  board.position.set(L / 2, 0, -0.06);
  board.receiveShadow = true;
  group.add(board);
  for (const [y, color] of [
    [Y_TOP, 0x4169e1],
    [Y_BOT, 0xdc143c],
  ]) {
    const rod = mesh(new THREE.CylinderGeometry(0.05, 0.05, L + 0.5, 24).rotateZ(Math.PI / 2), steel(), true);
    rod.position.set(L / 2, y, ROD_Z);
    group.add(rod);
    const cap = mesh(new THREE.SphereGeometry(0.09, 16, 12), phys(color, { roughness: 0.3, clearcoat: 0.8 }), false);
    cap.position.set(L + 0.3, y, ROD_Z);
    group.add(cap);
  }
  const marksG = new THREE.Group();
  group.add(marksG);
  const inkTop = new THREE.MeshStandardMaterial({ color: 0x4169e1, roughness: 0.5 }),
    inkBot = new THREE.MeshStandardMaterial({ color: 0xdc143c, roughness: 0.5 });
  function drawLines() {
    marksG.traverse((o) => o !== marksG && o.geometry?.dispose());
    marksG.clear();
    const s = step();
    for (const [y, per, ink, color, out] of [
      [Y_TOP, st.a, inkTop, TOP, 1],
      [Y_BOT, st.b, inkBot, BOT, -1],
    ]) {
      for (let k = 0; k <= st.n; k++) {
        const x = k * s;
        const t = mesh(box(0.05, 0.46, 0.05, 0.01), ink, false);
        t.position.set(x, y, 0.035);
        marksG.add(t);
        for (let j = 1; k < st.n && j < st.cuts; j++) {
          const c = mesh(box(0.025, 0.24, 0.04, 0.005), ink, false);
          c.position.set(x + (j * s) / st.cuts, y, 0.03);
          marksG.add(c);
        }
        // 0 and the first pair are printed; the rest of the numbers are the record
        if (k > 1 && !record) continue;
        const text = String(per * k);
        const d = decal(text, color, 0.26 * text.length + 0.2, 0.44, { weight: 800 });
        d.position.set(x, y + out * 0.55, 0.01);
        marksG.add(d);
      }
    }
    readout($('aRead'), '', '+' + st.a, `Each space is ${st.a}`);
    readout($('bRead'), '', '+' + st.b, `Each space is ${st.b}`);
    readout($('nRead'), PIC.hops, st.n, `${st.n} spaces`);
    readout($('cutsRead'), PIC.cut, st.cuts, st.cuts === 1 ? 'no cuts' : `${st.cuts} parts`);
    for (const k of ['a', 'b', 'n', 'cuts']) {
      $(k + 'Less').disabled = st[k] <= LIMITS[k][0];
      $(k + 'More').disabled = st[k] >= LIMITS[k][1];
    }
  }

  // ── THE READER ── a glass bar across both lines, with its two values at its ends
  const reader = new THREE.Group();
  // It ends at the ticks, short of the printed numbers. From a low view its far end still leans over one, so the glass
  // is clear and drawn after them: it hides nothing.
  const glass = mesh(box(0.34, 2.54, 0.3, 0.12), phys(0xdfeaff, { roughness: 0.08, transparent: true, opacity: 0.3, clearcoat: 1, depthWrite: false }));
  glass.position.z = 0.15;
  glass.renderOrder = 4;
  const line = mesh(box(0.03, 2.3, 0.02, 0.005), new THREE.MeshBasicMaterial({ color: 0x1d1d1f, transparent: true, opacity: 0.6 }), false);
  line.position.z = 0.31;
  line.renderOrder = 5;
  reader.add(glass, line);
  reader.userData.pick = { reader: true };
  group.add(reader);
  const topVal = decal(' ', TOP, 2.2, 0.56, { weight: 900 }),
    botVal = decal(' ', BOT, 2.2, 0.56, { weight: 900 });
  topVal.position.set(0, Y_TOP + 1.45, 0.012);
  botVal.position.set(0, Y_BOT - 1.45, 0.012);
  reader.add(topVal, botVal);

  function draw() {
    reader.position.set(st.pos * step(), 0, 0);
    topVal.visible = botVal.visible = record;
    if (record) {
      const a = val(st.a, st.pos, st.cuts),
        b = val(st.b, st.pos, st.cuts);
      relabel(topVal, a, TOP, { weight: 900 });
      relabel(botVal, b, BOT, { weight: 900 });
    }
    requestRender();
  }
  const reading = () => (record ? `${val(st.a, st.pos, st.cuts)} and ${val(st.b, st.pos, st.cuts)}.` : `Tick ${Math.floor(st.pos)}${st.pos % 1 ? ' and a part' : ''}.`);
  const say = (t) => {
    clearTimeout(say.t);
    say.t = setTimeout(() => (live.textContent = t), 300);
  };
  function act(k, up) {
    const v = st[k] + (up ? 1 : -1);
    if (v < LIMITS[k][0] || v > LIMITS[k][1]) return refuse(ctx, $(k + (up ? 'More' : 'Less')));
    st[k] = v;
    // the reader stays on a mark: on the lines, and on a cut
    st.pos = Math.min(st.n, Math.round(st.pos * st.cuts) / st.cuts);
    buzz(5);
    drawLines();
    draw();
    say(k === 'a' || k === 'b' ? `${st.a} to ${st.b}.` : k === 'n' ? `${st.n} spaces.` : `${st.cuts} parts in each space.`);
  }
  for (const k of ['a', 'b', 'n', 'cuts']) {
    $(k + 'Less').onclick = () => act(k, false);
    $(k + 'More').onclick = () => act(k, true);
  }
  $('recordBtn').onclick = () => ((record = !record), $('recordBtn').setAttribute('aria-pressed', String(record)), drawLines(), draw());
  $('clearBtn').onclick = () => ((st = { ...START }), drawLines(), draw(), buzz(8));

  // ── POINTER ── drag the reader; it snaps to the ticks and the cuts between them
  const ptr = pointer(ctx);
  const grabAt = (x, y) => (ptr.pick(x, y, [reader]) ? { reader: true } : null);
  gestures(ctx, {
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    move: (g, e) => {
      const p = ptr.onZ(e.clientX, e.clientY, 0.3);
      if (!p) return;
      const v = Math.max(0, Math.min(st.n, Math.round((p.x / step()) * st.cuts) / st.cuts));
      if (v !== st.pos) (st.pos = v), buzz(2), draw();
    },
    drop: () => say(reading()),
  });
  // ← → move the reader a mark at a time
  on('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault?.();
    st.pos = Math.max(0, Math.min(st.n, Math.round((st.pos + (e.key === 'ArrowRight' ? 1 : -1) / st.cuts) * st.cuts) / st.cuts));
    draw();
    say(reading());
  });

  const bounds = () => new THREE.Box3(new V3(-1.2, -3.2, -0.12), new V3(L + 1.2, 3.2, 0.5));
  drawLines();
  draw();

  return {
    bounds,
    focusElevation: 1.0,
    // 0 on the near line
    zero: () => new V3(0, Y_BOT, 0),
    directTap: (x, y) => !!grabAt(x, y),
    save: () => ({ ...st, record, reading: [val(st.a, st.pos, st.cuts), val(st.b, st.pos, st.cuts)] }),
    targets: () => {
      const t = { reader: new V3(st.pos * step(), 0, 0.3) };
      for (let k = 0; k <= st.n * st.cuts; k++) t['m' + k] = new V3((k / st.cuts) * step(), 0, 0.3);
      return t;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
