import {ColorSwitch} from './color-switch';

describe('ColorSwitch', (): void => {
  let colorSwitch: ColorSwitch;

  /** Switches to light, once the first wait is over. */
  function switchToLight(): void {
    colorSwitch.advance(false, 10);
    colorSwitch.advance(true, 0);
    colorSwitch.advance(false, 0.12);
  }

  beforeEach((): void => {
    colorSwitch = new ColorSwitch();
  });

  it('waits ten seconds before the first, however hard the bass hits', (): void => {
    colorSwitch.advance(true, 9.9);

    expect(colorSwitch.isLight).toBe(false);
    expect(colorSwitch.lightness).toBe(0);
  });

  it('waits for the bass to hit after that', (): void => {
    colorSwitch.advance(false, 20);

    expect(colorSwitch.isLight).toBe(false);
  });

  it('counts as light from the hit itself', (): void => {
    colorSwitch.advance(false, 10);
    colorSwitch.advance(true, 0);

    expect(colorSwitch.isLight).toBe(true);
  });

  it('is fully light almost at once', (): void => {
    switchToLight();

    expect(colorSwitch.lightness).toBe(1);
  });

  it('fades back to dark over five seconds', (): void => {
    switchToLight();

    const levels: number[] = [1, 2, 2].map((seconds: number): number => {
      colorSwitch.advance(false, seconds);
      return colorSwitch.lightness;
    });

    expect(levels[0]).toBeCloseTo(0.8, 6);
    expect(levels[1]).toBeCloseTo(0.4, 6);
    expect(levels[2]).toBeCloseTo(0, 6);
  });

  it('counts as dark once it is more dark than light', (): void => {
    switchToLight();
    colorSwitch.advance(false, 2.4);
    const before: boolean = colorSwitch.isLight;
    colorSwitch.advance(false, 0.2);

    expect([before, colorSwitch.isLight]).toEqual([true, false]);
  });

  it('does not switch again for another ten seconds', (): void => {
    switchToLight();
    colorSwitch.advance(true, 9);
    const tooSoon: boolean = colorSwitch.isLight;
    colorSwitch.advance(true, 1);

    expect([tooSoon, colorSwitch.isLight]).toEqual([false, true]);
  });
});
