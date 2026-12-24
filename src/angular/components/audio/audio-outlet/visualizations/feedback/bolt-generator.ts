import {addArc} from './add-arc';
import {readBand} from './read-band';
import {SoundSurge} from './sound-surge';
import type {SurfaceFrame} from './surface-frame';
import type {SurfaceGenerator} from './surface-generator';
import type {SurfaceMesh} from './surface-mesh';

/** Bends in the bolt, and radians a full band kicks one aside, when the stage gives none. */
const DEFAULT_BENDS: number = 8;
const DEFAULT_KICK: number = 1;

/** Segments drawn between one bend and the next. */
const STEPS_PER_BEND: number = 10;

/** How far each half of the bolt reaches, as a share of the way to the edge it points at. Just over 1, so that no gap shows. */
const REACH: number = 1.05;

/** Furthest a bend stands out from the bolt's line with every band at full scale, in surface heights. */
const SPREAD: number = 0.47;

/** How sharply the spread rises with quiet sound, and with distance from the centre: below one lifts it. */
const SPREAD_CURVE: number = 0.4;
const TAPER_CURVE: number = 0.4;

/** Steps between one listen to the sound and the next. The bolt glides on in between. */
const LISTEN_EVERY: number = 2;

/** Share of the way each band moves to its latest level every step: slow, so that corners keep their places along the bolt. */
const LEVEL_EASE: number = 0.08;

/** Share of a kick that a held sound keeps. The rest comes only with something new in the band. */
const HELD_KICK: number = 0.25;

/** Share of the way a corner moves each step, outward and back, so that it strikes at once and settles gently. */
const STRIKE_EASE: number = 0.5;
const SETTLE_EASE: number = 0.15;

/** Jump in a band's surge from one listen to the next that counts as something new striking. */
const STRIKE_JUMP: number = 0.4;

/** Steps from a strike to its print, by when the corners have reached their furthest. */
const PRINT_DELAY: number = 4;

/** Fewest steps from one print to the next, so that they stay apart. */
const PRINT_GAP: number = 14;

/** Steps a print takes to fade away, and its brightness when new, as a share of the bolt's own. */
const PRINT_STEPS: number = 60;
const PRINT_INTENSITY: number = 0.75;

/** Sum of the bands under which the sound has died away, and the bolt with it. */
const SILENT_TOTAL: number = 0.01;

/** Radians the bolt turns each step at full bass. */
const BASS_TURN_RATE: number = 0.02;

/** How far out the pivot sits, in lengths of the bolt, beyond the tips so strokes bow gently. */
const PIVOT_DISTANCE: number = 1.5;

/** Radians the pivot drifts each step. */
const PIVOT_RATE: number = 0.004;

/** Brightness at the centre end and at the outer end of the bolt. */
const CORE_INTENSITY: number = 0.35;
const TIP_INTENSITY: number = 1;

/** Half the width of the bolt, in surface heights. */
const HALF_WIDTH: number = 0.009;

/** Everything that decides how the bolt looks at one moment. */
interface BoltShape {
  /** Loudness of each band, treble first, which sets how much of the length it takes. */
  readonly levels: readonly number[];

  /** How hard each band kicks its corner, 0 to 1, treble first. */
  readonly kicks: readonly number[];

  /** Which way the bolt lies, and where its strokes bow about, in radians. */
  readonly turn: number;
  readonly pivotAngle: number;
}

/** A copy of the bolt, left where it was when something struck. */
interface Print {
  readonly shape: BoltShape;

  /** Steps since it was left. */
  age: number;
}

/**
 * One jagged bolt from the centre to the edge of the frame, and its opposite.
 *
 * Treble is nearest the centre and bass at the tip. Each band takes a share of
 * the length as large as its share of the sound, and kicks its corner aside, each
 * opposite to the last: a little while a sound is held, and hard when a new one
 * strikes. Bass turns the whole bolt.
 *
 * Each strike also leaves a print of the bolt behind, which stays where it is and
 * fades as a whole. The prints are redrawn each step, so the layer this is drawn on
 * must keep nothing from one step to the next, or the bolt would smear as it moves.
 */
export class BoltGenerator implements SurfaceGenerator {
  private readonly bends: number;
  private readonly kick: number;

  /** Loudness of each band, and how hard it kicks, treble first. */
  private readonly levels: number[];
  private readonly kicks: number[];

  private readonly surge: SoundSurge;
  private prints: readonly Print[] = [];
  private steps: number = 0;

  /** Steps until the strike just heard is printed, or nothing while none is waiting. */
  private printIn: number | null = null;

  /** Steps since the last strike that was printed. */
  private sinceStrike: number = PRINT_GAP;

  private turn: number = 0;
  private pivotAngle: number = 0;

  public constructor(args: readonly number[]) {
    this.bends = Math.max(1, Math.floor(args[0] ?? DEFAULT_BENDS));
    this.kick = args[1] ?? DEFAULT_KICK;
    this.levels = new Array<number>(this.bends).fill(0);
    this.kicks = new Array<number>(this.bends).fill(0);
    this.surge = new SoundSurge(this.bends);
  }

