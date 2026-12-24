/** Bytes per RGBA texel. */
const RGBA_STRIDE: number = 4;

/** Byte that stands for the very edge of a slice, and the largest byte. */
const BYTE_EDGE: number = 128;
const BYTE_MAX: number = 255;

/** Height of a peak at which its slice is at full strength. */
const FULL_HEIGHT: number = 0.3;

/** Height of a peak at which its slice is as tall as can be told. */
const TALLEST: number = 1;

/** An edge of a slice. */
interface SliceEdge {
  /** Where it is, in points from the start. */
  readonly at: number;

  /** Strength of the slice it belongs to, 0 to 1. */
  readonly strength: number;

  /** How tall that slice is, 0 to 1. */
  readonly tallness: number;
}

/**
 * Finds the slices of a ring where a shape rises above a height.
 *
 * Each slice runs from where the shape comes up through the height to where it
 * goes back down, so the slices are as wide as its waves. What is written is how
 * far each point is inside or outside the nearest edge, which stays smooth between
 * points, so a shader can draw the edges cleanly at any size.
 *
 * @param shape - Heights round the ring, about -1 to 1
 * @param height - The height it has to rise above
 * @param span - Distance from an edge, in radians, at which the bytes run out
 * @param texels - Written over: the distance in red, 128 being an edge and more being inside, the strength in green, and how tall its peak is in blue
 */
export function ringSlices(shape: Float32Array, height: number, span: number, texels: Uint8Array): void {
  const points: number = shape.length;
  const edges: SliceEdge[] = findEdges(shape, height, span);
  for (let point: number = 0; point < points; point++) {
    let nearest: number = Infinity;
    let strength: number = 0;
    let tallness: number = 0;
    for (const edge of edges) {
      const apart: number = Math.abs(point - edge.at);
      const gap: number = Math.min(apart, points - apart);
      if (gap < nearest) {
        nearest = gap;
        strength = edge.strength;
        tallness = edge.tallness;
      }
    }
    // A shape that never comes back down is one slice, all the way round.
    if (edges.length === 0 && shape[point] > height) strength = 1;

    const distance: number = Math.min(1, nearest / points * Math.PI * 2 / span) * (shape[point] > height ? 1 : -1);
    texels[point * RGBA_STRIDE] = Math.min(BYTE_MAX, Math.max(0, Math.round(BYTE_EDGE + distance * BYTE_EDGE)));
    texels[point * RGBA_STRIDE + 1] = Math.round(strength * BYTE_MAX);
    texels[point * RGBA_STRIDE + 2] = Math.round(tallness * BYTE_MAX);
  }
}

/**
 * Finds both edges of every slice.
 *
 * @param shape - Heights round the ring
 * @param height - The height it has to rise above
 * @param span - Half the width, in radians, that a slice needs to be at full strength
 * @returns The edges, in pairs
 */
function findEdges(shape: Float32Array, height: number, span: number): SliceEdge[] {
  const points: number = shape.length;
  const edges: SliceEdge[] = [];
  for (let point: number = 0; point < points; point++) {
    const next: number = shape[(point + 1) % points];
    if (shape[point] > height || next <= height) continue;

    const start: number = point + (height - shape[point]) / (next - shape[point]);
    let peak: number = 0;
    let last: number = point + 1;
    while (shape[last % points] > height) {
      peak = Math.max(peak, shape[last % points] - height);
      last++;
    }
    const before: number = shape[(last - 1) % points];
    const end: number = last - 1 + (before - height) / (before - shape[last % points]);

    // Thin slices are faint, so that they come and go without a flicker.
    const halfWidth: number = (end - start) / points * Math.PI;
    const strength: number = Math.min(1, halfWidth / span) * Math.sqrt(Math.min(1, peak / FULL_HEIGHT));
    const tallness: number = Math.min(1, peak / TALLEST);
    edges.push({at: start % points, strength, tallness}, {at: end % points, strength, tallness});
  }
  return edges;
}
