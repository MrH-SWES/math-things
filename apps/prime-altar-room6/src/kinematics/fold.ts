/** Room 6's rigid chain. World Y is up; pins run along Z, toward the viewer. */
export const WIDTH = 0.82;
export const DEPTH = 0.62;
export const PIN_OFFSET = WIDTH / 2 + 0.04;
export const ROOM_NUMBER = 6 as const;
export type RoomFactor = 2 | 3;

export interface Point2 {
  x: number;
  y: number;
}

export interface Pose2 extends Point2 {
  angle: number;
}

export interface FoldSegment extends Pose2 {
  /** Stable bottom-to-top material index. Origin is its original lower center. */
  index: number;
  length: RoomFactor;
}

export interface JointPlan {
  /** One-based: joint 1 joins segments 0 and 1. */
  index: number;
  pinX: number;
  targetAngle: number;
  stage: number;
}

export interface FoldPlan {
  n: typeof ROOM_NUMBER;
  factor: RoomFactor;
  segmentCount: number;
  jointCount: number;
  joints: JointPlan[];
}

export interface FoldJoint extends Pose2 {
  index: number;
  /** angle is relative; parentAngle and childAngle are absolute. */
  parentAngle: number;
  childAngle: number;
}

export interface FoldBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
}

export interface FoldSample {
  factor: RoomFactor;
  progress: number;
  segments: FoldSegment[];
  joints: FoldJoint[];
  bounds: FoldBounds;
}

export interface UnitPose extends Pose2 {
  /** These six IDs never change when the factor partition changes. */
  index: number;
  segmentIndex: number;
}

export function planFold(factor: RoomFactor): FoldPlan {
  if (factor !== 2 && factor !== 3) {
    throw new RangeError('Room 6 accepts only the proper factor heights 2 and 3.');
  }
  const segmentCount = ROOM_NUMBER / factor;
  const jointCount = segmentCount - 1;
  return {
    n: ROOM_NUMBER,
    factor,
    segmentCount,
    jointCount,
    joints: Array.from({ length: jointCount }, (_, offset) => {
      const index = offset + 1;
      const side = index % 2 === 1 ? 1 : -1;
      return {
        index,
        pinX: side * PIN_OFFSET,
        targetAngle: -side * Math.PI,
        stage: jointCount - index,
      };
    }),
  };
}

const PLANS = { 2: planFold(2), 3: planFold(3) };

function clampProgress(progress: number): number {
  if (!Number.isFinite(progress)) throw new RangeError('Fold progress must be finite.');
  return Math.max(0, Math.min(1, progress));
}

/** Monotone easing: zero velocity/acceleration at every mechanical stage boundary. */
export function easeHinge(progress: number): number {
  const t = clampProgress(progress);
  return t === 0 || t === 1 ? t : t * t * t * (t * (6 * t - 15) + 10);
}

/** Exact cardinal trig keeps fully folded/unfolded geometry on its logical grid. */
function rotation(angle: number): { cosine: number; sine: number } {
  const halfTurns = angle / Math.PI;
  if (Number.isInteger(halfTurns)) {
    return { cosine: Math.abs(halfTurns % 2) === 0 ? 1 : -1, sine: 0 };
  }
  return { cosine: Math.cos(angle), sine: Math.sin(angle) };
}

export function transformPoint(pose: Pose2, point: Point2): Point2 {
  const { cosine, sine } = rotation(pose.angle);
  return {
    x: pose.x + cosine * point.x - sine * point.y,
    y: pose.y + sine * point.x + cosine * point.y,
  };
}

export function segmentCorners(segment: FoldSegment): Point2[] {
  return [
    { x: -WIDTH / 2, y: 0 },
    { x: WIDTH / 2, y: 0 },
    { x: WIDTH / 2, y: segment.length },
    { x: -WIDTH / 2, y: segment.length },
  ].map((point) => transformPoint(segment, point));
}

/**
 * The only time-dependent values are joint rotations. A child's origin is
 * obtained from the shared pin, never interpolated toward a target translation.
 * Alternating edge pins keep the already-folded upper chain outside the lower
 * rod's swept half-plane. The 0.08-unit final gap clears the pin knuckles.
 *
 * Reverse by sampling the same function with decreasing progress. There is no
 * separate unspool trajectory and therefore no integration drift or pose cache.
 */
export function sampleFold(factor: RoomFactor, progress: number): FoldSample {
  const plan = PLANS[factor];
  if (!plan) throw new RangeError('Room 6 accepts only factor heights 2 and 3.');
  const normalized = clampProgress(progress);
  const segments: FoldSegment[] = [{ index: 0, x: 0, y: 0, angle: 0, length: factor }];
  const joints: FoldJoint[] = [];

  for (const joint of plan.joints) {
    const parent = segments[joint.index - 1];
    const stageProgress = normalized * plan.jointCount - joint.stage;
    const angle = joint.targetAngle * easeHinge(stageProgress);
    const childAngle = parent.angle + angle;
    const pin = transformPoint(parent, { x: joint.pinX, y: factor });
    const localPin = transformPoint({ x: 0, y: 0, angle: childAngle }, { x: joint.pinX, y: 0 });
    segments.push({
      index: joint.index,
      x: pin.x - localPin.x,
      y: pin.y - localPin.y,
      angle: childAngle,
      length: factor,
    });
    joints.push({ ...pin, index: joint.index, angle, parentAngle: parent.angle, childAngle });
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const segment of segments) {
    for (const point of segmentCorners(segment)) {
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      minY = Math.min(minY, point.y);
      maxY = Math.max(maxY, point.y);
    }
  }
  return {
    factor,
    progress: normalized,
    segments,
    joints,
    bounds: { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY },
  };
}

/** Renderer binds these poses to six persistent unit meshes; no mesh respawning. */
export function getUnitPoses(factor: RoomFactor, progress: number): UnitPose[] {
  const { segments } = sampleFold(factor, progress);
  return Array.from({ length: ROOM_NUMBER }, (_, index) => {
    const segmentIndex = Math.floor(index / factor);
    const segment = segments[segmentIndex];
    const center = transformPoint(segment, { x: 0, y: index % factor + 0.5 });
    return { index, segmentIndex, ...center, angle: segment.angle };
  });
}
