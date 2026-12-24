import {bandRange} from './band-range';
import type {BandRange} from './band-range';

/** Decibels that count as silence, and how many above it a sound is taken at its full worth. */
const QUIET_DECIBELS: number = -100;
const WORTH_DECIBELS: number = 30;

/** Decibels above its surroundings at which a band counts as 1. */
const FULL_RISE: number = 12;

/** Share of the bands, either side, that make up the surroundings. */
const SURROUNDINGS: number = 0.2;

/**
 * Finds how far each band of the spectrum stands out from those around it.
 *
 * Music is far louder in the bass than in the treble, so by loudness alone the top
 * of the range would never be seen. Set against its surroundings, a cymbal stands
 * out as well as a kick drum does.
 *
 * @param decibels - Loudness of each frequency bin, in decibels
 * @param bands - How many bands to split the spectrum into, evenly by pitch
 * @returns How far each stands out, bass first: above 0 if louder than its surroundings, below if quieter
 */
export function spectrumPeaks(decibels: Float32Array, bands: number): number[] {
  const levels: number[] = Array.from({length: bands}, (_: unknown, band: number): number => {
    const {start, end}: BandRange = bandRange(decibels.length, band, bands);
    // Silence is minus infinity, which the floor also takes care of.
    let peak: number = QUIET_DECIBELS;
    for (let bin: number = start; bin < end && bin < decibels.length; bin++) peak = Math.max(peak, decibels[bin]);
    return peak - QUIET_DECIBELS;
  });

  const near: number = Math.max(1, Math.round(bands * SURROUNDINGS));
  return levels.map((level: number, band: number): number => {
    const from: number = Math.max(0, band - near);
    const around: number[] = levels.slice(from, band + near + 1);
    const average: number = around.reduce((sum: number, other: number): number => sum + other, 0) / around.length;
    return (level - average) / FULL_RISE * Math.min(1, level / WORTH_DECIBELS);
  });
}
