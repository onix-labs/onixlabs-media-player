import {BeatDetector} from './beat-detector';

const BIN_COUNT: number = 1024;

/** Bins holding one level across the whole spectrum. */
function binsAt(level: number): Uint8Array {
  return new Uint8Array(BIN_COUNT).fill(level);
}

describe('BeatDetector', (): void => {
  /** Counts the beats heard over some steps, with a one-step kick every so often. */
  function countBeats(steps: number, kickEvery: number, kick: number, between: number): number {
    const detector: BeatDetector = new BeatDetector();
    let beats: number = 0;
    for (let step: number = 0; step < steps; step++) {
      if (detector.update(binsAt(step % kickEvery === 0 ? kick : between))) beats++;
    }
    return beats;
  }

  it('hears nothing in silence', (): void => {
    expect(countBeats(300, 30, 0, 0)).toBe(0);
  });

  it('hears every beat over a bass line that never stops', (): void => {
    expect(countBeats(300, 30, 255, 200)).toBe(10);
  });

  it('hears every beat of quiet music', (): void => {
    expect(countBeats(300, 30, 140, 105)).toBe(10);
  });

  it('takes a held note for a single beat', (): void => {
    expect(countBeats(300, 1, 255, 255)).toBe(1);
  });

  it('ignores a beat that comes before the last has settled', (): void => {
    // A kick every fourth step, but a beat at most every eighteenth.
    expect(countBeats(41, 4, 255, 0)).toBe(3);
  });

  it('does not take a slow swell for a beat', (): void => {
    const detector: BeatDetector = new BeatDetector();
    const beats: boolean[] = Array.from({length: 1200}, (_: unknown, step: number): boolean =>
      detector.update(binsAt(100 + Math.floor(step / 12))));

    expect(beats).not.toContain(true);
  });
});
