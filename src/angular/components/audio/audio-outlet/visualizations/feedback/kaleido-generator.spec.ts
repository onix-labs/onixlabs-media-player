import {KaleidoGenerator} from './kaleido-generator';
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
    decibels: new Float32Array(BIN_COUNT).fill(level === 0 ? -Infinity : level / 255 * 70 - 100),
    width: WIDTH,
    height: HEIGHT,
  };
}

/** Draws one step into a fresh mesh. */
function step(generator: KaleidoGenerator, frame: SurfaceFrame): SurfaceMesh {
  const mesh: SurfaceMesh = new SurfaceMesh();
  generator.draw(mesh, frame);
  return mesh;
}

/** Every third value of the mesh, starting from one of x, y or intensity. */
function column(mesh: SurfaceMesh, offset: number): number[] {
  return Array.from(mesh.vertices).filter((_: number, at: number): boolean => at % 3 === offset);
}

describe('KaleidoGenerator', (): void => {
  it('swings its bends further aside the louder they are', (): void => {
    const quiet: number[] = column(step(new KaleidoGenerator([1, 12]), frameAt(0)), 1);
    const loud: number[] = column(step(new KaleidoGenerator([1, 12]), frameAt(255)), 1);

    expect(Math.max(...loud) - Math.min(...loud)).toBeGreaterThan(2 * (Math.max(...quiet) - Math.min(...quiet)));
  });

  it('turns a little each step', (): void => {
    const generator: KaleidoGenerator = new KaleidoGenerator([6, 12]);
    const loud: SurfaceFrame = frameAt(255);

    expect(Array.from(step(generator, loud).vertices)).not.toEqual(Array.from(step(generator, loud).vertices));
  });

  describe('on a beat', (): void => {
    const LOUD: SurfaceFrame = frameAt(255);

    /** Where the bends lie once a shape dealt from one roll has settled, without the turning that goes on anyway. */
    function settledShape(roll: number): number[] {
      const random: ReturnType<typeof vi.spyOn> = vi.spyOn(Math, 'random').mockReturnValue(roll);
      const generator: KaleidoGenerator = new KaleidoGenerator([6, 12]);
      for (let count: number = 0; count < 60; count++) step(generator, LOUD);
      const shape: number[] = Array.from(step(generator, LOUD).vertices);
      random.mockRestore();
      return shape;
    }

    it('takes a new shape at random', (): void => {
      expect(settledShape(0.2)).toEqual(settledShape(0.2));
      expect(settledShape(0.2)).not.toEqual(settledShape(0.7));
    });

    it('deals once for a note that is held', (): void => {
      const generator: KaleidoGenerator = new KaleidoGenerator([6, 12]);
      step(generator, LOUD);
      const random: ReturnType<typeof vi.spyOn> = vi.spyOn(Math, 'random');

      for (let count: number = 0; count < 120; count++) step(generator, LOUD);

      expect(random).not.toHaveBeenCalled();
      random.mockRestore();
    });

    it('deals on every beat of music so loud that the bytes never leave full', (): void => {
      const generator: KaleidoGenerator = new KaleidoGenerator([1, 2]);
      const random: ReturnType<typeof vi.spyOn> = vi.spyOn(Math, 'random');
      let deals: number = 0;

      for (let count: number = 0; count < 300; count++) {
        random.mockClear();
        step(generator, {...LOUD, decibels: new Float32Array(BIN_COUNT).fill(count % 30 === 0 ? -20 : -28)});
        if (random.mock.calls.length > 0) deals++;
      }

      expect(deals).toBe(10);
      random.mockRestore();
    });

    it('keeps its shape in silence', (): void => {
      const random: ReturnType<typeof vi.spyOn> = vi.spyOn(Math, 'random');
      const generator: KaleidoGenerator = new KaleidoGenerator([6, 12]);

      for (let count: number = 0; count < 120; count++) step(generator, frameAt(0));

      expect(random).not.toHaveBeenCalled();
      random.mockRestore();
    });

    it.each([0, 0.4999, 0.5, 0.9999])('stays on the surface with every roll at %d', (roll: number): void => {
      const shape: number[] = settledShape(roll);
      const xs: number[] = shape.filter((_: number, at: number): boolean => at % 3 === 0);
      const ys: number[] = shape.filter((_: number, at: number): boolean => at % 3 === 1);

      expect(Math.min(...xs, ...ys)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...xs)).toBeLessThanOrEqual(WIDTH);
      expect(Math.max(...ys)).toBeLessThanOrEqual(HEIGHT);
    });
  });

  it('falls back to its own defaults when the stage gives no parameters', (): void => {
    const loud: SurfaceFrame = frameAt(255);

    expect(step(new KaleidoGenerator([]), loud).vertexCount).toBe(step(new KaleidoGenerator([6, 12]), loud).vertexCount);
  });

  it.each([0, 255])('stays on the surface at level %d, all the way through its motion', (level: number): void => {
    const generator: KaleidoGenerator = new KaleidoGenerator([6, 12]);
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
