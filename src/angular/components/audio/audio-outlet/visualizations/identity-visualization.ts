/**
 * @fileoverview Identity visualization (Signature / Identity).
 *
 * A white disc sits in the centre, pulsing with the bass. Round it is a gap, then
 * five concentric paths, from low on the inside, through mid-low, mid and mid-high,
 * to high on the outside. The paths are not drawn; they are only where the slices
 * appear.
 *
 * As in Reactor, a pitch that is loud enough raises a slice, and neighbouring loud
 * pitches join into one wider slice. A slice stands taller the louder it is,
 * reaching over the next path out. Each time one is struck, a copy of it flies off
 * outward, turning about the centre, blurring and fading as it goes. The colours
 * come from a ring of the ONIXLabs brand colours. The paths and their colours turn
 * slowly the other way, so a pitch keeps its colour, and now and then a bass hit
 * sweeps them quickly round.
 *
 * Now and then, too, a bass hit sets off a detonation: a circle sweeps out from the
 * centre and shoves the slices in flight ahead of it, as a blast does clouds,
 * leaving clear space behind. It is black, or it shades from black at the centre to
 * white at its edge and fades to black, while the disc turns black and fades back
 * to white.
 *
 * @module app/components/audio/audio-outlet/visualizations/identity-visualization
 */

import {BassPulse} from './feedback/bass-pulse';
import {Detonation} from './feedback/detonation';
import {Canvas2DVisualization, OffscreenCanvasPair, VisualizationConfig} from './visualization';
import {ONIX_COLOR_COUNT, ONIX_COLORS_FLAT, TWO_PI} from './visualization-constants';

/** One path, and the part of the spectrum that raises slices on it. */
interface Ring {
  /** Inner edge, as a fraction of the figure's radius. */
  readonly inner: number;

  /** Lowest and highest frequencies shown, as fractions of the spectrum. */
  readonly low: number;
  readonly high: number;

  /** Level, 0 to 1, at which a pitch raises a slice. Music is loudest in the bass, so each path has its own. */
  readonly threshold: number;

  /** Level, 0 to 1, at which a slice stands at its full height. */
  readonly full: number;
}

/** One slice: a run of loud pitches on a path. */
interface Slice {
  /** Where it starts and ends (radians, clockwise from the right). */
  readonly start: number;
  readonly end: number;

  /** Its height, as a share of full height. */
  readonly reach: number;

  /** Whether any of its pitches has just grown louder, which sends a copy flying. */
  readonly struck: boolean;
}

/** A pulsing white disc inside five unseen paths, on which slices of the sound rise, low to high. */
export class IdentityVisualization extends Canvas2DVisualization {
  /** The figure's radius as a fraction of half the shorter side. */
  private static readonly FIGURE_SCALE: number = 0.94;

  /** The disc's radius in silence, as a fraction of the figure's. */
  private static readonly DISC_RADIUS: number = 0.2;

  /** Share of its own size a full bass pulse adds to the disc. It stops short of the first path. */
  private static readonly DISC_SWELL: number = 0.35;

  /** Gap between the disc and the first path. */
  private static readonly DISC_GAP: number = 0.13;

  /** Height of a slice at its loudest. Over twice the distance between paths, so slices overlap those further out. */
  private static readonly SLICE_HEIGHT: number = 0.23;

  /** Inner edge of the first path, and the distance from each path to the next. */
  private static readonly FIRST_RING: number = IdentityVisualization.DISC_RADIUS + IdentityVisualization.DISC_GAP;
  private static readonly RING_STEP: number = 0.11;

  /**
   * Low, mid-low, mid, mid-high and high, from the inside out. At 44.1 kHz the
   * bands run from about 40 Hz to 160 Hz, 500 Hz, 2 kHz, 6 kHz and 14 kHz.
   */
  private static readonly RINGS: readonly Ring[] = [
    {inner: IdentityVisualization.FIRST_RING, low: 0.0018, high: 0.0073, threshold: 0.82, full: 1},
    {inner: IdentityVisualization.FIRST_RING + IdentityVisualization.RING_STEP, low: 0.0073, high: 0.0227, threshold: 0.76, full: 0.97},
    {inner: IdentityVisualization.FIRST_RING + IdentityVisualization.RING_STEP * 2, low: 0.0227, high: 0.0907, threshold: 0.68, full: 0.92},
    {inner: IdentityVisualization.FIRST_RING + IdentityVisualization.RING_STEP * 3, low: 0.0907, high: 0.272, threshold: 0.58, full: 0.84},
    {inner: IdentityVisualization.FIRST_RING + IdentityVisualization.RING_STEP * 4, low: 0.272, high: 0.63, threshold: 0.48, full: 0.75},
  ];

