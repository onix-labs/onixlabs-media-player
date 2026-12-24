import {readBand} from './read-band';
import type {SurfaceFrame} from './surface-frame';
import type {SurfaceGenerator} from './surface-generator';
import type {SurfaceMesh} from './surface-mesh';

/** Loops round the figure when the stage gives none. */
const DEFAULT_LOOPS: number = 20;

/** Runs through the bands in one turn; the loop count is kept a multiple of it. */
const QUARTERS: number = 4;

/** Points drawn along each loop. */
const POINTS_PER_LOOP: number = 36;

/** Radius of the pen's own circle, in surface heights. */
const PEN_RADIUS: number = 0.08;

/** Distance the pen's circle is carried round at, in silence. */
const CARRY_RADIUS: number = 0.13;

/** Extra distance a loop is thrown out by its band at full scale. */
const CARRY_SWING: number = 0.26;

/** Radians the figure turns each step. */
const TURN_RATE: number = 0.0022;

/** Brightness of a silent loop, and what a loud one adds. */
const REST_INTENSITY: number = 0.2;
const PEAK_INTENSITY: number = 0.65;

/** Half the width of the line, in surface heights. */
const HALF_WIDTH: number = 0.0042;

/**
 * One unbroken looping line, like a pen on a geared wheel.
 *
 * A small circle is carried round a larger one. Each loop belongs to a band and
 * is thrown outward by how loud that band is. The bands run from bass to treble
 * and back twice around, so the figure stays balanced about its centre.
 */
export class ScribbleGenerator implements SurfaceGenerator {
  private readonly loops: number;
  private turn: number = 0;

  public constructor(args: readonly number[]) {
    this.loops = Math.max(1, Math.round((args[0] ?? DEFAULT_LOOPS) / QUARTERS)) * QUARTERS;
  }

  public draw(mesh: SurfaceMesh, frame: SurfaceFrame): void {
    const levels: number[] = this.readLoops(frame.bins);
    const points: number = this.loops * POINTS_PER_LOOP;
    let lastX: number = 0;
    let lastY: number = 0;
    let lastIntensity: number = 0;
    for (let point: number = 0; point <= points; point++) {
      const along: number = point / points;
      const level: number = this.levelAt(levels, along);
      const carried: number = along * Math.PI * 2 + Math.PI / 2 + this.turn;
      const pen: number = carried * (this.loops + 1) - this.turn * this.loops;
      const carry: number = (CARRY_RADIUS + CARRY_SWING * level) * frame.height;
      const reach: number = PEN_RADIUS * (0.6 + 0.6 * level) * frame.height;
      const x: number = frame.width / 2 + Math.cos(carried) * carry + Math.cos(pen) * reach;
      const y: number = frame.height / 2 + Math.sin(carried) * carry + Math.sin(pen) * reach;
      const intensity: number = REST_INTENSITY + PEAK_INTENSITY * level;
      if (point > 0) {
        mesh.addSegment(lastX, lastY, lastIntensity, x, y, intensity, HALF_WIDTH * frame.height);
      }
      lastX = x;
      lastY = y;
      lastIntensity = intensity;
    }
    this.turn += TURN_RATE;
  }

  private readLoops(bins: Uint8Array): number[] {
    const halfTurn: number = this.loops / 2;
    const bands: number = this.loops / QUARTERS + 1;
    return Array.from({length: this.loops}, (_: unknown, loop: number): number =>
      readBand(bins, Math.min(loop % halfTurn, halfTurn - loop % halfTurn), bands));
  }

  private levelAt(levels: readonly number[], along: number): number {
    const position: number = along * levels.length;
    const loop: number = Math.floor(position);
    const between: number = position - loop;
    const eased: number = between * between * (3 - 2 * between);
    const from: number = levels[loop % levels.length];
    const to: number = levels[(loop + 1) % levels.length];
    return from + (to - from) * eased;
  }
}
