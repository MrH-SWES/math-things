export const fractions = {
  // A half fills, and every bar that joins fills to the same line: 1/2 = 2/4 = 3/6 = 4/8.
  'fraction-lab': {
    look: [[0.7, -0.9, -0.53, 0.2, 1.74], [1.9, -0.75, -1.58, 0.2, 2.14]],
    from: [-10, 6],
    floor: false,
    length: 3.2,
    still: 2.8,
    act({ press, tap }) {
      const bar = (d) => () => press(`[data-denominator="${d}"]`);
      return {
        start() {
          bar(2)();
          bar(4)();
          tap('1:1');
          press('remove-bar');
        },
        cues: [[0.3, () => tap('2:1')], [1.0, bar(6)], [1.6, bar(8)]],
      };
    },
  },
  // A half, a fourth and another fourth come out of the tray and close up into one whole.
  'fraction-pieces': {
    look: [0, -0.5, 0, 1.4],
    from: [0, 64],
    length: 3.6,
    still: 3.2,
    act({ pull }) {
      return {
        cues: [
          [0.2, pull('half', [-0.45, 0, 0], { rest: 0 }), 0.6],
          [1.05, pull([0, -1.7, 0], [0.4, -0.4, 0], { rest: 0 }), 0.55],
          [1.8, pull([0, -1.7, 0], [0.45, 0.4, 0], { via: [[0.7, -0.5, 0]], rest: 0 }), 0.6],
        ],
      };
    },
  },
  // One half and two thirds. Cut both into sixths and the pieces match: 3/6 and 4/6.
  'fraction-tabletop': {
    look: [1.64, 0.0, 0.32, 1.1],
    from: [-12, 30],
    fov: 20,
    length: 3.7,
    still: 3.3,
    act({ el, drag, pull }) {
      const cube = (i) => `#labels > .card:nth-child(${2 * i + 2}) `;
      const cut = (i, d) => {
        const s = el(cube(i) + 'select');
        s.value = String(d);
        s.dispatchEvent(new Event('change'));
      };
      const bead = (i, x) => [i * 2.22 + x, -0.22, 0.165];
      return {
        start() {
          for (const [i, d] of [[0, 2], [1, 3]]) {
            drag('bead' + i, bead(i, 0));
            el(cube(i) + '[data-m="fraction"]').click();
            cut(i, d);
          }
          drag('bead0', bead(0, 0.5));
        },
        cues: [[0.3, pull('bead1', bead(1, 2 / 3), { rest: 0 }), 0.7], [1.5, () => cut(0, 6)], [2.1, () => cut(1, 6)]],
      };
    },
  },
  // 2/3 across, 3/4 down. Where the two cross is the answer: 6 of the 12 pieces.
  'area-model': {
    look: [1.62, -1.72, 0, 2.5],
    from: [-6, 54],
    length: 3.6,
    still: 3.2,
    act({ drag, pull }) {
      return {
        start() {
          drag('beadA', 'a0');
          drag('beadB', 'b0');
        },
        cues: [[0.15, pull('beadA', 'a2', { rest: 0 }), 0.85], [1.35, pull('beadB', 'b3', { rest: 0 }), 0.95]],
      };
    },
  },
};
