import {Detonation} from './detonation';

/** Rolls that pick a white blast and a black one. */
const WHITE_ROLL: number = 0.1;
const BLACK_ROLL: number = 0.9;

describe('Detonation', (): void => {
  let detonation: Detonation;

  /** Sets off a blast of the kind a roll picks, once the first wait is over. */
  function setOff(roll: number): void {
    vi.spyOn(Math, 'random').mockReturnValue(roll);
    detonation.advance(false, 10);
    detonation.advance(true, 0);
  }

  beforeEach((): void => {
    detonation = new Detonation();
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it('waits ten seconds before the first, however hard the bass hits', (): void => {
    detonation.advance(true, 9.9);

    expect(detonation.isSweeping).toBe(false);
    expect(detonation.isClearing).toBe(false);
  });

  it('waits for the bass to hit after that', (): void => {
    detonation.advance(false, 20);

    expect(detonation.isSweeping).toBe(false);
  });

  it('starts from the centre', (): void => {
    setOff(BLACK_ROLL);

    expect(detonation.front).toBe(0);
    expect(detonation.isSweeping).toBe(true);
  });

  it.each([
    {kind: 'black', roll: BLACK_ROLL, seconds: 5},
    {kind: 'white', roll: WHITE_ROLL, seconds: 2.5},
  ])('takes $seconds seconds to reach the corners when $kind', ({roll, seconds}): void => {
    setOff(roll);

    detonation.advance(false, seconds - 0.1);
    const justBefore: number = detonation.front;
    detonation.advance(false, 0.1001);

    expect(justBefore).toBeLessThan(1);
    expect(detonation.front).toBe(1);
  });

  it('slows on its way out', (): void => {
    setOff(BLACK_ROLL);

    const steps: number[] = [1, 2, 3, 4, 5].map((): number => {
      detonation.advance(false, 1);
      return detonation.front - detonation.previousFront;
    });

    for (let step: number = 1; step < steps.length; step++) expect(steps[step]).toBeLessThan(steps[step - 1]);
  });

  it('stops sweeping once the front has arrived', (): void => {
    setOff(BLACK_ROLL);
    detonation.advance(false, 6);
    detonation.advance(false, 0.1);

    expect(detonation.isSweeping).toBe(false);
  });

  it('is never white when black', (): void => {
    setOff(BLACK_ROLL);

    expect(detonation.whiteness).toBe(0);
  });

  it('holds white, then fades to black', (): void => {
    setOff(WHITE_ROLL);
    const levels: number[] = [0.7, 1, 1.1].map((seconds: number): number => {
      detonation.advance(false, seconds);
      return detonation.whiteness;
    });

    expect(levels[0]).toBe(1);
    expect(levels[1]).toBeCloseTo(0.525, 6);
    expect(levels[2]).toBe(0);
  });

  it('keeps the air clear for a moment', (): void => {
    setOff(BLACK_ROLL);
    detonation.advance(false, 0.7);
    const soonAfter: boolean = detonation.isClearing;
    detonation.advance(false, 0.2);

    expect([soonAfter, detonation.isClearing]).toEqual([true, false]);
  });

  it('does not go off again for another ten seconds', (): void => {
    setOff(BLACK_ROLL);
    detonation.advance(false, 9);
    detonation.advance(true, 0.5);
    const tooSoon: boolean = detonation.isSweeping;
    detonation.advance(true, 0.5);

    expect([tooSoon, detonation.isSweeping]).toEqual([false, true]);
  });
});
