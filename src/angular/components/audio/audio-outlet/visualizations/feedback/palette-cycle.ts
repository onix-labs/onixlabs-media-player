import {shiftHue} from './shift-hue';

/** Degrees the hue drifts each second, matching Reactor at sixty frames a second. */
const DRIFT_PER_SECOND: number = 3;

/** Degrees the hue jumps on a hit. The golden angle never settles into repeating. */
const JUMP_DEGREES: number = 137.5;

/** Seconds the old colours take to give way after a jump. */
const JUMP_FADE_SECONDS: number = 10 / 3;

/** Full turn of the colour wheel, in degrees. */
const WHEEL_DEGREES: number = 360;

/**
 * Recolours a palette as Reactor does its tower: the hue drifts all the time, and
 * a hit throws it across the wheel, with the old colours fading out.
 */
export class PaletteCycle {
  private readonly source: Uint8Array;
  private readonly drift: number;
  private readonly current: Uint8Array;
  private readonly previous: Uint8Array;

  /** Degrees the palette is turned by now. */
  private hue: number = 0;

  /** Degrees it was turned by before the last jump. */
  private previousHue: number = 0;

  /** How much of the colours from before the jump still shows, 0 to 1. */
  private previousShare: number = 0;

  /**
   * @param palette - The colours to start from, as packed RGB
   * @param drift - Degrees the hue drifts each second
   */
  public constructor(palette: Uint8Array, drift: number = DRIFT_PER_SECOND) {
    this.source = palette;
    this.drift = drift;
    this.current = new Uint8Array(palette.length);
    this.previous = new Uint8Array(palette.length);
  }

  /**
   * Moves the colours on.
   *
   * @param seconds - Time since the last call
   * @param jump - Whether to throw the hue across the wheel
   * @returns The palette to show, which the next call overwrites
   */
  public update(seconds: number, jump: boolean): Uint8Array {
    this.hue = (this.hue + this.drift * seconds) % WHEEL_DEGREES;
    this.previousShare = Math.max(0, this.previousShare - seconds / JUMP_FADE_SECONDS);

    if (jump) {
      this.previousHue = this.hue;
      this.previousShare = 1;
      this.hue = (this.hue + JUMP_DEGREES) % WHEEL_DEGREES;
    }

    shiftHue(this.source, this.hue, this.current);
    if (this.previousShare > 0) this.blendPrevious();
    return this.current;
  }

  /** Lays what is left of the old colours over the new ones. */
  private blendPrevious(): void {
    shiftHue(this.source, this.previousHue, this.previous);
    for (let i: number = 0; i < this.current.length; i++) {
      this.current[i] = Math.round(this.current[i] + (this.previous[i] - this.current[i]) * this.previousShare);
    }
  }
}
