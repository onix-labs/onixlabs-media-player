/**
 * @fileoverview Unit tests for the Onix visualization.
 *
 * Tests cover:
 * - GL setup: program, shader source, textures, failure handling
 * - Sound: where each band lands round the ring, and the record kept of it
 * - Strands: the waveform wrapped into a circle, and how it changes
 * - Disc and beats: swell, decay and the blast a beat sets off
 * - Motion: one speed at any frame rate, and no jumps from frame to frame
 * - Fade-out, idling, FFT size changes, destroy
 * - Edge inputs: zero-sized canvas, extreme spectra, an analyser with no samples
 *
 * WebGL, the analyser and the clock are faked; see
 * visualization-test-fakes.group2. The shaders themselves never run, so what
 * is asserted is what the visualization hands to the GPU each frame.
 *
 * @module app/components/audio/audio-outlet/visualizations/onix-visualization.spec
 */

import {OnixVisualization} from './onix-visualization';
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

const WIDTH: number = 800;
const HEIGHT: number = 600;

/** Milliseconds between steps, so that drawing this far apart takes one step a frame. */
const STEP_MS: number = 1000 / 60;

/** Size of the record of sound, and bytes to each place in it. */
const PLACES: number = 256;
const MOMENTS: number = 256;
const STRIDE: number = 4;

/** Columns in the chart of the clouds. */
const CLOUD_COLUMNS: number = 512;

/** Strands in the ring, points round each, and numbers to each of the two corners at a point. */
const STRANDS: number = 9;
const POINTS: number = 720;
const CORNER: number = 5;

/** Steps between one strand and the next. */
const STRAND_LAG: number = 3;

/** Radius of the disc at full size: the logo's proportion of the ring's outer edge. */
const DISC_RADIUS: number = 0.62 * 0.4286;

/** Least steps between blasts, which is ten seconds, and steps between the beats in these tests. */
const BLAST_GAP: number = 600;
const BEAT_STEPS: number = 30;

/** The moment most recently written to the record. */
function lastUpload(gl: FakeWebGL): RecordedCall {
  const uploads: RecordedCall[] = gl.callsTo('texSubImage2D').filter((call: RecordedCall): boolean => call.args[4] === PLACES);
  return uploads[uploads.length - 1];
}

