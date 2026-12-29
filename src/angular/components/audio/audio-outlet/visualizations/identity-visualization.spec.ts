/**
 * @fileoverview Unit tests for the Identity visualization.
 *
 * Canvas 2D and Web Audio are faked; see visualization-test-fakes.group1. The
 * timing of its pulse, colour switches and blasts is tested with the classes that keep it.
 *
 * @module app/components/audio/audio-outlet/visualizations/identity-visualization.spec
 */

import {IdentityVisualization} from './identity-visualization';
import {
  AudioShape,
  CanvasFakes,
  FakeAnalyser,
  flat,
  installCanvasFakes,
  RecordedCall,
  RecordingContext2D,
  SILENT_SPECTRUM,
  spike,
} from './visualization-test-fakes.group1';

const WIDTH: number = 800;
const HEIGHT: number = 600;

/** The figure's radius at that size: half the height, times 0.94. */
const RADIUS: number = 282;

/** Radius of the disc in silence. */
const DISC_RADIUS: number = RADIUS * 0.2;

/** Inner edges of the five paths. */
const RING_RADII: readonly number[] = [0.33, 0.44, 0.55, 0.66, 0.77].map((share: number): number => share * RADIUS);

/** One bin in each band, from low to high. */
const BAND_BINS: readonly number[] = [4, 15, 60, 180, 450];

/** Rolls that pick a clockwise jump and a counter-clockwise one. */
const LOW_ROLL: number = 0.1;
const HIGH_ROLL: number = 0.9;

/** A loud pitch as wide as a real one: the upper paths look at only some of their bins, and can pass over a lone one. */
function pitchAt(bin: number): AudioShape {
  return (index: number): number => (Math.abs(index - bin) <= bin * 0.01 ? 255 : 0);
}

