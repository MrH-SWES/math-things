// Native Garden rebuild of apps/line-up-the-ones/index.html. A floor tool:
// catalog row ['line-up-the-ones', 'Line Up the Ones', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up. One digit cell is one
// Garden unit, nine cells across, so column c spans x = c to c + 1, like the Number Line's cubes.
//
// The teaching move (4.NBT.4, 5.NBT.7): before you add or subtract in columns, line up the ones (and so
// the decimal points). Numbers lie in lanes on a tray as strips of digit tiles. The back lane is the
// reference number, fixed with its ones in the sixth column, and a brass rail runs down the tray just
// right of that column, where the decimal point goes. The other strips start out of line; slide each
// one left or right, a whole column at a time, until its ones tile sits against the rail; the rail lights
// beside every row that is right, and nothing keeps score in words. A strip never slides off the tray.
// Supports, as in the original's teacher panel: the rail, place colours, column guides, marked ones and a
// magnet that pulls a strip home when it is close. It opens with the rail alone, so a child has to find
// the ones by place and not by matching colours; the teacher adds the rest.
import * as THREE from 'three';
import { V3, buzz, refuse, phys, enamel, matte, mesh, box, decal, pointer, gestures, reduced, RECORD_CSS, button, glyph, FONT, NEW } from '../kit.js';

export const COLS = 9,
  ANCHOR = 5;
