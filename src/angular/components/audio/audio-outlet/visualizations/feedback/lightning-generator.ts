import {addArc} from './add-arc';
import {readBand} from './read-band';
import type {SurfaceFrame} from './surface-frame';
import type {SurfaceGenerator} from './surface-generator';
import type {SurfaceMesh} from './surface-mesh';

/** Arms, and bends along each, when the stage gives none. */
const DEFAULT_ARMS: number = 6;
const DEFAULT_BENDS: number = 12;

/** Segments drawn between one bend and the next. */
const STEPS_PER_BEND: number = 6;

/** Length of an arm, in surface heights. */
const ARM_LENGTH: number = 0.47;

/** Radians a band at full scale swings its bend aside. */
const SWING: number = 0.42;

/** Radians the arms turn each step. */
const TURN_RATE: number = 0.003;

/**
 * How far out the pivot sits, in surface heights.
 *
 * Beyond the tips, because a pivot among the bends wraps the strokes round it
 * into circles that hide the figure.
 */
const PIVOT_DISTANCE: number = 0.62;

/** Furthest the pivot swings either side of its arm, in radians, and how fast. */
const PIVOT_SWING: number = 1.3;
const PIVOT_RATE: number = 0.011;

/** Brightness of a silent bend, and what a loud one adds. */
const REST_INTENSITY: number = 0.12;
const PEAK_INTENSITY: number = 0.8;

/** Half the width of a bolt, in surface heights. */
const HALF_WIDTH: number = 0.0045;

/**
 * Jagged arms from the centre, their bends set by the spectrum.
 *
 * Treble is nearest the centre and bass at the tips. A silent band leaves its
 * arm straight; a loud one kicks it aside, each bend opposite to the last. The
 * strokes between bends curve about a pivot that swings to and fro beyond the tip.
 */
export class LightningGenerator implements SurfaceGenerator {
  private readonly arms: number;
  private readonly bends: number;
  private turn: number = 0;
  private pivotPhase: number = 0;

  public constructor(args: readonly number[]) {
    this.arms = Math.max(1, Math.floor(args[0] ?? DEFAULT_ARMS));
    this.bends = Math.max(2, Math.floor(args[1] ?? DEFAULT_BENDS));
  }

  public draw(mesh: SurfaceMesh, frame: SurfaceFrame): void {
    this.pivotPhase = (this.pivotPhase + PIVOT_RATE) % (Math.PI * 2);
    this.turn = (this.turn + TURN_RATE) % (Math.PI * 2);
    const levels: number[] = Array.from({length: this.bends}, (_: unknown, bend: number): number =>
      readBand(frame.bins, this.bends - 1 - bend, this.bends));
    for (let arm: number = 0; arm < this.arms; arm++) {
      this.drawArm(mesh, frame, levels, this.turn + arm * Math.PI * 2 / this.arms);
    }
  }

  private drawArm(mesh: SurfaceMesh, frame: SurfaceFrame, levels: readonly number[], heading: number): void {
    const centreX: number = frame.width / 2;
    const centreY: number = frame.height / 2;
    const pivotAngle: number = heading + Math.sin(this.pivotPhase) * PIVOT_SWING;
    const pivotX: number = centreX + Math.cos(pivotAngle) * PIVOT_DISTANCE * frame.height;
    const pivotY: number = centreY + Math.sin(pivotAngle) * PIVOT_DISTANCE * frame.height;
    let lastX: number = centreX;
    let lastY: number = centreY;
    let lastIntensity: number = REST_INTENSITY;
    levels.forEach((level: number, bend: number): void => {
      const angle: number = heading + (bend % 2 === 0 ? 1 : -1) * level * SWING;
      const radius: number = (bend + 1) / this.bends * ARM_LENGTH * frame.height;
      const x: number = centreX + Math.cos(angle) * radius;
      const y: number = centreY + Math.sin(angle) * radius;
      const intensity: number = REST_INTENSITY + PEAK_INTENSITY * level;
      addArc(
        mesh, lastX, lastY, lastIntensity, x, y, intensity,
        pivotX, pivotY,
        STEPS_PER_BEND, HALF_WIDTH * frame.height
      );
      lastX = x;
      lastY = y;
      lastIntensity = intensity;
    });
  }
}
