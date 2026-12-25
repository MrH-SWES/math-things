// What stands in the Games place, from left to right. Each row is one thing on the floor.
//   id, name   the name is what a screen reader says; nothing in the room is labelled
//   load       brings its module, which exports mount(ctx), like a Garden tool (garden/README.md)
//   seats      who may play: keys of SEATS in players.js. None: it isn't a game, just a thing to mess with
//   door       a page of its own. Tapping the thing opens that page instead of leaning in. Chess will use this:
//                { id: 'chess', name: 'Chess', door: '../chess/', load: () => import('./chess-door.js') }
//              where chess-door.js mounts the board as it looks from across the room, with bounds() and nothing else.
// Everybody shares one screen, so nothing here may ask a player to hide something on it. A finished game that does is
// kept in stored.js, out of the room, for a day when there are two screens.
export const roster = [
  { id: 'five-dice', name: 'Five Dice', load: () => import('./five-dice.js'), seats: ['alone', 'two', 'three', 'four', 'five', 'six'] },
  { id: 'four-in-a-row', name: 'Four in a Row', load: () => import('./four-in-a-row.js'), seats: ['two'] },
  { id: 'prime-race', name: 'Prime Race', load: () => import('./prime-race.js'), seats: ['two', 'three', 'four'] },
  { id: 'secret-rule', name: 'Secret Rule', load: () => import('./secret-rule.js'), seats: ['alone', 'two', 'three', 'four'] },
  { id: 'go', name: 'Go', load: () => import('./go.js'), seats: ['two'] },
  { id: 'product', name: 'Product Game', load: () => import('./product.js'), seats: ['two'] },
  { id: 'box', name: 'Shut the Box', load: () => import('./box.js'), seats: ['alone', 'two', 'three', 'four', 'five', 'six'] },
  { id: 'mancala', name: 'Mancala', load: () => import('./mancala.js'), seats: ['two'] },
  { id: 'alike', name: 'Four Alike', load: () => import('./alike.js'), seats: ['two'] },
  { id: 'nim', name: 'Nim', load: () => import('./nim.js'), seats: ['two'] },
  { id: 'puzzle-cube', name: 'Puzzle Cube', load: () => import('../../garden/tools/puzzle-cube.js') },
];
