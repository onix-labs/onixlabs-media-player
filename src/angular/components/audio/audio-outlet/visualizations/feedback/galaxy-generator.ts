import {addArc} from './add-arc';
import {readBand} from './read-band';
import type {SurfaceFrame} from './surface-frame';
import type {SurfaceGenerator} from './surface-generator';
import type {SurfaceMesh} from './surface-mesh';

/** Bands, each drawn as an arm and its opposite, when the stage gives none. */
const DEFAULT_ARMS: number = 7;

/** Segments along each arm. */
const ARM_STEPS: number = 28;

/** Length of an arm at full scale, in surface heights. */
const ARM_LENGTH: number = 0.48;

/** Radians the arms turn each step, before and because of the bass. */
const TURN_RATE: number = 0.004;
const BASS_TURN_RATE: number = 0.03;

/** Half the width of an arm in silence, and what loudness adds, in surface heights. */
const HALF_WIDTH: number = 0.004;
const LOUD_HALF_WIDTH: number = 0.008;

/** Brightness at the centre and at the tip, which fades so its end leaves no hard edge. */
const CORE_INTENSITY: number = 0.9;
const TIP_INTENSITY: number = 0.05;

/** Range of a sample byte. */
const SAMPLE_RANGE: number = 255;

/**
 * Curved arms about the centre, one opposite pair for each band.
 *
 * An arm is as long as its band is loud. Each bends about a pivot placed by the
 * waveform, so the arms flick like whips as the sound moves.
 */
export class GalaxyGenerator implements SurfaceGenerator {
  private readonly arms: number;
  private turn: number = 0;

  public constructor(args: readonly number[]) {
    this.arms = Math.max(1, Math.floor(args[0] ?? DEFAULT_ARMS));
  }

  public draw(mesh: SurfaceMesh, frame: SurfaceFrame): void {
    this.turn = (this.turn + TURN_RATE + BASS_TURN_RATE * readBand(frame.bins, 0, this.arms)) % (Math.PI * 2);
    for (let arm: number = 0; arm < this.arms; arm++) this.drawPair(mesh, frame, arm);
  }

  private drawPair(mesh: SurfaceMesh, frame: SurfaceFrame, arm: number): void {
    const level: number = readBand(frame.bins, arm, this.arms);
    if (level <= 0) return;

    const angle: number = this.turn + arm * Math.PI / this.arms;
    const length: number = level * ARM_LENGTH * frame.height;
    const tipX: number = Math.cos(angle) * length;
    const tipY: number = Math.sin(angle) * length;

    const quarter: number = Math.floor(frame.samples.length / 4);
    const along: number = frame.samples[arm] / SAMPLE_RANGE;
    const aside: number = 1 - frame.samples[quarter + arm] / SAMPLE_RANGE;
    const pivotX: number = along * tipX + aside * tipY;
    const pivotY: number = along * tipY - aside * tipX;

    const centreX: number = frame.width / 2;
    const centreY: number = frame.height / 2;
    const halfWidth: number = (HALF_WIDTH + LOUD_HALF_WIDTH * level) * frame.height;
    for (const side of [1, -1]) {
      addArc(
        mesh,
        centreX, centreY, CORE_INTENSITY,
        centreX + tipX * side, centreY + tipY * side, TIP_INTENSITY,
        centreX + pivotX * side, centreY + pivotY * side,
        ARM_STEPS, halfWidth
      );
    }
  }
}
