// Shared bits for the hand-built native Garden tools (Dec 22 migration): haptics, materials,
// printed labels and pointer rays. Every tool still owns its own math and pieces; this only saves
// each one from repeating the same twenty helpers. Coordinates follow the tools: local to
// ctx.group, x across, y away from the viewer, z up, one unit = 10 cm.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const V3 = THREE.Vector3;
export const FONT = 'Lexend, system-ui, sans-serif';
export const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export function buzz(n) {
  try {
    if (!reduced() && navigator.vibrate) navigator.vibrate(n);
  } catch (_) {}
}
// "No", so it can be seen. A move the math won't allow shakes the thing itself: a piece on the floor, or
// a button or box in the panel. The buzz is only a phone's extra; a board, an iPad or a Chromebook has none.
export function refuse(ctx, ...targets) {
  buzz([4, 30, 4]);
  ctx.refuse?.(...targets);
}

// The room's place-value enamel (place-value.js): PLACE[0] ones, [1] tens, [2] hundreds …; tenths and hundredths.
export const PLACE = ['#DC143C', '#4169E1', '#FFD700', '#4CBB17', '#FF7F00', '#6B3FA0', '#FF00FF'];
export const TENTHS = '#64D2FF', HUNDREDTHS = '#FF9F0A';

export const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2, ...o });
export const enamel = (color, o = {}) => phys(color, { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, ...o });
export const steel = () => phys(0xd4d6da, { metalness: 0.8, roughness: 0.3 });
export const darkSteel = () => phys(0x8e9198, { metalness: 0.7, roughness: 0.38 });
export const aluminium = () => new THREE.MeshStandardMaterial({ color: 0xd9dbe0, metalness: 0.55, roughness: 0.42 });
export const porcelain = () => new THREE.MeshPhysicalMaterial({ color: 0xfbfaf7, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.18 });
export const matte = (color, roughness = 0.62) => new THREE.MeshStandardMaterial({ color, roughness });

export function mesh(geo, mat, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}
export const box = (w, d, h, r = Math.min(w, d, h) * 0.12, seg = 3) => new RoundedBoxGeometry(w, d, h, seg, Math.max(0.001, r));
// A lathe from [radius, height] pairs, standing on z = 0.
export const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg).rotateX(Math.PI / 2);

// A lid over an answer: a small porcelain cap with a question mark on it. A tap lifts it, and another tap
// puts it back. Used wherever a number would otherwise do the child's thinking (Will's app audit, Dec 22).
export function lid(r, pick) {
  const g = new THREE.Group();
  const cap = mesh(lathe([[0, 0], [r, 0], [r, 0.05], [r * 0.94, 0.1], [0, 0.12]], 64), porcelain());
  const mark = decal('?', '#5d6067', r * 1.25, r * 1.25, { w: 128, h: 128, weight: 800, fill: 0.8 });
  mark.position.z = 0.125;
  g.add(cap, mark);
  if (pick) g.traverse((o) => (o.userData.pick = pick));
  return g;
}

// Loose pieces tipped into a round dish so that every one can be counted: n places within `radius` of the middle,
// never nearer than `size` (a piece's own width) to each other, with as much more room between them as the dish has.
export function scatter(n, radius, size, rand = Math.random) {
  const start = Array.from({ length: n }, () => {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * radius;
    return [Math.cos(a) * d, Math.sin(a) * d];
  });
  let at;
  for (const gap of [1.7, 1.5, 1.35, 1.2, 1.1, 1.04]) {
    const want = size * gap;
    at = start.map((p) => [...p]);
    for (let round = 0; round < 400; round++) {
      let crowded = false;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < i; j++) {
          let dx = at[i][0] - at[j][0], dy = at[i][1] - at[j][1], d = Math.hypot(dx, dy);
          if (d >= want) continue;
          if (d < 1e-6) (dx = 1), (dy = 0), (d = 1);
          crowded = true;
          const push = (want - Math.min(d, want)) / 2 + 0.002;
          at[i][0] += (dx / d) * push, at[i][1] += (dy / d) * push;
          at[j][0] -= (dx / d) * push, at[j][1] -= (dy / d) * push;
        }
      for (const p of at) {
        const d = Math.hypot(...p);
        if (d > radius) (p[0] *= radius / d), (p[1] *= radius / d);
      }
      if (!crowded) return at.map(([x, y]) => ({ x, y }));
    }
  }
  return at.map(([x, y]) => ({ x, y }));
}

