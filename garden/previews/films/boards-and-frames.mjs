export const boards = {
  // A block grows into a row, the row into a layer, the layer into a prism: 4 by 3 by 2.
  'volume-space': {
    look: [2.0, 1.1, 0.8, 3.1],
    length: 3.6,
    still: 3.4,
    act({ key }) {
      const right = () => key('ArrowRight'), back = () => key('ArrowUp'), up = () => key('ArrowUp', { shiftKey: true });
      return {
        start() {
          key('ArrowDown', { shiftKey: true });
          for (let i = 0; i < 2; i++) key('ArrowDown');
          for (let i = 0; i < 3; i++) key('ArrowLeft');
        },
        cues: [[0.35, right], [0.6, right], [0.85, right], [1.35, back], [1.65, back], [2.2, up]],
      };
    },
  },
  // Seven red, then three teal finish the ten.
  'ten-frame': {
    look: [5.2, -2.2, 0, 4.1],
    from: [-16, 52],
    length: 3.6,
    still: 3.0,
    act({ press, pull, key }) {
      const red = [0.25, 0.4, 0.55, 0.7, 0.85, 1.0, 1.15].map((t) => [t, () => key('+')]);
      return {
        start() {
          press('framesBtn');
          press('framesBtn');
        },
        cues: [...red, [1.6, () => press('tealBtn')], [1.65, pull('7', '9', { rest: 0 }), 0.75]],
      };
    },
  },
  // Eight and five. Two slide in on top and two slide back below: ten and three.
  'rekenrek': {
    look: [6.0, -1.0, 0.5, 3.95],
    from: [-32, 20],
    length: 3.8,
    still: 3.4,
    act({ pull }) {
      const x = (i) => (i + 0.5) * 1.2832;
      return {
        cues: [
          [0.15, pull('0.7', [x(7), 0, 0.64], { rest: 0 }), 0.5],
          [0.75, pull('1.4', [x(4), -1.54, 0.64], { rest: 0 }), 0.5],
          [1.7, pull('0.9', [x(9), 0, 0.64], { rest: 0 }), 0.45],
          [2.25, pull('1.3', [x(3) + 5.13, -1.54, 0.64], { rest: 0 }), 0.45],
        ],
      };
    },
  },
  // Six in one part, four in the other: the whole holds both, and it is ten.
  'number-bond': {
    look: [0, 2.7, 0, 4.95],
    from: [0, 50],
    fov: 18,
    length: 3.4,
    still: 3.0,
    act({ key }) {
      const left = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map((t) => [t, () => key('ArrowLeft')]);
      const right = [1.5, 1.7, 1.9, 2.1].map((t) => [t, () => key('ArrowRight')]);
      return { cues: [...left, ...right] };
    },
  },
  // Red twos wait on 2, 4, 6 ... Blue threes land on 3, 6, 9, 12, 15 and stack on the twos at 6 and 12.
  'multiple-stacks': {
    look: [6.7, 7.4, 0.5, 3.25],
    from: [-22, 42],
    length: 3.3,
    still: 3.0,
    act({ press, tap }) {
      const on = (n) => [(((n - 1) % 10) + 0.5) * 1.8, (4 - Math.floor((n - 1) / 10) + 0.5) * 1.8, 0];
      return {
        start() {
          for (let n = 2; n <= 20; n += 2) tap(on(n));
          press('.cube-btn[data-f="3"]');
        },
        cues: [[3, 0.2], [6, 0.65], [9, 1.0], [12, 1.3], [15, 1.75]].map(([n, t]) => [t, () => tap(on(n))]),
      };
    },
  },
  // A bead to a place, five times, then the lid comes off the total: 5.
  'cardinality-table': {
    look: [0, -0.25, 0.2, 2.36],
    from: [0, 46],
    pace: 1.7,
    length: 3.4,
    still: 3.0,
    act({ press, key, tap }) {
      return {
        start() {
          for (let i = 0; i < 5; i++) press('removeSeat');
        },
        cues: [...[0.05, 0.45, 0.85, 1.25, 1.65].map((t) => [t, () => key('+')]), [2.4, () => tap('middle')]],
      };
    },
  },
  // The bead goes 1, 2, 3 along the line. Behind it 4 becomes 16, then 64; in front only 4, 8, 12.
  'exponent-understander': {
    look: [2.0, -0.4, 0.9, 5.0],
    from: [-60, 34],
    length: 3.6,
    still: 3.2,
    act({ key, pull }) {
      return {
        start() {
          key('ArrowDown');
          key('ArrowLeft');
          key('ArrowLeft');
        },
        cues: [[0.3, pull('power', [2, -0.22, 0.3], { rest: 0 }), 0.6], [1.4, pull('power', [3, -0.22, 0.3], { rest: 0 }), 0.6]],
      };
    },
  },
  // Pull the bead down from 2 rows to 5, slide across from 6 to 8: the cubes follow, 8 by 5, 40.
  'array-architect-3d': {
    look: [13.2, -2.6, 0, 5.35],
    from: [-8, 5],
    length: 3.4,
    still: 3.0,
    act({ key, pull }) {
      return {
        start() {
          key('ArrowRight');
          for (let i = 0; i < 3; i++) key('ArrowUp');
        },
        cues: [[0.25, pull('marble', [5.5, -5.5, 0.012], { rest: 0 }), 0.9], [1.5, pull('x', [7.5, 1.95, 0.35], { rest: 0 }), 0.7]],
      };
    },
  },
  // The same twelve all along: 2 rows of 6, 3 rows of 4, 4 rows of 3. An even share lights up.
  'division-architect-3d': {
    look: [1.35, -1.1, 0, 3.1],
    from: [-10, 5],
    length: 3.4,
    still: 1.7,
    act({ key, pull, type }) {
      return {
        start() {
          type('quantity', 12);
          key('ArrowUp');
        },
        cues: [[0.3, pull('slider', [-3, -2.75, 0.4], { rest: 0 }), 0.6], [1.5, pull('slider', [-3, -3.75, 0.4], { rest: 0 }), 0.6]],
      };
    },
  },
};
