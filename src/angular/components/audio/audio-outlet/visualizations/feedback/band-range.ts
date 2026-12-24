/** Lowest bin read, which skips the always-busy DC end of the spectrum. */
const FIRST_BIN: number = 2;

/** Highest bin read, as a fraction of the spectrum: about 13 kHz at 44.1 kHz. */
const TOP_FRACTION: number = 0.6;

/** The bins that make up a band. */
export interface BandRange {
  /** The first bin. */
  readonly start: number;

  /** The bin after the last. */
  readonly end: number;
}

/**
 * Finds the bins that make up one band of a logarithmically split spectrum.
 *
 * @param binCount - Bins in the spectrum
 * @param band - Which band, counting up from the bass
 * @param bandCount - How many bands the spectrum is split into
 * @returns The bins, of which there is always at least one
 */
export function bandRange(binCount: number, band: number, bandCount: number): BandRange {
  const top: number = Math.max(FIRST_BIN + 1, binCount * TOP_FRACTION);
  const ratio: number = top / FIRST_BIN;
  const start: number = Math.floor(FIRST_BIN * Math.pow(ratio, band / bandCount));
  const end: number = Math.max(start + 1, Math.floor(FIRST_BIN * Math.pow(ratio, (band + 1) / bandCount)));
  return {start, end};
}
