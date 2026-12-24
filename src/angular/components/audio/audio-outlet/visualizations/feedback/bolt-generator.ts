import {addArc} from './add-arc';
import {readBand} from './read-band';
import type {SurfaceFrame} from './surface-frame';
import type {SurfaceGenerator} from './surface-generator';
import type {SurfaceMesh} from './surface-mesh';

/** Bends in the bolt, and radians a full band kicks one aside, when the stage gives none. */
const DEFAULT_BENDS: number = 8;
const DEFAULT_KICK: number = 1;

/** Segments drawn between one bend and the next. */
const STEPS_PER_BEND: number = 10;

/** Length of the bolt with every band at full scale, in surface heights. */
const LENGTH: number = 0.47;

/** How sharply the length rises with quiet sound: below one lifts it. */
const LENGTH_CURVE: number = 0.6;

/** Radians the bolt turns each step at full bass. */
const BASS_TURN_RATE: number = 0.04;

/** How far out the pivot sits, in surface heights, beyond the tips so strokes bow gently. */
const PIVOT_DISTANCE: number = 0.7;

/** Radians the pivot drifts each step. */
const PIVOT_RATE: number = 0.008;

/** Brightness at the centre end and at the outer end of the bolt. */
const CORE_INTENSITY: number = 0.35;
const TIP_INTENSITY: number = 1;

/** Half the width of the bolt, in surface heights. */
const HALF_WIDTH: number = 0.0055;

/**
 * One jagged bolt from the centre, and its opposite.
 *
 * Treble is nearest the centre and bass at the tip. Each band takes a share of
 * the length as large as its share of the sound, and kicks its bend aside by
 * how loud it is, each opposite to the last. Bass turns the whole bolt.
 */
export class BoltGenerator implements SurfaceGenerator {
  private readonly bends: number;
  private readonly kick: number;
  private turn: number = 0;
  private pivotAngle: number = 0;

  public constructor(args: readonly number[]) {
    this.bends = Math.max(1, Math.floor(args[0] ?? DEFAULT_BENDS));
    this.kick = args[1] ?? DEFAULT_KICK;
  }

  public draw(mesh: SurfaceMesh, frame: SurfaceFrame): void {
    this.turn = (this.turn + BASS_TURN_RATE * readBand(frame.bins, 0, this.bends)) % (Math.PI * 2);
    this.pivotAngle = (this.pivotAngle + PIVOT_RATE) % (Math.PI * 2);
    const levels: number[] = Array.from({length: this.bends}, (_: unknown, bend: number): number =>
      readBand(frame.bins, this.bends - 1 - bend, this.bends));
    const total: number = levels.reduce((sum: number, level: number): number => sum + level, 0);
    if (total <= 0) return;

    for (const side of [1, -1]) this.drawSide(mesh, frame, levels, total, side);
  }

  private drawSide(
    mesh: SurfaceMesh, frame: SurfaceFrame, levels: readonly number[], total: number, side: number
  ): void {
    const centreX: number = frame.width / 2;
    const centreY: number = frame.height / 2;
    const length: number = Math.pow(total / this.bends, LENGTH_CURVE) * LENGTH * frame.height * side;
    const pivotX: number = centreX + Math.cos(this.pivotAngle) * PIVOT_DISTANCE * frame.height * side;
    const pivotY: number = centreY + Math.sin(this.pivotAngle) * PIVOT_DISTANCE * frame.height * side;

    let lastX: number = centreX;
    let lastY: number = centreY;
    let covered: number = 0;
    levels.forEach((level: number, bend: number): void => {
      const from: number = covered / total;
      covered += level;
      const along: number = covered / total;
      const angle: number = this.turn + (bend % 2 === 0 ? 1 : -1) * level * this.kick;
      const x: number = centreX + Math.cos(angle) * along * length;
      const y: number = centreY + Math.sin(angle) * along * length;
      addArc(
        mesh,
        lastX, lastY, CORE_INTENSITY + (TIP_INTENSITY - CORE_INTENSITY) * from,
        x, y, CORE_INTENSITY + (TIP_INTENSITY - CORE_INTENSITY) * along,
        pivotX, pivotY,
        STEPS_PER_BEND, HALF_WIDTH * frame.height
      );
      lastX = x;
      lastY = y;
    });
  }
}
