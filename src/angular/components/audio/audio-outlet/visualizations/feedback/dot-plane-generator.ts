import {readBand} from './read-band';
import type {SurfaceFrame} from './surface-frame';
import type {SurfaceGenerator} from './surface-generator';
import type {SurfaceMesh} from './surface-mesh';

/** Rows, and dots per row, when the stage gives none. */
const DEFAULT_SIZE: number = 40;

/** Steps the live row is held before it is released and a new one starts. */
const STEPS_PER_ROW: number = 3;

/** Height of a full-scale dot, in grid spacings. */
const PEAK_HEIGHT: number = 11;

/** Speed a falling dot gains each step, in grid spacings. */
const GRAVITY: number = 0.004;

/** Share of its speed a dot keeps when it bounces, which takes it back to under half the height it fell from. */
const BOUNCE: number = 0.68;

/** Slowest speed that still bounces. Anything less would be a tremble, so the dot settles. */
const SETTLING_SPEED: number = 0.03;

/** Camera height over its distance. */
const CAMERA_SLOPE: number = 0.55;

/** Distance to the camera, as a multiple of the plane's width. */
const CAMERA_DISTANCE: number = 1.9;

/** Size of the plane in the frame, as a multiple of the surface height. */
const ZOOM: number = 2.0;

/** How far below the middle of the frame the plane sits, in surface heights. */
const DROP: number = 0.03;

/** Furthest the plane turns either way, in radians. */
const SWAY: number = 0.3;

/** Radians the sway's own cycle advances each step: about forty seconds. */
const SWAY_RATE: number = 0.0026;

/** Brightness of a dot at rest. */
const REST_INTENSITY: number = 0.2;

/** Extra brightness of a dot at full height. */
const PEAK_INTENSITY: number = 0.7;

/** Share of its brightness a dot keeps by the far edge. */
const OLDEST_FRACTION: number = 0.4;

/** Radius of a dot, in surface heights, at the middle of the plane. */
const DOT_RADIUS: number = 0.0085;

/**
 * A plane of dots: across is pitch, up is loudness, away is the recent past.
 * Bass runs down the middle and treble out to both sides, so the plane is balanced.
 *
 * The nearest row is live. Every few steps it is released, and from then on its
 * dots fall under gravity while newer rows push it away from the viewer. They
 * bounce where they land, lower each time, which carries the sound on to the far edge.
 */
export class DotPlaneGenerator implements SurfaceGenerator {
  private readonly size: number;
  private readonly heights: Float32Array;
  private readonly speeds: Float32Array;
  private liveRow: number = 0;
  private stepsHeld: number = 0;
  private swayPhase: number = 0;

  public constructor(args: readonly number[]) {
    this.size = Math.max(2, Math.floor(args[0] ?? DEFAULT_SIZE));
    this.heights = new Float32Array(this.size * this.size);
    this.speeds = new Float32Array(this.size * this.size);
  }

  public draw(mesh: SurfaceMesh, frame: SurfaceFrame): void {
    if (this.stepsHeld >= STEPS_PER_ROW) {
      this.stepsHeld = 0;
      this.liveRow = (this.liveRow + 1) % this.size;
    }
    this.dropReleasedRows();
    this.raiseLiveRow(frame.bins);
    this.project(mesh, frame);
    this.stepsHeld++;
    this.swayPhase += SWAY_RATE;
  }

  private dropReleasedRows(): void {
    for (let dot: number = 0; dot < this.heights.length; dot++) {
      const settled: boolean = this.heights[dot] <= 0 && this.speeds[dot] === 0;
      if (Math.floor(dot / this.size) === this.liveRow || settled) continue;
      this.speeds[dot] += GRAVITY;
      this.heights[dot] -= this.speeds[dot];
      if (this.heights[dot] <= 0) this.land(dot);
    }
  }

  /** Sends a dot that has reached the plane back up, or settles it if it has too little speed left. */
  private land(dot: number): void {
    this.heights[dot] = 0;
    this.speeds[dot] = this.speeds[dot] > SETTLING_SPEED ? -this.speeds[dot] * BOUNCE : 0;
  }

  private raiseLiveRow(bins: Uint8Array): void {
    const bands: number = Math.ceil(this.size / 2);
    const levels: number[] = Array.from({length: bands}, (_: unknown, band: number): number =>
      readBand(bins, band, bands));
    for (let column: number = 0; column < this.size; column++) {
      const band: number = Math.floor(Math.abs(column - (this.size - 1) / 2));
      const inner: number = levels[Math.max(0, band - 1)];
      const outer: number = levels[Math.min(bands - 1, band + 1)];
      // Eased into its neighbours, so the row reads as a surface rather than loose dots.
      const level: number = levels[band] / 2 + (inner + outer) / 4;
      const dot: number = this.liveRow * this.size + column;
      // Squared, so the loud bands stand clear of the quiet ones.
      this.heights[dot] = level * level * PEAK_HEIGHT;
      this.speeds[dot] = 0;
    }
  }

  private project(mesh: SurfaceMesh, frame: SurfaceFrame): void {
    const turn: number = Math.sin(this.swayPhase) * SWAY;
    const cosTurn: number = Math.cos(turn);
    const sinTurn: number = Math.sin(turn);
    const tilt: number = Math.atan(CAMERA_SLOPE);
    const cosTilt: number = Math.cos(tilt);
    const sinTilt: number = Math.sin(tilt);
    const middle: number = (this.size - 1) / 2;
    const distance: number = this.size * CAMERA_DISTANCE;
    const scrolled: number = this.stepsHeld / STEPS_PER_ROW;

    for (let dot: number = 0; dot < this.heights.length; dot++) {
      const row: number = Math.floor(dot / this.size);
      const age: number = (this.liveRow - row + this.size) % this.size;
      const across: number = dot % this.size - middle;
      const away: number = (age === 0 ? 0 : age - 1 + scrolled) - middle;
      const height: number = this.heights[dot];

      const x: number = across * cosTurn - away * sinTurn;
      const z: number = across * sinTurn + away * cosTurn;
      const up: number = height * cosTilt + z * sinTilt;
      const depth: number = distance + z * cosTilt - height * sinTilt;
      const scale: number = ZOOM * frame.height / depth;

      const lift: number = Math.min(1, height / PEAK_HEIGHT);
      const fading: number = 1 - age / this.size;
      mesh.addDot(
        frame.width / 2 + x * scale,
        frame.height * (0.5 - DROP) + up * scale,
        (REST_INTENSITY + PEAK_INTENSITY * Math.sqrt(lift)) * (OLDEST_FRACTION + (1 - OLDEST_FRACTION) * fading),
        DOT_RADIUS * frame.height * distance / depth * (1 + lift * 0.7)
      );
    }
  }
}
