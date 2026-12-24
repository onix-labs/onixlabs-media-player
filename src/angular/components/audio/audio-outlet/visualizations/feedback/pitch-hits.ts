import {bandRange} from './band-range';
import type {BandRange} from './band-range';

/** Decibels that count as silence, and how many above it a sound is taken at its full worth. */
const QUIET_DECIBELS: number = -100;
const WORTH_DECIBELS: number = 30;

/** Decibels above its usual level at which a band is hit as hard as can be told. */
const FULL_RISE: number = 9;

/** Share of the way that the usual level of a band moves toward the latest each step. Quicker down than up, so that it keeps to the lulls between the hits. */
const LOUDER_EASE: number = 0.018;
const QUIETER_EASE: number = 0.07;

/** What a band is worth while it only carries on as usual, a full hit being 1. */
const STEADY: number = 0.08;

/**
 * Hears each band of the spectrum being struck, at sixty steps a second.
 *
 * Each is set against its own usual level. Music is far louder in the bass than
 * in the treble, so by loudness alone a drum would always show and a cymbal never,
 * and a held chord would hide the notes played over it.
 */
export class PitchHits {
  private readonly usual: number[];

  /**
   * @param count - How many bands to listen to
   * @param first - The first of them, counting up from the bass
   * @param total - How many bands the whole spectrum is split into, evenly by pitch
   */
  public constructor(count: number, private readonly first: number = 0, private readonly total: number = count) {
    this.usual = new Array<number>(count).fill(QUIET_DECIBELS);
  }

  /**
   * Listens for one step.
   *
   * @param decibels - Loudness of each frequency bin, in decibels
   * @returns How hard each band is being struck, 0 to 1, bass first
   */
  public hear(decibels: Float32Array): number[] {
    return this.usual.map((usual: number, band: number): number => {
      const {start, end}: BandRange = bandRange(decibels.length, this.first + band, this.total);
      // Silence is minus infinity, which the floor also takes care of.
      let level: number = QUIET_DECIBELS;
      for (let bin: number = start; bin < end && bin < decibels.length; bin++) level = Math.max(level, decibels[bin]);
      this.usual[band] = usual + (level - usual) * (level > usual ? LOUDER_EASE : QUIETER_EASE);

      const hit: number = Math.min(1, Math.max(0, (level - usual) / FULL_RISE));
      const worth: number = Math.min(1, (level - QUIET_DECIBELS) / WORTH_DECIBELS);
      return worth * (STEADY + (1 - STEADY) * hit);
    });
  }
}