describe('OnixVisualization', (): void => {
  let fakes: CanvasFakes;
  let clock: FakeClock;
  let analyser: FakeAnalyser;
  let canvas: HTMLCanvasElement;
  let gl: FakeWebGL;

  function create(): OnixVisualization {
    return new OnixVisualization({canvas, analyser: analyser.node});
  }

  /** Creates a visualization sized to the view with playback running. */
  function createPlaying(): OnixVisualization {
    const viz: OnixVisualization = create();
    viz.resize(WIDTH, HEIGHT);
    viz.setPlaying(true);
    return viz;
  }

  /** Draws frames a fixed interval apart. */
  function play(viz: OnixVisualization, frames: number, intervalMs: number = STEP_MS): void {
    for (let i: number = 0; i < frames; i++) {
      clock.advance(intervalMs);
      viz.draw();
    }
  }

  /** One channel of the latest moment, at every place round the ring. */
  function channel(offset: number): number[] {
    const texels: Uint8Array = lastUpload(gl).args[8] as Uint8Array;
    return Array.from({length: PLACES}, (_: unknown, place: number): number => texels[place * STRIDE + offset]);
  }

  const loudness: () => number[] = (): number[] => channel(0);

  /** Distance from the middle at each point round a strand, starting from the start of the waveform. */
  function radii(strand: number = 0): number[] {
    const uploads: RecordedCall[] = gl.callsTo('bufferSubData');
    const corners: Float32Array = uploads[uploads.length - 1].args[2] as Float32Array;
    return Array.from({length: POINTS}, (_: unknown, point: number): number => {
      const at: number = (strand * (POINTS + 1) + point) * 2 * CORNER;
      return Math.hypot((corners[at] + corners[at + CORNER]) / 2, (corners[at + 1] + corners[at + CORNER + 1]) / 2);
    });
  }

  /** The largest difference between two sets of radii. */
  function furthest(one: number[], other: number[]): number {
    return Math.max(...one.map((radius: number, point: number): number => Math.abs(radius - other[point])));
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
    it('identifies itself as Onix in the Signature category', (): void => {
      const viz: OnixVisualization = create();

      expect(viz.name).toBe('Onix');
      expect(viz.category).toBe('Signature');
    });

    it('starts with a silent record of sound', (): void => {
      create();

      const record: RecordedCall = gl.callsTo('texImage2D')[0];
      const texels: Uint8Array = record.args[8] as Uint8Array;
      expect(record.args.slice(3, 5)).toEqual([PLACES, MOMENTS]);
      expect(Array.from(texels.subarray(0, STRIDE))).toEqual([0, 128, 0, 0]);
      expect(Array.from(texels.subarray(-STRIDE))).toEqual([0, 128, 0, 0]);
    });

    it('hands over the eight brand colours, starting with orange', (): void => {
      create();

      const palette: RecordedCall = gl.callsTo('texImage2D')[1];
      expect(palette.args.slice(3, 5)).toEqual([8, 1]);
      expect(Array.from((palette.args[8] as Uint8Array).subarray(0, 3))).toEqual([247, 149, 51]);
    });

    it('writes constants into the shader as numbers', (): void => {
      create();

      const sources: string[] = gl.callsTo('shaderSource').map((call: RecordedCall): string => call.args[1] as string);
      expect(sources[1]).toContain('const float OUTER = 0.6200;');
      for (const source of sources) expect(source).not.toMatch(/undefined|NaN/);
    });

    it('drops its shader references once the program has linked', (): void => {
      create();

      expect(gl.callsTo('deleteShader')).toHaveLength(4);
    });

    it('uploads a full-screen quad of two triangles', (): void => {
      create();

      const quad: Float32Array = gl.callsTo('bufferData')[0].args[1] as Float32Array;
      expect(Array.from(quad)).toEqual([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
    });

    it('throws when no WebGL context is available', (): void => {
      fakes.refuseContexts = true;

      expect((): OnixVisualization => create()).toThrow('Failed to get WebGL context');
    });

    it('throws with the compiler log when a shader fails to compile', (): void => {
      gl.failCompile = true;
      gl.infoLog = 'ERROR: 0:12: syntax error';

      expect((): OnixVisualization => create()).toThrow('Failed to compile shader: ERROR: 0:12: syntax error');
      expect(gl.callsTo('deleteShader')).toHaveLength(1);
    });

    it('throws a generic compile error when the driver gives no log', (): void => {
      gl.failCompile = true;
      gl.infoLog = null;

      expect((): OnixVisualization => create()).toThrow('Failed to compile shader: unknown error');
    });

    it('throws with the linker log and deletes the program when linking fails', (): void => {
      gl.failLink = true;
      gl.infoLog = 'varying mismatch';

      expect((): OnixVisualization => create()).toThrow('Failed to link WebGL program: varying mismatch');
      expect(gl.callsTo('deleteProgram')).toHaveLength(1);
    });

    it('throws a generic link error when the driver gives no log', (): void => {
      gl.failLink = true;
      gl.infoLog = null;

      expect((): OnixVisualization => create()).toThrow('Failed to link WebGL program: unknown error');
    });

    it('throws when the context cannot create a program', (): void => {
      gl.refuseProgram = true;

      expect((): OnixVisualization => create()).toThrow('Failed to create WebGL program');
    });

    it('throws when the context cannot create a shader', (): void => {
      gl.refuseShader = true;

      expect((): OnixVisualization => create()).toThrow('Failed to create WebGL shader');
    });
  });

  describe('frame', (): void => {
    it('draws nothing and reads no audio on an unsized canvas', (): void => {
      const viz: OnixVisualization = create();
      gl.clear();

      viz.draw();

      expect(gl.calls).toEqual([]);
      expect(analyser.spectrumReads).toEqual([]);
    });

    it('draws the view and then the strands over it, straight to the canvas', (): void => {
      const viz: OnixVisualization = createPlaying();
      gl.clear();

      viz.draw();

      const order: string[] = gl.calls.map((call: RecordedCall): string => call.name);
      expect(gl.callsTo('drawArrays')).toHaveLength(1);
      expect(gl.callsTo('drawElements')).toHaveLength(1);
      expect(order.indexOf('drawElements')).toBeGreaterThan(order.indexOf('drawArrays'));
      expect(gl.callsTo('viewport').map((call: RecordedCall): readonly unknown[] => call.args)).toEqual([[0, 0, WIDTH, HEIGHT]]);
      expect(gl.callsTo('bindFramebuffer')).toEqual([]);
    });

    it('adds the light of the strands to the view, and stops blending afterwards', (): void => {
      const viz: OnixVisualization = createPlaying();
      gl.clear();

      viz.draw();

      const order: string[] = gl.calls.map((call: RecordedCall): string => call.name);
      expect(gl.callsTo('blendFunc')[0].args).toEqual([gl.context.ONE, gl.context.ONE_MINUS_SRC_COLOR]);
      expect(order.indexOf('enable')).toBeGreaterThan(order.indexOf('drawArrays'));
      expect(order.indexOf('disable')).toBeGreaterThan(order.indexOf('drawElements'));
    });

    it('follows the view when it is resized', (): void => {
      const viz: OnixVisualization = createPlaying();
      viz.resize(1600, 500);

      viz.draw();

      const sizes: unknown[][] = gl.uniformHistory('uSize');
      expect(sizes[sizes.length - 1]).toEqual([1600, 500]);
    });
  });

  describe('loudness', (): void => {
    it('is nothing all the way round in silence', (): void => {
      createPlaying().draw();

      expect(new Set(loudness())).toEqual(new Set([0]));
    });

    it('puts the bass in two places, opposite each other', (): void => {
      analyser.spectrum = BASS_HEAVY_SPECTRUM;

      play(createPlaying(), 60);

      expect(loudness()[0]).toBeGreaterThan(100);
      expect(loudness()[PLACES / 2]).toBe(loudness()[0]);
      // Three quarters of the way up the spectrum.
      expect(loudness()[PLACES * 3 / 8]).toBe(0);
    });

    it('fades from place to place, with no hard edge even where the treble meets the bass', (): void => {
      analyser.spectrum = BASS_HEAVY_SPECTRUM;

      play(createPlaying(), 60);

      const round: number[] = loudness();
      for (let place: number = 0; place < PLACES; place++) {
        expect(Math.abs(round[place] - round[(place + 1) % PLACES])).toBeLessThan(45);
      }
    });

    it('comes up within a tenth of a second or so, and dies away more slowly', (): void => {
      analyser.spectrum = FULL_SPECTRUM;
      const viz: OnixVisualization = createPlaying();
      play(viz, 1);
      expect(loudness()[0]).toBeLessThan(70);
      play(viz, 7);
      expect(loudness()[0]).toBeGreaterThan(200);

      play(viz, 60);
      analyser.spectrum = SILENT_SPECTRUM;
      play(viz, 8);
      expect(loudness()[0]).toBeGreaterThan(150);
      play(viz, 200);
      expect(loudness()[0]).toBe(0);
    });
  });

  describe('strands', (): void => {
    /** Middle of the ring, and how far the winding alone may take a strand from it. */
    const MIDDLE: number = 0.62 * (1 + 0.714) / 2;
    const WINDING: number = 0.62 * (1 - 0.714) / 2 * 0.4;

    /** A steady note of five waves to the stretch shown, starting part of the way through. */
    function note(shift: number, loudness: number = 100): AnalyserFill {
      return (index: number): number => 128 + Math.round(loudness * Math.sin((index + shift) / 2047 / 0.14 * 5 * Math.PI * 2));
    }

    /** How many times a strand comes up through the middle of the ring. */
    function waves(strand: number): number {
      const round: number[] = radii(strand);
      return round.filter((radius: number, point: number): boolean =>
        radius < MIDDLE && round[(point + 1) % POINTS] >= MIDDLE).length;
    }

    it('wind closely round a circle in silence', (): void => {
      createPlaying().draw();

      for (let strand: number = 0; strand < STRANDS; strand++) {
        for (const radius of radii(strand)) expect(Math.abs(radius - MIDDLE)).toBeLessThan(WINDING + 0.001);
      }
    });

    it('each show the waveform twice round', (): void => {
      analyser.waveform = note(0);

      play(createPlaying(), 60);

      for (let strand: number = 0; strand < STRANDS; strand++) expect(waves(strand)).toBe(10);
    });

    it('swing further for louder sound, but never as far as the disc', (): void => {
      const swing: () => number = (): number => Math.max(...radii()) - Math.min(...radii());
      const viz: OnixVisualization = createPlaying();
      analyser.waveform = note(0, 30);
      play(viz, 60);
      const quiet: number = swing();

      analyser.waveform = note(0, 127);
      play(viz, 60);

      expect(swing()).toBeGreaterThan(quiet * 1.5);
      for (let strand: number = 0; strand < STRANDS; strand++) expect(Math.min(...radii(strand))).toBeGreaterThan(DISC_RADIUS);
    });

    it('stay centred on the circle when the bass leans the waveform one way', (): void => {
      // A slope right across the stretch shown.
      analyser.waveform = (index: number): number => Math.min(255, index / 4);

      play(createPlaying(), 60);

      const round: number[] = radii();
      const average: number = round.reduce((sum: number, radius: number): number => sum + radius, 0) / POINTS;
      // Left alone, it would stand off by several times this much.
      expect(Math.abs(average - MIDDLE)).toBeLessThan(0.06);
    });

    it('join up with their own start, with no step', (): void => {
      analyser.waveform = (index: number): number => 128 + Math.round(100 * Math.sin(index / 25));

      play(createPlaying(), 60);

      const round: number[] = radii();
      const steps: number[] = round.map((radius: number, point: number): number => Math.abs(radius - round[(point + 1) % POINTS]));
      const joins: number[] = [POINTS / 2 - 1, POINTS - 1];
      const elsewhere: number[] = steps.filter((_: number, point: number): boolean => !joins.includes(point));
      for (const join of joins) expect(steps[join]).toBeLessThanOrEqual(Math.max(...elsewhere));
      expect(Math.max(...elsewhere)).toBeLessThan(0.03);
    });

    it('hold a steady note still, wherever in the wave each frame happens to start', (): void => {
      const viz: OnixVisualization = createPlaying();
      analyser.waveform = note(0);
      play(viz, 60);
      const before: number[] = radii();

      for (let frame: number = 1; frame <= 30; frame++) {
        analyser.waveform = note(frame * 37);
        play(viz, 1);
      }

      expect(furthest(radii(), before)).toBeLessThan(0.03);
    });

    it('take a new shape several times a second, gliding to it without a jump', (): void => {
      const viz: OnixVisualization = createPlaying();
      play(viz, 20);
      analyser.waveform = note(0);
      let before: number[] = radii();
      for (let frame: number = 0; frame < 30; frame++) {
        play(viz, 1);
        const now: number[] = radii();
        expect(furthest(now, before)).toBeLessThan(0.03);
        before = now;
      }

      expect(waves(0)).toBe(10);
    });

    it('pass a change of shape from one to the next', (): void => {
      const viz: OnixVisualization = createPlaying();
      play(viz, 40);
      const still: number[][] = [radii(0), radii(STRANDS - 1)];
      // The next shape is taken within nine steps.
      analyser.waveform = note(0);

      play(viz, 16);

      expect(furthest(radii(0), still[0])).toBeGreaterThan(0.08);
      expect(furthest(radii(STRANDS - 1), still[1])).toBeLessThan(0.02);

      play(viz, STRAND_LAG * STRANDS);
      expect(furthest(radii(STRANDS - 1), still[1])).toBeGreaterThan(0.08);
    });

    it('turn with the colours', (): void => {
      const viz: OnixVisualization = createPlaying();
      play(viz, 625);

      expect(gl.uniformValue('uTurn')).toBeCloseTo(0.25, 6);
      const uploads: RecordedCall[] = gl.callsTo('bufferSubData');
      const corners: Float32Array = uploads[uploads.length - 1].args[2] as Float32Array;
      // The start of each has gone from the right to the bottom.
      expect(corners[0]).toBeCloseTo(0, 1);
      expect(corners[1]).toBeLessThan(-0.4);
    });

    it('still go all the way round at the smallest FFT', (): void => {
      const viz: OnixVisualization = createPlaying();
      viz.setFftSize(256);
      analyser.waveform = LOUD_WAVEFORM;

      play(viz, 60);

      expect(analyser.waveformReads[0]).toBe(256);
      expect(analyser.spectrumReads[0]).toBe(128);
      expect(gl.invalidCalls()).toEqual([]);
      expect(radii().every((radius: number): boolean => radius > DISC_RADIUS && radius < 1)).toBe(true);
    });

    it('settle into a circle when the analyser reports no samples', (): void => {
      analyser.fftSize = 0;

      createPlaying().draw();

      for (const radius of radii()) expect(Math.abs(radius - MIDDLE)).toBeLessThan(WINDING + 0.001);
      expect(gl.invalidCalls()).toEqual([]);
    });
  });

  describe('record', (): void => {
    it('keeps each moment in a row of its own, and goes round again when full', (): void => {
      const viz: OnixVisualization = createPlaying();
      const rows: number[] = [];
      for (let i: number = 0; i < MOMENTS + 1; i++) {
        play(viz, 1);
        rows.push(lastUpload(gl).args[3] as number);
      }

      expect(new Set(rows).size).toBe(MOMENTS);
      expect(rows[MOMENTS]).toBe(rows[0]);
    });

    it('keeps the waveform beside the loudness, at rest in silence', (): void => {
      const viz: OnixVisualization = createPlaying();
      viz.draw();
      expect(new Set(channel(1))).toEqual(new Set([128]));

      analyser.waveform = (index: number): number => 128 + Math.round(100 * Math.sin(index / 10));
      play(viz, 60);
      expect(Math.max(...channel(1))).toBeGreaterThan(190);
      expect(Math.min(...channel(1))).toBeLessThan(66);
    });
  });

  describe('disc', (): void => {
    it('is still there in silence, at a little over two thirds of its size', (): void => {
      play(createPlaying(), 60);

      expect(gl.uniformValue('uDisc')).toBeCloseTo(DISC_RADIUS * 0.7, 6);
    });

    it('swells over a few frames on a beat, and never past the size it has in the logo', (): void => {
      analyser.spectrum = FULL_SPECTRUM;
      const viz: OnixVisualization = createPlaying();
      const sizes: number[] = [];
      for (let frame: number = 0; frame < 60; frame++) {
        play(viz, 1);
        sizes.push(gl.uniformValue('uDisc') / DISC_RADIUS);
      }

      expect(sizes[0]).toBeLessThan(0.75);
      expect(Math.max(...sizes)).toBeGreaterThan(0.86);
      expect(Math.max(...sizes)).toBeLessThanOrEqual(1);
    });

    it('settles back once the sound stops', (): void => {
      analyser.spectrum = FULL_SPECTRUM;
      const viz: OnixVisualization = createPlaying();
      play(viz, 30);
      const swollen: number = gl.uniformValue('uDisc');
      analyser.spectrum = SILENT_SPECTRUM;

      play(viz, 1);
      expect(swollen - gl.uniformValue('uDisc')).toBeLessThan(DISC_RADIUS * 0.02);

      play(viz, 200);
      expect(gl.uniformValue('uDisc')).toBeCloseTo(DISC_RADIUS * 0.7, 3);
    });
  });

  describe('beats', (): void => {
    /** Lands a beat, and lets the sound die away before the next. */
    function thump(viz: OnixVisualization, spectrum: AnalyserFill = BASS_HEAVY_SPECTRUM): void {
      analyser.spectrum = spectrum;
      play(viz, 1);
      analyser.spectrum = SILENT_SPECTRUM;
    }

    it('set nothing off in silence', (): void => {
      play(createPlaying(), 60);

      expect(gl.uniformValue('uForce')).toBe(0);
    });

    it('set off a blast at the edge of the disc, which runs outward and slows', (): void => {
      const viz: OnixVisualization = createPlaying();
      thump(viz);
      const fronts: number[] = [gl.uniformValue('uFront')];
      for (let i: number = 0; i < 2; i++) {
        play(viz, 20);
        fronts.push(gl.uniformValue('uFront'));
      }

      expect(fronts[0]).toBeCloseTo(DISC_RADIUS, 6);
      expect(fronts[1]).toBeGreaterThan(0.62);
      expect(fronts[2]).toBeGreaterThan(fronts[1]);
      expect(fronts[2] - fronts[1]).toBeLessThan(fronts[1] - fronts[0]);
    });

    it('set off a blast that spends its force', (): void => {
      const viz: OnixVisualization = createPlaying();
      thump(viz);
      const atFirst: number = gl.uniformValue('uForce');

      play(viz, 200);

      expect(atFirst).toBeGreaterThan(0.5);
      expect(gl.uniformValue('uForce')).toBeLessThan(0.01);
    });

    it('hit harder for more bass', (): void => {
      const force: (spectrum: AnalyserFill) => number = (spectrum: AnalyserFill): number => {
        thump(createPlaying(), spectrum);
        return gl.uniformValue('uForce');
      };
      const quiet: number = force((): number => 140);

      expect(quiet).toBeGreaterThan(0.3);
      expect(force(FULL_SPECTRUM)).toBeGreaterThan(quiet * 1.5);
    });

    it('set off a blast at most once every ten seconds, however many there are', (): void => {
      const viz: OnixVisualization = createPlaying();
      const blasts: number[] = [];
      let before: number = Infinity;
      for (let step: number = 0; step < BLAST_GAP * 3; step++) {
        analyser.spectrum = step % BEAT_STEPS === 0 ? BASS_HEAVY_SPECTRUM : SILENT_SPECTRUM;
        play(viz, 1);
        const front: number = gl.uniformValue('uFront');
        if (front < before) blasts.push(step);
        before = front;
      }

      expect(blasts).toEqual([0, BLAST_GAP, BLAST_GAP * 2]);
    });

    it('set off some blasts white-hot, which cool to black', (): void => {
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const viz: OnixVisualization = createPlaying();
      thump(viz);
      expect(gl.uniformValue('uWhite')).toBeGreaterThan(1);
      expect(gl.uniformValue('uSince')).toBe(0);

      play(viz, 180);
      expect(gl.uniformValue('uWhite')).toBeLessThan(0.01);
      expect(gl.uniformValue('uSince')).toBe(180);
    });

    it('leave the wake of the other blasts black', (): void => {
      vi.spyOn(Math, 'random').mockReturnValue(0.99);

      thump(createPlaying());

      expect(gl.uniformValue('uForce')).toBeGreaterThan(0);
      expect(gl.uniformValue('uWhite')).toBe(0);
    });

    it('still make the disc jump in between blasts', (): void => {
      const viz: OnixVisualization = createPlaying();
      thump(viz);
      play(viz, 200);
      const before: number = gl.uniformValue('uDisc');

      thump(viz);
      play(viz, 4);

      expect(gl.uniformValue('uDisc')).toBeGreaterThan(before * 1.1);
      expect(gl.uniformValue('uForce')).toBeLessThan(0.01);
    });

    /** Thickness of the cloud at each distance from the ring, as last charted. */
    function thicknesses(): number[] {
      const charts: RecordedCall[] = gl.callsTo('texSubImage2D').filter((call: RecordedCall): boolean => call.args[4] === CLOUD_COLUMNS);
      const chart: Uint8Array = charts[charts.length - 1].args[8] as Uint8Array;
      return Array.from({length: CLOUD_COLUMNS}, (_: unknown, column: number): number => chart[column * STRIDE + 2]);
    }

    it('carry the clouds away, leaving thin cloud that travels outward and never back', (): void => {
      const viz: OnixVisualization = createPlaying();
      play(viz, 60);
      const undisturbed: number = thicknesses()[20];
      thump(viz, FULL_SPECTRUM);
      play(viz, 20);

      let before: number = 0;
      for (let look: number = 0; look < 8; look++) {
        play(viz, 5);
        const now: number[] = thicknesses().slice(0, CLOUD_COLUMNS / 2);
        const thinnest: number = now.indexOf(Math.min(...now));
        expect(now[thinnest]).toBeLessThan(undisturbed * 0.8);
        expect(thinnest).toBeGreaterThan(before);
        before = thinnest;
      }
    });

    it('leave a lull in which the ring gives off no cloud, though its loudness still shows', (): void => {
      analyser.spectrum = FULL_SPECTRUM;
      const viz: OnixVisualization = createPlaying();
      play(viz, 2);
      expect(channel(2)[0]).toBeLessThan(loudness()[0] * 0.3);

      play(viz, 40);
      expect(channel(2)[0]).toBeGreaterThan(loudness()[0] * 0.95);
    });

    it('are still heard when the music is too loud for bytes to tell them apart', (): void => {
      analyser.spectrum = FULL_SPECTRUM;
      const viz: OnixVisualization = createPlaying();
      play(viz, BLAST_GAP);
      vi.spyOn(analyser, 'getFloatFrequencyData').mockImplementation((target: Float32Array): void => { target.fill(-15); });

      play(viz, 1);

      expect(gl.uniformValue('uForce')).toBeCloseTo(1, 6);
    });

    it('nudge the strands outward as they pass', (): void => {
      const viz: OnixVisualization = createPlaying();
      play(viz, 60);
      const before: number[] = radii();
      thump(viz);

      // Just long enough for the front to reach the ring.
      play(viz, 8);

      const outward: number = radii().reduce((sum: number, radius: number, point: number): number => sum + radius - before[point], 0) / POINTS;
      expect(outward).toBeGreaterThan(0.01);
      expect(outward).toBeLessThan(0.06);
    });
  });

  describe('motion', (): void => {
    it.each([30, 120])('turns at the same speed at %d frames a second', (framesPerSecond: number): void => {
      const viz: OnixVisualization = createPlaying();
      viz.draw();

      play(viz, framesPerSecond, 1000 / framesPerSecond);

      expect(gl.uniformValue('uTurn')).toBeCloseTo(61 * 0.0004, 6);
    });
  });

  describe('fade', (): void => {
    it('presents fully transparent before playback has ever started', (): void => {
      const viz: OnixVisualization = create();
      viz.resize(WIDTH, HEIGHT);

      viz.draw();

      expect(gl.uniformValue('uAlpha')).toBe(0);
      expect(viz.isIdle()).toBe(true);
    });

    it('presents fully opaque while playing', (): void => {
      const viz: OnixVisualization = createPlaying();

      viz.draw();

      expect(gl.uniformValue('uAlpha')).toBe(1);
      expect(viz.isIdle()).toBe(false);
    });

    it('fades out in proportion to the time since playback stopped', (): void => {
      const viz: OnixVisualization = createPlaying();
      viz.draw();
      viz.setPlaying(false);
      clock.advance(2000);

      viz.draw();

      expect(gl.uniformValue('uAlpha')).toBeCloseTo(0.6, 10);
    });

    it('becomes idle once the fade-out has completed', (): void => {
      const viz: OnixVisualization = createPlaying();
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
      const viz: OnixVisualization = createPlaying();
      viz.draw();
      gl.clear();

      viz.destroy();

      expect(gl.callsTo('deleteTexture')).toHaveLength(3);
      expect(gl.callsTo('deleteBuffer')).toHaveLength(3);
      expect(gl.callsTo('deleteProgram')).toHaveLength(2);
      expect(gl.callsTo('loseContext')).toHaveLength(1);
    });

    it('renders nothing if drawn after being destroyed', (): void => {
      const viz: OnixVisualization = createPlaying();
      viz.destroy();
      gl.clear();

      viz.draw();

      expect(gl.callsTo('drawArrays')).toEqual([]);
    });

    it('leaves the released context alone if drawn after being destroyed', (): void => {
      const viz: OnixVisualization = createPlaying();
      viz.destroy();
      gl.clear();

      viz.draw();

      expect(gl.calls).toEqual([]);
    });

    it('does not read the analyser if drawn after being destroyed', (): void => {
      const viz: OnixVisualization = createPlaying();
      viz.destroy();

      viz.draw();

      expect(analyser.spectrumReads).toEqual([]);
      expect(analyser.waveformReads).toEqual([]);
    });

    it('does not delete anything twice when destroyed twice', (): void => {
      const viz: OnixVisualization = createPlaying();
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
      const viz: OnixVisualization = createPlaying();

      play(viz, 120);

      expect(gl.invalidCalls()).toEqual([]);
    });

    it('passes only finite numbers to WebGL on a one-pixel canvas', (): void => {
      analyser.spectrum = FULL_SPECTRUM;
      const viz: OnixVisualization = create();
      viz.resize(1, 1);

      viz.draw();

      expect(gl.callsTo('drawArrays')).toHaveLength(1);
      expect(gl.invalidCalls()).toEqual([]);
    });
  });
});
