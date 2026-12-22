// A rigid footprint lives in the XY floor plane. A screen rectangle alone is
// insufficient here: pieces can be offscreen and still occupy the same floor.
import { Vector3 } from 'three';
import { floor } from './room.js';

export function footprint(t, shape = t.api.bounds()) {
  const { root, group } = t;
  const box = shape.clone().applyMatrix4(group.matrix);
  const centre = box.getCenter(new Vector3()).applyMatrix4(root.matrixWorld);
  centre.z = 0;
  const half = box.getSize(new Vector3()).multiplyScalar(0.5);
  const x = new Vector3(1, 0, 0).applyQuaternion(root.quaternion);
  const y = new Vector3(-x.y, x.x, 0);
  const radius = (axis) => Math.abs(axis.dot(x)) * half.x + Math.abs(axis.dot(y)) * half.y;
  // All roots rest at the same floor height. Use the resting span even if
  // a neighbour is still emerging through the floor.
  return { centre, x, y, radius, low: box.min.z, high: box.max.z };
}

function overlaps(a, b, gap = 1.1) {
  const delta = a.centre.clone().sub(b.centre);
  return [a.x, a.y, b.x, b.y].every((axis) => Math.abs(delta.dot(axis)) < a.radius(axis) + b.radius(axis) + gap);
}

function overlapArea(a, b) {
  return (
    Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.top, b.top))
  );
}

// A candidate near an edge can fit with just a slight slide.
function inside(target, size, limit) {
  const margin = size / 2 + 8;
  return 2 * margin < limit ? Math.max(margin, Math.min(limit - margin, target)) : target;
}

function surfaces(t) {
  return t.api.surfaces ?? [t.api.bounds()];
}

// First placement reserves working space. Recall only needs actual clearance:
// an upright board can stand over a ruler, and panning away does not free
// a spot or move a parked tool.
function canReturn(t, others) {
  const bodies = (tool) => (tool.api.solids?.() ?? surfaces(tool)).map((s) => footprint(tool, s));
  const neighbours = others.flatMap(bodies);
  return bodies(t).every((a) => !neighbours.some((b) => a.low < b.high && b.low < a.high && overlaps(a, b, 0)));
}

