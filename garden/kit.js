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
    get busy() {
      return list.length > 0;
    },
  };
}

// The usual record styling for a native tool: a frosted slate beside the tool.
export const RECORD_CSS = `.tools svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.record.kit { padding: 4px 14px; border-radius: 16px; background: #f9f9f8db; border: 1px solid #fff9; box-shadow: 0 2px 6px #463f3210, 0 10px 27px #463f320c; backdrop-filter: blur(16px); }
.record.kit .rec { display: flex; align-items: center; gap: 12px; font-weight: 800; font-size: clamp(18px, 2.4vw, 28px); color: #3a3d42; font-variant-numeric: tabular-nums; min-height: 1.3em; white-space: nowrap; }
.record.kit .rec .ok { color: #1e9c63; }
.tool .glyph { font-weight: 700; font-size: 18px; line-height: 1; font-family: Lexend, system-ui, sans-serif; }
.tool .glyph.small { font-size: 14px; }`;
export const EYE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 8s2.6-4.6 7-4.6S15 8 15 8s-2.6 4.6-7 4.6S1 8 1 8z"/><circle cx="8" cy="8" r="2.3"/></svg>';
export const CLEAR = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.6 6.2A5.6 5.6 0 1 1 2.4 9.6"/><path d="M2.2 2.6v3.8h3.8"/></svg>';
export const NEW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.4 6A5.6 5.6 0 1 0 13.6 9.6"/><path d="M13.8 2.4v3.8H10"/><path d="M8 5.6v4.8M5.6 8h4.8"/></svg>';
export const glyph = (s, small = false) => `<span class="glyph${small ? ' small' : ''}" aria-hidden="true">${s}</span>`;
export const button = (id, label, inner, pressed) =>
  `<button class="tool" id="${id}"${pressed === undefined ? '' : ` aria-pressed="${pressed}"`} aria-label="${label}" title="${label}">${inner}</button>`;
