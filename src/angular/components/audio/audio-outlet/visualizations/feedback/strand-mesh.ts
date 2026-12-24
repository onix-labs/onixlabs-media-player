/** Floats per vertex: x, y, how far round the ring, how far across the strand, brightness. */
const VERTEX_STRIDE: number = 5;

/** Corners of the two triangles that fill one length of a strand. */
const LENGTH_CORNERS: number = 6;

/** Shortest step along a strand that gives a direction, in half the shorter side of the view. */
const MIN_STEP: number = 1e-6;

/** How much tighter a bend is taken to be than it is, to stay clear of folding. */
const FOLD_MARGIN: number = 1.2;

/**
 * Glowing strands wrapped into rings, each traced as a ribbon of even width.
 *
 * A strand is followed point by point and the ribbon laid square to its path, so
 * it is as thick on the steepest part of a waveform as on the flattest.
 */
export class StrandMesh {
  /** The corners of the ribbons. */
  public readonly vertices: Float32Array<ArrayBuffer>;

  /** Which corners make each triangle. These never change. */
  public readonly indices: Uint16Array<ArrayBuffer>;

  private readonly points: number;
  private readonly halfWidth: number;

  /** Direction of each point from the middle, and where the strand being laid out has it, with one more at either end. */
  private readonly cosines: Float32Array;
  private readonly sines: Float32Array;
  private readonly xs: Float32Array;
  private readonly ys: Float32Array;

  /**
   * @param strands - How many strands there are
   * @param points - Points round each one
   * @param halfWidth - Half the width of a ribbon, glow and all
   */
  public constructor(strands: number, points: number, halfWidth: number) {
    this.points = points;
    this.halfWidth = halfWidth;

    this.cosines = Float32Array.from({length: points}, (_: unknown, point: number): number => Math.cos(point / points * Math.PI * 2));
    this.sines = Float32Array.from({length: points}, (_: unknown, point: number): number => Math.sin(point / points * Math.PI * 2));
    this.xs = new Float32Array(points + 3);
    this.ys = new Float32Array(points + 3);

    // One more point than there are lengths, as the last meets the first with a different distance round.
    const perStrand: number = (points + 1) * 2;
    this.vertices = new Float32Array(strands * perStrand * VERTEX_STRIDE);
    this.indices = new Uint16Array(strands * points * LENGTH_CORNERS);
    let at: number = 0;
    for (let strand: number = 0; strand < strands; strand++) {
      for (let point: number = 0; point < points; point++) {
        const corner: number = strand * perStrand + point * 2;
        this.indices.set([corner, corner + 1, corner + 2, corner + 2, corner + 1, corner + 3], at);
        at += LENGTH_CORNERS;
      }
    }
  }

  /**
   * Lays out one strand.
   *
   * @param strand - Which strand
   * @param radii - Distance from the middle at each point round it
   * @param lights - Brightness at each point
   * @param turn - Turns the strand is rotated by, clockwise
   */
  public setStrand(strand: number, radii: Float32Array, lights: Float32Array, turn: number): void {
    const points: number = this.points;
    const turnCosine: number = Math.cos(turn * Math.PI * 2);
    const turnSine: number = Math.sin(turn * Math.PI * 2);
    for (let slot: number = 0; slot < points + 3; slot++) {
      const point: number = (slot - 1 + points) % points;
      const cosine: number = this.cosines[point];
      const sine: number = this.sines[point];
      this.xs[slot] = (cosine * turnCosine - sine * turnSine) * radii[point];
      this.ys[slot] = -(sine * turnCosine + cosine * turnSine) * radii[point];
    }

    let at: number = strand * (points + 1) * 2 * VERTEX_STRIDE;
    for (let point: number = 0; point <= points; point++) {
      const x: number = this.xs[point + 1];
      const y: number = this.ys[point + 1];
      const alongX: number = this.xs[point + 2] - this.xs[point];
      const alongY: number = this.ys[point + 2] - this.ys[point];
      const along: number = Math.max(MIN_STEP, Math.hypot(alongX, alongY));
      const bend: number = this.bendAt(point) * this.halfWidth;
      for (const edge of [-1, 1]) {
        // Drawn in where the strand turns too tightly for its width, or the ribbon would fold over itself.
        const side: number = edge / Math.max(1, bend * edge * FOLD_MARGIN);
        const scale: number = this.halfWidth / along;
        this.vertices[at] = x - alongY * scale * side;
        this.vertices[at + 1] = y + alongX * scale * side;
        this.vertices[at + 2] = point / points;
        this.vertices[at + 3] = side;
        this.vertices[at + 4] = lights[point % points];
        at += VERTEX_STRIDE;
      }
    }
  }

  /**
   * Works out how tightly the strand being laid out turns at a point.
   *
   * @param point - Which point
   * @returns One over the radius of the turn, positive when it turns toward the side counted as 1
   */
  private bendAt(point: number): number {
    const beforeX: number = this.xs[point + 1] - this.xs[point];
    const beforeY: number = this.ys[point + 1] - this.ys[point];
    const afterX: number = this.xs[point + 2] - this.xs[point + 1];
    const afterY: number = this.ys[point + 2] - this.ys[point + 1];
    const length: number = Math.max(MIN_STEP, (Math.hypot(beforeX, beforeY) + Math.hypot(afterX, afterY)) / 2);
    return Math.atan2(beforeX * afterY - beforeY * afterX, beforeX * afterX + beforeY * afterY) / length;
  }
}
