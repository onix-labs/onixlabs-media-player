import {readBand} from './read-band';
import type {SurfaceFrame} from './surface-frame';
import type {SurfaceGenerator} from './surface-generator';
import type {SurfaceMesh} from './surface-mesh';

/** Size and brightness when the stage gives none. */
const DEFAULT_RADIUS: number = 0.08;
const DEFAULT_REST: number = 0.05;
const DEFAULT_LIFT: number = 0.2;

/** Bands the spectrum is split into to find the bass. */
const BANDS: number = 8;

/**
 * A soft light at the centre that brightens with the bass.
 *
 * The stage gives its radius in surface heights, its brightness in silence, and
 * how much full bass adds.
 */
export class GlowGenerator implements SurfaceGenerator {
  private readonly radius: number;
  private readonly rest: number;
  private readonly lift: number;

  public constructor(args: readonly number[]) {
    this.radius = args[0] ?? DEFAULT_RADIUS;
    this.rest = args[1] ?? DEFAULT_REST;
    this.lift = args[2] ?? DEFAULT_LIFT;
  }

  public draw(mesh: SurfaceMesh, frame: SurfaceFrame): void {
    const intensity: number = this.rest + this.lift * readBand(frame.bins, 0, BANDS);
    mesh.addDot(frame.width / 2, frame.height / 2, intensity, this.radius * frame.height);
  }
}
