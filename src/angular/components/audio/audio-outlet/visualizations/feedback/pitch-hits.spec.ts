import {PitchHits} from './pitch-hits';

const BIN_COUNT: number = 1024;
const BANDS: number = 12;

/** Sound falling away toward the treble as music does, louder than that at one bin. */
function music(bin: number = 0, louder: number = 0): Float32Array {
  const decibels: Float32Array = Float32Array.from({length: BIN_COUNT}, (_: unknown, at: number): number => -30 - 4 * Math.log2(at + 1));
  decibels[bin] += louder;
  return decibels;
}

/** Hits that have heard enough steady music to be used to it. */
function settled(): PitchHits {
  const hits: PitchHits = new PitchHits(BANDS);
  for (let step: number = 0; step < 400; step++) hits.hear(music());
  return hits;
}

describe('PitchHits', (): void => {
  it('hears nothing in silence, or in an empty spectrum', (): void => {
    const hits: PitchHits = new PitchHits(BANDS);

    expect(new Set(hits.hear(new Float32Array(BIN_COUNT).fill(-Infinity)))).toEqual(new Set([0]));
    expect(new Set(hits.hear(new Float32Array(0)))).toEqual(new Set([0]));
  });

  it('makes little of sound that only carries on', (): void => {
    for (const hit of settled().hear(music())) expect(hit).toBeLessThan(0.2);
  });

  it.each([[2, 0], [500, BANDS - 1]])('hears a note at bin %d in band %d alone, however loud the rest', (bin: number, band: number): void => {
    const hits: number[] = settled().hear(music(bin, 12));

    expect(hits[band]).toBeGreaterThan(0.6);
    expect(hits.filter((hit: number): boolean => hit > 0.2)).toHaveLength(1);
  });

  it('can listen to a part of the spectrum alone', (): void => {
    const top: PitchHits = new PitchHits(3, 9, BANDS);
    const all: PitchHits = new PitchHits(BANDS);

    expect(top.hear(music(500, 12))).toEqual(all.hear(music(500, 12)).slice(9));
  });

  it('hears harder hits as harder', (): void => {
    expect(settled().hear(music(2, 10))[0]).toBeGreaterThan(settled().hear(music(2, 4))[0] + 0.3);
  });

  it('grows used to a note that is held', (): void => {
    const hits: PitchHits = settled();
    const first: number = hits.hear(music(2, 12))[0];
    for (let step: number = 0; step < 120; step++) hits.hear(music(2, 12));

    expect(hits.hear(music(2, 12))[0]).toBeLessThan(first * 0.3);
  });
});
