/**
 * @fileoverview Warp-and-decay feedback engine.
 *
 * An 8-bit indexed surface warped into itself every frame, decayed a little
 * each step, and drawn into by audio-driven generators. A visualization built
 * on it is three choices and nothing else - the warp, the generators, and the
 * palette - which is what makes it worth having as an engine rather than as a
 * visualization.
 *
 * The frame order matters: `pre` generators draw first and are warped in the
 * same frame, the warp runs, then `post` generators draw on top and stay crisp
 * until the next frame.
 *
 * Nothing here changes what it is at random; a given visualization behaves the
 * same way every time it is selected. The exceptions are the pulse and the
 * flashes, which fire off the bass and then only some of the time - a response
 * to the audio rather than a choice about what the visualization is, and it is
 * how Reactor gates its own flash.
 *
 * @module app/components/audio/audio-outlet/visualizations/feedback-engine
 */

import {BoltGenerator} from './feedback/bolt-generator';
import {DotPlaneGenerator} from './feedback/dot-plane-generator';
import {GlowGenerator} from './feedback/glow-generator';
import {KaleidoGenerator} from './feedback/kaleido-generator';
import {FeedbackSurface} from './feedback/feedback-surface';
import {PulseRingGenerator} from './feedback/pulse-ring-generator';
import {PaletteCycle} from './feedback/palette-cycle';
import {ReactorBeat} from './feedback/reactor-beat';
import {StepClock} from './feedback/step-clock';
import type {SurfaceFrame} from './feedback/surface-frame';
import type {SurfaceGenerator} from './feedback/surface-generator';
import type {SurfaceGeneratorConstructor} from './feedback/surface-generator-constructor';
import {SurfaceMesh} from './feedback/surface-mesh';
import {uncappedBass} from './feedback/uncapped-bass';
import {WaveLineGenerator} from './feedback/wave-line-generator';
import {WaveRingGenerator} from './feedback/wave-ring-generator';
import {WhiteFlash} from './feedback/white-flash';
import {Visualization, VisualizationConfig, WebGLVisualization} from './visualization';

// ============================================================================
// Surface
// ============================================================================

/**
 * Height of the internal surface, in pixels.
 *
 * The warps scale off the surface dimensions, so this doubles as the scale a
 * spec's parameters are tuned against.
 */
const SURFACE_HEIGHT: number = 384;

/** Widest the internal surface may get, for very wide aspect ratios. */
const SURFACE_MAX_WIDTH: number = 1024;

/** Entries in a palette. */
const PALETTE_SIZE: number = 256;

/** Bytes per RGBA texel. */
const RGBA_STRIDE: number = 4;

/** Bytes per packed RGB palette entry. */
const RGB_STRIDE: number = 3;

/** Hex characters per `RRGGBB` palette entry. */
const PALETTE_HEX_STRIDE: number = 6;

/** Radix used to read the palette hex strings. */
const HEX_RADIX: number = 16;

/** Milliseconds in a second. */
const MS_PER_SECOND: number = 1000;

/** Largest value of a colour channel. */
const CHANNEL_MAX: number = 255;

/** Value of the present pass's uAlpha, which scales the palette colour: full brightness. */
const PRESENT_ALPHA: number = 1;

/**
 * Multiplier applied to the surface each step.
 *
 * Subtracting a fixed amount - one palette index, as the engine's own frame
 * counter suggests - cannot hold a surface that the generators keep adding to:
 * every pixel a generator touches climbs to full and stays there, and the frame
 * washes out. Decaying by proportion instead means the bright areas shed the
 * most, which is what keeps the trace legible against its own trail.
 *
 * Warp handles a trace of the same energy this way, and this sits between its
 * middle and fast rates.
 */
const SURFACE_DECAY: number = 0.94;

// ============================================================================
// Geometry budget
// ============================================================================

/** Bytes per generator vertex: x, y and intensity as floats. */
const VERTEX_BYTES: number = 12;

/** Where the intensity sits within a generator vertex, in bytes. */
const VALUE_OFFSET: number = 8;

/**
 * Gaussian falloff width of the radial waveform, across the surface height.
 *
 * Tighter than the horizontal trace. The ring is a closed curve read radially,
 * so the falloff piles up all the way round rather than spreading along a line,
 * and matching the trace's width left it soft.
 */
const RING_SIGMA: number = 0.00003;

/** Brightness of the radial waveform where it is thickest. */
const RING_GAIN: number = 0.85;

/** Bars drawn by the spectrum edge generator. */
const SPECTRUM_BARS: number = 128;

/** Samples drawn by the wave edge generator. */
const WAVE_EDGE_SAMPLES: number = 256;

/**
 * Width of the 1D waveform texture the trace generator reads.
 *
 * Coarse on purpose. The texture samples linearly, so the trace is an
 * interpolated curve through this many points rather than a faithful rendering
 * of the buffer, and the shape stays legible instead of dissolving into detail.
 */
const WAVE_TEXTURE_WIDTH: number = 128;

/**
 * Trace deflection at unit amplitude, as a fraction of the surface height.
 *
 * These four are Warp's, so the two read as the same kind of trace.
 */
const TRACE_AMPLITUDE: number = 0.34;

/**
 * Gaussian falloff width of the trace. Smaller is tighter.
 *
 * Warp draws at 0.00025, but it is not the same picture: here the trace is
 * added to the surface every step and the warp carries each copy off before the
 * next lands, so the band thickens against its own trail in a way Warp's does
 * not. Roughly a third of Warp's width lands the drawn trace about where its
 * accumulated one sits.
 */
const TRACE_SIGMA: number = 0.00008;

/** Brightness of the trace where it is thickest. */
const TRACE_GAIN: number = 0.85;

/** Extra trace amplitude contributed by the bass envelope. */
const TRACE_BASS_FLEX: number = 0.6;

// ============================================================================
// Audio
// ============================================================================

/** Number of low bins averaged into the bass envelope. */
const BASS_BIN_COUNT: number = 24;

/** Per-frame smoothing of the bass envelope. */
const BASS_SMOOTHING: number = 0.18;

/** Phase advance per frame, in radians, before the bass contribution. */
const PHASE_BASE_RATE: number = 0.011;

/** Extra phase advance per frame contributed by the bass envelope. */
const PHASE_BASS_RATE: number = 0.05;

/** Two pi. */
const TWO_PI: number = Math.PI * 2;

/** Bass level a hit has to clear before it can fire a pulse. */
const PULSE_BASS_THRESHOLD: number = 0.5;

/** Shortest gap between pulses, in milliseconds. */
const PULSE_COOLDOWN_MS: number = 10000;

/** Chance that a qualifying hit actually fires one. */
const PULSE_PROBABILITY: number = 0.5;

/**
 * Steps a pulse takes to travel from the centre out past the rim.
 *
 * At three frames a step this is about twelve seconds, which is long enough for
 * the dark band to read as something crossing the scene rather than a blink.
 */
const PULSE_STEPS: number = 240;

/** Palette entries above the background that the white flash reaches into. */
const PULSE_BACKGROUND_SPAN: number = 32;

