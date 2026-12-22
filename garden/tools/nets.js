// Native Garden rebuild of apps/nets/index.html. An Upper Garden floor tool: catalog row ['nets', 'Nets', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (6.G.4, 7.G.6): a solid's surface is a set of flat faces, and the net lays them out
// so their areas add up to the surface area. A rectangular prism, a triangular prism (a tent) or a square
// pyramid stands on a porcelain mat with its faces hinged at their edges. Fold it open and the faces lie
// flat; fold it closed and they rise back into the solid. Rectangles are ruled into unit squares (here a
// unit is 5 cm, so the 4 by 2 by 3 box is shoebox sized). Drag the solid up or down to open or close it,
// and left or right to turn it; tap it to open it all the way or fold it all the way. The buttons above
// choose the solid and change its measurements; the eye writes the faces' areas and their total.
import * as THREE from 'three';
import { V3, buzz, refuse, phys, porcelain, mesh, box, decal, relabel, pointer, gestures, reduced, RECORD_CSS, EYE, button, readout, PIC, glyph, FONT } from '../kit.js';

export const UNIT = 0.5;
const COLORS = { base: 0xe8e2d6, side: 0x4169e1, end: 0xdc143c, top: 0x4cbb17, tri: 0xff9f0a };
export const DIMS = {
  box: [
    ['L', 'length', 1, 6],
    ['W', 'width', 1, 6],
    ['H', 'height', 1, 6],
  ],
  prism: [
    ['L', 'length', 1, 6],
    ['B', 'base side', 2, 6],
    ['S', 'slant side', 2, 7],
  ],
  pyramid: [
    ['B', 'base side', 2, 6],
    ['S', 'slant height', 2, 7],
  ],
};
export const KINDS = ['box', 'prism', 'pyramid'];
// which way each measurement runs, drawn
const DIM_PIC = { L: PIC.wide, W: PIC.deep, B: PIC.wide, H: PIC.tall, S: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3 2.5 13.5h11L8 3Z" stroke-opacity="0.35"/><path d="M8 3l5.5 10.5"/></svg>' };
const NAMES = { box: 'rectangular prism', prism: 'triangular prism', pyramid: 'square pyramid' };
const START = () => ({ box: { L: 4, W: 2, H: 3 }, prism: { L: 5, B: 6, S: 5 }, pyramid: { B: 4, S: 3 } });
const triH = (B, S) => Math.sqrt(S ** 2 - (B / 2) ** 2);
// The faces' areas, added up: the surface area. An end triangle's area isn't always whole; it shows to one place.
export function areas(kind, d) {
  let parts;
  if (kind === 'box') parts = [d.L * d.W, d.L * d.W, d.L * d.H, d.L * d.H, d.W * d.H, d.W * d.H];
  else if (kind === 'prism') {
    const tri = (d.B * triH(d.B, d.S)) / 2;
    parts = [d.B * d.L, d.S * d.L, d.S * d.L, tri, tri];
  } else parts = [d.B * d.B, ...Array(4).fill((d.B * d.S) / 2)];
  parts = parts.map((v) => (Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : Math.round(v * 10) / 10));
  const total = Math.round(parts.reduce((p, q) => p + q, 0) * 10) / 10;
  return parts.join(' + ') + (parts.some((v) => !Number.isInteger(v)) ? ' ≈ ' : ' = ') + total;
}

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ICON = {
    box: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 5.5 8 3l5.5 2.5v6L8 14l-5.5-2.5z"/><path d="M2.5 5.5 8 8l5.5-2.5M8 8v6"/></svg>',
    prism: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 12.5 5.5 4h6l3 8.5z"/><path d="M5.5 4 8.5 12.5"/></svg>',
    pyramid: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5 2 11.5l6 2.5 6-2.5z"/><path d="M8 2.5V14"/></svg>',
  };
  const dimRow = (i) =>
    `<div class="tools" role="group" id="dim${i}g">${button('dim' + i + 'Less', 'Shorter', glyph('‹'))}<span class="nt-l" id="dim${i}Read"></span>${button('dim' + i + 'More', 'Longer', glyph('›'))}</div>`;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Solid">
${KINDS.map((k) => button('kind_' + k, 'A ' + NAMES[k], ICON[k], k === 'box')).join('\n')}
</div>
${dimRow(0)}${dimRow(1)}${dimRow(2)}
<div class="tools" role="group" aria-label="Fold">
${button('closeBtn', 'Fold it closed', glyph('‹'))}
<span class="nt-l" id="foldRead"></span>
${button('openBtn', 'Open it out', glyph('›'))}
${button('recordBtn', 'Show the faces\u2019 areas', EYE, false)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.nt-l { align-self: center; font: 700 13px ${FONT}; color: #3a3d42; min-width: 3em; text-align: center; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let kind = 'box',
    dims = START(),
    t = 0, // 0 folded, 1 flat
    yaw = -0.5,
    record = false,
    goal = null; // where a tap sends the fold
  let hinges = [];

  // ── THE MAT AND THE SOLID ── built as in the original (y up), then stood on the floor
  const mat = mesh(box(1, 1, 0.12, 0.1), porcelain(), false);
  mat.position.z = -0.06;
  mat.receiveShadow = true;
  mat.userData.pick = { solid: true };
  group.add(mat);
  const inner = new THREE.Group();
  inner.rotation.x = Math.PI / 2;
  inner.scale.setScalar(UNIT);
  inner.position.z = 0.02;
  group.add(inner);
  const model = new THREE.Group();
  model.userData.pick = { solid: true };
  inner.add(model);
  const recTag = decal(' ', '#1D1D1F', 9, 0.7, { weight: 800 });
  recTag.visible = false;
  group.add(recTag);

  // A face lies flat in the xz-plane, starting at its hinge (z = 0) and running out along +z.
  function face(w, d, color, tri = false) {
    const g = new THREE.Group();
    let geo;
    if (tri) {
      const sh = new THREE.Shape();
      sh.moveTo(-w / 2, 0);
      sh.lineTo(w / 2, 0);
      sh.lineTo(0, d);
      sh.closePath();
      geo = new THREE.ShapeGeometry(sh);
    } else geo = new THREE.PlaneGeometry(w, d).translate(0, d / 2, 0);
    geo.rotateX(Math.PI / 2);
    geo.scale(1, -1, 1);
    // the mirror turned the winding over; normals that agree with it light both sides of the card
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, phys(color, { roughness: 0.5, clearcoat: 0.3, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    // a thin card casts a shadow on the mat but none on itself
    m.castShadow = true;
    g.add(m);
    const pts = [];
    if (!tri) {
      for (let i = 0; i <= w; i++) pts.push(-w / 2 + i, 0, 0, -w / 2 + i, 0, d);
      for (let j = 0; j <= d; j++) pts.push(-w / 2, 0, j, w / 2, 0, j);
    } else pts.push(-w / 2, 0, 0, w / 2, 0, 0, w / 2, 0, 0, 0, 0, d, 0, 0, d, -w / 2, 0, 0);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x1d1d1f, transparent: true, opacity: 0.35 })));
    return g;
  }
  // hinge a face on an edge of its parent: the pivot sits at `at`, turned by `yawTurn` so the face runs outward
  function hinge(parent, at, yawTurn, folded, f) {
    const turn = new THREE.Group();
    turn.position.copy(at);
    turn.rotation.y = yawTurn;
    parent.add(turn);
    const pivot = new THREE.Group();
    turn.add(pivot);
    pivot.add(f);
    hinges.push({ pivot, folded });
    return pivot;
  }
  // the flat net's extent across and from front to back, and its middle front to back, in units
  function extent() {
    const d = dims[kind];
    if (kind === 'box') return { ex: d.L + 2 * d.H, ez: 2 * d.W + 2 * d.H, cz: -d.W / 2 };
    if (kind === 'prism') return { ex: d.B + 2 * d.S, ez: d.L + 2 * triH(d.B, d.S), cz: 0 };
    return { ex: d.B + 2 * d.S, ez: d.B + 2 * d.S, cz: 0 };
  }
  function build() {
    model.traverse((o) => o !== model && o.geometry?.dispose());
    model.clear();
    hinges = [];
    const d = dims[kind];
    const R = -Math.PI / 2; // a 90° fold lifts a face straight up
    if (kind === 'box') {
      const { L, W, H } = d;
      const base = face(L, W, COLORS.base);
      base.position.z = -W / 2;
      model.add(base);
      hinge(model, new V3(0, 0, W / 2), 0, R, face(L, H, COLORS.side));
      const back = hinge(model, new V3(0, 0, -W / 2), Math.PI, R, face(L, H, COLORS.side));
      hinge(back, new V3(0, 0, H), 0, R, face(L, W, COLORS.top));
      hinge(model, new V3(L / 2, 0, 0), Math.PI / 2, R, face(W, H, COLORS.end));
      hinge(model, new V3(-L / 2, 0, 0), -Math.PI / 2, R, face(W, H, COLORS.end));
    } else if (kind === 'prism') {
      // a tent: two slanted sides meet at the ridge; a triangle closes each end
      const { L, B, S } = d,
        lean = -(Math.PI - Math.acos(B / 2 / S)),
        h = triH(B, S);
      const base = face(B, L, COLORS.base);
      base.position.z = -L / 2;
      model.add(base);
      hinge(model, new V3(B / 2, 0, 0), Math.PI / 2, lean, face(L, S, COLORS.side));
      hinge(model, new V3(-B / 2, 0, 0), -Math.PI / 2, lean, face(L, S, COLORS.side));
      hinge(model, new V3(0, 0, L / 2), 0, R, face(B, h, COLORS.tri, true));
      hinge(model, new V3(0, 0, -L / 2), Math.PI, R, face(B, h, COLORS.tri, true));
    } else {
      const { B, S } = d,
        lean = -(Math.PI - Math.acos(B / 2 / S)); // each triangle leans in to meet at the top
      const base = face(B, B, COLORS.base);
      base.position.z = -B / 2;
      model.add(base);
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        hinge(model, new V3((Math.sin(a) * B) / 2, 0, (Math.cos(a) * B) / 2), a, lean, face(B, S, COLORS.tri, true));
      }
    }
    // the mat holds the flat net with room to spare, turned any way
    const { ex, ez } = extent(),
      side = Math.max(ex, ez) * UNIT + 1.2;
    // with a strip in front for the record
    mat.scale.set(side, side + 1.4, 1);
    mat.position.y = -0.7;
    recTag.position.set(0, -side / 2 - 0.72, 0.01);
    drawControls();
    pose();
    ctx.syncBounds?.(bounds());
  }
  function pose() {
    for (const h of hinges) h.pivot.rotation.x = h.folded * (1 - t);
    model.rotation.y = yaw * (1 - t); // the net settles square to the viewer
    // the flat net is centred on the mat
    model.position.z = -extent().cz * t;
    // a flap swinging from upright to flat, as far as the model has
    const a = (1 - t) * 1.5;
    readout($('foldRead'), `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 12.6h6"/><path d="M7.5 12.6 ${(7.5 + 7 * Math.cos(a)).toFixed(2)} ${(12.6 - 7 * Math.sin(a)).toFixed(2)}"/></svg>`, '', t === 0 ? 'folded' : t === 1 ? 'flat' : 'opening');
    $('closeBtn').disabled = t <= 0;
    $('openBtn').disabled = t >= 1;
    recTag.visible = record;
    if (record) relabel(recTag, areas(kind, dims[kind]), '#1D1D1F', { weight: 800 });
    requestRender();
  }
  function drawControls() {
    for (const k of KINDS) $('kind_' + k).setAttribute('aria-pressed', String(k === kind));
    const rows = DIMS[kind];
    for (let i = 0; i < 3; i++) {
      const row = rows[i];
      $('dim' + i + 'g').hidden = !row;
      if (!row) continue;
      const [k, name, lo, hi] = row,
        v = dims[kind][k];
      // the slant must be longer than half the base, or the triangles can't meet
      const minV = k === 'S' ? Math.floor(dims[kind].B / 2) + 1 : lo;
      readout($('dim' + i + 'Read'), DIM_PIC[k] ?? PIC.tall, v, `${name} ${v}`);
      $('dim' + i + 'Less').disabled = v <= minV;
      $('dim' + i + 'More').disabled = v >= hi;
      $('dim' + i + 'Less').setAttribute('aria-label', 'Shorter ' + name);
      $('dim' + i + 'More').setAttribute('aria-label', 'Longer ' + name);
    }
  }
  const setT = (v) => {
    const was = t;
    t = Math.max(0, Math.min(1, v));
    if ((was < 1 && t === 1) || (was > 0 && t === 0)) buzz(8);
    pose();
  };
  for (const k of KINDS)
    $('kind_' + k).onclick = () => {
      kind = k;
      build();
      buzz(6);
      live.textContent = `A ${NAMES[k]}.`;
    };
  for (let i = 0; i < 3; i++)
    for (const [suffix, step] of [
      ['Less', -1],
      ['More', 1],
    ])
      $('dim' + i + suffix).onclick = () => {
        const row = DIMS[kind][i];
        if (!row) return;
        const [k, , lo, hi] = row,
          D = dims[kind];
        const minV = k === 'S' ? Math.floor(D.B / 2) + 1 : lo;
        const v = D[k] + step;
        if (v < minV || v > hi) return refuse(ctx, $('dim' + i + suffix));
        D[k] = v;
        if (D.S !== undefined && D.S <= D.B / 2) D.S = Math.floor(D.B / 2) + 1;
        buzz(5);
        build();
        live.textContent = Object.values(D).join(' by ') + '.';
      };
  $('openBtn').onclick = () => ((goal = null), setT(Math.round(t * 6 + 1) / 6));
  $('closeBtn').onclick = () => ((goal = null), setT(Math.round(t * 6 - 1) / 6));
  $('recordBtn').onclick = () => ((record = !record), $('recordBtn').setAttribute('aria-pressed', String(record)), pose());

  // ── POINTER ── drag up or down to open or close; left or right to turn; tap to open or fold all the way
  const ptr = pointer(ctx);
  const grabAt = (x, y) => (ptr.pick(x, y, [model, mat]) ? { solid: true } : null);
  gestures(ctx, {
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: (g, down) => {
      g.x = down.clientX;
      g.y = down.clientY;
      g.yaw = yaw;
      g.t = t;
      goal = null;
    },
    move: (g, e) => {
      yaw = g.yaw + (e.clientX - g.x) / 120;
      setT(g.t + (g.y - e.clientY) / -160);
    },
    tap: () => {
      goal = t < 0.5 ? 1 : 0;
      if (reduced()) setT(goal), (goal = null);
      else requestRender();
    },
  });
  // ← → turn the solid; ↑ opens it a step, ↓ folds it a step; Space opens or folds it all the way
  on('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.preventDefault?.(), (yaw += e.key === 'ArrowLeft' ? -0.2 : 0.2), pose();
    else if (e.key === 'ArrowUp') e.preventDefault?.(), setT(Math.round(t * 6 + 1) / 6);
    else if (e.key === 'ArrowDown') e.preventDefault?.(), setT(Math.round(t * 6 - 1) / 6);
    else if (e.key === ' ') e.preventDefault?.(), setT(t < 0.5 ? 1 : 0);
  });

  let last = 0;
  function tick(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    if (goal === null) return false;
    const next = goal > t ? Math.min(goal, t + dt * 1.4) : Math.max(goal, t - dt * 1.4);
    setT(next);
    if (t === goal) goal = null;
    return true;
  }
  const bounds = () => {
    const side = mat.scale.x;
    const tall = (kind === 'box' ? dims.box.H : kind === 'prism' ? triH(dims.prism.B, dims.prism.S) : Math.sqrt(dims.pyramid.S ** 2 - (dims.pyramid.B / 2) ** 2)) * UNIT;
    return new THREE.Box3(new V3(-side / 2, -side / 2 - 1.4, -0.12), new V3(side / 2, side / 2, Math.max(0.3, tall) + 0.05));
  };
  build();

  return {
    bounds,
    focusElevation: 0.75,
    // the middle of the solid's base
    pivot: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    tick,
    save: () => ({ kind, dims: { ...dims[kind] }, t: +t.toFixed(3), yaw: +yaw.toFixed(2), record, areas: areas(kind, dims[kind]) }),
    targets: () => {
      const side = mat.scale.x;
      return { solid: new V3(0, 0, 0.3), front: new V3(0, -side / 2 + 0.3, 0), back: new V3(0, side / 2 - 0.3, 0), left: new V3(-side / 2 + 0.3, 0, 0), right: new V3(side / 2 - 0.3, 0, 0) };
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
