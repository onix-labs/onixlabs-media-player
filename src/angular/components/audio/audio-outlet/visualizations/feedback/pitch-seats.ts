/** The place on a ring that belongs to one band of pitch. */
export interface PitchSeat {
  /** Where it begins and ends, as shares of the way round. */
  readonly start: number;
  readonly end: number;

  /** How tall its slice can be, over 0 and up to 1. */
  readonly tallness: number;
}

/**
 * Shares a stretch of a ring out between the bands of the spectrum.
 *
 * Bass is given wide, short seats and treble narrow, tall ones, in even
 * proportion from one to the next, so that a sound can be told by its shape.
 *
 * @param count - How many seats
 * @param widest - How many times wider the lowest is than the highest
 * @param shortest - How tall the lowest is, the highest being 1
 * @returns The seats, bass first, which fill the stretch from 0 to 1
 */
export function pitchSeats(count: number, widest: number, shortest: number): PitchSeat[] {
  const shares: number[] = Array.from({length: count}, (_: unknown, seat: number): number => seat / Math.max(1, count - 1));
  const widths: number[] = shares.map((share: number): number => Math.pow(widest, -share));
  const total: number = widths.reduce((sum: number, width: number): number => sum + width, 0);

  let start: number = 0;
  return shares.map((share: number, seat: number): PitchSeat => {
    const end: number = start + widths[seat] / total;
    const placed: PitchSeat = {start, end, tallness: shortest + (1 - shortest) * share};
    start = end;
    return placed;
  });
}