  public draw(mesh: SurfaceMesh, frame: SurfaceFrame): void {
    this.turn = (this.turn + BASS_TURN_RATE * readBand(frame.bins, 0, this.bends)) % (Math.PI * 2);
    this.pivotAngle = (this.pivotAngle + PIVOT_RATE) % (Math.PI * 2);
    if (this.steps++ % LISTEN_EVERY === 0) this.listen(frame.decibels);
    this.moveCorners(frame.bins);
    this.agePrints();

    for (const print of this.prints) {
      this.drawShape(mesh, frame, print.shape, PRINT_INTENSITY * (1 - print.age / PRINT_STEPS));
    }
    this.drawShape(mesh, frame, {levels: this.levels, kicks: this.kicks, turn: this.turn, pivotAngle: this.pivotAngle}, 1);
  }

  /** Hears whether anything new has struck, and if so has it printed. */
  private listen(decibels: Float32Array): void {
    const before: readonly number[] = [...this.surge.bands];
    this.surge.hear(decibels);
    const struck: boolean = this.surge.bands.some((surge: number, band: number): boolean => surge - before[band] > STRIKE_JUMP);
    if (!struck || this.sinceStrike < PRINT_GAP) return;
    this.printIn = PRINT_DELAY;
    this.sinceStrike = 0;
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

  /** Fades the prints a step further, and leaves a new one when it is due. */
  private agePrints(): void {
    this.sinceStrike++;
    for (const print of this.prints) print.age++;
    this.prints = this.prints.filter((print: Print): boolean => print.age < PRINT_STEPS);
    if (this.printIn === null || --this.printIn > 0) return;

    this.printIn = null;
    const shape: BoltShape = {levels: [...this.levels], kicks: [...this.kicks], turn: this.turn, pivotAngle: this.pivotAngle};
    this.prints = [...this.prints, {shape, age: 0}];
  }

  private drawShape(mesh: SurfaceMesh, frame: SurfaceFrame, shape: BoltShape, intensity: number): void {
    const total: number = shape.levels.reduce((sum: number, level: number): number => sum + level, 0);
    if (total < SILENT_TOTAL) return;
    for (const side of [1, -1]) this.drawSide(mesh, frame, shape, total, intensity, side);
  }

  /**
   * Measures how far it is along the bolt to the edge of the frame.
   *
   * A level bolt meets the sides, and an upright one the top and bottom.
   *
   * @param frame - What is being drawn on
   * @param turn - Which way the bolt lies, in radians
   * @param aside - How far to one side of the bolt's line to start, in surface pixels
   * @param side - Which half to follow, 1 or -1
   * @returns The distance, in surface pixels
   */
  private edgeFrom(frame: SurfaceFrame, turn: number, aside: number, side: number): number {
    const alongX: number = Math.cos(turn) * side;
    const alongY: number = Math.sin(turn) * side;
    const toSides: number = (frame.width / 2 + aside * side * alongY * Math.sign(alongX)) / Math.abs(alongX);
    const toEnds: number = (frame.height / 2 - aside * side * alongX * Math.sign(alongY)) / Math.abs(alongY);
    return Math.min(toSides, toEnds);
  }

  private drawSide(
    mesh: SurfaceMesh, frame: SurfaceFrame, shape: BoltShape, total: number, intensity: number, side: number
  ): void {
    const centreX: number = frame.width / 2;
    const centreY: number = frame.height / 2;
    const spread: number = Math.pow(total / this.bends, SPREAD_CURVE) * SPREAD * frame.height * side;
    const alongX: number = Math.cos(shape.turn);
    const alongY: number = Math.sin(shape.turn);
    const asides: readonly number[] = shape.kicks.map((kick: number, bend: number): number =>
      (bend % 2 === 0 ? 1 : -1) * Math.sin(Math.min(Math.PI / 2, kick * this.kick)) * spread);
    // A tip kicked aside can have further to go than the line itself, near a corner of the frame.
    const tip: number = asides[asides.length - 1];
    const edge: number = Math.max(this.edgeFrom(frame, shape.turn, 0, side), this.edgeFrom(frame, shape.turn, tip, side));
    const length: number = edge * REACH * side;
    const pivotX: number = centreX + Math.cos(shape.pivotAngle) * PIVOT_DISTANCE * length;
    const pivotY: number = centreY + Math.sin(shape.pivotAngle) * PIVOT_DISTANCE * length;

    let lastX: number = centreX;
    let lastY: number = centreY;
    let covered: number = 0;
    shape.levels.forEach((level: number, bend: number): void => {
      const from: number = covered / total;
      covered += level;
      const along: number = covered / total;
      const aside: number = asides[bend] * Math.pow(along, TAPER_CURVE);
      const x: number = centreX + alongX * along * length - alongY * aside;
      const y: number = centreY + alongY * along * length + alongX * aside;
      addArc(
        mesh,
        lastX, lastY, intensity * (CORE_INTENSITY + (TIP_INTENSITY - CORE_INTENSITY) * from),
        x, y, intensity * (CORE_INTENSITY + (TIP_INTENSITY - CORE_INTENSITY) * along),
        pivotX, pivotY,
        STEPS_PER_BEND, HALF_WIDTH * frame.height
      );
      lastX = x;
      lastY = y;
    });
  }
}
