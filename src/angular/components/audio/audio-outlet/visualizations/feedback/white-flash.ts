import {BeatDetector} from './beat-detector';

/** Least time between chances to flash, and before the first, in milliseconds. */
const COOLDOWN_MS: number = 10000;

/** Chance that a beat flashes once the wait is over, 0 to 1. */
const FLASH_CHANCE: number = 0.5;

/** How long a flash stays fully white, then takes to fade, in milliseconds. */
const HOLD_MS: number = 2000;
const FADE_MS: number = 3000;

/** How steeply it fades. Over 1, so that most of the white goes early. */
const FADE_CURVE: number = 2;

/**
 * A flash of white on some beats, which holds for a moment and then fades away.
 *
 * The timing is Pulsar's. A flash is always over well before the next can land.
 */
export class WhiteFlash {
  private readonly beats: BeatDetector = new BeatDetector();

  /** When a beat last had its chance, whether or not it flashed. */
  private lastChance: number | null = null;

  /** When the last flash went off. */
  private flashedAt: number = Number.NEGATIVE_INFINITY;

  /**
   * Listens for one step, of at least thirty a second.
   *
   * @param bass - Loudness of the bass, as `uncappedBass` reads it
   * @param now - Current time in milliseconds
   */
  public hear(bass: number, now: number): void {
    const beat: boolean = this.beats.hear(bass);
    // Waiting a full cooldown first stops the opening beat from flashing.
    this.lastChance ??= now;
    if (!beat || now - this.lastChance < COOLDOWN_MS) return;

    this.lastChance = now;
    if (Math.random() < FLASH_CHANCE) this.flashedAt = now;
  }

  /**
   * Works out how much of the last flash is left.
   *
   * @param now - Current time in milliseconds
   * @returns Strength of the white, 1 while it holds and 0 once it has faded
   */
  public levelAt(now: number): number {
    const fadingMs: number = Math.max(0, now - this.flashedAt - HOLD_MS);
    return Math.pow(Math.max(0, 1 - fadingMs / FADE_MS), FADE_CURVE);
  }
}