// ============================================================================
// Generator tuning
// ============================================================================

/** Intensity a generator writes at its brightest. */
const GENERATOR_GAIN: number = 0.45;

/** Intensity floor so a silent passage still leaves a trace to warp. */
const GENERATOR_FLOOR: number = 0.12;

/** Height of a spectrum edge bar at full scale, as a fraction of the surface. */
const SPECTRUM_HEIGHT: number = 0.42;

/** Depth of a wave edge deflection, as a fraction of the surface. */
const WAVE_EDGE_DEPTH: number = 0.3;

/** Width of an edge gradient band, as a fraction of the surface. */
const EDGE_BAND: number = 0.08;

/** Rows drawn across an edge gradient band. */
const EDGE_BAND_ROWS: number = 24;

/** Length of the bright head of an edge trace, as a fraction of the perimeter. */
const EDGE_TRACE_HEAD: number = 0.12;

/** Points drawn along an edge trace head. */
const EDGE_TRACE_POINTS: number = 96;

/** Divisor turning an EdgeTrace parameter into a lap rate. */
const EDGE_TRACE_RATE_DIVISOR: number = 400;

/** Radius of a circle waveform at rest when its parameter is degenerate. */
const CIRCLE_FALLBACK_RADIUS: number = 0.45;

/** How far the audio pushes a circle waveform, as a fraction of the surface. */
const CIRCLE_SWING: number = 0.22;

/** Midpoint of the byte range that time-domain samples centre on. */
const SAMPLE_CENTRE: number = 128;

// ============================================================================
// Shaders
// ============================================================================

/** Full-screen triangle pair, shared by the warp and present passes. */
const QUAD_VERTEX_SHADER: string = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

/**
 * The warp pass.
 *
 * `/*BODY*\/` is replaced with one of {@link WARP_BODIES}. A body reads `pos`
 * (the destination pixel), `size`, `centre` and `p1`..`p4`, and writes either
 * `src` directly or `th2` and `r2` for the polar epilogue to resolve. This
 * matches the engine, whose shifts overwhelmingly work by perturbing a polar
 * coordinate taken about the centre of the surface.
 */
const WARP_FRAGMENT_SHADER: string = `
precision highp float;

uniform sampler2D uSurface;
uniform vec2 uSize;
uniform vec4 uParams;
uniform float uDecay;
uniform float uFade;
uniform float uPhase;
uniform float uDiffuse;
uniform float uDiffuseReach;

varying vec2 vUv;

/* Zero outside the surface, so the bounds rule is the same for every tap. */
float tap(vec2 uv) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
  return texture2D(uSurface, uv).r;
}

/* An approximation of a turn, not 2*pi; the warps are written against it. */
const float TURN = 6.28;

/* Guard the engine applies before dividing by a band width. */
const float EPSILON = 1e-4;

void main() {
  vec2 size = uSize;
  vec2 centre = size * 0.5;
  vec2 pos = vUv * size;

  float p1 = uParams.x;
  float p2 = uParams.y;
  float p3 = uParams.z;
  float p4 = uParams.w;

  /* toPolar: the engine measures from the centre outward toward the pixel. */
  vec2 delta = centre - pos;
  float r = length(delta);
  float th = atan(delta.y, delta.x);

  float r2 = r;
  float th2 = th;
  vec2 src = pos;
  bool polar = true;

  /*BODY*/

  /* fromPolar, matching the engine's centre-minus-offset form. */
  if (polar) src = centre - vec2(cos(th2), sin(th2)) * r2;

  vec2 uv = src / size;
  float value = tap(uv);

  /*
   * Smoke. Blending in the four neighbours spreads every mark a little further
   * each step, and because the surface feeds itself the spreading compounds -
   * what is drawn crisp one step is a haze several steps later. Applied here
   * rather than on a layer of its own so the trace still drives the rings on
   * its way out.
   */
  if (uDiffuse > 0.0) {
    /*
     * Eight taps rather than four, and reaching further than a pixel.
     *
     * How much of a neighbour is taken sets how quickly a mark loses its edge;
     * how far away that neighbour is sets how far the mark travels while doing
     * it. Four taps at one pixel could only ever creep, and the cross shape
     * showed once the reach grew, so the diagonals are in at the radius that
     * puts them the same distance out.
     */
    vec2 reach = uDiffuseReach / size;
    vec2 corner = reach * 0.70710678;
    float neighbours = (
      tap(uv + vec2(reach.x, 0.0)) + tap(uv - vec2(reach.x, 0.0)) +
      tap(uv + vec2(0.0, reach.y)) + tap(uv - vec2(0.0, reach.y)) +
      tap(uv + corner) + tap(uv - corner) +
      tap(uv + vec2(corner.x, -corner.y)) + tap(uv - vec2(corner.x, -corner.y))
    ) * 0.125;
    value = mix(value, neighbours, uDiffuse);
  }

  gl_FragColor = vec4(max(0.0, value * uDecay - uFade), 0.0, 0.0, 1.0);
}
`;

/** Present pass: maps the surface's index channel through the palette. */
const PRESENT_FRAGMENT_SHADER: string = `
precision mediump float;

const float BACKGROUND_SPAN = 32.0;

uniform sampler2D uSurface;
uniform sampler2D uPalette;
uniform float uAlpha;
uniform float uPaletteShift;
uniform float uBackground;

#ifdef OVERLAY
uniform sampler2D uOverlay;
#endif

#ifdef FLASH
uniform float uFlash;

/* How far up the palette the figure's shade sits during a flash, from its height to its end. */
#if defined(OVERLAY) && !defined(WHOLE_FIGURE)
const float FLASH_SHADE_DARK = 0.15;
#else
/* Higher where the whole picture is the figure, which would lose its colour. */
const float FLASH_SHADE_DARK = 0.42;
#endif
const float FLASH_SHADE_LIGHT = 0.7;
#endif

varying vec2 vUv;

void main() {
  float index = texture2D(uSurface, vUv).r;
#ifdef OVERLAY
  /* Brightened toward full, so the overlay shows over the surface without flattening it. */
  float overlay = texture2D(uOverlay, vUv).r;
  index = 1.0 - (1.0 - index) * (1.0 - overlay);
#endif
  /*
   * Rotate entries 1..255 and leave 0 pinned as the background.
   *
   * The ramps run dark to light without wrapping round, so rotating them drags
   * a seam through the index range. The surface is brightest where a generator
   * last drew and falls off from there, so the pixels holding the highest
   * indices reach the seam first: it surfaces in the middle and travels
   * outward. The ramps are all one hue, so what travels is darkness, not
   * colour.
   */
  float slot = index * 255.0;
  if (slot >= 1.0) slot = 1.0 + mod(slot - 1.0 + uPaletteShift, 255.0);
  /* Sample the texel centre of a 256-wide palette rather than its edge. */
  float lookup = (slot + 0.5) / 256.0;
  vec3 colour = texture2D(uPalette, vec2(lookup, 0.5)).rgb;

  /*
   * The flash takes the background white, easing out over the entries just
   * above it so the ramp does not step against it.
   */
  float low = 1.0 - clamp(slot / BACKGROUND_SPAN, 0.0, 1.0);
  colour = mix(colour, vec3(1.0), uBackground * low);

#ifdef FLASH
  /* A flash washes everything white but the figure, which it turns dark. */
#if defined(OVERLAY) && !defined(WHOLE_FIGURE)
  float figure = overlay;
#else
  float figure = index;
#endif
  float shadeLookup = mix(FLASH_SHADE_LIGHT, FLASH_SHADE_DARK, uFlash);
  vec3 shade = texture2D(uPalette, vec2(shadeLookup, 0.5)).rgb;
  colour = mix(colour, mix(vec3(1.0), shade, figure), uFlash);
#endif

  gl_FragColor = vec4(colour * uAlpha, 1.0);
}
`;

