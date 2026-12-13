import { PLACE_COLORS, placeInk } from '../place-value.js';
// Adapted from apps/zooming-number-line/index.html @ d93c4eb. Coordinates are local to group.
import * as THREE from 'three';

export function mount(ctx) {
  const { group, canvas, on, MAX_ANISO } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="header-controls">
<div class="tools" role="group" aria-label="Zoom">
<button class="tool" id="zoomOut" aria-label="Zoom out ten times" title="Zoom out ×10"><svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.3 15.3L21 21M7.5 10.5h6"/></svg></button>
<button class="tool" id="zoomIn" aria-label="Zoom in ten times" title="Zoom in ×10"><svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.3 15.3L21 21M7.5 10.5h6M10.5 7.5v6"/></svg></button>
</div>
<div class="tools" role="group" aria-label="Supports">
<button class="tool" id="eye" aria-pressed="false" aria-label="Show the heights where the colours change" title="Wall heights"><svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button>
<button class="tool" id="findBtn" aria-label="Bring the number back to the middle" title="Find the number"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/></svg></button>
</div>
</div>
</div>
<form class="problem" id="pform" autocomplete="off">
<input id="numberInput" class="num-input" type="text" inputmode="decimal" value="1844" maxlength="12" spellcheck="false" aria-label="The number, 0 to 9,999,999">
<button type="submit" hidden></button>
</form>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    ``,
  );
  const V3 = THREE.Vector3;
  const $ = (id) => ui.getElementById(id);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FONT = 'Lexend, system-ui, sans-serif';
  const PLACE_NAMES = {
    6: 'millions',
    5: 'hundred thousands',
    4: 'ten thousands',
    3: 'thousands',
    2: 'hundreds',
    1: 'tens',
    0: 'ones',
    '-1': 'tenths',
    '-2': 'hundredths',
    '-3': 'thousandths',
  };
  const P_MIN = -3,
    P_MAX = 6;
  const H_MIN = 0.012,
    H_MAX = 1.2e7; // how much wall height may be in view, in number units
  const MAX_VALUE = 9999999;
  const PPW = 80; // about 80 screen pixels per world unit at the wall

  // ── THE ROOM ── (screen-aligned: X right, Y up, Z toward the viewer)
  // The wall's face is the plane z = 0; height 0 is y = 0. The rail lies on the floor in front of it.
  // The rail is a round aluminum rod at height 0, held a little in front of the wall; the bead is threaded on it.
  const ROD_R = 0.06,
    RAIL_Y = 0,
    RAIL_Z = 0.25,
    BEAD_R = 0.2,
    TICK_Y0 = ROD_R + 0.01;
  const FLOOR_Y = -1.4; // the rod floats just above the floor

  // ── VIEW ── one continuous line. cx = the number at the middle of the screen; s = pixels per unit (at the wall).
  // The wall's height uses the same scale: a height of 10 is exactly as tall as ten units of line are long.
  const S = { value: 1844, cx: 1844, s: 1, heights: false };
  let W = 0,
    Hpx = 0,
    railY = 0,
    ppwWall = PPW,
    ppwRail = PPW,
    wallPx = 1,
    yTopW = 1,
    halfWW = 10;
  const viewHeight = () => wallPx / S.s; // units of wall height in view
  const xOf = (v) => (v - S.cx) * S.s + W / 2; // screen x of a number on the line
  const vOf = (x) => (x - W / 2) / S.s + S.cx;
  const kW = () => S.s / ppwWall; // world units per number unit
  // Screen px → world x at the wall or at the rail's depth (so the bead sits exactly over its mark)
  const wx = (px, ppw) => clamp((px - W / 2) / ppw, -1e4, 1e4);

  // ── MATERIALS ──
  const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  // Matte paint, lifted a little so the stripes read as their swatch colours under the showroom light
  const paint = (css) =>
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(css),
      emissive: new THREE.Color(css),
      emissiveIntensity: 0.3,
      roughness: 0.9,
      metalness: 0,
    });
  const aluminumMat = new THREE.MeshPhysicalMaterial({
    color: 0xe3e5e9,
    metalness: 0.55,
    roughness: 0.34,
    anisotropy: 0.7,
    clearcoat: 0.4,
    clearcoatRoughness: 0.3,
  });
  const metalMat = new THREE.MeshPhysicalMaterial({ color: 0xc4c6cb, metalness: 1, roughness: 0.3, anisotropy: 0.6 });

  // ── THE WALL ── one enamelled slab per place, stacked from the floor (height 0) upward.
  // Each slab is ten times taller than the one below, so the colour that fills the view names the zoom.
  // Enameled cast iron, as every coloured piece: full place-value colour under a clear gloss. A slab's
  // height changes every frame, so its rounded edges are shaped in the shader (a bevel of fixed screen
  // width at its real top and bottom) rather than in the geometry.
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const placeOf = (v) => (v <= 0 ? null : clamp(Math.floor(Math.log10(v) + 1e-12), P_MIN, P_MAX));

  function enamelSlab(color) {
    const m = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.4,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    });
    m.userData.bevel = { value: 0.06 };
    m.userData.lo = { value: 0 };
    m.userData.hi = { value: 1 };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uLo = m.userData.lo;
      sh.uniforms.uHi = m.userData.hi;
      sh.uniforms.uBev = m.userData.bevel;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vWY; varying vec3 vUp;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvWY = transformed.y + 0.5; vUp=normalize((modelViewMatrix*vec4(0.,1.,0.,0.)).xyz);',
        );
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uLo, uHi, uBev;\nvarying float vWY; varying vec3 vUp;',
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
                float eTop = uHi - vWY, eBot = vWY - uLo, eD = min(eTop, eBot);
                float eT = clamp(1.0 - eD / uBev, 0.0, 1.0);
                float eS = (eTop < eBot ? 1.0 : -1.0) * eT * eT * 1.8;              // the rounded lip of the slab
                diffuseColor.rgb *= 1.0 - 0.35 * smoothstep(0.82, 1.0, eT);         // the seam between slabs
                vec3 eUp = vUp;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\nnormal = normalize(normal + eUp * eS);',
        )
        .replace(
          '#include <clearcoat_normal_fragment_maps>',
          '#include <clearcoat_normal_fragment_maps>\nclearcoatNormal = normalize(clearcoatNormal + eUp * eS);',
        );
    };
    return m;
  }
  const bands = {};
  for (let p = P_MIN; p <= P_MAX; p++) {
    const b = new THREE.Mesh(unitBox, enamelSlab(new THREE.Color(PLACE_COLORS[p])));
    b.receiveShadow = true;
    b.position.z = -0.03;
    b.scale.z = 0.06;
    bands[p] = b;
    group.add(b);
  }
  const isDark = (hex) => {
    const [r, g, b] = hexToRgb(hex);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 150;
  };
  const skirting = new THREE.Mesh(unitBox, paint('#ECE9E3')); // the strip of wall below height 0, behind the rail
  skirting.receiveShadow = true;
  skirting.position.set(0, (FLOOR_Y + 0) / 2, -0.03);
  skirting.scale.set(1, -FLOOR_Y, 0.06);
  group.add(skirting);
  // ── THE RAIL ── brushed aluminum lying along the floor; it starts at zero and never ends
  let rail = null;
  function buildRail(len) {
    if (rail) {
      group.remove(rail);
      rail.geometry.dispose();
    }

    rail = new THREE.Mesh(new THREE.CapsuleGeometry(ROD_R, len, 8, 32), aluminumMat);
    rail.rotation.z = Math.PI / 2; // lying along the line, its rounded end at zero
    rail.castShadow = true;
    rail.receiveShadow = true;
    rail.position.set(0, RAIL_Y, RAIL_Z);
    group.add(rail);
  }

  // ── THE BEAD ── a polished metal bead threaded on the rail
  const bead = new THREE.Mesh(new THREE.SphereGeometry(BEAD_R, 48, 32), metalMat);
  bead.castShadow = true;
  bead.position.set(0, RAIL_Y, RAIL_Z);
  bead.scale.set(1, 1, 1);
  group.add(bead);

  // ── TICK MARKS ── inked on the wall, one instanced mesh; each mark has its own opacity for fading in
  const MAX_TICKS = 700;
  const tickMat = new THREE.MeshBasicMaterial({
    color: 0x1d1d1f,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  tickMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aAlpha;\nvarying float vAlpha;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlpha = aAlpha;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAlpha;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vAlpha;');
  };
  const ticks = new THREE.InstancedMesh(unitBox, tickMat, MAX_TICKS);
  const tickAlpha = new THREE.InstancedBufferAttribute(new Float32Array(MAX_TICKS), 1);
  tickAlpha.setUsage(THREE.DynamicDrawUsage);
  ticks.geometry = unitBox.clone();
  ticks.geometry.setAttribute('aAlpha', tickAlpha);
  ticks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  ticks.frustumCulled = false;
  ticks.renderOrder = 2;
  group.add(ticks);
  const M4 = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    P3 = new V3(),
    S3 = new V3();
  let nTicks = 0;
  function addTick(xw, hw, ww, a) {
    if (nTicks >= MAX_TICKS) return;
    M4.compose(P3.set(xw, TICK_Y0 + hw / 2, 0.006), Q, S3.set(ww, hw, 0.008));
    ticks.setMatrixAt(nTicks, M4);
    tickAlpha.array[nTicks] = a;
    nTicks++;
  }

  const measure = document.createElement('canvas').getContext('2d');
  // Labels are printed directly onto the wall, including during orbit.
  const paper = document.createElement('canvas'),
    ink = paper.getContext('2d');
  const inkMap = new THREE.CanvasTexture(paper);
  inkMap.colorSpace = THREE.SRGBColorSpace;
  inkMap.anisotropy = MAX_ANISO;
  function layout() {
    W = 960;
    Hpx = 592;
    railY = 480;
    wallPx = railY;
    yTopW = railY / PPW;
    halfWW = W / 2 / PPW;
    for (const b of Object.values(bands)) {
      b.scale.x = 2 * halfWW;
      b.castShadow = true;
    }
    skirting.scale.x = halfWW * 2;
    skirting.castShadow = true;
    buildRail(halfWW * 2);
    paper.width = W * 2;
    paper.height = Hpx * 2;
    ink.scale(2, 2);
    const print = new THREE.Mesh(
      new THREE.PlaneGeometry(W / PPW, Hpx / PPW),
      new THREE.MeshBasicMaterial({ map: inkMap, transparent: true, depthWrite: false, toneMapped: false }),
    );
    print.position.set(0, (railY - Hpx / 2) / PPW, 0.025);
    print.renderOrder = 3;
    group.add(print);
  }
  function local(e) {
    const r = new THREE.Raycaster();
    ctx.localRay(r, { x: (2 * e.clientX) / innerWidth - 1, y: 1 - (2 * e.clientY) / innerHeight });
    const p = r.ray.intersectPlane(new THREE.Plane(new V3(0, 0, 1), -RAIL_Z), new V3());
    if (!p) return e;
    return {
      clientX: p.x * PPW + W / 2,
      clientY: railY - p.y * PPW,
      pointerType: e.pointerType,
      pointerId: e.pointerId,
    };
  }
  function fmt(v, step) {
    const dec = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    let r = Math.round(v / step) * step;
    if (Math.abs(r) < step * 1e-6) r = 0;
    return r.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }

  // Marks come in steps of 1 and 5 of each place (…, 1, 5, 10, 50, 100, …).
  // A step shows once its numbers fit, tilted if need be; it fades in over the last stretch.
  // Numbers lie flat when there's room and tilt up (to TILT_MAX) as the marks crowd together.
  const FONT_FINE = `600 13px ${FONT}`;
  const TILT_MAX = (45 * Math.PI) / 180,
    LINE_ROOM = 24; // text height + gap, across the slant
  const ROOM_TILTED = Math.max(32, LINE_ROOM / Math.sin(TILT_MAX));
  const flatRoom = (step) => {
    measure.font = FONT_FINE;
    return Math.max(44, measure.measureText(fmt(Math.max(Math.abs(vOf(0)), Math.abs(vOf(W)), 1), step)).width + 16);
  };
  function tickLevels() {
    const out = [];
    let k = Math.floor(Math.log10(8 / S.s));
    for (let guard = 0; guard < 40 && (out.length === 0 || out[out.length - 1].alpha < 1); guard++) {
      const step = (guard % 2 === 0 ? 1 : 5) * Math.pow(10, k + Math.floor(guard / 2));
      const alpha = clamp((step * S.s - ROOM_TILTED) / (0.2 * ROOM_TILTED), 0, 1);
      if (alpha > 0.01 || out.length) out.push({ step, alpha });
    }
    return out;
  }
  let tilt = 0; // eased toward its target each frame

  // ── BUILD THE FRAME ── everything is placed from double-precision numbers, relative to the screen's middle
  let needs = true;
  const request = () => {
    needs = true;
  };
  function draw() {
    const k = kW();

    // The wall
    for (let p = P_MIN; p <= P_MAX; p++) {
      const lo = p === P_MIN ? 0 : Math.pow(10, p) * k,
        hi = p === P_MAX ? Infinity : Math.pow(10, p + 1) * k;
      const bottom = lo,
        top = Math.min(hi, yTopW);
      const b = bands[p];
      b.visible = top - bottom > 1e-5 && bottom < yTopW;
      if (b.visible) {
        b.material.userData.bevel.value = Math.min(0.09, 0.055 / (top - bottom));
        b.scale.y = top - bottom;
        b.position.y = (top + bottom) / 2;
        b.material.userData.lo.value = p === P_MIN ? -1 : 0; // the floor edge has no lip
        b.material.userData.hi.value = hi > yTopW ? 1e6 : 1; // nor does an edge out of view
      }
    }
    // Marks are inked dark on light enamel and light on dark enamel
    const pInk = placeOf((TICK_Y0 + 12 / ppwWall) / k);
    tickMat.color.set(pInk !== null && isDark(PLACE_COLORS[pInk]) ? 0xffffff : 0x1d1d1f);
    // The rail starts at zero

    // A bounded instrument: the number scale moves through the rail.
    const x0 = xOf(0);
    const left = clamp(x0, 0, W);
    rail.visible = left < W;
    rail.scale.y = Math.max(0.00001, 1 - left / W);
    rail.position.x = left / (2 * PPW);
    const g = ink;
    g.clearRect(0, 0, W, Hpx);
    g.textBaseline = 'middle';
    if (S.heights)
      for (let p = P_MIN + 1; p <= P_MAX; p++) {
        const y = railY - Math.pow(10, p) * k * PPW;
        if (y < 12 || y > railY - 15) continue;
        g.font = '700 17px Lexend';
        g.textAlign = 'left';
        const txt = valueText(Math.pow(10, p));
        g.fillStyle = '#ffffffeb';
        g.fillRect(0, y - 12, g.measureText(txt).width + 20, 24);
        g.fillStyle = placeInk(p);
        g.fillText(txt, 10, y);
      }

    // Tick marks: every mark carries its number. A finer set of marks only fades in
    // once its numbers have room, so there is never an unlabelled mark on the line.
    const lv = tickLevels();
    const base = lv[0],
      solid = lv.find((l) => l.alpha >= 1) || lv[lv.length - 1];
    const P = Math.pow(10, Math.floor(Math.log10(solid.step) + 1e-9)); // bold marks: tens of the marks that are fully in
    const slant = (l) => {
      const d = l.step * S.s;
      return d >= flatRoom(l.step) ? 0 : Math.min(TILT_MAX, Math.asin(Math.min(1, LINE_ROOM / d)));
    };
    const want = slant(base); // a set fading in tilts every number to make room
    if (Math.abs(want - tilt) > 0.002) {
      tilt += (want - tilt) * 0.3;
      request();
    } else tilt = want;
    const lean = Math.min(1, tilt / ((20 * Math.PI) / 180)); // 0 = centred under the mark, 1 = ends at the mark
    nTicks = 0;
    const k0 = Math.ceil(vOf(0) / base.step - 1e-9),
      k1 = Math.floor(vOf(W) / base.step + 1e-9);
    for (let kk = k0; kk <= k1; kk++) {
      const val = kk * base.step;
      if (val < -1e-12) continue;
      let alpha = base.alpha;
      for (const l of lv)
        if (Math.abs(val / l.step - Math.round(val / l.step)) < 1e-6) alpha = Math.max(alpha, l.alpha);
      if (alpha <= 0.01) continue;
      const big = Math.abs(val / (10 * P) - Math.round(val / (10 * P))) < 1e-6;
      const half = !big && Math.abs(val / (5 * P) - Math.round(val / (5 * P))) < 1e-6;
      const x = xOf(val),
        h = big ? 24 : half ? 16 : 10;
      addTick(wx(x, ppwWall), h / ppwWall, (big ? 2 : 1.5) / ppwWall, alpha * (big ? 0.8 : 0.55));
      const t = fmt(val, base.step);
      g.save();
      g.translate(x, railY + 34);
      g.rotate(-tilt);
      g.globalAlpha = alpha;
      g.font = (big ? '800' : '600') + ' 16px Lexend';
      g.fillStyle = '#262627';
      g.textAlign = lean > 0.5 ? 'right' : 'center';
      g.fillText(t, 0, 0);
      g.restore();
      // every number in view has the same decimal places
    }
    // Zero, the start of the line and of the wall, stays bold whenever it is in view
    if (x0 >= 0 && x0 <= W) addTick(wx(x0, ppwWall), 30 / ppwWall, 3 / ppwWall, 1);
    ticks.count = nTicks;
    ticks.instanceMatrix.needsUpdate = true;
    tickAlpha.needsUpdate = true;

    // The number: the bead on the rail, with its value on a flag in its biggest place's colour
    const bx = xOf(S.value),
      onScreen = bx >= 0 && bx <= W;
    bead.visible = onScreen;
    if (onScreen) {
      bead.position.x = wx(bx, ppwRail);
      bead.scale.setScalar(beadHover || (drag && drag.kind === 'bead') ? 1.15 : 1);
      // The bead's number matches the line's decimal places (1,844.00 beside 1,843.95), never fewer than its own
      const dec = Math.min(
        4,
        Math.max(Math.max(0, -Math.floor(Math.log10(base.step) + 1e-9)), (String(S.value).split('.')[1] || '').length),
      );
      const col = flagColor(S.value),
        txt = S.value.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });

      g.font = '800 26px Lexend';
      const width = g.measureText(txt).width + 32;
      const x = clamp(bx, width / 2 + 6, W - width / 2 - 6),
        y = railY - 74;
      g.fillStyle = col;
      g.strokeStyle = '#fff';
      g.lineWidth = 2.5;
      g.beginPath();
      g.roundRect(x - width / 2, y - 25, width, 50, 12);
      g.fill();
      g.stroke();
      g.fillStyle = '#fff';
      g.beginPath();
      g.moveTo(bx - 7, y + 25);
      g.lineTo(bx + 7, y + 25);
      g.lineTo(bx, y + 35);
      g.fill();
      g.textAlign = 'center';
      g.fillStyle = placeOf(S.value) === 2 ? '#382c00' : 'white';
      g.fillText(txt, x, y);
    } else {
      g.font = '800 28px Lexend';
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.fillText(bx < 0 ? '◀' : '▶', bx < 0 ? 22 : W - 22, railY - 48);
    }
    inkMap.needsUpdate = true;
    announceZoom();
  }
  function valueText(v) {
    return v.toLocaleString('en-US', { maximumFractionDigits: 4 });
  }
  function flagColor(v) {
    const p = placeOf(v);
    return p === null ? '#86868B' : PLACE_COLORS[p];
  }

  // ── ZOOM & PAN ──
  // Zoom always pivots on the floor (the rail stays put) and, sideways, on a chosen point.
  function zoomAt(factor, x) {
    const target = clamp(viewHeight() / factor, H_MIN, H_MAX);
    const v = vOf(x);
    S.s = wallPx / target;
    S.cx = v - (x - W / 2) / S.s;
    keepInBounds();
    request();
  }
  function keepInBounds() {
    const half = W / 2 / S.s;
    S.cx = clamp(S.cx, -half * 0.2, MAX_VALUE * 1.2 + half);
  }
  // Glide exactly ten times in or out, pivoting on the bead when it is in view
  let glide = null;
  function glideBy(factor) {
    const bx = xOf(S.value),
      pivot = bx > 0 && bx < W ? bx : W / 2;
    const from = viewHeight(),
      to = clamp(from / factor, H_MIN, H_MAX);
    if (Math.abs(from - to) < 1e-12) {
      nudge();
      return;
    }
    if (REDUCED) {
      zoomAt(from / to, pivot);
      return;
    }
    glide = { from, to, pivot, t0: performance.now(), ms: 700 };
  }
  function stepGlide(now) {
    const G = glide,
      t = clamp((now - G.t0) / G.ms, 0, 1);
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const want = G.from * Math.pow(G.to / G.from, e);
    zoomAt(viewHeight() / want, G.pivot);
    if (t >= 1) glide = null;
  }
  let pan = null;
  function panTo(cx) {
    S.cx = cx;
    keepInBounds();
    request();
  }
  function findNumber() {
    const from = S.cx,
      to = S.value;
    if (REDUCED) {
      panTo(to);
      return;
    }
    pan = { from, to, t0: performance.now(), ms: 520 };
  }
  function nudge() {
    if (navigator.vibrate && !REDUCED)
      try {
        navigator.vibrate([4, 30, 4]);
      } catch (_) {}
  }

  // ── POINTERS ── drag the bead to move the number; drag the wall to slide along the line; pinch or scroll to zoom
  const pointers = new Map();
  let drag = null,
    beadHover = false,
    pinch = null;
  const nearBead = (x, y) =>
    Math.hypot(x - xOf(S.value), y - railY) < 30 ||
    (Math.abs(x - xOf(S.value)) < 60 && y > railY - 80 && y < railY - 20);
  on('pointerdown', (e) => {
    e = local(e);

    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    glide = null;
    pan = null;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
      drag = null;
      return;
    }
    if (nearBead(e.clientX, e.clientY)) drag = { kind: 'bead' };
    else drag = { kind: 'wall', x: e.clientX, cx: S.cx };
    request();
  });
  on('pointermove', (e) => {
    e = local(e);
    if (!pointers.has(e.pointerId)) {
      if (e.pointerType === 'mouse') {
        const h = nearBead(e.clientX, e.clientY);
        canvas.style.cursor = h ? 'ew-resize' : 'grab';
        if (h !== beadHover) {
          beadHover = h;
          request();
        }
      }
      return;
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()],
        d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > 0 && pinch.d > 0) zoomAt(d / pinch.d, (a.x + b.x) / 2);
      pinch.d = d;
      return;
    }
    if (!drag) return;
    if (drag.kind === 'bead') {
      // The bead snaps to the finest marks that are clearly showing
      const lv = tickLevels();
      const step = (lv.find((l) => l.alpha >= 0.5) || lv[lv.length - 1]).step;
      setValue(clamp(Math.round(vOf(e.clientX) / step) * step, 0, MAX_VALUE), false);
    } else {
      canvas.style.cursor = 'grabbing';
      panTo(drag.cx - (e.clientX - drag.x) / S.s);
    }
  });
  const endPointer = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      if (drag && drag.kind === 'bead') say(`${valueText(S.value)}.`);
      drag = null;
      canvas.style.cursor = '';
      request();
    }
  };
  on('pointerup', endPointer);
  on('pointercancel', endPointer);
  // ── KEYBOARD ── + / − glide ten times; ← / → slide; 0 brings the number back
  on('keydown', (e) => {
    if (e.target.closest && e.target.closest('input')) return;
    let handled = true;
    if (e.key === '+' || e.key === '=') glideBy(10);
    else if (e.key === '-' || e.key === '_') glideBy(0.1);
    else if (e.key === 'ArrowLeft') panTo(S.cx - W / 8 / S.s);
    else if (e.key === 'ArrowRight') panTo(S.cx + W / 8 / S.s);
    else if (e.key === '0') findNumber();
    else handled = false;
    if (handled) e.preventDefault();
  });

  // ── CONTROLS ──
  $('zoomIn').addEventListener('click', () => glideBy(10));
  $('zoomOut').addEventListener('click', () => glideBy(0.1));
  $('findBtn').addEventListener('click', findNumber);
  $('eye').addEventListener('click', () => {
    S.heights = !S.heights;
    $('eye').setAttribute('aria-pressed', String(S.heights));
    request();
  });
  const input = $('numberInput');
  function setValue(v, fromInput) {
    S.value = v;
    if (!fromInput) input.value = valueText(v).replace(/,/g, '');
    request();
  }
  function applyInput() {
    const v = parseFloat(input.value.replace(/,/g, ''));
    if (!(v >= 0 && v <= MAX_VALUE) || !isFinite(v)) {
      input.classList.remove('bad');
      void input.offsetWidth;
      input.classList.add('bad');
      nudge();
      return;
    }
    input.classList.remove('bad');
    if (v === S.value) return;
    setValue(v, true);
    findNumber();
    say(`${valueText(v)}.`);
  }
  $('pform').addEventListener('submit', (e) => {
    e.preventDefault();
    applyInput();
    input.blur();
  });
  input.addEventListener('input', () => {
    input.value = input.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
    input.classList.remove('bad');
  });
  input.addEventListener('blur', () => {
    if (input.value !== '') applyInput();
  });
  input.addEventListener('focus', () => input.select());

  // ── SCREEN READERS: name the place that fills the wall ──
  const live = $('live');
  let lastPlace = null,
    sayT = 0;
  function say(t) {
    clearTimeout(sayT);
    sayT = setTimeout(() => {
      live.textContent = t;
    }, 250);
  }
  function announceZoom() {
    const p = placeOf(viewHeight() / 1.0001);
    if (p !== lastPlace) {
      lastPlace = p;
      if (p !== null) say(`The wall is mostly ${PLACE_NAMES[p]}.`);
    }
  }

  on('wheel', (e) => {
    glide = null;
    zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0022)), local(e).clientX);
  });
  function step(now) {
    if (glide) stepGlide(now);
    if (pan) {
      const t = clamp((now - pan.t0) / pan.ms, 0, 1),
        e = 1 - Math.pow(1 - t, 3);
      panTo(pan.from + (pan.to - pan.from) * e);
      if (t >= 1) pan = null;
    }
    if (needs) {
      needs = false;
      draw();
      return true;
    }
  }
  layout();
  S.s = wallPx / 10.5;
  S.cx = S.value;
  request();

  return {
    bounds: () => new THREE.Box3(new V3(-halfWW, FLOOR_Y, -0.06), new V3(halfWW, yTopW, 0.5)),
    save: () => ({ ...S, viewHeight: viewHeight() }),
    targets: () => ({ bead: bead.position }),
    tick: step,
    multi: true,
  };
}