// Printed text: one canvas per string, cached. Returns a texture with the text centred.
const texCache = new Map();
export function textTexture(text, color = '#1D1D1F', { w = 256, h = 128, weight = 800, bg = null, aniso = 4, fill = 0.72 } = {}) {
  const key = [text, color, w, h, weight, bg, fill].join('|');
  if (texCache.has(key)) return texCache.get(key);
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  }
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = h * fill;
  g.font = `${weight} ${size}px ${FONT}`;
  while (size > 8 && (g.measureText?.(text)?.width ?? 0) > w * 0.9) g.font = `${weight} ${(size *= 0.9)}px ${FONT}`;
  g.fillText(text, w / 2, h / 2 + h * 0.03);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  texCache.set(key, t);
  return t;
}
// A flat printed label lying on z = 0 (rotate it to stand). w × h in units.
export function decal(text, color, w, h, o = {}) {
  const px = Math.max(64, Math.min(512, Math.round((256 * w) / Math.max(w, h))));
  const tex = textTexture(String(text), color, { w: Math.round((px * w) / Math.max(w, h)) * 2, h: Math.round((px * h) / Math.max(w, h)) * 2, ...o });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  m.renderOrder = 3;
  return m;
}
// Swap a decal's text in place.
export function relabel(m, text, color, o = {}) {
  const { width, height } = m.geometry.parameters;
  const px = Math.max(64, Math.min(512, Math.round((256 * width) / Math.max(width, height))));
  m.material.map = textTexture(String(text), color, { w: Math.round((px * width) / Math.max(width, height)) * 2, h: Math.round((px * height) / Math.max(width, height)) * 2, ...o });
  m.material.needsUpdate = true;
}

// Pointer rays in the tool's own coordinates.
export function pointer(ctx) {
  const caster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const rect = () => ctx.canvas?.getBoundingClientRect?.() ?? { left: 0, top: 0, width: innerWidth, height: innerHeight };
  function ray(x, y) {
    ctx.group.updateMatrixWorld(true);
    const r = rect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2);
    ctx.localRay(caster, ndc);
    return caster.ray;
  }
  return {
    caster,
    ray,
    // The first object (or ancestor) hit that carries userData[key].
    pick(x, y, objects, key = 'pick') {
      ray(x, y);
      for (const h of ctx.hits(caster, objects, true)) {
        for (let o = h.object; o; o = o.parent) if (o.userData?.[key] !== undefined) return o;
      }
      return null;
    },
    // Where the ray meets the horizontal plane z = h (or any plane).
    onZ(x, y, h = 0) {
      return ray(x, y).intersectPlane(new THREE.Plane(new V3(0, 0, 1), -h), new V3());
    },
    onPlane(x, y, plane) {
      return ray(x, y).intersectPlane(plane, new V3());
    },
  };
}

// A held piece: pointerdown on something, drag past a few pixels, then let go.
// opts.grab(e) -> payload or null; opts.tap(payload, e); opts.start(payload, downEvent); opts.move(payload, e); opts.drop(payload, e, cancelled)
export function gestures(ctx, opts) {
  let held = null;
  const slop = opts.slop ?? 6;
  ctx.on('pointerdown', (e) => {
    if (held) return;
    const p = opts.grab(e);
    if (p == null) return;
    held = { p, id: e.pointerId, x: e.clientX, y: e.clientY, down: { clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId, pointerType: e.pointerType }, moved: false };
  });
  ctx.on('pointermove', (e) => {
    if (!held) {
      if (e.pointerType === 'mouse' && ctx.canvas && opts.hover) ctx.canvas.style.cursor = opts.hover(e) ? 'pointer' : '';
      return;
    }
    if (e.pointerId !== held.id) return;
    if (!held.moved) {
      if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < slop) return;
      // start sees where the pointer went down, so a held piece keeps its grip
      if (opts.start && opts.start(held.p, held.down) === false) return;
      held.moved = true;
    }
    opts.move?.(held.p, e);
    ctx.requestRender();
  });
  const end = (e, cancelled) => {
    if (!held || e.pointerId !== held.id) return;
    const h = held;
    held = null;
    if (!h.moved) {
      if (!cancelled) opts.tap?.(h.p, e);
    } else opts.drop?.(h.p, e, cancelled);
    ctx.requestRender();
  };
  ctx.on('pointerup', (e) => end(e, false));
  ctx.on('pointercancel', (e) => end(e, true));
  return { get held() { return held; }, cancel: () => (held = null) };
}

// Simple tweens: call t.add(obj, to, ms) then return t.tick(now) from the tool's tick.
export function tweens() {
  const list = [];
  return {
    add(obj, to, ms = 220, done) {
      for (let i = list.length - 1; i >= 0; i--) if (list[i].obj === obj) list.splice(i, 1);
      if (reduced() || ms <= 0) {
        obj.position.copy(to);
        done?.();
        return;
      }
      list.push({ obj, from: obj.position.clone(), to: to.clone(), t0: performance.now(), ms, done });
    },
    tick(now) {
      if (!list.length) return false;
      for (let i = list.length - 1; i >= 0; i--) {
        const a = list[i];
        const k = Math.min(1, (now - a.t0) / a.ms);
        const e = 1 - (1 - k) ** 3;
        a.obj.position.lerpVectors(a.from, a.to, e);
        if (k >= 1) {
          list.splice(i, 1);
          a.done?.();
        }
      }
      return true;
    },
    // let go of an object: someone else moves it now
    stop(obj) {
      for (let i = list.length - 1; i >= 0; i--) if (list[i].obj === obj) list.splice(i, 1);
    },
    get busy() {
      return list.length > 0;
    },
  };
}

