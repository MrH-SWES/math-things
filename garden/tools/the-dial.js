// Garden candidate. Native 3D rebuild of apps/the-dial/index.html @ d93c4eb.
// An upright board: catalog row ['the-dial', 'The Dial', Math.PI / 2, true].
// Coordinates are local to ctx.group: the face lies in x (right) and y (up) and faces +z.
// The room's quarter turn stands it up, so +z faces the viewer.
//
// The clock is sized to be read, not to a counted unit: the face is 8 units across, about a
// classroom wall clock beside Volume Space cubes. Every radial mark keeps the original's
// proportions (desktop face, radius 310 px), so PX converts an original pixel to units.
//
// Kept from the original: one geared minute hand (the hour hand follows, and every turn counts);
// wedges that shade a fraction of an hour forward from the hand and catch it at the far edge;
// the start pin and elapsed time (a band for each full hour, inward from the numerals, and an
// arc for the hour in progress); the target puck with its countdown; colour coding; numeral
// labels in three steps; the second hand; random time; real time; a typed or hidden readout.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fractionColor } from '../math-things-fractions.js';

const R = 4; // face radius in units
const F = 310; // the original desktop face radius in px
const PX = R / F;
const RIM = 340 * PX; // white chassis rim around the face
const BEZEL = 356 * PX; // brushed aluminum ring
const PALETTE = ['#DC143C', '#4169E1', '#FFD700', '#4CBB17', '#FF7F00', '#6B3FA0', '#FF00FF', '#7B00FF', '#FF9F0A', '#64D2FF', '#E57373', '#483D8B'];
const ONES = '#DC143C',
  TENS = '#4169E1',
  GREEN = '#4CBB17';
// [degrees of the hour, colour, accessible name]. A part of an hour wears the Garden's fraction colour for its size, as
// a Fraction Piece does: one quarter and three quarters are the same blue.
const WEDGES = [
  [270, fractionColor(4), 'Three quarters of an hour'],
  [180, fractionColor(2), 'Half an hour'],
  [120, fractionColor(3), 'A third of an hour'],
  [90, fractionColor(4), 'A quarter of an hour'],
  [60, fractionColor(6), 'A sixth of an hour'],
  [30, fractionColor(12), 'A twelfth of an hour'],
];
const HOUR12 = 360 * 12; // degrees of minute-hand turn in twelve hours
const OPENS = 10 * 360 + 10 * 6; // ten past ten: both hands show, clear of each other and of the 12

