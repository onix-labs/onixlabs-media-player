import {BassPulse} from './bass-pulse';

const FRAME_SECONDS: number = 1 / 60;

const SILENCE: Float32Array = new Float32Array(1024).fill(-Infinity);
const LOUD: Float32Array = new Float32Array(1024).fill(-30);

describe('BassPulse', (): void => {
  let pulse: BassPulse;

  /** Listens to the same sound for a while and returns the strength at the end. */
  function hearFor(decibels: Float32Array, seconds: number): number {
    let strength: number = 0;
    for (let frame: number = 0; frame < Math.round(seconds / FRAME_SECONDS); frame++) {
      strength = pulse.hear(decibels, FRAME_SECONDS);
    }
    return strength;
  }

  beforeEach((): void => {
    pulse = new BassPulse();
  });

  it('stays at rest in silence', (): void => {
    expect(hearFor(SILENCE, 1)).toBe(0);
    expect(pulse.isHitting).toBe(false);
  });

  it('jumps within a few frames of a hit', (): void => {
    hearFor(SILENCE, 1);

    expect(hearFor(LOUD, 0.08)).toBeGreaterThan(0.8);
    expect(pulse.isHitting).toBe(true);
  });

  it('settles low, and stops hitting, while loud bass holds', (): void => {
    expect(hearFor(LOUD, 4)).toBeCloseTo(0.3, 2);
    expect(pulse.isHitting).toBe(false);
  });

  it('falls away once the bass stops', (): void => {
    hearFor(LOUD, 0.1);

    expect(hearFor(SILENCE, 1)).toBeLessThan(0.02);
  });

  it('never exceeds one, even for bass beyond the range of bytes', (): void => {
    expect(hearFor(new Float32Array(1024).fill(0), 0.2)).toBeLessThanOrEqual(1);
  });
});
