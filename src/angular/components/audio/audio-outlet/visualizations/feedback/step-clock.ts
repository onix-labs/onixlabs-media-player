/**
 * Frames to a step when no interval is given.
 *
 * Ambience::Render at 0x174A07 decrements a counter at [this+0x158] and only
 * advances the surface when it reaches zero, so the effect runs well below the
 * display's frame rate. The divisor the DLL uses has not been read; this is
 * chosen. The canvas is still drawn every frame, so the motion stays smooth.
 */
const FRAMES_PER_STEP: number = 3;

/** Most steps one frame may catch up on after a stall. */
const MAX_CATCH_UP_STEPS: number = 4;

/** Decides how many steps a feedback surface should take each frame. */
export class StepClock {
  private readonly intervalMs: number | undefined;

  /** Frames since the last step, when stepping by frames. */
  private frames: number = 0;

  /** When the last timed step was due. */
  private lastStep: number | null = null;

  /**
   * @param intervalMs - Milliseconds between steps, or nothing to step every third frame
   */
  public constructor(intervalMs?: number) {
    this.intervalMs = intervalMs;
  }

  /**
   * Counts the steps owed. Call once a frame.
   *
   * @param now - Current time in milliseconds
   * @returns How many steps to take
   */
  public due(now: number): number {
    const interval: number | undefined = this.intervalMs;
    if (interval === undefined) {
      this.frames = (this.frames + 1) % FRAMES_PER_STEP;
      return this.frames === 0 ? 1 : 0;
    }

    const last: number = this.lastStep ?? now - interval;
    // Rounded, so a display running at the step rate gets one step a frame
    // despite jitter rather than alternating between none and two.
    const owed: number = Math.round((now - last) / interval);
    if (owed > MAX_CATCH_UP_STEPS) {
      this.lastStep = now;
      return MAX_CATCH_UP_STEPS;
    }
    this.lastStep = last + owed * interval;
    return owed;
  }
}
