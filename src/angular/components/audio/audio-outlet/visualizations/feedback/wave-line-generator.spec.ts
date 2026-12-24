import type {SurfaceFrame} from './surface-frame';
import {SurfaceMesh} from './surface-mesh';
import {WaveLineGenerator} from './wave-line-generator';

const WIDTH: number = 1280;
const HEIGHT: number = 720;
const SAMPLE_COUNT: number = 2048;

/** Draws one step of a waveform and returns every x or y in the mesh. */
function drawn(args: readonly number[], sample: (index: number) => number, axis: 'x' | 'y'): number[] {
  const mesh: SurfaceMesh = new SurfaceMesh();
  const frame: SurfaceFrame = {
    samples: Uint8Array.from({length: SAMPLE_COUNT}, (_: unknown, index: number): number => sample(index)),
    bins: new Uint8Array(1024),
    decibels: new Float32Array(1024),
    width: WIDTH,
    height: HEIGHT,
  };
  new WaveLineGenerator(args).draw(mesh, frame);
  const offset: number = axis === 'x' ? 0 : 1;
  return Array.from(mesh.vertices).filter((_: number, at: number): boolean => at % 3 === offset);
}

describe('WaveLineGenerator', (): void => {
  it('runs level across the middle of the frame in silence', (): void => {
    const silence: () => number = (): number => 128;

    expect(Math.min(...drawn([0.25], silence, 'x'))).toBeCloseTo(0, 1);
    expect(Math.max(...drawn([0.25], silence, 'x'))).toBeCloseTo(WIDTH, 1);
    for (const y of drawn([0.25], silence, 'y')) expect(Math.abs(y - HEIGHT / 2)).toBeLessThan(5);
  });

  it.each([0, 255])('swings with the waveform and stays on the surface at level %d', (level: number): void => {
    const ys: number[] = drawn([0.25], (): number => level, 'y');

    const swing: number = (Math.max(...ys) + Math.min(...ys)) / 2 - HEIGHT / 2;
    expect(swing / HEIGHT).toBeCloseTo(level === 0 ? -0.125 : 0.125, 3);
  });

  it('shows only the fraction of the waveform it is given', (): void => {
    const lateNoise: (index: number) => number = (index: number): number => index < SAMPLE_COUNT / 2 ? 128 : 255;

    expect(Math.max(...drawn([0.25], lateNoise, 'y'))).toBeLessThan(HEIGHT * 0.52);
    expect(Math.max(...drawn([1], lateNoise, 'y'))).toBeGreaterThan(HEIGHT * 0.6);
    expect(Math.max(...drawn([], lateNoise, 'y'))).toBeLessThan(HEIGHT * 0.52);
  });
});
