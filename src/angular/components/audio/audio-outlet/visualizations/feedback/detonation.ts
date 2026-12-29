/** Seconds the front takes to go from the centre to the furthest corner, on a dark background and a light one. */
const DARK_SWEEP_SECONDS: number = 5;
const LIGHT_SWEEP_SECONDS: number = 2.5;

/** How sharply the front slows on its way out. At 9 it sets off ten times as fast as it arrives. */
const SLOWING: number = 9;

/** Seconds after going off in which the air stays clear. */
const CLEAR_SECONDS: number = 0.8;

/** Least time between detonations, and before the first (seconds). */
const GAP_SECONDS: number = 5;

/**
 * Times a blast that sweeps out from the centre on a bass hit. It has no colour of
 * its own: it is seen by the clear background it leaves behind.
 */
export class Detonation {
  /** How far out the front is, and was a frame ago: 0 at the centre and 1 at the furthest corner. */
  public front: number = 1;
  public previousFront: number = 1;

  /** Seconds the front of this blast takes to reach the furthest corner. */
  public sweepSeconds: number = DARK_SWEEP_SECONDS;

  private sinceStart: number = 0;
  private hasGoneOff: boolean = false;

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
   * @param isLight - Whether the background is light, which a new blast goes by for as long as it lasts
   * @param elapsedSeconds - Time since the last frame
   */
  public advance(isBassHitting: boolean, isLight: boolean, elapsedSeconds: number): void {
    this.sinceStart += elapsedSeconds;
    this.previousFront = this.front;

    if (isBassHitting && this.sinceStart >= GAP_SECONDS) {
      this.sinceStart = 0;
      this.hasGoneOff = true;
      this.previousFront = 0;
      this.front = 0;
      this.sweepSeconds = isLight ? LIGHT_SWEEP_SECONDS : DARK_SWEEP_SECONDS;
    } else {
      // Before the first detonation the front is already out, and stays there.
      this.front = this.front < 1 ? this.frontAfter(this.sinceStart) : 1;
    }
  }

  /** How far out the front is after so many seconds, on a logarithmic curve: fast at first, then ever slower. */
  private frontAfter(seconds: number): number {
    const elapsed: number = Math.min(1, seconds / this.sweepSeconds);
    return Math.min(1, Math.log1p(SLOWING * elapsed) / Math.log1p(SLOWING));
  }
}
