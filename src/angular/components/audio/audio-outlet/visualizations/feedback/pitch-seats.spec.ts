import {pitchSeats} from './pitch-seats';
import type {PitchSeat} from './pitch-seats';

describe('pitchSeats', (): void => {
  const seats: PitchSeat[] = pitchSeats(12, 5, 0.2);
  const widths: number[] = seats.map((seat: PitchSeat): number => seat.end - seat.start);

  it('fills the stretch, with no gaps', (): void => {
    expect(seats[0].start).toBe(0);
    expect(seats[11].end).toBeCloseTo(1, 9);
    for (let seat: number = 1; seat < 12; seat++) expect(seats[seat].start).toBe(seats[seat - 1].end);
  });

  it('makes bass wide and short, and treble narrow and tall', (): void => {
    expect(widths[0] / widths[11]).toBeCloseTo(5, 9);
    expect(seats[0].tallness).toBe(0.2);
    expect(seats[11].tallness).toBe(1);
  });

  it('makes each seat narrower and taller than the one below', (): void => {
    for (let seat: number = 1; seat < 12; seat++) {
      expect(widths[seat]).toBeLessThan(widths[seat - 1]);
      expect(seats[seat].tallness).toBeGreaterThan(seats[seat - 1].tallness);
    }
  });

  it('gives a single seat the whole stretch', (): void => {
    expect(pitchSeats(1, 5, 0.2)).toEqual([{start: 0, end: 1, tallness: 0.2}]);
  });
});
