// Native Garden rebuild of apps/puzzle-cube/index.html. An Upper Garden floor tool: catalog row ['puzzle-cube', 'Puzzle Cube', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// A 3 by 3 by 3 puzzle cube, held just above a porcelain stand: graphite pieces with glossy enamel
// tiles, red opposite orange, white opposite yellow, green opposite blue. Drag a tile and the layer it
// sits in turns with your finger, whichever of its two layers lines up with the drag; let go and it
// settles on the nearest quarter turn, and a flick carries it on to the next. Drag the stand to turn the
// whole cube. Keys name turns the way cubers do, from where you are looking: F, B, U, D, L and R turn the
// front, back, top, bottom, left and right faces; M, E and S the middle layers; X, Y and Z or the arrows
// the whole cube; Shift turns the other way. Here a piece is 6 cm, so the cube is a jumbo classroom cube,
// about 18 cm on a side.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V3, buzz, porcelain, mesh, pointer, gestures, reduced, RECORD_CSS, CLEAR, button } from '../kit.js';

const FACES = [
  { axis: 0, sign: 1, color: 0xb71234 }, // red
  { axis: 0, sign: -1, color: 0xff5800 }, // orange
  { axis: 1, sign: 1, color: 0xf4f3ee }, // white
  { axis: 1, sign: -1, color: 0xffd500 }, // yellow
  { axis: 2, sign: 1, color: 0x009b48 }, // green
  { axis: 2, sign: -1, color: 0x0046ad }, // blue
];
const AX = [new V3(1, 0, 0), new V3(0, 1, 0), new V3(0, 0, 1)];
const QUARTER = Math.PI / 2;
export const PIECE = 0.6; // one piece, in Garden units
const STAND_H = 0.5,
  CENTRE_Z = STAND_H + 1.75;
