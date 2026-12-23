export const measuring = {
  // Half an hour is shaded from 3:00 and the minute hand sweeps through it to 3:30. The hour hand creeps along.
  'the-dial': {
    look: [0, 0, 0, 3.75],
    from: [-8, 5],
    length: 3.6,
    still: 3.2,
    act({ press, pull, type }) {
      const round = [30, 60, 90, 120, 150].map((d) => 'deg' + d);
      return {
        start() {
          type('digHour', '3');
          type('digMin', '00');
        },
        cues: [[0.35, () => press('.wedge[title="Half an hour"]')], [0.75, pull('deg0', 'deg180', { via: round, rest: 0 }), 1.7]],
      };
    },
  },
  // A liter of water against brass: 500 g, then another 500 g, and the beam comes level at 1 kg.
  'pan-balance': {
    look: [0, 0, 4.0, 3.5],
    from: [0, 9],
    length: 3.8,
    still: 3.4,
    act({ tap, pull, press, group, mute }) {
      const brass = () => pull('g500', 'panR', { via: [[2.6, 0, 2.2]], rest: 0 });
      return {
        start() {
          tap('bottle');
          press('recordBtn');
          // the spare bottle waits on the base; one bottle is enough here
          mute(group.children.find((o) => o.userData.stock?.key === 'bottle'));
        },
        cues: [[0.2, brass(), 0.7], [1.2, brass(), 0.7]],
      };
    },
  },
  // 10 on one side, 5 and then 5 on the other: level, and the light turns green. 10 = 5 + 5.
  'balance-scale': {
    look: [0, 0, 2.1, 2.08],
    from: [0, 38],
    length: 3.6,
    still: 3.2,
    act({ tap, pull }) {
      return {
        start: () => tap('n10'),
        cues: [[0.2, pull('n5', [2.4, 0, 1.9], { via: [[1.2, 0, 1.6]], rest: 0 }), 0.7], [1.2, pull('n5', [2.65, 0, 1.75], { via: [[1.3, 0, 1.6]], rest: 0 }), 0.7]],
      };
    },
  },
  // One liter is in the tall vase; the liter measure pours in another and fills it: 2 L.
  'liquid-volume': {
    look: [4.8, -1.95, 1.85, 1.87],
    from: [0, 12],
    length: 3.6,
    still: 1.35,
    act({ group, drag, tap, pull, press, settle, mute }) {
      const glass = {};
      group.traverse((o) => { const v = o.userData.vessel; if (v) glass[v.key] = v.g; });
      const fill = () => (tap('lever'), settle(2));
      return {
        start() {
          // clear glass in front of clear glass can't be read, so the rest of the set is put out of sight
          mute(...['jar', 'mug', 'bottle', 'bowl', 'jug', 'tank'].map((k) => glass[k]));
          press('recordBtn');
          tap('liter');
          fill();
          drag('liter', 'vaseMouth');
          settle(4);
          fill();
          // right of the vase, so it pours away from its handle
          drag('liter', [5.7, -2.6, 0.3]);
        },
        // carried low, so that the ring lights on the vase and on nothing behind it
        cues: [[0.25, pull([5.7, -2.69, 0.55], [3.9, -2.45, 0.7], { rest: 0 }), 0.55]],
      };
    },
  },
  // Four quarters are counted out to $1 and traded at the drawer for a one-dollar bill.
  money: {
    look: [[0, -2.55, -0.08, 0.1, 0.56], [1.0, -2.55, -0.08, 0.1, 0.56], [1.75, -2.35, 0.79, 0.1, 1.18]],
    from: [0, 58],
    length: 3.6,
    still: 3.3,
    act({ tap, press, drag, at, fire, V3, THREE: { CatmullRomCurve3 } }) {
      const quarter = () => tap('quarter');
      // Round the corner of the drawer to the ones. The view moves while the row is in the hand, so the finger is
      // placed afresh in every frame.
      const way = new CatmullRomCurve3([[-2.4, -0.05, 0.12], [-3.0, 0.6, 0.2], [-2.95, 1.35, 0.35], [-2.22, 1.62, 0.42]].map((p) => new V3(...p)));
      let held = false;
      const carry = (k) => {
        if (!held) held = (fire('pointerdown', at(way.getPoint(0))), true);
        const e = Math.min(1, k / 0.8), p = at(way.getPoint(e * e * (3 - 2 * e)));
        fire('pointermove', p);
        if (k >= 1) fire('pointerup', p);
      };
      return {
        start() {
          press('recordBtn');
          drag('quarter', [-2.91, -0.05, 0.1]);
        },
        cues: [[0.25, quarter], [0.5, quarter], [0.75, quarter], [1.2, carry, 1.05]],
      };
    },
  },
  // The brass arm swings open from 20 to 120 while the black one stays on 0.
  protractor: {
    look: [0, 1.95, 0, 2.6],
    from: [-5, 4],
    length: 3.6,
    still: 3.2,
    act({ drag, pull }) {
      return {
        start() {
          drag('arm0', 'deg0');
          drag('arm1', 'deg20', { via: ['deg60', 'deg40'] });
        },
        cues: [[0.4, pull('arm1', 'deg120', { via: ['deg40', 'deg60', 'deg80', 'deg100'], rest: 0 }), 1.9]],
      };
    },
  },
  // A bar lying from 1 to 4 on the ruler slides back to zero and reads 3 inches.
  'measure-bench': {
    look: [0.53, 0.335, 0.05, 0.345],
    from: [0, 60],
    length: 3.2,
    still: 2.8,
    act({ press, pull, drag }) {
      const inch = 0.254;
      return {
        start() {
          press('dropBar');
          drag('Ar', [3 * inch, 0.47, 0.1]);
          drag('Amid', [3.3 * inch, 0.47, 0.1]);
        },
        cues: [[0.35, pull('Amid', [1.5 * inch, 0.47, 0.1], { rest: 0 }), 1.3]],
      };
    },
  },
  // How many more is 8 than 3? Cut the 8 where the 3 ends, cover the rest with a ?, and lift it: 5.
  'bar-model-3d': {
    look: [4.75, -2.2, 0, 3.75],
    from: [0, 62],
    length: 3.6,
    still: 1.8,
    act({ tap, press, key }) {
      return {
        start() {
          tap([5, 1.27, 0]); // the cut at 5 comes out
          for (let i = 0; i < 4; i++) key('ArrowLeft');
          key('2');
          for (let i = 0; i < 4; i++) key('ArrowLeft');
          press('eye');
        },
        cues: [[0.45, () => tap([3, 0, 0.45])], [0.6, () => press('askTool')], [0.65, () => tap([5.5, 0, 0.45])], [2.1, () => tap([5.5, 0, 0.55])]],
      };
    },
  },
};