// Find an unoccupied patch, preferring one that reads clearly from here.
// Candidate poses use translation and rotation only, even for huge models.
export function place(t, others, { camera, controls, atFloor, rect, visible, space, pads = [] }) {
  const W = innerWidth,
    H = innerHeight,
    stacked = W / H < 1.14;
  const screen = { l: 0, r: W, top: 0, b: H };
  // Prefer a view where other instruments keep their own colours. A
  // translucent wall can cover an instrument well above its working end.
  // Only score the overlap on screen. Its floor footprint stays local.
  const projected = (tool, a) => tool.api.wall && a.top > 0 ? { ...a, top: 0, h: a.b } : a;
  const used = others.flatMap((o) => surfaces(o).map((s) => projected(o, rect(o, s)))).filter(visible);
  // The selected tool's buttons sit in a panel pinned top left.
  if (space.panel) used.push(space.panel);
  const occupied = others.flatMap((o) => surfaces(o).map((s) => footprint(o, s))).concat(pads);
  const shapes = surfaces(t);
  const { root } = t;
  function free() {
    return shapes.every((s) => {
      const body = footprint(t, s);
      return !occupied.some((other) => overlaps(body, other));
    });
  }
  // Sampling needs only the two placement matrices. Leave the hundreds
  // of individual pieces alone until the final position is known.
  function updatePose() {
    root.updateWorldMatrix(false, false);
    t.group.updateWorldMatrix(false, false);
  }
  if (t.pose) {
    root.position.set(t.pose.x, t.pose.y, floor);
    root.rotation.z = t.pose.yaw;
    updatePose();
    if (canReturn(t, others)) return;
  }
  const dir = camera.position.clone().sub(controls.target);
  const yaw = Math.atan2(dir.x, -dir.y);
  const right = new Vector3(Math.cos(yaw), Math.sin(yaw), 0);
  const far = new Vector3(-right.y, right.x, 0);
  // A tool that has been out before keeps the heading it was left with.
  const kept = t.pose?.yaw;
  const angle = kept ?? yaw + (['volume-space', 'exponent-understander'].includes(t.id) ? Math.PI / 6 + 0.13 : 0);
  const centre = atFloor(W / 2, H / 2) || new Vector3(controls.target.x, controls.target.y, floor);
  const homes = stacked
    ? [
        [0.5, 0.32],
        [0.5, 0.74],
      ]
    : [
        [0.245, 0.57],
        [0.72, 0.54],
      ];
  if (!others.length && t.api.faceForward) homes.unshift([0.5,0.54]);
  const candidates = [...homes, [0.5, 0.55], [0.5, 0.4]];
  // Search the margins last. On a narrow phone the far end of the
  // floor often has space for one more tool at its true size.
  for (const v of [0.22, 0.32, 0.48, 0.65, 0.77, 0.87, 0.15, 0.085, 0.93])
    for (const u of [0.5, 0.22, 0.78, 0.34, 0.66, 0.12, 0.88]) candidates.push([u, v]);

  let best;
  function consider(a, priority) {
    if (!free()) return;
    const area = a.w * a.h;
    const fraction = visible(a) && Number.isFinite(area) && area > 0 ? overlapArea(a, screen) / area : 0;
    const above = { ...a, top: a.top - space.above, b: a.b + space.below };
    const spill = fraction ? Math.max(0, 12 - a.l, a.r - W + 12, 6 - above.top, above.b - H + 6) : 0;
    const parts = t.api.surfaces ? shapes.map((shape) => rect(t, shape)) : [projected(t, a)];
    let collision = 0;
    for (const part of parts)
      for (const b of used) collision += overlapArea(part, b) / Math.max(1, Math.min(part.w * part.h, b.w * b.h));
    const covered = used.some((b) => overlapArea(above, b) > 0);
    const distance = root.position.distanceTo(centre) / Math.max(1, dir.length());
    const score =
      priority +
      (1 - fraction) * 450 +
      Math.min(100, spill) * 0.38 +
      (covered ? 14 : 0) +
      collision * 600 +
      distance * 4 +
      (fraction === 0 ? 300 : 0);
    if (!best || score < best.score) best = { score, pos: root.position.clone(), angle: root.rotation.z };
  }

  function trySpot(u, v, facing, priority) {
    root.rotation.z = kept ?? (t.board || t.api.faceForward ? yaw : facing - (u - 0.5) * 0.56 * camera.aspect);
    let x = W * u,
      y = H * v;
    for (let n = 0; n < 5; n++) {
      const p = atFloor(x, y);
      if (!p || p.distanceTo(camera.position) > dir.length() * 6) break;
      root.position.set(p.x, p.y, floor);
      updatePose();
      const a = rect(t);
      if (!Number.isFinite(a.x)) break;
      // Correct the projected centre as the perspective changes with depth.
      const dx = inside(W * u, a.w, W) - a.x,
        dy = inside(H * v, a.h, H) - a.y;
      if (n === 4 || Math.hypot(dx, dy) < 2) {
        consider(a, priority);
        break;
      }
      // A board can be deeper than the view. Keep its near edge reachable.
      x += Math.max(-W * 0.22, Math.min(W * 0.22, dx));
      y += Math.max(-H * 0.22, Math.min(H * 0.22, dy));
    }
  }
  for (const [i, [u, v]] of candidates.entries()) {
    trySpot(u, v, angle, i < 2 ? i : 10 + i * 0.1);
    if (best?.score < 5) break;
  }
  // A composite tool can straddle a narrow gap. Try its ruler facing
  // the teacher before resorting to floor beyond the visible edges.
  if (t.api.surfaces && (!best || best.score > 70)) {
    for (let i = 1; i < 20; i++) for (let j = 1; j < 10; j++) trySpot(i / 20, j / 10, yaw, 20);
  }

  // When all the visible floor is in use, walk around the occupied edges
  // instead of making a miniature or moving any of the existing instruments.
  if (!best || best.score > 28) {
    root.rotation.z = angle;
    root.position.set(centre.x, centre.y, floor);
    updatePose();
    const body = footprint(t),
      offset = root.position.clone().sub(body.centre);
    const directions = [right, far, right.clone().negate(), far.clone().negate()];
    consider(rect(t), 32);
    for (const axis of directions) {
      // At least the outermost occupied support in this direction is free.
      for (const b of occupied) {
        const gap = b.radius(axis) + body.radius(axis) + 2;
        root.position.copy(b.centre).add(offset).addScaledVector(axis, gap);
        updatePose();
        consider(rect(t), 26);
      }
    }
  }
  // A large sharing board can be longer than the visible floor. Start
  // at its bank, with the empty plates extending toward the teacher.
  if (best.score > 24 && t.api.bankAnchor) {
    root.rotation.z = kept ?? yaw;
    const anchor = t.api.bankAnchor().applyMatrix4(t.group.matrix).applyQuaternion(root.quaternion);
    const spot = atFloor(W * 0.5, Math.max(H * 0.19, space.above + 10), floor + anchor.z);
    if (spot) {
      root.position.copy(spot).sub(anchor);
      root.position.z = floor;
      updatePose();
      if (free()) {
        best = { pos: root.position.clone(), angle: kept ?? yaw };
      }
    }
  }
  root.rotation.z = best.angle;
  root.position.copy(best.pos);
  root.updateMatrixWorld();
  t.placed = true;
}
