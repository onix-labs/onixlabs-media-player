import {pitchSeats} from './pitch-seats';
import {StruckSlices} from './struck-slices';
import type {RingSlice} from './struck-slices';

const BANDS: number = 6;

/** Every band struck equally hard. */
function all(strength: number): number[] {
  return new Array<number>(BANDS).fill(strength);
}

describe('StruckSlices', (): void => {
  let slices: StruckSlices;

  beforeEach((): void => {
    slices = new StruckSlices(pitchSeats(BANDS, 6, 0.2), 2);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it('makes nothing of bands that are barely heard', (): void => {
    expect(slices.step(all(0.1))).toEqual([]);
  });

  it('makes a slice of each band that is struck, once in each copy', (): void => {
    const struck: RingSlice[] = slices.step([0, 0, 0.8, 0, 0, 0]);

    expect(struck).toHaveLength(2);
    expect(struck[0].middle).toBeLessThan(0.5);
    expect(struck[1].middle).toBeGreaterThan(0.5);
  });

  it('makes bass wide and short, and treble narrow and tall, whatever is dealt', (): void => {
    for (let time: number = 0; time < 50; time++) {
      slices.step(all(0));
      const struck: RingSlice[] = slices.step(all(1));

      expect(struck[0].halfWidth).toBeGreaterThan(struck[BANDS - 1].halfWidth * 2);
      expect(struck[0].tallness).toBeLessThan(struck[BANDS - 1].tallness * 0.6);
    }
  });

  it('deals a different shape and place to each strike', (): void => {
    const first: RingSlice[] = slices.step(all(1));
    slices.step(all(0));
    const second: RingSlice[] = slices.step(all(1));

    second.forEach((slice: RingSlice, at: number): void => {
      expect(slice.halfWidth).not.toBe(first[at].halfWidth);
      expect(slice.middle).not.toBe(first[at].middle);
    });
  });

  it('keeps a slice in its place as it dies away, only narrower, lower and fainter', (): void => {
    const [struck]: RingSlice[] = slices.step(all(1));
    const random: ReturnType<typeof vi.spyOn> = vi.spyOn(Math, 'random');
    slices.step(all(0.8));
    const [dying]: RingSlice[] = slices.step(all(0.5));

    expect(random).not.toHaveBeenCalled();
    expect(dying.middle).toBe(struck.middle);
    expect(dying.halfWidth).toBeLessThan(struck.halfWidth);
    expect(dying.tallness).toBeLessThan(struck.tallness);
    expect(dying.strength).toBe(0.5);
  });
});
