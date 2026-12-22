// Native Garden rebuild of apps/crossing-lines/index.html. An Upper Garden floor tool: catalog row ['crossing-lines', 'Crossing Lines', 0].
// Coordinates are local to ctx.group: x across, y away from the viewer, z up.
//
// The teaching move (7.G.5, 8.G.5): two lines through a point make four angles in two sizes, and the
// sizes add to 180°: vertical angles are equal, neighbouring angles are supplementary. Cut two parallel
// lines with a third and both crossings make the same two sizes: corresponding and alternate angles are
// equal. Equal angles share a colour, red or blue. Two steel rods lie on a round porcelain board; a
// crimson knob at the end of each turns it about the middle, in whole degrees, and the rods never lie
// on top of each other. The parallels button swaps one rod for a pair of parallel rods. The eye writes
// each angle's size.
import * as THREE from 'three';
import { V3, buzz, phys, porcelain, steel, mesh, box, decal, relabel, pointer, gestures, RECORD_CSS, EYE, CLEAR, button } from '../kit.js';

export const RL = 4; // half a rod's length: 40 cm
const GAP = 2.4,
  BOARD_R = 5.4,
  ROD_Z = 0.08,
  AR = 0.95;
const RED = 0xdc143c,
  BLUE = 0x4169e1;
const START = { a: 0, b: 60 };
const norm = (d) => ((d % 360) + 360) % 360;
const rad = (d) => (d * Math.PI) / 180;
const dirOf = (d) => new V3(Math.cos(rad(d)), Math.sin(rad(d)), 0);
// the angle from line a round to line b, kept off zero so the lines always cross
export const theta = (st) => Math.round(norm(st.b - st.a) % 180);
// a line turns only where it still crosses the other by at least 5°
export const allowed = (d, other) => {
  const t = norm(Math.round(d) - other) % 180;
  return t >= 5 && t <= 175;
};