  // --- Slices ---------------------------------------------------------------

  /** Angular samples across a band, and times the band is repeated round its path. */
  private static readonly SAMPLES: number = 64;
  private static readonly REPEATS: number = 2;

  /** Opacity of the slices sounding now, which lets one that is overlapped show through. */
  private static readonly CURRENT_ALPHA: number = 0.85;

  /** Share of its full height at which a slice only just loud enough stands. */
  private static readonly LEAST_REACH: number = 0.15;

  /** Largest corner radius of a slice (pixels). */
  private static readonly CORNER_RADIUS: number = 16;

  /** Turn of the paths and their colours about the centre, counter-clockwise (radians a second). */
  private static readonly RING_TURN: number = 0.3;

  /** Extra turn, either way, that a bass hit gives the paths (radians), and how quickly they sweep through it (seconds). */
  private static readonly JUMP_TURN: number = 1.3;
  private static readonly JUMP_SECONDS: number = 0.1;

  /** Least time between jumps, and before the first (seconds). */
  private static readonly JUMP_GAP_SECONDS: number = 2;

  // --- Slices in flight -----------------------------------------------------

  /** Rise over a pitch's settled height that counts as being struck, and the seconds it takes to settle. */
  private static readonly STRIKE_RISE: number = 0.08;
  private static readonly SETTLE_SECONDS: number = 0.12;

  /** Opacity a struck slice is laid down with each frame, and of the whole flight when shown. */
  private static readonly LAUNCH_ALPHA: number = 0.5;
  private static readonly FLIGHT_ALPHA: number = 0.8;

  /** Growth in distance from the centre each second, as a power of e, so slices speed up as they go. */
  private static readonly FLIGHT_SPEED: number = 1.2;

  /** Turn of the slices in flight about the centre, clockwise, against the paths (radians a second). */
  private static readonly FLIGHT_TURN: number = 0.35;

  /** Seconds in which a flying slice fades to about a third. */
  private static readonly FADE_SECONDS: number = 0.4;

  /** Blur a slice has gathered after one second, as a fraction of the figure's radius. */
  private static readonly BLUR_PER_SECOND: number = 0.018;

  /** Most pixels the flight may hold; above this it is drawn smaller and scaled up. */
  private static readonly FLIGHT_PIXEL_BUDGET: number = 921_600;

  // --- Slice colour ---------------------------------------------------------

  /** How far each path's colours are turned from those of the path inside it, as a share of a full turn. */
  private static readonly COLOR_SWEEP: number = 0.035;

  // --- Detonation -----------------------------------------------------------

  /** Depth of the cloud the front pushes along, as a fraction of the figure's radius. The push dies away through it. */
  private static readonly CLOUD_DEPTH: number = 0.18;

  /** How many of those depths either side of the front it holds sway over, and the steps each side is moved in. */
  private static readonly CLOUD_REACH: number = 3;
  private static readonly CLOUD_BANDS: number = 16;

  /** Seconds in which slices just behind the front fade to about a third. Next to nothing, which keeps it clear without a hard edge. */
  private static readonly WAKE_FADE_SECONDS: number = 0.08;

  // --- Background colour, matching Reactor ----------------------------------

  private static readonly START_HUE: number = 220;
  private static readonly SATURATION: number = 80;
  private static readonly BACKGROUND_LIGHTNESS: number = 2;
  private static readonly HUE_DEGREES_PER_SECOND: number = 3;

  /** Largest value a frequency bin can hold. */
  private static readonly BIN_MAX: number = 255;

  public readonly name: string = 'Identity';
  public readonly category: string = 'Signature';

  private bins: Uint8Array<ArrayBuffer>;
  private decibels: Float32Array<ArrayBuffer>;
  private hue: number = IdentityVisualization.START_HUE;

  private readonly bassPulse: BassPulse = new BassPulse();
  private readonly detonation: Detonation = new Detonation();

  /** The colours of each path's slices, from the inside out, as gradients about the origin. */
  private readonly ringColors: readonly CanvasGradient[];

  /** The slices in flight, covering the whole canvas, drawn with the origin at the centre. */
  private readonly flight: OffscreenCanvasPair;
  private readonly scratch: OffscreenCanvasPair;

