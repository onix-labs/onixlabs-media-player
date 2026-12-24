import type {PitchSeat} from './pitch-seats';

/** Strength below which a band has no slice at all, which leaves gaps round the ring. */
const LEAST_STRENGTH: number = 0.12;

/** Rise in strength, from its last low point, that counts as a new strike. */
const STRIKE_RISE: number = 0.2;

/** Width of the faintest slice, against its width at full strength, and the same for its height. */
const LEAST_WIDTH: number = 0.6;
const LEAST_HEIGHT: number = 0.4;

/** Least and most that a strike scales the width and the height of its slice. */
const NARROWEST: number = 0.45;
const WIDEST: number = 1.2;
const SHORTEST: number = 0.6;
const TALLEST: number = 1.3;

/** Furthest a strike puts its slice to either side of its seat, as a share of the seat's width. */
const ASIDE: number = 0.6;

/** One slice of a ring. */
export interface RingSlice {
  /** Where its middle is, as a share of the way round. */
  readonly middle: number;

  /** Half its width, as a share of the way round. */
  readonly halfWidth: number;

  /** How bright it is, 0 to 1. */
  readonly strength: number;

  /** How tall it is, 0 to 1. */
  readonly tallness: number;
}

/** What is remembered of a band between strikes. */
interface Strike {
  low: number;
  width: number;
  height: number;
  aside: number;
}

/**
 * Turns strikes on the bands of the spectrum into slices of a ring.
 *
 * A slice is as wide and tall as the seat of its pitch makes it, give or take: each
 * strike deals a width, a height and a place at random, so no two look the same.
 * It keeps them until the next strike, narrowing as the sound dies, so that it
 * never flickers. The seats are laid round the ring more than once, and each
 * copy is dealt its own.
 */
export class StruckSlices {
  private readonly strikes: Strike[];

  /**
   * @param seats - The seats, bass first
   * @param repeats - How many times they are laid round the ring
   */
  public constructor(private readonly seats: readonly PitchSeat[], private readonly repeats: number) {
    this.strikes = Array.from({length: seats.length * repeats}, (): Strike => ({low: 0, width: 1, height: 1, aside: 0}));
  }

  /**
   * Moves on a step.
   *
   * @param strengths - How hard each band is being struck, 0 to 1, bass first
   * @returns The slices there are now
   */
  public step(strengths: readonly number[]): RingSlice[] {
    return this.strikes.flatMap((strike: Strike, at: number): RingSlice[] => {
      const seat: PitchSeat = this.seats[at % this.seats.length];
      const strength: number = strengths[at % this.seats.length];
      if (strength > strike.low + STRIKE_RISE) this.deal(strike, strength);
      strike.low = Math.min(strike.low, strength);
      if (strength < LEAST_STRENGTH) return [];

      const width: number = (seat.end - seat.start) / this.repeats;
      const copy: number = Math.floor(at / this.seats.length);
      return [{
        middle: (copy + (seat.start + seat.end) / 2) / this.repeats + strike.aside * width,
        halfWidth: width / 2 * strike.width * (LEAST_WIDTH + (1 - LEAST_WIDTH) * strength),
        strength,
        tallness: Math.min(1, seat.tallness * strike.height * (LEAST_HEIGHT + (1 - LEAST_HEIGHT) * strength)),
      }];
    });
  }

  /** Deals a new shape at random. */
  private deal(strike: Strike, strength: number): void {
    strike.low = strength;
    strike.width = NARROWEST + Math.random() * (WIDEST - NARROWEST);
    strike.height = SHORTEST + Math.random() * (TALLEST - SHORTEST);
    strike.aside = (Math.random() * 2 - 1) * ASIDE;
  }
}