export function mount(ctx) {
  const { group, on, requestRender } = ctx;
  const PAR = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 5.5h13M1.5 10.5h13M4.5 14.5l7-13"/></svg>';
  const ui = ctx.controls(
    `<div class="strip">
<div class="tools" role="group" aria-label="Crossing lines">
${button('modeBtn', 'Parallel lines cut by a crossing line', PAR, false)}
${button('recordBtn', 'Show the angles', EYE, false)}
${button('clearBtn', 'Start over', CLEAR)}
</div>
</div>
<div class="sr-only" id="live" aria-live="polite"></div>`,
    RECORD_CSS,
  );
  const $ = (id) => ui.getElementById(id);
  const live = $('live');
  let st = { ...START },
    parallel = false,
    record = false;

  const board = mesh(new THREE.CylinderGeometry(BOARD_R, BOARD_R, 0.12, 96).rotateX(Math.PI / 2), porcelain(), false);
  board.position.z = -0.06;
  board.receiveShadow = true;
  group.add(board);
  const dynG = new THREE.Group();
  group.add(dynG);
  const fanMat = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const fans = { [RED]: fanMat(RED), [BLUE]: fanMat(BLUE) };
  const rimMat = { [RED]: new THREE.MeshBasicMaterial({ color: RED }), [BLUE]: new THREE.MeshBasicMaterial({ color: BLUE }) };
  const rodMat = steel(),
    crossMat = phys(0x5a5d63, { metalness: 0.6, roughness: 0.35 });
  const knobs = {};
  for (const k of ['a', 'b']) {
    const m = mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.3, 32).rotateX(Math.PI / 2), phys(0xdc143c, { roughness: 0.25, clearcoat: 1 }));
    m.userData.pick = { k };
    group.add(m);
    knobs[k] = m;
  }

  // where each crossing is: the middle, or where the crossing line meets each parallel
  function vertices() {
    if (!parallel) return [new V3()];
    const u = dirOf(st.a),
      v = dirOf(st.b),
      nrm = new V3(-u.y, u.x, 0);
    const s = v.dot(nrm) || 1e-6;
    return [-1, 1].map((k) => v.clone().multiplyScalar((k * GAP) / 2 / s));
  }
  const rod = (at, d, half, mat) => {
    const m = mesh(new THREE.CylinderGeometry(0.06, 0.06, 2 * half, 20).rotateZ(Math.PI / 2), mat, false);
    m.position.set(at.x, at.y, ROD_Z);
    m.rotation.z = rad(d);
    dynG.add(m);
  };
  function draw() {
    dynG.traverse((o) => o !== dynG && o.geometry?.dispose());
    dynG.clear();
    const th = theta(st),
      vs = vertices();
    for (const p of vs) {
      // four angles, counterclockwise from line a: θ, 180 − θ, θ, 180 − θ
      [
        [st.a, th, RED],
        [st.a + th, 180 - th, BLUE],
        [st.a + 180, th, RED],
        [st.a + 180 + th, 180 - th, BLUE],
      ].forEach(([from, sw, c]) => {
        const fan = new THREE.Mesh(new THREE.CircleGeometry(AR, 48, rad(from), rad(sw)), fans[c]);
        fan.position.set(p.x, p.y, 0.012);
        dynG.add(fan);
        const rim = new THREE.Mesh(new THREE.RingGeometry(AR - 0.04, AR, 48, 1, rad(from), rad(sw)), rimMat[c]);
        rim.position.set(p.x, p.y, 0.014);
        dynG.add(rim);
        if (record) {
          const mid = rad(from + sw / 2),
            text = sw + '°';
          const lab = decal(text, c === RED ? '#DC143C' : '#4169E1', 0.9, 0.42, { weight: 900 });
          lab.position.set(p.x + Math.cos(mid) * (AR + 0.45), p.y + Math.sin(mid) * (AR + 0.45), 0.02);
          dynG.add(lab);
        }
      });
    }
    // the rods run past the knobs
    if (!parallel) rod(new V3(), st.a, RL, rodMat), rod(new V3(), st.b, RL, rodMat);
    else {
      const u = dirOf(st.a),
        nrm = new V3(-u.y, u.x, 0);
      for (const k of [-1, 1]) {
        const at = nrm.clone().multiplyScalar((k * GAP) / 2);
        rod(at, st.a, RL * 1.05, rodMat);
        // the little arrow marks that say the two lines are parallel
        const chev = mesh(new THREE.ConeGeometry(0.16, 0.36, 3).rotateZ(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a3d42 }), false);
        const c = at.clone().addScaledVector(u, RL * 0.75);
        chev.position.set(c.x, c.y, ROD_Z + 0.08);
        chev.rotation.z = rad(st.a);
        dynG.add(chev);
      }
      rod(new V3(), st.b, RL, crossMat);
    }
    for (const p of vs) {
      const dot = mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshStandardMaterial({ color: 0x1d1d1f }), false);
      dot.position.set(p.x, p.y, ROD_Z);
      dynG.add(dot);
    }
    // a knob at one end of each line turns it about the middle; with parallels, the first sits on the end of the upper line
    for (const k of ['a', 'b']) knobs[k].position.copy(knobAt(k)).setZ(0.15);
    requestRender();
  }
  function knobAt(k) {
    const u = dirOf(st[k]),
      p = u.clone().multiplyScalar(RL * 0.95);
    if (parallel && k === 'a') p.add(new V3(-u.y, u.x, 0).multiplyScalar(GAP / 2));
    return p;
  }
  // the upper parallel's knob sits off the turning line, so its angle is corrected by that offset
  const knobOffset = (k) => (parallel && k === 'a' ? (Math.atan2(GAP / 2, RL * 0.95) * 180) / Math.PI : 0);
  function setAngle(k, d) {
    d = Math.round(norm(d));
    if (!allowed(d, k === 'a' ? st.b : st.a)) return;
    if (d !== st[k]) (st[k] = d), buzz(1), draw();
  }
  const say = () => {
    const th = theta(st);
    live.textContent = record ? `Angles of ${th} and ${180 - th} degrees${parallel ? ' at both crossings' : ''}.` : parallel ? 'Two crossings.' : 'One crossing.';
  };
  const press = (id, v) => $(id).setAttribute('aria-pressed', String(v));
  $('modeBtn').onclick = () => {
    parallel = !parallel;
    press('modeBtn', parallel);
    $('modeBtn').setAttribute('aria-label', parallel ? 'Two lines crossing' : 'Parallel lines cut by a crossing line');
    draw();
    say();
    buzz(6);
  };
  $('recordBtn').onclick = () => ((record = !record), press('recordBtn', record), draw(), say());
  $('clearBtn').onclick = () => ((st = { ...START }), draw(), buzz(8));

  // ── POINTER ── drag a knob round the board to turn its line
  const ptr = pointer(ctx);
  let focusK = 'b';
  const grabAt = (x, y) => {
    const o = ptr.pick(x, y, [knobs.a, knobs.b]);
    return o ? { k: o.userData.pick.k } : null;
  };
  gestures(ctx, {
    grab: (e) => grabAt(e.clientX, e.clientY),
    hover: (e) => !!grabAt(e.clientX, e.clientY),
    start: (g) => void (focusK = g.k),
    move: (g, e) => {
      const p = ptr.onZ(e.clientX, e.clientY, 0.15);
      if (p) setAngle(g.k, (Math.atan2(p.y, p.x) * 180) / Math.PI - knobOffset(g.k));
    },
    drop: () => say(),
    tap: (g) => void (focusK = g.k),
  });
  // Tab chooses a line; ← ↑ turn it counterclockwise and → ↓ clockwise (Shift for 10°)
  on('keydown', (e) => {
    if (e.key === 'Tab') return e.preventDefault?.(), (focusK = focusK === 'a' ? 'b' : 'a');
    const d = { ArrowLeft: 1, ArrowUp: 1, ArrowRight: -1, ArrowDown: -1 }[e.key];
    if (!d) return;
    e.preventDefault?.();
    setAngle(focusK, st[focusK] + d * (e.shiftKey ? 10 : 1));
    say();
  });

  draw();
  return {
    bounds: () => new THREE.Box3(new V3(-BOARD_R, -BOARD_R, -0.12), new V3(BOARD_R, BOARD_R, 0.32)),
    focusElevation: 1.2,
    // the middle of the board, where the lines turn
    pivot: () => new V3(0, 0, 0),
    directTap: (x, y) => !!grabAt(x, y),
    save: () => ({ ...st, parallel, record, theta: theta(st), angles: [theta(st), 180 - theta(st)] }),
    targets: () => {
      const t = { a: knobAt('a').setZ(0.3), b: knobAt('b').setZ(0.3) };
      for (const deg of [0, 30, 45, 90, 120, 150, 170, 180, 270]) t['deg' + deg] = dirOf(deg).multiplyScalar(RL * 0.95).setZ(0.15);
      return t;
    },
    leave() {
      if (ctx.canvas) ctx.canvas.style.cursor = '';
    },
  };
}
