// The beads still to be sorted, from the tool's own scene: their colour and where they lie.
const loose = (group, home) => {
  const out = [];
  group.traverse((o) => o.userData.pick?.bead && o.userData.pick.bead[home] === null && out.push({ color: o.userData.pick.bead.color, m: o }));
  return out;
};
const apart = (list) => Math.min(...list.flatMap((a, i) => list.slice(i + 1).map((b) => a.m.position.distanceTo(b.m.position))));
// Chance of a film's own, so the beads fall the same however the stage has used its chance before.
const chance = (seed) => () => {
  let t = (seed = (seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const data = {
  // The die tumbles from 2 to 5, and the spinner spins from 1 to 3.
  'spinner-dice': {
    look: [0.05, 0.35, 0.3, 1.85],
    from: [-6, 62],
    length: 3.2,
    still: 2.8,
    act({ press, tap, api }) {
      // Chance is handed over here. The tool shuffles the die's other faces by chance too, and how many numbers
      // that takes is up to the browser, so the die gets one number for everything and lands the same every time.
      const use = (die, part, spot) => {
        api.useRandom(() => die);
        tap('d0');
        const spin = [part, spot];
        api.useRandom(() => spin.shift() ?? 0.5);
        tap('d1');
      };
      return {
        start() {
          press('addSpinner');
          tap('d1x');
          use(0.25, 0.1, 0.9);
        },
        cues: [[0.3, () => use(0.72, 0.6, 0.2)]],
      };
    },
  },
  // Every bead goes to the tube of its own color, and the tubes turn into a graph.
  'color-sorter': {
    look: [-0.1, 0.75, 0.82, 2.16],
    from: [0, 36],
    fov: 18,
    length: 3.6,
    still: 3.2,
    act({ press, pull, drag, api, group }) {
      const left = () => loose(group, 'tube');
      const of = (c) => left().find((b) => b.color === c).m;
      return {
        start() {
          api.useRandom(chance(3));
          for (let i = 0; i < 5; i++) press('fewerBeads');
          for (let n = 0; ['red', 'blue', 'yellow', 'green'].map((c) => left().filter((b) => b.color === c).length).join() !== '2,4,3,2'; n++) {
            if (n > 3000) throw new Error('no such mix');
            press('resetBtn');
          }
          for (const [i, c] of ['red', 'blue', 'yellow', 'green'].entries()) while (api.save().tubes[i].count < [1, 2, 2, 1][i]) drag(of(c), 't_' + c);
          // A bead let go outside a tube rolls back into the well: until the last five lie well apart.
          for (let n = 0; apart(left()) < 0.75 && n < 1500; n++) drag(left()[n % left().length].m, [0, -2.6, 0.9]);
        },
        cues: ['blue', 'yellow', 'red', 'blue', 'green'].map((c, i) => [0.3 + i * 0.45, pull(() => of(c), 't_' + c, { rest: 0.05 }), 0.38]),
      };
    },
  },
  // Five beads pair off two by two. One is left over.
  'pair-sorter': {
    look: [0, -1.55, 0.2, 1.93],
    from: [-6, 52],
    length: 3.6,
    still: 3.2,
    act({ press, pull, api, group }) {
      return {
        start() {
          api.useRandom(chance(2724)); // five beads that lie apart
          for (let i = 0; i < 6; i++) press('fewer');
        },
        cues: [6, 6, 5, 5, 4].map((p, i) => [0.3 + i * 0.44, pull(() => loose(group, 'slot').at(-1).m, 'pill' + p, { rest: 0.05 }), 0.36]),
      };
    },
  },
  // Four bars are pulled up to match their counts: 3, 6, 4, 5.
  'graph-builder': {
    look: [3.2, 0.3, 1.6, 2.35],
    from: [-10, 12],
    length: 3.6,
    still: 3.2,
    act({ press, pull }) {
      return {
        start() {
          press('clearBtn');
          press('scaleLess');
          press('recordBtn');
        },
        cues: [3, 6, 4, 5].map((v, i) => [0.25 + i * 0.58, pull(`c${i}_0`, `c${i}_${v}`, { rest: 0.05 }), 0.5]),
      };
    },
  },
  // Each measurement is an X above its place on the line, and the Xs pile up into a hill over 1.
  'line-plot': {
    look: [4.0, -0.1, 0.92, 1.52],
    from: [-4, 28],
    length: 3.4,
    still: 3.0,
    act({ press, tap }) {
      return {
        start() {
          press('wholesMore');
          for (let k = 2; k <= 6; k++) tap('k' + k);
        },
        cues: [4, 3, 5, 4, 4, 5, 4].map((k, i) => [0.3 + i * 0.32, () => tap('k' + k)]),
      };
    },
  },
};
