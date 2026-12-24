import {WAVE_JOIN_SHARE, joinedWaveLevel} from './joined-wave-level';

/** A waveform that climbs all the way, so its end is far from its beginning. */
const CLIMB: Uint8Array = Uint8Array.from({length: 256}, (_: unknown, index: number): number => index);

/** Where the stretch starts, and how long it is. */
const START: number = 100;
const SPAN: number = 100;

describe('joinedWaveLevel', (): void => {
  it('reads the waveform as it is before the join', (): void => {
    expect(joinedWaveLevel(CLIMB, START, SPAN, 0, 0)).toBeCloseTo(100 / 255, 6);
    expect(joinedWaveLevel(CLIMB, START, SPAN, 0, 1 - WAVE_JOIN_SHARE)).toBeCloseTo(175 / 255, 6);
  });

  it('ends where it began', (): void => {
    expect(joinedWaveLevel(CLIMB, START, SPAN, 0, 1)).toBeCloseTo(joinedWaveLevel(CLIMB, START, SPAN, 0, 0), 6);
  });

  it('gets there without a step', (): void => {
    for (let at: number = 0; at < SPAN; at++) {
      const move: number = joinedWaveLevel(CLIMB, START, SPAN, 0, (at + 1) / SPAN) - joinedWaveLevel(CLIMB, START, SPAN, 0, at / SPAN);
      expect(Math.abs(move)).toBeLessThan(0.03);
    }
  });
});
