import {spectrumPeaks} from './spectrum-peaks';

const BIN_COUNT: number = 1024;
const BANDS: number = 32;

/** Decibels falling away toward the treble as music does, with peaks at some bins. */
function music(peaks: readonly number[]): Float32Array {
  const decibels: Float32Array = Float32Array.from({length: BIN_COUNT}, (_: unknown, bin: number): number => -30 - 7 * Math.log2(bin + 1));
  for (const bin of peaks) decibels[bin] += 15;
  return decibels;
}

describe('spectrumPeaks', (): void => {
  it('finds nothing in silence', (): void => {
    expect(new Set(spectrumPeaks(new Float32Array(BIN_COUNT).fill(-Infinity), BANDS))).toEqual(new Set([0]));
  });

  it('finds nothing in sound that is as loud at every pitch', (): void => {
    for (const peak of spectrumPeaks(new Float32Array(BIN_COUNT).fill(-40), BANDS)) expect(peak).toBeCloseTo(0, 6);
  });

  it('finds a quiet cymbal as well as a loud drum', (): void => {
    const peaks: number[] = spectrumPeaks(music([12, 450]), BANDS);

    const bass: number = Math.max(...peaks.slice(5, 13));
    const treble: number = Math.max(...peaks.slice(24));
    expect(bass).toBeGreaterThan(0.3);
    // Some 35 decibels quieter, and still nearly half as prominent.
    expect(treble).toBeGreaterThan(bass * 0.4);
  });

  it('still finds a peak louder than bytes can hold', (): void => {
    const decibels: Float32Array = new Float32Array(BIN_COUNT).fill(-25);
    decibels[40] = -10;

    expect(Math.max(...spectrumPeaks(decibels, BANDS))).toBeGreaterThan(0.4);
  });

  it('makes less of sound that is barely there', (): void => {
    const faint: Float32Array = music([100]).map((level: number): number => level - 25);

    expect(Math.max(...spectrumPeaks(faint, BANDS))).toBeLessThan(Math.max(...spectrumPeaks(music([100]), BANDS)));
  });

  it('reads an empty spectrum as silence', (): void => {
    expect(new Set(spectrumPeaks(new Float32Array(0), BANDS))).toEqual(new Set([0]));
  });
});
