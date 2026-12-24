import {bandRange} from './band-range';
import type {BandRange} from './band-range';

/** Bands the spectrum is split into, and how many from the bottom are read. */
const BANDS: number = 12;
const BASS_BANDS: number = 2;

/** Decibels that count as silence, and as full loudness. The analyser's bytes run out at the second. */
const QUIET_DECIBELS: number = -72;
const FULL_DECIBELS: number = -30;

/**
 * Reads how loud the bass is, with no upper limit.
 *
 * Bytes from the analyser stop at a level that loud music passes all the time, so
 * a kick drum over a loud bass line leaves no mark in them. Decibels do not stop.
 *
 * @param decibels - Loudness of each frequency bin, in decibels
 * @returns Loudness, 0 in silence, and over 1 where bytes would have run out
 */
export function uncappedBass(decibels: Float32Array): number {
  let bass: number = 0;
  for (let band: number = 0; band < BASS_BANDS; band++) {
    const {start, end}: BandRange = bandRange(decibels.length, band, BANDS);
    // Silence is minus infinity, which the floor also takes care of.
    let peak: number = QUIET_DECIBELS;
    for (let bin: number = start; bin < end && bin < decibels.length; bin++) peak = Math.max(peak, decibels[bin]);
    bass += (peak - QUIET_DECIBELS) / (FULL_DECIBELS - QUIET_DECIBELS) / BASS_BANDS;
  }
  return bass;
}