/**
 * The horizontal trace.
 *
 * A soft band about the waveform rather than a stroke along it - the intensity
 * at a pixel is a Gaussian of its distance from the curve, so the trace is
 * thick and glowing at the centre and tails off. This is how Warp draws its
 * trace, down to the falloff width, and drawing it as a polyline instead is
 * what made the earlier attempt look faceted.
 */
const TRACE_FRAGMENT_SHADER: string = `
precision highp float;

uniform sampler2D uWaveform;
uniform float uAmplitude;
uniform float uCentre;
uniform float uGain;

varying vec2 vUv;

void main() {
  /*
   * Rotationally symmetric about the centre of the frame. The left half holds
   * the whole of the sample data, compressed into it; the right half is that
   * same curve turned through 180 degrees, so a point one side has its opposite
   * number reflected through the middle rather than mirrored across it.
   */
  float x = vUv.x;
  float turn = 1.0;
  if (x > 0.5) {
    x = 1.0 - x;
    turn = -1.0;
  }
  float level = texture2D(uWaveform, vec2(x * 2.0, 0.5)).r;
  float traceY = uCentre + turn * (level - 0.5) * uAmplitude;
  float delta = vUv.y - traceY;
  float intensity = exp(-(delta * delta) / ${TRACE_SIGMA}) * uGain;
  gl_FragColor = vec4(intensity, 0.0, 0.0, 1.0);
}
`;

/**
 * The radial waveform.
 *
 * The polar counterpart of the trace: intensity at a pixel is a Gaussian of how
 * far its radius sits from the ring, with the ring's radius at that pixel's
 * angle read from the waveform. Drawing it as a line loop meant hard, unsmoothed
 * segments - GL lines carry no coverage - and at any useful point count the
 * facets showed. This has no edges to alias.
 *
 * Warp draws its own radial waveform the same way.
 */
const RADIAL_FRAGMENT_SHADER: string = `
precision highp float;

uniform sampler2D uWaveform;
uniform vec2 uSize;
uniform float uBase;
uniform float uSwing;
uniform float uGain;

varying vec2 vUv;

const float TAU = 6.28318530718;

void main() {
  vec2 offset = vUv * uSize - uSize * 0.5;
  float radius = length(offset);
  float angle = atan(offset.y, offset.x);

  /*
   * Rectified, so the ring only ever pushes outward from its resting radius.
   * Taking the sample signed sent half of every cycle inward, which read as a
   * waveform facing into the centre with only the loudest peaks big enough to
   * clear the ring and show on the outside.
   */
  float level = texture2D(uWaveform, vec2(angle / TAU + 0.5, 0.5)).r;
  float target = uBase + abs(level - 0.5) * 2.0 * uSwing;

  /* Normalised against the height so the falloff means the same as the trace's. */
  float delta = (radius - target) / uSize.y;
  float intensity = exp(-(delta * delta) / ${RING_SIGMA}) * uGain;
  gl_FragColor = vec4(intensity, 0.0, 0.0, 1.0);
}
`;

/** Generator pass: draws lines and points straight into the index channel. */
const GENERATOR_VERTEX_SHADER: string = `
attribute vec2 aPosition;
attribute float aValue;
uniform vec2 uSize;
varying float vValue;
void main() {
  vec2 clip = (aPosition / uSize) * 2.0 - 1.0;
  gl_Position = vec4(clip, 0.0, 1.0);
  vValue = aValue;
}
`;

/** Generator pass fragment stage. Blending is additive, as the engine's was. */
const GENERATOR_FRAGMENT_SHADER: string = `
precision mediump float;
varying float vValue;
void main() {
  gl_FragColor = vec4(vValue, 0.0, 0.0, 1.0);
}
`;

// ============================================================================
// Warps
// ============================================================================

/**
 * The body of each warp, keyed by the name a {@link FeedbackSpec} asks for.
 *
 * Parameters `p1`..`p4` are the spec's `warpArgs` for that stage, unchanged.
 */
export const WARP_BODIES: Readonly<Record<string, string>> = {
  /**
   * Fold the radius into bands of width dbl2 and ripple within each band, which
   * is what gives this one its standing concentric rings.
   */
  RippleWarp: `
    float maxR = max(length(size) * 0.5, EPSILON);
    /*
     * p3 flares the band width with the radius. At zero the bands are uniform,
     * as the builder has them; above zero each ring is a fatter tube than the
     * one inside it, so the set extrudes outward toward the corners instead of
     * staying an evenly spaced stack.
     */
    float band = max(abs(p2), EPSILON) * (1.0 + p3 * r / maxR);
    float k = floor(r / band);
    float frac = r - k * band;
    r2 = r - (band - frac) * frac / band;
    th2 = th + p1;
    if (r2 <= 0.0) { polar = false; src = pos; }
  `,

  /**
   * Stack rings that start dbl2 of the height wide and grow with the radius by
   * dbl3, turning by dbl1.
   *
   * The inner half of each ring copies the rim of the ring it rises from, and
   * the outer half is pressed up against its own rim. dbl4 is a small push that
   * never stops, so marks spill over each rim into the next ring down.
   */
  RingStack: `
    /* Half pace, so nothing moves further in a step than it does in RippleWarp. */
    const float PACE = 0.5;
    float maxR = max(length(size) * 0.5, EPSILON);
    float band = max(abs(p2) * size.y, EPSILON) * (1.0 + p3 * r / maxR);
    float within = fract(r / band);
    r2 = r - band * (min(within, 1.0 - within) * PACE + p4);
    th2 = th + p1;
    if (r2 <= 0.0) { polar = false; src = pos; }
  `,

  /** Leave everything where it is, so a figure only glows and fades. */
  Still: `
    polar = false;
  `,

  /**
   * Hold the middle still while the rim turns by dbl1 and is carried outward by
   * dbl2 of the height. The turn grows with the radius and the stretch with its cube.
   */
  Stretch: `
    float t = r / max(size.x * 0.5, EPSILON);
    th2 = th + p1 * t;
    r2 = r - size.y * p2 * t * t * t;
  `,

  /**
   * Split the surface into rings dbl2 of the height wide, turning by dbl1.
   *
   * Each ring swells outward from its inner edge, strongest just outside it and
   * still at its outer edge, so nothing drawn crosses from one ring to the next
   * except by diffusing.
   */
  RingSwell: `
    float band = max(size.y * p2, EPSILON);
    float within = fract(r / band);
    float rise = 1.0 - within;
    r2 = r + band * (max(0.0, within - rise * rise * rise) - within);
    th2 = th + p1;
  `,

  /** Turn by dbl1 and stream outward, faster toward the rim: dbl2 of the width. */
  Zoom: `
    th2 = th + p1;
    r2 = r - size.x * p2 * r / (length(size) * 0.5);
  `,

  /** Shear neighbouring rings against each other: dbl1 waves of dbl2 radians. */
  Twirlocity: `
    th2 = th + p2 * sin(p1 * 3.14159265 * r / (size.y * 0.5));
    r2 = r - size.x * p3 * r / (length(size) * 0.5);
  `,
};

