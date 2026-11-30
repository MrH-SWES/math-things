/** Room 6's mathematical contract. No rendering, input, or browser dependencies. */
export const ROOM_NUMBER = 6 as const;
export const LEGAL_FACTORS = [2, 3] as const;
export type RoomFactor = (typeof LEGAL_FACTORS)[number];
export type EvidenceFactor = 1 | RoomFactor | 6;
export const EVIDENCE_ORDER: readonly EvidenceFactor[] = [1, 2, 3, 6];
export const SAVE_KEY = 'prime-altar.room6.v1';

export interface RoomSave {
  readonly version: 1;
  readonly room: 6;
  readonly mode: 'factor';
  readonly discoveredFactors: readonly EvidenceFactor[];
}

export function isRoomFactor(value: unknown): value is RoomFactor {
  return value === 2 || value === 3;
}

export function pieceCount(factor: RoomFactor): number {
  if (!isRoomFactor(factor)) throw new RangeError('Room 6 folds only at 2 or 3.');
  return ROOM_NUMBER / factor;
}

export function partitionRoom6(factor: RoomFactor) {
  return Array.from({ length: pieceCount(factor) }, (_, index) => ({
    index,
    unitStart: index * factor,
    unitEnd: (index + 1) * factor,
    height: factor,
  }));
}

export function initialEvidence(): readonly EvidenceFactor[] {
  return Object.freeze([1, 6] as EvidenceFactor[]);
}

/** The constructed height is evidence; its complementary piece count is not. */
export function captureEvidence(
  evidence: readonly EvidenceFactor[], factor: RoomFactor,
): readonly EvidenceFactor[] {
  if (!isRoomFactor(factor)) throw new RangeError('Invalid factor evidence.');
  return Object.freeze(EVIDENCE_ORDER.filter((value) => value === 1 || value === 6 || value === factor || evidence.includes(value)));
}

export function serializeEvidence(evidence: readonly EvidenceFactor[]): string {
  const save: RoomSave = {
    version: 1, room: ROOM_NUMBER, mode: 'factor',
    discoveredFactors: EVIDENCE_ORDER.filter((value) => value === 1 || value === 6 || evidence.includes(value)),
  };
  return JSON.stringify(save);
}

/** Foreign versions/rooms and malformed records cannot manufacture evidence. */
export function restoreEvidence(raw: string | null): readonly EvidenceFactor[] {
  if (!raw) return initialEvidence();
  try {
    const save: unknown = JSON.parse(raw);
    if (!save || typeof save !== 'object') return initialEvidence();
    const record = save as Record<string, unknown>;
    if (record.version !== 1 || record.room !== ROOM_NUMBER || record.mode !== 'factor') return initialEvidence();
    const factors = record.discoveredFactors;
    if (!Array.isArray(factors) || !factors.every((f) => EVIDENCE_ORDER.includes(f))) return initialEvidence();
    return Object.freeze(EVIDENCE_ORDER.filter((f) => f === 1 || f === 6 || factors.includes(f)));
  } catch {
    return initialEvidence();
  }
}