  /** How far the paths have turned (radians, clockwise). */
  private ringAngle: number = 0;

  /** How much of the latest jump is still to be swept through (radians, clockwise), and the time since it began (seconds). */
  private jumpLeft: number = 0;
  private sinceJump: number = 0;

  /** The figure's radius. */
  private radius: number = 0;

  /** Height of each angular sample on the path being drawn, as a share of full height. Zero raises no slice. */
  private readonly reaches: number[] = new Array<number>(IdentityVisualization.SAMPLES).fill(0);

  /** The height each path's pitches have settled at, against which a strike is heard. */
  private readonly settled: readonly number[][] =
    IdentityVisualization.RINGS.map((): number[] => new Array<number>(IdentityVisualization.SAMPLES).fill(0));

  public constructor(config: VisualizationConfig) {
    super(config);
    this.bins = new Uint8Array(this.analyser.frequencyBinCount);
    this.decibels = new Float32Array(this.analyser.frequencyBinCount);
    this.flight = this.createOffscreenCanvas();
    this.scratch = this.createOffscreenCanvas();
    this.ringColors = IdentityVisualization.RINGS.map((_ring: Ring, index: number): CanvasGradient =>
      this.createRingColors(index));
  }

  public override draw(): void {
    const previousFrameTime: number = this.lastFrameTime;
    this.updateFade();
    if (this.width <= 0 || this.height <= 0) return;

    const elapsedSeconds: number = (this.lastFrameTime - previousFrameTime) / 1000;
    this.hue = (this.hue + IdentityVisualization.HUE_DEGREES_PER_SECOND * elapsedSeconds) % 360;
    this.analyser.getByteFrequencyData(this.bins);
    this.analyser.getFloatFrequencyData(this.decibels);
    const pulse: number = this.bassPulse.hear(this.decibels, elapsedSeconds);
    this.turnRings(elapsedSeconds);
    this.detonation.advance(this.bassPulse.isHitting, elapsedSeconds);

    const slices: readonly Slice[][] = IdentityVisualization.RINGS.map((ring: Ring, index: number): Slice[] =>
      this.findSlices(ring, this.settled[index], elapsedSeconds));
    this.moveFlight(elapsedSeconds);
    if (!this.detonation.isClearing) this.launchSlices(slices);

    this.ctx.fillStyle = this.colorAt(IdentityVisualization.BACKGROUND_LIGHTNESS);
    this.ctx.fillRect(0, 0, this.width, this.height);
    this.drawWhiteBlast();
    this.drawFlight();
    this.drawCurrentSlices(slices);
    this.drawDisc(pulse);

    this.applyFadeOverlay();
  }

  protected override onFftSizeChanged(): void {
    this.bins = new Uint8Array(this.analyser.frequencyBinCount);
    this.decibels = new Float32Array(this.analyser.frequencyBinCount);
  }

  protected override onResize(): void {
    this.radius = Math.min(this.width, this.height) / 2 * IdentityVisualization.FIGURE_SCALE;

    const surface: {width: number; height: number} =
      this.getSurfaceSize(this.width, this.height, IdentityVisualization.FLIGHT_PIXEL_BUDGET);
    for (const {canvas} of [this.flight, this.scratch]) {
      canvas.width = surface.width;
      canvas.height = surface.height;
    }
    this.applySurfaceTransform(this.flight.ctx, this.width, this.height);
    this.flight.ctx.translate(this.width / 2, this.height / 2);
  }

  /** Turns the paths steadily, and now and then sweeps them quickly one way or the other when the bass hits. */
  private turnRings(elapsedSeconds: number): void {
    this.sinceJump += elapsedSeconds;
    if (this.bassPulse.isHitting && this.sinceJump >= IdentityVisualization.JUMP_GAP_SECONDS) {
      this.sinceJump = 0;
      this.jumpLeft = Math.random() < 0.5 ? IdentityVisualization.JUMP_TURN : -IdentityVisualization.JUMP_TURN;
    }

    const swept: number = this.jumpLeft * (1 - Math.exp(-elapsedSeconds / IdentityVisualization.JUMP_SECONDS));
    this.jumpLeft -= swept;
    this.ringAngle = (this.ringAngle - IdentityVisualization.RING_TURN * elapsedSeconds + swept) % TWO_PI;
  }

