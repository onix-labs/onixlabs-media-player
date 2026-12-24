import type {SurfaceFrame} from './surface-frame';
import type {SurfaceGenerator} from './surface-generator';
import type {SurfaceMesh} from './surface-mesh';

/** Fraction of the waveform shown when the stage gives none. */
const DEFAULT_PORTION: number = 0.25;

/** Points along the line. */
const LINE_POINTS: number = 256;

/** Height of the line's full range, in surface heights. */
const LINE_RANGE: number = 0.25;

/** Brightness of the line. */
const LINE_INTENSITY: number = 1;

/** Half the width of the line, in surface heights. */
const HALF_WIDTH: number = 0.0045;

/** Range of a sample byte. */
const SAMPLE_RANGE: number = 255;

/** The waveform as a bright line across the frame. The stage gives the fraction of it to show. */
export class WaveLineGenerator implements SurfaceGenerator {
  private readonly portion: number;

  public constructor(args: readonly number[]) {
    this.portion = Math.min(1, Math.max(0, args[0] ?? DEFAULT_PORTION));
  }

  public draw(mesh: SurfaceMesh, frame: SurfaceFrame): void {
    const span: number = (frame.samples.length - 1) * this.portion;
    let lastX: number = 0;
    let lastY: number = 0;
    for (let point: number = 0; point <= LINE_POINTS; point++) {
      const along: number = point / LINE_POINTS;
      const level: number = frame.samples[Math.floor(along * span)] / SAMPLE_RANGE;
      const x: number = along * frame.width;
      const y: number = (0.5 + (level - 0.5) * LINE_RANGE) * frame.height;
      if (point > 0) {
        mesh.addSegment(lastX, lastY, LINE_INTENSITY, x, y, LINE_INTENSITY, HALF_WIDTH * frame.height);
      }
      lastX = x;
      lastY = y;
    }
  }
}
