// Lay one tool against another so their anchors meet (Will, Dec 19: "Tools stack at zero";
// Dec 20: "snap to zero (or pivot) if two apps get close", "or pivot to zero").
//
// Each anchor is a zero (front-left of a grid, bar, ruler or line) or a pivot (the middle of a
// dial, protractor, balance or jig); see anchors.js. Let go of a tool near another, turned the same
// way, and it slides until the anchors line up across the floor and the two rest edge to edge, one in
// front of the other. A number line on the floor lies in front of a standing Array Board; the
// Protractor stands in front of The Dial, centre on centre. Nothing is ever scaled: one Garden unit
// stays one, so marks line up only because they are the same size (one unit is 10 cm).
//
// Pure math on positions, headings and root-local boxes.
import { wrapPi } from './yaw-snap.js';

export const REACH = 2; // Garden units (20 cm): how close the anchors, and the facing edges, must be
// Put a picker-launched tool in front of the entire group, not on top of
// whichever tool happened to take the seat first. The base sets the anchor.
export function inFrontOf(moving, base, group) {
  const c = Math.cos(base.yaw), s = Math.sin(base.yaw);
  const left = base.anchor - moving.anchor;
  const front = Math.min(...group.map((o) =>
    -s * (o.pos.x - base.pos.x) + c * (o.pos.y - base.pos.y) + o.box.min.y,
  )) - moving.box.max.y;
  return { x: base.pos.x + c * left - s * front, y: base.pos.y + s * left + c * front, yaw: base.yaw };
}

export const TURN = (8 * Math.PI) / 180; // headings this close count as the same way

// Each tool: { pos: {x, y} root position on the floor, yaw, box: {min:{x,y}, max:{x,y}} the tool's
// box in its root's frame, anchor: x of its anchor in its root's frame }.
// Returns { x, y, yaw, side, index } for the moving tool's root (index: which of `others` it lies
// against), or null when nothing is near enough.
export function layAgainst(moving, others) {
  let best = null;
  others.forEach((o, index) => {
    if (!o) return;
    const turn = wrapPi(moving.yaw - o.yaw);
    if (Math.abs(turn) > TURN) return;
    // The moving tool, turned onto the other's heading, seen in the other's root frame.
    const c = Math.cos(o.yaw),
      s = Math.sin(o.yaw);
    const wx = moving.pos.x - o.pos.x,
      wy = moving.pos.y - o.pos.y;
    const dx = c * wx + s * wy,
      dy = -s * wx + c * wy;
    const along = o.anchor - (dx + moving.anchor);
    if (Math.abs(along) > REACH) return;
    const front = dy + (moving.box.min.y + moving.box.max.y) / 2 < (o.box.min.y + o.box.max.y) / 2;
    const across = front ? o.box.min.y - (dy + moving.box.max.y) : o.box.max.y - (dy + moving.box.min.y);
    if (Math.abs(across) > REACH) return;
    const cost = Math.abs(along) + Math.abs(across);
    if (best && best.cost <= cost) return;
    best = { cost, index, x: moving.pos.x + c * along - s * across, y: moving.pos.y + s * along + c * across, yaw: o.yaw, side: front ? 'front' : 'back' };
  });
  return best && { x: best.x, y: best.y, yaw: best.yaw, side: best.side, index: best.index };
}
