/**
 * @fileoverview Unit tests for the Oil Slick visualization.
 *
 * Tests cover:
 * - GL setup: program, shader source, failure handling
 * - Audio: height of the pools, waveform texture packing
 * - Motion: one speed at any frame rate, the lurch and swell on a beat
 * - Fade-out, idling, FFT size changes, destroy
 * - Edge inputs: zero-sized canvas, extreme spectra, an analyser with no bins
 *
 * WebGL, the analyser and the clock are faked; see
 * visualization-test-fakes.group2. The shaders themselves never run, so what
 * is asserted is what the visualization hands to the GPU each frame.
 *
 * @module app/components/audio/audio-outlet/visualizations/oil-slick-visualization.spec
 */

import {OilSlickVisualization} from './oil-slick-visualization';
import {
  BASS_HEAVY_SPECTRUM,
  FULL_SPECTRUM,
  FakeAnalyser,
  FakeWebGL,
  LOUD_WAVEFORM,
  SILENT_SPECTRUM,
  SILENT_WAVEFORM,
  flat,
  installCanvasFakes,
  installFakeClock,
  spike,
} from './visualization-test-fakes.group2';
import type {AnalyserFill, CanvasFakes, FakeClock, RecordedCall} from './visualization-test-fakes.group2';

// ============================================================================
// Helpers
// ============================================================================

const WIDTH: number = 800;
const HEIGHT: number = 600;

/** Milliseconds between steps, so that drawing this far apart takes one step a frame. */
const STEP_MS: number = 1000 / 60;

/** Pools in the oil, and the numbers the shader takes for each. */
const POOLS: number = 12;
const STRIDE: number = 4;

/** Samples in the waveform texture. */
const WAVE_SAMPLES: number = 256;

/** Movement of the currents each step at rest, and what a beat adds to the first. */
const CURRENT_RATE: number = 0.0022;
const LURCH_KICK: number = 0.014;

/** How far a swell runs each step, and where it waits once gone. */
const SWELL_RATE: number = 0.032;
const SWELL_GONE: number = 100;

/** The RGBA texels most recently uploaded to the waveform texture. */
function uploadedTexels(gl: FakeWebGL): Uint8Array {
  const uploads: RecordedCall[] = gl.callsTo('texSubImage2D');
  return uploads[uploads.length - 1].args[8] as Uint8Array;
}

// ============================================================================
// Tests
// ============================================================================

