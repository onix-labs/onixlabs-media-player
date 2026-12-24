import type {SurfaceFrame} from './surface-frame';
import {SurfaceMesh} from './surface-mesh';
import {WaveRingGenerator} from './wave-ring-generator';

const WIDTH: number = 1280;
const HEIGHT: number = 720;
const SAMPLE_COUNT: number = 2048;

/** Values a segment takes in the mesh, and its points round the ring. */
const SEGMENT_VALUES: number = 36;
const POINTS: number = 360;

/** The ring's radius at the start of every segment, in surface heights, then at the end of the last. */
function radii(args: readonly number[], sample: (index: number) => number): number[] {
  const mesh: SurfaceMesh = new SurfaceMesh();
  const frame: SurfaceFrame = {
    samples: Uint8Array.from({length: SAMPLE_COUNT}, (_: unknown, index: number): number => sample(index)),
    bins: new Uint8Array(1024),
    decibels: new Float32Array(1024),
    width: WIDTH,
    height: HEIGHT,
  };
  new WaveRingGenerator(args).draw(mesh, frame);

  const values: Float32Array = mesh.vertices;
  const radiusAt: (at: number) => number = (at: number): number =>
    Math.hypot(values[at] - WIDTH / 2, values[at + 1] - HEIGHT / 2) / HEIGHT;
  const starts: number[] = Array.from({length: POINTS}, (_: unknown, segment: number): number => radiusAt(segment * SEGMENT_VALUES));
  return [...starts, radiusAt((POINTS - 1) * SEGMENT_VALUES + 3)];
}

describe('WaveRingGenerator', (): void => {
  it('is a plain circle half its full size in silence', (): void => {
    for (const radius of radii([], (): number => 128)) expect(radius).toBeCloseTo(0.246, 3);
  });

  it('closes smoothly on a waveform that ends far from where it began', (): void => {
    const ring: number[] = radii([0.32, 0.5, 0.02], (index: number): number => Math.min(255, index / 4));

    expect(ring[POINTS]).toBeCloseTo(ring[0], 4);
    const steps: number[] = ring.slice(1).map((radius: number, at: number): number => Math.abs(radius - ring[at]));
    expect(Math.max(...steps)).toBeLessThan(0.01);
  });

  it('does not mirror one side onto the other', (): void => {
    const ring: number[] = radii([0.32, 0.5, 0], (index: number): number => 128 + 100 * Math.sin(index / 30));

    const differences: number[] = ring.map((radius: number, at: number): number => Math.abs(radius - ring[POINTS - at]));
    expect(Math.max(...differences)).toBeGreaterThan(0.1);
  });

  it('turns its copies round the ring instead of flipping them', (): void => {
    const ring: number[] = radii([0.1, 0.5, 0, 3], (index: number): number => Math.min(255, 100 + index / 4));
    const third: number = POINTS / 3;

    for (let at: number = 0; at < third; at++) {
      expect(ring[at + third]).toBeCloseTo(ring[at], 3);
      expect(ring[at + third * 2]).toBeCloseTo(ring[at], 3);
    }
    expect(Math.abs(ring[third / 4] - ring[third - third / 4])).toBeGreaterThan(0.01);
  });

  it('takes the edge off sharp peaks when asked to round', (): void => {
    const spiky: (index: number) => number = (index: number): number => index % 40 < 3 ? 255 : 128;

    expect(Math.max(...radii([0.32, 0.5, 0.02], spiky))).toBeLessThan(Math.max(...radii([0.32, 0.5, 0], spiky)));
  });

  it('steepens the sides of its peaks when asked, without making them taller', (): void => {
    const wave: (index: number) => number = (index: number): number => 128 + 100 * Math.sin(index / 15);
    const steepest: (ring: readonly number[]) => number = (ring: readonly number[]): number =>
      Math.max(...ring.slice(1).map((radius: number, at: number): number => Math.abs(radius - ring[at])));
    const plain: number[] = radii([0.14, 0.4, 0.01, 2], wave);
    const steep: number[] = radii([0.14, 0.4, 0.01, 2, 2.5], wave);

    expect(steepest(steep)).toBeGreaterThan(steepest(plain) * 1.5);
    expect(Math.max(...steep)).toBeCloseTo(Math.max(...plain), 4);
  });

  it('stays on the surface at full volume, however much it is asked to show', (): void => {
    expect(Math.max(...radii([5], (): number => 255))).toBeLessThanOrEqual(0.5);
  });
});