// ============================================================================
// Preset shape
// ============================================================================

/** A generator stage: its class name and the parameters the preset gave it. */
export interface GeneratorStage {
  /** Generator name, without the leading `C`. */
  readonly kind: string;

  /** The stage's `dbl1`..`dbl8`. */
  readonly args: readonly number[];
}

/** One picture fed back into itself: how it moves, fades and softens, and what is drawn into it. */
export interface FeedbackLayer {
  /** Key into {@link WARP_BODIES}. */
  readonly warp: string;

  /** The warp's four parameters. */
  readonly warpArgs: readonly number[];

  /** Generators drawn before the warp. */
  readonly pre: readonly GeneratorStage[];

  /** Generators drawn after the warp. */
  readonly post: readonly GeneratorStage[];

  /**
   * How much of each pixel is taken from its neighbours per step, 0 to 1.
   *
   * The smoke. Because the surface feeds itself, a little spreading per step
   * compounds into a haze over several.
   */
  readonly diffuse: number;

  /**
   * How far the smoke's taps reach, in pixels.
   *
   * The other half of the smoke. The mix sets how fast a mark softens, this sets
   * how far it gets while softening, and because the surface feeds itself both
   * compound over the steps a mark survives.
   */
  readonly diffuseReach: number;

  /** What a pixel is multiplied by each step. */
  readonly decay?: number;

  /**
   * What a pixel loses each step on top of the decay.
   *
   * The surface holds bytes, and a dim one rounds back up to itself when
   * multiplied, so without this the faintest marks never clear.
   */
  readonly fade?: number;

  /**
   * Milliseconds between steps, keeping one speed at any frame rate.
   *
   * Without it the surface steps every third frame.
   */
  readonly stepIntervalMs?: number;
}

/** Everything one visualization in either bank needs in order to run. */
export interface FeedbackSpec extends FeedbackLayer {
  /** Display name. */
  readonly name: string;

  /** Category the visualization is filed under. */
  readonly category: string;

  /** 256 packed RGB triples, one byte per channel. */
  readonly palette: Uint8Array;

  /**
   * Whether a loud bass hit can fire a pulse.
   *
   * A pulse sweeps the palette through one full rotation, which sends a dark
   * band out from the centre, and takes the background white while it runs.
   */
  readonly pulses: boolean;

  /** Height of the surface in pixels, for figures finer than a soft trace. */
  readonly surfaceHeight?: number;

  /**
   * A second picture shown over the first, with a movement of its own.
   *
   * For a figure that has to keep its shape while the rest is pulled about.
   */
  readonly overlay?: FeedbackLayer;

  /**
   * Whether heavy bass does what it does to Reactor.
   *
   * The hue drifts throughout. A hit throws it across the colour wheel, turns
   * round every warp's dbl1, which must be its spin, and may flash white. The
   * flash only shows on a preset with an overlay.
   */
  readonly reactorBeat?: boolean;

  /**
   * Whether some beats flash the frame white, which holds and then fades.
   *
   * The whole picture turns dark against it, overlay and all. Needs a preset that
   * steps at least thirty times a second, so that no beat is missed. Ignored with
   * {@link reactorBeat}, which has its own.
   */
  readonly whiteFlash?: boolean;

  /** Degrees every colour turns round the wheel each second. Ignored with {@link reactorBeat}, which has its own. */
  readonly hueTurn?: number;

  /** Seconds of sound to hear before {@link hueTurn} starts, so that the preset's own colours are seen first. */
  readonly hueHoldSeconds?: number;
}

/** A layer with what it needs to run. */
interface RunningLayer {
  readonly layer: FeedbackLayer;
  readonly surface: FeedbackSurface;
  readonly clock: StepClock;
  readonly program: WebGLProgram;
  readonly uniforms: Readonly<Record<string, WebGLUniformLocation | null>>;
}

/** The generators that draw geometry, by the kind a stage asks for. */
const GEOMETRY_GENERATORS: ReadonlyMap<string, SurfaceGeneratorConstructor> =
  new Map<string, SurfaceGeneratorConstructor>([
    ['DotPlane', DotPlaneGenerator],
    ['Kaleido', KaleidoGenerator],
    ['PulseRing', PulseRingGenerator],
    ['Bolt', BoltGenerator],
    ['WaveLine', WaveLineGenerator],
    ['Glow', GlowGenerator],
    ['WaveRing', WaveRingGenerator],
  ]);

/**
 * Splits a `Name a b c d` generator string into its parts.
 *
 * @param source - One entry of a preset's `pre` or `post` list
 * @returns The generator name and its numeric parameters
 */
export function parseGeneratorStage(source: string): GeneratorStage {
  const parts: string[] = source.trim().split(/\s+/);
  return {
    kind: parts[0],
    args: parts.slice(1).map((value: string): number => Number(value)),
  };
}

/**
 * Splits a whitespace-separated parameter string into numbers.
 *
 * @param source - A preset's `shiftArgs`
 * @returns The parsed parameters
 */
export function parseArgs(source: string): number[] {
  if (!source) return [];
  return source.trim().split(/\s+/).map((value: string): number => Number(value));
}

/**
 * Expands a 1536-character `RRGGBB` palette string into packed RGB bytes.
 *
 * @param hex - 256 entries of six hex characters
 * @returns 768 bytes, three per palette entry
 */
export function parsePalette(hex: string): Uint8Array {
  const bytes: Uint8Array = new Uint8Array(PALETTE_SIZE * RGB_STRIDE);
  for (let i: number = 0; i < PALETTE_SIZE; i++) {
    const at: number = i * PALETTE_HEX_STRIDE;
    bytes[i * RGB_STRIDE] = parseInt(hex.substring(at, at + 2), HEX_RADIX);
    bytes[i * RGB_STRIDE + 1] = parseInt(hex.substring(at + 2, at + 4), HEX_RADIX);
    bytes[i * RGB_STRIDE + 2] = parseInt(hex.substring(at + 4, at + 6), HEX_RADIX);
  }
  return bytes;
}

/**
 * Builds a 256-entry palette by interpolating between `RRGGBB` stops.
 *
 * The way a visualization names a handful of colours and gets a full ramp
 * without carrying 256 entries of its own.
 *
 * @param stops - Two or more hex colours
 * @returns 1536 hex characters, ready for {@link parsePalette}
 */
