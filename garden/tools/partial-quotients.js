import { installPlaceValue, placeInk, explodeAttrs, digitsHTML } from '../place-value.js';
// Adapted from apps/partial-quotients/index.html @ d93c4eb. Coordinates are local to group.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mount(ctx) {
  const { group, canvas, camera, on, requestRender } = ctx;
  const ui = ctx.controls(
    `<div id="labels" aria-hidden="true"></div>
<div class="strip">
<div class="header-controls">
<div class="tools" role="group" aria-label="Supports">
<button class="tool" id="pv" aria-pressed="false" aria-label="Place value colours" title="Place value colours"></button>
<button class="tool" id="nl" aria-pressed="false" aria-label="Number line marks" title="Number line"><svg viewBox="0 0 24 24"><path d="M2 15h20M4 15V9M8 15v-3M12 15V9M16 15v-3M20 15V9"/></svg></button>
<button class="tool" id="lock" aria-pressed="false" aria-label="Place lock: biggest place first" title="Place lock"><svg viewBox="0 0 24 24"><rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7a4 4 0 018 0v3.5"/></svg></button>
<button class="tool" id="eye" aria-pressed="true" aria-label="Show the written record" title="Written record"><svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button>
</div>
<div class="tools" role="group" aria-label="Steps">
<button class="tool" id="undo" aria-label="Undo last chunk" title="Undo"><svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/></svg></button>
<button class="tool" id="reset" aria-label="Start this problem over" title="Start over"><svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
</div>
</div>
</div>
<form class="problem" id="pform" autocomplete="off">
<input id="dividend" class="num-input" type="text" inputmode="numeric" pattern="[0-9]*" value="156" maxlength="4" spellcheck="false" aria-label="Dividend, 10 to 9999">
<span class="op" aria-hidden="true">÷</span>
<input id="divisor" class="num-input" type="text" inputmode="numeric" pattern="[0-9]*" value="6" maxlength="1" spellcheck="false" aria-label="Divisor, 2 to 9">
<button type="submit" hidden></button>
<div class="tools" role="group" aria-label="Divisor size">
<button type="button" class="tool" id="d1" aria-pressed="true" aria-label="One-digit divisor" title="One-digit divisor"><svg viewBox="0 0 24 24"><rect x="8" y="7" width="8" height="10" rx="2"/></svg></button>
<button type="button" class="tool" id="d2" aria-pressed="false" aria-label="Two-digit divisor" title="Two-digit divisor"><svg viewBox="0 0 24 24"><rect x="3" y="7" width="8" height="10" rx="2"/><rect x="13" y="7" width="8" height="10" rx="2"/></svg></button>
</div>
<div class="tools" role="group" aria-label="How chunks are picked">
<button type="button" class="tool" id="mChoose" aria-pressed="true" aria-label="Choose chunks" title="Choose chunks"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="7.5" height="7" rx="2"/><rect x="13.5" y="4" width="7.5" height="7" rx="2"/><rect x="3" y="14" width="7.5" height="7" rx="2"/><path d="M15 17.5l2 2 4-4"/></svg></button>
<button type="button" class="tool" id="mType" aria-pressed="false" aria-label="Type chunks" title="Type chunks"><svg viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M8 14h8"/></svg></button>
</div>
</form>
<form class="typer" id="typer" autocomplete="off" hidden>
<span class="slot"><input id="groups" class="num-input" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" spellcheck="false"><span class="zeros" id="zeros"></span></span>
<span class="dim" id="timesD">× 6</span>
<button class="drop" id="dropBtn" type="submit" disabled aria-label="Take this chunk"><svg viewBox="0 0 24 24"><path d="M12 4v14M6 12l6 6 6-6"/></svg></button>
</form>
<div class="record" id="record"></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    `#labels { position: fixed; inset: 0; pointer-events: none; z-index: 5; overflow: hidden; }
#labels > div {
    position: absolute; left: 0; top: 0; white-space: nowrap; line-height: 1;
    font-weight: 700; font-variant-numeric: tabular-nums; transform-origin: 0 0;
}
#labels .on-enamel { color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.35); }
#labels .on-enamel.dark { color: #3A2E00; text-shadow: 0 1px 0 rgba(255,255,255,.5); }
#labels .tile small { display: block; font-size: 0.52em; font-weight: 600; opacity: .85; margin-top: .12em; text-align: center; }
#labels .stock { color: var(--text-gray); pointer-events: auto; }
#labels .nl { font-weight: 300; color: var(--text-light); }
#labels .nl.a { font-weight: 800; color: var(--text-main); }
#labels .end { font-weight: 600; color: var(--text-light); }
.typer .slot { display: inline-flex; align-items: center; gap: 2px; }
.typer #groups { width: 3.6ch; height: 62px; font-size: inherit; }
.typer #groups.one { width: 1.9ch; box-shadow: inset 0 0 0 3px var(--c), 0 6px 18px rgba(0,0,0,0.06); }
.typer .zeros, .typer .dim { color: var(--text-gray); white-space: nowrap; }
.drop {
    width: 58px; height: 58px; border: 0; border-radius: 16px; background: var(--text-main); color: #fff; cursor: pointer;
    display: grid; place-items: center; transition: opacity .2s, transform .3s var(--spring);
}
.drop:active { transform: scale(.93); }
.drop:disabled { opacity: .25; cursor: default; }
.drop svg { width: 28px; height: 28px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.lad { display: grid; justify-content: center; }
.lad span { padding: 3px 5px; text-align: center; min-width: 1.3ch; white-space: nowrap; line-height: 1.25; }
.lad[data-pv-open] span { text-align: left; }
.lad .dv { color: var(--text-gray); text-align: right; padding-right: 8px; }
.lad .br { border-top: 2.5px solid var(--text-main); }
.lad .brl { border-left: 2.5px solid var(--text-main); border-top-left-radius: 10px; }
.lad .sub { color: var(--text-gray); }
.lad .ul { border-bottom: 2px solid var(--text-light); }
.lad .vr { border-left: 2.5px solid var(--text-main); }
.lad .gap { min-width: 16px; padding: 0; }
.lad .tot { border-top: 2.5px solid var(--text-main); font-weight: 900; }
.lad .qd { font-weight: 900; }
.lad .rem { color: var(--text-gray); text-align: left; padding-left: 10px; }
.lad i { display: block; width: 12px; height: 12px; border-radius: 50%; margin: 6px auto; background: var(--c); box-shadow: inset 0 -2px 2px rgba(0,0,0,.2); }`,
  );
  const { bindColorToggle, colorsOn } = installPlaceValue(ui);
  const V3 = THREE.Vector3;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const $ = (id) => ui.getElementById(id);
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── LAYOUT ── (screen-aligned: X right, Y up, Z toward the viewer)
  // The whole dividend is LW long at any size; the track runs from x = 0 to x = LW.
  const LW = 20,
    BH = 1.8,
    BD = 1.0,
    G = 0.03;
  const RAIL_Y = -BH / 2 - 1.05,
    RAIL_Z = 0.55,
    END_Y = RAIL_Y - 0.7,
    TRAY_TOP = END_Y - 0.75;
  const TILE_W = 2.7,
    TILE_H = 1.7,
    TILE_D = 0.5,
    TILE_GAP = 0.3,
    COL_PAD = 0.34,
    COL_GAP = 0.75;
  const PV = [0xdc143c, 0x4169e1, 0xffd700, 0x4cbb17];
  const PVCSS = ['#DC143C', '#4169E1', '#FFD700', '#4CBB17'];
  const TX = ['#C8102E', '#3557C9', '#A88600', '#2F8A0E'];
  const NAMES = ['ones', 'tens', 'hundreds', 'thousands'];
  const SAMPLE = { 1: [156, 6], 2: [832, 26] };

  const S = { size: 1, mode: 'choose', rec: true, lock: false, nl: false, a: 156, d: 6, steps: [] };
  const left = () => S.a - S.steps.reduce((t, s) => t + s.p, 0);
  const groups = () => S.steps.reduce((t, s) => t + s.m, 0);
  const place = (m) => Math.min(3, String(m).length - 1);
  const isDark = (m) => place(m) === 2;
  const split = (m) =>
    String(m)
      .split('')
      .map((ch, i, a) => ({ n: +ch * 10 ** (a.length - 1 - i), p: a.length - 1 - i }))
      .filter((x) => x.n);
  const openPlace = () => {
    const L = left();
    if (L < S.d) return -1;
    let p = 0;
    while (p < 3 && 10 ** (p + 1) * S.d <= L) p++;
    return p;
  };
  const U = () => LW / S.a; // world units per unit of the dividend
  const vibrate = (p) => {
    if (!('vibrate' in navigator) || REDUCED) return;
    try {
      navigator.vibrate(p);
    } catch (_) {
      /* ignore */
    }
  };
  const live = $('live');
  const say = (t) => {
    live.textContent = t;
  };

  // ── MATERIALS ──
  // Chunks are enamel with a groove at every group of the divisor, measured from the chunk's own left end
  // (every chunk starts on a whole group, so the grooves of all chunks line up).
  const STEP = { value: 0 };
  function enamel(color, grooved) {
    const m = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.4,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    });
    if (grooved)
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uStep = STEP;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vLX;\nvarying vec3 vNL;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLX = position.x;\nvNL = normal;');
        sh.fragmentShader = sh.fragmentShader
          .replace(
            '#include <common>',
            '#include <common>\nuniform float uStep;\nvarying float vLX;\nvarying vec3 vNL;',
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
                if (uStep > 0.0) {
                    float d = abs(fract(vLX / uStep + 0.5) - 0.5) * uStep;
                    float aa = fwidth(vLX) * 1.25;
                    float groove = 1.0 - smoothstep(0.018 - aa, 0.018 + aa, d);
                    float along = 1.0 - step(0.55, abs(vNL.x));
                    diffuseColor.rgb *= 1.0 - 0.4 * groove * along;
                }`,
          );
      };
    return m;
  }
  const chunkMat = PV.map((c) => enamel(c, true));
  const tileMat = PV.map((c) => enamel(c, false));
  const ceramicMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbfaf7,
    roughness: 0.28,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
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
  const inkMat = new THREE.MeshBasicMaterial({ color: 0x1d1d1f, transparent: true, opacity: 0.5, toneMapped: false });
  const rbox = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, (w / 2) * 0.95, (h / 2) * 0.95));

  // ── THE TRACK ── a machined aluminum channel; the bar lies in it
  const trackBack = new THREE.Mesh(rbox(LW + 0.8, BH + 0.9, 0.25, 0.12), aluminumMat);
  trackBack.position.set(LW / 2, 0, -0.14);
  trackBack.receiveShadow = true;
  const lipGeo = rbox(LW + 0.8, 0.3, 0.75, 0.12);
  const lipTop = new THREE.Mesh(lipGeo, aluminumMat),
    lipBot = new THREE.Mesh(lipGeo, aluminumMat);
  lipTop.position.set(LW / 2, BH / 2 + 0.17, 0.36);
  lipBot.position.set(LW / 2, -BH / 2 - 0.17, 0.36);
  for (const m of [lipTop, lipBot]) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  group.add(trackBack, lipTop, lipBot);

  // ── THE RAIL ── a rod under the track; its bead marks how much has been taken
  const rod = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, LW, 8, 24), aluminumMat);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(LW / 2, RAIL_Y, RAIL_Z);
  rod.castShadow = true;
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.27, 40, 28), metalMat);
  bead.castShadow = true;
  bead.position.set(0, RAIL_Y, RAIL_Z);
  group.add(rod, bead);

  // ── THE STOCK ── the porcelain that is still to be divided; it shrinks as chunks are taken
  const stock = { mesh: new THREE.Mesh(new THREE.BufferGeometry(), ceramicMat), x: 0, to: 0, w: -1 };
  stock.mesh.castShadow = true;
  stock.mesh.receiveShadow = true;
  group.add(stock.mesh);
  function shapeStock() {
    const w = LW - stock.x - G;
    if (Math.abs(w - stock.w) < 1e-4) return;
    stock.w = w;
    stock.mesh.visible = w > 0.02;
    if (!stock.mesh.visible) return;
    stock.mesh.geometry.dispose();
    stock.mesh.geometry = rbox(w, BH - 2 * G, BD, 0.12);
    stock.mesh.position.set(stock.x + G + w / 2, 0, BD / 2);
  }

  // Number-line marks inked on the porcelain (teacher toggle)
  const MAX_TICKS = 1200;
  const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), inkMat, MAX_TICKS);
  ticks.count = 0;
  ticks.frustumCulled = false;
  group.add(ticks);

  // ── CHUNKS ──
  const chunks = []; // one per step: { g, w, from, to, s0, t0, dur }
  function makeChunk(s, x0) {
    const g = new THREE.Group(),
      u = U(),
      w = s.p * u;
    let x = 0;
    const parts = split(s.m);
    parts.forEach((pt, i) => {
      const pw = pt.n * S.d * u;
      const a = i === 0 ? G : 0,
        b = i === parts.length - 1 ? G : 0; // gaps only at the chunk's ends
      const geo = rbox(pw - a - b, BH - 2 * G, BD, 0.1).translate(x + a + (pw - a - b) / 2, 0, BD / 2);
      const mesh = new THREE.Mesh(geo, chunkMat[Math.min(3, pt.p)]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      x += pw;
    });
    group.add(g);
    return { g, w, s, x0, to: new V3(x0, 0, 0), from: new V3(x0, 0, 0), s0: new V3(1, 1, 1), t0: -1, dur: 1, arc: 0 };
  }
  function dropChunk(c) {
    group.remove(c.g);
    c.g.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
  }

  // ── THE GHOST ── a chunk that is too big: it shows where it would go, hangs red past the end, and shakes
  const ghostMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.3,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const overMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc143c,
    roughness: 0.3,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const ghost = {
    g: new THREE.Group(),
    body: new THREE.Mesh(new THREE.BufferGeometry(), ghostMat),
    over: new THREE.Mesh(new THREE.BufferGeometry(), overMat),
    t0: -1e9,
  };
  ghost.g.add(ghost.body, ghost.over);
  ghost.g.visible = false;
  ghost.body.renderOrder = ghost.over.renderOrder = 3;
  group.add(ghost.g);
  function showGhost(m) {
    const x0 = (S.a - left()) * U(),
      want = m * S.d * U(),
      room = LW - x0;
    const inW = Math.max(0.05, room - G),
      overW = Math.min(4, want - room);
    ghost.body.geometry.dispose();
    ghost.over.geometry.dispose();
    ghost.body.geometry = rbox(inW, BH - 2 * G + 0.06, BD + 0.08, 0.12).translate(x0 + G + inW / 2, 0, BD / 2);
    ghost.over.geometry = rbox(Math.max(0.2, overW), BH - 2 * G + 0.06, BD + 0.08, 0.12).translate(
      LW + 0.45 + Math.max(0.2, overW) / 2,
      0,
      BD / 2,
    );
    ghostMat.color.set(PV[place(m)]);
    ghost.g.visible = true;
    ghost.t0 = performance.now();
    clearTimeout(ghost.timer);
    ghost.timer = setTimeout(() => {
      ghost.g.visible = false;
      requestRender();
    }, 700);
  }

  // ── THE TRAY ── one glass column per place, holding enamel chunks of 5, 2 and 1 of that place
  const glassMat = () =>
    new THREE.MeshPhysicalMaterial({
      color: 0xdceffc,
      roughness: 0.06,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });
  let columns = [],
    tiles = [],
    tray = { half: 0, h: 0, K: 1 };
  function buildTray() {
    for (const c of columns) {
      group.remove(c.g);
      c.g.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material && o.material !== tileMat[0] && !tileMat.includes(o.material)) o.material.dispose();
      });
    }
    columns = [];
    tiles = [];
    if (S.mode !== 'choose') return;
    const ps = [3, 2, 1, 0].filter((p) => 10 ** p * S.d <= S.a);
    // On a screen held upright the track sets the width, so the trays grow to use it
    const n = ps.length,
      need = n * (TILE_W + 2 * COL_PAD) + (n - 1) * COL_GAP;
    const K = canvas.clientWidth / canvas.clientHeight < 0.9 ? clamp((LW * 0.98) / need, 1, 1.8) : 1;
    const TW = TILE_W * K,
      TH = TILE_H * K,
      TG = TILE_GAP * K,
      CP = COL_PAD * K,
      CG = COL_GAP * K;
    const colW = TW + 2 * CP;
    let maxH = 0;
    ps.forEach((p, ci) => {
      const ms = [5, 2, 1].map((k) => k * 10 ** p).filter((m) => m * S.d <= S.a);
      const colH = ms.length * TH + (ms.length - 1) * TG + 2 * CP;
      maxH = Math.max(maxH, colH);
      const cx = LW / 2 + (ci - (n - 1) / 2) * (colW + CG),
        cy = TRAY_TOP - colH / 2;
      const g = new THREE.Group();
      g.position.set(cx, cy, 0);
      const slab = new THREE.Mesh(rbox(colW, colH, 0.12, 0.3), glassMat());
      slab.position.z = -0.08;
      slab.renderOrder = 1;
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(colW, colH, 0.12)),
        new THREE.LineBasicMaterial({ color: 0x5aa9e6, transparent: true, opacity: 0.55, toneMapped: false }),
      );
      edges.position.z = -0.08;
      edges.renderOrder = 2;
      const veil = new THREE.Mesh(
        new THREE.PlaneGeometry(colW + 0.2, colH + 0.2),
        new THREE.MeshBasicMaterial({
          color: 0xf6f4f0,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      veil.position.z = TILE_D + 0.5;
      veil.renderOrder = 6;
      g.add(slab, edges, veil);
      const col = { g, p, edges, veil, veilTo: 0, cx, cy };
      ms.forEach((m, i) => {
        const mesh = new THREE.Mesh(rbox(TW, TH, TILE_D, 0.16), tileMat[place(m)]);
        const ty = colH / 2 - CP - TH / 2 - i * (TH + TG);
        mesh.position.set(0, ty, TILE_D / 2);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { m };
        g.add(mesh);
        tiles.push({ mesh, m, col, w: TW, h: TH, K, hover: 0, hoverTo: 0, shake: -1e9, base: ty });
      });
      group.add(g);
      columns.push(col);
    });
    tray = { half: (n * colW + (n - 1) * CG) / 2, h: maxH, K };
    lockLook();
  }
  function lockLook() {
    const P = openPlace();
    for (const c of columns) {
      const locked = S.lock && (P < 0 || c.p < P),
        open = S.lock && c.p === P;
      c.veilTo = locked ? 0.72 : 0;
      c.edges.material.color.set(open ? PV[c.p] : 0x5aa9e6);
      c.edges.material.opacity = open ? 1 : 0.55;
    }
    requestRender();
  }

  // ── TAKING A CHUNK ──
  function take(m, fromTile) {
    if (!(m > 0)) return;
    const p = m * S.d,
      L = left();
    if (p > L) {
      // too big: it hangs past the end and shakes
      showGhost(m);
      if (fromTile) fromTile.shake = performance.now();
      vibrate([8, 40, 8]);
      requestRender();
      return false;
    }
    if (S.lock) {
      const u = 10 ** openPlace();
      if (m % u || m / u > 9) {
        if (fromTile) fromTile.shake = performance.now();
        vibrate([8, 40, 8]);
        requestRender();
        return false;
      }
    }
    const x0 = (S.a - L) * U();
    S.steps.push({ m, p, before: L });
    const c = makeChunk(S.steps[S.steps.length - 1], x0);
    // It flies from the tile that was tapped (or drops in from above), changing shape as it lands
    if (!REDUCED) {
      if (fromTile) {
        const wp = group.worldToLocal(fromTile.mesh.getWorldPosition(new V3()));
        c.from.set(wp.x - fromTile.w / 2, wp.y, wp.z - TILE_D / 2);
        c.s0.set(fromTile.w / c.w, fromTile.h / BH, TILE_D / BD);
        c.arc = 2.2;
      } else {
        c.from.set(x0, BH + 1.6, 1.2);
        c.s0.set(1, 1, 1);
        c.arc = 0.4;
      }
      c.t0 = performance.now();
      c.dur = 520;
      c.g.position.copy(c.from);
      c.g.scale.copy(c.s0);
    } else c.g.position.copy(c.to);
    chunks.push(c);
    vibrate(m >= 10 ? 22 : 12);
    say(`${m} groups of ${S.d}, ${p}. ${left()} left.`);
    after();
    return true;
  }
  function after() {
    stock.to = (S.a - left()) * U();
    if (REDUCED) stock.x = stock.to;
    lockLook();
    drawRecord();
    drawTyper();
    updateTools();
    if (left() < S.d && S.steps.length)
      say(`${S.a} divided by ${S.d} is ${groups()}${left() ? ' remainder ' + left() : ''}.`);
    requestRender();
  }
  function undo() {
    if (!S.steps.length) return;
    S.steps.pop();
    const c = chunks.pop();
    if (c) dropChunk(c);
    after();
  }
  function start(a, d) {
    S.a = a;
    S.d = d;
    S.steps = [];
    $('dividend').value = a;
    $('divisor').value = d;
    for (const c of chunks) dropChunk(c);
    chunks.length = 0;
    stock.x = stock.to = 0;
    stock.w = -1;
    ghost.g.visible = false;
    buildTray();
    after();
  }

  // ── THE WRITTEN RECORD (as in 2D: partial quotients in columns by place beside the subtractions) ──
  function drawRecord() {
    const r = $('record'),
      L = left(),
      done = L < S.d;
    r.hidden = !S.rec;
    if (!S.rec) return;
    const N = String(S.a).length,
      Q = Math.max(1, String(Math.floor(S.a / S.d)).length);
    const sums = Array(Q).fill(0);
    S.steps.forEach((s) =>
      split(s.m).forEach((x) => {
        if (x.p < Q) sums[x.p] += x.n / 10 ** x.p;
      }),
    );
    let hi = -1,
      lo = Q;
    sums.forEach((v, p) => {
      if (v) {
        hi = Math.max(hi, p);
        lo = Math.min(lo, p);
      }
    });
    if (done) lo = 0;
    const show = (p) => hi >= 0 && p <= hi && p >= lo;
    const pva = (p) => `data-pv-place="${p}" style="--pv-ink:${placeInk(p)}"`;
    const digitsRight = (num, cls) => {
      const d = String(num).split(''),
        out = [];
      for (let c = 0; c < N; c++) {
        const k = c - (N - d.length);
        out.push(k >= 0 ? `<span class="${cls}" ${pva(N - 1 - c)}>${d[k]}</span>` : `<span class="${cls}"></span>`);
      }
      return out.join('');
    };
    const qCells = (fn, cls, ex = '') =>
      Array.from({ length: Q }, (_, j) => {
        const p = Q - 1 - j;
        return `<span class="${j === 0 ? 'vr ' : ''}${cls}" ${ex} ${fn(p)}</span>`;
      }).join('');
    const qOK = done && S.steps.length && sums.every((v) => v < 10),
      qEx = qOK ? explodeAttrs(groups(), 'quo') : '';
    const qStyle = (p) => `data-pv-place="${p}" style="color:${TX[Math.min(3, p)]};--pv-ink:${placeInk(p)}"`;
    let h = '<span></span>';
    for (let c = 0; c < N; c++) {
      const p = N - 1 - c;
      h += p < Q && show(p) ? `<span class="qd" ${qEx} ${qStyle(p)}>${sums[p]}</span>` : '<span></span>';
    }
    h +=
      '<span class="gap"></span>' +
      Array.from({ length: Q }, (_, j) => `<span><i style="--c:${PVCSS[Math.min(3, Q - 1 - j)]}"></i></span>`).join('');
    h += `<span class="rem">${done && S.steps.length ? 'R ' + L : ''}</span>`;
    h +=
      `<span class="dv">${S.d}</span>` +
      String(S.a)
        .split('')
        .map(
          (ch, c) =>
            `<span class="br${c === 0 ? ' brl' : ''}" ${explodeAttrs(S.a, 'dividend')} data-pv-place="${N - 1 - c}" style="--pv-ink:${placeInk(N - 1 - c)}">${ch}</span>`,
        )
        .join('') +
      '<span class="gap"></span>' +
      qCells(() => '>', '') +
      '<span></span>';
    S.steps.forEach((s) => {
      const md = split(s.m);
      h +=
        '<span class="sub">−</span>' +
        digitsRight(s.p, 'sub ul') +
        '<span class="gap"></span>' +
        qCells((p) => {
          const x = md.find((x) => x.p === p);
          return x ? `${qStyle(p)}>${x.n / 10 ** p}` : '>';
        }, '') +
        '<span></span>';
      h +=
        '<span></span>' +
        digitsRight(s.before - s.p, '') +
        '<span class="gap"></span>' +
        qCells(() => '>', '') +
        '<span></span>';
    });
    if (S.steps.length)
      h +=
        '<span></span>' +
        '<span></span>'.repeat(N) +
        '<span class="gap"></span>' +
        qCells((p) => (show(p) ? `${qStyle(p)}>${sums[p]}` : '>'), 'tot', qEx) +
        '<span></span>';
    r.innerHTML = `<div class="lad" style="grid-template-columns:auto repeat(${N},auto) auto repeat(${Q},auto) auto" aria-label="Written record">${h}</div>`;
  }

  // ── TYPED CHUNKS ──
  const typer = $('typer'),
    gIn = $('groups'),
    dropBtn = $('dropBtn');
  function drawTyper() {
    typer.hidden = S.mode !== 'type';
    if (typer.hidden) return;
    const P = openPlace(),
      lockSlot = S.lock && P >= 0,
      off = P < 0;
    gIn.classList.toggle('one', lockSlot);
    gIn.maxLength = lockSlot ? 1 : 4;
    gIn.disabled = off;
    gIn.style.setProperty('--c', lockSlot ? PVCSS[P] : 'transparent');
    gIn.setAttribute(
      'aria-label',
      lockSlot ? `How many ${NAMES[P]} of groups of ${S.d}` : `Number of groups of ${S.d}`,
    );
    $('zeros').textContent = lockSlot && P ? '0'.repeat(P) : '';
    $('timesD').textContent = `× ${S.d}`;
    if (gIn.value.length > gIn.maxLength) gIn.value = '';
    dropBtn.disabled = off || !(parseInt(gIn.value, 10) > 0);
  }
  gIn.addEventListener('input', () => {
    gIn.value = gIn.value.replace(/\D/g, '');
    dropBtn.disabled = !(parseInt(gIn.value, 10) > 0);
  });
  typer.addEventListener('submit', (e) => {
    e.preventDefault();
    const k = parseInt(gIn.value, 10);
    if (!(k > 0)) return;
    const P = openPlace(),
      m = S.lock && P >= 0 ? k * 10 ** P : k;
    if (take(m, null) === false) {
      gIn.classList.remove('bad');
      void gIn.offsetWidth;
      gIn.classList.add('bad');
    } else gIn.value = '';
    dropBtn.disabled = true;
    if (!gIn.disabled && !matchMedia('(hover:none)').matches) gIn.focus();
  });
  // ── NUMERALS ── an HTML layer kept on the objects every frame
  const labelsEl = $('labels'),
    labelEls = new Map();
  const pA = new V3();
  function screenOf(x, y, z) {
    pA.copy(ctx.project(new V3(x, y, z)));
    return { x: ((pA.x + 1) / 2) * canvas.clientWidth, y: ((1 - pA.y) / 2) * canvas.clientHeight };
  }
  function pxPerWorld(x, y, z) {
    const a = screenOf(x, y, z),
      b = screenOf(x + 1, y, z);
    return Math.hypot(b.x - a.x, b.y - a.y);
  }
  function labelSpecs() {
    const out = [],
      u = U(),
      L = left(),
      ppw = pxPerWorld(LW / 2, 0, BD);
    // Each landed chunk shows its product when there is room
    chunks.forEach((c, i) => {
      if (c.t0 > 0 && performance.now() - c.t0 < c.dur) return;
      if (c.w * ppw < 56) return;
      out.push({
        key: 'c' + i,
        html: String(c.s.p),
        cls: 'on-enamel' + (isDark(c.s.m) ? ' dark' : ''),
        x: c.x0 + c.w / 2,
        y: 0,
        z: BD + 0.01,
        size: 0.62,
      });
    });
    // What is left, on the porcelain (or just past its end when the porcelain is too narrow)
    if (L > 0) {
      const sw = (LW - stock.x) * ppw,
        html = `<span ${explodeAttrs(L)}>${digitsHTML(L)}</span>`;
      if (sw >= 70)
        out.push({ key: 'st', html, cls: 'stock', x: stock.x + (LW - stock.x) / 2, y: 0, z: BD + 0.01, size: 0.9 });
      else out.push({ key: 'st', html, cls: 'stock', x: LW - 0.3, y: BH / 2 + 0.75, z: 0.4, size: 0.6 });
    }
    // Number line above the track, or just the ends under the rail
    if (S.nl) {
      const upx = u * ppw,
        need = String(S.a).length * 12 + 16,
        sp = [1, 10, 100, 1000].find((c) => c * upx >= need) || 1000;
      let last = 0;
      for (let v = 0; v <= S.a; v += sp) {
        out.push({
          key: 'n' + v,
          html: String(v),
          cls: 'nl' + (v % (sp * 10) === 0 ? ' a' : ''),
          x: v * u,
          y: BH / 2 + 0.85,
          z: 0.4,
          size: v % (sp * 10) === 0 ? 0.5 : 0.42,
        });
        last = v;
      }
      if (S.a - last > 0 && (S.a - last) * upx >= need)
        out.push({ key: 'n' + S.a, html: String(S.a), cls: 'nl', x: LW, y: BH / 2 + 0.85, z: 0.4, size: 0.42 });
    } else {
      out.push({ key: 'e0', html: '0', cls: 'end', x: 0, y: END_Y, z: RAIL_Z, size: 0.4 });
      out.push({ key: 'e1', html: String(S.a), cls: 'end', x: LW, y: END_Y, z: RAIL_Z, size: 0.4 });
    }
    // Each tile: its product, and how many groups make it
    for (const t of tiles) {
      const wp = group.worldToLocal(t.mesh.getWorldPosition(new V3()));
      out.push({
        key: 't' + t.m,
        html: `${t.m * S.d}<small>${t.m} × ${S.d}</small>`,
        cls: 'on-enamel tile' + (isDark(t.m) ? ' dark' : ''),
        x: wp.x,
        y: wp.y,
        z: wp.z + TILE_D / 2 + 0.01,
        size: 0.62 * t.K,
        o: 1 - 0.85 * t.col.veil.material.opacity,
      }); // frosted with a locked tray
    }
    return out;
  }
  function placeLabels() {
    const specs = labelSpecs(),
      seen = new Set();
    for (const s of specs) {
      seen.add(s.key);
      let el = labelEls.get(s.key);
      if (!el) {
        el = document.createElement('div');
        el._h = '';
        el._c = '';
        labelEls.set(s.key, el);
        labelsEl.appendChild(el);
      }
      if (el._h !== s.html) {
        el.innerHTML = s.html;
        el._h = s.html;
      }
      if (el._c !== s.cls) {
        el.className = s.cls;
        el._c = s.cls;
      }
      const p = screenOf(s.x, s.y, s.z),
        fs = s.size * pxPerWorld(s.x, s.y, s.z);
      el.style.fontSize = `${fs.toFixed(1)}px`;
      el.style.opacity = s.o === undefined ? '' : s.o.toFixed(3);
      el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`;
    }
    for (const [k, el] of labelEls)
      if (!seen.has(k)) {
        el.remove();
        labelEls.delete(k);
      }
  }

  // ── DENSITY ── grooves and number-line marks only where they stay apart on screen
  let tickKey = '';
  function updateDensity() {
    const ppw = pxPerWorld(LW / 2, 0, BD),
      gw = S.d * U();
    STEP.value = gw * ppw >= 4 ? gw : gw * 10 * ppw >= 4 ? gw * 10 : 0;
    const upx = U() * ppw,
      step = upx >= 4 ? 1 : upx * 10 >= 4 ? 10 : 100;
    const key = `${S.nl}|${step}|${stock.x.toFixed(4)}|${S.a}`;
    if (key === tickKey) return;
    tickKey = key;
    if (!S.nl) {
      ticks.count = 0;
      return;
    }
    const M = new THREE.Matrix4(),
      u = U(),
      from = Math.ceil((stock.x / u + 1e-6) / step) * step;
    let n = 0;
    for (let v = from; v < S.a && n < MAX_TICKS; v += step) {
      const big = v % (step * 10) === 0,
        h = big ? BH * 0.34 : BH * 0.16;
      M.compose(
        new V3(v * u, -BH / 2 + G + h / 2, BD + 0.004),
        new THREE.Quaternion(),
        new V3(big ? 0.05 : 0.03, h, 0.01),
      );
      ticks.setMatrixAt(n++, M);
    }
    ticks.count = n;
    ticks.instanceMatrix.needsUpdate = true;
  }

  // ── PICKING ──
  const raycaster = new THREE.Raycaster(),
    ndc = new THREE.Vector2();
  function pickTile(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(
      tiles.map((t) => t.mesh),
      false,
    )[0];
    return hit ? tiles.find((t) => t.mesh === hit.object) : null;
  }
  let downAt = null;
  on('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    downAt = { x: e.clientX, y: e.clientY, tile: pickTile(e.clientX, e.clientY) };
  });
  on('pointerup', (ev) => {
    const d0 = downAt;
    downAt = null;
    if (!d0 || !d0.tile || Math.hypot(ev.clientX - d0.x, ev.clientY - d0.y) > 12) return; // a pinch or drag is not a tap
    const t = pickTile(ev.clientX, ev.clientY);
    if (t === d0.tile) take(t.m, t);
  });
  on('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const t = pickTile(e.clientX, e.clientY);
    canvas.style.cursor = t ? 'pointer' : '';
    for (const x of tiles) x.hoverTo = x === t ? 1 : 0;
    requestRender();
  });
  on('pointerleave', () => {
    canvas.style.cursor = '';
    for (const x of tiles) x.hoverTo = 0;
    requestRender();
  });

  // ── KEYBOARD ── Ctrl+Z undoes
  on('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, [data-pv-explode]')) return;
    const k = e.key.toLowerCase();
    let handled = true;
    if (k === 'z' && (e.metaKey || e.ctrlKey)) undo();
    else handled = false;
    if (handled) e.preventDefault();
  });

  // ── CONTROLS ──
  function updateTools() {
    $('undo').disabled = $('reset').disabled = !S.steps.length;
  }
  $('undo').addEventListener('click', undo);
  $('reset').addEventListener('click', () => start(S.a, S.d));
  const press = (a, b, on) => {
    $(a).setAttribute('aria-pressed', String(on));
    $(b).setAttribute('aria-pressed', String(!on));
  };
  function setSize(n) {
    if (S.size === n) return;
    S.size = n;
    press('d1', 'd2', n === 1);
    $('divisor').maxLength = n;
    $('divisor').setAttribute('aria-label', n === 1 ? 'Divisor, 2 to 9' : 'Divisor, 10 to 99');
    start(...SAMPLE[n]);
  }
  $('d1').addEventListener('click', () => setSize(1));
  $('d2').addEventListener('click', () => setSize(2));
  function setMode(m) {
    if (S.mode === m) return;
    S.mode = m;
    press('mChoose', 'mType', m === 'choose');
    buildTray();
    drawTyper();
    requestRender();
  }
  $('mChoose').addEventListener('click', () => setMode('choose'));
  $('mType').addEventListener('click', () => setMode('type'));
  $('eye').addEventListener('click', () => {
    S.rec = !S.rec;
    $('eye').setAttribute('aria-pressed', String(S.rec));
    drawRecord();
    requestRender();
  });
  $('nl').addEventListener('click', () => {
    S.nl = !S.nl;
    $('nl').setAttribute('aria-pressed', String(S.nl));
    tickKey = '';
    requestRender();
  });
  $('lock').addEventListener('click', () => {
    S.lock = !S.lock;
    $('lock').setAttribute('aria-pressed', String(S.lock));
    lockLook();
    drawTyper();
  });
  bindColorToggle($('pv'));
  $('pform').addEventListener('submit', (e) => {
    e.preventDefault();
    applyProblem();
  });
  function applyProblem() {
    const A = $('dividend'),
      D = $('divisor'),
      a = parseInt(A.value, 10),
      d = parseInt(D.value, 10);
    const [lo, hi] = S.size === 1 ? [2, 9] : [10, 99];
    const bad = (el) => {
      el.classList.remove('bad');
      void el.offsetWidth;
      el.classList.add('bad');
      vibrate([8, 40, 8]);
    };
    [A, D].forEach((el) => el.classList.remove('bad'));
    if (!(a >= 10 && a <= 9999)) return bad(A);
    if (!(d >= lo && d <= hi)) return bad(D);
    if (a < d) return bad(A);
    if (a === S.a && d === S.d) return;
    start(a, d);
  }
  for (const id of ['dividend', 'divisor']) {
    const el = $(id);
    el.addEventListener('focus', () => el.select());
    el.addEventListener('input', () => {
      el.value = el.value.replace(/\D/g, '');
      el.classList.remove('bad');
    });
    el.addEventListener('blur', () => {
      if (el.value) applyProblem();
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyProblem();
        el.blur();
      }
    });
  }

  function bounds() {
    const top = BH / 2 + (S.nl ? 1.4 : 0.6);
    let bottom = END_Y - 0.5;
    if (S.mode === 'choose' && columns.length) bottom = TRAY_TOP - tray.h;
    const trayHalf = columns.length ? tray.half : 0;
    // Room past the end of the track for a chunk that is too big to hang into
    return new THREE.Box3(
      new V3(Math.min(-0.9, LW / 2 - trayHalf - 0.2), bottom, -0.3),
      new V3(Math.max(LW + 2.6, LW / 2 + trayHalf + 0.2), top, 1.2),
    );
  }
  const shakeX = (t0, now) => {
    const t = (now - t0) / 380;
    if (t < 0 || t >= 1) return 0;
    // with reduced motion a "no" is one slow nudge, never nothing
    return REDUCED ? 0.15 * Math.sin(t * Math.PI) : 0.3 * Math.sin(t * 34) * (1 - t);
  };
  const easeLand = (t) => {
    const c = 1.6;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  };

  function stepWorld(now, dt) {
    let moving = false;
    // The porcelain shrinks (or grows back) to what is left
    if (Math.abs(stock.x - stock.to) > 1e-4) {
      stock.x += (stock.to - stock.x) * Math.min(1, dt * 9);
      moving = true;
    } else stock.x = stock.to;
    shapeStock();
    bead.position.x = stock.x;
    // Chunks in flight
    for (const c of chunks) {
      if (c.t0 < 0) continue;
      const t = clamp((now - c.t0) / c.dur, 0, 1),
        e = easeLand(t),
        ep = 1 - Math.pow(1 - t, 3);
      c.g.position.lerpVectors(c.from, c.to, ep);
      c.g.position.z += Math.sin(Math.PI * ep) * c.arc;
      c.g.scale.lerpVectors(c.s0, new V3(1, 1, 1), e);
      if (t >= 1) {
        c.t0 = -1;
        c.g.position.copy(c.to);
        c.g.scale.set(1, 1, 1);
      }
      moving = true;
    }
    // Ghost
    if (ghost.g.visible) {
      ghost.g.position.x = shakeX(ghost.t0, now);
      moving = true;
    }
    // Tiles: lift on hover, shake when refused
    for (const t of tiles) {
      if (Math.abs(t.hover - t.hoverTo) > 0.002) {
        t.hover += (t.hoverTo - t.hover) * Math.min(1, dt * 14);
        moving = true;
      } else t.hover = t.hoverTo;
      const sx = shakeX(t.shake, now);
      if (sx) moving = true;
      t.mesh.position.set(sx, t.base + t.hover * 0.08, TILE_D / 2 + t.hover * 0.18);
    }
    for (const c of columns) {
      const o = c.veil.material.opacity;
      if (Math.abs(o - c.veilTo) > 0.003) {
        c.veil.material.opacity = o + (c.veilTo - o) * Math.min(1, dt * 8);
        moving = true;
      } else c.veil.material.opacity = c.veilTo;
      c.veil.visible = c.veil.material.opacity > 0.003;
    }
    return moving;
  }

  start(156, 6);

  return {
    bounds,
    save: () => ({ ...S, colors: colorsOn() }),
    targets: () => Object.fromEntries(tiles.map((t) => [t.m, group.worldToLocal(t.mesh.getWorldPosition(new V3()))])),
    tick: stepWorld,
    prepare: updateDensity,
    project: placeLabels,
  };
}
