import {readBand} from './read-band';

const BIN_COUNT: number = 1024;
const BANDS: number = 8;

/** Reads every band of a spectrum. */
function readAll(bins: Uint8Array): number[] {
  return Array.from({length: BANDS}, (_: unknown, band: number): number => readBand(bins, band, BANDS));
}

describe('readBand', (): void => {
  it('reads silence as zero in every band', (): void => {
    expect(readAll(new Uint8Array(BIN_COUNT))).toEqual(new Array<number>(BANDS).fill(0));
  });

  it('reads a full spectrum as one in every band', (): void => {
    expect(readAll(new Uint8Array(BIN_COUNT).fill(255))).toEqual(new Array<number>(BANDS).fill(1));
  });

  it('treats a level under the floor as silence', (): void => {
    expect(readBand(new Uint8Array(BIN_COUNT).fill(60), 0, BANDS)).toBe(0);
  });

  it('hears a bass note only in the bass band', (): void => {
    const bins: Uint8Array = new Uint8Array(BIN_COUNT);
    bins[2] = 255;

    const levels: number[] = readAll(bins);

    expect(levels[0]).toBe(1);
    expect(levels.slice(1)).toEqual(new Array<number>(BANDS - 1).fill(0));
  });

  it('hears a high note only in the top band', (): void => {
    const bins: Uint8Array = new Uint8Array(BIN_COUNT);
    bins[600] = 255;

    const levels: number[] = readAll(bins);

    expect(levels[BANDS - 1]).toBe(1);
    expect(levels.slice(0, -1)).toEqual(new Array<number>(BANDS - 1).fill(0));
  });

  it('lifts the treble above the bass at the same level', (): void => {
    const bins: Uint8Array = new Uint8Array(BIN_COUNT).fill(150);

    expect(readBand(bins, BANDS - 1, BANDS)).toBeGreaterThan(readBand(bins, 0, BANDS));
  });

  it('copes with a spectrum too short to split', (): void => {
    expect(readAll(new Uint8Array(2).fill(255))).toEqual(new Array<number>(BANDS).fill(0));
  });
});