// The usual record styling for a native tool: a frosted slate beside the tool.
export const RECORD_CSS = `.tools svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.record.kit { padding: 4px 14px; border-radius: 16px; background: #f9f9f8db; border: 1px solid #fff9; box-shadow: 0 2px 6px #463f3210, 0 10px 27px #463f320c; backdrop-filter: blur(16px); }
.record.kit .rec { display: flex; align-items: center; gap: 12px; font-weight: 800; font-size: clamp(18px, min(2.4vw, 4.2vh), 60px); color: #3a3d42; font-variant-numeric: tabular-nums; min-height: 1.3em; white-space: nowrap; }
.record.kit .rec .ok { color: #1e9c63; }
.read { display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.read svg { width: 20px; height: 20px; flex: none; }
.read b { font-weight: 800; font-size: 15px; min-width: 1.2em; text-align: left; }
.fr { display: inline-flex; flex-direction: column; align-items: center; font: 800 12px/1.12 Lexend, system-ui, sans-serif; vertical-align: middle; }
.fr i { font-style: normal; padding: 0 3px; }
.fr i + i { border-top: 1.6px solid currentColor; }
.tool .glyph { font-weight: 700; font-size: 18px; line-height: 1; font-family: Lexend, system-ui, sans-serif; }
.tool .glyph.small { font-size: 14px; }`;
export const EYE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 8s2.6-4.6 7-4.6S15 8 15 8s-2.6 4.6-7 4.6S1 8 1 8z"/><circle cx="8" cy="8" r="2.3"/></svg>';
export const CLEAR = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.6 6.2A5.6 5.6 0 1 1 2.4 9.6"/><path d="M2.2 2.6v3.8h3.8"/></svg>';
export const NEW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.4 6A5.6 5.6 0 1 0 13.6 9.6"/><path d="M13.8 2.4v3.8H10"/><path d="M8 5.6v4.8M5.6 8h4.8"/></svg>';
// The figure between two steppers: a small picture of what is being counted, then how many. The words go to
// a screen reader only (No Words, No Directions).
const pic = (body) => `<svg viewBox="0 0 16 16" aria-hidden="true">${body}</svg>`;
export const PIC = {
  colors: pic('<g stroke="none"><circle cx="5.4" cy="10" r="3.6" fill="#DC143C"/><circle cx="10.6" cy="10" r="3.6" fill="#4169E1"/><circle cx="8" cy="5.4" r="3.6" fill="#FFD700"/></g>'),
  bead: pic('<circle cx="8" cy="8" r="5.4"/><path d="M5.4 7A3 3 0 0 1 8 5"/>'),
  columns: pic('<path d="M1.6 14.2h12.8"/><path d="M3 14V8.6h2.4V14M6.8 14V4h2.4v10M10.6 14V6.8H13V14"/>'),
  step: pic('<rect x="3" y="5" width="10" height="6" rx="1.4"/>'),
  seat: pic('<circle cx="8" cy="8" r="5.4" stroke-dasharray="2.6 1.7"/>'),
  radius: pic('<circle cx="8" cy="8" r="6"/><path d="M8 8h6"/><circle cx="8" cy="8" r="0.7" fill="currentColor"/>'),
  wedge: pic('<circle cx="8" cy="8" r="6"/><path d="M8 8V2M8 8l5.2-3"/>'),
  line: pic('<path d="M1 10h14M2 7v6M8 8.4v3.2M14 7v6"/>'),
  hops: pic('<path d="M1 12h14M1.8 12a3.1 4.4 0 0 1 6.2 0 3.1 4.4 0 0 1 6.2 0"/>'),
  cut: pic('<path d="M1 10h14M2 6v8M14 6v8M6 8v4M10 8v4"/>'),
  wide: pic('<path d="M1.6 8h12.8M4.4 5.2 1.6 8l2.8 2.8M11.6 5.2 14.4 8l-2.8 2.8"/>'),
  deep: pic('<path d="M3 13 13 3M3 9v4h4M9 3h4v4"/>'),
  tall: pic('<path d="M8 1.6v12.8M5.2 4.4 8 1.6l2.8 2.8M5.2 11.6 8 14.4l2.8-2.8"/>'),
  parts: pic('<circle cx="8" cy="8" r="6"/><path d="M8 2v12M2 8h12"/>'),
};
export const frac = (n, d) => `<span class="fr"><i>${n}</i><i>${d}</i></span>`;
export function readout(el, picture, figure, label) {
  el.classList.add('read');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', label);
  el.innerHTML = `${picture}<b>${figure}</b>`;
}
export const glyph = (s, small = false) => `<span class="glyph${small ? ' small' : ''}" aria-hidden="true">${s}</span>`;
export const button = (id, label, inner, pressed) =>
  `<button class="tool" id="${id}"${pressed === undefined ? '' : ` aria-pressed="${pressed}"`} aria-label="${label}" title="${label}">${inner}</button>`;
