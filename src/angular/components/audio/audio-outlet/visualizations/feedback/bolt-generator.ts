import {addArc} from './add-arc';
import {readBand} from './read-band';
import {SoundSurge} from './sound-surge';
import type {SurfaceFrame} from './surface-frame';
import type {SurfaceGenerator} from './surface-generator';
import type {SurfaceMesh} from './surface-mesh';

/** Bends in the bolt, radians a full band kicks one aside, and radians the rim turns each step, when the stage gives none. */
const DEFAULT_BENDS: number = 8;
const DEFAULT_KICK: number = 1;
const DEFAULT_RIM_TURN: number = 0;

/** Segments drawn between one bend and the next. */
const STEPS_PER_BEND: number = 10;

/** How far each half of the bolt reaches, in surface heights, which makes the whole of it 80% as wide as the frame is high. */
const REACH: number = 0.4;

/** Furthest a bend stands out from the bolt's line with every band at full scale, in surface heights. */
const SPREAD: number = 0.47;

/** How sharply the spread rises with quiet sound, and with distance from the centre: below one lifts it. */
const SPREAD_CURVE: number = 0.4;
const TAPER_CURVE: number = 0.4;

/** Share of the way each band moves to its latest level every step: slow, so that corners keep their places along the bolt. */
const LEVEL_EASE: number = 0.22;

/** Share of a kick that a held sound keeps. The rest comes only with something new in the band. */
const HELD_KICK: number = 0.25;

/** Share of the way a corner moves each step, outward and back, so that it strikes at once and settles gently. */
const STRIKE_EASE: number = 0.875;
const SETTLE_EASE: number = 0.39;

/** Sum of the bands under which the sound has died away, and the bolt with it. */
const SILENT_TOTAL: number = 0.01;

/** How far out the pivot sits, in lengths of the bolt, beyond the tips so strokes bow gently. */
const PIVOT_DISTANCE: number = 1.5;

/** Radians the pivot drifts each step. */
const PIVOT_RATE: number = 0.012;

/** Brightness at the centre end and at the outer end of the bolt. */
const CORE_INTENSITY: number = 0.35;
const TIP_INTENSITY: number = 1;

/** Half the width of the bolt, in surface heights. */
const HALF_WIDTH: number = 0.009;

/**
 * One jagged bolt from the centre, and its opposite, always the same length.
 *
 * Treble is nearest the centre and bass at the tip. Each band takes a share of
 * the length as large as its share of the sound, and kicks its corner aside, each
 * opposite to the last: a little while a sound is held, and hard when a new one
 * strikes.
 *
 * It can turn with a Stretch behind it, which turns more the further out it is. The
 * bolt is stiff, so it keeps pace with whatever is level with its tips.
 */
export class BoltGenerator implements SurfaceGenerator {
  private readonly bends: number;
  private readonly kick: number;
  private readonly rimTurn: number;

  /** Loudness of each band, and how hard it kicks, treble first. */
  private readonly levels: number[];
  private readonly kicks: number[];

  private readonly surge: SoundSurge;
  private turn: number = 0;
  private pivotAngle: number = 0;

  public constructor(args: readonly number[]) {
    this.bends = Math.max(1, Math.floor(args[0] ?? DEFAULT_BENDS));
    this.kick = args[1] ?? DEFAULT_KICK;
    this.rimTurn = args[2] ?? DEFAULT_RIM_TURN;
    this.levels = new Array<number>(this.bends).fill(0);
    this.kicks = new Array<number>(this.bends).fill(0);
    this.surge = new SoundSurge(this.bends);
  }

  public draw(mesh: SurfaceMesh, frame: SurfaceFrame): void {
    this.turn = (this.turn + this.rimTurn * REACH * frame.height / (frame.width / 2)) % (Math.PI * 2);
    this.pivotAngle = (this.pivotAngle + PIVOT_RATE) % (Math.PI * 2);
    this.surge.hear(frame.decibels);
    this.moveCorners(frame.bins);

    const total: number = this.levels.reduce((sum: number, level: number): number => sum + level, 0);
    if (total < SILENT_TOTAL) return;
    for (const side of [1, -1]) this.drawSide(mesh, frame, total, side);
  }

  /** Eases each band's loudness and kick toward the latest sound. */
  private moveCorners(bins: Uint8Array): void {
    for (let bend: number = 0; bend < this.bends; bend++) {
      const band: number = this.bends - 1 - bend;
      const level: number = readBand(bins, band, this.bends);
      const kick: number = level * (HELD_KICK + (1 - HELD_KICK) * this.surge.bands[band]);
      this.levels[bend] += (level - this.levels[bend]) * LEVEL_EASE;
      this.kicks[bend] += (kick - this.kicks[bend]) * (kick > this.kicks[bend] ? STRIKE_EASE : SETTLE_EASE);
    }
  }

  private drawSide(mesh: SurfaceMesh, frame: SurfaceFrame, total: number, side: number): void {
    const centreX: number = frame.width / 2;
    const centreY: number = frame.height / 2;
    const spread: number = Math.pow(total / this.bends, SPREAD_CURVE) * SPREAD * frame.height * side;
    const alongX: number = Math.cos(this.turn);
    const alongY: number = Math.sin(this.turn);
    const asides: readonly number[] = this.kicks.map((kick: number, bend: number): number =>
      (bend % 2 === 0 ? 1 : -1) * Math.sin(Math.min(Math.PI / 2, kick * this.kick)) * spread);
    const length: number = REACH * frame.height * side;
    const pivotX: number = centreX + Math.cos(this.pivotAngle) * PIVOT_DISTANCE * length;
    const pivotY: number = centreY + Math.sin(this.pivotAngle) * PIVOT_DISTANCE * length;

    let lastX: number = centreX;
    let lastY: number = centreY;
    let covered: number = 0;
    this.levels.forEach((level: number, bend: number): void => {
      const from: number = covered / total;
      covered += level;
      const along: number = covered / total;
      const aside: number = asides[bend] * Math.pow(along, TAPER_CURVE);
      const x: number = centreX + alongX * along * length - alongY * aside;
      const y: number = centreY + alongY * along * length + alongX * aside;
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
