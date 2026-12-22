// Native Garden rebuild of apps/inequalities/index.html. An Upper Garden floor tool: catalog row ['inequalities', 'Inequalities', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (6.EE.8, 7.EE.4b): an inequality like x > 3 has infinitely many solutions, and a
// number line shows them all at once. A steel line runs from −10 to 10 (or 0 to 20), one Garden unit
// (10 cm) to a whole number. One crimson bead marks the boundary: a filled bead includes its number, an
// open ring leaves it out. A blue ray runs from the bead to one end of the line, and its arrowhead says
// "and on forever". Drag the bead along the line; tap it to fill or empty it; tap the ray to turn it
// around. The eye writes the inequality: x > 3, x ≥ 3, x < 3, x ≤ 3.
import * as THREE from 'three';
import { V3, buzz, phys, porcelain, steel, mesh, box, decal, relabel, pointer, gestures, RECORD_CSS, EYE, CLEAR, button, FONT } from '../kit.js';

export const RANGES = [
  [-10, 10],
  [0, 20],
];
const START = { v: 3, closed: false, right: true };
const ROD_Z = 0.1,
  BEAD_R = 0.32,
  BEAD_Z = ROD_Z + BEAD_R;
const num = (v) => (v < 0 ? '−' + -v : String(v));
export const inequality = (st) => `x ${st.right ? (st.closed ? '≥' : '>') : st.closed ? '≤' : '<'} ${num(st.v)}`;

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const RANGE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 8h13M3 5.5v5M8 6v4M13 5.5v5"/></svg>';
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Inequality">
${button('rangeBtn', 'Line from 0 to 20', RANGE, false)}
${button('recordBtn', 'Show the inequality', EYE, false)}
${button('clearBtn', 'Start over', CLEAR)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.iq-l { font: 700 13px ${FONT}; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let st = { ...START },
    range = 0,
    record = false;
  const lo = () => RANGES[range][0],
    hi = () => RANGES[range][1];

  // ── THE LINE ──
  const lineG = new THREE.Group();
  group.add(lineG);
  const inkMat = new THREE.MeshStandardMaterial({ color: 0x2c2e33, roughness: 0.5 });
  function buildLine() {
    lineG.traverse((o) => o !== lineG && o.geometry?.dispose());
    lineG.clear();
    const a = lo(),
      b = hi(),
      L = b - a;
    const strip = mesh(box(L + 3.6, 3.4, 0.12, 0.08), porcelain(), false);
    strip.position.set((a + b) / 2, -0.3, -0.06);
    strip.receiveShadow = true;
    lineG.add(strip);
    const rod = mesh(new THREE.CylinderGeometry(0.05, 0.05, L + 0.6, 24).rotateZ(Math.PI / 2), steel(), true);
    rod.position.set((a + b) / 2, 0, ROD_Z);
    lineG.add(rod);
    for (let v = a; v <= b; v++) {
      const zero = v === 0;
      const t = mesh(box(zero ? 0.06 : 0.04, zero ? 0.5 : 0.34, 0.04, 0.01), inkMat, false);
      t.position.set(v, 0, 0.03);
      lineG.add(t);
      const s = num(v);
      const d = decal(s, zero ? '#1D1D1F' : '#3A3D42', 0.26 * s.length + 0.22, 0.42, { weight: zero ? 800 : 700 });
      d.position.set(v, -0.62, 0.01);
      lineG.add(d);
    }
    ctx.syncBounds?.(bounds());
  }

  // ── THE BEAD AND THE RAY ──
  const red = phys(0xdc143c, { roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 });
  const filled = mesh(new THREE.SphereGeometry(BEAD_R, 32, 20), red);
  const open = mesh(new THREE.TorusGeometry(BEAD_R * 0.78, BEAD_R * 0.24, 18, 40).rotateX(Math.PI / 2), red);
  const openFace = new THREE.Mesh(new THREE.CircleGeometry(BEAD_R * 0.6, 32), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }));
  openFace.rotation.x = Math.PI / 2;
  open.add(openFace);
  const bead = new THREE.Group();
  bead.add(filled, open);
  bead.userData.pick = { bead: true };
  group.add(bead);
  const blue = phys(0x4169e1, { roughness: 0.3, clearcoat: 0.6, transparent: true, opacity: 0.88 });
  const ray = new THREE.Group();
  const rayBar = mesh(box(1, 0.26, 0.16, 0.06), blue);
  const head = mesh(new THREE.ConeGeometry(0.34, 0.7, 32).rotateZ(-Math.PI / 2), blue);
  ray.add(rayBar, head);
  ray.userData.pick = { ray: true };
  group.add(ray);
  const recTag = decal(' ', '#1D1D1F', 4, 0.8, { weight: 800 });
  recTag.position.set(0, 0.95, 0.01);
  group.add(recTag);

  function draw() {
    filled.visible = st.closed;
    open.visible = !st.closed;
    bead.position.set(st.v, 0, BEAD_Z);
    // the ray runs from the bead to past the end of the line, on top of the rod
    const end = st.right ? hi() + 0.9 : lo() - 0.9,
      from = st.v,
      len = Math.max(0.05, Math.abs(end - from) - 0.35);
    const dir = st.right ? 1 : -1;
    rayBar.scale.x = len;
    rayBar.position.set(from + (dir * len) / 2, 0, 0);
    head.position.set(end, 0, 0);
    head.rotation.z = st.right ? 0 : Math.PI;
    ray.position.set(0, 0, ROD_Z + 0.02);
    recTag.visible = record;
    recTag.position.x = (lo() + hi()) / 2;
    if (record) relabel(recTag, inequality(st), '#1D1D1F', { weight: 800 });
    requestRender();
  }
  const said = () =>
    `${st.closed ? 'Filled' : 'Open'} at ${num(st.v)}, shaded to the ${st.right ? 'right' : 'left'}.` +
    (record ? ` x is ${st.right ? 'greater' : 'less'} than ${st.closed ? 'or equal to ' : ''}${num(st.v)}.` : '');
  const say = () => (live.textContent = said());
  const fill = () => ((st.closed = !st.closed), buzz(6), draw(), say());
  const turn = () => ((st.right = !st.right), buzz(8), draw(), say());
  const press = (id, v) => $(id).setAttribute('aria-pressed', String(v));
  $('rangeBtn').onclick = () => {
    // −10 to 10, or 0 to 20; the bead stays where it is if it fits, or moves to the nearest end
    range = 1 - range;
    st.v = Math.max(lo(), Math.min(hi(), st.v));
    press('rangeBtn', range === 1);
    $('rangeBtn').setAttribute('aria-label', range ? 'Line from −10 to 10' : 'Line from 0 to 20');
    buildLine();
    draw();
    buzz(6);
  };
  $('recordBtn').onclick = () => ((record = !record), press('recordBtn', record), draw(), say());
  $('clearBtn').onclick = () => ((st = { ...START }), draw(), buzz(8), say());

  // ── POINTER ── drag the bead along the line; tap it to fill or empty it; tap the ray to turn it around
  const ptr = pointer(ctx);
  const grabAt = (x, y) => {
    const o = ptr.pick(x, y, [bead, ray]);
    return o ? { ...o.userData.pick } : null;
  };
  gestures(ctx, {
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: (g) => (g.ray ? false : undefined),
    move: (g, e) => {
      const p = ptr.onZ(e.clientX, e.clientY, BEAD_Z);
      if (!p) return;
      const v = Math.max(lo(), Math.min(hi(), Math.round(p.x)));
      if (v !== st.v) (st.v = v), buzz(2), draw();
    },
    drop: () => say(),
    tap: (g) => (g.ray ? turn() : fill()),
  });
  // ← → move the bead; Space fills or empties it; D turns the ray around
  on('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault?.();
      st.v = Math.max(lo(), Math.min(hi(), st.v + (e.key === 'ArrowRight' ? 1 : -1)));
      draw();
      say();
    } else if (e.key === ' ' || e.key === 'Enter') e.preventDefault?.(), fill();
    else if (e.key === 'd' || e.key === 'D') turn();
  });

  const bounds = () => new THREE.Box3(new V3(lo() - 1.8, -2.0, -0.12), new V3(hi() + 1.8, 1.4, 0.7));
  buildLine();
  draw();

  return {
    bounds,
    focusElevation: 0.8,
    // 0 on the line
    zero: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    save: () => ({ ...st, range: [lo(), hi()], record, text: inequality(st) }),
    targets: () => {
      const t = { bead: bead.position.clone() };
      const end = st.right ? hi() : lo();
      t.ray = new V3((st.v + end) / 2 + (st.right ? 0.5 : -0.5), 0, ROD_Z + 0.1);
      for (let v = lo(); v <= hi(); v++) t['v' + (v < 0 ? 'm' + -v : v)] = new V3(v, 0, BEAD_Z);
      return t;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
