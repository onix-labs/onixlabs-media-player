import {GlowGenerator} from './glow-generator';
import type {SurfaceFrame} from './surface-frame';
import {SurfaceMesh} from './surface-mesh';

const WIDTH: number = 1280;
const HEIGHT: number = 720;

/** Draws one step with every bin at a level, and returns the values at one offset of each vertex. */
function drawn(args: readonly number[], level: number, offset: number): number[] {
  const mesh: SurfaceMesh = new SurfaceMesh();
  const frame: SurfaceFrame = {
    samples: new Uint8Array(2048).fill(128),
    bins: new Uint8Array(1024).fill(level),
    decibels: new Float32Array(1024),
    width: WIDTH,
    height: HEIGHT,
  };
  new GlowGenerator(args).draw(mesh, frame);
  return Array.from(mesh.vertices).filter((_: number, at: number): boolean => at % 3 === offset);
}

describe('GlowGenerator', (): void => {
  it('sits at the centre with the radius it is given', (): void => {
    expect(Math.max(...drawn([0.1, 0.2, 0.3], 0, 0))).toBeCloseTo(WIDTH / 2 + HEIGHT * 0.1, 3);
    expect(Math.min(...drawn([0.1, 0.2, 0.3], 0, 1))).toBeCloseTo(HEIGHT / 2 - HEIGHT * 0.1, 3);
  });

  it('brightens from its resting level with the bass', (): void => {
    expect(Math.max(...drawn([0.1, 0.2, 0.3], 0, 2))).toBeCloseTo(0.2, 6);
    expect(Math.max(...drawn([0.1, 0.2, 0.3], 255, 2))).toBeCloseTo(0.5, 6);
  });

  it('falls back to its own defaults when the stage gives no parameters', (): void => {
    expect(Math.max(...drawn([], 0, 2))).toBeGreaterThan(0);
  });
});
