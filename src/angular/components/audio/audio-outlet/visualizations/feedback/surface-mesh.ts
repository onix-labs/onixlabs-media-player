/** Floats per vertex: x, y, intensity. */
const VERTEX_STRIDE: number = 3;

/** Vertices the mesh holds; geometry past this is dropped rather than wrapped. */
const MAX_VERTICES: number = 49152;

/** Vertices one segment takes: two quads sharing a bright spine. */
const SEGMENT_VERTICES: number = 12;

/** Sides of a dot, few enough to stay cheap and enough to look round. */
const DOT_SIDES: number = 8;

/** Vertices one dot takes: a fan of triangles about its centre. */
const DOT_VERTICES: number = DOT_SIDES * 3;

/** Shortest segment worth drawing, in surface pixels. */
const MIN_LENGTH: number = 1e-3;

/**
 * A triangle list of soft-edged strokes and dots.
 *
 * WebGL lines carry no coverage, so they alias. Every shape here is brightest
 * along its middle and falls to nothing at its edge, which antialiases it with
 * no more than interpolated vertex intensity.
 */
export class SurfaceMesh {
  private readonly values: Float32Array<ArrayBuffer> = new Float32Array(MAX_VERTICES * VERTEX_STRIDE);
  private used: number = 0;

  /** Bytes a vertex buffer needs to hold a full mesh. */
  public get byteLength(): number {
    return this.values.byteLength;
  }

  /** Vertices added since the last clear. */
  public get vertexCount(): number {
    return this.used;
  }

  /** The vertices added so far, viewed rather than copied. */
  public get vertices(): Float32Array<ArrayBuffer> {
    return this.values.subarray(0, this.used * VERTEX_STRIDE);
  }

  /** Empties the mesh for the next pass. */
  public clear(): void {
    this.used = 0;
  }

  /** Adds a stroke whose brightness runs evenly from one end to the other. */
  public addSegment(
    fromX: number, fromY: number, fromIntensity: number,
    toX: number, toY: number, toIntensity: number,
    halfWidth: number
  ): void {
    const deltaX: number = toX - fromX;
    const deltaY: number = toY - fromY;
    const length: number = Math.hypot(deltaX, deltaY);
    if (length < MIN_LENGTH || this.used + SEGMENT_VERTICES > MAX_VERTICES) return;

    const acrossX: number = -deltaY / length * halfWidth;
    const acrossY: number = deltaX / length * halfWidth;
    for (const side of [1, -1]) {
      const edgeX: number = acrossX * side;
      const edgeY: number = acrossY * side;
      this.addVertex(fromX, fromY, fromIntensity);
      this.addVertex(toX, toY, toIntensity);
      this.addVertex(fromX + edgeX, fromY + edgeY, 0);
      this.addVertex(fromX + edgeX, fromY + edgeY, 0);
      this.addVertex(toX, toY, toIntensity);
      this.addVertex(toX + edgeX, toY + edgeY, 0);
    }
  }

  /** Adds a round point of light. */
  public addDot(x: number, y: number, intensity: number, radius: number): void {
    if (this.used + DOT_VERTICES > MAX_VERTICES) return;
    for (let side: number = 0; side < DOT_SIDES; side++) {
      const from: number = side / DOT_SIDES * Math.PI * 2;
      const to: number = (side + 1) / DOT_SIDES * Math.PI * 2;
      this.addVertex(x, y, intensity);
      this.addVertex(x + Math.cos(from) * radius, y + Math.sin(from) * radius, 0);
      this.addVertex(x + Math.cos(to) * radius, y + Math.sin(to) * radius, 0);
    }
  }

  private addVertex(x: number, y: number, intensity: number): void {
    const at: number = this.used * VERTEX_STRIDE;
    this.values[at] = x;
    this.values[at + 1] = y;
    this.values[at + 2] = intensity;
    this.used++;
  }
}
