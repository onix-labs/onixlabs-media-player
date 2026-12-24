import {CloudDrift} from './cloud-drift';

const MOMENTS: number = 256;
const PACE: number = 0.01;
const COLUMNS: number = 201;
const REACH: number = 2;
const THICKEST: number = 4;

/** Reads the chart back as a moment and a thickness at each distance. */
function read(drift: CloudDrift): Array<{moment: number; thickness: number}> {
  const chart: Uint8Array = new Uint8Array(COLUMNS * 4);
  drift.chart(chart, REACH, THICKEST);
  return Array.from({length: COLUMNS}, (_: unknown, column: number): {moment: number; thickness: number} => ({
    moment: chart[column * 4] + chart[column * 4 + 1] / 256,
    thickness: chart[column * 4 + 2] / 255 * THICKEST,
  }));
}

/** Carries the clouds near a front that runs out from the start, for some steps. */
function blast(drift: CloudDrift, steps: number): void {
  for (let step: number = 0; step < steps; step++) {
    drift.step((distance: number): number => 0.03 * Math.exp(-Math.pow((distance - step * 0.04) / 0.15, 2)));
  }
}

describe('CloudDrift', (): void => {
  it('finds older cloud further out, evenly thick when left alone', (): void => {
    const drift: CloudDrift = new CloudDrift(MOMENTS, PACE);
    for (let step: number = 0; step < 10; step++) drift.step((): number => 0);

    const chart: Array<{moment: number; thickness: number}> = read(drift);

    expect(chart[0].moment).toBe(0);
    expect(chart[50].moment).toBeCloseTo(50, 1);
    expect(chart[150].moment).toBeCloseTo(150, 1);
    for (const {thickness} of chart) expect(thickness).toBeCloseTo(1, 1);
  });

  it('thins the cloud a blast leaves behind, and packs the cloud ahead of it', (): void => {
    const drift: CloudDrift = new CloudDrift(MOMENTS, PACE);
    blast(drift, 20);

    const thicknesses: number[] = read(drift).map(({thickness}: {thickness: number}): number => thickness);

    expect(Math.min(...thicknesses.slice(0, 100))).toBeLessThan(0.6);
    expect(Math.max(...thicknesses)).toBeGreaterThan(1.3);
  });

  it('never lets a cloud come back in, so a gap only travels outward', (): void => {
    const drift: CloudDrift = new CloudDrift(MOMENTS, PACE);
    blast(drift, 20);
    const thinnest: () => number = (): number => {
      const thicknesses: number[] = read(drift).map(({thickness}: {thickness: number}): number => thickness);
      return thicknesses.indexOf(Math.min(...thicknesses.slice(0, 150)));
    };

    let before: number = thinnest();
    for (let look: number = 0; look < 6; look++) {
      for (let step: number = 0; step < 10; step++) drift.step((): number => 0);
      const now: number = thinnest();
      expect(now).toBeGreaterThan(before);
      before = now;
    }
  });

  it('reads as empty beyond the oldest cloud', (): void => {
    const drift: CloudDrift = new CloudDrift(10, PACE);

    expect(read(drift)[COLUMNS - 1]).toEqual({moment: 9, thickness: 0});
  });
});
