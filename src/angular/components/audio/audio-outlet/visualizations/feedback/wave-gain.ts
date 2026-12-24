/** Middle of a sample byte's range, which is where silence rests. */
const SAMPLE_CENTRE: number = 128;

/** Average swing to bring every wave up to, where 1 is the whole range. */
const TARGET_SWING: number = 0.36;

/** Most a quiet wave is enlarged, so that near silence stays still. */
const GAIN_MAX: number = 12;

/** What the remembered swing keeps each step, so that the gain is back within a quarter of a second at thirty steps a second. */
const SWING_KEEP: number = 0.8;

/**
 * Works out how much to enlarge the waveform, so that all music shows a lively one.
 *
 * It goes by the average swing and not the peak, and recovers quickly, so that a
 * drum does not flatten the sound that follows it.
 */
export class WaveGain {
  /** How far the wave has swung lately, on average, 0 to 1. */
  private swing: number = 0;

  /**
   * Listens for one step.
   *
   * @param samples - Time-domain samples, centred on 128
   * @returns What to multiply the wave's distance from its middle by, never less than 1
   */
  public hear(samples: Uint8Array): number {
    let total: number = 0;
    for (const sample of samples) total += (sample - SAMPLE_CENTRE) * (sample - SAMPLE_CENTRE);
    const swing: number = Math.sqrt(total / Math.max(1, samples.length)) / SAMPLE_CENTRE;
    this.swing = Math.max(swing, this.swing * SWING_KEEP);
    return Math.min(GAIN_MAX, Math.max(1, TARGET_SWING / this.swing));
  }
}
