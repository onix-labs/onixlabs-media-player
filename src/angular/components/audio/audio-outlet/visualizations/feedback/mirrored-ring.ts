/** How a ring drawn by the waveform is sized and lit. */
export interface MirroredRing {
  /** Fraction of the waveform wrapped along each half. */
  readonly portion: number;

  /** How much the waveform is enlarged about its middle, before its peaks are rounded off to stay in range. */
  readonly gain: number;

  /** Radius at the bottom of the waveform's range, in surface heights. */
  readonly rest: number;

  /** Radius added at the top of the waveform's range, in surface heights. */
  readonly swing: number;

  /** Brightness at the bottom and at the top of the waveform's range. */
  readonly troughIntensity: number;
  readonly crestIntensity: number;

  /** Half the width of the line, in surface heights. */
  readonly halfWidth: number;
}
