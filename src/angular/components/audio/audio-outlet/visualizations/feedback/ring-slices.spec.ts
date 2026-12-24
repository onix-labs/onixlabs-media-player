import {ringSlices} from './ring-slices';
import type {RingSlice} from './struck-slices';

const POINTS: number = 1024;
const SPAN: number = 0.1;

/** A slice a tenth of the way round wide, unless told otherwise. */
function slice(middle: number, more: Partial<RingSlice> = {}): RingSlice {
  return {middle, halfWidth: 0.05, strength: 1, tallness: 1, ...more};
}

/** One channel of the slices at every point. */
function channel(slices: readonly RingSlice[], offset: number, turn: number = 0): number[] {
  const texels: Uint8Array = new Uint8Array(POINTS * 4);
  ringSlices(slices, turn, SPAN, texels);
  return Array.from({length: POINTS}, (_: unknown, point: number): number => texels[point * 4 + offset]);
}

/** The points that are inside a slice. */
function inside(slices: readonly RingSlice[], turn: number = 0): number[] {
  return channel(slices, 0, turn).flatMap((distance: number, point: number): number[] => distance > 128 ? [point] : []);
}

describe('ringSlices', (): void => {
  it('writes nothing but outside when there are none', (): void => {
    expect(inside([])).toEqual([]);
    expect(new Set(channel([], 1))).toEqual(new Set([0]));
  });

  it('puts a slice where it belongs, as wide as it is', (): void => {
    const points: number[] = inside([slice(0.5)]);

    expect(points[0] / POINTS).toBeCloseTo(0.45, 2);
    expect(points[points.length - 1] / POINTS).toBeCloseTo(0.55, 2);
  });

  it('sets it back by the turn of the ring', (): void => {
    expect(inside([slice(0.5)], 0.25)[0] / POINTS).toBeCloseTo(0.2, 2);
  });

  it.each([0, 1, -0.02])('carries a slice at %d across the join', (middle: number): void => {
    const distances: number[] = channel([slice(middle)], 0);
    const step: number = Math.PI * 2 / POINTS / SPAN * 128;

    expect(distances[0]).toBeGreaterThan(200);
    for (let point: number = 0; point < POINTS; point++) {
      expect(Math.abs(distances[point] - distances[(point + 1) % POINTS])).toBeLessThan(step + 1.5);
    }
  });

  it('gives each slice its own strength and height', (): void => {
    const slices: RingSlice[] = [slice(0.25, {strength: 0.4, tallness: 0.2}), slice(0.75)];

    expect(channel(slices, 1)[256]).toBe(102);
    expect(channel(slices, 2)[256]).toBe(51);
    expect(channel(slices, 1)[768]).toBe(255);
  });

  it('shows the one a point is deepest inside where two overlap', (): void => {
    const strengths: number[] = channel([slice(0.5, {strength: 0.2}), slice(0.56)], 1);

    expect(strengths[Math.round(POINTS * 0.5)]).toBe(51);
    expect(strengths[Math.round(POINTS * 0.56)]).toBe(255);
  });
});
