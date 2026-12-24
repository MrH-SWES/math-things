// Native Garden rebuild of apps/rounding-blocks/index.html. A floor tool:
// catalog row ['rounding-blocks', 'Rounding Blocks', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up. One unit cube is one
// Garden unit (10 cm): every block is the Garden's own Place Value Block at its true size
// (place-value-geometry.js), so a hundred flat stands a metre tall on its edge.
//
// The teaching move (3.NBT.1, 4.NBT.3): rounding is "is it more than half of the next place up?" The
// number waits on the mat as base-ten blocks, highest place on the left. Choose the place to round to
// and the frame beside the mat is that place, empty: a glass rod, flat, cube, big rod or big flat, cut
// into its ten sections, its broad face toward the child, with a bold band at the halfway point. Move the smaller blocks into it (the
// blocks at or above the rounding place stay put and shake their heads). Larger blocks pack first and
// each fills exactly its own share, so the frame shows how much of the next place the leftover makes,
// and whether it passes halfway. The halfway line never says which way the number goes: the student
// decides. Tap a block to move it in or out, or drag it.
import * as THREE from 'three';
import { tier } from '../place-value-geometry.js';
import { V3, buzz, refuse, reduced, phys, enamel, matte, mesh, box, decal, relabel, pointer, gestures, tweens, RECORD_CSS, EYE, CLEAR, button, glyph } from '../kit.js';

