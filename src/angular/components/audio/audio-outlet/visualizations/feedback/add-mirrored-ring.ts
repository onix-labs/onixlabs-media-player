import type {MirroredRing} from './mirrored-ring';
import type {SurfaceFrame} from './surface-frame';
import type {SurfaceMesh} from './surface-mesh';

/** Points along each half of the ring. */
const HALF_POINTS: number = 180;

/** Range of a sample byte. */
const SAMPLE_RANGE: number = 255;

/** Where silence rests, as a share of that range. */
const REST_LEVEL: number = 128 / SAMPLE_RANGE;

/**
 * Draws a ring about the centre whose radius follows the waveform.
 *
 * One stretch of the waveform runs down one side and is mirrored on the other,
 * so the ring always closes.
 */
export function addMirroredRing(mesh: SurfaceMesh, frame: SurfaceFrame, ring: MirroredRing): void {
  const span: number = (frame.samples.length - 1) * ring.portion;
  for (const side of [1, -1]) {
    let lastX: number = 0;
    let lastY: number = 0;
    let lastIntensity: number = 0;
    for (let point: number = 0; point <= HALF_POINTS; point++) {
      const along: number = point / HALF_POINTS;
      const heard: number = frame.samples[Math.floor(along * span)] / SAMPLE_RANGE;
      // Rounded off toward the ends of the range, so that a big gain never cuts a peak flat.
      const level: number = (1 + Math.tanh((heard - REST_LEVEL) * 2 * ring.gain)) / 2;
      const radius: number = (ring.rest + ring.swing * level) * frame.height;
      const x: number = frame.width / 2 + Math.sin(along * Math.PI) * radius * side;
      const y: number = frame.height / 2 - Math.cos(along * Math.PI) * radius;
      const intensity: number = ring.troughIntensity + (ring.crestIntensity - ring.troughIntensity) * level;
      if (point > 0) mesh.addSegment(lastX, lastY, lastIntensity, x, y, intensity, ring.halfWidth * frame.height);
      lastX = x;
      lastY = y;
      lastIntensity = intensity;
    }
  }
}
