import { describe, expect, it } from 'vitest';
import {
  WIDTH, PIN_OFFSET, easeHinge, getUnitPoses, planFold,
  sampleFold, segmentCorners, transformPoint,
  type FoldSegment, type Point2, type RoomFactor,
} from '../src/kinematics/fold';

const FACTORS: RoomFactor[] = [2, 3];

function distance(a: Point2, b: Point2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Independent convex SAT test; touching edges are permitted, penetration is not. */
function penetrates(a: FoldSegment, b: FoldSegment): boolean {
  const first = segmentCorners(a);
  const second = segmentCorners(b);
  for (const polygon of [first, second]) {
    for (let index = 0; index < polygon.length; index++) {
      const start = polygon[index];
      const end = polygon[(index + 1) % polygon.length];
      const length = distance(start, end);
      const normal = { x: -(end.y - start.y) / length, y: (end.x - start.x) / length };
      const project = (p: Point2) => p.x * normal.x + p.y * normal.y;
      const pa = first.map(project);
      const pb = second.map(project);
      if (Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) <= 1e-9) {
        return false;
      }
    }
  }
  return true;
}

describe.each(FACTORS)('Room 6 folding at %i', (factor) => {
  it('partitions exactly six units and rejects unsupported factor heights', () => {
    const plan = planFold(factor);
    expect(plan.segmentCount * factor).toBe(6);
    expect(plan.jointCount).toBe(plan.segmentCount - 1);
    for (const illegal of [0, 1, 4, 5, 6, 7, 2.5, NaN]) {
      expect(() => planFold(illegal as RoomFactor)).toThrow(RangeError);
    }
  });

  it('begins at an exact single standing six with persistent material IDs', () => {
    expect(getUnitPoses(factor, 0).map(({ index, x, y, angle }) => ({ index, x, y, angle })))
      .toEqual(Array.from({ length: 6 }, (_, index) => ({ index, x: 0, y: index + 0.5, angle: 0 })));
    expect(sampleFold(factor, 0).bounds.height).toBe(6);
  });

  it('settles as equal upright columns on the exact altar plane', () => {
    const { segments, bounds } = sampleFold(factor, 1);
    expect(segments).toHaveLength(6 / factor);
    expect(bounds.minY).toBe(0);
    expect(bounds.maxY).toBe(factor);
    segments.forEach((segment, index) => {
      const center = transformPoint(segment, { x: 0, y: factor / 2 });
      expect(center.x).toBeCloseTo(index * 2 * PIN_OFFSET, 14);
      expect(center.y).toBe(factor / 2);
      expect(segment.angle).toBe(index % 2 === 0 ? 0 : -Math.PI);
      const corners = segmentCorners(segment);
      expect(Math.min(...corners.map((p) => p.y))).toBe(0);
      expect(Math.max(...corners.map((p) => p.y))).toBe(factor);
    });
    expect(bounds.width).toBeCloseTo(WIDTH + (segments.length - 1) * 2 * PIN_OFFSET, 14);
  });

  it('keeps all rigid section pairs disjoint and all material above the altar throughout the sweep', () => {
    for (let step = 0; step <= 2400; step++) {
      const { segments, bounds } = sampleFold(factor, step / 2400);
      expect(bounds.minY, `floor at ${step}`).toBeGreaterThanOrEqual(-1e-9);
      for (let a = 0; a < segments.length; a++) {
        for (let b = a + 1; b < segments.length; b++) {
          expect(penetrates(segments[a], segments[b]), `segments ${a},${b}, step ${step}`).toBe(false);
        }
      }
    }
  });

  it('preserves shared hinge positions and rigid section lengths throughout both directions', () => {
    const plan = planFold(factor);
    for (let step = 0; step <= 1000; step++) {
      const sample = sampleFold(factor, step / 1000);
      for (const joint of sample.joints) {
        const pinX = plan.joints[joint.index - 1].pinX;
        const parent = sample.segments[joint.index - 1];
        const child = sample.segments[joint.index];
        expect(distance(joint, transformPoint(parent, { x: pinX, y: factor }))).toBeLessThan(1e-12);
        expect(distance(joint, transformPoint(child, { x: pinX, y: 0 }))).toBeLessThan(1e-12);
      }
      for (const segment of sample.segments) {
        expect(distance(segment, transformPoint(segment, { x: 0, y: factor }))).toBeCloseTo(factor, 12);
      }
    }
  });

  it('unspools over the identical path and restores the exact original pose after twenty cycles', () => {
    const forward = Array.from({ length: 101 }, (_, index) => sampleFold(factor, index / 100));
    for (let cycle = 0; cycle < 20; cycle++) {
      for (let index = 100; index >= 0; index--) {
        expect(sampleFold(factor, index / 100)).toEqual(forward[index]);
      }
    }
    expect(sampleFold(factor, 0)).toEqual(forward[0]);
  });

  it('is continuous at stage boundaries and only moves the active joint', () => {
    const plan = planFold(factor);
    for (let stage = 0; stage < plan.jointCount; stage++) {
      const sample = sampleFold(factor, (stage + 0.4) / plan.jointCount);
      for (const jointPlan of plan.joints) {
        const angle = sample.joints[jointPlan.index - 1].angle;
        if (jointPlan.stage > stage) expect(Math.abs(angle)).toBe(0);
        if (jointPlan.stage < stage) expect(angle).toBe(jointPlan.targetAngle);
        if (jointPlan.stage === stage) {
          expect(Math.abs(angle)).toBeGreaterThan(0);
          expect(Math.abs(angle)).toBeLessThan(Math.PI);
        }
      }
      const boundary = (stage + 1) / plan.jointCount;
      const before = getUnitPoses(factor, boundary - 1e-6);
      const after = getUnitPoses(factor, boundary + 1e-6);
      before.forEach((unit, index) => expect(distance(unit, after[index])).toBeLessThan(1e-9));
    }
  });
});

it('folds the upper 2-unit section first to the left, then carries the upper assembly to the right', () => {
  const half = sampleFold(2, 0.5);
  expect(half.joints[0].angle).toBe(-0);
  expect(half.joints[1].angle).toBe(Math.PI);
  expect(transformPoint(half.segments[2], { x: 0, y: 1 })).toEqual({ x: -2 * PIN_OFFSET, y: 3 });
  expect(sampleFold(2, 1).joints.map((j) => j.angle)).toEqual([-Math.PI, Math.PI]);
});

it('clamps finite gesture progress and rejects non-finite input', () => {
  expect(sampleFold(2, -0.2)).toEqual(sampleFold(2, 0));
  expect(sampleFold(3, 1.2)).toEqual(sampleFold(3, 1));
  for (const value of [NaN, Infinity, -Infinity]) {
    expect(() => sampleFold(2, value)).toThrow(RangeError);
  }
  expect(easeHinge(0)).toBe(0);
  expect(easeHinge(1)).toBe(1);
  let previous = 0;
  for (let index = 0; index <= 1000; index++) {
    const next = easeHinge(index / 1000);
    expect(next).toBeGreaterThanOrEqual(previous);
    previous = next;
  }
});
