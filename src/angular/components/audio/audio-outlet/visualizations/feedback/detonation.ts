/** Seconds the front takes to go from the centre to the furthest corner, in a black blast and a white one. */
const BLACK_SWEEP_SECONDS: number = 5;
const WHITE_SWEEP_SECONDS: number = 2.5;

/** How sharply the front slows on its way out. At 9 it sets off ten times as fast as it arrives. */
const SLOWING: number = 9;

/** Seconds a white blast holds before it fades, and takes to fade. */
const HOLD_SECONDS: number = 0.75;
const FADE_SECONDS: number = 2;

/** Seconds after going off in which the air stays clear. */
const CLEAR_SECONDS: number = 0.8;

/** Least time between detonations, and before the first (seconds). */
const GAP_SECONDS: number = 10;

/** Chance that a detonation is a white blast rather than a black one. */
const WHITE_CHANCE: number = 0.5;

/**
 * Times a blast that sweeps out from the centre on a bass hit. Some are black, and
 * the rest are white and fade to black.
 */
export class Detonation {
  /** How far out the front is, and was a frame ago: 0 at the centre and 1 at the furthest corner. */
  public front: number = 1;
  public previousFront: number = 1;

  /** How white the blast is, 0 to 1. Always 0 in a black one. */
  public whiteness: number = 0;

  private sinceStart: number = 0;
  private isWhite: boolean = false;
  private hasGoneOff: boolean = false;

  /** Seconds the front of this blast takes to reach the furthest corner. */
  public get sweepSeconds(): number {
    return this.isWhite ? WHITE_SWEEP_SECONDS : BLACK_SWEEP_SECONDS;
  }

  /** Whether the front is still on its way out, or arrived on this frame. */
  public get isSweeping(): boolean {
    return this.previousFront < 1;
  }

  /** Whether it went off so recently that nothing new should take off yet. */
  public get isClearing(): boolean {
    return this.hasGoneOff && this.sinceStart < CLEAR_SECONDS;
  }

  /**
   * Moves the blast along by one frame, or sets off a new one.
   *
   * @param isBassHitting - Whether the bass is hitting on this frame
   * @param elapsedSeconds - Time since the last frame
   */
  public advance(isBassHitting: boolean, elapsedSeconds: number): void {
    this.sinceStart += elapsedSeconds;
    this.previousFront = this.front;

    if (isBassHitting && this.sinceStart >= GAP_SECONDS) {
      this.sinceStart = 0;
      this.hasGoneOff = true;
      this.previousFront = 0;
      this.front = 0;
      this.isWhite = Math.random() < WHITE_CHANCE;
    } else {
      // Before the first detonation the front is already out, and stays there.
      this.front = this.front < 1 ? this.frontAfter(this.sinceStart) : 1;
    }

    const faded: number = Math.min(1, Math.max(0, this.sinceStart - HOLD_SECONDS) / FADE_SECONDS);
    this.whiteness = this.isWhite ? 1 - faded : 0;
  }

  /** How far out the front is after so many seconds, on a logarithmic curve: fast at first, then ever slower. */
  private frontAfter(seconds: number): number {
    const elapsed: number = Math.min(1, seconds / this.sweepSeconds);
    return Math.min(1, Math.log1p(SLOWING * elapsed) / Math.log1p(SLOWING));
  }
}
