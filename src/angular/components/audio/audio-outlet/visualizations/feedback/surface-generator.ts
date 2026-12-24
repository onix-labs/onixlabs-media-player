import type {SurfaceFrame} from './surface-frame';
import type {SurfaceMesh} from './surface-mesh';

/**
 * Draws one figure into the feedback surface each step.
 *
 * Generators keep their own motion between steps, so each instance belongs to
 * one visualization.
 */
export interface SurfaceGenerator {
  /** Advances the figure by one step and adds its geometry to the mesh. */
  draw(mesh: SurfaceMesh, frame: SurfaceFrame): void;
}
