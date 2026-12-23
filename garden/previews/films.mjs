// What each tool does in its menu preview. `start` sets the scene unseen, each cue is [seconds, action],
// and `look` is x, y, z and radius in the tool's own units: close enough to read on a small tile.
// After a tool changes, film it again: node garden/previews/film.mjs volume-space
export const films = {
  // A block grows into a row, the row into a layer, the layer into a prism: 4 by 3 by 2.
  'volume-space': {
    look: '2.0,1.1,0.8,3.1',
    length: 3.6,
    film: `
      const right = () => key('ArrowRight'), back = () => key('ArrowUp'), up = () => key('ArrowUp', { shiftKey: true });
      return {
        length: 3.6,
        start() {
          key('ArrowDown', { shiftKey: true });
          for (let i = 0; i < 2; i++) key('ArrowDown');
          for (let i = 0; i < 3; i++) key('ArrowLeft');
        },
        cues: [[0.35, right], [0.6, right], [0.85, right], [1.35, back], [1.65, back], [2.2, up]],
      };`,
  },
};
