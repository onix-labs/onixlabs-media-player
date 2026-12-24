import {addMirroredRing} from './add-mirrored-ring';
import {readBand} from './read-band';
import type {SurfaceFrame} from './surface-frame';
import type {SurfaceGenerator} from './surface-generator';
import type {SurfaceMesh} from './surface-mesh';

/** Fraction of the waveform wrapped round the ring when the stage gives none. */
const DEFAULT_PORTION: number = 0.6;

/** Bands the spectrum is split into to find the bass. */
const BANDS: number = 8;

/** Radius the ring shrinks to without bass, in surface heights. */
const REST_RADIUS: number = 0.05;

/** Radius added by full bass at the crest of the waveform, in surface heights. */
const SWING_RADIUS: number = 0.42;

/** Half the width of the line, in surface heights. */
const HALF_WIDTH: number = 0.004;

/** A ring drawn by the waveform, whose size is the bass. Crests are both further out and brighter. */
export class PulseRingGenerator implements SurfaceGenerator {
  private readonly portion: number;

  public constructor(args: readonly number[]) {
    this.portion = Math.min(1, Math.max(0, args[0] ?? DEFAULT_PORTION));
  }

  public draw(mesh: SurfaceMesh, frame: SurfaceFrame): void {
    addMirroredRing(mesh, frame, {
      portion: this.portion,
      rest: REST_RADIUS,
      swing: readBand(frame.bins, 0, BANDS) * SWING_RADIUS,
      troughIntensity: 0,
      crestIntensity: 1,
      halfWidth: HALF_WIDTH,
    });
  }
}
