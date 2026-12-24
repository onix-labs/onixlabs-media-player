import {addMirroredRing} from './add-mirrored-ring';
import {readBand} from './read-band';
import {SoundSurge} from './sound-surge';
import type {SurfaceFrame} from './surface-frame';
import type {SurfaceGenerator} from './surface-generator';
import type {SurfaceMesh} from './surface-mesh';
import {WaveGain} from './wave-gain';

/** Fraction of the waveform wrapped round the ring when the stage gives none. */
const DEFAULT_PORTION: number = 0.6;

/** Bands the spectrum is split into. */
const BANDS: number = 8;

/** Radius at the bottom of the waveform's range, in surface heights. */
const REST_RADIUS: number = 0.05;

/** Radius added at the crest of the waveform when the ring is at full size, in surface heights. */
const SWING_RADIUS: number = 0.42;

/** Shares of full size: in silence, so that the waveform always has room to show; from loudness; and from a surge. */
const QUIET_SIZE: number = 0.4;
const LOUD_SIZE: number = 0.25;
const SURGE_SIZE: number = 0.35;

/** How much the bands above the bass count for. Under 1, so that the bass still stands out. */
const UPPER_WEIGHT: number = 0.75;

/** Half the width of the line, in surface heights. */
const HALF_WIDTH: number = 0.004;

/**
 * A ring drawn by the waveform. Crests are both further out and brighter.
 *
 * It jumps outward with anything new in the sound, at any pitch, and otherwise sits
 * wider the louder it is. Quiet waveforms are enlarged, so that it never rests as a
 * plain circle while there is music.
 */
export class PulseRingGenerator implements SurfaceGenerator {
  private readonly portion: number;
  private readonly gain: WaveGain = new WaveGain();
  private readonly surge: SoundSurge = new SoundSurge();

  public constructor(args: readonly number[]) {
    this.portion = Math.min(1, Math.max(0, args[0] ?? DEFAULT_PORTION));
  }

  public draw(mesh: SurfaceMesh, frame: SurfaceFrame): void {
    const size: number = QUIET_SIZE + LOUD_SIZE * this.loudness(frame.bins) + SURGE_SIZE * this.surge.hear(frame.decibels);
    addMirroredRing(mesh, frame, {
      portion: this.portion,
      gain: this.gain.hear(frame.samples),
      rest: REST_RADIUS,
      swing: size * SWING_RADIUS,
      troughIntensity: 0,
      crestIntensity: 1,
      halfWidth: HALF_WIDTH,
    });
  }

  /** How loud the loudest band is, 0 to 1, with those above the bass counting for less. */
  private loudness(bins: Uint8Array): number {
    let loudest: number = readBand(bins, 0, BANDS);
    for (let band: number = 1; band < BANDS; band++) {
      loudest = Math.max(loudest, readBand(bins, band, BANDS) * UPPER_WEIGHT);
    }
    return loudest;
  }
}
