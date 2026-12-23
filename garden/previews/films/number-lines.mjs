export const numberLines = {
  // The bead is pulled from 5 to 12: a cube for every number, and at 10 the red ones fuse into one blue ten.
  'number-line': {
    look: [8.3, -0.25, 0.2, 3.0],
    from: [9, 33],
    length: 3.6,
    still: 3.0,
    handles: 4,
    act({ press, pull, type }) {
      return {
        start() {
          press('pvToggle');
          type('fx', 5);
        },
        cues: [[0.3, pull('x', [12, -0.22, 0.25], { rest: 0.05 }), 2.1]],
      };
    },
  },
  // The bead sits somewhere between 3 and 4. The view goes in to it: tenths open up, then hundredths, and it is 3.47.
  'zooming-number-line': {
    look: [4.5, -0.2, 1.3, 3.7],
    from: [0, 14],
    screen: 252,
    follow: 2.7,
    length: 4.0,
    still: 3.5,
    floor: false,
    act({ press, type }) {
      return {
        start() {
          type('numberInput', '3.47');
          press('apply');
        },
        cues: [[0.35, () => press('findBtn')]],
      };
    },
  },
  // The bead slides to three fourths and the standing slabs fill in behind it. Then the same amount as a decimal: 0.75.
  'fraction-number-line': {
    look: [0.43, -0.22, 0.41, 0.81],
    from: [-22, 28],
    length: 3.8,
    still: 1.8,
    act({ press, pull }) {
      return { cues: [[0.3, pull('bead', [0.75, -0.22, 0.165], { rest: 0.05 }), 0.9], [2.1, () => press('decimalMode')]] };
    },
  },
  // Over 4, up 3: the bead's dashed lines drop to both number lines, and its pair rides along.
  'coordinate-grid': {
    look: [2.7, 1.5, 0, 2.35],
    from: [-4, 64],
    length: 3.6,
    still: 3.0,
    act({ press, pull, tap }) {
      return {
        start() {
          tap('c0_0');
          press('recordBtn');
        },
        cues: [[0.35, pull([0, 0, 0.2], [4, 0, 0.2], { rest: 0.05 }), 1.0], [1.5, pull([4, 0, 0.2], [4, 3, 0.2], { rest: 0.05 }), 0.9]],
      };
    },
  },
};
