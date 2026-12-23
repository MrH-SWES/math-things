export const baseTen = {
  // A one, then a ten, a hundred and a thousand land on the floor, each ten times the last, at their true sizes.
  'place-value-blocks-original': {
    look: [[0.2, 0.1, 0.5, 0.42, 1.15], [0.8, -1.5, 3.6, 0.3, 3.7], [0.95, -1.5, 3.6, 0.3, 3.7], [1.6, -3.5, 4.3, 3.9, 6.9], [1.85, -3.5, 4.3, 3.9, 6.9], [2.55, -8.2, 4.0, 4.0, 8.7]],
    from: [38, 24],
    length: 3.8,
    still: 3.4,
    act({ press, tap, hosts }) {
      const put = (p, x, y) => () => { press('tier' + p); tap([x, y, 0]); };
      return {
        // It takes a tap on the floor only while its buttons are up.
        start() { hosts[0].host.setAttribute('active', ''); tap([0, 0.5, 0]); },
        cues: [[0.4, put(1, -2.6, 5)], [1.25, put(2, -6, 5)], [2.15, put(3, -14.5, 5)]],
      };
    },
  },
  // Counting by fives: a stroke down the fives, a stroke down the tens.
  'hundred-chart': {
    look: [6.95, -1.95, 0, 2.15],
    from: [0, 60],
    fov: 16,
    length: 3.2,
    still: 2.8,
    act({ tap, press }) {
      return { start() { press('bin1'); }, cues: [5, 10, 15, 20, 25, 30, 35, 40].map((n, i) => [0.3 + i * 0.24, () => tap('n' + n)]) };
    },
  },
  // 3 times 4: the threes row and the fours column meet at 12.
  'facts-table': {
    look: [2.4, -1.6, 0, 2.45],
    from: [0, 60],
    fov: 16,
    length: 3,
    still: 2.6,
    act({ press, tap }) {
      return {
        start() { press('opBtn'); },
        cues: [[0.45, () => tap('r3')], [1.4, () => { press('bin2'); tap('c4'); }]],
      };
    },
  },
  // 300. Then 40 slides over its zeros, then 2: 342.
  'place-value-cards': {
    look: [[1.4, -1.2, -0.6, 0, 1.15], [2.5, -1.12, 0, 0, 0.82]],
    from: [0, 58],
    fov: 16,
    length: 3.6,
    still: 3.2,
    act({ press, pull, drag, tap }) {
      return {
        start() {
          press('labelsBtn');
          press('place2'); tap('d3');
          press('place1'); drag('d4', [-1.75, -1.22, 0.3]);
          press('place0'); drag('d2', [-0.3, -1.22, 0.3]);
        },
        cues: [[0.3, pull('loose40', [-1.15, 0, 0.3], { rest: 0 }), 0.8], [1.5, pull('loose2', [-0.45, 0, 0.3], { rest: 0 }), 0.7]],
      };
    },
  },
  // 170: do its seven tens fill more than half of the next hundred? They pass the halfway band.
  'rounding-blocks': {
    look: [12.3, -7, 4.6, 8.2],
    from: [26, 20],
    fov: 20,
    length: 3.4,
    still: 3.0,
    act({ type, key }) {
      return {
        start() { type('num', 170); },
        cues: [0.3, 0.55, 0.8, 1.05, 1.3, 1.65, 1.95].map((t) => [t, () => key('Enter')]),
      };
    },
  },
  // 46 lands just past the top of the hill and rolls down to 50.
  'rounding-waves': {
    look: [[1.0, 3.12, -0.4, 1.7, 2.27], [2.4, 4.5, -0.4, 1.2, 1.64]],
    from: [10, 13],
    fov: 32,
    pace: 1.25,
    length: 3.4,
    still: 1.2,
    act({ tap, el }) {
      return { start() { el('num').value = '46'; el('num').dispatchEvent(new Event('input')); }, cues: [[0.3, () => tap('ball')]] };
    },
  },
  // 253, 47 and 6 stand left to left. 47 slides, then 6, until their ones sit against the rail.
  'line-up-the-ones': {
    look: [4.55, -1.8, 0, 1.75],
    from: [0, 58],
    fov: 16,
    length: 3.3,
    still: 3.0,
    act({ type, press, pull, drag }) {
      return {
        start() {
          type('custom', '253, 47, 6');
          press('s-colors');
          drag('s1', 'c4r1');
          drag('s2', 'c3r2');
        },
        cues: [[0.35, pull('s1', 'c5r1', { rest: 0 }), 0.6], [1.25, pull('s2', 'c5r2', { rest: 0 }), 0.9]],
      };
    },
  },
  // Least to greatest: the longest number goes to the top. Filled out with zeros it is plain: 0.375, 0.500, 0.800.
  'decimal-order': {
    look: [2.6, -1.88, 0, 1.85],
    from: [0, 60],
    fov: 16,
    length: 3.3,
    still: 3.0,
    act({ type, press, pull, drag, settle }) {
      return {
        start() {
          press('clearBtn');
          press('colorBtn');
          ['0.5', '0.8', '0.375'].forEach((v, i) => { type('entry', v); settle(0.5); drag('card' + i, [0.5, -(i + 0.5) * 1.25, 0.06]); settle(0.5); });
        },
        cues: [[0.3, pull('card2', [0.5, -0.625, 0.06], { rest: 0 }), 1.0], [1.8, () => press('zerosBtn')]],
      };
    },
  },
};
