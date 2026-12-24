/** Range of a sample byte. */
const SAMPLE_RANGE: number = 255;

/**
 * Reads the waveform at a point, blended with what lies either side of it.
 *
 * Nearer samples count for more, which rounds a sharp peak instead of cutting it flat.
 *
 * @param samples - Time-domain samples
 * @param position - Which sample to read
 * @param reach - How many samples either side to blend in; zero reads just the one
 * @returns The level, 0 to 1
 */
export function roundedLevel(samples: Uint8Array, position: number, reach: number): number {
  const centre: number = Math.floor(position);
  const sides: number = Math.max(0, Math.round(reach));

  let total: number = 0;
  let weights: number = 0;
  for (let offset: number = -sides; offset <= sides; offset++) {
    const weight: number = sides + 1 - Math.abs(offset);
    const index: number = Math.min(samples.length - 1, Math.max(0, centre + offset));
    total += samples[index] * weight;
    weights += weight;
  }
  return total / weights / SAMPLE_RANGE;
}
