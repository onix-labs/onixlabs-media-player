import {smoothRing} from './smooth-ring';

/** Values that rise and fall so many times round a ring of 360. */
function waves(count: number): number[] {
  return Array.from({length: 360}, (_: unknown, at: number): number => Math.sin(at / 360 * count * Math.PI * 2));
}

describe('smoothRing', (): void => {
  it('leaves a level ring alone', (): void => {
    for (const value of smoothRing(new Array<number>(20).fill(0.4), 3)) expect(value).toBeCloseTo(0.4, 10);
  });

  it('spreads a spike evenly, across the join as well, without losing any of it', (): void => {
    const smooth: number[] = smoothRing([1, ...new Array<number>(39).fill(0)], 2);

    expect(smooth.reduce((sum: number, value: number): number => sum + value, 0)).toBeCloseTo(1, 10);
    expect(smooth[39]).toBeCloseTo(smooth[1], 10);
    expect(smooth[37]).toBeCloseTo(smooth[3], 10);
    expect(Math.max(...smooth)).toBe(smooth[0]);
  });

  it('keeps broad waves and wears down fine ones', (): void => {
    expect(Math.max(...smoothRing(waves(4), 4))).toBeGreaterThan(0.9);
    expect(Math.max(...smoothRing(waves(40), 4))).toBeLessThan(0.1);
  });

  it('does not change what it is given', (): void => {
    const values: number[] = [1, 0, 0, 0];

    smoothRing(values, 1);

    expect(values).toEqual([1, 0, 0, 0]);
  });
});
