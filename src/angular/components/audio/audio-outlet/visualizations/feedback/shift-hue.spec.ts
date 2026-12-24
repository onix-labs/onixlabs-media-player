import {shiftHue} from './shift-hue';

/** Turns one or more packed colours and returns the result. */
function shifted(colours: readonly number[], degrees: number): number[] {
  const output: Uint8Array = new Uint8Array(colours.length);
  shiftHue(Uint8Array.from(colours), degrees, output);
  return [...output];
}

describe('shiftHue', (): void => {
  it.each([
    [0, [255, 0, 0]],
    [60, [255, 255, 0]],
    [120, [0, 255, 0]],
    [240, [0, 0, 255]],
    [360, [255, 0, 0]],
    [-120, [0, 0, 255]],
  ])('turns red by %i degrees', (degrees: number, expected: number[]): void => {
    expect(shifted([255, 0, 0], degrees)).toEqual(expected);
  });

  it('gives every colour back when not turned', (): void => {
    const colours: number[] = [1, 10, 20, 8, 112, 138, 165, 239, 230, 200, 40, 90, 30, 220, 60];

    expect(shifted(colours, 0)).toEqual(colours);
  });

  it('leaves black, white and grey alone', (): void => {
    expect(shifted([0, 0, 0, 255, 255, 255, 90, 90, 90], 137.5)).toEqual([0, 0, 0, 255, 255, 255, 90, 90, 90]);
  });

  it('keeps the strongest and weakest channel levels', (): void => {
    const turned: number[] = shifted([8, 112, 138], 100);

    expect(Math.max(...turned)).toBe(138);
    expect(Math.min(...turned)).toBe(8);
  });
});
