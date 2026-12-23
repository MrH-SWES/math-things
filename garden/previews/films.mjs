// What each tool does in its menu picture and its loop. The films are in films/, a file for each menu group.
// After a tool changes, film it again: node garden/previews/film.mjs volume-space
//   look    [x, y, z, radius] in the tool's own units: close enough to read on a small tile.
//           Or [[seconds, x, y, z, radius], ...] for a view that travels.
//   from    [degrees round to the right, degrees up]: where the camera stands. [-30, 36] unless it says otherwise.
//   length  seconds in one time round.
//   still   the second that makes the menu's still picture, usually the result.
//   pace    2 plays a slow machine at twice its speed. Leave it out for a tool that can keep up.
//   follow  2 lets the camera fly, over 2 seconds, to the view the tool itself asks the room for (ctx.frame).
//   screen  252 films as if on a screen 252 pixels wide, for a tool whose numbers are a fixed size on the glass.
//   labels  '#labels' draws the numbers a tool lays over its pieces as HTML.
//   act     what happens: start() sets the scene unseen, then each cue is [second, what to do] or
//           [second, what to do, how long it takes]. stage.js says what a film can do.
import { machines } from './films/machines.mjs';
import { measuring } from './films/measuring.mjs';
import { numberLines } from './films/number-lines.mjs';
import { boards } from './films/boards-and-frames.mjs';
import { baseTen } from './films/base-ten.mjs';
import { fractions } from './films/fractions.mjs';
import { geometry } from './films/geometry.mjs';
import { data } from './films/data-and-chance.mjs';
import { upper } from './films/upper-garden.mjs';
export const films = { ...machines, ...measuring, ...numberLines, ...boards, ...baseTen, ...fractions, ...geometry, ...data, ...upper };
