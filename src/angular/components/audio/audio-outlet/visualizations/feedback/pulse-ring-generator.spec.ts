import {PulseRingGenerator} from './pulse-ring-generator';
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
    decibels: new Float32Array(BIN_COUNT).fill(-60),
    width: WIDTH,
    height: HEIGHT,
  };
}

/** Draws one step into a fresh mesh. */
function step(generator: PulseRingGenerator, frame: SurfaceFrame): SurfaceMesh {
  const mesh: SurfaceMesh = new SurfaceMesh();
  generator.draw(mesh, frame);
  return mesh;
}

/** Every third value of the mesh, starting from one of x, y or intensity. */
function column(mesh: SurfaceMesh, offset: number): number[] {
  return Array.from(mesh.vertices).filter((_: number, at: number): boolean => at % 3 === offset);
}

/** Furthest any vertex lies from the middle of the surface. */
function reach(mesh: SurfaceMesh): number {
  const ys: number[] = column(mesh, 1);
  return Math.max(...column(mesh, 0).map((x: number, at: number): number =>
    Math.hypot(x - WIDTH / 2, ys[at] - HEIGHT / 2)));
}

describe('PulseRingGenerator', (): void => {
  it('closes the ring, one side mirroring the other', (): void => {
    const xs: number[] = column(step(new PulseRingGenerator([0.6]), frameAt(255)), 0);

    expect(Math.max(...xs) + Math.min(...xs)).toBeCloseTo(WIDTH, 1);
  });

  it('reaches further out the louder it is', (): void => {
    const quiet: number = reach(step(new PulseRingGenerator([0.6]), frameAt(160)));
    const loud: number = reach(step(new PulseRingGenerator([0.6]), frameAt(255)));

    expect(loud).toBeGreaterThan(quiet);
  });

  it('grows with sound that has no bass in it', (): void => {
    const treble: SurfaceFrame = frameAt(0);
    treble.bins.fill(220, 100);

    expect(reach(step(new PulseRingGenerator([0.6]), treble)))
      .toBeGreaterThan(reach(step(new PulseRingGenerator([0.6]), frameAt(0))) * 1.15);
  });

  it('jumps outward with a new sound, then settles back', (): void => {
    const generator: PulseRingGenerator = new PulseRingGenerator([0.6]);
    const steady: SurfaceFrame = frameAt(200);
    const hit: SurfaceFrame = {...steady, decibels: new Float32Array(BIN_COUNT).fill(-60).fill(-40, 100, 200)};
    for (let count: number = 0; count < 200; count++) step(generator, steady);
    const before: number = reach(step(generator, steady));

    expect(reach(step(generator, hit))).toBeGreaterThan(before * 1.3);

    for (let count: number = 0; count < 100; count++) step(generator, steady);
    expect(reach(step(generator, steady))).toBeCloseTo(before, 0);
  });

  it('shows the waveform of quiet music with no bass, not a plain circle', (): void => {
    const quiet: SurfaceFrame = frameAt(0);
    quiet.samples.forEach((_: number, at: number): void => { quiet.samples[at] = 128 + 13 * Math.sin(at / 20); });

    const plain: number = reach(step(new PulseRingGenerator([0.6]), frameAt(0)));
    expect(reach(step(new PulseRingGenerator([0.6]), quiet))).toBeGreaterThan(plain * 1.3);
  });

  it('falls back to its own defaults when the stage gives no parameters', (): void => {
    const loud: SurfaceFrame = frameAt(255);

    expect(step(new PulseRingGenerator([]), loud).vertexCount).toBe(step(new PulseRingGenerator([0.6]), loud).vertexCount);
  });

  it.each([0, 255])('stays on the surface at level %d, all the way through its motion', (level: number): void => {
    const generator: PulseRingGenerator = new PulseRingGenerator([0.6]);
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