export const SETS = [
  ['47', '6', '193', '82', '5'],
  ['302', '7', '41', '9856', '68'],
  ['40', '6', '208', '71', '903'],
  ['8', '430', '27', '1164', '95'],
  ['705', '3', '62', '1840', '19'],
  ['90', '421', '5', '3008', '76'],
  ['617', '24', '9', '5080', '103'],
  ['2004', '51', '8', '730', '46'],
  ['84', '1007', '6', '239', '50'],
  ['900', '72', '4', '3165', '28'],
  ['63', '5', '407', '1208', '91'],
  ['1000', '36', '7', '245', '80'],
];
const WHOLE = ['#DC143C', '#4169E1', '#FFD700', '#4CBB17', '#FF7F00', '#6B3FA0'];
const FRAC = ['#64D2FF', '#FF9F0A', '#7B00FF'];
export const parts = (n) => {
  const [w, f = ''] = String(n).split('.');
  return { whole: w || '0', frac: f };
};
export const onesIndex = (n) => parts(n).whole.length - 1;
export const minSlot = (n) => onesIndex(n);
export const maxSlot = (n) => COLS - 1 - parts(n).frac.length;
export const clamp = (n, s) => Math.max(minSlot(n), Math.min(maxSlot(n), s));
// The original's starting places: the reference at the anchor, every other strip a little out of line.
export function startSlot(n, row, set) {
  if (row === 0) return ANCHOR;
  const offs = [-2, 1, 2, -1, 3, -3];
  let s = clamp(n, ANCHOR + offs[(set + row) % offs.length]);
  if (s === ANCHOR) {
    const alt = clamp(n, ANCHOR + (row % 2 ? 1 : -1));
    if (alt !== ANCHOR) s = alt;
  }
  return s;
}
// "23.4, 6.08; 41, 7.5" or one number a line: sets of 2–8 numbers, up to 6 digits before the point and 3 after.
export function parseSets(raw) {
  const lines = String(raw)
    .split(/[;\n]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (!lines.length) return { error: 'Type at least two numbers.' };
  let groups = lines.map((l) => l.split(/[\s,]+/).filter(Boolean));
  if (groups.every((g) => g.length === 1)) groups = [groups.map((g) => g[0])];
  if (groups.length > 30) return { error: 'Use 30 sets or fewer.' };
  for (const g of groups) {
    if (g.length < 2 || g.length > 8) return { error: 'Each set needs 2–8 numbers.' };
    for (let j = 0; j < g.length; j++) {
      let t = g[j];
      if (t[0] === '.') t = '0' + t;
      const b = t.split('.');
      const ok = b.length <= 2 && /^\d+$/.test(b[0]) && (b.length === 1 || /^\d*$/.test(b[1]));
      if (!ok || b[0].length > 6 || (b[1] ?? '').length > 3) return { error: 'Use numbers with up to 6 digits before the decimal and 3 after it.' };
      if (b[0].length - 1 > ANCHOR || (b[1] ?? '').length > COLS - 1 - ANCHOR) return { error: 'That number does not fit on the tray with its ones in line.' };
      g[j] = t.replace(/\.$/, '');
    }
  }
  return { sets: groups };
}

const LANE = 1.2;
const REST = 0.012, // a strip lying in its lane
  CARRY = 0.2, // and how far up it is carried, over the brass rail
  LIFT_MS = 90,
  CARRY_MS = 180;
const TILE = 0.9,
  TILE_H = 0.16;

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Numbers">
${button('nextBtn', 'New number set', NEW)}
</div>
<div class="tools" role="group" aria-label="Supports">
${button('s-rail', 'Anchor rail', glyph('|'), true)}
${button('s-colors', 'Place colours', '<svg viewBox="0 0 16 16" aria-hidden="true" style="stroke:none"><rect x="1" y="4" width="4.4" height="8" rx="1" fill="#4169E1"/><rect x="5.8" y="4" width="4.4" height="8" rx="1" fill="#DC143C"/><rect x="10.6" y="4" width="4.4" height="8" rx="1" fill="#64D2FF"/></svg>', false)}
${button('s-guides', 'Column guides', '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2v12M8 2v12M12 2v12" stroke-dasharray="1.6 1.6"/></svg>', false)}
${button('s-marks', 'Mark the ones', '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="3" width="10" height="10" rx="2"/><circle cx="8" cy="11" r="1.3" fill="currentColor"/></svg>', false)}
${button('s-magnet', 'Magnet', '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2v6a5 5 0 0 0 10 0V2M3 5h3M10 5h3"/></svg>', false)}
</div>
</div>
<div class="typer lu-typer"><input id="custom" autocomplete="off" placeholder="23.4, 6.08; 41, 7.5" aria-label="Your own numbers: a set per line or separated by semicolons, then Enter"></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.lu-typer input { font: 600 17px ${FONT}; width: 14em; padding: 8px 12px; border-radius: 14px; border: 1px solid #0001; background: #fffd; color: #1d1d1f; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');

  const state = { set: Math.floor(Math.random() * SETS.length), custom: null, ci: 0, s: { rail: true, colors: false, guides: false, marks: false, magnet: false } };
  let strips = [];

  // ── MATERIALS ──
  const trayMat = phys(0xf4f3f0, { roughness: 0.5, clearcoat: 0.4 });
  const laneMat = matte(0xe9e8e4, 0.7);
  const anchorLane = matte(0xe2e8f2, 0.7);
  const brass = phys(0xd2a43c, { metalness: 0.9, roughness: 0.3 });
  const lit = phys(0xffcf4d, { metalness: 0.2, roughness: 0.35, emissive: 0xffb300, emissiveIntensity: 0.95 });
  const guideMat = new THREE.MeshBasicMaterial({ color: 0x9a978f, transparent: true, opacity: 0.55 });
  const neutral = enamel(0xf7f6f2);
  const tileMats = new Map();
  const tileMat = (c) => tileMats.get(c) ?? tileMats.set(c, enamel(c)).get(c);
  const studMat = phys(0x2b2d31, { roughness: 0.4 });

  const trayG = new THREE.Group(),
    guides = new THREE.Group(),
    pieces = new THREE.Group();
  group.add(trayG, guides, pieces);
  const rail = new THREE.Group(); // one length of brass a lane, so each can light by itself
  group.add(rail);
  const nums = () => (state.custom ? state.custom[state.ci] : SETS[state.set]);
  const laneY = (row) => -row * LANE - LANE / 2;
  const depth = () => nums().length * LANE;

  function buildTray() {
    trayG.clear();
    guides.clear();
    const D = depth();
    const t = mesh(box(COLS + 0.5, D + 0.5, 0.1, 0.04), trayMat, false);
    t.position.set(COLS / 2, -D / 2, -0.05);
    trayG.add(t);
    nums().forEach((_, row) => {
      const l = mesh(box(COLS, LANE - 0.12, 0.01, 0.005), row === 0 ? anchorLane : laneMat, false);
      l.position.set(COLS / 2, laneY(row), 0.005);
      trayG.add(l);
    });
    for (let c = 0; c < COLS; c++) {
      const g = mesh(new THREE.BoxGeometry(0.02, D, 0.004), guideMat, false);
      g.position.set(c + 0.5, -D / 2, 0.012);
      guides.add(g);
    }
    rail.clear();
    rail.position.set(ANCHOR + 1, 0, 0.09);
    nums().forEach((_, row) => {
      const cap = (row === 0 ? 0.15 : 0) + (row === nums().length - 1 ? 0.15 : 0);
      const m = mesh(box(0.08, LANE + cap, 0.18, 0.03), brass);
      m.position.y = laneY(row) + (row === 0 ? 0.075 : 0) - (row === nums().length - 1 ? 0.075 : 0);
      rail.add(m);
    });
  }

  // ── STRIPS ── a row of enamel digit tiles; the ones tile carries a stud; a brass point before the tenths
  function stripModel(n, anchor) {
    const g = new THREE.Group();
    const p = parts(n);
    const digits = [...p.whole.split('').map((ch, i) => ({ ch, place: p.whole.length - 1 - i })), ...p.frac.split('').map((ch, i) => ({ ch, place: -(i + 1) }))];
    const tiles = [];
    digits.forEach((d, i) => {
      const color = d.place >= 0 ? WHOLE[d.place] ?? '#6B3FA0' : FRAC[-d.place - 1];
      const t = new THREE.Group();
      const body = mesh(box(TILE, TILE, TILE_H, 0.06), state.s.colors ? tileMat(color) : neutral);
      body.position.z = TILE_H / 2;
      const ink = !state.s.colors || ['#FFD700', '#64D2FF', '#FF9F0A'].includes(color) ? '#1d1d1f' : '#ffffff';
      const tx = decal(d.ch, ink, TILE * 0.8, TILE * 0.8, { weight: 800, fill: 0.82 });
      tx.position.z = TILE_H + 0.002;
      t.add(body, tx);
      if (d.place === 0 && state.s.marks) {
        const stud = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 20).rotateX(Math.PI / 2), studMat, false);
        stud.position.set(0, -TILE * 0.33, TILE_H + 0.015);
        t.add(stud);
      }
      t.position.set(i + 0.5, 0, 0);
      g.add(t);
      tiles.push(t);
    });
    if (p.frac) {
      const dot = mesh(new THREE.SphereGeometry(0.07, 20, 12), brass);
      dot.position.set(p.whole.length, -TILE * 0.36, TILE_H * 0.5);
      g.add(dot);
    }
    g.userData.len = digits.length;
    return g;
  }
  const leftFor = (n, slot) => slot - onesIndex(n);
  function render() {
    pieces.clear();
    buildTray();
    strips = nums().map((n, row) => {
      const s = { n, row, slot: startSlot(n, row, state.set), model: stripModel(n, row === 0) };
      s.model.userData.pick = { strip: s };
      s.model.position.set(leftFor(n, s.slot), laneY(row), REST);
      pieces.add(s.model);
      return s;
    });
    supports();
    ctx.syncBounds?.(bounds());
    changed(false);
  }
  function redress() {
    for (const s of strips) {
      const pos = s.model.position.clone();
      pieces.remove(s.model);
      s.model = stripModel(s.n, s.row === 0);
      s.model.userData.pick = { strip: s };
      s.model.position.copy(pos);
      pieces.add(s.model);
    }
  }
  function supports() {
    rail.visible = state.s.rail;
    guides.visible = state.s.guides;
    for (const k of Object.keys(state.s)) $('s-' + k).setAttribute('aria-pressed', String(state.s[k]));
    requestRender();
  }
  function move(s, slot, animate = true) {
    s.slot = clamp(s.n, slot);
    s.held = null;
    const x = leftFor(s.n, s.slot);
    if (animate && !reduced()) s.trip = { from: s.model.position.x, to: x, t0: performance.now(), wait: LIFT_MS * (1 - raised(s)) };
    else s.model.position.set(x, laneY(s.row), REST);
    if (s.slot === ANCHOR) buzz(12);
    changed();
  }
  // A strip is picked up, carried over the brass rail and set down; it never slides through the rail.
  const raised = (s) => (s.model.position.z - REST) / CARRY;
  const ease = (t) => ((t = Math.max(0, Math.min(1, t))), t * t * (3 - 2 * t));
  function stepStrips(now) {
    let busy = false;
    for (const s of strips) {
      const p = s.model.position;
      if (s.held) {
        const h = s.held,
          up = Math.min(1, h.up + (now - h.t0) / LIFT_MS);
        p.z = REST + CARRY * Math.max(h.up, ease(up));
        // up first, then after the hand
        if (up === 1) p.x = Math.abs(h.to - p.x) < 0.004 ? h.to : p.x + (h.to - p.x) * (1 - Math.exp((h.last - now) / 25));
        h.last = now;
        busy ||= up < 1 || p.x !== h.to;
      } else if (s.trip) {
        const { from, to, t0, wait } = s.trip,
          t = now - t0;
        if (wait > 0 && t < wait) p.z = REST + CARRY * Math.max(raised(s), ease(1 - (wait - t) / LIFT_MS));
        else {
          const go = (t - wait) / CARRY_MS;
          p.x = from + (to - from) * ease(go);
          p.z = REST + CARRY * (1 - ease((t - wait - CARRY_MS) / LIFT_MS));
          if (t >= wait + CARRY_MS + LIFT_MS) {
            p.set(to, laneY(s.row), REST);
            s.trip = null;
          }
        }
        busy = true;
      }
    }
    return busy;
  }
  const lined = () => strips.filter((s) => s.slot === ANCHOR).length;
  function changed(speak = true) {
    const k = lined(),
      n = strips.length;
    strips.forEach((s, row) => {
      const on = s.slot === ANCHOR,
        m = rail.children[row];
      m.material = on ? lit : brass;
      m.scale.x = on ? 1.6 : 1;
    });
    requestRender();
    if (speak) {
      clearTimeout(changed.t);
      changed.t = setTimeout(() => (live.textContent = k === n ? 'Every ones digit is lined up.' : `${k} of ${n} lined up.`), 300);
    }
  }

  // ── BUTTONS ──
  $('nextBtn').onclick = () => {
    if (state.custom) state.ci = (state.ci + 1) % state.custom.length;
    else {
      let n = state.set;
      while (n === state.set) n = Math.floor(Math.random() * SETS.length);
      state.set = n;
    }
    render();
    buzz(6);
  };
  for (const k of Object.keys(state.s))
    $('s-' + k).onclick = () => {
      state.s[k] = !state.s[k];
      if (k === 'colors' || k === 'marks') redress();
      supports();
    };
  const custom = $('custom');
  custom.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const r = parseSets(custom.value);
    if (r.error) {
      if (!String(custom.value).trim()) {
        state.custom = null;
        render();
        live.textContent = 'Random number sets.';
        return;
      }
      live.textContent = r.error;
      return refuse(ctx, custom);
    }
    state.custom = r.sets;
    state.ci = 0;
    render();
    live.textContent = r.sets.length === 1 ? 'Your set is on the tray.' : `Loaded ${r.sets.length} sets. New set steps through them.`;
  });

  // ── POINTER ── drag a strip along its lane; it lands on a whole column
  const ptr = pointer(ctx);
  let focus = 1;
  const grabAt = (x, y) => ptr.pick(x, y, strips.filter((s) => s.row > 0).map((s) => s.model));
  gestures(ctx, {
    grab: (e) => grabAt(e.clientX, e.clientY)?.userData.pick ?? null,
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: (g, e) => {
      const p = ptr.onZ(e.clientX, e.clientY, TILE_H);
      g.x0 = p ? p.x : 0;
      const s = g.strip,
        now = performance.now();
      g.left0 = s.model.position.x;
      s.trip = null;
      s.held = { to: g.left0, up: raised(s), t0: now, last: now };
      focus = s.row;
    },
    move: (g, e) => {
      const p = ptr.onZ(e.clientX, e.clientY, TILE_H);
      if (!p) return;
      const s = g.strip;
      const lo = leftFor(s.n, minSlot(s.n)),
        hi = leftFor(s.n, maxSlot(s.n));
      s.held.to = Math.max(lo, Math.min(hi, g.left0 + p.x - g.x0));
      if (reduced()) s.model.position.set(s.held.to, laneY(s.row), REST + CARRY);
    },
    drop: (g, e, cancelled) => {
      const s = g.strip;
      if (cancelled) return move(s, s.slot);
      const raw = s.held.to + onesIndex(s.n);
      let t = clamp(s.n, Math.round(raw));
      if (state.s.magnet && Math.abs(raw - ANCHOR) < 0.42) t = ANCHOR;
      move(s, t);
    },
    // a tap nudges a strip one column toward the rail
    tap: (g) => {
      const s = g.strip;
      focus = s.row;
      if (s.slot !== ANCHOR) move(s, s.slot + Math.sign(ANCHOR - s.slot));
    },
  });
  // ↑ ↓ choose a strip, ← → slide it a column, N a new set.
  on('keydown', (e) => {
    if (e.target?.tagName === 'INPUT') return;
    const s = strips[focus];
    if (e.key === 'ArrowUp') focus = Math.max(1, focus - 1);
    else if (e.key === 'ArrowDown') focus = Math.min(strips.length - 1, focus + 1);
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && s) move(s, s.slot + (e.key === 'ArrowLeft' ? -1 : 1));
    else if (e.key === 'n' || e.key === 'N') $('nextBtn').click();
    else return;
    if (strips[focus]) live.textContent = strips[focus].n + (strips[focus].slot === ANCHOR ? ', lined up.' : '.');
    e.preventDefault();
  });

  function bounds() {
    return new THREE.Box3(new V3(-0.25, -depth() - 0.25, -0.1), new V3(COLS + 0.25, 0.25, 0.4));
  }
  render();

  return {
    bounds,
    focusElevation: 1.0,
    zero: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    save: () => ({ numbers: strips.map((s) => s.n), slots: strips.map((s) => s.slot), lined: lined(), lit: rail.children.map((m) => m.material === lit), supports: { ...state.s }, custom: !!state.custom }),
    targets: () => {
      const t = {};
      for (const s of strips) {
        const p = s.model.position;
        t['s' + s.row] = new V3(p.x + onesIndex(s.n) + 0.5, p.y, TILE_H + REST);
      }
      for (let c = 0; c < COLS; c++) for (const s of strips) t[`c${c}r${s.row}`] = new V3(c + 0.5, laneY(s.row), TILE_H + REST);
      return t;
    },
    tick: stepStrips,
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
