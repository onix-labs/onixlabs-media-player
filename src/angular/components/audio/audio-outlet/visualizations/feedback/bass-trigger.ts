/** Share of the lowest bins that count as bass. */
const BASS_SHARE: number = 0.03;

/** Average bass level, 0 to 1, that counts as a hit. */
const BASS_THRESHOLD: number = 0.5;

/** Least time between hits, and before the first. */
const COOLDOWN_MS: number = 10000;

/** Largest value a bin can hold. */
const BIN_MAX: number = 255;

/** Picks out a heavy bass hit at most once every ten seconds, by the same rule as Reactor. */
export class BassTrigger {
  private lastHit: number | null = null;

  /**
   * Listens to one frame.
   *
   * @param bins - Frequency bins for this frame
   * @param now - Current time in milliseconds
   * @returns Whether a hit landed
   */
  public update(bins: Uint8Array, now: number): boolean {
    // Waiting a full cooldown first stops the opening beat from counting.
    this.lastHit ??= now;
    if (now - this.lastHit < COOLDOWN_MS) return false;
    if (this.bassOf(bins) < BASS_THRESHOLD) return false;

    this.lastHit = now;
    return true;
  }

  /** Average level of the lowest bins, 0 to 1. */
  private bassOf(bins: Uint8Array): number {
    const count: number = Math.min(bins.length, Math.max(1, Math.floor(bins.length * BASS_SHARE)));
    if (count === 0) return 0;
    let total: number = 0;
    for (let i: number = 0; i < count; i++) total += bins[i];
    return total / count / BIN_MAX;
  }
}
