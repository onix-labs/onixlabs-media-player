/** Least time between switches, and before the first (seconds). */
const GAP_SECONDS: number = 10;

/** Seconds the switch to light takes: quick, but not so hard as a single frame. */
const SWITCH_SECONDS: number = 0.12;

/** Seconds it then takes to fade back to dark. */
const FADE_SECONDS: number = 5;

/** Lightness from which the background counts as light. */
const LIGHT_FROM: number = 0.5;

/** Switches from dark to light on a bass hit, then fades slowly back to dark. */
export class ColorSwitch {
  /** How light it is now, 0 to 1. */
  public lightness: number = 0;

  private isSwitching: boolean = false;
  private sinceSwitch: number = 0;

  /** Whether it is more light than dark, or about to be. */
  public get isLight(): boolean {
    return this.isSwitching || this.lightness >= LIGHT_FROM;
  }

  /**
   * Moves a switch along by one frame, or starts a new one.
   *
   * @param isBassHitting - Whether the bass is hitting on this frame
   * @param elapsedSeconds - Time since the last frame
   */
  public advance(isBassHitting: boolean, elapsedSeconds: number): void {
    this.sinceSwitch += elapsedSeconds;
    if (isBassHitting && this.sinceSwitch >= GAP_SECONDS) {
      this.sinceSwitch = 0;
      this.isSwitching = true;
    }

    if (this.isSwitching) {
      this.lightness = Math.min(1, this.lightness + elapsedSeconds / SWITCH_SECONDS);
      this.isSwitching = this.lightness < 1;
    } else {
      this.lightness = Math.max(0, this.lightness - elapsedSeconds / FADE_SECONDS);
    }
  }
}
