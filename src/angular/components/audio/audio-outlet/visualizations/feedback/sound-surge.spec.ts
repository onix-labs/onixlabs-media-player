import {SoundSurge} from './sound-surge';

const BIN_COUNT: number = 1024;

/** A spectrum at one level, with a louder stretch if asked. */
function sound(level: number, louder: number = level, from: number = 0, to: number = BIN_COUNT): Float32Array {
  return new Float32Array(BIN_COUNT).fill(level).fill(louder, from, to);
}

describe('SoundSurge', (): void => {
  let surge: SoundSurge;

  /** Listens to the same sound for a while, and gives the last answer. */
  function settle(decibels: Float32Array): number {
    let heard: number = 0;
    for (let step: number = 0; step < 200; step++) heard = surge.hear(decibels);
    return heard;
  }

  beforeEach((): void => {
    surge = new SoundSurge();
  });

  it('hears nothing in silence', (): void => {
    expect(settle(sound(Number.NEGATIVE_INFINITY))).toBe(0);
  });

  it('settles once a sound stops changing', (): void => {
    expect(settle(sound(-20))).toBeCloseTo(0, 4);
  });

  it.each([-60, -10])('hears a rise in music that is already at %d decibels', (level: number): void => {
    settle(sound(level));

    expect(surge.hear(sound(level + 12))).toBeCloseTo(1, 4);
  });

  it('hears a new sound in the treble alone', (): void => {
    settle(sound(-40));

    expect(surge.hear(sound(-40, -34, 300, 400))).toBeCloseTo(0.5, 4);
  });

  it('tells which band the surge is in', (): void => {
    settle(sound(-40));
    surge.hear(sound(-40, -28, 300, 400));

    expect(surge.bands[0]).toBeCloseTo(0, 4);
    expect(Math.max(...surge.bands.slice(4))).toBeCloseTo(1, 4);
  });

  it('dies away in about half a second', (): void => {
    settle(sound(-40));
    surge.hear(sound(-20));

    let later: number = 1;
    for (let step: number = 0; step < 15; step++) later = surge.hear(sound(-40));
    expect(later).toBeLessThan(0.05);
  });
});
