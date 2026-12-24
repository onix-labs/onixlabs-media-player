import {uncappedBass} from './uncapped-bass';

const BIN_COUNT: number = 1024;

/** Bins holding one level across the whole spectrum. */
function decibelsAt(level: number): Float32Array {
  return new Float32Array(BIN_COUNT).fill(level);
}

describe('uncappedBass', (): void => {
  it('reads silence as zero', (): void => {
    expect(uncappedBass(decibelsAt(-Infinity))).toBe(0);
  });

  it('reads the level at which bytes run out as one', (): void => {
    expect(uncappedBass(decibelsAt(-30))).toBeCloseTo(1, 6);
  });

  it('still tells louder from loud beyond that', (): void => {
    expect(uncappedBass(decibelsAt(-20))).toBeGreaterThan(uncappedBass(decibelsAt(-25)) + 0.1);
  });

  it('takes no notice of the treble', (): void => {
    const decibels: Float32Array = decibelsAt(-Infinity);
    decibels.fill(0, 100);

    expect(uncappedBass(decibels)).toBe(0);
  });

  it('reads an empty spectrum as silence', (): void => {
    expect(uncappedBass(new Float32Array(0))).toBe(0);
  });
});
