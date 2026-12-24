import {BoltGenerator} from './bolt-generator';
import type {SurfaceFrame} from './surface-frame';
import {SurfaceMesh} from './surface-mesh';

const WIDTH: number = 1280;
const HEIGHT: number = 720;
const BIN_COUNT: number = 1024;

/** Steps to watch the bolt for at a steady level. */
const LOUD_STEPS: number = 320;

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
    /** How tall the bolt is. */
    const spread: (level: number) => number = (level: number): number => {
      const ys: number[] = column(step(new BoltGenerator([8, 1]), frameAt(level)), 1);
      return Math.max(...ys) - Math.min(...ys);
    };

    expect(spread(255)).toBeGreaterThan(spread(160) * 1.5);
  });

  it('lies level and never turns unless asked, however loud the bass', (): void => {
    const generator: BoltGenerator = new BoltGenerator([1, 0]);
    for (let count: number = 0; count < LOUD_STEPS; count++) {
      const mesh: SurfaceMesh = step(generator, frameAt(255));
      const xs: number[] = column(mesh, 0);
      const tip: number = column(mesh, 1)[xs.indexOf(Math.max(...xs))];

      // Within the width of the line.
      expect(Math.abs(tip - HEIGHT / 2)).toBeLessThan(10);
    }
  });

  it('turns as fast as a stretch does level with its tips, whatever the sound', (): void => {
    const rimTurn: number = 0.03;
    const steps: number = 20;
    const turnedAt: (level: number) => number = (level: number): number => {
      const generator: BoltGenerator = new BoltGenerator([1, 0, rimTurn]);
      for (let count: number = 1; count < steps; count++) step(generator, frameAt(level));
      const mesh: SurfaceMesh = step(generator, frameAt(level));
      const xs: number[] = column(mesh, 0);
      const tip: number = xs.indexOf(Math.max(...xs));
      return Math.atan2(column(mesh, 1)[tip] - HEIGHT / 2, xs[tip] - WIDTH / 2);
    };
    // The tips are 0.4 of the height out, and the rim half the width.
    const expected: number = rimTurn * steps * 0.4 * HEIGHT / (WIDTH / 2);

    expect(Math.abs(turnedAt(255) - expected)).toBeLessThan(0.03);
    expect(Math.abs(turnedAt(160) - expected)).toBeLessThan(0.03);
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

  /** The bolt once it has settled on a frame. */
  function settled(frame: SurfaceFrame): BoltGenerator {
    const generator: BoltGenerator = new BoltGenerator([8, 1]);
    for (let count: number = 0; count < 120; count++) step(generator, frame);
    return generator;
  }

  /** A held sound with no bass, and the same with something new struck in it. */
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

  it('leaves nothing behind when something strikes', (): void => {
    const [held, struck]: readonly [SurfaceFrame, SurfaceFrame] = heldAndStruck();
    const generator: BoltGenerator = settled(held);
    const alone: number = step(generator, held).vertexCount;

    for (let count: number = 0; count < 40; count++) expect(step(generator, struck).vertexCount).toBe(alone);
  });

  it('falls back to its own defaults when the stage gives no parameters', (): void => {
    const loud: SurfaceFrame = frameAt(255);

    expect(step(new BoltGenerator([]), loud).vertexCount).toBe(step(new BoltGenerator([8, 1]), loud).vertexCount);
  });

  it.each([120, 160, 255])('is 80%% as wide as the frame is high at level %d', (level: number): void => {
    const generator: BoltGenerator = new BoltGenerator([8, 1]);
    const frame: SurfaceFrame = frameAt(level);
    for (let count: number = 0; count < LOUD_STEPS; count++) {
      const xs: number[] = column(step(generator, frame), 0);

      expect((Math.max(...xs) - Math.min(...xs)) / HEIGHT).toBeCloseTo(0.8, 1);
    }
  });
});
