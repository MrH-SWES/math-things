import {
  captureEvidence, initialEvidence, isRoomFactor, restoreEvidence, SAVE_KEY,
  serializeEvidence, type EvidenceFactor, type RoomFactor,
} from '../math-core/room';
import {
  clampProgress, crossedSegments, foldDuration, ROOM_TIMING, type MotionEvent,
} from '../animation/director';

export type RoomPhase = 'standing' | 'armed' | 'folding' | 'settling' | 'capturing' | 'folded' | 'unspooling';
export interface RoomSnapshot {
  readonly phase: RoomPhase;
  readonly factor: RoomFactor | null;
  readonly progress: number;
  readonly captureProgress: number;
  readonly discovered: readonly EvidenceFactor[];
  readonly gesture: 'fold' | 'unspool' | null;
}
export type RoomCommand =
  | { type: 'arm'; factor: number }
  | { type: 'preview'; amount: number }
  | { type: 'commit' } | { type: 'cancel' } | { type: 'unspool' };

export interface StoragePort {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Explicit interaction state, isolated from renderer and the browser clock. */
export class RoomMachine {
  private phase: RoomPhase = 'standing';
  private factor: RoomFactor | null = null;
  private progress = 0;
  private elapsed = 0;
  private captureProgress = 0;
  private discovered = initialEvidence();
  private gesture: RoomSnapshot['gesture'] = null;
  private returningPreview = false;
  private events: MotionEvent[] = [];
  private storage?: StoragePort;
  private reducedMotion: boolean;
  private currentSnapshot!: RoomSnapshot;

  constructor(options: { storage?: StoragePort; reducedMotion?: boolean } = {}) {
    this.storage = options.storage;
    this.reducedMotion = options.reducedMotion ?? false;
    try { this.discovered = restoreEvidence(this.storage?.getItem(SAVE_KEY) ?? null); } catch { /* Local storage may be disabled. */ }
    this.publish();
  }

  get snapshot(): RoomSnapshot { return this.currentSnapshot; }

  dispatch(command: RoomCommand): boolean {
    switch (command.type) {
      case 'arm':
        if (this.phase !== 'standing' || !isRoomFactor(command.factor)) return false;
        this.factor = command.factor;
        this.phase = 'armed';
        this.gesture = 'fold';
        this.emit('hinge.engage');
        break;
      case 'unspool':
        if (this.phase !== 'folded') return false;
        this.phase = 'unspooling';
        this.gesture = 'unspool';
        this.emit('hinge.engage');
        break;
      case 'preview': {
        if (!this.gesture) return false;
        const travel = clampProgress(command.amount) * ROOM_TIMING.previewTravel;
        this.progress = this.gesture === 'fold' ? travel : 1 - travel;
        break;
      }
      case 'commit':
        if (!this.gesture) return false;
        this.phase = this.gesture === 'fold' ? 'folding' : 'unspooling';
        this.returningPreview = false;
        this.emit(this.gesture === 'fold' ? 'fold.segment' : 'unspool.segment', this.gesture === 'fold' ? 0 : this.factor === 2 ? 1 : 0);
        this.gesture = null;
        break;
      case 'cancel':
        if (!this.gesture) return false;
        this.phase = this.gesture === 'fold' ? 'unspooling' : 'folding';
        this.returningPreview = true;
        this.gesture = null;
        break;
    }
    this.elapsed = 0;
    this.publish();
    return true;
  }

  /** deltaSeconds is supplied by the host. Paused tabs need not consume time. */
  tick(deltaSeconds: number): RoomSnapshot {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0 || this.gesture || !this.factor) return this.snapshot;
    let remaining = deltaSeconds;
    for (let transitions = 0; remaining > 0 && transitions < 8; transitions += 1) {
      if (this.phase === 'folding' || this.phase === 'unspooling') {
        const reverse = this.phase === 'unspooling';
        const duration = this.returningPreview
          ? ROOM_TIMING.returnPreview / ROOM_TIMING.previewTravel
          : foldDuration(this.factor!, this.reducedMotion);
        const distance = reverse ? this.progress : 1 - this.progress;
        const consumed = Math.min(remaining, distance * duration);
        const before = this.progress;
        this.progress = consumed >= distance * duration ? (reverse ? 0 : 1)
          : clampProgress(before + (reverse ? -1 : 1) * consumed / duration);
        if (!this.returningPreview) {
          for (const segment of crossedSegments(this.factor!, before, this.progress)) {
            this.emit(reverse ? 'unspool.segment' : 'fold.segment', segment);
          }
        }
        remaining -= consumed;
        if (this.progress > 0 && this.progress < 1) break;
        if (reverse) {
          if (!this.returningPreview) this.emit('unspool.settle');
          this.phase = 'standing';
          this.factor = null;
          this.captureProgress = 0;
          this.returningPreview = false;
          break;
        }
        if (this.returningPreview) {
          this.phase = 'folded';
          this.returningPreview = false;
          break;
        }
        this.phase = 'settling';
        this.elapsed = 0;
        this.emit('fold.settle');
      } else if (this.phase === 'settling' || this.phase === 'capturing') {
        const duration = this.phase === 'settling' ? ROOM_TIMING.settle : ROOM_TIMING.capture;
        const consumed = Math.min(remaining, duration - this.elapsed);
        this.elapsed += consumed;
        remaining -= consumed;
        if (this.phase === 'capturing') this.captureProgress = clampProgress(this.elapsed / duration);
        if (this.elapsed < duration) break;
        if (this.phase === 'settling' && !this.discovered.includes(this.factor!)) {
          this.phase = 'capturing';
          this.captureProgress = 0;
          this.elapsed = 0;
        } else {
          if (this.phase === 'capturing') {
            this.discovered = captureEvidence(this.discovered, this.factor!);
            this.emit('factor.capture');
            try { this.storage?.setItem(SAVE_KEY, serializeEvidence(this.discovered)); } catch { /* Keep session evidence if quota/security disallows persistence. */ }
          }
          this.phase = 'folded';
          this.elapsed = 0;
          break;
        }
      } else break;
    }
    this.publish();
    return this.snapshot;
  }

  drainEvents(): MotionEvent[] {
    const events = this.events;
    this.events = [];
    return events;
  }

  private emit(name: MotionEvent['name'], segment?: number): void {
    if (this.factor) this.events.push({ name, factor: this.factor, ...(segment === undefined ? {} : { segment }) });
  }

  private publish(): void {
    this.currentSnapshot = Object.freeze({
      phase: this.phase, factor: this.factor, progress: this.progress,
      captureProgress: this.captureProgress, discovered: this.discovered, gesture: this.gesture,
    });
  }
}
