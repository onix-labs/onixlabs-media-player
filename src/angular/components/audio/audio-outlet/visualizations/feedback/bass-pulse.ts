import {uncappedBass} from './uncapped-bass';

/** Seconds the bass takes to become the usual, against which a hit is measured. */
const USUAL_SECONDS: number = 0.4;

/** Rise over the usual bass that counts as a full hit. */
const FULL_RISE: number = 0.15;

/** Share of a full hit that counts as one landing. */
const LANDS_AT: number = 0.5;

/** How the pulse is shared between bass that holds and bass that hits. */
const STEADY_SHARE: number = 0.3;
const HIT_SHARE: number = 1 - STEADY_SHARE;

/** Seconds the pulse takes to rise, which is all but at once, and to fall. */
const RISE_SECONDS: number = 0.025;
const FALL_SECONDS: number = 0.18;

/** Share of the way to a target covered in a time, however many frames it took. */
function easeOver(elapsedSeconds: number, seconds: number): number {
  return 1 - Math.exp(-elapsedSeconds / seconds);
}

/**
 * Follows the bass as a pulse: it jumps on each hit, falls back quickly, and rests
 * a little higher while a bass line holds.
 *
 * Loudness alone would leave it stuck near the top through any loud track, so most
 * of it goes by the rise over what was just there.
 */
export class BassPulse {
  /** Whether the bass is hitting on the latest frame, and not only holding. */
  public isHitting: boolean = false;

  private usual: number = 0;
  private strength: number = 0;

  /**
   * Listens to one frame.
   *
   * @param decibels - Loudness of each frequency bin, in decibels
   * @param elapsedSeconds - Time since the last frame
   * @returns Strength of the pulse, 0 to 1
   */
  public hear(decibels: Float32Array, elapsedSeconds: number): number {
    const bass: number = uncappedBass(decibels);
    const hit: number = Math.min(1, Math.max(0, bass - this.usual) / FULL_RISE);
    const target: number = STEADY_SHARE * Math.min(1, bass) + HIT_SHARE * hit;

    this.isHitting = hit >= LANDS_AT;
    this.usual += (bass - this.usual) * easeOver(elapsedSeconds, USUAL_SECONDS);
    this.strength += (target - this.strength)
      * easeOver(elapsedSeconds, target > this.strength ? RISE_SECONDS : FALL_SECONDS);
    return this.strength;
  }
}
