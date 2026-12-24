import type {RingSlice} from './struck-slices';

/** Bytes per RGBA texel. */
const RGBA_STRIDE: number = 4;

/** Byte that stands for the very edge of a slice, and the largest byte. */
const BYTE_EDGE: number = 128;
const BYTE_MAX: number = 255;

/**
 * Writes out the slices of a ring.
 *
 * What is written is how far each point is inside or outside the nearest edge,
 * which stays smooth between points, so a shader can draw the edges cleanly at
 * any size. Where slices overlap, the one that a point is deepest inside wins.
 *
 * @param slices - The slices
 * @param turn - How far the ring has turned under them, as a share of the way round
 * @param span - Distance from an edge, in radians, at which the bytes run out
 * @param texels - Written over, a texel to each point: the distance in red, 128 being an edge and more being inside, the strength in green, and how tall it is in blue
 */
export function ringSlices(slices: readonly RingSlice[], turn: number, span: number, texels: Uint8Array): void {
  const points: number = texels.length / RGBA_STRIDE;
  for (let point: number = 0; point < points; point++) {
    let deepest: number = -Infinity;
    let strength: number = 0;
    let tallness: number = 0;
    for (const slice of slices) {
      const apart: number = point / points + turn - slice.middle;
      const inside: number = slice.halfWidth - Math.abs(apart - Math.round(apart));
      if (inside > deepest) {
        deepest = inside;
        strength = slice.strength;
        tallness = slice.tallness;
      }
    }

    const distance: number = Math.max(-1, Math.min(1, deepest * Math.PI * 2 / span));
    texels[point * RGBA_STRIDE] = Math.min(BYTE_MAX, Math.round(BYTE_EDGE + distance * BYTE_EDGE));
    texels[point * RGBA_STRIDE + 1] = Math.round(strength * BYTE_MAX);
    texels[point * RGBA_STRIDE + 2] = Math.round(tallness * BYTE_MAX);
  }
}