export function rampPalette(stops: readonly string[]): string {
  const segments: number = stops.length - 1;
  let out: string = '';
  for (let i: number = 0; i < PALETTE_SIZE; i++) {
    const t: number = (i / (PALETTE_SIZE - 1)) * segments;
    const index: number = Math.min(Math.floor(t), segments - 1);
    const f: number = t - index;
    let entry: string = '';
    for (let c: number = 0; c < RGB_STRIDE; c++) {
      const at: number = c * 2;
      const a: number = parseInt(stops[index].substring(at, at + 2), HEX_RADIX);
      const b: number = parseInt(stops[index + 1].substring(at, at + 2), HEX_RADIX);
      entry += Math.round(a + (b - a) * f).toString(HEX_RADIX).padStart(2, '0');
    }
    out += entry.toUpperCase();
  }
  return out;
}

// ============================================================================
// Engine
// ============================================================================

/**
 * The shared warp-and-decay engine.
 *
 * A subclass supplies a {@link FeedbackSpec} and nothing else; a visualization
 * built on this is one instance of this class with different data.
 */
export abstract class FeedbackVisualization extends WebGLVisualization {
  public readonly name: string;
  public readonly category: string;

  /** The preset this instance runs. */
  private readonly spec: FeedbackSpec;

  /** The preset's own layer, then its overlay if it has one. */
  private readonly layers: RunningLayer[] = [];

  /** Compiled programs, one per pass beyond the warps. */
  private presentProgram: WebGLProgram | null = null;
  private generatorProgram: WebGLProgram | null = null;

  /** Full-screen quad shared by the warp and present passes. */
  private quadBuffer: WebGLBuffer | null = null;

  /** Vertex buffer the generators stream into. */
  private generatorBuffer: WebGLBuffer | null = null;

  /** The trace pass, and the 1D waveform texture it reads. */
  private traceProgram: WebGLProgram | null = null;
  private readonly traceUniforms: Record<string, WebGLUniformLocation | null> = {};

  /** The radial waveform pass. */
  private radialProgram: WebGLProgram | null = null;
  private readonly radialUniforms: Record<string, WebGLUniformLocation | null> = {};
  private waveTexture: WebGLTexture | null = null;
  private readonly waveTexels: Uint8Array<ArrayBuffer> =
    new Uint8Array(WAVE_TEXTURE_WIDTH * RGBA_STRIDE) as Uint8Array<ArrayBuffer>;

  /** Set once destroy() runs so a trailing frame cannot touch the released context. */
  private destroyed: boolean = false;

  /** The preset's palette, as a 256 by 1 texture. */
  private paletteTexture: WebGLTexture | null = null;

  /** Colours, spin and flash, for the presets that take them from the beat. */
  private readonly beat: ReactorBeat | null;

  /** The white flash, for the presets that ask for one without the rest. */
  private readonly whiteFlash: WhiteFlash | null;

  /** Colours that turn steadily, for the presets that ask for it. */
  private readonly turningColours: PaletteCycle | null;

  /** Seconds of sound still to be heard before the colours start to turn. */
  private hueHoldLeft: number;

  /** When the colours were last turned, in milliseconds. Null before the first frame. */
  private lastColourTurn: number | null = null;

  /** The palette as the texture holds it. */
  private readonly paletteTexels: Uint8Array = new Uint8Array(PALETTE_SIZE * RGBA_STRIDE);

  /** Cached uniform locations. */
  private readonly presentUniforms: Record<string, WebGLUniformLocation | null> = {};
  private readonly generatorUniforms: Record<string, WebGLUniformLocation | null> = {};

  /** Dimensions of the internal surface. */
  private surfaceWidth: number = 0;
  private surfaceHeight: number = 0;

  /** Time-domain samples. */
  private samples: Uint8Array<ArrayBuffer>;

  /** Frequency bins. */
  private bins: Uint8Array<ArrayBuffer>;

  /** The same in decibels, which the beats are heard in. */
  private decibels: Float32Array<ArrayBuffer>;

  /** Geometry the generators add to, flushed after each one. */
  private readonly mesh: SurfaceMesh = new SurfaceMesh();

  /** The spec's geometry generators, which keep their motion between steps. */
  private readonly geometry: ReadonlyMap<GeneratorStage, SurfaceGenerator>;

  /** Smoothed bass level, 0 to 1. */
  private bass: number = 0;

  /** Progress through a pulse, 0 to 1. Negative when none is running. */
  private pulse: number = -1;

  /** When the last bass hit was considered, for the cooldown. */
  private lastPulseAttempt: number = Number.NEGATIVE_INFINITY;

  /**
   * Accumulated phase, in radians.
   *
   * Generators move off this rather than off wall-clock time, so their motion
   * stays tied to the audio. It is wrapped to keep its precision over a long
   * session.
   */
  private phase: number = 0;

  protected constructor(config: VisualizationConfig, spec: FeedbackSpec) {
    super(config);
    this.spec = spec;
    this.name = spec.name;
    this.category = spec.category;
    this.beat = spec.reactorBeat ? new ReactorBeat(spec.palette) : null;
    this.hueHoldLeft = spec.hueHoldSeconds ?? 0;
    this.whiteFlash = spec.whiteFlash && !this.beat ? new WhiteFlash() : null;
    this.turningColours = spec.hueTurn !== undefined && !this.beat ? new PaletteCycle(spec.palette, spec.hueTurn) : null;
    this.geometry = buildGeometry(layersOf(spec).flatMap((layer: FeedbackLayer): readonly GeneratorStage[] => [...layer.pre, ...layer.post]));
    this.samples = new Uint8Array(this.analyser.fftSize) as Uint8Array<ArrayBuffer>;
    this.bins = new Uint8Array(this.analyser.frequencyBinCount) as Uint8Array<ArrayBuffer>;
    this.decibels = new Float32Array(this.analyser.frequencyBinCount) as Float32Array<ArrayBuffer>;
    this.initGL();
  }

  protected override onFftSizeChanged(): void {
    this.samples = new Uint8Array(this.analyser.fftSize) as Uint8Array<ArrayBuffer>;
    this.bins = new Uint8Array(this.analyser.frequencyBinCount) as Uint8Array<ArrayBuffer>;
    this.decibels = new Float32Array(this.analyser.frequencyBinCount) as Float32Array<ArrayBuffer>;
  }

  // ==========================================================================
  // Setup
  // ==========================================================================

