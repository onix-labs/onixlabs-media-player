/** Bytes to each column of the chart: two for the moment, one for the thickness, and one spare. */
const COLUMN_BYTES: number = 4;

/** Values a byte can take, and the largest of them. */
const BYTE_VALUES: number = 256;
const BYTE_MAX: number = 255;

/** Largest number two bytes can hold. */
const PAIR_MAX: number = 65535;

/** Least gap told apart between one moment's cloud and the next. */
const MIN_GAP: number = 1e-6;

/**
 * Cloud given off at every moment, drifting outward from where it started.
 *
 * The cloud of each moment is followed for as long as it is remembered. It can be
 * hurried on its way but never turned back, so a gap that opens in the clouds
 * travels outward with them, and is only ever filled by what comes after it.
 */
export class CloudDrift {
  /** Moments followed. */
  private readonly moments: number;

  /** How far a cloud drifts each step when left alone. */
  private readonly pace: number;

  /** How far each moment's cloud has gone, newest first, so always in order. */
  private readonly distances: Float32Array;

  /**
   * @param moments - Moments followed, up to 256
   * @param pace - How far a cloud drifts each step when left alone
   */
  public constructor(moments: number, pace: number) {
    this.moments = moments;
    this.pace = pace;
    this.distances = Float32Array.from({length: moments}, (_: unknown, moment: number): number => moment * pace);
  }

  /**
   * Moves every cloud on by a step, and gives off a new one.
   *
   * @param hurry - Extra distance a cloud is carried this step, from how far it has gone. Never negative
   */
  public step(hurry: (distance: number) => number): void {
    for (let moment: number = this.moments - 1; moment > 0; moment--) {
      const before: number = this.distances[moment - 1];
      this.distances[moment] = before + this.pace + hurry(before);
    }
    this.distances[0] = 0;
  }

  /**
   * Charts which moment's cloud is to be found at each distance, and how thick it is there.
   *
   * The moment is in the first two bytes of a column, whole moments and then parts
   * of one. The third is the thickness, as a share of the greatest.
   *
   * @param chart - Written over, four bytes to a column
   * @param reach - Distance that the last column stands for
   * @param thickest - Greatest thickness, where undisturbed cloud is 1
   */
  public chart(chart: Uint8Array, reach: number, thickest: number): void {
    const columns: number = chart.length / COLUMN_BYTES;
    const last: number = this.moments - 1;
    let moment: number = 0;
    for (let column: number = 0; column < columns; column++) {
      const distance: number = column / (columns - 1) * reach;
      while (moment < last && this.distances[moment + 1] <= distance) moment++;

      let age: number = last;
      let thickness: number = 0;
      if (moment < last) {
        const share: number = (distance - this.distances[moment]) / Math.max(MIN_GAP, this.distances[moment + 1] - this.distances[moment]);
        age = moment + share;
        thickness = this.thicknessAt(moment) * (1 - share) + this.thicknessAt(moment + 1) * share;
      }

      const pair: number = Math.min(PAIR_MAX, Math.round(age * BYTE_VALUES));
      const at: number = column * COLUMN_BYTES;
      chart[at] = Math.floor(pair / BYTE_VALUES);
      chart[at + 1] = pair % BYTE_VALUES;
      chart[at + 2] = Math.round(Math.min(1, thickness / thickest) * BYTE_MAX);
    }
  }

  /**
   * Works out how thick a moment's cloud is, from the room it has to spread into.
   *
   * @param moment - Which moment, 0 being the newest
   * @returns Thickness, where undisturbed cloud is 1
   */
  private thicknessAt(moment: number): number {
    const from: number = Math.max(0, moment - 1);
    const to: number = Math.min(this.moments - 1, moment + 1);
    return this.pace * (to - from) / Math.max(MIN_GAP, this.distances[to] - this.distances[from]);
  }
}
