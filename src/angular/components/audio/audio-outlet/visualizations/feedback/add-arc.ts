import type {SurfaceMesh} from './surface-mesh';

/**
 * Draws the path between two points as seen from a third.
 *
 * The angle and the distance about the pivot both run evenly from one end to
 * the other, taking the shorter way round. With the pivot far off that is close
 * to a straight line; with it near the points, the path curls around it.
 */
export function addArc(
  mesh: SurfaceMesh,
  fromX: number, fromY: number, fromIntensity: number,
  toX: number, toY: number, toIntensity: number,
  pivotX: number, pivotY: number,
  steps: number, halfWidth: number
): void {
  const startAngle: number = Math.atan2(fromY - pivotY, fromX - pivotX);
  const startRadius: number = Math.hypot(fromX - pivotX, fromY - pivotY);
  const endRadius: number = Math.hypot(toX - pivotX, toY - pivotY);
  let sweep: number = Math.atan2(toY - pivotY, toX - pivotX) - startAngle;
  if (sweep > Math.PI) sweep -= Math.PI * 2;
  if (sweep < -Math.PI) sweep += Math.PI * 2;

  let lastX: number = fromX;
  let lastY: number = fromY;
  let lastIntensity: number = fromIntensity;
  for (let step: number = 1; step <= steps; step++) {
    const along: number = step / steps;
    const angle: number = startAngle + sweep * along;
    const radius: number = startRadius + (endRadius - startRadius) * along;
    const x: number = pivotX + Math.cos(angle) * radius;
    const y: number = pivotY + Math.sin(angle) * radius;
    const intensity: number = fromIntensity + (toIntensity - fromIntensity) * along;
    mesh.addSegment(lastX, lastY, lastIntensity, x, y, intensity, halfWidth);
    lastX = x;
    lastY = y;
    lastIntensity = intensity;
  }
}
