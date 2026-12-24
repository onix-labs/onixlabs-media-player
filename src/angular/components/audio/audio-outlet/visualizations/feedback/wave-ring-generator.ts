import {roundedLevel} from './rounded-level';
import type {SurfaceFrame} from './surface-frame';
import type {SurfaceGenerator} from './surface-generator';
import type {SurfaceMesh} from './surface-mesh';

/** Fraction of the waveform shown, brightness, and rounding when the stage gives none. */
const DEFAULT_PORTION: number = 0.32;
const DEFAULT_INTENSITY: number = 0.5;
const DEFAULT_ROUNDING: number = 0.02;

/** Copies round the ring when the stage does not say. */
const DEFAULT_REPEATS: number = 1;

/** Points round the ring, which divide evenly into two, three or four copies. */
const RING_POINTS: number = 360;

/** Radius at the top of the waveform's range, in surface heights, which is half this at rest. */
const RING_REACH: number = 0.49;

/** Half the width of the line, in surface heights. */
const HALF_WIDTH: number = 0.0045;

/** Share of each copy over which its end turns into its beginning. */
const JOIN_SHARE: number = 0.25;

/**
 * One stretch of the waveform wrapped round the centre, as often as asked.
 *
 * Copies are turned round the ring and never flipped, as Reactor's are, so it
 * looks balanced without looking mirrored.
 *
 * A waveform does not end where it began, so the last part of a copy fades into
 * the sound from just before its first part. That sound runs straight on into
 * the start, which joins the copies without a step or a corner.
 *
 * The stage gives the fraction of the waveform each copy shows, the brightness,
 * how far either side of a point is blended into it as a fraction of a copy, and
 * the number of copies.
 */
export class WaveRingGenerator implements SurfaceGenerator {
  private readonly portion: number;
  private readonly intensity: number;
  private readonly rounding: number;
  private readonly repeats: number;

  public constructor(args: readonly number[]) {
    // The sound before the start has to fit in the samples as well.
    this.portion = Math.min(1 / (1 + JOIN_SHARE), Math.max(0, args[0] ?? DEFAULT_PORTION));
    this.intensity = args[1] ?? DEFAULT_INTENSITY;
    this.rounding = args[2] ?? DEFAULT_ROUNDING;
    this.repeats = Math.max(1, Math.round(args[3] ?? DEFAULT_REPEATS));
  }

  public draw(mesh: SurfaceMesh, frame: SurfaceFrame): void {
    let lastX: number = 0;
    let lastY: number = 0;
    for (let point: number = 0; point <= RING_POINTS; point++) {
      const along: number = point / RING_POINTS;
      const radius: number = this.levelAt(frame.samples, (along * this.repeats) % 1) * RING_REACH * frame.height;
      const angle: number = along * Math.PI * 2;
      const x: number = frame.width / 2 + Math.sin(angle) * radius;
      const y: number = frame.height / 2 - Math.cos(angle) * radius;
      if (point > 0) mesh.addSegment(lastX, lastY, this.intensity, x, y, this.intensity, HALF_WIDTH * frame.height);
      lastX = x;
      lastY = y;
    }
  }

  /** The waveform's level some of the way through a copy, 0 to 1. */
  private levelAt(samples: Uint8Array, along: number): number {
    const span: number = (samples.length - 1) * this.portion;
    const reach: number = span * this.rounding;
    const position: number = (JOIN_SHARE + along) * span;
    const level: number = roundedLevel(samples, position, reach);

    const joined: number = (along - (1 - JOIN_SHARE)) / JOIN_SHARE;
    if (joined <= 0) return level;
    // Eased at both ends, so the blend itself leaves no corner.
    const share: number = joined * joined * (3 - 2 * joined);
    return level + (roundedLevel(samples, position - span, reach) - level) * share;
  }
}
