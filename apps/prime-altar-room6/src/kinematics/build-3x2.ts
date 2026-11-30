import { easeHinge, PIN_OFFSET, transformPoint, type Pose2 } from './fold';

/** Deliberately only 3 × 2. This is not a Build-room product/state system. */
export const BUILD_3X2 = Object.freeze({
  height: 3,
  duration: 2.6,
  revealEnd: .12,
  hingeEnd: .84,
});

function clamp(value: number): number {
  if (!Number.isFinite(value)) throw new RangeError('Build proof progress must be finite.');
  return Math.max(0, Math.min(1, value));
}

export function sampleBuildThreeByTwo(progress: number) {
  const p = clamp(progress);
  const turn = easeHinge((p - BUILD_3X2.revealEnd) / (BUILD_3X2.hingeEnd - BUILD_3X2.revealEnd));
  const angle = -Math.PI * (1 - turn);
  const hinge = { x: PIN_OFFSET, y: BUILD_3X2.height };
  const localPin = transformPoint({ x: 0, y: 0, angle }, { x: PIN_OFFSET, y: 0 });
  const original: Pose2 = { x: 0, y: 0, angle: 0 };
  const copy: Pose2 = { x: hinge.x - localPin.x, y: hinge.y - localPin.y, angle };
  const reveal = easeHinge(p / BUILD_3X2.revealEnd);
  // Matter cannot solidify while the joint is still moving.
  const solidity = easeHinge((p - BUILD_3X2.hingeEnd) / (1 - BUILD_3X2.hingeEnd));
  return {
    progress: p, original, copy, hinge, solidity,
    visible: p > 0,
    opacity: reveal * (.32 + .68 * solidity),
    phase: p === 0 ? 'three' : p < BUILD_3X2.revealEnd ? 'revealing'
      : p < BUILD_3X2.hingeEnd ? 'hinging' : p < 1 ? 'solidifying' : 'six',
  };
}

/** One reversible coordinate, not separate forward/undo animations or pose caches. */
export class BuildThreeByTwoTimeline {
  private progress = 0;
  private destination: 0 | 1 = 0;

  get sample() { return sampleBuildThreeByTwo(this.progress); }
  get placed() { return this.destination === 1; }
  placeTwo() { this.destination = 1; }
  removeTwo() { this.destination = 0; }
  seek(progress: number) { this.progress = clamp(progress); }

  advance(seconds: number) {
    if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Elapsed time must be finite and nonnegative.');
    const distance = seconds / BUILD_3X2.duration;
    this.progress = this.destination > this.progress
      ? Math.min(this.destination, this.progress + distance)
      : Math.max(this.destination, this.progress - distance);
  }
}
