import { describe, expect, it } from 'vitest';
import { foldDuration, ROOM_TIMING } from '../src/animation/director';
import { RoomMachine, type StoragePort } from '../src/game-state/machine';
import {
  captureEvidence, initialEvidence, partitionRoom6, pieceCount, restoreEvidence,
  SAVE_KEY, serializeEvidence, type RoomFactor,
} from '../src/math-core/room';

function storage(): StoragePort & { writes: number } {
  const data = new Map<string, string>();
  return {
    writes: 0,
    getItem(key) { return data.get(key) ?? null; },
    setItem(key, value) { this.writes += 1; data.set(key, value); },
  };
}

function fold(machine: RoomMachine, factor: RoomFactor) {
  expect(machine.dispatch({ type: 'arm', factor })).toBe(true);
  expect(machine.dispatch({ type: 'commit' })).toBe(true);
  machine.tick(20);
}

function unspool(machine: RoomMachine) {
  expect(machine.dispatch({ type: 'unspool' })).toBe(true);
  expect(machine.dispatch({ type: 'commit' })).toBe(true);
  machine.tick(20);
}

describe('Room 6 mathematical evidence', () => {
  it.each([2, 3] as const)('partitions all six unit intervals at %i, once each', (factor) => {
    const pieces = partitionRoom6(factor);
    expect(pieces).toHaveLength(6 / factor);
    expect(pieces.reduce((sum, piece) => sum + piece.height, 0)).toBe(6);
    expect(pieces.flatMap((piece) => Array.from({ length: factor }, (_, i) => piece.unitStart + i))).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('rejects a boundary, nonfactor, fraction, and nonfinite value', () => {
    for (const factor of [1, 4, 5, 6, 2.5, NaN, Infinity]) expect(() => pieceCount(factor as RoomFactor)).toThrow(RangeError);
  });

  it('records constructed height alone and preserves stable factor order', () => {
    expect(captureEvidence(initialEvidence(), 2)).toEqual([1, 2, 6]);
    const second = captureEvidence(captureEvidence(initialEvidence(), 3), 2);
    expect(second).toEqual([1, 2, 3, 6]);
    expect(captureEvidence(second, 2)).toEqual(second);
  });

  it('recovers valid evidence but rejects corruption and foreign state', () => {
    expect(restoreEvidence(serializeEvidence([1, 3, 6]))).toEqual([1, 3, 6]);
    const valid = { version: 1, room: 6, mode: 'factor', discoveredFactors: [1, 2, 6] };
    for (const invalid of [null, '{', 'null', '[]', JSON.stringify({ ...valid, version: 2 }), JSON.stringify({ ...valid, room: 8 }), JSON.stringify({ ...valid, discoveredFactors: [1, 2, 4, 6] })]) {
      expect(restoreEvidence(invalid)).toEqual([1, 6]);
    }
    expect(restoreEvidence(JSON.stringify({ ...valid, discoveredFactors: [3, 3, 2] }))).toEqual([1, 2, 3, 6]);
  });
});

describe('Room 6 state machine', () => {
  it('rejects illegal transitions and all nonfactor hinge commands', () => {
    const machine = new RoomMachine();
    for (const command of [{ type: 'unspool' }, { type: 'commit' }, { type: 'cancel' }, { type: 'preview', amount: 1 }] as const) expect(machine.dispatch(command)).toBe(false);
    for (const factor of [0, 1, 4, 5, 6, NaN]) expect(machine.dispatch({ type: 'arm', factor })).toBe(false);
    machine.dispatch({ type: 'arm', factor: 2 });
    machine.dispatch({ type: 'commit' });
    expect(machine.dispatch({ type: 'arm', factor: 3 })).toBe(false);
    expect(machine.dispatch({ type: 'unspool' })).toBe(false);
    expect(machine.snapshot.factor).toBe(2);
  });

  it('allows continuous beginning gestures and continuous cancellation to each origin', () => {
    const machine = new RoomMachine();
    machine.dispatch({ type: 'arm', factor: 2 });
    machine.dispatch({ type: 'preview', amount: 0.5 });
    expect(machine.snapshot.progress).toBeCloseTo(ROOM_TIMING.previewTravel * 0.5);
    const preview = machine.snapshot.progress;
    machine.tick(1);
    expect(machine.snapshot.progress).toBe(preview);
    machine.dispatch({ type: 'cancel' });
    expect(machine.snapshot.progress).toBe(preview);
    machine.tick(0.03);
    expect(machine.snapshot.progress).toBeGreaterThan(0);
    expect(machine.snapshot.progress).toBeLessThan(preview);
    machine.tick(1);
    expect(machine.snapshot.phase).toBe('standing');
    expect(machine.snapshot.discovered).toEqual([1, 6]);
    fold(machine, 2);
    machine.dispatch({ type: 'unspool' });
    machine.dispatch({ type: 'preview', amount: 1 });
    const reversePreview = machine.snapshot.progress;
    machine.dispatch({ type: 'cancel' });
    expect(machine.snapshot.progress).toBe(reversePreview);
    machine.tick(0.05);
    expect(machine.snapshot.progress).toBeGreaterThan(reversePreview);
    expect(machine.snapshot.progress).toBeLessThan(1);
    machine.tick(1);
    expect(machine.snapshot.phase).toBe('folded');
    expect(machine.snapshot.progress).toBe(1);
  });

  it.each([2, 3] as const)('returns through precisely the same progress scalar for factor %i', (factor) => {
    const forward = new RoomMachine();
    forward.dispatch({ type: 'arm', factor });
    forward.dispatch({ type: 'commit' });
    forward.tick(foldDuration(factor) * 0.37);
    const reverse = new RoomMachine();
    fold(reverse, factor);
    reverse.dispatch({ type: 'unspool' });
    reverse.dispatch({ type: 'commit' });
    reverse.tick(foldDuration(factor) * 0.63);
    expect(reverse.snapshot.progress).toBeCloseTo(forward.snapshot.progress, 14);
    reverse.tick(20);
    expect(reverse.snapshot).toMatchObject({ phase: 'standing', factor: null, progress: 0 });
  });

  it('commits evidence only on specimen seating, once, and survives reload', () => {
    const local = storage();
    const machine = new RoomMachine({ storage: local });
    machine.dispatch({ type: 'arm', factor: 2 });
    machine.dispatch({ type: 'commit' });
    machine.tick(foldDuration(2) + ROOM_TIMING.settle + ROOM_TIMING.capture * 0.5);
    expect(machine.snapshot.phase).toBe('capturing');
    expect(machine.snapshot.discovered).toEqual([1, 6]);
    expect(local.writes).toBe(0);
    machine.tick(20);
    expect(machine.snapshot.discovered).toEqual([1, 2, 6]);
    expect(machine.drainEvents().filter((event) => event.name === 'factor.capture')).toHaveLength(1);
    expect(local.writes).toBe(1);
    unspool(machine);
    fold(machine, 2);
    expect(machine.drainEvents().filter((event) => event.name === 'factor.capture')).toHaveLength(0);
    expect(local.writes).toBe(1);
    expect(new RoomMachine({ storage: local }).snapshot).toMatchObject({ phase: 'standing', factor: null, progress: 0, discovered: [1, 2, 6] });
    expect(local.getItem(SAVE_KEY)).toBeTruthy();
  });

  it('keeps evidence operational when browser persistence is unavailable', () => {
    const unavailable: StoragePort = { getItem() { throw Error('blocked'); }, setItem() { throw Error('quota'); } };
    const machine = new RoomMachine({ storage: unavailable });
    fold(machine, 3);
    expect(machine.snapshot.discovered).toEqual([1, 3, 6]);
  });

  it('is stable through 20 cycles and emits each cascade stage once per traversal', () => {
    const machine = new RoomMachine();
    for (let i = 0; i < 20; i += 1) {
      fold(machine, 2);
      expect(machine.drainEvents().filter((event) => event.name === 'fold.segment').map((event) => event.segment)).toEqual([0, 1]);
      unspool(machine);
      expect(machine.drainEvents().filter((event) => event.name === 'unspool.segment').map((event) => event.segment)).toEqual([1, 0]);
      expect(machine.snapshot).toMatchObject({ phase: 'standing', factor: null, progress: 0, captureProgress: 0, discovered: [1, 2, 6] });
    }
  });

  it('reduces duration without bypassing physical states and ignores invalid clock deltas', () => {
    const machine = new RoomMachine({ reducedMotion: true });
    machine.dispatch({ type: 'arm', factor: 3 });
    machine.dispatch({ type: 'commit' });
    for (const delta of [NaN, Infinity, -1, 0]) machine.tick(delta);
    expect(machine.snapshot.progress).toBe(0);
    machine.tick(foldDuration(3, true) / 2);
    expect(machine.snapshot.phase).toBe('folding');
    expect(machine.snapshot.progress).toBeCloseTo(0.5);
  });

  it.each([2, 3] as const)('is independent of frame pacing across settle and capture for factor %i', (factor) => {
    const coarse = new RoomMachine();
    const fine = new RoomMachine();
    for (const machine of [coarse, fine]) {
      machine.dispatch({ type: 'arm', factor });
      machine.dispatch({ type: 'preview', amount: 0.72 });
      machine.dispatch({ type: 'commit' });
    }
    coarse.tick(10);
    // Alternating 60/30-ish Hz frame pacing, with exact total elapsed time.
    let elapsed = 0;
    for (let index = 0; elapsed < 10; index += 1) {
      const delta = Math.min(index % 2 ? 1 / 30 : 1 / 60, 10 - elapsed);
      fine.tick(delta);
      elapsed += delta;
    }
    expect(fine.snapshot).toEqual(coarse.snapshot);
    expect(fine.drainEvents()).toEqual(coarse.drainEvents());
  });

  it('blocks a competing gesture throughout settle/capture and preserves the active factor', () => {
    const machine = new RoomMachine();
    machine.dispatch({ type: 'arm', factor: 3 });
    machine.dispatch({ type: 'commit' });
    machine.tick(foldDuration(3));
    expect(machine.snapshot.phase).toBe('settling');
    for (let step = 0; step < 2; step += 1) {
      for (const command of [{ type: 'arm', factor: 2 }, { type: 'unspool' }, { type: 'cancel' }, { type: 'commit' }, { type: 'preview', amount: 1 }] as const) {
        expect(machine.dispatch(command)).toBe(false);
      }
      expect(machine.snapshot.factor).toBe(3);
      expect(machine.snapshot.progress).toBe(1);
      machine.tick(ROOM_TIMING.settle);
    }
    machine.tick(20);
    expect(machine.snapshot.discovered).toEqual([1, 3, 6]);
  });

  it('an abandoned zero-distance grasp returns without recording or replaying ceremony', () => {
    const machine = new RoomMachine();
    machine.dispatch({ type: 'arm', factor: 2 });
    machine.dispatch({ type: 'cancel' });
    machine.tick(0.016);
    expect(machine.snapshot).toMatchObject({ phase: 'standing', progress: 0, factor: null, discovered: [1, 6] });
    expect(machine.drainEvents().map((event) => event.name)).toEqual(['hinge.engage']);
    fold(machine, 2);
    machine.drainEvents();
    machine.dispatch({ type: 'unspool' });
    machine.dispatch({ type: 'cancel' });
    machine.tick(0.016);
    expect(machine.snapshot).toMatchObject({ phase: 'folded', progress: 1, factor: 2, discovered: [1, 2, 6] });
    expect(machine.drainEvents().map((event) => event.name)).toEqual(['hinge.engage']);
  });
});
