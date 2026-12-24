// Native Garden rebuild of apps/circles/index.html. An Upper Garden floor tool: catalog row ['circles', 'Circles', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (7.G.4): where π comes from, twice. Roll: a wheel stands on a track and rolls one
// turn to the right, laying its red rim down as it goes; the track is marked off in diameters (blue), so
// the rim comes to a little more than 3 of them: C = π × d. Wedges: the circle lies flat, cut into equal
// wedges (4, 8, 16 or 32); they slide into a row, tips down and up, and close in on a rectangle half the
// circle around long and one radius tall: A ≈ π × r × r. Here a unit is 5 cm, so the radius-2 wheel is
// 10 cm across the middle... 20 cm across. Drag the wheel along the track, or drag the wedges sideways;
// tap either to go all the way and back. The eye writes C or A.
import * as THREE from 'three';
import { V3, buzz, phys, porcelain, steel, mesh, box, decal, relabel, pointer, gestures, reduced, RECORD_CSS, EYE, button, glyph, FONT, readout, PIC } from '../kit.js';

export const UNIT = 0.5;
export const WEDGES = [4, 8, 16, 32];
const RIM = 0xdc143c,
  DIA = 0x4169e1,
  WA = 0xff9f0a,
  WB = 0x4cbb17;
const p2 = (v) => (Math.round(v * 100) / 100).toFixed(2);
export const recordText = (mode, r) => (mode === 'roll' ? `C = π × ${2 * r} ≈ ${p2(2 * Math.PI * r)}` : `A ≈ π × ${r} × ${r} ≈ ${p2(Math.PI * r * r)}`);

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ROLL = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="6" cy="7" r="4.2"/><path d="M1 13.5h14M6 2.8v8.4"/></svg>';
  const CUT = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 2v12M2 8h12M3.8 3.8l8.4 8.4M12.2 3.8l-8.4 8.4"/></svg>';
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Circle">
${button('mode_roll', 'Roll it along a line', ROLL, true)}
${button('mode_wedges', 'Cut it into wedges', CUT, false)}
</div>
<div class="tools" role="group" aria-label="Radius">
${button('rLess', 'Smaller circle', glyph('‹'))}
<span class="ci-l" id="rRead"></span>
${button('rMore', 'Bigger circle', glyph('›'))}
</div>
<div class="tools" role="group" id="nGroup" aria-label="Wedges" hidden>
${button('nLess', 'Fewer wedges', glyph('‹'))}
<span class="ci-l" id="nRead"></span>
${button('nMore', 'More wedges', glyph('›'))}
</div>
<div class="tools" role="group" aria-label="Move">
${button('backBtn', 'Back toward the circle', glyph('‹'))}
<span class="ci-l" id="tRead"></span>
${button('fwdBtn', 'On toward the line', glyph('›'))}
${button('recordBtn', 'Show the record', EYE, false)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.ci-l { align-self: center; font: 700 13px ${FONT}; color: #3a3d42; min-width: 3.4em; text-align: center; } .ci-l .ci-way { width: 60px; height: 20px; } .ci-l .ci-way + b { display: none; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let mode = 'roll',
    r = 2,
    n = 8,
    t = 0,
    record = false,
    goal = null;

  const sceneG = new THREE.Group();
  group.add(sceneG);
  const recTag = decal(' ', '#1D1D1F', 8, 0.55, { weight: 800 });
  group.add(recTag);
  let parts = {};
  const dispose = () => sceneG.traverse((o) => o !== sceneG && o.geometry?.dispose());

  // ── ROLL ── an upright wheel on a track marked in diameters
  function buildRoll() {
    const R = r * UNIT,
      C = 2 * Math.PI * R,
      d = 2 * R;
    const x0 = -R - 0.6,
      x1 = C + R + 0.6;
    const board = mesh(box(x1 - x0, 3.8, 0.12, 0.1), porcelain(), false);
    board.position.set((x0 + x1) / 2, -0.6, -0.06);
    board.receiveShadow = true;
    sceneG.add(board);
    const ground = mesh(new THREE.CylinderGeometry(0.03, 0.03, x1 - x0 - 0.4, 16).rotateZ(Math.PI / 2), steel(), false);
    ground.position.set((x0 + x1) / 2, 0, 0); // half sunk, so the red ribbon lies over it whole
    sceneG.add(ground);
    // the track in front is marked in diameters: 1, 2, 3 and the start of a fourth
    const blue = phys(DIA, { roughness: 0.4 });
    for (let k = 0; k * d <= C + d + 1e-9; k++) {
      const x = k * d;
      const tick = mesh(box(0.04, 0.4, 0.04, 0.01), blue, false);
      tick.position.set(x, -0.45, 0.02);
      sceneG.add(tick);
      if (k) {
        const lab = decal(String(k), '#4169E1', 0.4, 0.42, { weight: 800 });
        lab.position.set(x, -0.95, 0.01);
        sceneG.add(lab);
      }
      if ((k + 1) * d <= C + d + 1e-9) {
        const full = (k + 1) * d <= C;
        const bar = mesh(box(d - 0.08, 0.12, 0.03, 0.01), new THREE.MeshStandardMaterial({ color: DIA, transparent: true, opacity: full ? 0.75 : 0.25, roughness: 0.5 }), false);
        bar.position.set(x + d / 2, -0.45, 0.02);
        sceneG.add(bar);
      }
    }
    // the rim laid down so far, a red ribbon on the ground under the wheel's path
    const laid = mesh(box(1, 0.26, 0.04, 0.01), phys(RIM, { roughness: 0.35 }), false);
    laid.position.set(0, 0, 0.02);
    sceneG.add(laid);
    // the wheel: a porcelain disc, its red rim, and a blue diameter rod across it
    const wheel = new THREE.Group();
    const disc = mesh(new THREE.CylinderGeometry(R * 0.96, R * 0.96, 0.16, 64), phys(0xf6f3ee, { roughness: 0.45, clearcoat: 0.5 }));
    wheel.add(disc);
    // one on each face; the far one stops a little short, so its end never shows over the wheel's top
    const rodMat = phys(DIA, { roughness: 0.3, clearcoat: 0.8 });
    for (const [y, len] of [[-0.1, d * 0.96], [0.06, d * 0.96 - 0.08]]) {
      const rod = mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 16).rotateX(Math.PI / 2), rodMat, false);
      rod.position.y = y;
      wheel.add(rod);
    }
    const hub = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 20), steel(), false);
    wheel.add(hub);
    const rim = mesh(new THREE.BufferGeometry(), phys(RIM, { roughness: 0.3, clearcoat: 0.8 }));
    wheel.add(rim);
    wheel.userData.pick = { wheel: true };
    sceneG.add(wheel);
    parts = { kind: 'roll', R, C, laid, wheel, rim, x0, x1 };
  }
  function poseRoll() {
    const { R, C, laid, wheel, rim } = parts;
    const th = t * 2 * Math.PI;
    wheel.position.set(t * C, 0, R);
    wheel.rotation.y = th;
    laid.scale.x = Math.max(0.0001, t * C);
    laid.position.x = (t * C) / 2;
    laid.visible = t > 0.001;
    // the rim still on the wheel: local angles from th to a full turn, measured from the bottom toward +x
    rim.geometry.dispose();
    const arc = 2 * Math.PI - th;
    rim.visible = arc > 0.002;
    if (rim.visible) rim.geometry = new THREE.TorusGeometry(R, 0.06, 10, 96, arc).rotateZ(th - Math.PI / 2).rotateX(Math.PI / 2);
  }

  // ── WEDGES ── a flat circle cut into wedges that slide into a row
  function buildWedges() {
    const R = r * UNIT,
      th = (2 * Math.PI) / n,
      rowW = Math.PI * R + (R * th) / 2;
    const w = Math.max(2 * R, rowW) + 1.6;
    const board = mesh(box(w, 2 * R + 3.8, 0.12, 0.1), porcelain(), false);
    board.position.set(0, -0.8, -0.06);
    board.receiveShadow = true;
    sceneG.add(board);
    const half = th / 2,
      shape = new THREE.Shape();
    // in the page's coordinates (y down) the tip is at 0 and the arc below it; here y is turned over
    shape.moveTo(0, 0);
    const seg = Math.max(4, Math.round(64 / n));
    for (let k = 0; k <= seg; k++) {
      const a = -half + (2 * half * k) / seg;
      shape.lineTo(R * Math.sin(a), -R * Math.cos(a));
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 1, curveSegments: 4 });
    const mA = phys(WA, { roughness: 0.4, clearcoat: 0.5 }),
      mB = phys(WB, { roughness: 0.4, clearcoat: 0.5 });
    const wedges = [];
    for (let i = 0; i < n; i++) {
      const m = mesh(geo, i % 2 ? mB : mA);
      m.userData.pick = { wedges: true };
      sceneG.add(m);
      wedges.push(m);
    }
    const red = phys(RIM, { roughness: 0.4 }),
      blue = phys(DIA, { roughness: 0.4 });
    const half_ = mesh(box(Math.PI * R, 0.05, 0.03, 0.01), red, false),
      height = mesh(box(0.05, R, 0.03, 0.01), blue, false);
    const hl = decal('π × r', '#DC143C', 1.6, 0.42, { weight: 800 }),
      vl = decal('r', '#4169E1', 0.4, 0.42, { weight: 800 });
    sceneG.add(half_, height, hl, vl);
    parts = { kind: 'wedges', R, th, rowW, wedges, half_, height, hl, vl, boardW: w };
  }
  function poseWedges() {
    const { R, th, rowW, wedges, half_, height, hl, vl } = parts;
    // the row sits centred on the circle's middle: x0 its left end, yTop its top (page coordinates, y down)
    const x0 = -(rowW / 2),
      yTop = -R / 2;
    wedges.forEach((m, i) => {
      const ang0 = (i + 0.5) * th - Math.PI,
        up = i % 2 === 1;
      const tx = x0 + (Math.floor(i / 2) + (up ? 1 : 0.5)) * R * th,
        ty = up ? yTop + R : yTop;
      const ang1 = up ? Math.PI : 0;
      let d = ang1 - ang0;
      d = ((d + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
      const x = tx * t,
        y = ty * t,
        a = ang0 + d * t;
      // in between, each wedge rides a little higher than the last, so none passes through another
      m.position.set(x, -y, 0.02 + Math.sin(Math.PI * t) * (0.12 + 0.03 * i));
      m.rotation.z = -a;
    });
    // once laid out: half the circle around along the row, and the radius up its side
    const shown = t > 0.98;
    for (const o of [half_, height, hl, vl]) o.visible = shown;
    half_.position.set(x0 + (R * th) / 2 + (Math.PI * R) / 2, -(yTop + R) - 0.35, 0.02);
    hl.position.set(half_.position.x, half_.position.y - 0.4, 0.01);
    height.position.set(x0 - 0.3, -(yTop + R / 2), 0.02);
    vl.position.set(x0 - 0.65, height.position.y, 0.01);
  }

  function build() {
    dispose();
    sceneG.clear();
    if (mode === 'roll') buildRoll();
    else buildWedges();
    $('mode_roll').setAttribute('aria-pressed', String(mode === 'roll'));
    $('mode_wedges').setAttribute('aria-pressed', String(mode === 'wedges'));
    $('nGroup').hidden = mode !== 'wedges';
    readout($('rRead'), PIC.radius, r, `radius ${r}`);
    readout($('nRead'), PIC.wedge, n, `${n} wedges`);
    $('rLess').disabled = r <= 1;
    $('rMore').disabled = r >= 5;
    $('nLess').disabled = n <= 4;
    $('nMore').disabled = n >= 32;
    pose();
    ctx.syncBounds?.(bounds());
  }
  function pose() {
    if (parts.kind === 'roll') poseRoll();
    else poseWedges();
    // how far along it is, as a dot on its way from the circle to the line
    readout($('tRead'), `<svg class="ci-way" viewBox="0 0 48 16" aria-hidden="true"><circle cx="6" cy="8" r="4.6"/><path d="M40 8h7M13 8h24" stroke-opacity="0.35"/><path d="M40 5v6M47 5v6"/><circle cx="${13 + 24 * t}" cy="8" r="2.6" fill="currentColor"/></svg>`, '', t === 0 ? 'a circle' : t === 1 ? (mode === 'roll' ? 'rolled out' : 'in a row') : 'moving');
    $('backBtn').disabled = t <= 0;
    $('fwdBtn').disabled = t >= 1;
    recTag.visible = record;
    const b = bounds();
    recTag.position.set((b.min.x + b.max.x) / 2, b.min.y + 0.5, 0.01);
    if (record) relabel(recTag, recordText(mode, r), '#1D1D1F', { weight: 800 });
    requestRender();
  }
  const setT = (v) => {
    const was = t;
    t = Math.max(0, Math.min(1, v));
    if ((was < 1 && t === 1) || (was > 0 && t === 0)) buzz(8);
    pose();
  };
  for (const m of ['roll', 'wedges'])
    $('mode_' + m).onclick = () => {
      mode = m;
      t = 0;
      goal = null;
      build();
      buzz(6);
      live.textContent = m === 'roll' ? 'A circle that rolls out along a line marked in diameters.' : 'A circle cut into wedges.';
    };
  const change = (fn, say) => () => (fn(), (goal = null), build(), buzz(5), (live.textContent = say()));
  $('rLess').onclick = change(() => (r = Math.max(1, r - 1)), () => `Radius ${r}.`);
  $('rMore').onclick = change(() => (r = Math.min(5, r + 1)), () => `Radius ${r}.`);
  $('nLess').onclick = change(() => (n = WEDGES[Math.max(0, WEDGES.indexOf(n) - 1)]), () => `${n} wedges.`);
  $('nMore').onclick = change(() => (n = WEDGES[Math.min(3, WEDGES.indexOf(n) + 1)]), () => `${n} wedges.`);
  $('fwdBtn').onclick = () => ((goal = null), setT(Math.round(t * 8 + 1) / 8));
  $('backBtn').onclick = () => ((goal = null), setT(Math.round(t * 8 - 1) / 8));
  $('recordBtn').onclick = () => ((record = !record), $('recordBtn').setAttribute('aria-pressed', String(record)), pose());

  // ── POINTER ── drag the wheel along the track, or the wedges sideways; tap to go all the way and back
  const ptr = pointer(ctx);
  const grabAt = (x, y) => {
    const o = ptr.pick(x, y, mode === 'roll' ? [parts.wheel] : parts.wedges);
    return o ? { ...o.userData.pick } : null;
  };
  gestures(ctx, {
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: (g, down) => {
      goal = null;
      g.t = t;
      if (g.wheel) {
        const p = ptr.onZ(down.clientX, down.clientY, parts.R);
        g.off = p ? p.x - t * parts.C : 0;
      } else g.x = down.clientX;
    },
    move: (g, e) => {
      if (g.wheel) {
        const p = ptr.onZ(e.clientX, e.clientY, parts.R);
        if (p) setT((p.x - g.off) / parts.C);
      } else setT(g.t + (e.clientX - g.x) / 260);
    },
    tap: () => {
      goal = t < 0.5 ? 1 : 0;
      if (reduced()) setT(goal), (goal = null);
      else requestRender();
    },
  });
  // ← → move a step; Space goes all the way and back
  on('keydown', (e) => {
    if (e.key === 'ArrowRight') e.preventDefault?.(), setT(Math.round(t * 8 + 1) / 8);
    else if (e.key === 'ArrowLeft') e.preventDefault?.(), setT(Math.round(t * 8 - 1) / 8);
    else if (e.key === ' ') e.preventDefault?.(), setT(t < 0.5 ? 1 : 0);
  });

  let last = 0;
  function tick(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    if (goal === null) return false;
    setT(goal > t ? Math.min(goal, t + dt * 0.7) : Math.max(goal, t - dt * 0.7));
    if (t === goal) goal = null;
    return true;
  }
  const bounds = () => {
    const R = r * UNIT;
    if (mode === 'roll') return new THREE.Box3(new V3(parts.x0 ?? -R - 0.6, -2.5, -0.12), new V3(parts.x1 ?? 2 * Math.PI * R + R + 0.6, 1.3, 2 * R + 0.1));
    const w = parts.boardW ?? 2 * R + 1.6;
    return new THREE.Box3(new V3(-w / 2, -R - 2.7, -0.12), new V3(w / 2, R + 1.1, 0.2));
  };
  build();

  return {
    bounds,
    focusElevation: 0.7,
    // the circle's middle at the start: the wheel's first touch on the track, or the flat circle's centre
    pivot: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    tick,
    save: () => ({ mode, r, n, t: +t.toFixed(3), record, text: recordText(mode, r) }),
    targets: () => {
      const T = {};
      if (mode === 'roll') {
        T.wheel = parts.wheel.position.clone().add(new V3(0, -0.1, 0));
        for (let k = 0; k <= 8; k++) T['at' + k] = new V3((k / 8) * parts.C, -0.1, parts.R);
      } else {
        const p = parts.wedges[0].position;
        T.wedges = new V3(p.x, p.y - parts.R * 0.6, 0.12);
      }
      return T;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
