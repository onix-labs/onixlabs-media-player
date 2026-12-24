import {WaveGain} from './wave-gain';

/** A wave that swings this far either side of the middle. */
function wave(swing: number): Uint8Array {
  return Uint8Array.from({length: 64}, (_: unknown, at: number): number => 128 + (at % 2 === 0 ? swing : -swing));
}

describe('WaveGain', (): void => {
  it('leaves loud music as it is', (): void => {
    expect(new WaveGain().hear(wave(120))).toBe(1);
  });

  it('enlarges quiet music', (): void => {
    expect(new WaveGain().hear(wave(32))).toBeCloseTo(1.44, 6);
  });

  it.each([0, 1])('never enlarges more than twelve times, at a swing of %d', (swing: number): void => {
    expect(new WaveGain().hear(wave(swing))).toBe(12);
  });

  it('is not held down by a lone peak', (): void => {
    const samples: Uint8Array = wave(16);
    samples[0] = 255;

    expect(new WaveGain().hear(samples)).toBeGreaterThan(2);
  });

  it('gives way at once to a loud sound, and is back within half a second', (): void => {
    const gain: WaveGain = new WaveGain();
    gain.hear(wave(16));
    expect(gain.hear(wave(120))).toBe(1);

    let later: number = 0;
    for (let step: number = 0; step < 15; step++) later = gain.hear(wave(16));
    expect(later).toBeCloseTo(2.88, 6);
  });
});
