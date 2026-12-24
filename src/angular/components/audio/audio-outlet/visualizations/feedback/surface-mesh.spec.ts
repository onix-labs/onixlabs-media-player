import {SurfaceMesh} from './surface-mesh';

/** Vertices in one segment and in one dot. */
const SEGMENT_VERTICES: number = 12;
const DOT_VERTICES: number = 24;

/** More dots than the mesh can hold. */
const TOO_MANY: number = 5000;

describe('SurfaceMesh', (): void => {
  let mesh: SurfaceMesh;

  beforeEach((): void => {
    mesh = new SurfaceMesh();
  });

  it('starts empty', (): void => {
    expect(mesh.vertexCount).toBe(0);
    expect(mesh.vertices).toHaveLength(0);
  });

  it('draws a segment bright along its middle and dark at its edges', (): void => {
    mesh.addSegment(0, 0, 0.5, 10, 0, 1, 2);

    expect(mesh.vertexCount).toBe(SEGMENT_VERTICES);
    for (let at: number = 0; at < mesh.vertices.length; at += 3) {
      const [x, y, intensity]: number[] = Array.from(mesh.vertices.subarray(at, at + 3));
      if (y === 0) expect(intensity).toBe(x === 0 ? 0.5 : 1);
      else {
        expect(Math.abs(y)).toBe(2);
        expect(intensity).toBe(0);
      }
    }
  });

  it('skips a segment with no length', (): void => {
    mesh.addSegment(5, 5, 1, 5, 5, 1, 2);

    expect(mesh.vertexCount).toBe(0);
  });

  it('draws a dot bright at its centre and dark at its rim', (): void => {
    mesh.addDot(20, 30, 0.75, 4);

    expect(mesh.vertexCount).toBe(DOT_VERTICES);
    for (let at: number = 0; at < mesh.vertices.length; at += 3) {
      const [x, y, intensity]: number[] = Array.from(mesh.vertices.subarray(at, at + 3));
      const distance: number = Math.hypot(x - 20, y - 30);
      expect(distance).toBeCloseTo(intensity > 0 ? 0 : 4, 4);
    }
  });

  it('drops whatever does not fit', (): void => {
    for (let dot: number = 0; dot < TOO_MANY; dot++) mesh.addDot(0, 0, 1, 1);
    const full: number = mesh.vertexCount;
    mesh.addSegment(0, 0, 1, 10, 0, 1, 1);

    expect(mesh.vertexCount).toBe(full);
    expect(mesh.vertices.byteLength).toBeLessThanOrEqual(mesh.byteLength);
  });

  it('empties when cleared', (): void => {
    mesh.addDot(0, 0, 1, 1);
    mesh.clear();

    expect(mesh.vertexCount).toBe(0);
  });
});
