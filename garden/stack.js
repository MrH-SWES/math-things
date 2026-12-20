// Several tools on one dock seat (Will, Dec 19-20). The first tool seated is the base; tools laid
// against it, anchor to anchor, ride along at the same place relative to it, the way a number line
// on the floor stays in front of a standing Array Board when the board's dock moves. Translation and
// heading only: nothing is scaled.

// A member's pose in its base's root frame.
export function relative(base, member) {
  const c = Math.cos(base.yaw),
    s = Math.sin(base.yaw);
  const dx = member.x - base.x,
    dy = member.y - base.y;
  return { x: c * dx + s * dy, y: -s * dx + c * dy, yaw: member.yaw - base.yaw };
}
// Back to the floor, from the base's pose.
export function place(base, rel) {
  const c = Math.cos(base.yaw),
    s = Math.sin(base.yaw);
  return { x: base.x + c * rel.x - s * rel.y, y: base.y + s * rel.x + c * rel.y, yaw: base.yaw + rel.yaw };
}
// One pad around everything in the stack: footprints are { centre:{x,y}, radius(axis) } as
// placement.js makes them; the pad's axes follow the base's heading. Returns the union's centre on
// the floor and its full width and depth.
export function union(footprints, yaw) {
  const axis = (x, y) => ({ x, y, z: 0, dot: (v) => x * v.x + y * v.y });
  const ax = axis(Math.cos(yaw), Math.sin(yaw)),
    ay = axis(-Math.sin(yaw), Math.cos(yaw));
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const f of footprints) {
    const u = f.centre.x * ax.x + f.centre.y * ax.y,
      v = f.centre.x * ay.x + f.centre.y * ay.y;
    const ru = f.radius(ax),
      rv = f.radius(ay);
    x0 = Math.min(x0, u - ru);
    x1 = Math.max(x1, u + ru);
    y0 = Math.min(y0, v - rv);
    y1 = Math.max(y1, v + rv);
  }
  const mu = (x0 + x1) / 2,
    mv = (y0 + y1) / 2;
  return { centre: { x: mu * ax.x + mv * ay.x, y: mu * ax.y + mv * ay.y }, width: x1 - x0, depth: y1 - y0 };
}
