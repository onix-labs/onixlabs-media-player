/** What a generator is given each step: the audio, and the surface it draws on. */
export interface SurfaceFrame {
  /** Time-domain samples, centred on 128. */
  readonly samples: Uint8Array;

  /** Frequency magnitudes, 0 to 255, evenly spaced from silence to Nyquist. */
  readonly bins: Uint8Array;

  /** The same in decibels, which do not stop at the level loud music passes. */
  readonly decibels: Float32Array;

  /** Surface width, in surface pixels. */
  readonly width: number;

  /** Surface height, in surface pixels. */
  readonly height: number;
}
