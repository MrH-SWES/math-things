// A child's heart in pencil: up and down until it is coloured in, then once round the edge. The sheet is 6 across.
const heart = () => {
  const y = (t) => 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t), all = [];
  for (let i = -48; i <= 48; i++) {
    const t = Math.asin(Math.cbrt(Math.abs(i) / 48.5)), ends = [y(t), y(Math.PI - t)];
    for (const v of i % 2 ? ends : ends.reverse()) all.push([(16 * i) / 48.5, v]);
  }
  for (let i = 12; i <= 60; i++) all.push([16 * Math.sin((i / 24) * Math.PI) ** 3, y((i / 24) * Math.PI)]);
  return all.map(([x, v]) => [0.135 * x, 0.135 * v + 0.35, 0]);
};
export const geometry = {
  // A loose frame gets four square corners and becomes a rectangle. Pull a corner: it can only be a rectangle.
  'polygon-jig': {
    look: [0, -0.2, 0, 2.85],
    from: [-10, 6],
    length: 3.8,
    still: 3.4,
    act({ api, drag, press, pull }) {
      return {
        start() {
          drag('0', [-3.0, 1.9, 0.56]);
          drag('1', [0.4, 1.2, 0.56]);
          drag('2', [1.2, -1.6, 0.56]);
          drag('3', [-3.6, -2.0, 0.56]);
        },
        cues: [[0.4, () => press('rightJig')], [1.3, pull('1', [3.4, 1.3, 0.56], { via: [[1.9, -0.2, 0.56]], rest: 0 }), 1.5]],
      };
    },
  },
  // One rubber band: pulled up to a peg it is a triangle, then a rectangle, then a house.
  geoboard: {
    look: [5, 3.85, 0, 2.15],
    from: [0, 58],
    fov: 22,
    length: 3.6,
    still: 3.2,
    act({ press, pull, drag }) {
      return {
        start() {
          press('newBtn');
          drag('b0v0', 'p3_2');
          drag('b0v1', 'p7_2');
        },
        cues: [
          [0.2, pull('b0e0', 'p3_4', { rest: 0 }), 0.55],
          [1.0, pull([5, 3, 0.2], 'p7_4', { rest: 0 }), 0.55],
          [1.8, pull([5, 4, 0.2], 'p5_6', { rest: 0 }), 0.55],
        ],
      };
    },
  },
  // A trapezoid, a rhombus and a triangle fill the hexagon.
  'pattern-blocks': {
    look: [[0.6, 0, 0.05, 0, 1.6], [2.2, 0, 0, 0, 1.2]],
    from: [-8, 56],
    length: 3.6,
    still: 3.2,
    act({ api, press, pull }) {
      return {
        start() {
          press('nextOutline');
          api.put('trapezoid', -1.75, 1.05);
          api.put('rhombus', 1.95, -0.6);
          api.put('triangle', -1.75, -0.6, 180);
          api.put('hexagon', 2.1, 1.25);
          api.put('square', -0.35, -1.95);
        },
        cues: [
          [0.25, pull('p0', [0, 0.38, 0.3], { rest: 0 }), 0.55],
          [1.0, pull('p1', [0.25, -0.43, 0.3], { rest: 0 }), 0.55],
          [1.75, pull('p2', [-0.5, -0.28, 0.3], { rest: 0 }), 0.55],
        ],
      };
    },
  },
  // Pull from dot to dot and there is a rod; past its end it is a ray. A second one swings up to a square corner.
  'geo-lab': {
    look: [6.2, 4.55, 0, 1.88],
    from: [-8, 56],
    length: 3.8,
    still: 3.3,
    act({ pull, tap }) {
      return {
        start: () => tap('d4_3'),
        cues: [
          [0.15, pull('d4_3', 'd6_3', { rest: 0 }), 0.5],
          [0.85, () => tap('arrow0b')],
          [1.25, pull('d4_3', 'd4_5', { via: [[6.0, 3.8, 0], [5.4, 4.6, 0]], rest: 0 }), 1.0],
          [2.5, () => tap('arrow1b')],
        ],
      };
    },
  },
  // The sheet folds over its crease: one half of the heart lands on the other. Then it opens again.
  'symmetry-fold': {
    look: [0, 0, 0.8, 2.6],
    from: [18, 44],
    length: 3.6,
    still: 2.6,
    act({ at, fire, pull }) {
      return {
        start() {
          const line = heart();
          fire('pointerdown', at(line[0]));
          for (const p of line) fire('pointermove', at(p));
          fire('pointerup', at(line.at(-1)));
        },
        cues: [[0.25, pull('tabPlus', [3.1, 0, 0], { rest: 0 }), 1.0], [2.0, pull([3.0, 0, 0.1], [-3.1, 0, 0], { rest: 0 }), 0.9]],
      };
    },
  },
  // Flat tops hold: the cylinder stacks on the cube, and the cone stands on the cylinder.
  solids: {
    look: [[0.6, 0, -0.6, 0.7, 1.45], [2.0, 0, -0.6, 1.5, 1.85]],
    from: [-10, 18],
    fov: 22,
    length: 3.6,
    still: 3.2,
    act({ api, ctx, group, V3, pull, drag, key, mute }) {
      // A shape in the hand rides a quarter above the mat; where the finger must go to bring its middle to [x, y].
      const carry = (i, x, y) => () => {
        const s = api.save().solids[i], grab = api.targets()['s' + i], eye = ctx.eye();
        const foot = eye.clone().lerp(grab, eye.z / (eye.z - grab.z));
        return new V3(foot.x + x - s.x, foot.y + y - s.y, s.z + 0.25);
      };
      // Round behind the tower and in from there, a little back of its middle, so that it comes up out of sight.
      const lift = (i, x, y) => pull('s' + i, carry(i, 0.03, y), { via: [carry(i, x, 0.7), carry(i, 0, 0.7)], ease: (k) => k ** 1.4, rest: 0 });
      return {
        start() {
          key('3');
          key('6');
          for (const [i, x, y] of [[3, 2.75, -0.9], [4, -2.95, 0], [2, -1.7, -0.6], [1, 1.6, -0.6], [0, 0, -0.6]]) drag('s' + i, carry(i, x, y));
          mute(...group.children.filter((o) => o.position.y < -4)); // the wells: a corner of one showed in front
        },
        cues: [[0.25, lift(1, 1.1, -0.57), 0.75], [1.45, lift(2, -1.1, -0.4), 0.75]],
      };
    },
  },
};