describe('OilSlickVisualization', (): void => {
  let fakes: CanvasFakes;
  let clock: FakeClock;
  let analyser: FakeAnalyser;
  let canvas: HTMLCanvasElement;
  let gl: FakeWebGL;

  function create(): OilSlickVisualization {
    return new OilSlickVisualization({canvas, analyser: analyser.node});
  }

  /** Creates a visualization sized to the view with playback running. */
  function createPlaying(): OilSlickVisualization {
    const viz: OilSlickVisualization = create();
    viz.resize(WIDTH, HEIGHT);
    viz.setPlaying(true);
    return viz;
  }

  /** Draws frames a fixed interval apart. */
  function play(viz: OilSlickVisualization, frames: number, intervalMs: number = STEP_MS): void {
    for (let i: number = 0; i < frames; i++) {
      clock.advance(intervalMs);
      viz.draw();
    }
  }

  /** One of the numbers last given to the shader for a pool. */
  function poolValue(pool: number, component: number): number {
    const history: unknown[][] = gl.uniformHistory('uPools');
    return (history[history.length - 1][0] as Float32Array)[pool * STRIDE + component];
  }

  const placeOf: (pool: number) => number[] = (pool: number): number[] => [poolValue(pool, 0), poolValue(pool, 1)];
  const heightOf: (pool: number) => number = (pool: number): number => poolValue(pool, 2);

  /** How far out the swells had run on the last frame. */
  function swells(): number[] {
    const history: unknown[][] = gl.uniformHistory('uSwells');
    return history[history.length - 1].map(Number);
  }

  beforeEach((): void => {
    clock = installFakeClock();
    fakes = installCanvasFakes();
    analyser = new FakeAnalyser();
    canvas = document.createElement('canvas');
    // Ask for the context up front so a test can configure the fake before construction.
    canvas.getContext('webgl');
    gl = fakes.glFor(canvas);
  });

  afterEach((): void => {
    fakes.restore();
    clock.restore();
    vi.restoreAllMocks();
  });

  describe('construction', (): void => {
    it('identifies itself as Oil Slick in the Nostalgia category', (): void => {
      const viz: OilSlickVisualization = create();

      expect(viz.name).toBe('Oil Slick');
      expect(viz.category).toBe('Nostalgia');
    });

    it('links a single program', (): void => {
      create();

      expect(gl.callsTo('createProgram')).toHaveLength(1);
      expect(gl.callsTo('compileShader')).toHaveLength(2);
      expect(gl.callsTo('linkProgram')).toHaveLength(1);
    });

    it('drops its shader references once the program has linked', (): void => {
      create();

      expect(gl.callsTo('deleteShader')).toHaveLength(2);
    });

    it('writes constants into the shader as float literals', (): void => {
      create();

      const source: string = gl.callsTo('shaderSource')[1].args[1] as string;
      expect(source).toContain('film + raised * 1.5');
      expect(source).not.toContain('undefined');
    });

    it('uploads a full-screen quad of two triangles', (): void => {
      create();

      const quad: Float32Array = gl.callsTo('bufferData')[0].args[1] as Float32Array;
      expect(Array.from(quad)).toEqual([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
    });

    it('allocates a texture for the waveform', (): void => {
      create();

      const allocation: RecordedCall = gl.callsTo('texImage2D')[0];
      expect(allocation.args.slice(3, 5)).toEqual([WAVE_SAMPLES, 1]);
    });

    it('throws when no WebGL context is available', (): void => {
      fakes.refuseContexts = true;

      expect((): OilSlickVisualization => create()).toThrow('Failed to get WebGL context');
    });

    it('throws with the compiler log when a shader fails to compile', (): void => {
      gl.failCompile = true;
      gl.infoLog = 'ERROR: 0:12: syntax error';

      expect((): OilSlickVisualization => create()).toThrow('Failed to compile shader: ERROR: 0:12: syntax error');
      expect(gl.callsTo('deleteShader')).toHaveLength(1);
    });

    it('throws a generic compile error when the driver gives no log', (): void => {
      gl.failCompile = true;
      gl.infoLog = null;

      expect((): OilSlickVisualization => create()).toThrow('Failed to compile shader: unknown error');
    });

    it('throws with the linker log and deletes the program when linking fails', (): void => {
      gl.failLink = true;
      gl.infoLog = 'varying mismatch';

      expect((): OilSlickVisualization => create()).toThrow('Failed to link WebGL program: varying mismatch');
      expect(gl.callsTo('deleteProgram')).toHaveLength(1);
    });

    it('throws a generic link error when the driver gives no log', (): void => {
      gl.failLink = true;
      gl.infoLog = null;

      expect((): OilSlickVisualization => create()).toThrow('Failed to link WebGL program: unknown error');
    });

    it('throws when the context cannot create a program', (): void => {
      gl.refuseProgram = true;

      expect((): OilSlickVisualization => create()).toThrow('Failed to create WebGL program');
    });

    it('throws when the context cannot create a shader', (): void => {
      gl.refuseShader = true;

      expect((): OilSlickVisualization => create()).toThrow('Failed to create WebGL shader');
    });
  });

  describe('frame', (): void => {
    it('draws nothing and reads no audio on an unsized canvas', (): void => {
      const viz: OilSlickVisualization = create();
      gl.clear();

      viz.draw();

      expect(gl.calls).toEqual([]);
      expect(analyser.spectrumReads).toEqual([]);
    });

    it('draws the whole view in one pass, straight to the canvas', (): void => {
      const viz: OilSlickVisualization = createPlaying();
      gl.clear();

      viz.draw();

      expect(gl.callsTo('drawArrays')).toHaveLength(1);
      expect(gl.callsTo('viewport').map((call: RecordedCall): readonly unknown[] => call.args)).toEqual([[0, 0, WIDTH, HEIGHT]]);
      expect(gl.callsTo('bindFramebuffer')).toEqual([]);
    });

    it('follows the view when it is resized', (): void => {
      const viz: OilSlickVisualization = createPlaying();
      viz.resize(1600, 500);

      viz.draw();

      const sizes: unknown[][] = gl.uniformHistory('uSize');
      expect(sizes[sizes.length - 1]).toEqual([1600, 500]);
    });
  });

  describe('pools', (): void => {
    it('are all flat in silence', (): void => {
      createPlaying().draw();

      expect(Array.from({length: POOLS}, (_: unknown, pool: number): number => heightOf(pool))).toEqual(new Array<number>(POOLS).fill(0));
    });

    it('rise in the middle for bass, on the very frame it sounds', (): void => {
      analyser.spectrum = BASS_HEAVY_SPECTRUM;

      createPlaying().draw();

      expect(heightOf(0)).toBeCloseTo(1, 6);
      expect(heightOf(POOLS - 1)).toBe(0);
    });

    it('rise toward the edge for treble', (): void => {
      analyser.spectrum = (index: number): number => index >= 400 ? 255 : 0;

      createPlaying().draw();

      expect(heightOf(0)).toBe(0);
      expect(heightOf(POOLS - 1)).toBeCloseTo(1, 6);
      expect(Math.hypot(...placeOf(POOLS - 1))).toBeGreaterThan(Math.hypot(...placeOf(0)) + 0.5);
    });

    it('settle gradually once the sound stops', (): void => {
      analyser.spectrum = BASS_HEAVY_SPECTRUM;
      const viz: OilSlickVisualization = createPlaying();
      play(viz, 1);
      analyser.spectrum = SILENT_SPECTRUM;

      play(viz, 1);
      expect(heightOf(0)).toBeCloseTo(0.93 ** 2, 5);

      play(viz, 59);
      expect(heightOf(0)).toBeLessThan(0.001);
    });

    it('keep to their own places, so that a sound is always found in the same spot', (): void => {
      const viz: OilSlickVisualization = createPlaying();
      play(viz, 1);
      const start: number[][] = Array.from({length: POOLS}, (_: unknown, pool: number): number[] => placeOf(pool));

      for (let i: number = 0; i < 20; i++) {
        play(viz, 100);
        for (let pool: number = 0; pool < POOLS; pool++) {
          const [x, y]: number[] = placeOf(pool);
          expect(Math.hypot(x - start[pool][0], y - start[pool][1])).toBeLessThan(0.2);
        }
      }
    });
  });

  describe('waveform', (): void => {
    /** The heights just uploaded. */
    function heights(): number[] {
      const texels: Uint8Array = uploadedTexels(gl);
      return Array.from({length: WAVE_SAMPLES}, (_: unknown, texel: number): number => texels[texel * STRIDE]);
    }

    it('rests level in silence', (): void => {
      createPlaying().draw();

      expect(new Set(heights())).toEqual(new Set([128]));
    });

    it('rounds off a lone spike', (): void => {
      // 90 above rest, shared between nine samples.
      analyser.waveform = spike(40, 218, 128);

      createPlaying().draw();

      expect([35, 36, 40, 44, 45].map((index: number): number => heights()[index])).toEqual([128, 138, 138, 138, 128]);
    });

    it('holds the last sample past the end of the smallest FFT', (): void => {
      const viz: OilSlickVisualization = createPlaying();
      viz.setFftSize(256);
      analyser.waveform = spike(255, 200, 128);

      viz.draw();

      expect(analyser.waveformReads).toEqual([256]);
      expect(analyser.spectrumReads).toEqual([128]);
      // Five of the nine samples averaged at the very end are the last one, 72 above rest.
      expect([heights()[250], heights()[255]]).toEqual([128, 168]);
    });

    it('rests level when the analyser reports no samples', (): void => {
      analyser.fftSize = 0;
      analyser.spectrum = FULL_SPECTRUM;

      createPlaying().draw();

      expect(heightOf(0)).toBe(0);
      expect(new Set(heights())).toEqual(new Set([128]));
      expect(gl.invalidCalls()).toEqual([]);
    });
  });

  describe('motion', (): void => {
    it.each([30, 120])('flows at the same speed at %d frames a second', (framesPerSecond: number): void => {
      const viz: OilSlickVisualization = createPlaying();
      viz.draw();

      play(viz, framesPerSecond, 1000 / framesPerSecond);

      expect(gl.uniformValue('uCurrent')).toBeCloseTo(61 * CURRENT_RATE, 6);
    });

    it('sends out no swells in silence', (): void => {
      play(createPlaying(), 60);

      expect(swells()).toEqual(new Array<number>(4).fill(SWELL_GONE));
    });

    it('lurches on a beat, and sends a swell out from the middle', (): void => {
      analyser.spectrum = BASS_HEAVY_SPECTRUM;
      const viz: OilSlickVisualization = createPlaying();

      play(viz, 1);
      expect(gl.uniformValue('uCurrent')).toBeCloseTo(CURRENT_RATE + LURCH_KICK, 10);
      expect(swells()).toEqual([0, SWELL_GONE, SWELL_GONE, SWELL_GONE]);

      play(viz, 10);
      expect(swells()[0]).toBeCloseTo(10 * SWELL_RATE, 10);
    });

    /** Counts the swells that set out over some steps, with a one-step kick every so often. */
    function countSwells(steps: number, kickEvery: number, between: AnalyserFill, kick: AnalyserFill = BASS_HEAVY_SPECTRUM): number {
      const viz: OilSlickVisualization = createPlaying();
      let count: number = 0;
      for (let step: number = 0; step < steps; step++) {
        analyser.spectrum = step % kickEvery === 0 ? kick : between;
        play(viz, 1);
        if (swells().includes(0)) count++;
      }
      return count;
    }

    it('takes a bass note that is held for a single beat', (): void => {
      expect(countSwells(300, 1, BASS_HEAVY_SPECTRUM)).toBe(1);
    });

    it('catches every beat over a bass line that never falls silent', (): void => {
      expect(countSwells(300, 30, flat(200))).toBe(10);
    });

    it('catches every beat of music so loud that the bytes never leave full', (): void => {
      expect(countSwells(300, 30, flat(260), flat(290))).toBe(10);
    });

    it('ignores a beat that comes before the last has settled', (): void => {
      // A kick every fourth step, but a swell at most every eighteenth.
      expect(countSwells(41, 4, SILENT_SPECTRUM)).toBe(3);
    });
  });

  describe('fade', (): void => {
    it('presents fully transparent before playback has ever started', (): void => {
      const viz: OilSlickVisualization = create();
      viz.resize(WIDTH, HEIGHT);

      viz.draw();

      expect(gl.uniformValue('uAlpha')).toBe(0);
      expect(viz.isIdle()).toBe(true);
    });

    it('presents fully opaque while playing', (): void => {
      const viz: OilSlickVisualization = createPlaying();

      viz.draw();

      expect(gl.uniformValue('uAlpha')).toBe(1);
      expect(viz.isIdle()).toBe(false);
    });

    it('fades out in proportion to the time since playback stopped', (): void => {
      const viz: OilSlickVisualization = createPlaying();
      viz.draw();
      viz.setPlaying(false);
      clock.advance(2000);

      viz.draw();

      expect(gl.uniformValue('uAlpha')).toBeCloseTo(0.6, 10);
    });

    it('becomes idle once the fade-out has completed', (): void => {
      const viz: OilSlickVisualization = createPlaying();
      viz.draw();
      viz.setPlaying(false);
      clock.advance(4999);
      viz.draw();
      const idleJustBefore: boolean = viz.isIdle();
      clock.advance(1);

      viz.draw();

      expect(idleJustBefore).toBe(false);
      expect(viz.isIdle()).toBe(true);
      expect(gl.uniformValue('uAlpha')).toBe(0);
    });
  });

  describe('destroy', (): void => {
    it('deletes every GL object it created and releases the context', (): void => {
      const viz: OilSlickVisualization = createPlaying();
      viz.draw();
      gl.clear();

      viz.destroy();

      expect(gl.callsTo('deleteTexture')).toHaveLength(1);
      expect(gl.callsTo('deleteBuffer')).toHaveLength(1);
      expect(gl.callsTo('deleteProgram')).toHaveLength(1);
      expect(gl.callsTo('loseContext')).toHaveLength(1);
    });

    it('renders nothing if drawn after being destroyed', (): void => {
      const viz: OilSlickVisualization = createPlaying();
      viz.destroy();
      gl.clear();

      viz.draw();

      expect(gl.callsTo('drawArrays')).toEqual([]);
    });

    it('leaves the released context alone if drawn after being destroyed', (): void => {
      const viz: OilSlickVisualization = createPlaying();
      viz.destroy();
      gl.clear();

      viz.draw();

      expect(gl.calls).toEqual([]);
    });

    it('does not read the analyser if drawn after being destroyed', (): void => {
      const viz: OilSlickVisualization = createPlaying();
      viz.destroy();

      viz.draw();

      expect(analyser.spectrumReads).toEqual([]);
      expect(analyser.waveformReads).toEqual([]);
    });

    it('does not delete anything twice when destroyed twice', (): void => {
      const viz: OilSlickVisualization = createPlaying();
      viz.destroy();
      gl.clear();

      viz.destroy();

      expect(gl.callsTo('deleteTexture')).toEqual([]);
      expect(gl.callsTo('deleteProgram')).toEqual([]);
    });
  });

  describe('numeric safety', (): void => {
    const inputs: Array<[string, AnalyserFill, AnalyserFill]> = [
      ['silence', SILENT_SPECTRUM, SILENT_WAVEFORM],
      ['an all-255 spectrum and waveform', FULL_SPECTRUM, LOUD_WAVEFORM],
      ['an all-zero spectrum and waveform', SILENT_SPECTRUM, flat(0)],
      ['a single spectral spike', spike(3), SILENT_WAVEFORM],
    ];

    it.each(inputs)('passes only finite numbers to WebGL for %s', (_label: string, spectrum: AnalyserFill, waveform: AnalyserFill): void => {
      analyser.spectrum = spectrum;
      analyser.waveform = waveform;
      const viz: OilSlickVisualization = createPlaying();

      play(viz, 120);

      expect(gl.invalidCalls()).toEqual([]);
    });

    it('passes only finite numbers to WebGL on a one-pixel canvas', (): void => {
      analyser.spectrum = FULL_SPECTRUM;
      const viz: OilSlickVisualization = create();
      viz.resize(1, 1);

      viz.draw();

      expect(gl.callsTo('drawArrays')).toHaveLength(1);
      expect(gl.invalidCalls()).toEqual([]);
    });
  });
});
