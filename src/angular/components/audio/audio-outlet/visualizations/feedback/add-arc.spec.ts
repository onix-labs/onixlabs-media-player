import type {MockInstance} from 'vitest';
import {addArc} from './add-arc';
import {SurfaceMesh} from './surface-mesh';

const STEPS: number = 8;

describe('addArc', (): void => {
  let mesh: SurfaceMesh;
  let segments: MockInstance<SurfaceMesh['addSegment']>;

  beforeEach((): void => {
    mesh = new SurfaceMesh();
    segments = vi.spyOn(mesh, 'addSegment');
  });

  it('runs unbroken from the first point to the second', (): void => {
    addArc(mesh, 10, 0, 0.2, 0, 10, 1, 0, 0, STEPS, 1);

    expect(segments).toHaveBeenCalledTimes(STEPS);
    const calls: number[][] = segments.mock.calls;
    expect(calls[0].slice(0, 3)).toEqual([10, 0, 0.2]);
    expect(calls[STEPS - 1][3]).toBeCloseTo(0);
    expect(calls[STEPS - 1][4]).toBeCloseTo(10);
    expect(calls[STEPS - 1][5]).toBeCloseTo(1);
    for (let step: number = 1; step < STEPS; step++) {
      expect(calls[step].slice(0, 3)).toEqual(calls[step - 1].slice(3, 6));
    }
  });

  it('keeps its distance from a pivot both points are equally far from', (): void => {
    addArc(mesh, 10, 0, 1, 0, 10, 1, 0, 0, STEPS, 1);

    for (const call of segments.mock.calls) expect(Math.hypot(call[3], call[4])).toBeCloseTo(10);
  });

  it.each([1, -1])('takes the shorter way round across the seam, direction %d', (side: number): void => {
    addArc(mesh, -10, side, 1, -10, -side, 1, 0, 0, STEPS, 1);

    for (const call of segments.mock.calls) expect(call[3]).toBeLessThan(-9);
  });
});