describe('IdentityVisualization', (): void => {
  let fakes: CanvasFakes;
  let analyser: FakeAnalyser;
  let viz: IdentityVisualization;
  let now: number;

  function main(): RecordingContext2D {
    return fakes.contexts[0];
  }

  function flight(): RecordingContext2D {
    return fakes.contexts[1];
  }

  /** Draws one frame of a sound, and keeps only what that frame recorded. */
  function frame(spectrum: AudioShape, elapsedMs: number = 16): void {
    analyser.spectrum = spectrum;
    fakes.forget();
    now += elapsedMs;
    viz.draw();
  }

  /** Radii of the inner edges of the slices drawn on a context. Only those are drawn backward. */
  function innerEdges(context: RecordingContext2D): number[] {
    return context.callsTo('arc')
      .filter((call: RecordedCall): boolean => call.args[5] === true)
      .map((call: RecordedCall): number => Number(call.args[2]));
  }

  /** The disc, which is drawn last. */
  function disc(): RecordedCall | undefined {
    return main().callsTo('arc').at(-1);
  }

  /** How far the paths have turned. */
  function ringAngle(): number {
    return Number(main().callsTo('rotate').at(-1)?.args[0]);
  }

  beforeEach((): void => {
    fakes = installCanvasFakes();
    now = 1000;
    vi.spyOn(performance, 'now').mockImplementation((): number => now);
    vi.spyOn(Math, 'random').mockReturnValue(HIGH_ROLL);
    analyser = new FakeAnalyser();
    viz = new IdentityVisualization({canvas: document.createElement('canvas'), analyser: analyser.asNode()});
    viz.resize(WIDTH, HEIGHT);
    viz.setPlaying(true);
  });

  afterEach((): void => {
    fakes.restore();
    vi.restoreAllMocks();
  });

  it('is listed as Identity under Signature', (): void => {
    expect([viz.name, viz.category]).toEqual(['Identity', 'Signature']);
  });

  describe('disc', (): void => {
    it('is white, centred and at rest in silence', (): void => {
      frame(SILENT_SPECTRUM);

      expect(disc()?.args.slice(0, 2)).toEqual([WIDTH / 2, HEIGHT / 2]);
      expect(Number(disc()?.args[2])).toBeCloseTo(DISC_RADIUS, 6);
      expect(main().callsTo('fill').at(-1)?.state.fillStyle).toBe('rgb(255, 255, 255)');
    });

    it('swells with the bass, but never as far as the first path', (): void => {
      for (let count: number = 0; count < 10; count++) frame(flat(255));

      expect(Number(disc()?.args[2])).toBeGreaterThan(DISC_RADIUS * 1.2);
      expect(Number(disc()?.args[2])).toBeLessThan(RING_RADII[0]);
    });
  });

  describe('slices', (): void => {
    it('are not drawn in silence', (): void => {
      frame(SILENT_SPECTRUM);

      expect(innerEdges(main())).toEqual([]);
    });

    it.each([0, 1, 2, 3, 4])('rise only on path %i for a pitch in its band, twice round it', (ring: number): void => {
      frame(pitchAt(BAND_BINS[ring]));

      const edges: number[] = innerEdges(main());
      expect(edges).toHaveLength(2);
      for (const edge of edges) expect(edge).toBeCloseTo(RING_RADII[ring], 6);
    });

    it('stand taller for a louder pitch', (): void => {
      const heights: number[] = [180, 200, 230].map((level: number): number => {
        frame(spike(BAND_BINS[2], level));
        return Math.max(...main().callsTo('arc').map((call: RecordedCall): number => Number(call.args[2])));
      });

      expect(heights[1]).toBeGreaterThan(heights[0]);
      expect(heights[2]).toBeGreaterThan(heights[1]);
    });

    it('join into whole rings that stay on the canvas when every pitch is loud', (): void => {
      frame(flat(255));

      const radii: number[] = main().callsTo('arc').map((call: RecordedCall): number => Number(call.args[2]));
      expect(innerEdges(main())).toHaveLength(RING_RADII.length);
      expect(Math.max(...radii)).toBeLessThan(HEIGHT / 2);
    });

    it('take the brand colours, from a gradient round the centre', (): void => {
      frame(spike(BAND_BINS[2]));

      const sliceFill: unknown = main().callsTo('fill')[2].state.fillStyle;
      expect(sliceFill).toMatchObject({method: 'createConicGradient'});
    });
  });

  describe('flight', (): void => {
    it('takes a copy of a slice that has just been struck', (): void => {
      frame(spike(BAND_BINS[2]));

      expect(innerEdges(flight())).toHaveLength(2);
    });

    it('takes no more of a slice that only holds', (): void => {
      for (let count: number = 0; count < 60; count++) frame(spike(BAND_BINS[2]));

      expect(innerEdges(flight())).toEqual([]);
      expect(innerEdges(main())).toHaveLength(2);
    });

    it('moves outward, turns clockwise and fades', (): void => {
      frame(SILENT_SPECTRUM);

      const redraw: RecordedCall = flight().callsTo('drawImage')[0];
      expect(Number(flight().callsTo('scale')[0].args[0])).toBeGreaterThan(1);
      expect(Number(flight().callsTo('rotate')[0].args[0])).toBeGreaterThan(0);
      expect(redraw.state.globalAlpha).toBeLessThan(1);
    });

    it('is blurred as it is copied out', (): void => {
      frame(SILENT_SPECTRUM);

      expect(fakes.contexts[2].callsTo('drawImage')[0].state.filter).toMatch(/^blur\(0\.\d+px\)$/);
    });

    it('is held to its pixel budget on a large canvas', (): void => {
      viz.resize(3840, 2160);

      expect([flight().canvas.width, flight().canvas.height]).toEqual([1280, 720]);
    });
  });

  describe('turning', (): void => {
    it('carries the paths slowly counter-clockwise', (): void => {
      frame(SILENT_SPECTRUM, 1000);

      expect(ringAngle()).toBeCloseTo(-0.3, 6);
    });

    it.each([
      {direction: 'clockwise', roll: LOW_ROLL, sign: 1},
      {direction: 'counter-clockwise', roll: HIGH_ROLL, sign: -1},
    ])('jumps $direction on a bass hit', ({roll, sign}): void => {
      vi.spyOn(Math, 'random').mockReturnValue(roll);
      frame(SILENT_SPECTRUM, 2000);
      const before: number = ringAngle();

      frame(flat(255), 0);
      frame(SILENT_SPECTRUM, 1000);

      expect(ringAngle() - before).toBeCloseTo(sign * 1.3 - 0.3, 3);
    });

    it('does not jump within two seconds of the start', (): void => {
      frame(SILENT_SPECTRUM, 1900);
      frame(flat(255), 0);
      frame(SILENT_SPECTRUM, 1000);

      expect(ringAngle()).toBeCloseTo(-0.3 * 2.9, 6);
    });
  });

  describe('colour switch', (): void => {
    /** Colour of the disc. */
    function discColor(): unknown {
      return main().callsTo('fill').at(-1)?.state.fillStyle;
    }

    /** Opacity of the white laid over the background, or zero if there is none. */
    function whiteness(): number {
      return main().callsTo('fillRect')
        .find((call: RecordedCall): boolean => call.state.fillStyle === 'rgb(255, 255, 255)')?.state.globalAlpha ?? 0;
    }

    beforeEach((): void => {
      frame(SILENT_SPECTRUM, 10_000);
      frame(flat(255), 0);
    });

    it('turns the background white and the disc black on a bass hit', (): void => {
      frame(SILENT_SPECTRUM, 120);

      expect(whiteness()).toBe(1);
      expect(discColor()).toBe('rgb(0, 0, 0)');
    });

    it('fades both back over five seconds', (): void => {
      frame(SILENT_SPECTRUM, 120);
      frame(SILENT_SPECTRUM, 4000);
      const almostBack: number = whiteness();
      frame(SILENT_SPECTRUM, 1001);

      expect(almostBack).toBeCloseTo(0.2, 6);
      expect(whiteness()).toBe(0);
      expect(discColor()).toBe('rgb(255, 255, 255)');
    });

    it('lays the slices in flight over the background, so that they show against white', (): void => {
      frame(SILENT_SPECTRUM, 120);

      expect(main().callsTo('drawImage')[0].state.globalCompositeOperation).toBe('source-over');
    });
  });

  describe('detonation', (): void => {
    /** Sets one off, then draws a frame a little way into it. */
    function detonate(): void {
      frame(SILENT_SPECTRUM, 5000);
      frame(flat(255), 0);
      frame(SILENT_SPECTRUM, 100);
    }

    it('moves the flight in pieces only while it sweeps', (): void => {
      detonate();
      const during: number = flight().callsTo('clip').length;
      frame(SILENT_SPECTRUM, 6000);
      frame(SILENT_SPECTRUM);

      expect(during).toBeGreaterThan(1);
      expect(flight().callsTo('clip')).toEqual([]);
    });

    it('shoves the pieces outward in order, so that none lands inside a nearer one', (): void => {
      detonate();
      for (let count: number = 0; count < 60; count++) {
        frame(SILENT_SPECTRUM);
        const edges: number[] = flight().callsTo('arc').map((call: RecordedCall): number => Number(call.args[2]));
        expect(edges).toEqual([...edges].sort((left: number, right: number): number => right - left));
      }
    });

    it('holds back new copies for a moment', (): void => {
      detonate();
      frame(spike(BAND_BINS[2]));
      const soonAfter: number[] = innerEdges(flight());
      frame(SILENT_SPECTRUM, 800);
      frame(spike(BAND_BINS[2]));

      expect(soonAfter).toEqual([]);
      expect(innerEdges(flight())).toHaveLength(2);
    });
  });

  it('reads buffers of the new size after an FFT size change', (): void => {
    viz.setFftSize(512);
    frame(SILENT_SPECTRUM);

    expect(analyser.spectrumReads).toEqual([256]);
  });

  it('draws nothing without a size', (): void => {
    viz.resize(0, 0);
    frame(flat(255));

    expect(main().calls).toEqual([]);
  });

  it.each([
    {width: 1, height: 1},
    {width: WIDTH, height: HEIGHT},
  ])('hands the canvas only finite numbers through a blast at $width by $height', ({width, height}): void => {
    viz.resize(width, height);
    for (const [spectrum, elapsedMs] of [
      [SILENT_SPECTRUM, 10_000], [flat(255), 0], [flat(255), 16], [SILENT_SPECTRUM, 900], [flat(255), 3000],
    ] satisfies [AudioShape, number][]) {
      frame(spectrum, elapsedMs);
      expect(fakes.unusableCalls()).toEqual([]);
      expect(fakes.unusableSets()).toEqual([]);
    }
  });
});
