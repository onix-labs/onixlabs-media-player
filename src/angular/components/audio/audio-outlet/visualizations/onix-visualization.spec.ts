/**
 * @fileoverview Unit tests for the Onix visualization.
 *
 * Tests cover:
 * - GL setup: program, shader source, textures, failure handling
 * - Sound: where each band lands round the ring, and the record kept of it
 * - Slices: where each pitch makes them round the ring, and when they are stamped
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

/** Points round the ring in a stamp of slices, and stamps kept. */
const POINTS: number = 1024;
const STAMPS: number = 64;

/** Tiers of the ring, and rows of the texture given to them in each stamp. */
const TIERS: number = 3;
const TIER_ROWS: number = 8;

/** Steps a stamp lasts, and the steps between two. */
const STAMP_LIFE: number = 96;
const STAMP_WAIT: number = 3;

/** Radius of the disc at full size: the logo's proportion of the ring's outer edge. */
const DISC_RADIUS: number = 0.64 * 0.4286;

/** Least steps between blasts, which is ten seconds, and steps between the beats in these tests. */
const BLAST_GAP: number = 600;
const BEAT_STEPS: number = 30;

/** The latest write to the texture in one of the units: the sound in 0, the chart of the clouds in 2, the slices in 3. */
function lastUpload(gl: FakeWebGL, unit: number = 0): RecordedCall {
  const uploads: RecordedCall[] = [];
  let active: unknown = gl.context.TEXTURE0;
  for (const call of gl.calls) {
    if (call.name === 'activeTexture') active = call.args[0];
    if (call.name === 'texSubImage2D' && active === gl.context.TEXTURE0 + unit) uploads.push(call);
  }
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

  /** One channel of the latest slices, at every point round one tier or, one after another, all of them. */
  function sliced(offset: number, tier?: number): number[] {
    const texels: Uint8Array = lastUpload(gl, 3).args[8] as Uint8Array;
    const all: number[] = Array.from({length: POINTS * TIERS}, (_: unknown, point: number): number => texels[point * STRIDE + offset]);
    return tier === undefined ? all : all.slice(tier * POINTS, (tier + 1) * POINTS);
  }

  /** How far inside a slice each point is, 0 being an edge. */
  const insides: (tier?: number) => number[] = (tier?: number): number[] => sliced(0, tier).map((inside: number): number => inside - 128);

  /** Strength of the slice nearest each point. */
  const strengths: (tier?: number) => number[] = (tier?: number): number[] => sliced(1, tier);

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
      expect(sources[1]).toContain('const float OUTER = 0.6400;');
      for (const source of sources) expect(source).not.toMatch(/undefined|NaN/);
    });

    it('drops its shader references once the program has linked', (): void => {
      create();

      expect(gl.callsTo('deleteShader')).toHaveLength(2);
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

    it('draws everything in one pass, straight to the canvas', (): void => {
      const viz: OnixVisualization = createPlaying();
      gl.clear();

      viz.draw();

      expect(gl.callsTo('drawArrays')).toHaveLength(1);
      expect(gl.callsTo('viewport').map((call: RecordedCall): readonly unknown[] => call.args)).toEqual([[0, 0, WIDTH, HEIGHT]]);
      expect(gl.callsTo('bindFramebuffer')).toEqual([]);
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

    it('puts the bass in three places, evenly spaced', (): void => {
      analyser.spectrum = BASS_HEAVY_SPECTRUM;

      play(createPlaying(), 60);

      expect(loudness()[0]).toBeGreaterThan(100);
      for (const copy of [1, 2]) expect(Math.abs(loudness()[Math.round(PLACES * copy / 3)] - loudness()[0])).toBeLessThan(10);
      // Three quarters of the way up the spectrum.
      expect(loudness()[PLACES / 4]).toBe(0);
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

  describe('slices', (): void => {
    /** A bin of the spectrum in the range of each tier, from the bass up. */
    const NOTES: readonly number[] = [5, 40, 400];

    /** Even sound with notes standing out from it. */
    function notes(bins: readonly number[], height: number = 60): AnalyserFill {
      return (bin: number): number => 120 + (bins.includes(bin) ? height : 0);
    }

    /** Plays even sound for long enough to be used to it, and then strikes some notes. */
    function strike(bins: readonly number[], height?: number): OnixVisualization {
      const viz: OnixVisualization = createPlaying();
      analyser.spectrum = notes([]);
      play(viz, 400);
      analyser.spectrum = notes(bins, height);
      play(viz, STAMP_WAIT);
      return viz;
    }

    /** The strongest point there is in a tier. */
    function strongest(tier: number): {place: number; strength: number; tallness: number} {
      const round: number[] = strengths(tier);
      const lit: number[] = insides(tier).map((inside: number, point: number): number => inside > 0 ? round[point] : 0);
      const place: number = lit.indexOf(Math.max(...lit));
      return {place, strength: lit[place], tallness: sliced(2, tier)[place]};
    }

    /** How many points of a tier are inside a slice. */
    function covered(tier?: number): number {
      return insides(tier).filter((inside: number): boolean => inside > 0).length;
    }

    /** The steps at which slices were stamped, over a number of them. */
    function stampSteps(viz: OnixVisualization, steps: number, beatEvery: number): number[] {
      const stamped: number[] = [];
      for (let step: number = 0; step < steps; step++) {
        analyser.spectrum = step % beatEvery === 0 ? BASS_HEAVY_SPECTRUM : SILENT_SPECTRUM;
        play(viz, 1);
        if (gl.uniformValue('uStampAge') === 0) stamped.push(step);
      }
      return stamped;
    }

    it('are not there in silence', (): void => {
      play(createPlaying(), 60);

      expect(new Set(strengths())).toEqual(new Set([0]));
    });

    it.each([0, 1, 2])('stand on tier %d for a note in its own part of the spectrum, and on no other', (tier: number): void => {
      strike([NOTES[tier]]);

      expect([0, 1, 2].filter((other: number): boolean => covered(other) > 0)).toEqual([tier]);
    });

    it('are wide and short for bass, and narrow and tall for treble', (): void => {
      vi.spyOn(Math, 'random').mockReturnValue(0.5);
      strike(NOTES);

      for (let tier: number = 1; tier < TIERS; tier++) {
        expect(covered(tier)).toBeLessThan(covered(tier - 1) * 0.85);
        expect(strongest(tier).tallness).toBeGreaterThan(strongest(tier - 1).tallness);
      }
    });

    it('are never quite the same twice', (): void => {
      strike(NOTES);
      const first: number[] = insides();
      strike(NOTES);

      expect(insides()).not.toEqual(first);
    });

    it('are stronger and taller for notes that are struck harder', (): void => {
      vi.spyOn(Math, 'random').mockReturnValue(0.5);
      strike([400], 15);
      const soft: {strength: number; tallness: number} = strongest(2);
      strike([400], 60);
      const hard: {strength: number; tallness: number} = strongest(2);

      expect(hard.strength).toBeGreaterThan(soft.strength * 1.5);
      expect(hard.tallness).toBeGreaterThan(soft.tallness * 1.2);
    });

    it('go again under a note that is only held', (): void => {
      const viz: OnixVisualization = strike(NOTES);
      expect(covered()).toBeGreaterThan(0);
      play(viz, 400);

      expect(covered()).toBe(0);
    });

    it('turn at a different pace in every tier', (): void => {
      vi.spyOn(Math, 'random').mockReturnValue(0.5);
      const viz: OnixVisualization = strike(NOTES);
      const places: () => number[] = (): number[] => [0, 1, 2].map((tier: number): number => strongest(tier).place);
      const before: number[] = places();
      analyser.spectrum = notes([]);
      play(viz, 402);
      analyser.spectrum = notes(NOTES);
      play(viz, STAMP_WAIT);

      const after: number[] = places();
      // The pitches are laid round each tier three times, so a third of the way round is the same place again.
      const moves: number[] = after.map((place: number, tier: number): number => Math.round((place - before[tier] + POINTS) % (POINTS / 3)));
      expect(new Set(moves).size).toBe(TIERS);
    });

    it('never change shape once stamped, however the sound changes', (): void => {
      const viz: OnixVisualization = createPlaying();
      analyser.spectrum = notes(NOTES);
      play(viz, 1);
      const stamped: number[] = strengths();
      gl.clear();

      for (let frame: number = 0; frame < STAMP_WAIT - 1; frame++) {
        analyser.spectrum = notes([5 + frame * 10], 20);
        play(viz, 1);
      }

      expect(stamped.some((strength: number): boolean => strength > 0)).toBe(true);
      expect(lastUpload(gl, 3)).toBeUndefined();
    });

    it.each([20, Infinity])('are stamped twenty times a second, evenly, with a beat every %s steps', (beatEvery: number): void => {
      const steps: number[] = stampSteps(createPlaying(), 60, beatEvery);

      expect(steps).toEqual(Array.from({length: 20}, (_: unknown, index: number): number => index * STAMP_WAIT));
    });

    it('always have time to bleed away before their place is needed', (): void => {
      const viz: OnixVisualization = createPlaying();
      const rows: number[] = [];
      for (let stamp: number = 0; stamp <= STAMPS; stamp++) {
        play(viz, STAMP_WAIT);
        const row: number = gl.uniformValue('uStamp');
        expect(lastUpload(gl, 3).args.slice(3, 6)).toEqual([row * TIER_ROWS, POINTS, TIERS]);
        rows.push(row);
      }

      expect(new Set(rows).size).toBe(STAMPS);
      expect(rows[STAMPS]).toBe(rows[0]);
      expect(STAMPS * STAMP_WAIT).toBeGreaterThanOrEqual(STAMP_LIFE);
    });

    it('still go all the way round at the smallest FFT', (): void => {
      const viz: OnixVisualization = createPlaying();
      viz.setFftSize(256);
      analyser.waveform = LOUD_WAVEFORM;

      play(viz, 60);

      expect(analyser.waveformReads[0]).toBe(256);
      expect(analyser.spectrumReads[0]).toBe(128);
      expect(gl.invalidCalls()).toEqual([]);
    });

    it('are not there when the analyser reports no samples', (): void => {
      analyser.fftSize = 0;

      createPlaying().draw();

      expect(new Set(strengths())).toEqual(new Set([0]));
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
      expect(fronts[1]).toBeGreaterThan(0.64);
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
      const chart: Uint8Array = lastUpload(gl, 2).args[8] as Uint8Array;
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

    it('are felt by the ring as they pass, and not before or after', (): void => {
      const viz: OnixVisualization = createPlaying();
      const shocks: number[] = [];
      thump(viz);
      for (let step: number = 0; step < 60; step++) {
        shocks.push(gl.uniformValue('uShock'));
        play(viz, 1);
      }

      const strongest: number = shocks.indexOf(Math.max(...shocks));
      expect(strongest).toBeGreaterThan(4);
      expect(strongest).toBeLessThan(12);
      expect(shocks[strongest]).toBeGreaterThan(0.25);
      expect(shocks[0]).toBeLessThan(0.01);
      expect(shocks[59]).toBeLessThan(0.01);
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

      expect(gl.callsTo('deleteTexture')).toHaveLength(4);
      expect(gl.callsTo('deleteBuffer')).toHaveLength(1);
      expect(gl.callsTo('deleteProgram')).toHaveLength(1);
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
