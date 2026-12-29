import {Detonation} from './detonation';

describe('Detonation', (): void => {
  let detonation: Detonation;

  /** Sets off a blast, once the first wait is over. */
  function setOff(isLight: boolean = false): void {
    detonation.advance(false, isLight, 5);
    detonation.advance(true, isLight, 0);
  }

  beforeEach((): void => {
    detonation = new Detonation();
  });

  it('waits five seconds before the first, however hard the bass hits', (): void => {
    detonation.advance(true, false, 4.9);

    expect(detonation.isSweeping).toBe(false);
    expect(detonation.isClearing).toBe(false);
  });

  it('waits for the bass to hit after that', (): void => {
    detonation.advance(false, false, 20);

    expect(detonation.isSweeping).toBe(false);
  });

  it('starts from the centre', (): void => {
    setOff();

    expect(detonation.front).toBe(0);
    expect(detonation.isSweeping).toBe(true);
  });

  it.each([
    {background: 'dark', isLight: false, seconds: 5},
    {background: 'light', isLight: true, seconds: 2.5},
  ])('takes $seconds seconds to reach the corners on a $background background', ({isLight, seconds}): void => {
    setOff(isLight);

    detonation.advance(false, isLight, seconds - 0.1);
    const justBefore: number = detonation.front;
    detonation.advance(false, isLight, 0.1001);

    expect(justBefore).toBeLessThan(1);
    expect(detonation.front).toBe(1);
  });

  it('keeps its pace when the background changes under way', (): void => {
    setOff(true);
    detonation.advance(false, false, 1);

    expect(detonation.sweepSeconds).toBe(2.5);
  });

  it('slows on its way out', (): void => {
    setOff();

    const steps: number[] = [1, 2, 3, 4, 5].map((): number => {
      detonation.advance(false, false, 1);
      return detonation.front - detonation.previousFront;
    });

    for (let step: number = 1; step < steps.length; step++) expect(steps[step]).toBeLessThan(steps[step - 1]);
  });

  it('stops sweeping once the front has arrived', (): void => {
    setOff();
    detonation.advance(false, false, 6);
    detonation.advance(false, false, 0.1);

    expect(detonation.isSweeping).toBe(false);
  });

  it('keeps the air clear for a moment', (): void => {
    setOff();
    detonation.advance(false, false, 0.7);
    const soonAfter: boolean = detonation.isClearing;
    detonation.advance(false, false, 0.2);

    expect([soonAfter, detonation.isClearing]).toEqual([true, false]);
  });

  it('does not go off again for another five seconds', (): void => {
    setOff();
    detonation.advance(true, false, 4.5);
    const tooSoon: number = detonation.front;
    detonation.advance(true, false, 0.5);

    expect(tooSoon).toBeGreaterThan(0);
    expect(detonation.front).toBe(0);
  });
});
