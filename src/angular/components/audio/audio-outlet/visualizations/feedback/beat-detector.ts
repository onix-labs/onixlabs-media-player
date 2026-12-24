import {readBand} from './read-band';

/** Bands the spectrum is split into, and how many from the bottom are listened to. One alone is often stuck at full on loud music. */
const BANDS: number = 12;
const BASS_BANDS: number = 2;

/** Rise in the bass, from its last low point, that counts as a beat. */
const BEAT_RISE: number = 0.05;

/** How fast the low point creeps up each step, so that a slow swell is not a beat. */
const LOW_POINT_CREEP: number = 0.002;

/** Least steps between beats, so that each settles before the next. */
const BEAT_GAP_STEPS: number = 18;

/**
 * Picks out every beat, at sixty steps a second.
 *
 * It looks for a rise from the last dip rather than for a level, so it hears a kick
 * drum over a bass line that never stops, and works as well on quiet music as on loud.
 */
export class BeatDetector {
  /** The low point of the bass, which a beat has to rise above. */
  private low: number = 0;

  /** Steps since the last beat. */
  private sinceBeat: number = BEAT_GAP_STEPS;

  /**
   * Listens for one step.
   *
   * @param bins - Frequency bins for this step
   * @returns Whether a beat landed
   */
  public update(bins: Uint8Array): boolean {
    let bass: number = 0;
    for (let band: number = 0; band < BASS_BANDS; band++) bass += readBand(bins, band, BANDS) / BASS_BANDS;
    return this.hear(bass);
  }

  /**
   * Listens for one step, to bass that has already been measured.
   *
   * @param bass - Loudness of the bass, 0 in silence and about 1 at its loudest
   * @returns Whether a beat landed
   */
  public hear(bass: number): boolean {
    this.sinceBeat++;
    this.low = Math.min(this.low + LOW_POINT_CREEP, bass);
    if (bass - this.low <= BEAT_RISE || this.sinceBeat < BEAT_GAP_STEPS) return false;

    this.sinceBeat = 0;
    this.low = bass;
    return true;
  }
}
