// Adapted from apps/bar-model-3d/index.html @ d93c4eb. Coordinates are local to group.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mount(ctx) {
  const { group, canvas, on, requestRender, MAX_ANISO } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="header-controls">
<div class="tools" role="group" aria-label="Bars">
<button class="tool" id="addBar" aria-label="Add a bar" title="Add a bar"><svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="13" height="5" rx="1.2"/><rect x="2.5" y="14" width="9" height="5" rx="1.2"/><path d="M19 13v6M16 16h6"/></svg></button>
<button class="tool" id="cutTool" aria-pressed="true" aria-label="Cut tool: tap a bar to cut it" title="Cut"><svg viewBox="0 0 24 24"><rect x="2.5" y="8" width="19" height="8" rx="1.5"/><path d="M9 5v14M15 5v14"/></svg></button>
<button class="tool" id="askTool" aria-pressed="false" aria-label="Unknown tool: tap a part or a total to cover it" title="Unknown"><svg viewBox="0 0 24 24"><rect x="2.5" y="8" width="7" height="8" rx="1.5"/><rect x="9.5" y="8" width="12" height="8" rx="1.5" style="fill:currentColor;fill-opacity:.18"/><path d="M13.8 10.6a1.7 1.7 0 013.1.9c0 1-1.4 1.2-1.4 2.1" style="stroke-width:1.6"/><circle cx="15.5" cy="15" r=".4" style="fill:currentColor"/></svg></button>
</div>
<div class="tools" role="group" aria-label="Supports">
<button class="tool" id="eye" aria-pressed="false" aria-label="Show the numbers" title="Numbers"><svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button>
</div>
<div class="tools" role="group" aria-label="Steps">
<button class="tool" id="undo" aria-label="Undo" title="Undo"><svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/></svg></button>
<button class="tool" id="reset" aria-label="Start over" title="Start over"><svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
</div>
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    ``,
  );
  on('pointerdown', onPointerDown);
  on('pointermove', onPointerMove);
  on('pointerup', onPointerUp);

  const V3 = THREE.Vector3;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const $ = (id) => ui.getElementById(id);

  // ── LAYOUT ── (screen-aligned: X right, Y up, Z toward the viewer)
  // Every bar starts against the aluminum stop at x = 0; the ruler's full length is LW world units at any scale.
  const LW = 20,
    BH = 1.5,
    BD = 0.9,
    ROW = 4.1,
    GAP = 0.07,
    RULER_Y = 2.55;
  const MAXES = [10, 20, 50, 100, 200, 500, 1000],
    MAX_BARS = 4,
    MAX_PARTS = 12;
  const HUES = [0x4169e1, 0xdc143c, 0x4cbb17, 0xff9f0a]; // as the 2D Bar Model: one colour per bar
  const FONT = 'Lexend, system-ui, sans-serif';
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const S = { max: 20, tool: 'cut', rec: false, bars: [], hist: [] };
  const fresh = () => [bar(12, [5]), bar(7, [])];
  function bar(len, cuts) {
    return { len, cuts: cuts.slice(), ask: new Set(), n: 1, totalAsk: false };
  }
  const snapU = () => (S.max <= 100 ? 1 : S.max / 100);
  const U = () => LW / S.max; // world units per number unit
  const rowY = (i) => -i * ROW;
  const segs = (b) => {
    const e = [0, ...b.cuts, b.len];
    return e.slice(1).map((v, k) => [e[k], v]);
  };
  // ── MATERIALS ── Enamel with unit grooves cut every `step` along the ruler (local x), so every
  // bar's grooves line up with every other bar's: fusion never erases ancestry.
  const STEP = { value: 1 };
  const toRuler = { value: new THREE.Matrix4() };
  function enamel(color) {
    const m = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.4,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uStep = STEP;
      sh.uniforms.uRuler = toRuler;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 uRuler;\nvarying float vWX;\nvarying vec3 vNL;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvWX = (uRuler * modelMatrix * vec4(transformed, 1.0)).x;\nvNL = normal;',
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uStep;\nvarying float vWX;\nvarying vec3 vNL;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
                if (uStep > 0.0) {
                    float d = abs(fract(vWX / uStep + 0.5) - 0.5) * uStep;
                    float aa = fwidth(vWX) * 1.25;
                    float groove = 1.0 - smoothstep(0.018 - aa, 0.018 + aa, d);
                    float along = 1.0 - step(0.55, abs(vNL.x));
                    diffuseColor.rgb *= 1.0 - 0.4 * groove * along;
                }`,
        );
    };
    return m;
  }
  const matCache = new Map();
  function partMat(hue, light) {
    const k = hue + ':' + light;
    if (!matCache.has(k))
      matCache.set(k, enamel(new THREE.Color(hue).lerp(new THREE.Color(0xffffff), light ? 0.38 : 0)));
    return matCache.get(k);
  }
  // A total stands on the pale mat in its bar's color, taken darker where that one is too light to read there.
  const totals = new Map();
  function totalInk(hue) {
    if (!totals.has(hue)) {
      const c = new THREE.Color(hue);
      while (1.05 / (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b + 0.05) < 4.6) c.offsetHSL(0, 0, -0.01);
      totals.set(hue, '#' + c.getHexString());
    }
    return totals.get(hue);
  }
  // A part's number is white where that can be read (4.5 to 1), and dark on the paler parts.
  const inkOn = ({ r, g, b }) => (1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 4.5 ? '#FFFFFF' : '#1D1D1F');
  const metalMat = new THREE.MeshPhysicalMaterial({ color: 0xc4c6cb, metalness: 1, roughness: 0.3, anisotropy: 0.6 });
  // Brushed aluminum for broad hardware (ruler, stop, pucks); the polished metal above stays on beads and pins
  const aluminumMat = new THREE.MeshPhysicalMaterial({
    color: 0xe3e5e9,
    metalness: 0.55,
    roughness: 0.34,
    anisotropy: 0.7,
    clearcoat: 0.4,
    clearcoatRoughness: 0.3,
  });
  const steelMat = new THREE.MeshPhysicalMaterial({
    color: 0xb4b9c0,
    metalness: 0.7,
    roughness: 0.36,
    anisotropy: 0.8,
  });
  const inkMat = new THREE.MeshBasicMaterial({ color: 0x3a3d42, transparent: true, opacity: 0.75, toneMapped: false });
  const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

  // ── TEXT ──
  const texCache = new Map();
  function makeTex(key, w, h, draw) {
    let t = texCache.get(key);
    if (t) return t;
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    draw(cv.getContext('2d'), w, h);
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = MAX_ANISO;
    texCache.set(key, t);
    return t;
  }
  const spriteMats = new Map();
  function textSprite(text, { color = '#1D1D1F', weight = 800, h = 0.62, shadow = false } = {}) {
    const key = [text, color, weight, shadow].join('|');
    let m = spriteMats.get(key);
    if (!m) {
      const tex = makeTex('t:' + key, 512, 128, (g) => {
        g.font = `${weight} 92px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        if (shadow) {
          g.shadowColor = 'rgba(0,0,0,0.45)';
          g.shadowBlur = 10;
          g.shadowOffsetY = 3;
        }
        g.fillStyle = color;
        g.fillText(text, 256, 68);
      });
      m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
      spriteMats.set(key, m);
    }
    const s = new THREE.Sprite(m);
    s.scale.set(h * 4, h, 1);
    s.renderOrder = 8;
    return s;
  }
  // The engraved "?" on a steel cap
  const askTex = makeTex('ask', 256, 256, (g) => {
    g.font = `900 170px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fillText('?', 131, 141);
    g.fillStyle = 'rgba(29,29,31,0.92)';
    g.fillText('?', 128, 136);
  });
  const glyphTex = (glyph) =>
    makeTex('g:' + glyph, 128, 128, (g) => {
      g.strokeStyle = 'rgba(40,42,46,0.7)';
      g.lineWidth = 12;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      if (glyph === '<') {
        g.moveTo(76, 34);
        g.lineTo(46, 64);
        g.lineTo(76, 94);
      }
      if (glyph === '>') {
        g.moveTo(52, 34);
        g.lineTo(82, 64);
        g.lineTo(52, 94);
      }
      if (glyph === '-') {
        g.moveTo(38, 64);
        g.lineTo(90, 64);
      }
      if (glyph === '+') {
        g.moveTo(38, 64);
        g.lineTo(90, 64);
        g.moveTo(64, 38);
        g.lineTo(64, 90);
      }
      g.stroke();
    });

  // ── STATIC HARDWARE: the origin stop and the ruler ──
  const world = new THREE.Group();
  group.add(world);
  const stop = new THREE.Mesh(new RoundedBoxGeometry(0.3, 1, 1.2, 2, 0.08), aluminumMat);
  stop.castShadow = true;
  group.add(stop);
  const rulerG = new THREE.Group();
  group.add(rulerG);

  // A metal puck with a glyph: the ruler's scale steps and each bar's equal-parts stepper
  const puckGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.36, 40).rotateX(Math.PI / 2);
  const puckFaceGeo = new THREE.CircleGeometry(0.54, 40);
  function puck(glyph, data) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(puckGeo, aluminumMat);
    body.castShadow = true;
    body.userData = data;
    const face = new THREE.Mesh(
      puckFaceGeo,
      new THREE.MeshBasicMaterial({ map: glyphTex(glyph), transparent: true, depthWrite: false, toneMapped: false }),
    );
    face.position.z = 0.19;
    face.renderOrder = 6;
    g.add(body, face);
    g.userData = { body, face, s: 1, sVel: 0, hover: false };
    return g;
  }
  const scaleDown = puck('<', { act: 'scale', d: -1 }),
    scaleUp = puck('>', { act: 'scale', d: 1 });
  group.add(scaleDown, scaleUp);
  const pucks = [scaleDown, scaleUp];

  function drawRuler() {
    rulerG.children.forEach((o) => {
      if (!o.isSprite && o.geometry) o.geometry.dispose();
    });
    rulerG.clear();
    const strip = new THREE.Mesh(new RoundedBoxGeometry(LW + 0.8, 0.62, 0.3, 2, 0.08), aluminumMat);
    strip.position.set(LW / 2, RULER_Y, -0.1);
    strip.castShadow = true;
    rulerG.add(strip);
    const u = U(),
      lab = [1, 2, 5, 10, 20, 50, 100, 200].map((v) => (v * S.max) / 20).find((v) => v * u >= 1.6) || S.max;
    const minor = S.max <= 50 ? snapU() : S.max / 20;
    for (let v = 0; v <= S.max + 1e-9; v += minor) {
      const major = Math.abs(v / lab - Math.round(v / lab)) < 1e-9;
      const t = new THREE.Mesh(new THREE.PlaneGeometry(0.045, major ? 0.36 : 0.18), inkMat);
      t.position.set(v * u, RULER_Y + 0.31 - (major ? 0.18 : 0.09), 0.06);
      t.renderOrder = 5;
      rulerG.add(t);
      if (major) {
        const s = textSprite(String(Math.round(v)), { color: '#3A3D42', weight: v ? 700 : 900, h: 0.6 });
        s.position.set(v * u, RULER_Y + 0.78, 0.1);
        rulerG.add(s);
      }
    }
    const mi = MAXES.indexOf(S.max);
    scaleDown.position.set(LW + 1.55, RULER_Y, 0);
    scaleUp.position.set(LW + 2.95, RULER_Y, 0);
    scaleDown.userData.face.material.opacity = mi > 0 && S.bars.every((b) => b.len <= MAXES[mi - 1]) ? 1 : 0.3;
    scaleUp.userData.face.material.opacity = mi < MAXES.length - 1 ? 1 : 0.3;
    // Grooves every unit while a unit is big enough to see; otherwise every ten, then every hundred
    STEP.value = u >= 0.34 ? u : u * 10 >= 0.34 ? u * 10 : u * 100 >= 0.34 ? u * 100 : 0;
  }

  // ── THE BARS ──
  const barsG = new THREE.Group();
  group.add(barsG);
  let barVis = []; // per bar: { g, bead, seams:[], parts:[], bracketHit, stepper:[minus, plus], shake }
  const covers = new Map(); // "bar:part" or "bar:total" → { t0 } for the drop animation
  let shakes = new Map(); // bar index → t0

  function disposeGroup(g) {
    g.traverse((o) => {
      if (
        !o.isSprite &&
        o.geometry &&
        o.geometry !== puckGeo &&
        o.geometry !== puckFaceGeo &&
        o.geometry !== beadGeo &&
        o.geometry !== seamBeadGeo
      )
        o.geometry.dispose();
    });
    g.clear();
  }
  const beadGeo = new THREE.SphereGeometry(0.42, 36, 24);
  const seamBeadGeo = new THREE.SphereGeometry(0.27, 28, 20);

  function drawBars() {
    disposeGroup(barsG);
    barVis = [];
    const u = U();
    S.bars.forEach((b, i) => {
      const y = rowY(i),
        g = new THREE.Group(),
        hue = HUES[i];
      g.position.y = y;
      barsG.add(g);
      const vis = { g, parts: [], seams: [], bead: null, bracketHit: null, stepper: [] };
      segs(b).forEach(([a, z], k) => {
        const w = (z - a) * u;
        const m = new THREE.Mesh(
          new RoundedBoxGeometry(Math.max(0.05, w - GAP), BH, BD, 3, Math.min(0.12, w / 4)),
          partMat(hue, k % 2 === 1),
        );
        m.position.set(((a + z) / 2) * u, 0, 0);
        m.castShadow = m.receiveShadow = true;
        m.userData = { act: 'part', i, k };
        g.add(m);
        vis.parts.push(m);
        if (b.ask.has(k)) g.add(cap(w, ((a + z) / 2) * u, 0, `${i}:${k}`));
        else if (S.rec) {
          const ink = inkOn(m.material.color);
          const s = textSprite(fmt(z - a), {
            color: ink,
            weight: 800,
            h: Math.min(0.78, Math.max(0.42, w * 0.32)),
            shadow: ink === '#FFFFFF',
          });
          s.position.set(((a + z) / 2) * u, 0, BD / 2 + 0.1);
          if (w > 0.75) g.add(s);
        }
      });
      // Seams: a draggable bead on a free cut; a fixed pin when the bar is locked into equal parts
      b.cuts.forEach((c, j) => {
        const x = c * u;
        if (b.n === 1) {
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 12), metalMat);
          stem.position.set(x, BH / 2 + 0.2, 0);
          const bd = new THREE.Mesh(seamBeadGeo, metalMat);
          bd.position.set(x, BH / 2 + 0.52, 0);
          bd.castShadow = true;
          bd.userData = { act: 'seam', i, j };
          g.add(stem, bd);
          vis.seams.push(bd);
        } else {
          const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, BH + 0.3, 14), metalMat);
          pin.position.set(x, 0, BD / 2 + 0.02);
          pin.castShadow = true;
          g.add(pin);
        }
      });
      // The end bead stretches the bar
      const L = b.len * u;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.36, 14), metalMat);
      collar.rotation.z = Math.PI / 2;
      collar.position.set(L + 0.18, 0, 0);
      const bead = new THREE.Mesh(beadGeo, metalMat);
      bead.position.set(L + 0.62, 0, 0);
      bead.castShadow = true;
      bead.userData = { act: 'end', i };
      g.add(collar, bead);
      vis.bead = bead;
      // The total: a bracket under the bar, shown with the numbers or when the total is unknown
      const by = -BH / 2 - 0.5;
      const hit = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.5, L), 1.3), hitMat);
      hit.position.set(L / 2, by - 0.35, 0.3);
      hit.userData = { act: 'total', i };
      g.add(hit);
      vis.bracketHit = hit;
      if (S.rec || b.totalAsk) {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.05), inkMat);
        line.position.set(L / 2, by, 0.05);
        const t0 = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.32), inkMat),
          t1 = t0.clone();
        t0.position.set(0.025, by + 0.13, 0.05);
        t1.position.set(L - 0.025, by + 0.13, 0.05);
        g.add(line, t0, t1);
        if (b.totalAsk) g.add(cap(2.2, L / 2, by - 0.62, `${i}:t`, 0.9));
        else {
          const s = textSprite(fmt(b.len), { color: totalInk(hue), weight: 900, h: 0.72 });
          s.position.set(L / 2, by - 0.5, 0.1);
          g.add(s);
        }
      }
      // Equal parts: − n + to the left of the stop
      const minus = puck('-', { act: 'parts', i, d: -1 }),
        plus = puck('+', { act: 'parts', i, d: 1 });
      minus.position.set(-4.25, 0, 0);
      plus.position.set(-1.45, 0, 0);
      minus.userData.face.material.opacity = b.n > 1 ? 1 : 0.3;
      plus.userData.face.material.opacity = b.n < MAX_PARTS ? 1 : 0.3;
      const ns = textSprite(String(b.n), { color: b.n > 1 ? '#1D1D1F' : '#AEAEB2', weight: 800, h: 0.7 });
      ns.position.set(-2.85, 0, 0.1);
      g.add(minus, plus, ns);
      vis.stepper = [minus, plus];
      barVis.push(vis);
    });
    // The stop reaches every bar
    const n = Math.max(1, S.bars.length),
      top = BH / 2 + 0.4,
      bottom = rowY(n - 1) - BH / 2 - 0.4;
    stop.scale.set(1, top - bottom, 1);
    stop.position.set(-0.2, (top + bottom) / 2, 0);
  }
  // A brushed-steel cap engraved with ?, dropped over whatever is unknown
  function cap(w, x, y, key, hh = BH) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new RoundedBoxGeometry(w + 0.08, hh + 0.16, BD + 0.16, 3, 0.12), steelMat);
    body.castShadow = true;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(w, hh * 1.1) * 0.9, Math.min(w, hh * 1.1) * 0.9),
      new THREE.MeshBasicMaterial({ map: askTex, transparent: true, depthWrite: false, toneMapped: false }),
    );
    face.position.z = (BD + 0.16) / 2 + 0.01;
    face.renderOrder = 7;
    g.add(body, face);
    g.position.set(x, y, 0);
    g.userData = { capKey: key, baseY: y };
    if (!covers.has(key)) covers.set(key, { t0: REDUCED ? -1e9 : performance.now() });
    return g;
  }
  const fmt = (v) => String(Math.round(v * 100) / 100);

  // ── CHANGES ──
  const live = $('live');
  let liveTimer = 0;
  const say = (t) => {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      live.textContent = t;
    }, 300);
  };
  const describe = (i) => {
    const b = S.bars[i];
    if (!b) return '';
    return (
      `Bar ${i + 1}` +
      (S.rec
        ? `, ${b.totalAsk ? 'unknown' : b.len}: ` +
          segs(b)
            .map(([a, z], k) => (b.ask.has(k) ? 'unknown' : z - a))
            .join(' + ')
        : `, ${segs(b).length} parts`) +
      (b.n > 1 ? `, ${b.n} equal parts` : '') +
      '.'
    );
  };
  function vibrate(p) {
    if (!('vibrate' in navigator) || REDUCED) return;
    try {
      navigator.vibrate(p);
    } catch (_) {
      /* ignore */
    }
  }
  const snapshot = () => JSON.stringify({ max: S.max, bars: S.bars.map((b) => ({ ...b, ask: [...b.ask] })) });
  function restore(js) {
    const o = JSON.parse(js);
    S.max = o.max;
    S.bars = o.bars.map((b) => ({ ...b, ask: new Set(b.ask) }));
  }
  function commit(before) {
    if (before !== snapshot()) {
      S.hist.push(before);
      if (S.hist.length > 200) S.hist.shift();
    }
  }
  function refuse(i) {
    shakes.set(i, performance.now());
    vibrate([4, 30, 4]);
    requestRender();
  }
  function redraw() {
    drawRuler();
    drawBars();
    updateTools();
    requestRender();
  }
  function equalCuts(b) {
    b.cuts = [];
    for (let k = 1; k < b.n; k++) b.cuts.push((b.len * k) / b.n);
  }

  function setLen(i, v) {
    const b = S.bars[i],
      sn = snapU();
    if (b.n > 1) v = Math.max(b.n * sn, Math.round(v / (b.n * sn)) * b.n * sn);
    else v = Math.max((b.cuts.length ? b.cuts[b.cuts.length - 1] : 0) + sn, v);
    v = Math.min(S.max - (S.max % (b.n * sn)), v);
    if (v === b.len) return;
    b.len = v;
    if (b.n > 1) equalCuts(b);
    vibrate(2);
    redraw();
    say(describe(i));
  }
  function addCut(i, v) {
    const b = S.bars[i];
    if (b.n > 1) {
      refuse(i);
      return;
    } // a locked bar takes no free cuts
    if (v <= 0 || v >= b.len || b.cuts.includes(v)) return;
    const k = segs(b).findIndex(([a, z]) => v > a && v < z);
    b.ask = new Set([...b.ask].map((j) => (j > k ? j + 1 : j)));
    b.cuts = [...b.cuts, v].sort((p, q) => p - q);
    vibrate(6);
    redraw();
    say(describe(i));
  }
  function removeCut(i, j) {
    const b = S.bars[i];
    b.ask = new Set([...b.ask].filter((k) => k !== j + 1).map((k) => (k > j + 1 ? k - 1 : k)));
    b.cuts.splice(j, 1);
    vibrate(4);
    redraw();
    say(describe(i));
  }
  // Equal parts keep the whole: the bar only locks into n parts when n parts of whole units fit exactly
  function setParts(i, n) {
    const b = S.bars[i];
    n = clamp(n, 1, MAX_PARTS);
    if (n === b.n) return;
    if (n > 1 && Math.abs(b.len / (n * snapU()) - Math.round(b.len / (n * snapU()))) > 1e-9) {
      refuse(i);
      return;
    }
    b.n = n;
    if (n === 1) {
      b.cuts = [];
      b.ask = new Set([...b.ask].filter((k) => k === 0));
    } else {
      equalCuts(b);
      b.ask = new Set([...b.ask].filter((k) => k < n));
    }
    vibrate(6);
    redraw();
    say(describe(i));
  }
  function setScale(d) {
    const mi = MAXES.indexOf(S.max),
      next = MAXES[mi + d];
    if (!next || S.bars.some((b) => b.len > next)) {
      vibrate([4, 30, 4]);
      pucks[d > 0 ? 1 : 0].userData.shake = performance.now();
      requestRender();
      return;
    }
    const before = snapshot();
    S.max = next;
    const sn = snapU();
    for (const b of S.bars) {
      const q = b.n * sn;
      b.len = Math.max(q, Math.round(b.len / q) * q);
      if (b.n > 1) equalCuts(b);
      else b.cuts = [...new Set(b.cuts.map((c) => Math.round(c / sn) * sn))].filter((c) => c > 0 && c < b.len);
    }
    commit(before);
    vibrate(6);
    redraw();
    say(`Ruler to ${S.max}.`);
  }
  function addBar() {
    if (S.bars.length >= MAX_BARS) {
      vibrate([4, 30, 4]);
      return;
    }
    const before = snapshot();
    S.bars.push(bar(Math.round(S.max / 2 / snapU()) * snapU(), []));
    commit(before);
    vibrate(8);
    redraw();
    requestRender();
    say(`${S.bars.length} bars.`);
  }

  // ── PICKING / DRAGGING ──
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const zPlane = new THREE.Plane(new V3(0, 0, 1), 0);
  const hitP = new V3();
  function ray(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ctx.localRay(raycaster, ndc);
  }
  function pick(cx, cy) {
    ray(cx, cy);
    const objs = [];
    for (const v of barVis)
      objs.push(v.bead, ...v.seams, ...v.stepper.map((p) => p.userData.body), ...v.parts, v.bracketHit);
    objs.push(scaleDown.userData.body, scaleUp.userData.body);
    const hits = ctx.hits(raycaster, objs);
    if (!hits.length) return null;
    const order = { end: 0, seam: 0, parts: 1, scale: 1, part: 2, total: 3 };
    hits.sort((a, b) => order[a.object.userData.act] - order[b.object.userData.act] || a.distance - b.distance);
    return { data: hits[0].object.userData, object: hits[0].object, point: group.worldToLocal(hits[0].point) };
  }
  const unitAtX = (x) => Math.round(x / U() / snapU()) * snapU();
  function xAt(cx, cy) {
    ray(cx, cy);
    return raycaster.ray.intersectPlane(zPlane, hitP) ? hitP.x : null;
  }

  let drag = null;
  function onPointerDown(e) {
    if (!e.isPrimary || e.button !== 0) return;
    const hit = pick(e.clientX, e.clientY);
    if (!hit) return; // empty space: nothing moves (pinch still zooms)
    const d = hit.data;
    e.preventDefault();
    e.stopImmediatePropagation();
    drag = {
      id: e.pointerId,
      d,
      sx: e.clientX,
      sy: e.clientY,
      moved: false,
      before: snapshot(),
      point: hit.point.clone(),
    };
    if (d.act === 'end' || d.act === 'seam') {
      canvas.style.cursor = 'grabbing';
    }
  }
  function onPointerMove(e) {
    if (!drag) {
      if (e.pointerType !== 'mouse' || e.buttons || e.target !== canvas) return;
      const hit = pick(e.clientX, e.clientY),
        a = hit && hit.data.act;
      canvas.style.cursor =
        a === 'end' || a === 'seam'
          ? 'ew-resize'
          : a
            ? a === 'part' && S.tool === 'cut'
              ? 'crosshair'
              : 'pointer'
            : '';
      for (const v of barVis) v.bead.userData.hover = !!(hit && hit.data.act === 'end' && v.bead === hit.object);
      return;
    }
    if (e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
    drag.moved = true;
    const x = xAt(e.clientX, e.clientY);
    if (x === null) return;
    const d = drag.d;
    if (d.act === 'end') {
      const b = S.bars[d.i];
      // A bar pulled back to nothing is lifted off, as long as one stays (as in 2D)
      if (x - 0.62 <= U() * snapU() * 0.4 && S.bars.length > 1 && !b.cuts.length && b.n === 1) {
        S.bars.splice(d.i, 1);
        drag.d = { act: 'gone' };
        vibrate(10);
        redraw();
        requestRender();
        say(`${S.bars.length} bars.`);
        return;
      }
      setLen(d.i, unitAtX(x - 0.62));
    } else if (d.act === 'seam') {
      const b = S.bars[d.i],
        j = d.j,
        lo = j ? b.cuts[j - 1] : 0,
        hi = j < b.cuts.length - 1 ? b.cuts[j + 1] : b.len,
        sn = snapU();
      const v = clamp(unitAtX(x), lo + sn, hi - sn);
      if (v !== b.cuts[j]) {
        b.cuts[j] = v;
        vibrate(2);
        redraw();
      }
    }
  }
  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag.d,
      moved = drag.moved,
      before = drag.before,
      point = drag.point;
    drag = null;
    canvas.style.cursor = '';
    if (!moved) {
      if (d.act === 'seam')
        removeCut(d.i, d.j); // a tap on a cut takes it out
      else if (d.act === 'part') {
        if (S.tool === 'ask') {
          const b = S.bars[d.i];
          b.ask.has(d.k) ? (b.ask.delete(d.k), covers.delete(`${d.i}:${d.k}`)) : b.ask.add(d.k);
          vibrate(5);
          redraw();
          say(describe(d.i));
        } else addCut(d.i, unitAtX(point.x));
      } else if (d.act === 'total') {
        if (S.tool === 'ask') {
          const b = S.bars[d.i];
          b.totalAsk = !b.totalAsk;
          if (!b.totalAsk) covers.delete(`${d.i}:t`);
          vibrate(5);
          redraw();
          say(describe(d.i));
        }
      } else if (d.act === 'parts') setParts(d.i, S.bars[d.i].n + d.d);
      else if (d.act === 'scale') {
        setScale(d.d);
        return;
      }
    } else if (d.act === 'end' || d.act === 'seam') say(describe(d.i));
    commit(before);
    updateTools();
  }

  // ── TOOLS ──
  function updateTools() {
    $('cutTool').setAttribute('aria-pressed', String(S.tool === 'cut'));
    $('askTool').setAttribute('aria-pressed', String(S.tool === 'ask'));
    $('eye').setAttribute('aria-pressed', String(S.rec));
    $('addBar').disabled = S.bars.length >= MAX_BARS;
    $('undo').disabled = !S.hist.length;
  }
  $('addBar').addEventListener('click', addBar);
  $('cutTool').addEventListener('click', () => {
    S.tool = 'cut';
    updateTools();
  });
  $('askTool').addEventListener('click', () => {
    S.tool = 'ask';
    updateTools();
  });
  $('eye').addEventListener('click', () => {
    S.rec = !S.rec;
    redraw();
  });
  $('undo').addEventListener('click', undo);
  $('reset').addEventListener('click', () => {
    const before = snapshot();
    S.max = 20;
    S.bars = fresh();
    covers.clear();
    commit(before);
    redraw();
    requestRender();
    say('Two bars.');
  });
  function undo() {
    const h = S.hist.pop();
    if (!h) return;
    restore(h);
    covers.clear();
    redrawNoDrop();
    requestRender();
  }
  function redrawNoDrop() {
    drawRuler();
    drawBars();
    for (const v of covers.values()) v.t0 = -1e9;
    updateTools();
    requestRender();
  }

  // ── KEYBOARD ── 1–4 pick a bar; ←/→ length (Shift: ×10); Space halves the longest part; Backspace removes the last cut;
  // ? covers the last part; [ and ] change equal parts
  let kb = 0;
  on('keydown', (e) => {
    if (e.target.closest && e.target.closest('button')) return;
    const b = S.bars[Math.min(kb, S.bars.length - 1)],
      i = Math.min(kb, S.bars.length - 1),
      sn = snapU();
    const before = snapshot();
    let handled = true;
    if (/^[1-4]$/.test(e.key)) {
      kb = Math.min(+e.key - 1, S.bars.length - 1);
      say(describe(kb));
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft')
      setLen(i, b.len + (e.key === 'ArrowRight' ? 1 : -1) * sn * (b.n > 1 ? b.n : 1) * (e.shiftKey ? 10 : 1));
    else if (e.key === ' ') {
      const [a, z] = segs(b).reduce((p, q) => (q[1] - q[0] > p[1] - p[0] ? q : p));
      addCut(i, Math.round((a + z) / 2 / sn) * sn);
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      if (b.n === 1 && b.cuts.length) removeCut(i, b.cuts.length - 1);
    } else if (e.key === '?' || e.key === '/') {
      const k = segs(b).length - 1;
      b.ask.has(k) ? (b.ask.delete(k), covers.delete(`${i}:${k}`)) : b.ask.add(k);
      redraw();
      say(describe(i));
    } else if (e.key === ']') setParts(i, b.n + 1);
    else if (e.key === '[') setParts(i, b.n - 1);
    else if ((e.key === 'z' || e.key === 'Z') && (e.metaKey || e.ctrlKey)) {
      undo();
      e.preventDefault();
      return;
    } else handled = false;
    if (handled) {
      e.preventDefault();
      commit(before);
      updateTools();
    }
  });
  function bounds() {
    const n = Math.max(1, S.bars.length);
    return new THREE.Box3(new V3(-5.0, rowY(n - 1) - BH / 2 - 2.1, -0.5), new V3(LW + 3.7, RULER_Y + 1.25, 1.2));
  }
  const shakeX = (t0, now) => {
    const t = (now - t0) / 380;
    if (t < 0 || t >= 1) return 0;
    // with reduced motion a "no" is one slow nudge, never nothing
    return REDUCED ? 0.2 * Math.sin(t * Math.PI) : 0.4 * Math.sin(t * 34) * (1 - t);
  };
  const dropCurve = (t) => (t < 0.62 ? 1 - Math.pow(t / 0.62, 2) : -0.06 * Math.sin(((t - 0.62) / 0.38) * Math.PI));

  function stepWorld(now, dt) {
    let moving = false;
    barVis.forEach((v, i) => {
      const sx = shakeX(shakes.get(i) ?? -1e9, now);
      if (sx) moving = true;
      v.g.position.x = sx;
      // Beads swell under the hand, as in Volume Space
      const bd = v.bead,
        st = bd.userData.hover || (drag && drag.d.act === 'end' && drag.d.i === i) ? 1.12 : 1;
      const cur = bd.scale.x;
      if (Math.abs(cur - st) > 0.002) {
        bd.scale.setScalar(cur + (st - cur) * Math.min(1, dt * 14));
        moving = true;
      }
      v.g.children.forEach((o) => {
        if (!o.userData.capKey) return;
        const c = covers.get(o.userData.capKey);
        const t = c ? (now - c.t0) / 420 : 1;
        o.position.y = o.userData.baseY + (t < 1 ? 2.2 * dropCurve(clamp(t, 0, 1)) : 0);
        if (t < 1) moving = true;
      });
    });
    for (const p of pucks) {
      const sx = shakeX(p.userData.shake ?? -1e9, now);
      if (sx) moving = true;
      p.position.x = (p === scaleDown ? LW + 1.55 : LW + 2.95) + sx;
    }
    return moving;
  }
  S.bars = fresh();
  redraw();
  for (const v of covers.values()) v.t0 = -1e9;

  return {
    bounds,
    save: () => ({ ...JSON.parse(snapshot()), tool: S.tool, rec: S.rec }),
    targets: () => ({ end: barVis[0].bead.position }),
    prepare() {
      toRuler.value.copy(group.matrixWorld).invert();
    },
    tick: stepWorld,
  };
}
