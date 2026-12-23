// Chance of a film's own, so the spins fall the same however the stage has used its chance before.
const chance = (seed) => () => {
  let t = (seed = (seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const upper = {
  // x² + 2x − x + 3 − 1. The red x lands on a green one and both are gone, then the red 1 on a yellow: x² + x + 2.
  'algebra-tiles': {
    look: [[1.9, 4.85, 3.72, 0, 1.36], [2.7, 4.35, 3.72, 0, 1.28]],
    from: [-4, 56],
    length: 3.6,
    still: 0,
    act({ tap, pull, drag }) {
      const put = (well, x, y) => drag(well, [x, y, 0.14]);
      return {
        start() {
          put('well2', 3.9, 4.0);
          for (const x of [5.15, 5.82, 6.5]) put('well1', x, 4.0);
          for (const x of [3.3, 3.95, 4.6, 5.3]) put('well0', x, 2.78);
          tap([6.5, 4, 0.14]), tap([5.3, 2.78, 0.14]);
          put('well0', 8, 6), drag([8, 6, 0.14], 'well0'); // so that no tile is ringed
        },
        cues: [[0.35, pull([6.5, 4, 0.14], [5.82, 4, 0.14], { rest: 0.15 }), 0.7], [1.4, pull([5.3, 2.78, 0.14], [4.6, 2.78, 0.14], { rest: 0.15 }), 0.6]],
      };
    },
  },
  // The open bead slides from 0 to 2: x > 2. It fills: x ≥ 2. The ray turns around: x ≤ 2.
  'inequalities': {
    look: [1.3, 0.12, 0, 1.25],
    from: [0, 57],
    length: 3.7,
    still: 1.4,
    act({ press, tap, pull, drag }) {
      return {
        start() {
          press('recordBtn');
          drag('bead', 'v0');
        },
        cues: [[0.3, pull('bead', 'v2', { rest: 0.05 }), 0.9], [1.7, () => tap('bead')], [2.5, () => tap([3, 0, 0.2])]],
      };
    },
  },
  // Two lines, one reader across both: 2 for 3, 4 for 6, 6 for 9.
  'double-number-line': {
    look: [3.0, -0.08, 0, 2.24],
    from: [0, 50],
    fov: 18,
    length: 3.4,
    still: 1.6,
    act({ press, pull, drag }) {
      return {
        start() {
          press('recordBtn');
          press('aLess');
          press('bLess');
          press('bLess');
          drag('reader', 'm0');
        },
        cues: [[0.3, pull('reader', 'm1', { rest: 0.05 }), 0.5], [1.1, pull('reader', 'm2', { rest: 0.05 }), 0.5], [1.9, pull('reader', 'm3', { rest: 0.05 }), 0.5]],
      };
    },
  },
  // The flat net of a 4 by 2 by 2 box folds up at its edges and closes.
  'nets': {
    look: [[0.5, 0, -0.05, 0.1, 1.75], [1.2, 0, 0.1, 0.55, 1.78], [2.3, 0, 0, 0.45, 1.25]],
    from: [12, 34],
    length: 3.4,
    still: 1.4,
    act({ press, pull, key, at }) {
      return {
        start() {
          press('dim2Less');
          key(' ');
        },
        cues: [[0.3, pull(() => at('solid'), () => { const p = at('solid'); return { clientX: p.clientX, clientY: p.clientY - 172 }; }, { rest: 0.05 }), 2.1]],
      };
    },
  },
  // The wheel rolls one turn and lays its red rim down: a little past 3 of its own diameters.
  'circles': {
    look: [1.55, -0.2, 0.32, 1.32],
    from: [0, 32],
    fov: 18,
    length: 3.8,
    still: 3.3,
    act({ press, pull }) {
      return {
        start() {
          press('rLess');
        },
        cues: [[0.3, pull('wheel', 'at8', { rest: 0.02 }), 2.2]],
      };
    },
  },
  // One line turns from 50° to 120°. All four angles change, and opposite ones stay equal.
  'crossing-lines': {
    look: [0, 0, 0, 1.6],
    from: [0, 62],
    length: 3.6,
    still: 3.2,
    act({ press, pull, drag }) {
      const deg = (d) => [3.8 * Math.cos((d * Math.PI) / 180), 3.8 * Math.sin((d * Math.PI) / 180), 0.15];
      return {
        start() {
          press('recordBtn');
          drag('b', deg(50));
        },
        cues: [[0.3, pull('b', deg(120), { via: [deg(72), deg(96)], rest: 0.02 }), 2.1]],
      };
    },
  },
  // A sheet comes down through a cone and the cut is a circle, growing. It tilts upright and the cut is a triangle.
  'slicing-solids': {
    look: [2.1, -0.35, 0.72, 2.3],
    from: [24, 36],
    length: 3.8,
    still: 1.6,
    act({ press, pull, key, at }) {
      const edge = [-1.6, -1.2, 1.9];
      return {
        start() {
          press('kind_cone');
          for (let i = 0; i < 9; i++) key('ArrowUp');
        },
        cues: [
          [0.3, pull(edge, () => { const p = at(edge); return { clientX: p.clientX, clientY: p.clientY + 96 }; }, { rest: 0.05 }), 1.2],
          ...[2.1, 2.2, 2.3, 2.4, 2.5, 2.6].map((t) => [t, () => key(']')]),
        ],
      };
    },
  },
  // A circle about each end of a segment, then two lines to where they cross: three equal sides, three equal angles.
  'euclids-playground': {
    look: [0, 0.47, 0, 1.22],
    from: [0, 66],
    length: 4.2,
    still: 3.7,
    act({ drag, pull, key }) {
      const s = 0.68, A = [-s, 0, 0.004], B = [s, 0, 0.004], C = [0, s * Math.sqrt(3), 0.004];
      return {
        start() {
          key('s');
          drag(A, B);
          key('c');
        },
        cues: [
          [0.25, pull(A, B, { rest: 0.05 }), 0.65],
          [1.05, pull(B, A, { rest: 0.05 }), 0.65],
          [1.8, () => key('s')],
          [1.85, pull(A, C, { rest: 0.05 }), 0.55],
          [2.55, pull(B, C, { rest: 0.05 }), 0.55],
        ],
      };
    },
  },
  // 10 spins are lopsided, 110 less so, 1,110 nearly level. Seed 13 was picked for its lopsided start.
  'chance-lab': {
    look: [0, 0, 2.22, 3.0],
    from: [0, 20],
    length: 3.6,
    still: 3.2,
    act({ press, key, api }) {
      return {
        start() {
          press('recordBtn');
          api.useRandom(chance(13));
          key('2');
        },
        cues: [[0.4, () => key('3')], [1.5, () => key('4')]],
      };
    },
  },
  // Three layers turn, left, top and right, and the cube is solved.
  'puzzle-cube': {
    look: [0, 0, 2.21, 1.43],
    from: [-52, 20],
    length: 3.6,
    still: 2.2,
    act({ api, camera, group, THREE, V3, drag, pull, at, settle }) {
      const Q = THREE.Quaternion, H = Math.PI / 2;
      const spin = (x, y, z, a) => new Q().setFromAxisAngle(new V3(x, y, z), a);
      // Turn the cube to face the light, by its stand: across, up or down, across.
      const face = (want) => {
        const inv = spin(1, 0, 0, -H);
        const eye = new Q().setFromRotationMatrix(new THREE.Matrix4().extractRotation(camera.matrixWorld)).premultiply(inv);
        const turn = eye.clone().invert().multiply(want(eye)).multiply(new Q(...api.save().q).invert()).multiply(eye);
        const m = new THREE.Matrix4().makeRotationFromQuaternion(turn).elements;
        const b = Math.acos(THREE.MathUtils.clamp(m[5], -1, 1)), a = Math.atan2(m[4], m[6]), c = Math.atan2(m[1], -m[9]);
        const go = (dx, dy) => {
          for (let i = 0; i < 4; i++) {
            const p = at('stand');
            drag(p, { clientX: p.clientX + dx / 4, clientY: p.clientY + dy / 4 });
          }
        };
        for (const [x, y] of [[c, 0], [0, b], [a, 0]]) go(x * 100, y * 100);
      };
      let pieces = [], cube;
      // A finger on a tile of that layer, moved the way that turns it a quarter.
      const quarter = (axis, layer, way) => {
        const to = {};
        const find = () => {
          group.updateMatrixWorld(true);
          const q = cube.getWorldQuaternion(new Q());
          let best;
          for (const c of pieces) {
            if (c.userData.pos.getComponent(axis) !== layer) continue;
            for (const t of c.children) {
              if (t.userData.face === undefined) continue;
              const p = cube.worldToLocal(t.getWorldPosition(new V3())), n = [0, 1, 2].find((i) => Math.abs(p.getComponent(i)) > 1.4);
              if (n === axis) continue;
              const out = new V3().setComponent(n, Math.sign(p.getComponent(n))).applyQuaternion(q);
              const look = out.dot(camera.position.clone().sub(t.getWorldPosition(new V3())).normalize());
              if (!best || look > best.look + 0.02) best = { look, p };
            }
          }
          const on = (p) => at(cube.localToWorld(p.clone()).applyMatrix4(group.matrixWorld.clone().invert()));
          const vel = new V3().setComponent(axis, 1).cross(best.p), a = on(best.p), b = on(best.p.clone().addScaledVector(vel, 0.01));
          Object.assign(to, { clientX: a.clientX + (b.clientX - a.clientX) * 100 * H * way, clientY: a.clientY + (b.clientY - a.clientY) * 100 * H * way });
          return a;
        };
        return [find, () => to];
      };
      const turns = [[2, -1, 1], [1, -1, 1], [0, 1, 1]];
      return {
        start() {
          group.traverse((o) => o.userData.pos && pieces.push(o));
          cube = pieces[0].parent;
          face((eye) => spin(...new V3(1, 0, 0).applyQuaternion(eye).toArray(), 0.36).multiply(spin(0, 1, 0, -0.91 + 0.62 - H)).multiply(spin(1, 0, 0, Math.PI)));
          for (const [a, l, w] of turns.slice().reverse()) drag(...quarter(a, l, -w)), settle(0.5);
        },
        cues: turns.map((t, i) => [0.35 + i * 0.75, pull(...quarter(...t), { rest: 0.05 }), 0.6]),
      };
    },
  },
};