  private drawDisc(pulse: number): void {
    const swell: number = 1 + IdentityVisualization.DISC_SWELL * pulse;
    const shade: number = Math.round((1 - this.detonation.whiteness) * 255);
    this.ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
    this.ctx.beginPath();
    this.ctx.arc(
      this.width / 2, this.height / 2, this.radius * IdentityVisualization.DISC_RADIUS * swell, 0, TWO_PI);
    this.ctx.fill();
  }

  /** How many pixels from the centre a detonation's front is. */
  private frontRadius(front: number): number {
    return front * Math.hypot(this.width, this.height) / 2;
  }

  /** Fills a white blast, from black at the centre to white at the front. */
  private drawWhiteBlast(): void {
    if (this.detonation.whiteness <= 0) return;
    const centerX: number = this.width / 2;
    const centerY: number = this.height / 2;
    const front: number = this.frontRadius(this.detonation.front);
    const shading: CanvasGradient = this.ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, front);
    shading.addColorStop(0, 'rgb(0, 0, 0)');
    shading.addColorStop(1, 'rgb(255, 255, 255)');

    this.ctx.save();
    this.ctx.globalAlpha = this.detonation.whiteness;
    this.ctx.fillStyle = shading;
    this.ctx.beginPath();
    this.ctx.arc(centerX, centerY, front, 0, TWO_PI);
    this.ctx.fill();
    this.ctx.restore();
  }

  private drawFlight(): void {
    this.ctx.save();
    this.ctx.globalCompositeOperation = 'lighter';
    this.ctx.globalAlpha = IdentityVisualization.FLIGHT_ALPHA;
    this.ctx.drawImage(this.flight.canvas, 0, 0, this.width, this.height);
    this.ctx.restore();
  }

  /**
   * Carries every flying slice outward and round, blurring and fading it a little.
   *
   * The flight is redrawn from itself, so small steps add up. Blurs add as the
   * root of their number, so each frame's share goes by the root of its time.
   */
  private moveFlight(elapsedSeconds: number): void {
    const ctx: CanvasRenderingContext2D = this.flight.ctx;
    const scale: number = Math.exp(IdentityVisualization.FLIGHT_SPEED * elapsedSeconds);
    const pixelScale: number = this.flight.canvas.width / this.width;
    const blur: number = IdentityVisualization.BLUR_PER_SECOND * this.radius * pixelScale * Math.sqrt(elapsedSeconds);

    // Blurred on the way out, once, as it may be drawn back in many pieces.
    this.scratch.ctx.filter = `blur(${blur}px)`;
    this.copySurface(this.scratch.ctx, this.flight.canvas);
    this.scratch.ctx.filter = 'none';

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Each piece replaces what is under it, which leaves no seams between them.
    ctx.globalCompositeOperation = 'copy';
    ctx.rotate(IdentityVisualization.FLIGHT_TURN * elapsedSeconds);
    this.redrawFlight(scale, this.fadeOver(elapsedSeconds, IdentityVisualization.FADE_SECONDS));
    if (this.detonation.isSweeping) this.pushFlight(scale, elapsedSeconds);
    ctx.restore();
  }

  /**
   * Shoves the slices in flight ahead of a detonation's front. Those near the front
   * keep its pace, whether that is faster or slower than their own, so the ones
   * ahead ride it as a cloud and the ones that take off behind never cross it.
   */
  private pushFlight(scale: number, elapsedSeconds: number): void {
    const front: number = this.frontRadius(this.detonation.previousFront);
    const push: number = this.frontRadius(this.detonation.front) - front;
    // Kept well over a frame's movement, or a slow frame would throw the near side past the far one.
    const depth: number = Math.max(
      this.radius * IdentityVisualization.CLOUD_DEPTH, push * 2, front * (scale - 1) * 2);
    const bandWidth: number = depth * IdentityVisualization.CLOUD_REACH / IdentityVisualization.CLOUD_BANDS;
    const nearness: (distance: number) => number = (distance: number): number =>
      Math.exp(-Math.abs(distance - front) / depth);
    const moved: (distance: number) => number = (distance: number): number => {
      const own: number = distance * (scale - 1);
      return distance + own + (push - own) * nearness(distance);
    };

    // From the outside in, each disc covering the middle of the one before.
    // The cloud fades over the length of the sweep, so that it lasts the trip.
    for (let band: number = IdentityVisualization.CLOUD_BANDS - 1; band >= -IdentityVisualization.CLOUD_BANDS; band--) {
      const middle: number = front + bandWidth * (band + 0.5);
      if (middle <= 0) return;
      const nearFade: number =
        band >= 0 ? this.detonation.sweepSeconds : IdentityVisualization.WAKE_FADE_SECONDS;
      const fadeSeconds: number =
        IdentityVisualization.FADE_SECONDS + (nearFade - IdentityVisualization.FADE_SECONDS) * nearness(middle);
      this.redrawFlight(
        moved(middle) / middle, this.fadeOver(elapsedSeconds, fadeSeconds), moved(front + bandWidth * (band + 1)));
    }

    // Further in than the front holds sway, slices fly as they always do.
    const inside: number = front - depth * IdentityVisualization.CLOUD_REACH;
    if (inside > 0) {
      this.redrawFlight(scale, this.fadeOver(elapsedSeconds, IdentityVisualization.FADE_SECONDS), moved(inside));
    }
  }

  /** Share of its brightness that something keeps over a time, if it fades to about a third in so many seconds. */
  private fadeOver(elapsedSeconds: number, seconds: number): number {
    return Math.exp(-elapsedSeconds / seconds);
  }

  /** Draws the flight back from its copy, scaled about the centre, everywhere or only within a distance of it. */
  private redrawFlight(scale: number, alpha: number, within?: number): void {
    const ctx: CanvasRenderingContext2D = this.flight.ctx;
    ctx.save();
    if (within !== undefined) {
      ctx.beginPath();
      ctx.arc(0, 0, within, 0, TWO_PI);
      ctx.clip();
    }
    ctx.globalAlpha = alpha;
    ctx.scale(scale, scale);
    ctx.drawImage(this.scratch.canvas, -this.width / 2, -this.height / 2, this.width, this.height);
    ctx.restore();
  }

  /** Lays a copy of every slice that has just been struck into the flight. */
  private launchSlices(slices: readonly Slice[][]): void {
    slices.forEach((ringSlices: Slice[], index: number): void => {
      const struck: Slice[] = ringSlices.filter((slice: Slice): boolean => slice.struck);
      this.drawSlices(this.flight.ctx, struck, index, IdentityVisualization.LAUNCH_ALPHA);
    });
  }

  /** Draws the slices sounding now over those in flight, outermost first so that every tip shows. */
  private drawCurrentSlices(slices: readonly Slice[][]): void {
    this.ctx.save();
    this.ctx.translate(this.width / 2, this.height / 2);
    for (let index: number = slices.length - 1; index >= 0; index--) {
      this.drawSlices(this.ctx, slices[index], index, IdentityVisualization.CURRENT_ALPHA);
    }
    this.ctx.restore();
  }

  /** Draws some of a path's slices about the origin, each growing outward from the path's inner edge. */
  private drawSlices(ctx: CanvasRenderingContext2D, slices: readonly Slice[], ringIndex: number, alpha: number): void {
    const inner: number = this.radius * IdentityVisualization.RINGS[ringIndex].inner;
    const height: number = this.radius * IdentityVisualization.SLICE_HEIGHT;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.rotate(this.ringAngle);
    ctx.fillStyle = this.ringColors[ringIndex];
    ctx.beginPath();
    for (const slice of slices) this.appendSlice(ctx, inner, inner + height * slice.reach, slice.start, slice.end);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Finds a path's slices, one for each run of loud pitches and as tall as the
   * loudest of them. The search starts from a quiet pitch so that none is split.
   */
  private findSlices(ring: Ring, settled: number[], elapsedSeconds: number): Slice[] {
    const samples: number = IdentityVisualization.SAMPLES;
    const total: number = samples * IdentityVisualization.REPEATS;
    const step: number = TWO_PI / total;
    const settling: number = 1 - Math.exp(-elapsedSeconds / IdentityVisualization.SETTLE_SECONDS);

    const struck: boolean[] = [];
    for (let sample: number = 0; sample < samples; sample++) {
      const reach: number = this.reachOf(ring, this.levelAt(ring, sample));
      this.reaches[sample] = reach;
      struck.push(reach > settled[sample] + IdentityVisualization.STRIKE_RISE);
      settled[sample] += (reach - settled[sample]) * settling;
    }

    const quiet: number = this.reaches.indexOf(0);
    if (quiet < 0) {
      // Every pitch is loud: one unbroken ring.
      return [{start: 0, end: TWO_PI, reach: Math.max(...this.reaches), struck: struck.includes(true)}];
    }

    const slices: Slice[] = [];
    let runStart: number = -1;
    let runReach: number = 0;
    let runStruck: boolean = false;
    for (let sample: number = quiet + 1; sample <= quiet + total; sample++) {
      const reach: number = this.reaches[sample % samples];
      if (reach > 0) {
        if (runStart < 0) runStart = sample;
        runReach = Math.max(runReach, reach);
        runStruck ||= struck[sample % samples];
      } else if (runStart >= 0) {
        // Measured from the top of the circle.
        slices.push({
          start: runStart * step - Math.PI / 2,
          end: sample * step - Math.PI / 2,
          reach: runReach,
          struck: runStruck,
        });
        runStart = -1;
        runReach = 0;
        runStruck = false;
      }
    }
    return slices;
  }

  /** How tall a level stands, as a share of full height. */
  private reachOf(ring: Ring, level: number): number {
    if (level < ring.threshold) return 0;
    const loudness: number = Math.min(1, (level - ring.threshold) / (ring.full - ring.threshold));
    return IdentityVisualization.LEAST_REACH + (1 - IdentityVisualization.LEAST_REACH) * loudness;
  }

  /** Appends one slice with rounded corners, no rounder than half its depth or width. */
  private appendSlice(ctx: CanvasRenderingContext2D, inner: number, outer: number, start: number, end: number): void {
    if (end - start >= TWO_PI) {
      ctx.moveTo(outer, 0);
      ctx.arc(0, 0, outer, 0, TWO_PI);
      ctx.moveTo(inner, 0);
      ctx.arc(0, 0, inner, 0, TWO_PI, true);
      return;
    }

    const corner: number = Math.min(
      IdentityVisualization.CORNER_RADIUS, (outer - inner) / 2, (end - start) * inner / 2);
    const outerTurn: number = corner / outer;
    const innerTurn: number = corner / inner;
    const cosStart: number = Math.cos(start);
    const sinStart: number = Math.sin(start);
    const cosEnd: number = Math.cos(end);
    const sinEnd: number = Math.sin(end);

    ctx.moveTo((inner + corner) * cosStart, (inner + corner) * sinStart);
    ctx.lineTo((outer - corner) * cosStart, (outer - corner) * sinStart);
    ctx.quadraticCurveTo(
      outer * cosStart, outer * sinStart,
      outer * Math.cos(start + outerTurn), outer * Math.sin(start + outerTurn));
    ctx.arc(0, 0, outer, start + outerTurn, end - outerTurn);
    ctx.quadraticCurveTo(outer * cosEnd, outer * sinEnd, (outer - corner) * cosEnd, (outer - corner) * sinEnd);
    ctx.lineTo((inner + corner) * cosEnd, (inner + corner) * sinEnd);
    ctx.quadraticCurveTo(
      inner * cosEnd, inner * sinEnd,
      inner * Math.cos(end - innerTurn), inner * Math.sin(end - innerTurn));
    ctx.arc(0, 0, inner, end - innerTurn, start + innerTurn, true);
    ctx.quadraticCurveTo(inner * cosStart, inner * sinStart, (inner + corner) * cosStart, (inner + corner) * sinStart);
    ctx.closePath();
  }

  /** Reads the level, 0 to 1, of the pitch at one angular sample. Pitches are evenly spaced to the ear. */
  private levelAt(ring: Ring, sample: number): number {
    const frequency: number = ring.low * Math.pow(ring.high / ring.low, sample / IdentityVisualization.SAMPLES);
    const bin: number = Math.min(this.bins.length - 1, Math.floor(this.bins.length * frequency));
    return this.bins[bin] / IdentityVisualization.BIN_MAX;
  }

  /** Runs the brand colours once round the circle, clockwise from orange on the right, ending where they began. */
  private createRingColors(ringIndex: number): CanvasGradient {
    const gradient: CanvasGradient =
      this.ctx.createConicGradient(ringIndex * IdentityVisualization.COLOR_SWEEP * TWO_PI, 0, 0);
    for (let stop: number = 0; stop <= ONIX_COLOR_COUNT; stop++) {
      const from: number = (stop % ONIX_COLOR_COUNT) * 3;
      const [r, g, b]: Uint8Array = ONIX_COLORS_FLAT.subarray(from, from + 3);
      gradient.addColorStop(stop / ONIX_COLOR_COUNT, `rgb(${r}, ${g}, ${b})`);
    }
    return gradient;
  }

  /** The current hue at a lightness (percent). */
  private colorAt(lightness: number): string {
    const {r, g, b}: {r: number; g: number; b: number} =
      this.hslToRgb(this.hue, IdentityVisualization.SATURATION, lightness);
    return `rgb(${r}, ${g}, ${b})`;
  }
}
