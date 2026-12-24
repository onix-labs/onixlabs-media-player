import {StrandMesh} from './strand-mesh';

const POINTS: number = 360;
const STRIDE: number = 5;
const HALF_WIDTH: number = 0.03;

/** The two edges of the ribbon at a point: x, y, distance round, side, brightness. */
function edges(mesh: StrandMesh, strand: number, point: number): [number[], number[]] {
  const at: number = (strand * (POINTS + 1) + point) * 2 * STRIDE;
  const values: number[] = Array.from(mesh.vertices);
  return [values.slice(at, at + STRIDE), values.slice(at + STRIDE, at + STRIDE * 2)];
}

/** A mesh with one strand, whose radius is given at each point. */
function meshOf(radius: (point: number) => number, turn: number = 0): StrandMesh {
  const mesh: StrandMesh = new StrandMesh(1, POINTS, HALF_WIDTH);
  const radii: Float32Array = Float32Array.from({length: POINTS}, (_: unknown, point: number): number => radius(point));
  mesh.setStrand(0, radii, new Float32Array(POINTS).fill(0.5), turn);
  return mesh;
}

describe('StrandMesh', (): void => {
  it('lays a level strand either side of a circle', (): void => {
    const mesh: StrandMesh = meshOf((): number => 0.5);

    for (const point of [0, 90, 200, POINTS]) {
      const distances: number[] = edges(mesh, 0, point).map(([x, y]: number[]): number => Math.hypot(x, y)).sort();
      expect(distances[0]).toBeCloseTo(0.5 - HALF_WIDTH, 5);
      expect(distances[1]).toBeCloseTo(0.5 + HALF_WIDTH, 5);
    }
  });

  it('starts on the right and runs clockwise', (): void => {
    const mesh: StrandMesh = meshOf((): number => 0.5);
    const middle: (point: number) => number[] = (point: number): number[] => {
      const [one, other]: [number[], number[]] = edges(mesh, 0, point);
      return [(one[0] + other[0]) / 2, (one[1] + other[1]) / 2];
    };

    expect(middle(0)[0]).toBeCloseTo(0.5, 5);
    expect(middle(POINTS / 4)[1]).toBeCloseTo(-0.5, 5);
  });

  it('turns when told to', (): void => {
    const mesh: StrandMesh = meshOf((): number => 0.5, 0.25);

    expect((edges(mesh, 0, 0)[0][1] + edges(mesh, 0, 0)[1][1]) / 2).toBeCloseTo(-0.5, 5);
  });

  it('keeps an even width however steep the strand', (): void => {
    const mesh: StrandMesh = meshOf((point: number): number => 0.5 + 0.1 * Math.sin(point * Math.PI / 45));

    for (let point: number = 0; point <= POINTS; point++) {
      const [one, other]: [number[], number[]] = edges(mesh, 0, point);
      expect(Math.hypot(one[0] - other[0], one[1] - other[1])).toBeCloseTo(HALF_WIDTH * 2, 5);
    }
  });

  it('is drawn in on the inside of a bend too tight for it, rather than folding over', (): void => {
    const mesh: StrandMesh = meshOf((point: number): number => 0.5 + 0.1 * Math.exp(-Math.pow((point - 100) / 3, 2)));

    const [one, other]: [number[], number[]] = edges(mesh, 0, 100);
    expect([Math.abs(one[3]), Math.abs(other[3])].sort()[0]).toBeLessThan(0.5);
    expect(Math.max(Math.abs(one[3]), Math.abs(other[3]))).toBe(1);
    // How far across the ribbon the shader believes a corner to be still matches where it is.
    expect(Math.hypot(one[0] - other[0], one[1] - other[1])).toBeCloseTo(HALF_WIDTH * Math.abs(one[3] - other[3]), 5);
  });

  it('closes up, with the distance round running all the way to one', (): void => {
    const mesh: StrandMesh = meshOf((point: number): number => 0.5 + point / 10_000);
    const [first]: [number[], number[]] = edges(mesh, 0, 0);
    const [last]: [number[], number[]] = edges(mesh, 0, POINTS);

    expect(last[0]).toBeCloseTo(first[0], 5);
    expect(last[1]).toBeCloseTo(first[1], 5);
    expect([first[2], last[2]]).toEqual([0, 1]);
  });

  it('keeps each strand to its own corners', (): void => {
    const mesh: StrandMesh = new StrandMesh(2, POINTS, HALF_WIDTH);
    mesh.setStrand(1, new Float32Array(POINTS).fill(0.5), new Float32Array(POINTS).fill(1), 0);

    expect(edges(mesh, 0, 10)[0]).toEqual([0, 0, 0, 0, 0]);
    expect(edges(mesh, 1, 10)[0][4]).toBe(1);
    const second: number[] = Array.from(mesh.indices.subarray(POINTS * 6));
    expect(Math.min(...second)).toBe((POINTS + 1) * 2);
    expect(Math.max(...second)).toBe((POINTS + 1) * 4 - 1);
  });
});
