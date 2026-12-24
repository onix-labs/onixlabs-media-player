import {DotPlaneGenerator} from './dot-plane-generator';
import type {SurfaceFrame} from './surface-frame';
import {SurfaceMesh} from './surface-mesh';

const WIDTH: number = 1280;
const HEIGHT: number = 720;
const BIN_COUNT: number = 1024;

/** Steps enough to carry the figure's slow motion through a full cycle. */
const LONG_RUN: number = 2600;

/** Steps between measurements in a long run. */
const MEASURE_EVERY: number = 100;

/** A frame holding one level across the whole spectrum. */
function frameAt(level: number): SurfaceFrame {
  return {
    samples: new Uint8Array(BIN_COUNT * 2).fill(128),
    bins: new Uint8Array(BIN_COUNT).fill(level),
    decibels: new Float32Array(BIN_COUNT),
    width: WIDTH,
    height: HEIGHT,
  };
}

/** Draws one step into a fresh mesh. */
function step(generator: DotPlaneGenerator, frame: SurfaceFrame): SurfaceMesh {
  const mesh: SurfaceMesh = new SurfaceMesh();
  generator.draw(mesh, frame);
  return mesh;
}

/** Every third value of the mesh, starting from one of x, y or intensity. */
function column(mesh: SurfaceMesh, offset: number): number[] {
  return Array.from(mesh.vertices).filter((_: number, at: number): boolean => at % 3 === offset);
}

describe('DotPlaneGenerator', (): void => {
  it('draws one dot for every place on the plane', (): void => {
    const one: SurfaceMesh = new SurfaceMesh();
    one.addDot(0, 0, 1, 1);

    expect(step(new DotPlaneGenerator([10]), frameAt(0)).vertexCount).toBe(100 * one.vertexCount);
  });

  it('pushes the dots up when there is sound', (): void => {
    const flat: number[] = column(step(new DotPlaneGenerator([10]), frameAt(0)), 1);
    const raised: number[] = column(step(new DotPlaneGenerator([10]), frameAt(255)), 1);

    // The first row is the live one, and sits first in the mesh.
    expect(raised[0]).toBeGreaterThan(flat[0] + 20);
  });

  it('lets released rows fall flat once the sound stops', (): void => {
    const generator: DotPlaneGenerator = new DotPlaneGenerator([10]);
    const silent: DotPlaneGenerator = new DotPlaneGenerator([10]);
    step(generator, frameAt(255));
    step(silent, frameAt(0));

    let settled: SurfaceMesh = new SurfaceMesh();
    let untouched: SurfaceMesh = new SurfaceMesh();
    for (let count: number = 0; count < 120; count++) {
      settled = step(generator, frameAt(0));
      untouched = step(silent, frameAt(0));
    }

    expect(Array.from(settled.vertices)).toEqual(Array.from(untouched.vertices));
  });

  describe('bounce', (): void => {
    /** Steps the first row takes to cross the plane. */
    const CROSSING: number = 118;

    /** How far above a flat plane the first dot is drawn at each step, when only its own row had sound. */
    function heightsAfter(level: number): number[] {
      const generator: DotPlaneGenerator = new DotPlaneGenerator([40]);
      const flat: DotPlaneGenerator = new DotPlaneGenerator([40]);
      const silence: SurfaceFrame = frameAt(0);
      const sound: SurfaceFrame = frameAt(level);
      // The first row is live for three steps, and its first dot sits first in the mesh.
      return Array.from({length: CROSSING}, (_: unknown, count: number): number =>
        step(generator, count < 3 ? sound : silence).vertices[1] - step(flat, silence).vertices[1]);
    }

    it('sends a dot back up where it lands, to less than half the height each time', (): void => {
      // Quiet enough to fit a fall and two whole hops into the crossing.
      const heights: number[] = heightsAfter(145);
      const peaks: number[] = [heights[0], ...heights.filter((height: number, at: number): boolean =>
        at > 3 && height > heights[at - 1] && height >= (heights[at + 1] ?? Infinity))];

      expect(peaks.length).toBeGreaterThanOrEqual(3);
      for (let hop: number = 1; hop < peaks.length; hop++) {
        expect(peaks[hop]).toBeGreaterThan(0);
        expect(peaks[hop]).toBeLessThan(peaks[hop - 1] / 2);
      }
    });

    it('still has a loud row moving in the far part of the plane', (): void => {
      const heights: number[] = heightsAfter(255);

      expect(Math.max(...heights.slice(CROSSING * 0.7))).toBeGreaterThan(heights[0] * 0.25);
    });
  });

  it('falls back to its own defaults when the stage gives no parameters', (): void => {
    const loud: SurfaceFrame = frameAt(255);

    expect(step(new DotPlaneGenerator([]), loud).vertexCount).toBe(step(new DotPlaneGenerator([40]), loud).vertexCount);
  });

  it.each([0, 255])('stays on the surface at level %d, all the way through its motion', (level: number): void => {
    const generator: DotPlaneGenerator = new DotPlaneGenerator([40]);
    const frame: SurfaceFrame = frameAt(level);
    const mesh: SurfaceMesh = new SurfaceMesh();
    let left: number = Infinity;
    let right: number = -Infinity;
    let bottom: number = Infinity;
    let top: number = -Infinity;

    for (let count: number = 0; count < LONG_RUN; count++) {
      // Only the measured steps need a clear mesh. Between them it fills up and
      // drops what it is given, which moves the figure on at little cost.
      const measured: boolean = count % MEASURE_EVERY === 0;
      if (measured) mesh.clear();
      generator.draw(mesh, frame);
      if (!measured) continue;
      const xs: number[] = column(mesh, 0);
      const ys: number[] = column(mesh, 1);
      left = Math.min(left, ...xs);
      right = Math.max(right, ...xs);
      bottom = Math.min(bottom, ...ys);
      top = Math.max(top, ...ys);
    }

    expect({left: left >= 0, right: right <= WIDTH, bottom: bottom >= 0, top: top <= HEIGHT})
      .toEqual({left: true, right: true, bottom: true, top: true});
  });
});
