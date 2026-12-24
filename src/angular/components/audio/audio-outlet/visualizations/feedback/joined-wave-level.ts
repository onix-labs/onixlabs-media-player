import {roundedLevel} from './rounded-level';

/** Share of a stretch of waveform over which its end turns into its beginning. */
export const WAVE_JOIN_SHARE: number = 0.25;

/**
 * Reads a stretch of the waveform that is to be wrapped into a circle.
 *
 * A waveform does not end where it began, so the last part fades into the sound
 * from just before the first part. That sound runs straight on into the start,
 * which joins the two without a step or a corner.
 *
 * @param samples - Time-domain samples
 * @param start - Where the stretch starts; the sound before it, for as long as the join, is used too
 * @param span - Length of the stretch, in samples
 * @param reach - How many samples either side to blend in
 * @param along - How far along the stretch to read, 0 to 1
 * @returns The level, 0 to 1
 */
export function joinedWaveLevel(samples: Uint8Array, start: number, span: number, reach: number, along: number): number {
  const position: number = start + along * span;
  const level: number = roundedLevel(samples, position, reach);

  const joined: number = (along - (1 - WAVE_JOIN_SHARE)) / WAVE_JOIN_SHARE;
  if (joined <= 0) return level;
  // Eased at both ends, so the blend itself leaves no corner.
  const share: number = joined * joined * (3 - 2 * joined);
  return level + (roundedLevel(samples, position - span, reach) - level) * share;
}
