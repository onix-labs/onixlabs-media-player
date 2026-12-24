import {bandRange} from './band-range';
import type {BandRange} from './band-range';

/** Bands the spectrum is split into when none are asked for. Each is listened to on its own. */
const DEFAULT_BANDS: number = 8;

/** Decibels that count as silence, so that faint noise is no surge. */
const QUIET_DECIBELS: number = -75;

/** Rise over a band's usual level, in decibels, that counts as a full surge. */
const FULL_RISE: number = 12;

/** Share of the way a band's usual level moves to its latest each step. */
const USUAL_RATE: number = 0.15;

/** What a surge keeps each step, which lets it go within about a quarter of a second. */
const SURGE_KEEP: number = 0.77;

/**
 * Hears anything new in the sound: a drum, a note or a word, at any pitch.
 *
 * It goes by the rise over what was just there and not by loudness, so music that is
 * loud throughout, or quiet throughout, moves it as much. Decibels are used because
 * bytes from the analyser stick at full on loud music, and hide its rises.
 */
export class SoundSurge {
  /** Strength of the surge in each band, 0 to 1, bass first. */
  public readonly bands: number[];

  /** Each band's usual level, in decibels. */
  private readonly usual: number[];

  public constructor(bandCount: number = DEFAULT_BANDS) {
    this.bands = new Array<number>(bandCount).fill(0);
    this.usual = new Array<number>(bandCount).fill(QUIET_DECIBELS);
  }

  /**
   * Listens for one step, at thirty steps a second.
   *
   * @param decibels - Loudness of each frequency bin, in decibels
   * @returns Strength of the strongest band's surge, 0 to 1
   */
  public hear(decibels: Float32Array): number {
    for (let band: number = 0; band < this.bands.length; band++) {
      const {start, end}: BandRange = bandRange(decibels.length, band, this.bands.length);
      let peak: number = QUIET_DECIBELS;
      for (let bin: number = start; bin < end && bin < decibels.length; bin++) peak = Math.max(peak, decibels[bin]);
      const rise: number = Math.max(0, peak - this.usual[band]);
      this.bands[band] = Math.max(Math.min(1, rise / FULL_RISE), this.bands[band] * SURGE_KEEP);
      this.usual[band] += (peak - this.usual[band]) * USUAL_RATE;
    }
    return Math.max(...this.bands);
  }
}