export function mount(ctx) {
  const { group, on, requestRender, MAX_ANISO } = ctx;
  const V3 = THREE.Vector3;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const buzz = (n) => {
    try {
      if (!reduced() && navigator.vibrate) navigator.vibrate(n);
    } catch (_) {}
  };
  const mod = (a, m) => ((a % m) + m) % m;
  // Clock angle: degrees clockwise from 12. In the face plane that is (sin, cos).
  const polar = (deg, r) => new V3(Math.sin((deg * Math.PI) / 180) * r, Math.cos((deg * Math.PI) / 180) * r, 0);

  // ── CONTROLS ──
  const pie = (deg, color) => {
    const a = ((deg - 90) * Math.PI) / 180,
      x = 12 + 10 * Math.cos(a),
      y = 12 + 10 * Math.sin(a);
    return `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#fff" stroke="#d6d7db" stroke-width="1"/><path d="M12 12V2A10 10 0 ${deg > 180 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}Z" fill="${color}" stroke="#3a3d42" stroke-opacity="0.4" stroke-width="0.9" stroke-linejoin="round"/></svg>`;
  };
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Face">
<button class="tool" id="colorBtn" aria-pressed="false" aria-label="Color code" title="Color code"><span class="wheel" aria-hidden="true"></span></button>
<button class="tool" id="minuteBtn" aria-label="Numeral labels" title="Numeral labels"><svg viewBox="0 0 40 40" class="icon-minute"><circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" stroke-width="2"/><g class="hr" fill="currentColor" font-family="Lexend, sans-serif" font-weight="900" text-anchor="middle" dominant-baseline="central"><text x="20" y="7.1" font-size="6.4">12</text><text x="32.4" y="20" font-size="7.1">3</text><text x="20" y="32.8" font-size="7.1">6</text><text x="7.6" y="20" font-size="7.1">9</text></g><g class="mn" fill="currentColor" font-family="Lexend, sans-serif" font-weight="900" text-anchor="middle" dominant-baseline="central" font-size="4.25"><text x="27.5" y="7">5</text><text x="33" y="13">10</text><text x="33" y="27">20</text><text x="27.5" y="33">25</text><text x="12.5" y="33">35</text><text x="7" y="27">40</text><text x="7" y="13">50</text><text x="12.5" y="7">55</text></g></svg></button>
<button class="tool" id="secondBtn" aria-pressed="false" aria-label="Second hand" title="Second hand"><svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="13"/><line x1="16" y1="16" x2="24.5" y2="7.5"/><circle cx="16" cy="16" r="1.6" fill="currentColor"/></svg></button>
<button class="tool" id="targetBtn" aria-pressed="false" aria-label="Target" title="Target"><svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="13"/><circle cx="16" cy="16" r="8"/><circle cx="16" cy="16" r="3" fill="currentColor"/></svg></button>
<button class="tool" id="readoutBtn" aria-pressed="false" aria-label="Hide digital time" title="Hide digital time"><svg viewBox="0 0 32 32"><path d="M3.5 16s4.7-7 12.5-7 12.5 7 12.5 7-4.7 7-12.5 7S3.5 16 3.5 16z"/><circle cx="16" cy="16" r="3.6"/><line class="slash" x1="5" y1="27" x2="27" y2="5"/></svg></button>
</div>
<div class="tools" role="group" aria-label="Time">
<button class="tool" id="spinBtn" aria-pressed="false" aria-label="Random time" title="Random time"><svg viewBox="0 0 24 24" class="go"><path d="M9.15 8.35C9.15 6.55 10.45 5.35 12.2 5.35c1.85 0 3.15 1.2 3.15 2.8 0 1.2-.65 1.9-1.8 2.67-1 .68-1.5 1.23-1.5 2.38"/><circle cx="12" cy="17.6" r="1.15" fill="currentColor" stroke="none"/></svg><svg viewBox="0 0 24 24" class="stop"><rect x="4" y="4" width="16" height="16" rx="3"/></svg></button>
<button class="tool" id="liveBtn" aria-pressed="false" aria-label="Track real time" title="Track real time"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></button>
<button class="tool" id="pinBtn" aria-pressed="false" aria-label="Start pin: mark the start time" title="Start pin"><svg viewBox="0 0 24 24"><path d="M12 3.5A8.5 8.5 0 1 1 3.5 12" stroke-opacity="0.45"/><line x1="12" y1="6.5" x2="12" y2="12.5"/><circle cx="12" cy="4.2" r="2.6" fill="currentColor" stroke="none"/></svg></button>
</div>
</div>
<div class="record dial" id="record">
<div class="readout" id="readout"><input class="dg" id="digHour" inputmode="numeric" maxlength="2" value="12" aria-label="Hour"><span class="colon">:</span><input class="dg" id="digMin" inputmode="numeric" maxlength="2" value="00" aria-label="Minutes"></div>
<div class="chips"><div class="chip count" id="countdownChip"></div><div class="chip elapsed" id="elapsedChip" aria-hidden="true"></div></div>
</div>
<div class="dock" id="wedges" role="group" aria-label="Wedges"></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    `.tools svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.icon-minute { width: 28px; height: 28px; }
.icon-minute text { stroke: none; }
.icon-minute .hr { opacity: 0.28; }
.icon-minute .mn { opacity: 0; }
#minuteBtn[data-mode="1"] .hr, #minuteBtn[data-mode="2"] .hr { opacity: 1; }
#minuteBtn[data-mode="2"] .mn { opacity: 0.88; }
.wheel { display: block; width: 22px; height: 22px; border-radius: 50%; background: conic-gradient(#DC143C, #FF7F00, #FFD700, #4CBB17, #483D8B, #4169E1, #7B00FF, #FF00FF, #DC143C); box-shadow: inset 0 0 0 1px #ffffff80; }
#colorBtn[aria-pressed="true"] .wheel { box-shadow: inset 0 0 0 2px #1d1d1f; }
#readoutBtn .slash { opacity: 0; }
#readoutBtn[aria-pressed="true"] { color: #DC143C; }
#readoutBtn[aria-pressed="true"] .slash { opacity: 1; }
#spinBtn .stop { display: none; }
#spinBtn[aria-pressed="true"] { color: #DC143C; }
#spinBtn[aria-pressed="true"] .go { display: none; }
#spinBtn[aria-pressed="true"] .stop { display: block; }
.record.dial { display: flex; align-items: center; gap: 12px; }
.readout { display: flex; align-items: center; justify-content: center; background: #2c2f33; border: 2px solid #4a5054; border-radius: 14px; padding: 4px 14px; box-shadow: inset 6px 6px 12px #0006, inset -3px -3px 6px #ffffff33; }
.dg { background: transparent; border: 0; color: #fff; font: 900 clamp(30px, 4vw, 44px) Lexend, sans-serif; letter-spacing: 2px; width: 2.2ch; min-height: 0; text-align: center; outline: none; text-shadow: 0 0 10px #ffffff4d; padding: 0; }
.dg:hover, .dg:focus { background: transparent; box-shadow: none; }
.dg:focus { color: #DC143C; text-shadow: 0 0 15px #dc143c99; }
.colon { color: #fff; font: 900 clamp(30px, 4vw, 44px) Lexend, sans-serif; margin: 0 2px; transform: translateY(-3px); }
.record.dial.hidden .dg, .record.dial.hidden .colon { opacity: 0; pointer-events: none; }
.record.dial.hidden .elapsed { display: none; }
.chips { display: flex; flex-direction: column; gap: 6px; }
.chip { display: none; background: #fff; border-radius: 12px; padding: 6px 16px; font-weight: 900; font-size: 16px; letter-spacing: -0.03em; text-align: center; min-width: 96px; box-shadow: 0 4px 12px #a6abbd55; }
.chip.on { display: block; }
.chip.count { color: #4CBB17; }
.chip.elapsed { color: #4169E1; }
.wedge { width: 52px; height: 52px; border-radius: 14px; background: #ffffffb8; box-shadow: 0 1px 3px #30251b1f, inset 0 -1px #0000000d; }
.wedge[aria-pressed="true"] { background: #fff; box-shadow: inset 0 0 0 2px #1d1d1f; }
.wedge svg { width: 32px; height: 32px; display: block; margin: auto; pointer-events: none; }
@media (max-width: 550px) { .wedge { width: 42px; height: 42px; } .wedge svg { width: 26px; height: 26px; } }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');

  // ── MATERIALS ──
  const aluminum = new THREE.MeshPhysicalMaterial({ color: 0xc7c9ce, metalness: 0.72, roughness: 0.36 });
  const porcelain = new THREE.MeshStandardMaterial({ color: 0xf6f6f5, roughness: 0.53 });
  const enamel = (color, extra = {}) =>
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.12, ...extra });
  const steel = new THREE.MeshPhysicalMaterial({ color: 0x4a5054, metalness: 0.35, roughness: 0.4, clearcoat: 0.6 });
  const mesh = (geo, mat, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  };
  // Lathe profiles are (radius, height) and stood up on Z.
  const lathe = (pts, seg = 128) =>
    new THREE.LatheGeometry(
      pts.map(([r, h]) => new THREE.Vector2(r, h)),
      seg,
    ).rotateX(Math.PI / 2);

  // ── THE CASE ── a brushed aluminum ring around a white rim, with a shallow back
  const caseBack = mesh(new THREE.CylinderGeometry(BEZEL, BEZEL, 0.36, 128).rotateX(Math.PI / 2), porcelain);
  caseBack.position.z = -0.2;
  const bezel = mesh(
    lathe([
      [RIM - 0.01, -0.02],
      [RIM - 0.01, 0.1],
      [RIM + 0.04, 0.16],
      [BEZEL - 0.05, 0.16],
      [BEZEL, 0.1],
      [BEZEL, -0.38],
    ]),
    aluminum,
  );
  group.add(caseBack, bezel);

  // ── THE FACE ── numerals, ticks and minute labels are printed on the porcelain.
  const SIZE = 2048,
    C = SIZE / 2,
    S = C / 340; // canvas px per original px
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = faceCanvas.height = SIZE;
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  faceTex.anisotropy = MAX_ANISO;
  const face = mesh(new THREE.CircleGeometry(RIM, 128), new THREE.MeshStandardMaterial({ map: faceTex, emissive: 0xffffff, emissiveMap: faceTex, emissiveIntensity: 0.32, roughness: 0.42 }), false);
  face.position.z = 0.001;
  group.add(face);
  let colorCoded = false,
    minuteMode = 0;
  function drawFace() {
    const g = faceCanvas.getContext('2d');
    g.clearRect(0, 0, SIZE, SIZE);
    // the white rim, then the face sitting slightly proud of it
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(C, C, 340 * S, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.13)';
    g.shadowBlur = 24 * S;
    g.shadowOffsetY = 8 * S;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(C, C, F * S, 0, Math.PI * 2);
    g.fill();
    g.restore();
    const at = (i, r) => [C + Math.sin((i * 6 * Math.PI) / 180) * r * S, C - Math.cos((i * 6 * Math.PI) / 180) * r * S];
    const hashR = F - 18;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < 60; i++) {
      const major = i % 5 === 0,
        color = PALETTE[Math.floor(i / 5)];
      // hash marks
      g.save();
      g.translate(C, C);
      g.rotate((i * 6 * Math.PI) / 180);
      g.fillStyle = colorCoded ? color : major ? '#86868B' : '#AEAEB2';
      const w = (major ? 4 : 2) * S,
        h = (major ? 24 : 14) * S;
      g.beginPath();
      g.roundRect(-w / 2, -hashR * S, w, h, w / 2);
      g.fill();
      g.restore();
      // hour numerals
      if (major) {
        const [x, y] = at(i, hashR - 58);
        g.fillStyle = colorCoded ? color : '#1D1D1F';
        g.font = `900 ${61.6 * S}px Lexend, system-ui, sans-serif`;
        g.letterSpacing = `${-0.065 * 61.6 * S}px`;
        g.fillText(String(i === 0 ? 12 : i / 5), x, y + 2 * S);
        g.letterSpacing = '0px';
      }
      // minute labels: landmark bubbles out in the rim, then the fine numerals inside the marks
      if (major && minuteMode >= 1) {
        const [x, y] = at(i, hashR + 32);
        g.globalAlpha = 0.94;
        g.fillStyle = color;
        g.beginPath();
        g.arc(x, y, 14 * S, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#ffffff';
        g.font = `900 ${(i === 0 ? 16.3 : 13.1) * S}px Lexend, system-ui, sans-serif`;
        g.fillText(String(i), x, y + 0.5 * S);
        g.globalAlpha = 1;
      }
      if (!major && minuteMode === 2) {
        const [x, y] = at(i, hashR - 20);
        g.globalAlpha = 0.46;
        g.fillStyle = colorCoded ? color : '#AEAEB2';
        g.font = `800 ${7.7 * S}px Lexend, system-ui, sans-serif`;
        g.fillText(String(i), x, y);
        g.globalAlpha = 1;
      }
    }
    faceTex.needsUpdate = true;
    requestRender();
  }
  drawFace();
  document.fonts?.ready.then(drawFace);

  // ── OVERLAYS ON THE FACE ── thin translucent enamel, rebuilt as the hand moves
  const overlay = (color, opacity, z) => {
    const m = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }),
    );
    m.position.z = z;
    m.renderOrder = 2;
    group.add(m);
    return m;
  };
  // An arc of the face from clock angle a, clockwise through span degrees, between two radii.
  const arcGeo = (inner, outer, a, span) =>
    new THREE.RingGeometry(inner, outer, Math.max(8, Math.ceil(span / 3)), 1, ((90 - a - span) * Math.PI) / 180, (span * Math.PI) / 180);
  const setGeo = (m, geo) => {
    m.geometry.dispose();
    m.geometry = geo;
  };
  // The shade is laid on like clear colored film: the white face takes the full color and the numerals stay black.
  const wedgeShade = overlay(0xffffff, 1, 0.004);
  Object.assign(wedgeShade.material, { blending: THREE.MultiplyBlending, premultipliedAlpha: true, toneMapped: false });
  const targetShade = overlay(GREEN, 0.18, 0.006);
  const elapsedBands = overlay(TENS, 0.3, 0.008);
  const thread = new THREE.Mesh(new THREE.BoxGeometry(2 * PX, 1, 0.01), new THREE.MeshBasicMaterial({ color: 0x9a9da3 }));
  thread.visible = false;
  group.add(thread);

  // ── HANDS ── each turns about the centre; geometry points to 12
  const hand = (w, len, back, thick, mat, z) => {
    const geo = new RoundedBoxGeometry(w, len + back, thick, 2, Math.min(w, thick) * 0.45);
    geo.translate(0, (len - back) / 2, 0);
    const m = mesh(geo, mat);
    m.position.z = z;
    group.add(m);
    return m;
  };
  const minuteMat = enamel(ONES, { emissive: new THREE.Color(ONES), emissiveIntensity: 0 });
  const hourHand = hand(16 * PX, 148 * PX, 10 * PX, 0.07, steel, 0.06);
  const minuteHand = hand(9 * PX, 282 * PX, 14 * PX, 0.06, minuteMat, 0.14);
  const secondHand = hand(3 * PX, 300 * PX, 30 * PX, 0.025, aluminum, 0.2);
  secondHand.visible = false;
  const bead = mesh(new THREE.SphereGeometry(19 * PX, 32, 16), aluminum);
  bead.scale.z = 0.6;
  bead.position.z = 0.22;
  group.add(bead);
  // The start pin: an aluminum bead pushed into the rim at the start time.
  const pin = mesh(new THREE.SphereGeometry(11 * PX * 1.3, 24, 12), aluminum);
  pin.position.z = 0.12;
  pin.visible = false;
  group.add(pin);
  // The target: a white puck with a green enamel ring that rides the face.
  const targetPuck = new THREE.Group();
  const puckR = 22 * PX * 1.25;
  targetPuck.add(
    mesh(new THREE.CylinderGeometry(puckR, puckR, 0.08, 40).rotateX(Math.PI / 2), enamel(0xffffff)),
    mesh(new THREE.TorusGeometry(puckR - 0.02, 0.035, 10, 48), enamel(GREEN)),
    mesh(new THREE.CylinderGeometry(puckR * 0.28, puckR * 0.28, 0.1, 24).rotateX(Math.PI / 2), enamel(GREEN)),
  );
  targetPuck.children.forEach((c) => (c.position.z = 0.05));
  targetPuck.visible = false;
  group.add(targetPuck);

  // ── STATE ── rotation is the minute hand's total turn in degrees; every turn counts.
  let rotation = OPENS,
    wedge = null, // { deg, start }
    targetOn = false,
    targetDeg = 0,
    pinOn = false,
    pinRotation = 0,
    secondOn = false,
    readoutHidden = false,
    liveOn = false,
    spinning = false,
    touched = false,
    pulseFrom = performance.now();
  const TARGET_R = 0.88 * R; // just inside the minute-hand tip
  // Hours and minutes both come from one floored count of whole minutes, so 4:59.9999 never reads 4:60.
  // A dragged hand can stop a hair short of a mark; EPS (a ten-thousandth of a minute) forgives that.
  const EPS = 1e-4;
  const wholeMinutes = () => Math.floor(mod(rotation, HOUR12) / 6 + EPS) % 720;
  const minutesNow = () => wholeMinutes() % 60;
  const hourNow = () => Math.floor(wholeMinutes() / 60) || 12;
  // floored like the readout, so the record always agrees with it
  const elapsedMinutes = () => Math.max(0, Math.floor(rotation / 6 + EPS) - Math.round(pinRotation / 6));
  const formatElapsed = (m) => {
    const h = Math.floor(m / 60),
      r = m % 60;
    return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${r} min`;
  };
  const spoken = (total) => {
    const h = Math.floor(total / 60),
      m = total % 60,
      part = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    return h && m ? `${part(h, 'hour')} ${part(m, 'minute')}` : h ? part(h, 'hour') : part(m, 'minute');
  };

  function show() {
    minuteHand.rotation.z = (-rotation * Math.PI) / 180;
    hourHand.rotation.z = (-rotation / 12) * (Math.PI / 180);
    // target shade: from the hand forward to the target puck
    if (targetOn) {
      const cur = mod(rotation, 360),
        span = mod(targetDeg - cur, 360);
      targetShade.visible = span >= 0.5;
      if (span >= 0.5) setGeo(targetShade, arcGeo(0.001, TARGET_R, cur, span));
      targetPuck.position.copy(polar(targetDeg, TARGET_R));
      const diff = mod(Math.round(targetDeg / 6) - (Math.round(cur / 6) % 60), 60);
      $('countdownChip').textContent = diff === 1 ? '1 min' : `${diff} min`;
    }
    targetShade.visible &&= targetOn;
    targetPuck.visible = targetOn;
    $('countdownChip').classList.toggle('on', targetOn);
    // elapsed: a band for each full hour since the pin, then the arc of this hour
    pin.visible = thread.visible = elapsedBands.visible = pinOn;
    if (pinOn) {
      const outer = (F - 102) * PX,
        inner = 30 * PX,
        w = 15.5 * PX,
        gap = 4.3 * PX;
      const pinAngle = mod(pinRotation, 360);
      const swept = Math.max(0, rotation - pinRotation);
      const laps = Math.floor(swept / 360 + 1e-9),
        part = swept - laps * 360;
      const n = laps + (part > 0.5 ? 1 : 0);
      const bw = n * (w + gap) > outer - inner ? Math.max(3 * PX, (outer - inner) / n - gap) : w;
      const geos = [];
      for (let k = 0; k < laps; k++) {
        const ro = outer - k * (bw + gap);
        geos.push(new THREE.RingGeometry(ro - bw, ro, 96, 1));
      }
      if (part > 0.5) {
        const ro = outer - laps * (bw + gap);
        geos.push(arcGeo(ro - bw, ro, pinAngle, Math.min(part, 359.9)));
      }
      setGeo(elapsedBands, geos.length ? mergeFlat(geos) : new THREE.BufferGeometry());
      const deepest = n ? outer - Math.max(0, n - 1) * (bw + gap) - bw : outer - w;
      const rimR = (F - 9) * PX;
      pin.position.copy(polar(pinAngle, rimR)).setZ(0.12);
      const r1 = rimR - 10 * PX;
      const mid = (r1 + deepest) / 2;
      thread.position.copy(polar(pinAngle, mid)).setZ(0.01);
      thread.scale.y = Math.max(0.001, r1 - deepest);
      thread.rotation.z = (-pinAngle * Math.PI) / 180;
      $('elapsedChip').textContent = formatElapsed(elapsedMinutes());
    }
    $('elapsedChip').classList.toggle('on', pinOn);
    // readout: floored like the original, and never while the student is typing in it
    if (!spinning) {
      if (ui.activeElement !== $('digHour')) $('digHour').value = String(hourNow()).padStart(2, '0');
      if (ui.activeElement !== $('digMin')) $('digMin').value = String(minutesNow()).padStart(2, '0');
    }
    requestRender();
  }
  // Ring geometries share one layout; concatenate their triangles for one translucent draw.
  function mergeFlat(geos) {
    const pos = [],
      idx = [];
    let base = 0;
    for (const g of geos) {
      const p = g.attributes.position.array;
      for (let i = 0; i < p.length; i++) pos.push(p[i]);
      const ix = g.index.array;
      for (let i = 0; i < ix.length; i++) idx.push(ix[i] + base);
      base += p.length / 3;
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setIndex(idx);
    return out;
  }

  let announceTimer = 0;
  function announceElapsed() {
    live.textContent = !pinOn ? 'Start pin removed.' : readoutHidden ? 'Start pin set.' : `Elapsed since the pin: ${spoken(elapsedMinutes())}.`;
  }
  function moved() {
    if (pinOn) {
      clearTimeout(announceTimer);
      announceTimer = setTimeout(announceElapsed, 700);
    }
    show();
  }

  // ── MODES ──
  function setLive(on) {
    liveOn = on;
    $('liveBtn').setAttribute('aria-pressed', on);
    if (on) {
      setSpin(false);
      snapToNow();
    }
    requestRender();
  }
  function snapToNow() {
    const d = new Date();
    const want = (d.getHours() % 12) * 360 + d.getMinutes() * 6 + d.getSeconds() * 0.1;
    let diff = want - mod(rotation, HOUR12);
    if (diff > HOUR12 / 2) diff -= HOUR12;
    if (diff < -HOUR12 / 2) diff += HOUR12;
    rotation += diff;
    touched = true;
    moved();
  }
  function setSpin(on) {
    if (on === spinning) return;
    if (on) {
      if (liveOn) setLive(false);
      if (pinOn) setPin(false); // a random time has no start: the pin comes out
      touched = true;
    } else {
      rotation = Math.round(rotation / 6) * 6;
      buzz([15, 10, 15]);
    }
    spinning = on;
    $('spinBtn').setAttribute('aria-pressed', on);
    $('spinBtn').setAttribute('aria-label', on ? 'Stop on a random time' : 'Random time');
    show();
  }
  function setPin(on) {
    pinOn = on;
    $('pinBtn').setAttribute('aria-pressed', on);
    $('pinBtn').setAttribute('aria-label', on ? 'Remove the start pin' : 'Start pin: mark the start time');
    if (on) {
      pinRotation = Math.round(rotation / 6) * 6;
      pinDrop = performance.now();
      buzz(12);
    }
    show();
    announceElapsed();
  }
  let pinDrop = 0;
  function setTarget(on) {
    targetOn = on;
    $('targetBtn').setAttribute('aria-pressed', on);
    // drop the target a few minutes ahead of the hand so there is a shade to see
    if (on) targetDeg = Math.round((mod(rotation, 360) + 30) / 6) * 6 % 360;
    show();
  }
  function setWedge(i) {
    const [deg, color] = WEDGES[i] || [];
    const same = wedge && wedge.deg === deg;
    wedge = !deg || same ? null : { deg, start: rotation, color };
    for (const [j, b] of [...ui.querySelectorAll('.wedge')].entries()) b.setAttribute('aria-pressed', !!wedge && j === i);
    wedgeShade.visible = !!wedge;
    if (wedge) {
      wedgeShade.material.color.set(color);
      setGeo(wedgeShade, arcGeo(0.001, R, mod(wedge.start, 360), Math.min(deg + 0.5, 359.9)));
    }
    requestRender();
  }

  // ── BUTTONS ──
  $('colorBtn').onclick = () => {
    colorCoded = !colorCoded;
    $('colorBtn').setAttribute('aria-pressed', colorCoded);
    drawFace();
  };
  $('minuteBtn').onclick = () => {
    minuteMode = (minuteMode + 1) % 3;
    $('minuteBtn').dataset.mode = minuteMode;
    buzz(10);
    drawFace();
  };
  $('secondBtn').onclick = () => {
    secondOn = !secondOn;
    secondHand.visible = secondOn;
    $('secondBtn').setAttribute('aria-pressed', secondOn);
    requestRender();
  };
  $('targetBtn').onclick = () => setTarget(!targetOn);
  $('readoutBtn').onclick = () => {
    readoutHidden = !readoutHidden;
    $('record').classList.toggle('hidden', readoutHidden);
    $('readoutBtn').setAttribute('aria-pressed', readoutHidden);
    $('readoutBtn').setAttribute('aria-label', readoutHidden ? 'Show digital time' : 'Hide digital time');
    for (const el of [$('digHour'), $('digMin')]) {
      el.disabled = readoutHidden;
      el.tabIndex = readoutHidden ? -1 : 0;
    }
    buzz(10);
  };
  $('spinBtn').onclick = () => setSpin(!spinning);
  $('liveBtn').onclick = () => setLive(!liveOn);
  $('pinBtn').onclick = () => setPin(!pinOn);
  WEDGES.forEach(([deg, color, name], i) => {
    const b = document.createElement('button');
    b.className = 'wedge';
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', name);
    b.title = name;
    b.innerHTML = pie(deg, color);
    b.addEventListener('click', () => setWedge(i));
    $('wedges').append(b);
  });

  // ── TYPED TIME ── as the original: numbers only, hour then minutes, the hand goes the short way
  function setFromInputs(commit) {
    const hs = $('digHour').value.replace(/\D/g, ''),
      ms = $('digMin').value.replace(/\D/g, '');
    if (hs === '' || ms === '') return;
    let h = Math.min(12, Math.max(1, parseInt(hs, 10) || 12)),
      m = Math.min(59, Math.max(0, parseInt(ms, 10)));
    let diff = (h % 12) * 360 + m * 6 - mod(rotation, HOUR12);
    if (diff > HOUR12 / 2) diff -= HOUR12;
    if (diff < -HOUR12 / 2) diff += HOUR12;
    rotation += diff;
    touched = true;
    if (commit) {
      $('digHour').value = String(h).padStart(2, '0');
      $('digMin').value = String(m).padStart(2, '0');
    }
    moved();
  }
  for (const el of [$('digHour'), $('digMin')]) {
    el.addEventListener('input', () => {
      if (liveOn) setLive(false);
      el.value = el.value.replace(/\D/g, '');
      if (el.id === 'digHour' && (el.value.length >= 2 || (el.value.length === 1 && +el.value > 1))) {
        $('digMin').focus();
        $('digMin').select();
      }
      setFromInputs(false);
    });
    el.addEventListener('blur', () => setFromInputs(true));
    el.addEventListener('focus', () => el.select());
    el.addEventListener('keydown', (e) => {
      e.stopPropagation(); // typing belongs to the field, not the room
      if (e.key === 'Enter') {
        setFromInputs(true);
        el.blur();
      }
      if (el.id === 'digMin' && e.key === 'Backspace' && el.value === '') $('digHour').focus();
    });
  }

  // ── POINTER ── drag anywhere on the face to turn the minute hand; drag the puck to move the target
  const caster = new THREE.Raycaster();
  const ndc = (e) => ({ x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 });
  function onFace(e) {
    ctx.localRay(caster, ndc(e));
    return caster.ray.intersectPlane(new THREE.Plane(new V3(0, 0, 1), 0), new V3());
  }
  const angleOf = (p) => mod((Math.atan2(p.x, p.y) * 180) / Math.PI, 360);
  let drag = null;
  on('pointerdown', (e) => {
    const p = onFace(e);
    if (!p || Math.hypot(p.x, p.y) > BEZEL) return;
    if (targetOn && p.distanceTo(targetPuck.position) < puckR + 0.25) {
      drag = { id: e.pointerId, target: true };
      return;
    }
    if (spinning) return;
    if (liveOn) setLive(false); // turning the hand means setting the time by hand
    touched = true;
    minuteMat.emissiveIntensity = 0;
    ui.activeElement?.blur?.();
    drag = { id: e.pointerId, last: angleOf(p) };
  });
  on('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = onFace(e);
    if (!p) return;
    const a = angleOf(p);
    if (drag.target) {
      targetDeg = mod(Math.round(a / 6) * 6, 360);
      return show();
    }
    let delta = a - drag.last;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    drag.last = a;
    // A wedge catches the hand at its far edge as it sweeps through, either way.
    if (wedge) {
      const end = wedge.start + wedge.deg,
        next = rotation + delta;
      if ((rotation < end && next >= end && delta > 0) || (rotation > end && next <= end && delta < 0)) {
        rotation = end;
        buzz(15);
        return moved();
      }
    }
    rotation += delta;
    moved();
  });
  const end = (e) => {
    if (drag && e.pointerId === drag.id) drag = null;
  };
  on('pointerup', end);
  on('pointercancel', end);
  // Arrows step the minute hand a minute (Shift: five), like a crown.
  on('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    if (spinning) setSpin(false);
    if (liveOn) setLive(false);
    touched = true;
    rotation = Math.round(rotation / 6) * 6 + step * (e.shiftKey ? 5 : 1) * 6;
    moved();
    live.textContent = `${hourNow()}:${String(minutesNow()).padStart(2, '0')}`;
  });

  show();

  // ── MOTION ──
  function tick(now, dt) {
    let busy = false;
    if (spinning) {
      rotation += Math.min(dt, 0.05) * 2400;
      show();
      busy = true;
    }
    if (liveOn) {
      snapToNow();
      busy = true;
    }
    if (secondOn) {
      const d = new Date();
      secondHand.rotation.z = (-(d.getSeconds() + d.getMilliseconds() / 1000) * 6 * Math.PI) / 180;
      busy = true;
    }
    // Until it is first turned, the minute hand glows softly three times to say "move me".
    if (!touched && !reduced()) {
      const t = (now - pulseFrom) / 2500;
      minuteMat.emissiveIntensity = t < 3 ? 0.35 * Math.sin(Math.PI * (t % 1)) ** 2 : 0;
      busy = t < 3;
    }
    if (pinDrop) {
      const t = (now - pinDrop) / 360;
      pin.position.z = 0.12 + (t < 1 && !reduced() ? (1 - t) * 0.4 : 0);
      if (t >= 1) pinDrop = 0;
      else busy = true;
    }
    return busy;
  }

  return {
    bounds: () => new THREE.Box3(new V3(-BEZEL, -BEZEL, -0.38), new V3(BEZEL, BEZEL, 0.36)),
    save: () => ({
      rotation,
      time: `${hourNow()}:${String(minutesNow()).padStart(2, '0')}`,
      wedge: wedge && { deg: wedge.deg, start: wedge.start },
      target: targetOn ? targetDeg : null,
      pin: pinOn ? pinRotation : null,
      elapsed: pinOn ? elapsedMinutes() : null,
      colorCoded,
      minuteMode,
      secondOn,
      readoutHidden,
      liveOn,
      spinning,
    }),
    targets: () => ({
      center: new V3(0, 0, 0.2),
      twelve: polar(0, 0.8 * R),
      three: polar(90, 0.8 * R),
      six: polar(180, 0.8 * R),
      nine: polar(270, 0.8 * R),
      minuteTip: polar(rotation, 0.8 * R).setZ(0.15),
      target: targetPuck.position.clone().setZ(0.1),
      // every 30° at the same radius, so a test can steer a finger round the face exactly
      ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['deg' + i * 30, polar(i * 30, 0.8 * R)])),
    }),
    tick,
    leave() {
      drag = null;
    },
  };
}
