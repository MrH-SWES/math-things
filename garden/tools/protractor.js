// Native Garden Protractor, rebuilt from apps/protractor to Will's design (Dec 19).
// An upright instrument: catalog row ['protractor', 'Protractor', Math.PI / 2, true].
// Coordinates are local to ctx.group: the face lies in x (right) and y (up) and faces +z.
// The room's quarter turn stands it up, so +z faces the viewer. Angles are degrees,
// counterclockwise from pointing right, as on a protractor; 0 is at the right end of the baseline.
//
// The protractor is bead metal, its scale printed dark on a white enamel inlay, with a bar along the
// baseline and a hub. It is five degree-widths thick. Arms of cube enamel turn about its centre. Each arm
// is exactly one degree thick: an arm at mark d fills the degree from d to d + 1, so the angle between two
// arms is the number of one-degree slices from one to the other. An arm stops short of the numbers and
// ends in a bead to pull; past the scale a small flag in its colour stands at its mark, and a hairline joins
// the two, so the number it points to is never covered. The ray switch carries every arm on past the arc.
//
// It opens with an angle already on it, two arms with the space between them shaded, because one arm lying
// along the baseline looked like part of the frame and nobody could tell what to do (Will, Oct 21; his app
// audit, Dec 22). Pull a bead, or tap a number and the nearest arm swings to it. Arms come in black, brass
// and then white, up to three; each angle between neighbours is shaded, and the optional measure reads
// each part and the whole.
import * as THREE from 'three';
import { refuse } from '../kit.js';

const V3 = THREE.Vector3;
// Radius and centre match The Dial's face (radius 4, centred on the origin), so a protractor can stand
// square in front of a clock. Board boxes match too: both reach BOX either side of the centre.
export const R = 4; // to the outer edge of the scale band
export const BAND = R / 6; // the scale band, wide enough for 1°, 5° and 10° ticks and their numbers
const ONE = (R * Math.PI) / 180; // one degree's width at the arc: the thickness of an arm
const THICK = 5 * ONE; // the body is five degree-widths deep (Will: "we like our tools chonky")
const BASE = BAND * 0.45; // the straight bar along the baseline
export const BOX = 4.6;
export const RAY = 2.2; // a ray reaches this many radii
export const MAX_ARMS = 3;
export const LAST = 179; // an arm at 179 fills the last degree, 179 to 180
// Black enamel, white enamel and brass (Will, Dec 19). They come out black, brass, then white: white was
// hard to see as the second arm once the room had pale walls.
export const ARM_COLOURS = [0x1d1d1f, 0xf5f5f7, 0xc9a24a];
const ARM_NAMES = ['black', 'white', 'brass'],
  ARM_ORDER = [0, 2, 1];
const OPENS = [30, 80]; // the angle it opens with
const ARM_END = R - BAND - 0.1, // an arm stops short of the numbers
  BEAD_R = 0.25,
  FLAG = 0.34; // and its flag stands this far out past the scale
const ARM_Z = 0.004, // arms lie flush on the face, in front of the engraving
  ARM_DEPTH = ONE;
const SHADE = 0x4169e1;

const rad = (d) => (d * Math.PI) / 180;
// Arms sorted by mark; parts are the gaps between neighbours, whole is first to last.
export function measure(marks) {
  const s = [...marks].sort((a, b) => a - b);
  const parts = [];
  for (let i = 1; i < s.length; i++) parts.push(s[i] - s[i - 1]);
  return { sorted: s, parts, whole: s.length > 1 ? s[s.length - 1] - s[0] : 0 };
}

