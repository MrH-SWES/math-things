// Lay one flat tool against another, zero to zero (Will, Dec 19: "Tools stack at zero").
//
// A tool that knows where its zero is exports `zero()`, a point in its own local units. Grids,
// blocks, bars and rulers keep zero at the front-left, so a meter stick dropped near the Number
// Line, turned the same way, slides until its 0 sits under the line's 0 and its long edge rests
// against the line's front or back edge. Nothing is ever scaled: one Garden unit stays one, so the
// marks line up only because they are the same size (one unit is 10 cm, the unit cube a litre).
//
// Pure math on positions, headings and local boxes; Three.js only for vectors. Upright boards and
// tilted beds are not laid against anything.
import { wrapPi } from './yaw-snap.js';

export const REACH = 2; // Garden units (20 cm): how close zero, and the facing edges, must already be
export const TURN = (8 * Math.PI) / 180; // headings this close count as the same way

// Each tool: { pos: {x, y} root position on the floor, yaw, offset: {x, y} the group's position
// inside its root, box: {min:{x,y}, max:{x,y}} local bounds, zero: {x} local zero }.
// Returns { x, y, yaw } for the moving tool's root, or null when nothing is near enough.
export function layAgainst(moving, others) {
  let best = null;
  for (const o of others) {
    const turn = wrapPi(moving.yaw - o.yaw);
    if (Math.abs(turn) > TURN) continue;
    // The moving tool, turned onto the other's heading, seen in the other's local frame.
    const c = Math.cos(o.yaw),
      s = Math.sin(o.yaw);
    const wx = moving.pos.x - o.pos.x,
      wy = moving.pos.y - o.pos.y;
    const dx = c * wx + s * wy + moving.offset.x - o.offset.x,
      dy = -s * wx + c * wy + moving.offset.y - o.offset.y;
    const along = o.zero.x - (dx + moving.zero.x);
    if (Math.abs(along) > REACH) continue;
    const front = dy + (moving.box.min.y + moving.box.max.y) / 2 < (o.box.min.y + o.box.max.y) / 2;
    const across = front ? o.box.min.y - (dy + moving.box.max.y) : o.box.max.y - (dy + moving.box.min.y);
    if (Math.abs(across) > REACH) continue;
    const cost = Math.abs(along) + Math.abs(across);
    if (best && best.cost <= cost) continue;
    best = { cost, x: moving.pos.x + c * along - s * across, y: moving.pos.y + s * along + c * across, yaw: o.yaw, side: front ? 'front' : 'back' };
  }
  return best && { x: best.x, y: best.y, yaw: best.yaw, side: best.side };
}