const easeOut = (k) => 1 - Math.pow(1 - k, 3);

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const ARROW = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Turn the whole cube">
${button('spinL', 'Turn the whole cube left', ARROW('M10 3 5 8l5 5'))}
${button('spinR', 'Turn the whole cube right', ARROW('M6 3l5 5-5 5'))}
${button('spinU', 'Tip the whole cube up', ARROW('M3 10l5-5 5 5'))}
${button('spinD', 'Tip the whole cube down', ARROW('M3 6l5 5 5-5'))}
${button('mixBtn', 'Mix it up', ARROW('M2 5h3l6 6h3M2 11h3l6-6h3M12 3l2 2-2 2M12 9l2 2-2 2'))}
${button('solveBtn', 'Put it back solved', CLEAR)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let rand = Math.random;

  // ── THE STAND ──
  const stand = mesh(new THREE.CylinderGeometry(1.0, 1.15, STAND_H, 64).rotateX(Math.PI / 2), porcelain(), true);
  stand.position.z = STAND_H / 2;
  stand.userData.pick = { stand: true };
  group.add(stand);

  // ── THE CUBE ── built as in the original (y up), held over the stand
  const holder = new THREE.Group();
  holder.rotation.x = Math.PI / 2;
  holder.position.z = CENTRE_Z;
  holder.scale.setScalar(PIECE);
  group.add(holder);
  const cube = new THREE.Group();
  holder.add(cube);
  const pivot = new THREE.Group();
  cube.add(pivot);
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0x1b1b1e, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.5 });
  const bodyGeo = new RoundedBoxGeometry(0.96, 0.96, 0.96, 4, 0.1);
  function roundedSquare(size, r) {
    const s = size / 2,
      sh = new THREE.Shape();
    sh.moveTo(-s + r, -s);
    sh.lineTo(s - r, -s);
    sh.quadraticCurveTo(s, -s, s, -s + r);
    sh.lineTo(s, s - r);
    sh.quadraticCurveTo(s, s, s - r, s);
    sh.lineTo(-s + r, s);
    sh.quadraticCurveTo(-s, s, -s, s - r);
    sh.lineTo(-s, -s + r);
    sh.quadraticCurveTo(-s, -s, -s + r, -s);
    return sh;
  }
  const tileGeo = new THREE.ExtrudeGeometry(roundedSquare(0.8, 0.12), { depth: 0.004, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.014, bevelSegments: 3, curveSegments: 8 });
  const tileMats = FACES.map((f) => new THREE.MeshPhysicalMaterial({ color: f.color, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.18 }));
  const TILE_TURN = [
    [0, Math.PI / 2, 0],
    [0, -Math.PI / 2, 0],
    [-Math.PI / 2, 0, 0],
    [Math.PI / 2, 0, 0],
    [0, 0, 0],
    [0, Math.PI, 0],
  ];
  const cubies = [];
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) {
        if (!x && !y && !z) continue;
        const piece = new THREE.Group();
        piece.userData.pos = new V3(x, y, z);
        piece.userData.home = new V3(x, y, z);
        piece.position.set(x, y, z);
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.castShadow = true;
        piece.add(body);
        FACES.forEach((f, i) => {
          if ([x, y, z][f.axis] !== f.sign) return;
          const tile = new THREE.Mesh(tileGeo, tileMats[i]);
          tile.rotation.set(...TILE_TURN[i]);
          tile.position.setComponent(f.axis, f.sign * 0.49);
          tile.userData.face = i;
          piece.add(tile);
        });
        cube.add(piece);
        cubies.push(piece);
      }
  // a dark core fills the seams, so light never shows through between the layers
  cube.add(new THREE.Mesh(new THREE.SphereGeometry(1.38, 32, 16), bodyMat));
  const START_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.6, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(AX[0], 0.36));
  cube.quaternion.copy(START_Q);

  // ── LAYERS ──
  let turn = null;
  function startTurn(axis, layer) {
    pivot.quaternion.identity();
    pivot.updateMatrixWorld(true);
    turn = { axis, layer, members: cubies.filter((c) => Math.round(c.userData.pos.getComponent(axis)) === layer) };
    turn.members.forEach((c) => pivot.attach(c));
  }
  const setTurn = (angle) => (pivot.quaternion.setFromAxisAngle(AX[turn.axis], angle), requestRender());
  // the layer clicks home on a quarter turn: every piece lands exactly on the grid, square to the cube
  function endTurn(quarters) {
    setTurn(quarters * QUARTER);
    pivot.updateMatrixWorld(true);
    const m = new THREE.Matrix4();
    for (const c of turn.members) {
      cube.attach(c);
      c.position.round();
      c.userData.pos.copy(c.position);
      m.makeRotationFromQuaternion(c.quaternion);
      for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) m.elements[i] = Math.round(m.elements[i]);
      c.quaternion.setFromRotationMatrix(m);
    }
    pivot.quaternion.identity();
    const done = turn;
    turn = null;
    requestRender();
    return done;
  }

  // ── MOTION ── one at a time: a layer settling, a keyed turn, or the whole cube turning; keyed turns wait in line
  let anim = null;
  const queue = [];
  function play(a) {
    anim = { ...a, t0: performance.now() };
    if (reduced() || !a.dur) finishAnim();
  }
  function finishAnim() {
    if (!anim) return;
    const a = anim;
    anim = null;
    a.step(1);
    a.end && a.end();
  }
  function next() {
    while (!anim && queue.length) play(queue.shift()());
  }
  function flush() {
    finishAnim();
    while (queue.length) play(queue.shift()()), finishAnim();
  }
  const turnMotion = (axis, layer, quarters, said) => () => {
    startTurn(axis, layer);
    return { dur: 230, step: (k) => setTurn(quarters * QUARTER * easeOut(k)), end: () => (endTurn(quarters), buzz(5), said && (live.textContent = said)) };
  };
  const cubeMotion = (axis, angle, said) => () => {
    const q0 = cube.quaternion.clone(),
      q1 = new THREE.Quaternion().setFromAxisAngle(axis, angle).multiply(q0);
    return { dur: 300, step: (k) => (cube.quaternion.slerpQuaternions(q0, q1, easeOut(k)), requestRender()), end: () => said && (live.textContent = said) };
  };

  // ── THE VIEW ── where the camera is, in the holder's frame (the original's y-up frame)
  const ptr = pointer(ctx);
  const rect = () => ctx.canvas?.getBoundingClientRect?.() ?? { left: 0, top: 0, width: innerWidth, height: innerHeight };
  function viewBasis() {
    const cam = ctx.camera;
    cam.updateMatrixWorld();
    holder.updateMatrixWorld(true);
    const inv = new THREE.Quaternion();
    holder.getWorldQuaternion(inv).invert();
    const right = new V3().setFromMatrixColumn(cam.matrixWorld, 0).applyQuaternion(inv).normalize();
    const up = new V3().setFromMatrixColumn(cam.matrixWorld, 1).applyQuaternion(inv).normalize();
    const back = new V3().setFromMatrixColumn(cam.matrixWorld, 2).applyQuaternion(inv).normalize();
    return { right, up, back };
  }
  // where a point of the cube appears on the screen
  const toScreen = (v) => {
    cube.updateMatrixWorld(true);
    const p = v.clone().applyMatrix4(cube.matrixWorld).project(ctx.camera),
      r = rect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  };
  function viewFaces() {
    const { right, up, back } = viewBasis();
    const inv = cube.quaternion.clone().invert();
    const out = {};
    for (const [name, dir] of [
      ['F', back],
      ['U', up],
      ['R', right],
    ]) {
      const d = dir.clone().applyQuaternion(inv);
      let a = 0;
      for (let i = 1; i < 3; i++) if (Math.abs(d.getComponent(i)) > Math.abs(d.getComponent(a))) a = i;
      out[name] = { axis: a, sign: Math.sign(d.getComponent(a)) || 1 };
    }
    return out;
  }
  const LAYERS = {
    f: (v) => [v.F.axis, v.F.sign, v.F.sign, 'front face'],
    b: (v) => [v.F.axis, -v.F.sign, -v.F.sign, 'back face'],
    u: (v) => [v.U.axis, v.U.sign, v.U.sign, 'top face'],
    d: (v) => [v.U.axis, -v.U.sign, -v.U.sign, 'bottom face'],
    r: (v) => [v.R.axis, v.R.sign, v.R.sign, 'right face'],
    l: (v) => [v.R.axis, -v.R.sign, -v.R.sign, 'left face'],
    m: (v) => [v.R.axis, 0, -v.R.sign, 'middle column'],
    e: (v) => [v.U.axis, 0, -v.U.sign, 'middle row'],
    s: (v) => [v.F.axis, 0, v.F.sign, 'middle slice'],
  };
  const WAYS = ['', 'clockwise', 'halfway around', 'counterclockwise'];
  function describe(axis, layer, quarters) {
    const v = viewFaces();
    for (const key in LAYERS) {
      const [a, l, ref, name] = LAYERS[key](v);
      if (a === axis && l === layer) return `The ${name} turned ${WAYS[(((-ref * quarters) % 4) + 4) % 4]}.`;
    }
    return '';
  }
  function keyTurn(key, back) {
    queue.push(() => {
      const [axis, layer, ref, name] = LAYERS[key](viewFaces()),
        q = -ref * back;
      return turnMotion(axis, layer, q, `The ${name} turned ${back > 0 ? 'clockwise' : 'counterclockwise'}.`)();
    });
    next();
  }
  function wholeTurn(face, dir) {
    queue.push(() => {
      const f = viewFaces()[face];
      const axis = AX[f.axis].clone().multiplyScalar(f.sign).applyQuaternion(cube.quaternion);
      return cubeMotion(axis, -QUARTER * dir, 'The whole cube turned.')();
    });
    next();
  }

  // ── HANDS ── drag a tile to turn its layer; drag the stand to turn the whole cube
  function pickTile(x, y) {
    const o = ptr.pick(x, y, cubies, 'pos');
    if (!o) return null;
    // where the ray meets the cube, in the cube's own frame, and which face that is
    const hit = ctx.hits(ptr.caster, cubies, true)[0];
    if (!hit) return null;
    const local = cube.worldToLocal(hit.point.clone());
    let na = 0;
    for (let i = 1; i < 3; i++) if (Math.abs(local.getComponent(i)) > Math.abs(local.getComponent(na))) na = i;
    if (Math.abs(local.getComponent(na)) < 1.3) return null;
    return { p: local, na, pos: o.userData.pos.clone() };
  }
  function beginTwist(g, x, y) {
    const dx = x - g.sx,
      dy = y - g.sy,
      len = Math.hypot(dx, dy) || 1;
    let best = null;
    for (let b = 0; b < 3; b++) {
      if (b === g.hit.na) continue;
      const vel = AX[b].clone().cross(g.hit.p);
      const a = toScreen(g.hit.p),
        c = toScreen(g.hit.p.clone().addScaledVector(vel, 0.01));
      const sv = { x: (c.x - a.x) / 0.01, y: (c.y - a.y) / 0.01 },
        m = Math.hypot(sv.x, sv.y);
      if (m < 1e-3) continue;
      const align = Math.abs(sv.x * dx + sv.y * dy) / (m * len);
      if (!best || align > best.align) best = { b, sv, m2: m * m, align };
    }
    if (!best) return false;
    Object.assign(g, { axis: best.b, sv: best.sv, m2: best.m2, angle: 0, trail: [] });
    startTurn(best.b, Math.round(g.hit.pos.getComponent(best.b)));
    return true;
  }
  function twistTo(g, x, y) {
    g.angle = ((x - g.sx) * g.sv.x + (y - g.sy) * g.sv.y) / g.m2;
    setTurn(g.angle);
    const now = performance.now();
    g.trail.push({ t: now, a: g.angle });
    while (g.trail.length > 2 && now - g.trail[0].t > 90) g.trail.shift();
  }
  // let go and the layer settles on the nearest quarter turn; a flick carries it on to the next
  function release(g, cancelled) {
    let ahead = g.angle;
    if (!cancelled && g.trail.length > 1) {
      const a = g.trail[0],
        b = g.trail[g.trail.length - 1];
      if (b.t > a.t) ahead += ((b.a - a.a) / (b.t - a.t)) * 120;
    }
    const q = Math.round(ahead / QUARTER),
      from = g.angle;
    play({
      dur: 90 + 200 * Math.min(1.5, Math.abs(q * QUARTER - from) / QUARTER),
      step: (k) => setTurn(from + (q * QUARTER - from) * easeOut(k)),
      end: () => {
        const t = endTurn(q);
        if (((q % 4) + 4) % 4) buzz(5), (live.textContent = describe(t.axis, t.layer, q));
      },
    });
  }
  function spin(dx, dy) {
    const { right, up } = viewBasis();
    const k = 2.6 / 260;
    cube.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(up, dx * k));
    cube.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(right, dy * k));
    cube.quaternion.normalize();
    requestRender();
  }
  gestures(ctx, {
    slop: 6,
    grab: (e) => {
      const hit = pickTile(e.clientX, e.clientY);
      if (hit) return { hit, sx: e.clientX, sy: e.clientY };
      return ptr.pick(e.clientX, e.clientY, [stand, cube]) ? { spin: true, lx: e.clientX, ly: e.clientY } : null;
    },
    hover: (e) => !!ptr.pick(e.clientX, e.clientY, [stand, cube]),
    start: () => flush(),
    move: (g, e) => {
      if (g.hit && !g.spin) {
        // the direction is known once the finger has moved: it picks the layer
        if (!g.begun) {
          if (!beginTwist(g, e.clientX, e.clientY)) return void Object.assign(g, { spin: true, lx: e.clientX, ly: e.clientY });
          g.begun = true;
        }
        twistTo(g, e.clientX, e.clientY);
      } else {
        spin(e.clientX - g.lx, e.clientY - g.ly);
        g.lx = e.clientX;
        g.ly = e.clientY;
      }
    },
    drop: (g, e, cancelled) => {
      if (g.hit && !g.spin && turn) release(g, cancelled);
    },
  });
  const WHOLE = { x: 'R', y: 'U', z: 'F', arrowup: ['R', 1], arrowdown: ['R', -1], arrowleft: ['U', 1], arrowright: ['U', -1] };
  on('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key?.toLowerCase?.(),
      back = e.shiftKey ? -1 : 1;
    if (LAYERS[key]) e.preventDefault?.(), keyTurn(key, back);
    else if (WHOLE[key]) {
      e.preventDefault?.();
      const [face, dir] = Array.isArray(WHOLE[key]) ? WHOLE[key] : [WHOLE[key], back];
      wholeTurn(face, dir);
    }
  });
  $('spinL').onclick = () => wholeTurn('U', 1);
  $('spinR').onclick = () => wholeTurn('U', -1);
  $('spinU').onclick = () => wholeTurn('R', 1);
  $('spinD').onclick = () => wholeTurn('R', -1);
  // twenty quick turns of random layers
  $('mixBtn').onclick = () => {
    flush();
    for (let i = 0; i < 20; i++) {
      const axis = Math.floor(rand() * 3),
        layer = Math.floor(rand() * 3) - 1,
        q = rand() < 0.5 ? 1 : -1;
      queue.push(() => ({ ...turnMotion(axis, layer, q)(), dur: 90 }));
    }
    next();
    live.textContent = 'Mixed up.';
  };
  $('solveBtn').onclick = () => {
    flush();
    for (const c of cubies) c.position.copy(c.userData.home), c.userData.pos.copy(c.userData.home), c.quaternion.identity();
    cube.quaternion.copy(START_Q);
    requestRender();
    buzz(8);
    live.textContent = 'Solved.';
  };

  // a face is solved when every tile on it faces the same way and has the same colour
  function solved() {
    const seen = new Map();
    for (const c of cubies)
      for (const t of c.children) {
        if (t.userData.face === undefined) continue;
        const n = new V3(0, 0, 1).applyQuaternion(t.quaternion).applyQuaternion(c.quaternion).round();
        const k = n.toArray().join(',');
        if (!seen.has(k)) seen.set(k, t.userData.face);
        else if (seen.get(k) !== t.userData.face) return false;
      }
    return true;
  }
  return {
    bounds: () => new THREE.Box3(new V3(-1.8, -1.8, 0), new V3(1.8, 1.8, CENTRE_Z + 1.6)),
    focusElevation: 0.4,
    // the middle of the stand
    pivot: () => new V3(0, 0, 0),
    directTap: (x, y) => !!ptr.pick(x, y, [stand, cube]),
    tick: (now) => {
      if (!anim) return false;
      const k = Math.min(1, (now - anim.t0) / anim.dur);
      if (k >= 1) finishAnim(), next();
      else anim.step(k);
      return true;
    },
    save: () => ({ solved: solved(), turning: !!turn, queued: queue.length, q: cube.quaternion.toArray().map((v) => +v.toFixed(3)) }),
    useRandom: (fn) => (rand = fn),
    targets: () => {
      cube.updateMatrixWorld(true);
      const t = { stand: new V3(0, -1.05, STAND_H * 0.5) };
      // the middle tile of the face nearest the viewer, and its neighbours, where they are now
      for (const c of cubies)
        for (const tl of c.children) {
          if (tl.userData.face === undefined) continue;
          const w = tl.getWorldPosition(new V3());
          t[`tile${c.userData.pos.toArray().join('')}_${tl.userData.face}`.replace(/-/g, 'm')] = group.worldToLocal(w);
        }
      return t;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
