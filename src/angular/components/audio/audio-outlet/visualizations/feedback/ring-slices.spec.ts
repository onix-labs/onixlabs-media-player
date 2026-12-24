import {ringSlices} from './ring-slices';

const POINTS: number = 512;
const SPAN: number = 0.1;

/** Makes the slices of a shape, and reads back the distance and strength at each point. */
function slicesOf(shape: (share: number) => number, height: number = 0): {distances: number[]; strengths: number[]} {
  const texels: Uint8Array = new Uint8Array(POINTS * 4);
  ringSlices(Float32Array.from({length: POINTS}, (_: unknown, point: number): number => shape(point / POINTS)), height, SPAN, texels);
  return {
    distances: Array.from({length: POINTS}, (_: unknown, point: number): number => (texels[point * 4] - 128) / 128),
    strengths: Array.from({length: POINTS}, (_: unknown, point: number): number => texels[point * 4 + 1] / 255),
  };
}

/** How many separate slices there are round the ring. */
function count(distances: number[]): number {
  return distances.filter((distance: number, point: number): boolean => distance <= 0 && distances[(point + 1) % POINTS] > 0).length;
}

const waves: (share: number) => number = (share: number): number => 0.5 * Math.sin(share * Math.PI * 2 * 6);

describe('ringSlices', (): void => {
  it('makes a slice of every wave', (): void => {
    expect(count(slicesOf(waves).distances)).toBe(6);
  });

  it('makes none in silence', (): void => {
    const {distances, strengths}: {distances: number[]; strengths: number[]} = slicesOf((): number => 0);

    expect(new Set(distances)).toEqual(new Set([-1]));
    expect(new Set(strengths)).toEqual(new Set([0]));
  });

  it('makes one slice right round when the shape never comes down', (): void => {
    expect(new Set(slicesOf((): number => 0.5).strengths)).toEqual(new Set([1]));
  });

  it('makes slices narrower the higher the shape has to rise', (): void => {
    const inside: (height: number) => number = (height: number): number =>
      slicesOf(waves, height).distances.filter((distance: number): boolean => distance > 0).length;

    expect(inside(0.3)).toBeLessThan(inside(0) * 0.7);
  });

  it('measures the distance from an edge evenly, across the join as well', (): void => {
    // Rises just before the join and comes down after it.
    const {distances}: {distances: number[]} = slicesOf((share: number): number => Math.cos(share * Math.PI * 2) - 0.5);
    const step: number = Math.PI * 2 / POINTS / SPAN;

    expect(count(distances)).toBe(1);
    expect(distances[0]).toBeCloseTo(1, 1);
    for (let point: number = 0; point < POINTS; point++) {
      expect(Math.abs(distances[point] - distances[(point + 1) % POINTS])).toBeLessThan(step + 0.02);
    }
  });

  it('tells tall slices from short ones, each the same all the way across', (): void => {
    const texels: Uint8Array = new Uint8Array(POINTS * 4);
    // Two peaks, one twice the height of the other.
    const shape: Float32Array = Float32Array.from({length: POINTS}, (_: unknown, point: number): number =>
      Math.sin(point / POINTS * Math.PI * 4) * (point < POINTS / 2 ? 0.8 : 0.4));
    ringSlices(shape, 0, SPAN, texels);

    expect(texels[64 * 4 + 2] / 255).toBeCloseTo(0.8, 1);
    expect(texels[20 * 4 + 2]).toBe(texels[64 * 4 + 2]);
    expect(texels[320 * 4 + 2] / 255).toBeCloseTo(0.4, 1);
  });

  it('makes the slices of lower peaks fainter', (): void => {
    const quiet: number = Math.max(...slicesOf((share: number): number => waves(share) / 10).strengths);

    expect(quiet).toBeGreaterThan(0.2);
    expect(quiet).toBeLessThan(Math.max(...slicesOf(waves).strengths) * 0.6);
  });
});
