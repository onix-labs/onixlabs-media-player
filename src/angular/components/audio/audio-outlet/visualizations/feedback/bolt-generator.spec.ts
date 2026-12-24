import {BoltGenerator} from './bolt-generator';
import type {SurfaceFrame} from './surface-frame';
import {SurfaceMesh} from './surface-mesh';

const WIDTH: number = 1280;
const HEIGHT: number = 720;
const BIN_COUNT: number = 1024;

/** Steps enough for a full turn at full bass. */
const TURN_STEPS: number = 320;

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
function step(generator: BoltGenerator, frame: SurfaceFrame): SurfaceMesh {
  const mesh: SurfaceMesh = new SurfaceMesh();
  generator.draw(mesh, frame);
  return mesh;
}

/** Every third value of the mesh, starting from one of x, y or intensity. */
function column(mesh: SurfaceMesh, offset: number): number[] {
  return Array.from(mesh.vertices).filter((_: number, at: number): boolean => at % 3 === offset);
}

describe('BoltGenerator', (): void => {
  it('draws nothing in silence', (): void => {
    expect(step(new BoltGenerator([8, 1]), frameAt(0)).vertexCount).toBe(0);
  });

  it('kicks its corners further aside the louder it is', (): void => {
    /** How tall the bolt is before it has turned far from level. */
    const spread: (level: number) => number = (level: number): number => {
      const ys: number[] = column(step(new BoltGenerator([8, 1]), frameAt(level)), 1);
      return Math.max(...ys) - Math.min(...ys);
    };

    expect(spread(255)).toBeGreaterThan(spread(160) * 1.5);
  });

  it('turns a little each step', (): void => {
    const generator: BoltGenerator = new BoltGenerator([8, 1]);
    const loud: SurfaceFrame = frameAt(255);

    expect(Array.from(step(generator, loud).vertices)).not.toEqual(Array.from(step(generator, loud).vertices));
  });

  it('glides to a new shape, and dies away once the sound stops', (): void => {
    const generator: BoltGenerator = new BoltGenerator([8, 1]);
    const height: () => number = (): number => {
      const ys: number[] = column(step(generator, frameAt(255)), 1);
      return Math.max(...ys) - Math.min(...ys);
    };
    const first: number = height();
    expect(height()).toBeGreaterThan(first);

    let last: number = -1;
    for (let count: number = 0; count < 120; count++) last = step(generator, frameAt(0)).vertexCount;
    expect(last).toBe(0);
  });

  /** The bolt once it has settled on a frame, with its first print long gone. */
  function settled(frame: SurfaceFrame): BoltGenerator {
    const generator: BoltGenerator = new BoltGenerator([8, 1]);
    for (let count: number = 0; count < 120; count++) step(generator, frame);
    return generator;
  }

  /** A held sound with no bass, so that the bolt does not turn, and the same with something new struck in it. */
  function heldAndStruck(): readonly [SurfaceFrame, SurfaceFrame] {
    const held: SurfaceFrame = frameAt(0);
    held.bins.fill(200, 130);
    held.decibels.fill(-50);
    return [held, {...held, decibels: held.decibels.map((_: number, bin: number): number => bin >= 130 ? -35 : -50)}];
  }

  it('kicks its corners hard when something new strikes, and settles again', (): void => {
    const [held, struck]: readonly [SurfaceFrame, SurfaceFrame] = heldAndStruck();
    const generator: BoltGenerator = settled(held);
    const spread: (frame: SurfaceFrame) => number = (frame: SurfaceFrame): number => {
      const ys: number[] = column(step(generator, frame), 1);
      return Math.max(...ys) - Math.min(...ys);
    };
    const resting: number = spread(held);
    let furthest: number = 0;
    for (let count: number = 0; count < 5; count++) furthest = Math.max(furthest, spread(struck));
    for (let count: number = 0; count < 120; count++) spread(struck);

    expect(furthest).toBeGreaterThan(resting * 2);
    expect(spread(struck)).toBeLessThan(resting * 1.1);
  });

  it('leaves one print for each strike, which stays where it is and fades away', (): void => {
    const [held, struck]: readonly [SurfaceFrame, SurfaceFrame] = heldAndStruck();
    const generator: BoltGenerator = settled(held);
    const alone: number = step(generator, held).vertexCount;
    for (let count: number = 0; count < 10; count++) step(generator, struck);
    const early: SurfaceMesh = step(generator, struck);
    for (let count: number = 0; count < 20; count++) step(generator, struck);
    const late: SurfaceMesh = step(generator, struck);

    // The print comes first in the mesh, and the bolt itself after it.
    expect(early.vertexCount).toBe(alone * 2);
    expect(late.vertexCount).toBe(alone * 2);
    expect(column(late, 0).slice(0, alone)).toEqual(column(early, 0).slice(0, alone));
    expect(Math.max(...column(late, 2).slice(0, alone))).toBeLessThan(Math.max(...column(early, 2).slice(0, alone)) * 0.8);

    for (let count: number = 0; count < 40; count++) step(generator, struck);
    expect(step(generator, struck).vertexCount).toBe(alone);
  });

  it('falls back to its own defaults when the stage gives no parameters', (): void => {
    const loud: SurfaceFrame = frameAt(255);

    expect(step(new BoltGenerator([]), loud).vertexCount).toBe(step(new BoltGenerator([8, 1]), loud).vertexCount);
  });

  it.each([120, 160, 255])('meets the edges of the frame at level %d, all the way round', (level: number): void => {
    const generator: BoltGenerator = new BoltGenerator([8, 1]);
    const frame: SurfaceFrame = frameAt(level);
    for (let count: number = 0; count < TURN_STEPS; count++) {
      const mesh: SurfaceMesh = step(generator, frame);
      const across: number = Math.max(...column(mesh, 0).map((x: number): number => Math.abs(x - WIDTH / 2))) / (WIDTH / 2);
      const up: number = Math.max(...column(mesh, 1).map((y: number): number => Math.abs(y - HEIGHT / 2))) / (HEIGHT / 2);

      expect(Math.max(across, up)).toBeGreaterThan(1);
    }
  });
});
