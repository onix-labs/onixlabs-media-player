import {PaletteCycle} from './palette-cycle';

const RED: Uint8Array = Uint8Array.of(255, 0, 0);

describe('PaletteCycle', (): void => {
  let cycle: PaletteCycle;

  /** The colours after some seconds, copied because the cycle reuses its array. */
  function after(seconds: number, jump: boolean = false): number[] {
    return [...cycle.update(seconds, jump)];
  }

  beforeEach((): void => {
    cycle = new PaletteCycle(RED);
  });

  it('starts on the palette it was given', (): void => {
    expect(after(0)).toEqual([255, 0, 0]);
  });

  it('drifts by three degrees a second however often it is asked', (): void => {
    for (let step: number = 1; step < 80; step++) after(0.25);

    expect(after(0.25)).toEqual([255, 255, 0]);
  });

  it('drifts at the pace it is given', (): void => {
    cycle = new PaletteCycle(RED, 30);

    expect(after(2)).toEqual([255, 255, 0]);
    expect(after(2)).toEqual([0, 255, 0]);
  });

  it('jumps across the wheel, fading the old colours out', (): void => {
    const start: number[] = after(0, true);
    const middle: number[] = after(1.5);
    const end: number[] = after(2.5);

    expect(start).toEqual([255, 0, 0]);
    expect(middle[0]).toBeLessThan(start[0]);
    expect(middle[0]).toBeGreaterThan(end[0]);
    expect(end[0]).toBe(0);
    expect(end[1]).toBe(255);
  });
});
