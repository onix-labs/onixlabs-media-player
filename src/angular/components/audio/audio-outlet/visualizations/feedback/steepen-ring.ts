/** Smallest swing that counts as a peak or trough, as a share of the whole range. */
const SMALLEST_SWING: number = 0.1;

/**
 * Steepens the slopes of a wave that runs round a ring, with the last value beside the first.
 *
 * Every peak and trough keeps its own height but grows flatter and broader, and
 * the slope between them grows steeper to make room. The corners stay round.
 *
 * @param values - The wave, left as it is
 * @param steepness - How many times steeper a slope is at its middle; 1 changes nothing
 * @returns The steepened wave
 */
export function steepenRing(values: readonly number[], steepness: number): number[] {
  const turns: readonly number[] = findTurns(values);
  const steepened: number[] = [...values];
  turns.forEach((from: number, at: number): void => {
    // The last turn runs on past the end, back round to the first.
    const to: number = turns[at + 1] ?? turns[0] + values.length;
    const before: number = values[from % values.length];
    const rise: number = values[to % values.length] - before;
    if (rise === 0) return;
    for (let point: number = from; point < to; point++) {
      const climbed: number = Math.min(1, Math.max(0, (values[point % values.length] - before) / rise));
      steepened[point % values.length] = before + rise * steepen(climbed, steepness);
    }
  });
  return steepened;
}

/** Holds a climb from 0 to 1 back near both ends, and hurries it through the middle. */
function steepen(climbed: number, steepness: number): number {
  return climbed < 0.5
    ? Math.pow(climbed * 2, steepness) / 2
    : 1 - Math.pow((1 - climbed) * 2, steepness) / 2;
}

/** Where the wave turns, in order from its highest point. Positions past the end carry on round the ring. */
function findTurns(values: readonly number[]): number[] {
  const highest: number = Math.max(...values);
  const swing: number = (highest - Math.min(...values)) * SMALLEST_SWING;
  const start: number = values.indexOf(highest);
  const turns: number[] = [start];
  if (swing === 0) return turns;

  let direction: number = -1;
  let furthest: number = start;
  for (let point: number = start + 1; point < start + values.length; point++) {
    const beyond: number = (values[point % values.length] - values[furthest % values.length]) * direction;
    if (beyond > 0) {
      furthest = point;
    } else if (beyond <= -swing) {
      turns.push(furthest);
      direction = -direction;
      furthest = point;
    }
  }
  // A last trough is a turn too, as the wave has yet to climb back to its start.
  if (direction < 0 && furthest !== start) turns.push(furthest);
  return turns;
}
