import {steepenRing} from './steepen-ring';

/** Two peaks of different heights, with slopes between. */
const WAVE: readonly number[] = [0, 0.2, 0.7, 1, 0.8, 0.3, 0.1, 0.4, 0.6, 0.2];

function expectClose(actual: readonly number[], expected: readonly number[]): void {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((value: number, at: number): void => expect(value).toBeCloseTo(expected[at], 10));
}

describe('steepenRing', (): void => {
  it('flattens the ends of a slope and leaves its middle where it was', (): void => {
    expectClose(steepenRing([0, 0.25, 0.5, 0.75, 1, 0.75, 0.5, 0.25], 2), [0, 0.125, 0.5, 0.875, 1, 0.875, 0.5, 0.125]);
  });

  it('keeps each peak and trough at its own height', (): void => {
    const steepened: number[] = steepenRing(WAVE, 3);

    for (const turn of [0, 3, 6, 8]) expect(steepened[turn]).toBeCloseTo(WAVE[turn], 10);
  });

  it('changes nothing at a steepness of one', (): void => {
    expectClose(steepenRing(WAVE, 1), WAVE);
  });

  it('shapes a wave the same wherever the ring starts', (): void => {
    const steepened: number[] = steepenRing(WAVE, 3);

    expectClose(steepenRing([...WAVE.slice(4), ...WAVE.slice(0, 4)], 3), [...steepened.slice(4), ...steepened.slice(0, 4)]);
  });

  it('leaves silence alone', (): void => {
    expect(steepenRing([0.5, 0.5, 0.5], 3)).toEqual([0.5, 0.5, 0.5]);
  });
});
