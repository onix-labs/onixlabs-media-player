/** Averages taken one after another. Three come close to a bell curve, which leaves no corners. */
const PASSES: number = 3;

/**
 * Smooths values that run round a ring, with the last beside the first.
 *
 * @param values - The values, left as they are
 * @param reach - How many either side are averaged into each, every time round
 * @returns The smoothed values
 */
export function smoothRing(values: readonly number[], reach: number): number[] {
  const count: number = values.length;
  let smooth: number[] = [...values];
  for (let pass: number = 0; pass < PASSES; pass++) {
    const rough: number[] = smooth;
    smooth = rough.map((_: number, at: number): number => {
      let total: number = 0;
      for (let offset: number = -reach; offset <= reach; offset++) total += rough[(at + offset + count) % count];
      return total / (reach * 2 + 1);
    });
  }
  return smooth;
}