const ICON = (body, w = 24) =>
  `<svg width="${w}" height="24" viewBox="0 0 ${w} 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ARM = '<path d="M3 19H17" stroke-width="1.2"/><path d="M3 19 14.5 5.5 16.2 6.8Z" fill="currentColor"/>';
const CSS = `
.pr-record { padding: 4px 14px; border-radius: 16px; background: #f9f9f8e0; border: 1px solid #fff9; box-shadow: 0 2px 6px #463f3210, 0 10px 27px #463f320c; backdrop-filter: blur(16px); font-size: 22px; font-weight: 900; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; display: flex; gap: 0.3em; align-items: baseline; }
.pr-record .op { color: #aeaeb2; font-weight: 400; }
#rayBtn[aria-pressed='true'] { color: #1d1d1f; }
`;

export function mount(ctx) {
  const { group, canvas, on, requestRender, MAX_ANISO = 1 } = ctx;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const buzz = (n) => {
    try {
      if (!reduced() && navigator.vibrate) navigator.vibrate(n);
    } catch (_) {}
  };

  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Arms">
<button class="tool" id="addArm" aria-label="Add an arm" title="Add an arm">${ICON(ARM + '<path d="M18 15v6M15 18h6" stroke-width="2"/>')}</button>
<button class="tool" id="dropArm" aria-label="Take away an arm" title="Take away an arm">${ICON(ARM + '<path d="M15 18h6" stroke-width="2"/>')}</button>
<button class="tool" id="rayBtn" aria-pressed="false" aria-label="Arms or rays" title="Arms or rays">${ICON('<path d="M2 20H11" stroke-width="1.2"/><path d="M2 20 9 12" stroke-width="2.4"/><path d="M9 12 20 0" stroke-dasharray="2 2.4"/><path d="M15.5 2.2 20 0 18.6 4.6"/>')}</button>
</div>
<div class="tools" role="group" aria-label="Measure">
<button class="tool" id="recordBtn" aria-pressed="false" aria-label="Show the measure" title="Show the measure">${ICON('<path d="M1.5 12s3.9-6.9 10.5-6.9S22.5 12 22.5 12s-3.9 6.9-10.5 6.9S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3.4"/>')}</button>
<button class="tool" id="resetBtn" aria-label="Start again" title="Start again">${ICON('<path d="M3.9 9.3A8.4 8.4 0 1 1 3.6 14.4"/><path d="M3.3 3.9v5.7h5.7"/>')}</button>
</div>
</div>
<div class="record pr-record" id="record" hidden></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    CSS,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');

  // ── MATERIALS ── the Garden's bead metal and cube enamel
  // Part matte, like the dock plates. Seen head-on, bare metal mirrors the dark side of the studio
  // and the printed degrees vanish into it.
  const beadMat = new THREE.MeshPhysicalMaterial({ color: 0xd8d9dd, metalness: 0.35, roughness: 0.42, anisotropy: 0.8, clearcoat: 0.4, clearcoatRoughness: 0.2 });
  const enamel = (color) =>
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12, emissive: 0xffffff, emissiveIntensity: 0 });
  const brass = new THREE.MeshPhysicalMaterial({ color: ARM_COLOURS[2], metalness: 0.85, roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.15, emissive: 0xffffff, emissiveIntensity: 0 });
  const armMats = [enamel(ARM_COLOURS[0]), enamel(ARM_COLOURS[1]), brass];
  const shadeMat = new THREE.MeshBasicMaterial({ color: SHADE, transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const mesh = (geo, mat, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  };

  // ── THE PROTRACTOR ── the band, the baseline bar and the hub, its face at z = 0
  const band = new THREE.Shape();
  band.absarc(0, 0, R, 0, Math.PI, false);
  band.lineTo(-R, -BASE);
  band.lineTo(R, -BASE);
  band.lineTo(R, 0);
  const inner = new THREE.Path();
  inner.absarc(0, 0, R - BAND, Math.PI, 0, true);
  inner.lineTo(R - BAND, 0);
  inner.lineTo(-(R - BAND), 0);
  band.holes.push(inner);
  const bodyGeo = new THREE.ExtrudeGeometry(band, { depth: THICK, bevelEnabled: false, curveSegments: 180 });
  bodyGeo.translate(0, 0, -THICK);
  const body = mesh(bodyGeo, beadMat);
  const hubPlate = mesh(new THREE.CylinderGeometry(0.42, 0.42, THICK, 40).rotateX(Math.PI / 2).translate(0, 0, -THICK / 2), beadMat);
  group.add(body, hubPlate);

  // the engraving: ticks for every degree, a numeral every ten, the baseline and centre mark
  const PPU = 300;
  const cv = document.createElement('canvas');
  cv.width = Math.round(2 * R * PPU);
  cv.height = Math.round((R + BASE) * PPU);
  const g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = MAX_ANISO;
  const engraving = new THREE.Mesh(
    new THREE.PlaneGeometry(2 * R, R + BASE).translate(0, (R - BASE) / 2, 0),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }),
  );
  engraving.position.z = 0.004;
  engraving.renderOrder = 2;
  group.add(engraving);
  function engrave() {
    const X = (x) => (x + R) * PPU,
      Y = (y) => (R - y) * PPU;
    const at = (d, r) => [X(r * Math.cos(rad(d))), Y(r * Math.sin(rad(d)))];
    g.clearRect(0, 0, cv.width, cv.height);
    // the white inlay the scale is printed on
    g.fillStyle = '#fbfaf7';
    g.beginPath();
    g.arc(X(0), Y(0), (R - 0.03) * PPU, Math.PI, 0);
    g.arc(X(0), Y(0), (R - BAND + 0.03) * PPU, 0, Math.PI, true);
    g.closePath();
    g.fill();
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(22,24,30,0.92)';
    for (let d = 0; d <= 180; d++) {
      const len = d % 10 === 0 ? 0.36 : d % 5 === 0 ? 0.28 : 0.18; // of the band
      const [x1, y1] = at(d, R - 0.02),
        [x2, y2] = at(d, R - len * BAND);
      g.lineWidth = (d % 10 === 0 ? 0.028 : 0.013) * PPU;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
    }
    g.fillStyle = '#15171c';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let d = 0; d <= 180; d += 10) {
      const [x, y] = at(d, R - 0.67 * BAND);
      g.save();
      g.translate(x, y);
      g.rotate(rad(90 - d));
      g.font = `800 ${0.43 * BAND * PPU}px Lexend, system-ui, sans-serif`;
      g.fillText(String(d), 0, 0);
      g.restore();
    }
    // the baseline along the top of the bar, through the centre
    g.lineWidth = 0.02 * PPU;
    g.beginPath();
    g.moveTo(X(-R + 0.03), Y(0));
    g.lineTo(X(R - 0.03), Y(0));
    g.stroke();
    tex.needsUpdate = true;
    requestRender();
  }
  engrave();
  document.fonts?.ready.then(engrave);

  // the hub: a bead-metal cap over the pivot, in front of the arms
  const hub = mesh(new THREE.SphereGeometry(0.26, 32, 16), beadMat);
  hub.scale.z = 0.5;
  hub.position.z = ARM_Z + ARM_DEPTH + 0.02;
  group.add(hub);

  // the shading between neighbouring arms
  const shades = new THREE.Mesh(new THREE.BufferGeometry(), shadeMat);
  shades.position.z = 0.008;
  shades.renderOrder = 3;
  group.add(shades);

  // ── ARMS ── a prism one degree wide from the centre to just short of the numbers, its bead, a hairline
  // over the scale on the very mark, and its flag beyond (or, as a ray, all the way on)
  function slice(from, to) {
    const s = new THREE.Shape(),
      c = Math.cos(rad(1)),
      n = Math.sin(rad(1));
    s.moveTo(from, 0);
    s.lineTo(to, 0);
    s.lineTo(to * c, to * n);
    s.lineTo(from * c, from * n);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: ARM_DEPTH, bevelEnabled: false });
  }
  const armGeo = slice(0, ARM_END),
    flagGeo = slice(R + 0.02, R + FLAG),
    rayGeo = slice(R + 0.02, R * RAY),
    hairGeo = new THREE.BoxGeometry(R - ARM_END + 0.04, 0.014, 0.01).translate((R + ARM_END) / 2, 0.007, ARM_DEPTH / 2),
    beadGeo = new THREE.SphereGeometry(BEAD_R, 32, 20).translate((ARM_END - BEAD_R * 0.6) * Math.cos(rad(0.5)), (ARM_END - BEAD_R * 0.6) * Math.sin(rad(0.5)), ARM_DEPTH / 2);

  // ── STATE ──
  let arms = []; // { mark, colour, mesh, tip, shown }
  let rays = false,
    recordOn = false,
    touched = false,
    lastArm = null,
    swinging = false, // an arm is on its way to a mark that was tapped
    pulseFrom = performance.now();

  function addArmAt(mark, colour) {
    const a = { mark, colour, shown: mark, mesh: mesh(armGeo, armMats[colour]), tip: mesh(rays ? rayGeo : flagGeo, armMats[colour]) };
    a.mesh.add(a.tip, mesh(hairGeo, armMats[colour], false), mesh(beadGeo, armMats[colour]));
    a.mesh.position.z = ARM_Z + colour * 0.002;
    group.add(a.mesh);
    arms.push(a);
    return a;
  }
  // A new arm goes to the middle of the widest open stretch of the scale.
  function freeMark() {
    const s = measure(arms.map((a) => a.mark)).sorted;
    const edges = [-1, ...s, LAST + 1];
    let best = 0,
      at = 90;
    for (let i = 1; i < edges.length; i++) {
      const gap = edges[i] - edges[i - 1];
      if (gap > best) (best = gap), (at = Math.round((edges[i] + edges[i - 1]) / 2));
    }
    return Math.max(0, Math.min(LAST, at));
  }
  function addArm() {
    if (arms.length >= MAX_ARMS) return null;
    const used = new Set(arms.map((a) => a.colour));
    const colour = ARM_ORDER.find((c) => !used.has(c));
    lastArm = addArmAt(freeMark(), colour);
    buzz(6);
    changed();
    return lastArm;
  }
  function dropArm() {
    if (arms.length <= 1) return;
    // the newest colour goes first, so black stays to the end
    const a = arms.reduce((m, o) => (ARM_ORDER.indexOf(o.colour) > ARM_ORDER.indexOf(m.colour) ? o : m));
    group.remove(a.mesh);
    arms = arms.filter((o) => o !== a);
    if (lastArm === a) lastArm = arms[arms.length - 1];
    changed();
  }
  function setRays(on) {
    rays = on;
    for (const a of arms) a.tip.geometry = rays ? rayGeo : flagGeo;
    changed();
  }
  function reset() {
    for (const a of arms) group.remove(a.mesh);
    arms = [];
    rays = false;
    OPENS.forEach((mark, i) => (lastArm = addArmAt(mark, ARM_ORDER[i])));
    changed();
  }

  // ── DRAWING ──
  function show() {
    for (const a of arms) {
      if (reduced() || !swinging) a.shown = a.mark;
      a.mesh.rotation.z = rad(a.shown);
    }
    const m = measure(arms.map((a) => a.mark));
    const seen = arms.map((a) => a.shown).sort((x, y) => x - y);
    // shade each angle between neighbours, from the far edge of one arm to the near edge of the next
    const pos = [];
    for (let i = 1; i < m.sorted.length; i++) {
      const from = seen[i - 1] + 1,
        to = seen[i];
      if (to <= from + 0.01) continue;
      const geo = new THREE.RingGeometry(0.42, R - BAND, Math.max(4, Math.ceil((to - from) / 2)), 1, rad(from), rad(to - from));
      const p = geo.toNonIndexed().attributes.position.array;
      for (let k = 0; k < p.length; k++) pos.push(p[k]);
      geo.dispose();
    }
    shades.geometry.dispose();
    shades.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    // the measure: one angle, or parts and the whole
    const rec = $('record');
    rec.hidden = !recordOn || m.parts.length === 0;
    rec.innerHTML =
      m.parts.length <= 1
        ? `<span>${m.whole}°</span>`
        : m.parts.map((p) => `<span>${p}°</span>`).join('<span class="op">+</span>') + `<span class="op">=</span><span>${m.whole}°</span>`;
    $('addArm').disabled = arms.length >= MAX_ARMS;
    $('dropArm').disabled = arms.length <= 1;
    $('rayBtn').setAttribute('aria-pressed', String(rays));
    $('recordBtn').setAttribute('aria-pressed', String(recordOn));
    requestRender();
  }
  let liveTimer = 0;
  function changed() {
    show();
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      const m = measure(arms.map((a) => a.mark));
      const where = arms.map((a) => `${ARM_NAMES[a.colour]} ${rays ? 'ray' : 'arm'} at ${a.mark}`).join(', ');
      let s = where + '.';
      if (recordOn && m.parts.length) s += m.parts.length === 1 ? ` The angle is ${m.whole} degrees.` : ` ${m.parts.join(' degrees plus ')} degrees equals ${m.whole} degrees.`;
      live.textContent = s;
    }, 400);
  }

  $('addArm').addEventListener('click', addArm);
  $('dropArm').addEventListener('click', dropArm);
  $('rayBtn').addEventListener('click', () => setRays(!rays));
  $('recordBtn').addEventListener('click', () => {
    recordOn = !recordOn;
    changed();
  });
  $('resetBtn').addEventListener('click', reset);

  // ── POINTER ── an arm is caught by its angle; it turns about the centre and stops on whole degrees
  const caster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const facePlane = new THREE.Plane(new V3(0, 0, 1), -(ARM_Z + ARM_DEPTH));
  function facePoint(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ctx.localRay(caster, ndc);
    return caster.ray.intersectPlane(facePlane, new V3());
  }
  const screenOf = (local) => {
    const r = canvas.getBoundingClientRect(),
      v = local.clone().applyMatrix4(group.matrixWorld).project(ctx.camera);
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  };
  // Angle of a point on the face, in degrees, with the lower half folded onto the nearer end.
  const angleOf = (p) => {
    const a = (Math.atan2(p.y, p.x) * 180) / Math.PI;
    return a < -90 ? 180 : a < 0 ? 0 : a;
  };
  // The arm under a screen point: nearest by angle, within a fingertip of its centre line.
  function armAt(cx, cy) {
    if (!arms.length) return null;
    group.updateMatrixWorld(true);
    const p = facePoint(cx, cy);
    if (!p) return null;
    const r = Math.hypot(p.x, p.y);
    if (r < 0.25 || r > R + 0.4) return null;
    const unit = Math.hypot(screenOf(new V3(1, 0, 0)).x - screenOf(new V3(0, 0, 0)).x, screenOf(new V3(1, 0, 0)).y - screenOf(new V3(0, 0, 0)).y);
    // 24 px either side, never less than a degree and a half
    const tol = Math.max(1.5, ((24 / Math.max(1, unit)) / Math.max(r, 0.5)) * (180 / Math.PI));
    const a = (Math.atan2(p.y, p.x) * 180) / Math.PI;
    let best = null,
      bestD = tol;
    for (const arm of arms) {
      const d = Math.abs(((a - (arm.mark + 0.5) + 540) % 360) - 180);
      if (d <= bestD) (bestD = d), (best = arm);
    }
    return best;
  }
  // The mark under a point on the scale: the number it is on or beside, or else the degree itself.
  function markAt(cx, cy) {
    group.updateMatrixWorld(true);
    const p = facePoint(cx, cy);
    if (!p || p.y < -BASE) return null;
    const r = Math.hypot(p.x, p.y);
    if (r < R - BAND - 0.02 || r > R + FLAG) return null;
    const a = Math.max(0, Math.min(180, (Math.atan2(p.y, p.x) * 180) / Math.PI));
    const ten = Math.round(a / 10) * 10;
    return Math.min(LAST, Math.abs(a - ten) <= 3 ? ten : Math.round(a));
  }
  // A tap on the scale swings the nearest arm there.
  function swingTo(mark) {
    if (arms.some((a) => a.mark === mark)) return refuse(ctx, arms.find((a) => a.mark === mark).mesh);
    const arm = arms.reduce((m, a) => (Math.abs(a.mark - mark) < Math.abs(m.mark - mark) ? a : m));
    arm.mark = mark;
    lastArm = arm;
    swinging = !reduced();
    calm();
    buzz(6);
    changed();
  }
  function calm() {
    touched = true;
    armMats.forEach((m) => (m.emissiveIntensity = 0));
  }
  let drag = null,
    tapped = null;
  on('pointerdown', (e) => {
    if (drag) return;
    const mark = markAt(e.clientX, e.clientY);
    tapped = mark === null ? null : { mark, id: e.pointerId, x: e.clientX, y: e.clientY };
    const arm = armAt(e.clientX, e.clientY);
    if (!arm) return;
    const p = facePoint(e.clientX, e.clientY);
    drag = { arm, id: e.pointerId, grab: angleOf(p) - arm.mark };
    lastArm = arm;
    calm();
    ui.activeElement?.blur?.();
  });
  on('pointermove', (e) => {
    if (tapped && e.pointerId === tapped.id && Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) > 6) tapped = null;
    if (!drag) {
      if (e.pointerType === 'mouse') canvas.style.cursor = armAt(e.clientX, e.clientY) ? 'grab' : markAt(e.clientX, e.clientY) !== null ? 'pointer' : '';
      return;
    }
    if (e.pointerId !== drag.id || tapped) return;
    const p = facePoint(e.clientX, e.clientY);
    if (!p || Math.hypot(p.x, p.y) < 0.2) return;
    const mark = Math.max(0, Math.min(LAST, Math.round(angleOf(p) - drag.grab)));
    if (mark !== drag.arm.mark) {
      drag.arm.mark = mark;
      if (mark % 10 === 0) buzz(4);
      changed();
    }
  });
  const end = (e) => {
    if (drag && e.pointerId === drag.id) drag = null;
  };
  on('pointerup', (e) => {
    const t = tapped;
    tapped = null;
    end(e);
    if (t && t.id === e.pointerId && t.mark !== lastArm?.mark) swingTo(t.mark);
  });
  on('pointercancel', (e) => ((tapped = null), end(e)));
  on('pointerleave', () => {
    canvas.style.cursor = '';
  });
  // Arrows turn the last arm touched a degree (Shift: ten); + and − add and take away arms; R switches rays.
  on('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const turn = { ArrowUp: 1, ArrowLeft: 1, ArrowDown: -1, ArrowRight: -1 }[e.key];
    if (turn && lastArm) {
      lastArm.mark = Math.max(0, Math.min(LAST, lastArm.mark + turn * (e.shiftKey ? 10 : 1)));
      calm();
      changed();
    } else if (e.key === '+' || e.key === '=') addArm();
    else if (e.key === '-' || e.key === '_') dropArm();
    else if (e.key === 'r' || e.key === 'R') setRays(!rays);
    else return;
    e.preventDefault();
  });

  reset();

  // Until an arm is first turned, the arms glow softly three times to say "turn me".
  function tick(now, dt = 0.016) {
    if (swinging) {
      let far = 0;
      for (const a of arms) {
        a.shown += (a.mark - a.shown) * (1 - Math.exp(-Math.min(dt, 0.05) * 11));
        far = Math.max(far, Math.abs(a.mark - a.shown));
      }
      if (far < 0.05) swinging = false;
      show();
      return swinging;
    }
    if (touched || reduced()) return false;
    const t = (now - pulseFrom) / 2500;
    const k = t < 3 ? Math.sin(Math.PI * (t % 1)) ** 2 : 0;
    armMats[0].emissiveIntensity = 0.3 * k;
    armMats[1].emissiveIntensity = 0.12 * k;
    armMats[2].emissiveIntensity = 0.25 * k;
    return t < 3;
  }

  // The protractor's own box. Rays reach past it like the Zooming Number Line's wall reaches past its
  // rail: they never move the protractor, change its seat, or lift it off its height.
  const box = new THREE.Box3(new V3(-BOX, -BOX, -THICK - 0.05), new V3(BOX, BOX, ONE + 0.3));
  const polar = (d, r) => new V3(r * Math.cos(rad(d)), r * Math.sin(rad(d)), ARM_Z + ARM_DEPTH);
  return {
    bounds: () => box,
    // The box matches The Dial's, half of it empty air. Leaning in frames the half circle itself.
    focusParts: () => [new THREE.Box3(new V3(-R - 0.3, -BASE - 0.1, -THICK), new V3(R + 0.3, R + FLAG + 0.05, ONE + 0.3))],
    directTap: (x, y) => !!armAt(x, y) || markAt(x, y) !== null,
    save: () => {
      const m = measure(arms.map((a) => a.mark));
      return {
        arms: arms.map((a) => ({ mark: a.mark, colour: ARM_NAMES[a.colour] })),
        parts: m.parts,
        whole: m.whole,
        rays,
        record: recordOn,
      };
    },
    targets: () => ({
      centre: new V3(0, 0, ARM_Z + ARM_DEPTH),
      ...Object.fromEntries(arms.map((a, i) => ['arm' + i, polar(a.mark + 0.5, 0.7 * R)])),
      // the printed numbers themselves
      ...Object.fromEntries(Array.from({ length: 19 }, (_, i) => ['n' + i * 10, polar(i * 10, R - 0.6 * BAND)])),
      // every 10° on the arc's inner band, so a test can steer a finger to an exact mark
      ...Object.fromEntries(Array.from({ length: 19 }, (_, i) => ['deg' + i * 10, polar(i * 10 + 0.5, 0.7 * R)])),
    }),
    tick,
    leave() {
      drag = null;
      canvas.style.cursor = '';
    },
  };
}