  /** Compiles the three programs and uploads the palette. */
  private initGL(): void {
    const gl: WebGLRenderingContext = this.gl;

    for (const layer of layersOf(this.spec)) this.layers.push(this.createLayer(layer));
    this.presentProgram = this.createProgram(
      QUAD_VERTEX_SHADER,
      `${this.spec.overlay ? '#define OVERLAY\n' : ''}${this.canFlash() ? '#define FLASH\n' : ''}${this.whiteFlash ? '#define WHOLE_FIGURE\n' : ''}${PRESENT_FRAGMENT_SHADER}`
    );
    this.generatorProgram = this.createProgram(
      GENERATOR_VERTEX_SHADER,
      GENERATOR_FRAGMENT_SHADER
    );
    this.traceProgram = this.createProgram(QUAD_VERTEX_SHADER, TRACE_FRAGMENT_SHADER);
    for (const key of ['uWaveform', 'uAmplitude', 'uCentre', 'uGain']) {
      this.traceUniforms[key] = gl.getUniformLocation(this.traceProgram, key);
    }

    this.radialProgram = this.createProgram(QUAD_VERTEX_SHADER, RADIAL_FRAGMENT_SHADER);
    for (const key of ['uWaveform', 'uSize', 'uBase', 'uSwing', 'uGain']) {
      this.radialUniforms[key] = gl.getUniformLocation(this.radialProgram, key);
    }

    this.waveTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.waveTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D, 0, gl.RGBA, WAVE_TEXTURE_WIDTH, 1, 0,
      gl.RGBA, gl.UNSIGNED_BYTE, this.waveTexels
    );

    for (const key of ['uSurface', 'uPalette', 'uAlpha', 'uPaletteShift', 'uBackground', 'uOverlay', 'uFlash']) {
      this.presentUniforms[key] = gl.getUniformLocation(this.presentProgram, key);
    }
    for (const key of ['uSize']) {
      this.generatorUniforms[key] = gl.getUniformLocation(this.generatorProgram, key);
    }