export const MAX = 999999;
const WORDS = ['one', 'ten', 'hundred', 'thousand', 'ten thousand', 'hundred thousand'];
const AXIS = { cube: 'x', stick: 'y', flat: 'z' }; // the axis a tier's ten smaller pieces line up along
export const digit = (n, k) => Math.floor(n / 10 ** k) % 10;
export const highestOf = (n) => Math.max(1, String(n).length - 1);
export const roundTo = (n, k) => {
  const p = 10 ** k,
    low = Math.floor(n / p) * p;
  return n - low >= p / 2 ? low + p : low;
};
// A rod or flat frame turns a quarter so its ten sections face the viewer; a cube's already do.
export const turns = (R) => AXIS[tier(R).shape] !== 'x';
// Where a block of place p starts inside a frame of place R when the frame already holds `cursor` ones:
// the frame is ten of the place below it along its seam axis, each of those ten of the next, and so on.
export function slotIn(R, p, cursor) {
  const at = { x: 0, y: 0, z: 0 };
  for (let q = R - 1; q >= p; q--) {
    const parent = tier(q + 1);
    at[AXIS[parent.shape]] += digit(cursor, q) * tier(q).dims[AXIS[parent.shape]];
  }
  return at;
}

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Round to the nearest">
${[1, 2, 3, 4, 5].map((k) => button('to' + k, 'Round to the nearest ' + WORDS[k], glyph((10 ** k).toLocaleString('en-US'), k > 2), k === 2)).join('\n')}
</div>
<div class="tools" role="group" aria-label="Blocks">
${button('recordBtn', 'Show how much is in the frame', EYE, false)}
${button('resetBtn', 'Put every block back on the mat', CLEAR)}
</div>
</div>
<div class="typer rb-typer"><input id="num" inputmode="numeric" autocomplete="off" value="245" aria-label="The number, 0 to 999,999"></div>
<div class="record kit off" id="record"><div class="rec" id="rec"></div></div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS + `.rb-typer input { font: 800 22px Lexend, system-ui, sans-serif; width: 6.5em; padding: 8px 12px; border-radius: 14px; border: 1px solid #0001; background: #fffd; text-align: center; color: #1d1d1f; font-variant-numeric: tabular-nums; }`,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');

  // ── STATE ──
  const state = { n: 245, chosen: 2, record: false };
  let R = 2; // the place the frame is
  let blocks = []; // { id, p, inFrame, seq, model, home }
  let seq = 0;

  // ── MATERIALS ──
  const mats = new Map();
  const matOf = (p) => mats.get(p) ?? mats.set(p, enamel(tier(p).color)).get(p);
  const seamMat = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transmission: 0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  const edgeMat = phys(0x8d897f, { roughness: 0.5, clearcoat: 0.3 });
  const halfMat = matte(0x1d1d1f);
  const matMat = phys(0xf2f1ee, { roughness: 0.6, clearcoat: 0.2 });

  // ── A BLOCK ── a box of tier p's size, with its ten pieces of the next place down scored on it
  const blockGeo = new Map();
  function blockModel(p) {
    const { dims, shape } = tier(p);
    const g = new THREE.Group();
    const inset = 0.04 * Math.max(1, dims.x / 1);
    if (!blockGeo.has(p)) {
      const e = Math.min(dims.x, dims.y, dims.z);
      blockGeo.set(p, box(dims.x - 0.02 * e, dims.y - 0.02 * e, dims.z - 0.02 * e, 0.06 * e, 2));
    }
    const body = mesh(blockGeo.get(p), matOf(p));
    body.position.set(dims.x / 2, dims.y / 2, dims.z / 2);
    g.add(body);
    if (p > 0) {
      // scores where the ten smaller pieces meet, on every face that shows them
      const a = AXIS[shape];
      const pts = [];
      const o = 0.002 * dims.x;
      for (let i = 1; i < 10; i++) {
        const t = (i / 10) * dims[a];
        const ring = [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
          [0, 0],
        ];
        const other = ['x', 'y', 'z'].filter((k) => k !== a);
        for (let j = 0; j < 4; j++) {
          const P = (q) => {
            const v = { [a]: t };
            v[other[0]] = ring[q][0] ? dims[other[0]] + o : -o;
            v[other[1]] = ring[q][1] ? dims[other[1]] + o : -o;
            return new V3(v.x, v.y, v.z);
          };
          pts.push(P(j), P(j + 1));
        }
      }
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), seamMat));
    }
    void inset;
    return g;
  }

  // ── THE MAT AND THE FRAME ──
  const matGroup = new THREE.Group();
  const frameGroup = new THREE.Group();
  const pieces = new THREE.Group();
  group.add(matGroup, frameGroup, pieces);
  const anim = tweens();
  let frameAt = new V3(); // the frame's min corner on the mat, whichever way it is turned
  const QUARTER = -Math.PI / 2;
  // the frame's own axes (x across a section, y along it, z up) onto the mat, and its size there
  const onMat = (at) => (turns(R) ? new V3(frameAt.x + at.y, frameAt.y + tier(R).dims.x - at.x, at.z) : new V3(frameAt.x + at.x, frameAt.y + at.y, at.z));
  const labelSize = () => Math.max(...Object.values(tier(R).dims)) * 0.17; // the frame's name on the mat
  const span = () => {
    const d = tier(R).dims;
    return turns(R) ? new V3(d.y, d.x, d.z) : new V3(d.x, d.y, d.z);
  };
  let bb = new THREE.Box3(new V3(-1, -1, 0), new V3(1, 1, 1));
  let caption = null;

  // Columns from the highest place, left to right, as the number is written; the frame comes after the ones. Each smaller place's column
  // sits just in front of the bigger one, a step toward the viewer, so a standing flat never hides the
  // rods and ones from the room's raised front-left view.
  function homes() {
    let x = 0,
      y = 0;
    const out = new Map();
    out.colEnd = {};
    out.colY = {};
    for (let p = highestOf(state.n); p >= 0; p--) {
      const { dims } = tier(p);
      const gap = Math.max(0.12, dims.x * 0.12);
      if (p < highestOf(state.n)) y -= dims.y + Math.max(0.5, dims.y * 0.1);
      out.colY[p] = y;
      const list = blocks.filter((b) => b.p === p);
      list.forEach((b, i) => out.set(b, new V3(x + i * (dims.x + gap), y, 0)));
      x += Math.max(1, list.length) * (dims.x + gap) + Math.max(0.6, gap * 2);
      out.colEnd[p] = x;
    }
    out.width = x;
    out.front = y;
    return out;
  }

  function rebuild() {
    R = Math.min(state.chosen, highestOf(state.n));
    for (const b of blocks) pieces.remove(b.model);
    trips.clear();
    blocks = [];
    for (let p = highestOf(state.n); p >= 0; p--)
      for (let i = 0; i < digit(state.n, p); i++) {
        const b = { id: ++seq, p, inFrame: false, seq: 0, model: blockModel(p) };
        b.model.userData.pick = { block: b };
        pieces.add(b.model);
        blocks.push(b);
      }
    const H = homes();
    const deep = tier(highestOf(state.n)).dims.y;
    // the frame stands at the right-hand end of the mat, past the ones, where nothing taller hides it
    // Its face is level with the front of the blocks that go into it.
    const F = span();
    frameAt = new V3(H.width + Math.max(0.6, tier(R).dims.x * 0.3), turns(R) ? H.colY[R - 1] : Math.min(0, deep - F.y), 0);
    drawFrame();
    // the mat under the blocks
    matGroup.clear();
    const w = frameAt.x + F.x + 0.9;
    const d = Math.max(deep, frameAt.y + F.y) + 0.6;
    const front = Math.min(H.front - 0.6, frameAt.y - labelSize() * 1.15);
    const m = mesh(box(w, d - front, 0.04, 0.02), matMat, false);
    m.position.set(w / 2 - 0.3, (d + front) / 2, -0.021);
    matGroup.add(m);
    bb = new THREE.Box3(new V3(-0.3, front, -0.05), new V3(w - 0.3, d, Math.max(F.z, ...blocks.map((b) => tier(b.p).dims.z)) + 0.4));
    for (const b of blocks) b.model.position.copy(H.get(b));
    state.H = H;
    ctx.syncBounds?.(bb);
    ['to1', 'to2', 'to3', 'to4', 'to5'].forEach((id, i) => {
      const k = i + 1;
      $(id).disabled = k > highestOf(state.n);
      $(id).setAttribute('aria-pressed', String(k === R));
    });
    changed(false);
  }

  function drawFrame() {
    frameGroup.clear();
    const { dims, shape } = tier(R);
    const a = AXIS[shape];
    frameGroup.position.copy(frameAt);
    const inner = new THREE.Group(); // in the frame's own axes
    if (turns(R)) {
      inner.rotation.z = QUARTER;
      inner.position.y = dims.x;
    }
    frameGroup.add(inner);
    const big = Math.max(dims.x, dims.y, dims.z);
    const shell = new THREE.Mesh(new THREE.BoxGeometry(dims.x, dims.y, dims.z), glass);
    shell.position.set(dims.x / 2, dims.y / 2, dims.z / 2);
    shell.renderOrder = 5;
    shell.userData.pick = { frame: true };
    inner.add(shell);
    const bar = (from, to, thick, mat) => {
      const d = to.clone().sub(from);
      const m = mesh(box(Math.abs(d.x) + thick, Math.abs(d.y) + thick, Math.abs(d.z) + thick, thick * 0.3, 1), mat, false);
      m.position.copy(from).add(to).multiplyScalar(0.5);
      inner.add(m);
    };
    const thin = big * 0.012;
    for (const k of ['x', 'y', 'z']) {
      const [u, v] = ['x', 'y', 'z'].filter((q) => q !== k);
      for (const iu of [0, 1])
        for (const iv of [0, 1]) {
          const from = new V3();
          from[u] = iu * dims[u];
          from[v] = iv * dims[v];
          const to = from.clone();
          to[k] = dims[k];
          bar(from, to, thin, edgeMat);
        }
    }
    // the ten sections of the next place down, scored on the glass
    const pts = [];
    const other = ['x', 'y', 'z'].filter((k) => k !== a);
    for (let i = 1; i < 10; i++) {
      if (i === 5) continue;
      const t = (i / 10) * dims[a];
      const c = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
        [0, 0],
      ];
      for (let j = 0; j < 4; j++)
        for (const q of [j, j + 1]) {
          const v = { [a]: t };
          v[other[0]] = c[q][0] * dims[other[0]];
          v[other[1]] = c[q][1] * dims[other[1]];
          pts.push(new V3(v.x, v.y, v.z));
        }
    }
    inner.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x918d84, transparent: true, opacity: 0.6 })));
    // the permanent halfway line: a bold band all the way round, standing a little proud of the glass
    const bold = big * 0.028;
    const c = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ];
    const corner = (j) => {
      const v = new V3();
      v[a] = dims[a] / 2;
      for (const n of [0, 1]) v[other[n]] = c[j][n] ? dims[other[n]] + bold / 2 : -bold / 2;
      return v;
    };
    for (let j = 0; j < 4; j++) bar(corner(j), corner(j + 1), bold, halfMat);
    // what the frame is: its value, printed on the mat in front of it
    const size = labelSize();
    caption = decal((10 ** R).toLocaleString('en-US'), '#6b6559', size * 2.4, size * 0.7, { weight: 800 });
    caption.position.set(span().x / 2, -size * 0.6, 0.003);
    frameGroup.add(caption);
  }

  // Inside the frame larger blocks pack first, so a block never straddles a section.
  function packFrame() {
    const inside = blocks.filter((b) => b.inFrame).sort((a, b) => b.p - a.p || a.seq - b.seq);
    let cursor = 0;
    return inside.map((b) => {
      const at = slotIn(R, b.p, cursor);
      cursor += 10 ** b.p;
      return [b, onMat(at)];
    });
  }
  const held = () => blocks.filter((b) => b.inFrame).reduce((s, b) => s + 10 ** b.p, 0);
  function settle(animate = true) {
    const packed = new Map(packFrame());
    for (const b of blocks) {
      const to = packed.get(b) ?? state.H.get(b);
      const turn = packed.has(b) && turns(R) ? QUARTER : 0;
      if (animate && b.lifted && !reduced()) trips.set(b, trip(b, to, turn));
      else if (animate && !trips.has(b)) anim.add(b.model, to, 260);
      else if (trips.has(b)) trips.set(b, { ...trips.get(b), to: middle(b, to, turn), turnTo: turn });
      if (!trips.has(b)) b.model.rotation.z = turn;
      if (!animate) b.model.position.copy(to);
      b.lifted = false;
    }
    requestRender();
  }

  // A block on its way in or out is picked up over the ones beside it, turns in the air about its own middle,
  // and is set down.
  const trips = new Map();
  const UP = new V3(0, 0, 1);
  const half = (b) => new V3(tier(b.p).dims.x / 2, tier(b.p).dims.y / 2, 0);
  const middle = (b, corner, turn) => corner.clone().add(half(b).applyAxisAngle(UP, turn));
  function trip(b, to, turn) {
    const m = b.model,
      from = middle(b, m.position, m.rotation.z),
      beside = b.dragged && b.inFrame ? 0 : tier(b.p).dims.z; // a dragged block is already over the frame
    b.dragged = false;
    anim.stop(m);
    return { from, to: middle(b, to, turn), turnFrom: m.rotation.z, turnTo: turn, over: Math.max(from.z, to.z, beside) + 0.3, t0: performance.now(), ms: 520 };
  }
  const ease = (t) => ((t = Math.max(0, Math.min(1, t))), t * t * (3 - 2 * t));
  function stepTrips(now) {
    for (const [b, a] of trips) {
      const t = (now - a.t0) / a.ms,
        go = ease((t - 0.25) / 0.5),
        m = b.model;
      const at = a.from.clone().lerp(a.to, go);
      at.z = t < 0.5 ? a.from.z + (a.over - a.from.z) * ease(t / 0.3) : a.over + (a.to.z - a.over) * ease((t - 0.7) / 0.3);
      m.rotation.z = a.turnFrom + (a.turnTo - a.turnFrom) * go;
      m.position.copy(at.sub(half(b).applyAxisAngle(UP, m.rotation.z)));
      if (t >= 1) trips.delete(b);
    }
    return trips.size > 0;
  }

  function moveIn(b) {
    if (b.p >= R) return shake(b);
    b.inFrame = b.lifted = true;
    b.seq = ++seq;
    buzz(6);
    say(`One ${tier(b.p).name.toLowerCase().replace(/s$/, '')} block into the frame.`);
  }
  function moveOut(b) {
    b.inFrame = false;
    b.lifted = true;
    buzz(4);
    say('Back on the mat.');
  }
  function shake(b) {
    refuse(ctx, b.model);
    say('That block stays: it is already a ' + WORDS[b.p] + ' or more.');
    requestRender();
  }
  function say(t) {
    clearTimeout(say.t);
    say.t = setTimeout(() => (live.textContent = t), 120);
  }

  function changed(speak = true) {
    const n = held(),
      full = 10 ** R;
    $('rec').innerHTML = `<span>${n.toLocaleString('en-US')}</span><span style="font-weight:600;color:#86868b">of</span><span>${full.toLocaleString('en-US')}</span><span style="font-weight:600;color:#86868b">· half is ${(full / 2).toLocaleString('en-US')}</span>`;
    $('record').classList.toggle('off', !state.record);
    $('recordBtn').setAttribute('aria-pressed', String(state.record));
    requestRender();
    if (speak) say(`${n.toLocaleString('en-US')} of ${full.toLocaleString('en-US')} in the frame.`);
  }

  // ── BUTTONS ──
  [1, 2, 3, 4, 5].forEach(
    (k) =>
      ($('to' + k).onclick = () => {
        if (k > highestOf(state.n)) return;
        state.chosen = k;
        rebuild();
        buzz(6);
        live.textContent = `Round to the nearest ${WORDS[R]}. Every block is on the mat.`;
      }),
  );
  $('recordBtn').onclick = () => ((state.record = !state.record), changed(false));
  $('resetBtn').onclick = () => {
    for (const b of blocks) (b.lifted = b.inFrame), (b.inFrame = false);
    settle();
    buzz(8);
    changed(false);
    live.textContent = 'Every block is back on the mat.';
  };
  const num = $('num');
  const read = (s) => {
    const v = parseFloat(String(s).replace(/[,\s]/g, ''));
    return Number.isFinite(v) ? Math.min(MAX, Math.floor(Math.abs(v))) : null;
  };
  const submit = () => {
    const v = read(num.value);
    num.value = (v ?? state.n).toLocaleString('en-US');
    if (v === null || v === state.n) return;
    state.n = v;
    rebuild();
    live.textContent = `${v.toLocaleString('en-US')}, rounding to the nearest ${WORDS[R]}.`;
  };
  num.addEventListener('change', submit);
  num.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit(), num.blur?.();
  });

  // ── POINTER ── tap a block to move it in or out; drag it there
  const ptr = pointer(ctx);
  const grabAt = (x, y) => ptr.pick(x, y, blocks.map((b) => b.model));
  const overFrame = (x, y) => {
    const box3 = new THREE.Box3(frameAt.clone().addScalar(-0.3), frameAt.clone().add(span()).addScalar(0.3));
    const r = ptr.ray(x, y);
    return r.intersectsBox(box3);
  };
  gestures(ctx, {
    grab: (e) => grabAt(e.clientX, e.clientY)?.userData.pick ?? null,
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    tap: (g) => {
      if (g.block.inFrame) moveOut(g.block);
      else moveIn(g.block);
      settle();
      changed(false);
    },
    start: (g, e) => {
      if (!g.block.inFrame && g.block.p >= R) return shake(g.block), false;
      trips.delete(g.block);
      anim.stop(g.block.model);
      g.z = Math.min(1.5, tier(g.block.p).dims.z) + 0.2;
      const p = ptr.onZ(e.clientX, e.clientY, g.z);
      g.off = p ? g.block.model.position.clone().sub(p).setZ(0) : new V3();
    },
    move: (g, e) => {
      const p = ptr.onZ(e.clientX, e.clientY, g.z);
      if (p) g.block.model.position.set(p.x + g.off.x, p.y + g.off.y, g.z);
    },
    drop: (g, e, cancelled) => {
      const into = !cancelled && overFrame(e.clientX, e.clientY);
      if (into && !g.block.inFrame) moveIn(g.block);
      else if (!into && g.block.inFrame && !cancelled) moveOut(g.block);
      g.block.lifted = g.block.dragged = true;
      settle();
      changed(false);
    },
  });
  // Enter moves the next smaller block in; Backspace takes the last one out.
  on('keydown', (e) => {
    if (e.target?.tagName === 'INPUT') return;
    if (e.key === 'Enter' || e.key === ' ') {
      const b = blocks.filter((b) => !b.inFrame && b.p < R).sort((a, c) => c.p - a.p)[0];
      if (!b) return;
      moveIn(b);
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      const b = blocks.filter((b) => b.inFrame).sort((a, c) => c.seq - a.seq)[0];
      if (!b) return;
      moveOut(b);
    } else return;
    e.preventDefault();
    settle();
    changed(false);
  });

  function tick(now) {
    const flying = stepTrips(now);
    return anim.tick(now) || flying;
  }

  rebuild();

  return {
    bounds: () => bb,
    focusElevation: 0.6,
    // the mat starts at the highest place's first block, on x = 0
    zero: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    save: () => ({
      n: state.n,
      round: 10 ** R,
      inFrame: held(),
      mat: blocks.filter((b) => !b.inFrame).map((b) => 10 ** b.p),
      frame: blocks.filter((b) => b.inFrame).map((b) => 10 ** b.p),
      half: held() >= 10 ** R / 2,
      rounded: roundTo(state.n, R),
      record: state.record,
    }),
    targets: () => {
      const t = {};
      const seen = {};
      for (const b of blocks) {
        const d = tier(b.p).dims;
        const k = (b.inFrame ? 'f' : 'm') + 10 ** b.p;
        seen[k] = (seen[k] ?? -1) + 1;
        t[k + '_' + seen[k]] = b.model.position.clone().add(new V3(d.x / 2, d.y / 2, d.z).applyAxisAngle(new V3(0, 0, 1), b.model.rotation.z));
      }
      t.frame = frameAt.clone().add(span().multiplyScalar(0.5));
      return t;
    },
    tick,
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
