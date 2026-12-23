// The frost over a waiting column hangs 5 units above the board, so from this low it covers the wrong half of a rod.
const thaw = (group) => group.traverse((o) => o.renderOrder === 6 && o.position.z === 5.2 && o.layers.set(9));
export const machines = {
  // 8 + 6: fourteen ones come down under the line, ten of them close up into a ten, and it moves over: 14.
  'addition-machine': {
    look: [[0.3, -11.5, -24.5, 0, 8], [1.4, -11.5, -37.5, 0, 8]],
    from: [-6, 7],
    fov: 20,
    length: 3.7,
    still: 3.4,
    act({ key, type, group }) {
      return {
        start() { thaw(group); type('na', 8); type('nb', 6); },
        cues: [[0.3, () => key('o')], [1.6, () => key('o', { shiftKey: true })], [2.2, () => key('t')]],
      };
    },
  },
  // 24 - 8: a ten breaks into ten ones, eight of the ones are taken away, and 16 drops under the line.
  'subtraction-machine': {
    look: [[1.9, -11.5, -12, 0, 8], [2.9, -11.5, -24.7, 0, 8]],
    from: [-6, 7],
    fov: 20,
    length: 4.2,
    still: 4.0,
    act({ key, type, group }) {
      return {
        start() { thaw(group); type('na', 24); type('nb', 8); },
        cues: [[0.3, () => key('t', { shiftKey: true })], [1.35, () => key('o')], [2.3, () => key('t')]],
      };
    },
  },
  // 23 x 12: each cell of the area model pours its blocks into their columns and shows its product: 6, 40, 30, 200.
  'multiplication-machine': {
    look: [-39, -20.5, 0, 22.5],
    from: [-6, 40],
    fov: 20,
    length: 4.2,
    still: 4.0,
    act({ key, type, tap }) {
      const cell = (t, id) => [[t, () => tap(id)], [t + 1.05, () => tap(id)]];
      return {
        start() { type('na', 23); type('nb', 12); },
        cues: [...cell(0.2, 'cell00'), ...cell(0.65, 'cell01'), [1.0, () => key('o')], ...cell(1.1, 'cell10'), ...cell(1.55, 'cell11')],
      };
    },
  },
  // 2 divided by 3: each of two wholes is cut in thirds, a third down every chute. Everyone gets 2/3.
  'division-machine': {
    look: [0.05, -0.7, 1.45, 2.45],
    from: [-14, 20],
    length: 3.6,
    still: 3.3,
    pace: 1.3,
    act({ press }) {
      return {
        start() { for (let i = 0; i < 3; i++) press('divDown'); press('dsrUp'); press('eyeBtn'); },
        cues: [[0.235, () => press('runBtn')]],
      };
    },
  },
  // 12 shared onto 3 plates, one to each plate at a time: 4 on every plate.
  'plates-and-bags': {
    look: [0, 0.75, 0, 3.7],
    from: [-8, 48],
    length: 3.6,
    still: 3.3,
    act({ tap }) {
      return { cues: [0.3, 0.8, 1.3, 1.8].map((t) => [t, () => tap('tray')]) };
    },
  },
  // 30 shared by 2: a ten each, the ten left over breaks into ten ones, and they go out one each: 15 on each plate.
  'fair-share': {
    look: [18.5, -15.6, 0, 11.4],
    from: [-8, 36],
    fov: 22,
    length: 4,
    still: 3.7,
    act({ tap, type }) {
      return {
        start() { type('dividend', 30); type('divisor', 2); },
        cues: [[0.25, () => tap('deal1')], [0.95, () => tap('trade1')], ...[1.75, 1.97, 2.19, 2.41, 2.63].map((t) => [t, () => tap('deal0')])],
      };
    },
  },
  // 200 shared by 10: how many rounds will go round? Two, so two rounds of tens go out at once onto a rack of ten plates.
  'fair-share-estimate': {
    look: [19.8, -26.5, 0, 18.8],
    from: [-8, 40],
    fov: 22,
    length: 3.6,
    still: 3.3,
    act({ tap, type, press, settle }) {
      return {
        start() { type('dividend', 200); type('divisor', 10); settle(2); tap('trade2'); settle(3); },
        cues: [[0.3, () => { type('rounds', 2); press('dealBtn'); }]],
      };
    },
  },
  // 96 divided by 6, a chunk at a time: 10 sixes, 5 sixes, 1 six fill the bar.
  'partial-quotients': {
    look: [10.1, -4, 0, 6.6],
    labels: '#labels', // the numbers on its pieces
    from: [-3, 44],
    length: 3.6,
    still: 3.3,
    act({ tap, type }) {
      return {
        start() { type('dividend', 96); },
        cues: [[0.3, () => tap('10')], [1.05, () => tap('5')], [1.8, () => tap('1')]],
      };
    },
  },
};
