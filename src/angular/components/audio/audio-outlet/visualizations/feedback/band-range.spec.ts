import {bandRange} from './band-range';
import type {BandRange} from './band-range';

describe('bandRange', (): void => {
  it('runs from the bass to the treble without a gap', (): void => {
    const ranges: BandRange[] = Array.from({length: 8}, (_: unknown, band: number): BandRange => bandRange(1024, band, 8));

    expect(ranges[0].start).toBe(2);
    expect(ranges[7].end).toBe(614);
    for (let band: number = 1; band < 8; band++) expect(ranges[band].start).toBe(ranges[band - 1].end);
  });

  it('gives every band at least one bin, however few there are', (): void => {
    for (let band: number = 0; band < 16; band++) {
      const {start, end}: BandRange = bandRange(16, band, 16);
      expect(end).toBeGreaterThan(start);
    }
  });
});
