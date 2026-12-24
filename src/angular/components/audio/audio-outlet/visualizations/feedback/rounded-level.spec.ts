import {roundedLevel} from './rounded-level';

/** Silence with one full sample in the middle. */
const SPIKE: Uint8Array = Uint8Array.of(0, 0, 0, 0, 255, 0, 0, 0, 0);

describe('roundedLevel', (): void => {
  it('reads the sample alone when nothing is blended in', (): void => {
    expect(roundedLevel(SPIKE, 4.9, 0)).toBe(1);
    expect(roundedLevel(SPIKE, 3, 0)).toBe(0);
  });

  it('turns a spike into a slope either side of its peak', (): void => {
    const levels: number[] = [1, 2, 3, 4, 5, 6, 7].map((at: number): number => roundedLevel(SPIKE, at, 2));

    expect(levels[3]).toBeCloseTo(1 / 3, 6);
    expect(levels[2]).toBeCloseTo(2 / 9, 6);
    expect(levels[1]).toBeCloseTo(1 / 9, 6);
    expect(levels[0]).toBe(0);
    expect(levels).toEqual([...levels].reverse());
  });

  it('leaves a steady level alone, right up to both ends', (): void => {
    const steady: Uint8Array = new Uint8Array(9).fill(51);

    for (const at of [0, 4, 8]) expect(roundedLevel(steady, at, 3)).toBeCloseTo(0.2, 6);
  });
});
