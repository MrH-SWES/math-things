import type { RoomFactor } from '../math-core/room';

/** Seconds. The forward/reverse paths share one clock and one pose parameter. */
export const ROOM_TIMING = Object.freeze({
  fold2: 3.5,
  fold3: 2.65,
  settle: 0.44,
  capture: 1.35,
  previewTravel: 0.09,
  returnPreview: 0.3,
  reducedDurationScale: 0.78,
});

export type MotionEventName =
  | 'hinge.engage' | 'fold.segment' | 'unspool.segment'
  | 'fold.settle' | 'factor.capture' | 'unspool.settle';

export interface MotionEvent {
  readonly name: MotionEventName;
  readonly factor: RoomFactor;
  readonly segment?: number;
}

export function foldDuration(factor: RoomFactor, reducedMotion = false): number {
  return (factor === 2 ? ROOM_TIMING.fold2 : ROOM_TIMING.fold3)
    * (reducedMotion ? ROOM_TIMING.reducedDurationScale : 1);
}

export function clampProgress(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

/** Positive derivative through the middle, zero velocity/acceleration at rest. */
export function smootherstep(value: number): number {
  const t = clampProgress(value);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Capture is a separate specimen movement, never a replacement of rod matter. */
export function capturePose(progress: number) {
  const p = clampProgress(progress);
  return {
    reveal: smootherstep(p / 0.2),
    flight: smootherstep((p - 0.15) / 0.7),
    seat: smootherstep((p - 0.86) / 0.14),
  };
}

export function crossedSegments(factor: RoomFactor, before: number, after: number): number[] {
  const starts = factor === 2 ? [0, 0.5] : [0];
  if (after > before) return starts.flatMap((start, index) => start > before && start <= after ? [index] : []);
  if (after < before) return starts.flatMap((start, index) => start > after && start <= before ? [Math.max(0, index - 1)] : []).reverse();
  return [];
}
