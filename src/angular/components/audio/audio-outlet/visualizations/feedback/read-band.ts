/** Lowest bin read, which skips the always-busy DC end of the spectrum. */
const FIRST_BIN: number = 2;

/** Highest bin read, as a fraction of the spectrum: about 13 kHz at 44.1 kHz. */
const TOP_FRACTION: number = 0.6;

/** Byte level, as a fraction of full scale, that counts as silence. */
const FLOOR: number = 0.4;

/** Extra level given to the top band, since music carries less energy there. */
const TREBLE_LIFT: number = 0.14;

/** Largest magnitude in a bin. */
const BIN_MAX: number = 255;

/**
 * Reads the loudness of one band of a logarithmically split spectrum.
 *
 * Bands stay where they are and are measured on one shared scale. Levelling
 * each to its own peak would make sustained sounds sit at full brightness.
 *
 * @param bins - Frequency magnitudes
 * @param band - Which band, counting up from the bass
 * @param bandCount - How many bands the spectrum is split into
 * @returns Loudness, 0 to 1
 */
export function readBand(bins: Uint8Array, band: number, bandCount: number): number {
  const top: number = Math.max(FIRST_BIN + 1, bins.length * TOP_FRACTION);
  const ratio: number = top / FIRST_BIN;
  const start: number = Math.floor(FIRST_BIN * Math.pow(ratio, band / bandCount));
  const end: number = Math.max(start + 1, Math.floor(FIRST_BIN * Math.pow(ratio, (band + 1) / bandCount)));

  let peak: number = 0;
  for (let bin: number = start; bin < end && bin < bins.length; bin++) peak = Math.max(peak, bins[bin]);
  if (peak === 0) return 0;

  const lifted: number = peak / BIN_MAX + TREBLE_LIFT * band / bandCount;
  return Math.min(1, Math.max(0, (lifted - FLOOR) / (1 - FLOOR)));
}