    this.quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    this.generatorBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.generatorBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.mesh.byteLength, gl.DYNAMIC_DRAW);

    this.uploadPalette();
  }

  /**
   * Compiles a layer's warp and gives it a surface, which is sized later.
   *
   * @param layer - The layer to set up
   * @returns The layer, ready to run
   * @throws Error if it names a warp that does not exist
   */
  private createLayer(layer: FeedbackLayer): RunningLayer {
    const body: string = WARP_BODIES[layer.warp];
    if (!body) throw new Error(`Unknown warp: ${layer.warp}`);

    const program: WebGLProgram = this.createProgram(QUAD_VERTEX_SHADER, WARP_FRAGMENT_SHADER.replace('/*BODY*/', body));
    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    for (const key of [
      'uSurface', 'uSize', 'uParams', 'uDecay', 'uFade', 'uPhase', 'uDiffuse', 'uDiffuseReach',
    ]) {
      uniforms[key] = this.gl.getUniformLocation(program, key);
    }
    return {layer, surface: new FeedbackSurface(this.gl), clock: new StepClock(layer.stepIntervalMs), program, uniforms};
  }

  /** Uploads the preset's palette as a 256 by 1 RGBA texture. */
  private uploadPalette(): void {
    const gl: WebGLRenderingContext = this.gl;
    this.packPalette(this.spec.palette);

    this.paletteTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.paletteTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D, 0, gl.RGBA, PALETTE_SIZE, 1, 0,
      gl.RGBA, gl.UNSIGNED_BYTE, this.paletteTexels
    );
  }

  /** Moves the preset's changing colours on, and puts them on the graphics card. */
  private updateColours(): void {
    const palette: Uint8Array | undefined = this.beat?.update(this.bins, performance.now()) ?? this.turnColours();
    if (!palette) return;

    const gl: WebGLRenderingContext = this.gl;
    this.packPalette(palette);
    gl.bindTexture(gl.TEXTURE_2D, this.paletteTexture);
    gl.texSubImage2D(
      gl.TEXTURE_2D, 0, 0, 0, PALETTE_SIZE, 1,
      gl.RGBA, gl.UNSIGNED_BYTE, this.paletteTexels
    );
  }

  /** Turns the colours by the time since they were last turned. */
  private turnColours(): Uint8Array | undefined {
    const now: number = performance.now();
    const seconds: number = (now - (this.lastColourTurn ?? now)) / MS_PER_SECOND;
    this.lastColourTurn = now;
    if (this.hueHoldLeft > 0) {
      if (this.bins.some((level: number): boolean => level > 0)) this.hueHoldLeft -= seconds;
      return undefined;
    }
    return this.turningColours?.update(seconds, false);
  }

  /**
   * Spreads packed RGB colours into the RGBA layout the texture takes.
   *
   * @param palette - 256 packed RGB triples
   */
  private packPalette(palette: Uint8Array): void {
    for (let i: number = 0; i < PALETTE_SIZE; i++) {
      this.paletteTexels[i * RGBA_STRIDE] = palette[i * RGB_STRIDE];
      this.paletteTexels[i * RGBA_STRIDE + 1] = palette[i * RGB_STRIDE + 1];
      this.paletteTexels[i * RGBA_STRIDE + 2] = palette[i * RGB_STRIDE + 2];
      this.paletteTexels[i * RGBA_STRIDE + 3] = CHANNEL_MAX;
    }
  }

  /**
   * Compiles and links a program.
   *
   * @param vertexSource - Vertex shader source
   * @param fragmentSource - Fragment shader source
   * @returns The linked program
   * @throws Error if compilation or linking fails
   */
  private createProgram(vertexSource: string, fragmentSource: string): WebGLProgram {
    const gl: WebGLRenderingContext = this.gl;
    const program: WebGLProgram | null = gl.createProgram();
    if (!program) throw new Error('Failed to create WebGL program');

    const vertex: WebGLShader = this.compileShader(gl.VERTEX_SHADER, vertexSource);
    const fragment: WebGLShader = this.compileShader(gl.FRAGMENT_SHADER, fragmentSource);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log: string | null = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(`Failed to link WebGL program: ${log ?? 'unknown error'}`);
    }
    return program;
  }

  /**
   * Compiles a single shader stage.
   *
   * @param type - gl.VERTEX_SHADER or gl.FRAGMENT_SHADER
   * @param source - Shader source
   * @returns The compiled shader
   * @throws Error if compilation fails
   */
  private compileShader(type: number, source: string): WebGLShader {
    const gl: WebGLRenderingContext = this.gl;
    const shader: WebGLShader | null = gl.createShader(type);
    if (!shader) throw new Error('Failed to create WebGL shader');

    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log: string | null = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`Failed to compile shader: ${log ?? 'unknown error'}`);
    }
    return shader;
  }

  protected override onResize(): void {
    if (this.width <= 0 || this.height <= 0) return;

    const aspect: number = this.width / this.height;
    const height: number = this.spec.surfaceHeight ?? SURFACE_HEIGHT;
    const maxWidth: number = Math.round(SURFACE_MAX_WIDTH * height / SURFACE_HEIGHT);
    const width: number = Math.max(1, Math.min(maxWidth, Math.round(height * aspect)));

    if (width === this.surfaceWidth && height === this.surfaceHeight && this.isReady()) {
      return;
    }

    this.surfaceWidth = width;
    this.surfaceHeight = height;
    for (const {surface} of this.layers) surface.resize(width, height);
  }

  /** Whether the present pass has a flash to show. */
  private canFlash(): boolean {
    return this.whiteFlash !== null || this.spec.overlay !== undefined;
  }

  /** Whether every layer has somewhere to draw. */
  private isReady(): boolean {
    return this.layers.every(({surface}: RunningLayer): boolean => surface.isReady);
  }

  // ==========================================================================
  // Frame
  // ==========================================================================

  public draw(): void {
    if (this.destroyed) return;
    this.updateFade();

    if (this.width <= 0 || this.height <= 0) return;
    if (!this.isReady()) {
      this.onResize();
      if (!this.isReady()) return;
    }
    if (!this.presentProgram || !this.generatorProgram) return;

    this.analyser.getByteTimeDomainData(this.samples);
    this.analyser.getByteFrequencyData(this.bins);
    this.analyser.getFloatFrequencyData(this.decibels);
    this.updateEnvelope();

    // Each surface advances at its own rate, but the canvas is drawn every frame.
    const now: number = performance.now();
    for (const running of this.layers) {
      const due: number = running.clock.due(now);
      for (let step: number = 0; step < due; step++) this.stepLayer(running);
    }
    this.updateColours();
    this.present();
  }

  /**
   * Moves one layer on by a step.
   *
   * @param running - The layer to move on
   */
  private stepLayer(running: RunningLayer): void {
    // The engine's frame order: pre-shift generators are laid down, warped in
    // the same frame, then post-shift generators go on top untouched.
    this.uploadWaveform();
    this.runGenerators(running.layer.pre, running.surface);
    this.runWarp(running);
    this.runGenerators(running.layer.post, running.surface);
    if (running === this.layers[0]) {
      this.updatePulse();
      this.whiteFlash?.hear(uncappedBass(this.decibels), performance.now());
    }
  }

  /** Packs the time-domain samples into the texture the trace pass reads. */
  private uploadWaveform(): void {
    const gl: WebGLRenderingContext = this.gl;
    const length: number = this.samples.length;
    for (let i: number = 0; i < WAVE_TEXTURE_WIDTH; i++) {
      const fraction: number = i / WAVE_TEXTURE_WIDTH;
      const index: number = Math.min(length - 1, Math.floor(fraction * length));
      this.waveTexels[i * RGBA_STRIDE] = length > 0 ? this.samples[index] : SAMPLE_CENTRE;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.waveTexture);
    gl.texSubImage2D(
      gl.TEXTURE_2D, 0, 0, 0, WAVE_TEXTURE_WIDTH, 1,
      gl.RGBA, gl.UNSIGNED_BYTE, this.waveTexels
    );
  }

  /**
   * Draws the horizontal trace across the surface.
   *
   * dbl1 scales the deflection, dbl2 offsets the trace vertically as a fraction
   * of the surface.
   *
   * @param args - The stage's dbl1..dbl4
   */
  private runTrace(args: readonly number[]): void {
    const gl: WebGLRenderingContext = this.gl;
    if (!this.traceProgram) return;

    gl.useProgram(this.traceProgram);
    this.bindQuad(this.traceProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.waveTexture);
    gl.uniform1i(this.traceUniforms['uWaveform'], 0);
    gl.uniform1f(
      this.traceUniforms['uAmplitude'],
      TRACE_AMPLITUDE * (args[0] ?? 1) * (1 + this.bass * TRACE_BASS_FLEX)
    );
    gl.uniform1f(this.traceUniforms['uCentre'], 0.5 + (args[1] ?? 0));
    gl.uniform1f(this.traceUniforms['uGain'], TRACE_GAIN);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // The geometry generators that may follow expect their own program bound.
    gl.useProgram(this.generatorProgram);
  }

  /**
   * Draws the radial waveform as a ring about the centre.
   *
   * dbl3 is the resting radius as a fraction of the shorter half-axis, matching
   * what the presets pass.
   *
   * @param args - The stage's dbl1..dbl4
   */
  private runRadial(args: readonly number[]): void {
    const gl: WebGLRenderingContext = this.gl;
    if (!this.radialProgram) return;

    const unit: number = Math.min(this.surfaceWidth, this.surfaceHeight) * 0.5;
    const fraction: number = args[2] && args[2] > 0 ? args[2] : CIRCLE_FALLBACK_RADIUS;

    gl.useProgram(this.radialProgram);
    this.bindQuad(this.radialProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.waveTexture);
    gl.uniform1i(this.radialUniforms['uWaveform'], 0);
    gl.uniform2f(this.radialUniforms['uSize'], this.surfaceWidth, this.surfaceHeight);
    gl.uniform1f(this.radialUniforms['uBase'], unit * fraction);
    gl.uniform1f(this.radialUniforms['uSwing'], unit * CIRCLE_SWING);
    gl.uniform1f(this.radialUniforms['uGain'], RING_GAIN);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.useProgram(this.generatorProgram);
  }

  /**
   * Advances a running pulse, or considers starting one.
   *
   * A hit has to clear the threshold, the cooldown has to have expired, and
   * then it only fires half the time - so the flash stays an event rather than
   * a rhythm. The cooldown restarts whether or not the roll succeeds, which is
   * how Reactor spaces its own.
   */
  private updatePulse(): void {
    if (!this.spec.pulses) return;

    if (this.pulse >= 0) {
      this.pulse += 1 / PULSE_STEPS;
      if (this.pulse >= 1) this.pulse = -1;
      return;
    }

    const now: number = performance.now();
    if (this.bass < PULSE_BASS_THRESHOLD) return;
    if (now - this.lastPulseAttempt < PULSE_COOLDOWN_MS) return;

    this.lastPulseAttempt = now;
    if (Math.random() < PULSE_PROBABILITY) this.pulse = 0;
  }

  /** Advances the bass envelope and the phase it drives. */
  private updateEnvelope(): void {
    const count: number = Math.min(BASS_BIN_COUNT, this.bins.length);
    if (count > 0) {
      let total: number = 0;
      for (let i: number = 0; i < count; i++) total += this.bins[i];
      const level: number = total / count / CHANNEL_MAX;
      this.bass += (level - this.bass) * BASS_SMOOTHING;
    }
    this.phase = (this.phase + PHASE_BASE_RATE + this.bass * PHASE_BASS_RATE) % TWO_PI;
  }

  /**
   * Runs a layer's warp into its back attachment, then swaps.
   *
   * @param running - The layer to move on
   */
  private runWarp({layer, surface, program, uniforms}: RunningLayer): void {
    const gl: WebGLRenderingContext = this.gl;
    const args: readonly number[] = layer.warpArgs;

    gl.bindFramebuffer(gl.FRAMEBUFFER, surface.backBuffer);
    gl.viewport(0, 0, this.surfaceWidth, this.surfaceHeight);
    gl.disable(gl.BLEND);
    gl.useProgram(program);
    this.bindQuad(program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, surface.texture);
    gl.uniform1i(uniforms['uSurface'], 0);
    gl.uniform2f(uniforms['uSize'], this.surfaceWidth, this.surfaceHeight);
    gl.uniform4f(
      uniforms['uParams'],
      (args[0] ?? 0) * (this.beat?.spin ?? 1), args[1] ?? 0, args[2] ?? 0, args[3] ?? 0
    );
    gl.uniform1f(uniforms['uDecay'], layer.decay ?? SURFACE_DECAY);
    gl.uniform1f(uniforms['uFade'], layer.fade ?? 0);
    gl.uniform1f(uniforms['uDiffuse'], layer.diffuse);
    gl.uniform1f(uniforms['uDiffuseReach'], layer.diffuseReach);
    gl.uniform1f(uniforms['uPhase'], this.phase);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    surface.swap();
  }

  /** Draws the canvas from the current attachment through the palette. */
  private present(): void {
    const gl: WebGLRenderingContext = this.gl;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.disable(gl.BLEND);
    gl.useProgram(this.presentProgram);
    this.bindQuad(this.presentProgram!);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.layers[0].surface.texture);
    gl.uniform1i(this.presentUniforms['uSurface'], 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.paletteTexture);
    gl.uniform1i(this.presentUniforms['uPalette'], 1);
    gl.uniform1f(this.presentUniforms['uAlpha'], PRESENT_ALPHA);
    // Idle sits at zero shift and no flash, so the palette is simply itself.
    gl.uniform1f(
      this.presentUniforms['uPaletteShift'],
      this.pulse >= 0 ? this.pulse * CHANNEL_MAX : 0
    );
    gl.uniform1f(
      this.presentUniforms['uBackground'],
      this.pulse >= 0 ? 1 - this.pulse : 0
    );
    const overlay: RunningLayer | undefined = this.layers[1];
    if (overlay) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, overlay.surface.texture);
      gl.uniform1i(this.presentUniforms['uOverlay'], 2);
    }
    if (this.canFlash()) {
      gl.uniform1f(this.presentUniforms['uFlash'], this.beat?.flash ?? this.whiteFlash?.levelAt(performance.now()) ?? 0);
    }

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.activeTexture(gl.TEXTURE0);
  }

  /**
   * Points a program's `aPosition` attribute at the full-screen quad.
   *
   * @param program - The program about to draw
   */
  private bindQuad(program: WebGLProgram): void {
    const gl: WebGLRenderingContext = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    const location: number = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
  }

  // ==========================================================================
  // Generators
  // ==========================================================================

  /**
   * Draws every generator in a stage list onto a surface.
   *
   * @param stages - A layer's pre- or post-shift generators
   * @param surface - The layer's surface
   */
  private runGenerators(stages: readonly GeneratorStage[], surface: FeedbackSurface): void {
    if (stages.length === 0) return;

    const gl: WebGLRenderingContext = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, surface.frontBuffer);
    gl.viewport(0, 0, this.surfaceWidth, this.surfaceHeight);
    gl.enable(gl.BLEND);
    // The engine wrote generator output straight over the surface additively,
    // letting indices pile up where strokes cross.
    gl.blendFunc(gl.ONE, gl.ONE);

    // An unknown name simply draws nothing.
    for (const stage of stages) {
      const generator: SurfaceGenerator | undefined = this.geometry.get(stage);
      if (generator) this.runGeometry(generator);
      else if (stage.kind === 'Trace') this.runTrace(stage.args);
      else if (stage.kind === 'CircleWaveform') this.runRadial(stage.args);
    }

    gl.disable(gl.BLEND);
  }

  /**
   * Draws one geometry generator into the current attachment.
   *
   * @param generator - The generator to advance and draw
   */
  private runGeometry(generator: SurfaceGenerator): void {
    const gl: WebGLRenderingContext = this.gl;
    const program: WebGLProgram | null = this.generatorProgram;
    if (!program) return;

    const frame: SurfaceFrame = {
      samples: this.samples,
      bins: this.bins,
      decibels: this.decibels,
      width: this.surfaceWidth,
      height: this.surfaceHeight,
    };
    this.mesh.clear();
    generator.draw(this.mesh, frame);
    if (this.mesh.vertexCount === 0) return;

    gl.useProgram(program);
    gl.uniform2f(this.generatorUniforms['uSize'], this.surfaceWidth, this.surfaceHeight);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.generatorBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.mesh.vertices);

    const position: number = gl.getAttribLocation(program, 'aPosition');
    const value: number = gl.getAttribLocation(program, 'aValue');
    gl.enableVertexAttribArray(position);
    gl.enableVertexAttribArray(value);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, VERTEX_BYTES, 0);
    gl.vertexAttribPointer(value, 1, gl.FLOAT, false, VERTEX_BYTES, VALUE_OFFSET);

    // Drawn afresh every step over its own trail, so it brightens toward full
    // rather than adding past it and flattening into one solid shape.
    gl.blendFunc(gl.ONE_MINUS_DST_COLOR, gl.ONE);
    gl.drawArrays(gl.TRIANGLES, 0, this.mesh.vertexCount);
    gl.blendFunc(gl.ONE, gl.ONE);
    // The quad passes read positions alone and may not own this slot.
    gl.disableVertexAttribArray(value);
  }

  public override destroy(): void {
    this.destroyed = true;
    const gl: WebGLRenderingContext = this.gl;
    for (const {surface, program} of this.layers) {
      surface.release();
      gl.deleteProgram(program);
    }
    if (this.paletteTexture) gl.deleteTexture(this.paletteTexture);
    if (this.quadBuffer) gl.deleteBuffer(this.quadBuffer);
    if (this.generatorBuffer) gl.deleteBuffer(this.generatorBuffer);
    if (this.presentProgram) gl.deleteProgram(this.presentProgram);
    if (this.generatorProgram) gl.deleteProgram(this.generatorProgram);
    if (this.traceProgram) gl.deleteProgram(this.traceProgram);
    if (this.radialProgram) gl.deleteProgram(this.radialProgram);
    if (this.waveTexture) gl.deleteTexture(this.waveTexture);
    super.destroy();
  }
}

/**
 * Wraps a spec in a concrete class the visualization factory can instantiate.
 *
 * @param spec - The preset to run
 * @returns A constructor for that preset
 */
export function feedbackVisualization(
  spec: FeedbackSpec
): new (config: VisualizationConfig) => Visualization {
  return class extends FeedbackVisualization {
    public constructor(config: VisualizationConfig) {
      super(config, spec);
    }
  };
}

/**
 * Lists a preset's layers in the order they are drawn.
 *
 * @param spec - The preset
 * @returns Its own layer, then its overlay if it has one
 */
function layersOf(spec: FeedbackSpec): readonly FeedbackLayer[] {
  return spec.overlay ? [spec, spec.overlay] : [spec];
}

/**
 * Builds the geometry generators a preset's stages call for.
 *
 * @param stages - Every stage in the preset
 * @returns The generators, by the stage that asked for each
 */
function buildGeometry(stages: readonly GeneratorStage[]): ReadonlyMap<GeneratorStage, SurfaceGenerator> {
  const built: Map<GeneratorStage, SurfaceGenerator> = new Map<GeneratorStage, SurfaceGenerator>();
  for (const stage of stages) {
    const Constructor: SurfaceGeneratorConstructor | undefined = GEOMETRY_GENERATORS.get(stage.kind);
    if (Constructor) built.set(stage, new Constructor(stage.args));
  }
  return built;
}
