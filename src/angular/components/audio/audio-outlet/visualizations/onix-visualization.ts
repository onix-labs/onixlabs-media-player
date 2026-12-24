/**
 * @fileoverview Onix - the ONIXLabs orb, played by the music.
 *
 * The logo is a ring in the brand colours round a plain disc, with a clear gap
 * between them. Here the disc is white on black, and everything keeps the logo's
 * proportions, so it is still the logo however hard the music plays it.
 *
 * - The ring is made of fine strands, and each is the waveform wrapped into a
 *   circle, twice round, as Ripple's is. Each shows the sound a moment earlier
 *   than the last, so a change of shape runs through them, and the whole ring
 *   slowly turns.
 * - Sound streams off the outside of the ring and is swept into a swirl. Each
 *   part of the spectrum leaves from its own place, the bass and treble twice
 *   round, so the bass makes two broad arms.
 * - The disc swells with the bass and jumps on every beat. Now and then, a beat
 *   goes off in it like a bomb. The blast runs outward, fast and then slowing. It lights and nudges the strands,
 *   then carries the clouds away with it in a bright shell. They never come back:
 *   the dark it leaves behind travels outward too, and new cloud follows it. Some
 *   blasts are white-hot, and the dark is white at first and cools to black,
 *   while the disc does the opposite, like an eclipse.
 *
 * Technical details:
 * - The strands are traced as ribbons over a full-screen pass that draws the rest.
 *   They add light the way the pass does, so nothing burns out where they cross
 * - The swirl is not a picture fed back into itself, which
 *   would blur and wash out; it is a record of the last few seconds of sound,
 *   and each pixel looks up the moment whose cloud has got that far
 * - The gap between the disc and the ring is kept dark, as that is what makes
 *   the shape recognisable
 *
 * @module app/components/audio/audio-outlet/visualizations/onix-visualization
 */

import {BeatDetector} from './feedback/beat-detector';
import {CloudDrift} from './feedback/cloud-drift';
import {WAVE_JOIN_SHARE, joinedWaveLevel} from './feedback/joined-wave-level';
import {linkProgram} from './feedback/link-program';
import {readBand} from './feedback/read-band';
import {roundedLevel} from './feedback/rounded-level';
import {smoothRing} from './feedback/smooth-ring';
import {uncappedBass} from './feedback/uncapped-bass';
import {StepClock} from './feedback/step-clock';
import {StrandMesh} from './feedback/strand-mesh';
import {WebGLVisualization, VisualizationConfig} from './visualization';
import {ONIX_COLORS_FLAT, ONIX_COLOR_COUNT} from './visualization-constants';

// ============================================================================
// Shape, in half the shorter side of the view
// ============================================================================

/** Outer edge of the ring. */
const RING_OUTER: number = 0.62;

/** The logo's own proportions: the inner edge of its ring and the edge of its disc, against the outer edge. */
const LOGO_INNER: number = 0.714;
const LOGO_DISC: number = 0.4286;

/** Inner edge of the ring, and edge of the disc at full size. */
const RING_INNER: number = RING_OUTER * LOGO_INNER;
const DISC_RADIUS: number = RING_OUTER * LOGO_DISC;

/** Size of the disc in silence, as a share of its full size, and what steady bass and a beat each add. */
const DISC_REST: number = 0.7;
const DISC_BASS: number = 0.14;
const DISC_BEAT: number = 0.16;

/** Strands in the ring, and points round each. */
const STRANDS: number = 9;
const POINTS: number = 720;

/** Half the width of a strand, glow and all. */
const STRAND_GLOW: number = 0.028;

/** How far the waveform bends the strands. Loud peaks are held to half of it, which keeps them off the disc. */
const WAVE_REACH: number = 0.6;

/** Moments between one strand and the next. */
const STRAND_LAG: number = 3;

/** How far the strands wind over and under one another, as a share of the ring's width. Little, so that the waveform is what shows. */
const STRAND_WEAVE: number = 0.4;

/** What each strand differs in: windings round the ring, speed of winding, where in the winding it starts, and height. */
const LEAST_WINDINGS: number = 2;
const WINDING_CHOICES: number = 4;
const LEAST_WIND_SPEED: number = 0.5;
const WIND_SPEED_STEP: number = 0.1;
const WIND_SPEED_CHOICES: number = 5;
const WIND_START: number = 2.4;
const LEAST_HEIGHT: number = 0.75;
const HEIGHT_STEP: number = 0.19;
const HEIGHT_RANGE: number = 0.5;

/** Brightness of a strand in silence, and what loudness and a passing beat each add. */
const STRAND_LIGHT: number = 0.45;
const STRAND_LOUD_LIGHT: number = 0.6;
const STRAND_BEAT_LIGHT: number = 0.9;

/** How far the ring grows at full bass. */
const RING_SWELL: number = 0.02;

/** Width of the light at the front of a blast, how fast it fades on its way, and how far the front nudges the strands. */
const BLAST_WIDTH: number = 0.09;
const BLAST_FADE: number = 1.2;
const BLAST_NUDGE: number = 0.05;

/** Where the clouds leave the ring, a little inside its outer edge, and how unevenly they spread from there. */
const CLOUD_START: number = 0.602;
const CLOUD_BILLOW: number = 0.04;

/** Distance from there that the chart of the clouds covers, columns in it, and the greatest thickness it can show. */
const CLOUD_REACH: number = 2.2;
const CLOUD_COLUMNS: number = 512;
const THICKEST_CLOUD: number = 4;

// ============================================================================
// Motion
// ============================================================================

/** Milliseconds between steps, keeping one speed at any frame rate. */
const STEP_INTERVAL_MS: number = 1000 / 60;

/** Radians the strands wind on each step, and turns the colours make. */
const WIND_RATE: number = 0.007;
const COLOUR_RATE: number = 0.0004;

/** Radians after which the winding starts again. Every strand's motion is a whole multiple of a tenth of it. */
const WIND_LOOP: number = Math.PI * 20;

/** How far a blast runs beyond the disc in the end, and the share of what is left that it covers each step. */
const BLAST_REACH: number = 1.7;
const BLAST_RATE: number = 0.022;

/** How far the clouds drift each step when left alone. */
const CLOUD_PACE: number = 0.0067;

/**
 * How much of the speed of a blast the clouds take up, and how far ahead of the front and behind it they feel it.
 *
 * Well under all of its speed, and felt far ahead, so that the clouds are heaved
 * outward as a body. Any closer to all of it scrapes them up into a thin line.
 */
const BLAST_CARRY: number = 0.55;
const BLAST_AHEAD: number = 0.55;
const BLAST_BEHIND: number = 0.24;

/** Share left after each step of the lull that follows a blast, when the ring gives off no cloud. */
const LULL_KEEP: number = 0.86;

/** Least steps between blasts: ten seconds. Any more often and they stop being an event. */
const BLAST_GAP_STEPS: number = 600;

/** Share of blasts that are white-hot, the light in their wake, and how much of it is left after each step. */
const WHITE_CHANCE: number = 0.35;
const WHITE_LIGHT: number = 4;
const WHITE_KEEP: number = 0.955;

/** How far past black a white-hot blast takes the disc, which holds it there for a moment before it fades back to white. */
const ECLIPSE_HOLD: number = 1.6;

/** Share of a blast's force left after each step, and its least force, as quiet music has beats too. */
const FORCE_KEEP: number = 0.976;
const LEAST_FORCE: number = 0.35;

/** Share of a beat left after each step. */
const BEAT_KEEP: number = 0.95;

/**
 * Share of the way toward the sound that things move each step.
 *
 * Loudness comes up within a few frames, so the music is still plainly seen, and
 * dies away slowly.
 */
const LOUDER_EASE: number = 0.22;
const QUIETER_EASE: number = 0.045;
const DISC_EASE: number = 0.2;

/**
 * Steps the ring takes to glide from one shape to the next.
 *
 * The waveform is a new shape every frame, and following them all makes the ring
 * shake, while averaging them wears the shape away. So the ring takes a real one
 * every so often and glides to it.
 */
const GLIDE_STEPS: number = 9;

/** Share of the way toward the glide moved each step, which rounds off the change of direction between glides. */
const GLIDE_EASE: number = 0.35;

// ============================================================================
// Audio
// ============================================================================

/** Places round the ring where the sound is recorded, and moments kept. Both powers of two, so the texture can wrap. */
const PLACES: number = 256;
const MOMENTS: number = 256;

/** Bands of the spectrum, and how many times they are laid round the ring. */
const BANDS: number = 16;
const REPEATS: number = 2;

/** Bands either side of a place that its loudness is spread over, so that the swirl has no hard edges. */
const SPREAD: number = 1.6;

/** Bands at the bass end of the spectrum that swell the disc. */
const BASS_BANDS: number = 2;

/** Share of the waveform shown, and copies of it round the ring. Both Ripple's. */
const WAVE_PORTION: number = 0.14;
const WAVE_COPIES: number = 2;

/** How much of a copy is blended into each point, and how many points either side are smoothed together after that. Hiss would make such fine lines bristle. */
const WAVE_ROUNDING: number = 0.028;
const WAVE_SMOOTHING: number = 7;

/**
 * How closely the strands keep to a circle, 0 to 1.
 *
 * Bass is a wave far longer than the stretch shown, so on its own it pulls the
 * whole ring out of round. This much of that slow lean is taken away, over this
 * share of a copy either side, and the shape that is left rides on the circle.
 */
const ROUNDNESS: number = 0.7;
const LEAN_SHARE: number = 0.25;

/** Share of the waveform searched for somewhere to start from, and the gap between the samples looked at. */
const START_SEARCH: number = 0.4;
const START_STRIDE: number = 4;

/** Level of the waveform in silence, out of 1. */
const LEVEL_REST: number = 128 / 255;

/** Byte that stands for silence in the record of the waveform, and the largest byte. */
const BYTE_REST: number = 128;
const BYTE_MAX: number = 255;

/** Bytes per RGBA texel, and per colour in the brand palette. */
const RGBA_STRIDE: number = 4;
const RGB_STRIDE: number = 3;

/** Bytes in a float, floats to each corner of a strand, and where the brightness comes among them. */
const FLOAT_BYTES: number = 4;
const CORNER_FLOATS: number = 5;
const CORNER_LIGHT: number = 4;

/** Vertex shader: a full-screen triangle pair. */
const VERTEX_SHADER: string = `
attribute vec2 aPosition;
varying vec2 vPosition;
void main() {
  vPosition = aPosition;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

/** What both fragment shaders start with. */
const FRAGMENT_PRELUDE: string = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform sampler2D uColours;
uniform vec2 uSize;
uniform float uAlpha;

/* The logo's colours, clockwise from orange on the right. */
vec3 brand(float place) {
  vec3 colour = texture2D(uColours, vec2(place + 0.5 / ${ONIX_COLOR_COUNT.toFixed(1)}, 0.5)).rgb;
  /* Deepened, as light added to light turns pale. */
  return pow(colour, vec3(1.7));
}

/* How light looks once it is bright enough to begin to saturate. */
vec3 exposed(vec3 light) {
  return 1.0 - exp(-light * 1.5);
}
`;

/** Places the corners of the strands. */
const STRAND_VERTEX_SHADER: string = `
attribute vec2 aPosition;
attribute vec2 aPlace;
attribute float aLight;
uniform vec2 uSize;
varying vec2 vPlace;
varying float vLight;
void main() {
  vPlace = aPlace;
  vLight = aLight;
  gl_Position = vec4(aPosition * min(uSize.x, uSize.y) / uSize, 0.0, 1.0);
}
`;

/** Draws the strands: a fine bright line in a soft glow. */
const STRAND_FRAGMENT_SHADER: string = `${FRAGMENT_PRELUDE}
varying vec2 vPlace;
varying float vLight;

void main() {
  float pixel = 2.0 / min(uSize.x, uSize.y);
  float gap = abs(vPlace.y) * ${STRAND_GLOW.toFixed(4)};
  float strand = pixel * 0.9 / (gap + pixel * 0.7) * smoothstep(1.0, 0.0, abs(vPlace.y));
  /* No alpha, as the view beneath already has it. */
  gl_FragColor = vec4(exposed((brand(vPlace.x) * 1.1 + 0.12) * strand * vLight) * uAlpha, 0.0);
}
`;

/** Draws everything but the strands. */
const FRAGMENT_SHADER: string = `${FRAGMENT_PRELUDE}
varying vec2 vPosition;

/* The recorded sound: round the ring across, back in time upward. Red is loudness, green the waveform. */
uniform sampler2D uSound;
uniform float uNow;
uniform float uTurn;
uniform float uDisc;
uniform float uBass;
/* Which moment's cloud is at each distance from the ring, and how thick it is there. */
uniform sampler2D uClouds;
/* How far out the front of the last blast is, and the force left in it. */
uniform float uFront;
uniform float uForce;
/* Moments since it went off, and the white heat left in its wake. */
uniform float uSince;
uniform float uWhite;

const float TAU = 6.2831853;
const float OUTER = ${RING_OUTER.toFixed(4)};
const float INNER = ${RING_INNER.toFixed(4)};
const float COLUMNS = ${CLOUD_COLUMNS.toFixed(1)};

/* Loudness, waveform and cloud given off at a place, so many moments ago. */
vec3 soundAt(float place, float ago) {
  vec4 texel = texture2D(uSound, vec2(place, uNow - ago / ${MOMENTS.toFixed(1)}));
  return vec3(texel.r, (texel.g - 0.50196) * 2.0, texel.b);
}

/* Moment and thickness in one column of the chart. */
vec2 cloudIn(float column) {
  vec4 texel = texture2D(uClouds, vec2((column + 0.5) / COLUMNS, 0.5));
  return vec2(texel.r * 255.0 + texel.g * 255.0 / 256.0, texel.b * ${THICKEST_CLOUD.toFixed(1)});
}

/* The same at a distance. The moment is split over two bytes, so the texture cannot do the blending. */
vec2 cloudAt(float beyond) {
  float column = clamp(beyond / ${CLOUD_REACH.toFixed(4)}, 0.0, 1.0) * (COLUMNS - 1.0);
  float before = floor(column);
  return mix(cloudIn(before), cloudIn(min(before + 1.0, COLUMNS - 1.0)), column - before);
}

void main() {
  float pixel = 2.0 / min(uSize.x, uSize.y);
  vec2 p = vPosition * uSize / min(uSize.x, uSize.y);
  float away = length(p);
  float angle = atan(-p.y, p.x);
  float place = angle / TAU;

  vec3 sound = soundAt(place, 0.5);
  float middle = (OUTER + INNER) * 0.5 + uBass * ${RING_SWELL.toFixed(4)};
  float halfWidth = (OUTER - INNER) * 0.5;
  float across = (away - middle) / halfWidth;

  vec3 tint = brand(place - uTurn);
  vec3 light = vec3(0.0);

  /* Clouds and blasts billow, so that they are never plain circles. The unevenness
     turns with the colours and grows with distance, so it never draws them back in. */
  float round = (place - uTurn) * TAU;
  float billow = sin(round * 2.0 + 1.0) + 0.6 * sin(round * 3.0 + 4.0) + 0.25 * sin(round * 5.0);
  float beyond = (away - ${CLOUD_START.toFixed(4)}) * (1.0 + ${CLOUD_BILLOW.toFixed(4)} * billow);

  /* The light a blast sends out. */
  float glare = (${CLOUD_START.toFixed(4)} + beyond - uFront) / ${BLAST_WIDTH.toFixed(4)};
  float pulse = exp(-glare * glare - uFront * ${BLAST_FADE.toFixed(4)}) * min(uForce * 1.5, 1.0);

  /* A faint body, truly round, that gives the ring its solid shape. */
  float body = smoothstep(1.25, 0.75, abs(across));
  light += tint * body * (0.1 + 0.2 * sound.x + pulse * 0.6);

  /* The sound streaming off the ring, swept round as it goes. */
  if (beyond > 0.0) {
    vec2 cloud = cloudAt(beyond);
    float ago = cloud.x;
    float swept = place - beyond * 0.27;
    vec3 then = soundAt(swept, ago + 0.5);
    float grain = 0.65 + 0.9 * then.y + 5.0 * then.y * then.y;
    float stream = then.z * then.z * grain * exp(-ago * 0.006 - beyond * 0.5) * smoothstep(0.0, 0.09, beyond);
    stream *= smoothstep(${(MOMENTS - 4).toFixed(1)}, ${(MOMENTS * 0.6).toFixed(1)}, ago);
    light += brand(swept - uTurn) * stream * 2.6 * sqrt(cloud.y);

    /* The wake of a white-hot blast, which reaches as far as the cloud given off when it went off.
       It fills the wake to begin with and then draws up behind the front, as a flat white would fade through a dull grey. */
    float trail = pow(clamp(ago / max(uSince, 1.0), 0.0, 1.0), uSince * 0.09);
    light += vec3(uWhite) * trail * smoothstep(uSince + 5.0, uSince, ago) * smoothstep(0.0, 0.12, beyond);
  }

  light += tint * pulse * 0.22 * step(uDisc, away);

  /* The disc, with a little of its light spilling into the gap. A white-hot blast
     turns it black, and more light spills round it then, or it would be lost against the gap. */
  float eclipse = min(1.0, uWhite * ${(ECLIPSE_HOLD / WHITE_LIGHT).toFixed(4)});
  float disc = smoothstep(pixel, -pixel, away - uDisc);
  light += vec3(1.0) * exp(-max(away - uDisc, 0.0) * 22.0) * (0.22 * (0.4 + uBass) + 0.9 * eclipse);
  light = mix(exposed(light), vec3(1.0 - eclipse), disc);

  gl_FragColor = vec4(light, 1.0) * uAlpha;
}
`;

/** The uniforms each shader takes. */
const UNIFORMS: readonly string[] =
  ['uSound', 'uColours', 'uSize', 'uNow', 'uTurn', 'uDisc', 'uBass', 'uFront', 'uForce', 'uSince', 'uWhite', 'uClouds', 'uAlpha'];
const STRAND_UNIFORMS: readonly string[] = ['uColours', 'uSize', 'uAlpha'];

/** Onix - the ONIXLabs orb, played by the music. */
export class OnixVisualization extends WebGLVisualization {
  public readonly name: string = 'Onix';
  public readonly category: string = 'Signature';

  /** Time-domain samples, which bend the ring. */
  private dataArray: Uint8Array<ArrayBuffer>;

  /** Frequency bins, which stream off the ring and swell the disc. */
  private freqArray: Uint8Array<ArrayBuffer>;

  /** The same in decibels, which the beats are heard in. */
  private decibels: Float32Array<ArrayBuffer>;

  /** Loudness of each band now, 0 to 1, bass first. */
  private readonly levels: number[] = new Array<number>(BANDS).fill(0);

  /** Loudness at each place, as shown. */
  private readonly loudness: Float32Array = new Float32Array(PLACES);

  /** The latest shape of the ring, -1 to 1 at each point, and the shapes the strands behind it show, newest first. */
  private readonly wave: Float32Array = new Float32Array(POINTS);
  private readonly shapes: Float32Array[] =
    Array.from({length: STRAND_LAG * (STRANDS - 1) + 1}, (): Float32Array => new Float32Array(POINTS));

  /** The shapes the ring is gliding from and to, and the steps taken between them. */
  private readonly glideFrom: Float32Array = new Float32Array(POINTS);
  private readonly glideTo: Float32Array = new Float32Array(POINTS);
  private glided: number = GLIDE_STEPS;

  /** The strands, and the distances and brightnesses of the one being laid out. */
  private readonly mesh: StrandMesh = new StrandMesh(STRANDS, POINTS, STRAND_GLOW);
  private readonly radii: Float32Array = new Float32Array(POINTS);
  private readonly lights: Float32Array = new Float32Array(POINTS);

  /** One moment of sound, ready for the texture. */
  private readonly moment: Uint8Array<ArrayBuffer>;

  private program: WebGLProgram | null = null;
  private quadBuffer: WebGLBuffer | null = null;
  private soundTexture: WebGLTexture | null = null;
  private colourTexture: WebGLTexture | null = null;
  private cloudTexture: WebGLTexture | null = null;
  private readonly uniforms: Record<string, WebGLUniformLocation | null> = {};
  private strandProgram: WebGLProgram | null = null;
  private strandBuffer: WebGLBuffer | null = null;
  private strandIndices: WebGLBuffer | null = null;
  private readonly strandUniforms: Record<string, WebGLUniformLocation | null> = {};

  /** Set once destroy() runs so a trailing frame cannot touch the released context. */
  private destroyed: boolean = false;

  /** Decides how many steps to take each frame. */
  private readonly clock: StepClock = new StepClock(STEP_INTERVAL_MS);

  /** Row of the texture that holds the latest moment. */
  private row: number = 0;

  /** How far the strands have wound, and the colours have turned. */
  private wind: number = 0;
  private turn: number = 0;

  /** How far the bass has swollen the disc, 0 to 1. */
  private bass: number = 0;

  /** How much of the last beat is left in the disc, 0 to 1. */
  private kick: number = 0;

  /** Size of the disc, as a share of its full size. */
  private disc: number = DISC_REST;

  /** How far out the front of the last blast is, the force left in it, and the steps since it went off. */
  private front: number = DISC_RADIUS;
  private force: number = 0;
  private sinceBlast: number = BLAST_GAP_STEPS;

  /** White heat left in the wake of the last blast. */
  private white: number = 0;

  /** How much of the lull after the last blast is left, 1 being no cloud at all. */
  private lull: number = 0;

  /** The clouds, and the chart of where they are. */
  private readonly clouds: CloudDrift = new CloudDrift(MOMENTS, CLOUD_PACE);
  private readonly cloudChart: Uint8Array<ArrayBuffer>;

  /** Hears the beats. */
  private readonly beat: BeatDetector = new BeatDetector();

  public constructor(config: VisualizationConfig) {
    super(config);
    this.dataArray = new Uint8Array(this.analyser.fftSize) as Uint8Array<ArrayBuffer>;
    this.freqArray = new Uint8Array(this.analyser.frequencyBinCount) as Uint8Array<ArrayBuffer>;
    this.decibels = new Float32Array(this.analyser.frequencyBinCount) as Float32Array<ArrayBuffer>;
    this.moment = new Uint8Array(PLACES * RGBA_STRIDE) as Uint8Array<ArrayBuffer>;
    this.cloudChart = new Uint8Array(CLOUD_COLUMNS * RGBA_STRIDE) as Uint8Array<ArrayBuffer>;
    this.initGL();
  }

  protected override onFftSizeChanged(): void {
    this.dataArray = new Uint8Array(this.analyser.fftSize) as Uint8Array<ArrayBuffer>;
    this.freqArray = new Uint8Array(this.analyser.frequencyBinCount) as Uint8Array<ArrayBuffer>;
    this.decibels = new Float32Array(this.analyser.frequencyBinCount) as Float32Array<ArrayBuffer>;
  }

  /** Builds the programs, the shapes they draw, and the textures that hold the sound and the colours. */
  private initGL(): void {
    const gl: WebGLRenderingContext = this.gl;

    this.program = linkProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
    for (const key of UNIFORMS) this.uniforms[key] = gl.getUniformLocation(this.program, key);

    this.quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

    this.strandProgram = linkProgram(gl, STRAND_VERTEX_SHADER, STRAND_FRAGMENT_SHADER);
    for (const key of STRAND_UNIFORMS) this.strandUniforms[key] = gl.getUniformLocation(this.strandProgram, key);

    this.strandBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.strandBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.mesh.vertices, gl.DYNAMIC_DRAW);
    this.strandIndices = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.strandIndices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.mesh.indices, gl.STATIC_DRAW);

    const silence: Uint8Array = new Uint8Array(PLACES * MOMENTS * RGBA_STRIDE);
    for (let texel: number = 0; texel < silence.length; texel += RGBA_STRIDE) silence[texel + 1] = BYTE_REST;
    this.soundTexture = this.createWrappingTexture(PLACES, MOMENTS, silence);

    const colours: Uint8Array = new Uint8Array(ONIX_COLOR_COUNT * RGBA_STRIDE);
    for (let colour: number = 0; colour < ONIX_COLOR_COUNT; colour++) {
      const from: number = colour * RGB_STRIDE;
      colours.set(ONIX_COLORS_FLAT.subarray(from, from + RGB_STRIDE), colour * RGBA_STRIDE);
    }
    this.colourTexture = this.createWrappingTexture(ONIX_COLOR_COUNT, 1, colours);

    this.cloudTexture = this.createWrappingTexture(CLOUD_COLUMNS, 1, this.cloudChart);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }

  /**
   * Creates a smoothed texture that joins up with itself at the edges.
   *
   * @param width - Width, a power of two
   * @param height - Height, a power of two
   * @param texels - What it starts with
   * @returns The texture
   */
  private createWrappingTexture(width: number, height: number, texels: Uint8Array): WebGLTexture | null {
    const gl: WebGLRenderingContext = this.gl;
    const texture: WebGLTexture | null = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, texels);
    return texture;
  }

  public draw(): void {
    if (this.destroyed) return;
    this.updateFade();
    if (this.width <= 0 || this.height <= 0) return;

    this.analyser.getByteTimeDomainData(this.dataArray);
    this.analyser.getByteFrequencyData(this.freqArray);
    this.analyser.getFloatFrequencyData(this.decibels);
    for (let band: number = 0; band < BANDS; band++) this.levels[band] = readBand(this.freqArray, band, BANDS);

    const due: number = this.clock.due(performance.now());
    for (let step: number = 0; step < due; step++) {
      this.glideWave();
      this.easeMoment();
      this.updateMotion();
    }

    this.layStrands();
    this.render();
    this.renderStrands();
  }

  /** Moves the ring on toward its next shape, taking a new one from the sound when it gets there. */
  private glideWave(): void {
    if (this.glided >= GLIDE_STEPS) {
      this.glided = 0;
      this.glideFrom.set(this.glideTo);
      this.takeShape();
    }

    this.glided++;
    const share: number = this.glided / GLIDE_STEPS;
    for (let point: number = 0; point < POINTS; point++) {
      const between: number = this.glideFrom[point] + (this.glideTo[point] - this.glideFrom[point]) * share;
      this.wave[point] += (between - this.wave[point]) * GLIDE_EASE;
    }

    // The oldest is written over, which saves making a new one every step.
    const newest: Float32Array = this.shapes.pop() ?? new Float32Array(POINTS);
    newest.set(this.wave);
    this.shapes.unshift(newest);
  }

  /** Reads the next shape for the ring from the sound. */
  private takeShape(): void {
    const samples: Uint8Array = this.dataArray;
    if (samples.length === 0) {
      this.glideTo.fill(0);
      return;
    }

    const span: number = (samples.length - 1) * WAVE_PORTION;
    const start: number = this.findStart(span);
    const perCopy: number = POINTS / WAVE_COPIES;
    const read: number[] = Array.from({length: perCopy}, (_: unknown, point: number): number =>
      (joinedWaveLevel(samples, start, span, span * WAVE_ROUNDING, point / perCopy) - LEVEL_REST) * 2);

    // The points also fall unevenly among the samples, which this evens out.
    const copy: number[] = smoothRing(read, WAVE_SMOOTHING);

    const near: number = Math.round(perCopy * LEAN_SHARE);
    for (let point: number = 0; point < POINTS; point++) {
      let lean: number = 0;
      for (let offset: number = -near; offset <= near; offset++) lean += copy[(point + offset + perCopy) % perCopy];
      this.glideTo[point] = copy[point % perCopy] - lean / (near * 2 + 1) * ROUNDNESS;
    }
  }

  /** Eases the loudness at every place toward the sound, and packs the moment for the texture. */
  private easeMoment(): void {
    for (let place: number = 0; place < PLACES; place++) {
      const level: number = this.levelAt(place / PLACES);
      const ease: number = level > this.loudness[place] ? LOUDER_EASE : QUIETER_EASE;
      this.loudness[place] += (level - this.loudness[place]) * ease;
    }

    for (let place: number = 0; place < PLACES; place++) {
      const texel: number = place * RGBA_STRIDE;
      // Turned with the ring, so that the grain of the swirl lines up with the strands it comes from.
      const point: number = Math.floor((place / PLACES - this.turn + 1) * POINTS) % POINTS;
      const height: number = BYTE_REST + this.wave[point] * BYTE_REST;
      this.moment[texel] = Math.round(this.loudness[place] * BYTE_MAX);
      this.moment[texel + 1] = Math.min(BYTE_MAX, Math.max(0, Math.round(height)));
      this.moment[texel + 2] = Math.round(this.loudness[place] * (1 - this.lull) * BYTE_MAX);
    }
  }

  /**
   * Finds where to start the waveform from: where it comes back up through rest after its lowest point.
   *
   * Starting from the same part of the wave each time holds a steady note still.
   * Otherwise it would slide round the ring by a different amount every frame.
   * The lowest point itself would put a dent where the ends of the wave are joined.
   *
   * @param span - Samples in the stretch to be shown
   * @returns Which sample
   */
  private findStart(span: number): number {
    const reach: number = span * WAVE_ROUNDING;
    // Far enough in that there are samples before it to join the ends up with.
    const first: number = Math.ceil(span * WAVE_JOIN_SHARE);
    const end: number = first + this.dataArray.length * START_SEARCH;
    let start: number = first;
    let lowest: number = Infinity;
    for (let sample: number = first; sample < end; sample += START_STRIDE) {
      const level: number = roundedLevel(this.dataArray, sample, reach);
      if (level < lowest) {
        lowest = level;
        start = sample;
      }
    }
    while (start < end && roundedLevel(this.dataArray, start, reach) < LEVEL_REST) start++;
    return start;
  }

  /**
   * Reads the loudness at a place, shared between the bands around it.
   *
   * @param share - Share of the way round the ring
   * @returns Loudness, 0 to 1
   */
  private levelAt(share: number): number {
    const at: number = (share * REPEATS * BANDS) % BANDS;
    let total: number = 0;
    let weights: number = 0;
    for (let band: number = Math.ceil(at - SPREAD); band <= at + SPREAD; band++) {
      const nearness: number = 1 - Math.abs(band - at) / SPREAD;
      const weight: number = nearness * nearness * (3 - 2 * nearness);
      total += this.levels[(band + BANDS) % BANDS] * weight;
      weights += weight;
    }
    return total / weights;
  }

  /** Works out where every strand runs and how bright it is. */
  private layStrands(): void {
    const middle: number = (RING_OUTER + RING_INNER) / 2 + this.bass * RING_SWELL;
    const weave: number = (RING_OUTER - RING_INNER) / 2 * STRAND_WEAVE;

    for (let strand: number = 0; strand < STRANDS; strand++) {
      const shape: Float32Array = this.shapes[strand * STRAND_LAG];
      const size: number = (LEAST_HEIGHT + (strand * HEIGHT_STEP) % HEIGHT_RANGE) * WAVE_REACH;
      const windings: number = (LEAST_WINDINGS + strand % WINDING_CHOICES) * (strand % 2 === 0 ? 1 : -1);
      const wound: number = this.wind * (LEAST_WIND_SPEED + WIND_SPEED_STEP * (strand % WIND_SPEED_CHOICES)) + strand * WIND_START;

      for (let point: number = 0; point < POINTS; point++) {
        const round: number = point / POINTS;
        const height: number = shape[point] / (1 + 2 * Math.abs(shape[point]));
        const rest: number = middle + height * size + weave * Math.sin(round * Math.PI * 2 * windings + wound);
        const place: number = Math.floor((round + this.turn) * PLACES) % PLACES;
        const blast: number = this.blastAt(rest);
        this.radii[point] = rest + blast * BLAST_NUDGE;
        this.lights[point] = STRAND_LIGHT + this.loudness[place] * STRAND_LOUD_LIGHT + blast * STRAND_BEAT_LIGHT;
      }
      this.mesh.setStrand(strand, this.radii, this.lights, this.turn);
    }
  }

  /**
   * Works out how strongly the last blast is felt at a distance from the middle.
   *
   * @param radius - The distance
   * @returns Strength, less than 1
   */
  private blastAt(radius: number): number {
    const gap: number = (radius - this.front) / BLAST_WIDTH;
    return this.force * Math.exp(-gap * gap - this.front * BLAST_FADE);
  }

  /**
   * Works out how far the last blast carries a cloud in one step.
   *
   * @param radius - Its distance from the middle
   * @returns How far outward, never negative
   */
  private carryAt(radius: number): number {
    const ahead: number = radius - this.front;
    const gap: number = ahead / (ahead > 0 ? BLAST_AHEAD : BLAST_BEHIND);
    const speed: number = (DISC_RADIUS + BLAST_REACH - this.front) * BLAST_RATE;
    return this.force * BLAST_CARRY * speed * Math.exp(-gap * gap);
  }

  /** Moves everything on by a step, and starts a new moment. */
  private updateMotion(): void {
    this.row = (this.row + 1) % MOMENTS;
    this.uploadMoment();

    this.wind = (this.wind + WIND_RATE) % WIND_LOOP;
    this.turn = (this.turn + COLOUR_RATE) % 1;
    this.kick *= BEAT_KEEP;
    this.lull *= LULL_KEEP;
    this.front += (DISC_RADIUS + BLAST_REACH - this.front) * BLAST_RATE;
    this.force *= FORCE_KEEP;
    this.sinceBlast++;
    this.white *= WHITE_KEEP;
    this.clouds.step((distance: number): number => this.carryAt(CLOUD_START + distance));

    let bass: number = 0;
    for (let band: number = 0; band < BASS_BANDS; band++) bass += this.levels[band] / BASS_BANDS;
    if (this.beat.hear(uncappedBass(this.decibels))) {
      this.kick = 1;
      if (this.sinceBlast >= BLAST_GAP_STEPS) {
        this.sinceBlast = 0;
        this.lull = 1;
        this.white = Math.random() < WHITE_CHANCE ? WHITE_LIGHT : 0;
        this.front = DISC_RADIUS;
        this.force = LEAST_FORCE + (1 - LEAST_FORCE) * bass;
      }
    }

    this.bass += (bass - this.bass) * (bass > this.bass ? LOUDER_EASE : QUIETER_EASE);
    this.disc += (DISC_REST + DISC_BASS * this.bass + DISC_BEAT * this.kick - this.disc) * DISC_EASE;
  }

  /** Writes this moment into its row of the record. */
  private uploadMoment(): void {
    const gl: WebGLRenderingContext = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.soundTexture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, this.row, PLACES, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.moment);
  }

  /** Draws everything but the strands, applying the fade. */
  private render(): void {
    const gl: WebGLRenderingContext = this.gl;
    if (!this.program) return;

    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.program);

    const location: number = gl.getAttribLocation(this.program, 'aPosition');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.colourTexture);

    this.clouds.chart(this.cloudChart, CLOUD_REACH, THICKEST_CLOUD);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.cloudTexture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, CLOUD_COLUMNS, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.cloudChart);

    gl.uniform1i(this.uniforms['uSound'], 0);
    gl.uniform1i(this.uniforms['uClouds'], 2);
    gl.uniform1i(this.uniforms['uColours'], 1);
    gl.uniform2f(this.uniforms['uSize'], this.width, this.height);
    gl.uniform1f(this.uniforms['uNow'], (this.row + 1) / MOMENTS);
    gl.uniform1f(this.uniforms['uTurn'], this.turn);
    gl.uniform1f(this.uniforms['uDisc'], DISC_RADIUS * this.disc);
    gl.uniform1f(this.uniforms['uBass'], this.bass);
    gl.uniform1f(this.uniforms['uFront'], this.front);
    gl.uniform1f(this.uniforms['uForce'], this.force);
    gl.uniform1f(this.uniforms['uSince'], this.sinceBlast);
    gl.uniform1f(this.uniforms['uWhite'], this.white);
    gl.uniform1f(this.uniforms['uAlpha'], 1 - this.fadeAlpha);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  /** Draws the strands over the rest. */
  private renderStrands(): void {
    const gl: WebGLRenderingContext = this.gl;
    if (!this.strandProgram) return;

    gl.useProgram(this.strandProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.strandBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.mesh.vertices);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.strandIndices);
    this.pointAttribute('aPosition', 2, 0);
    this.pointAttribute('aPlace', 2, 2);
    this.pointAttribute('aLight', 1, CORNER_LIGHT);

    gl.uniform1i(this.strandUniforms['uColours'], 1);
    gl.uniform2f(this.strandUniforms['uSize'], this.width, this.height);
    gl.uniform1f(this.strandUniforms['uAlpha'], 1 - this.fadeAlpha);

    // Adds the light underneath to the light on top as the shader's own exposure would have.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    gl.drawElements(gl.TRIANGLES, this.mesh.indices.length, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.BLEND);
  }

  /**
   * Tells the strand shader where in the buffer to find one of its attributes.
   *
   * @param name - Name of the attribute
   * @param size - Floats in it
   * @param offset - Floats before it in each corner
   */
  private pointAttribute(name: string, size: number, offset: number): void {
    const gl: WebGLRenderingContext = this.gl;
    if (!this.strandProgram) return;

    const location: number = gl.getAttribLocation(this.strandProgram, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, CORNER_FLOATS * FLOAT_BYTES, offset * FLOAT_BYTES);
  }

  public override destroy(): void {
    this.destroyed = true;
    const gl: WebGLRenderingContext = this.gl;
    if (this.soundTexture) gl.deleteTexture(this.soundTexture);
    if (this.colourTexture) gl.deleteTexture(this.colourTexture);
    if (this.cloudTexture) gl.deleteTexture(this.cloudTexture);
    if (this.quadBuffer) gl.deleteBuffer(this.quadBuffer);
    if (this.strandBuffer) gl.deleteBuffer(this.strandBuffer);
    if (this.strandIndices) gl.deleteBuffer(this.strandIndices);
    if (this.program) gl.deleteProgram(this.program);
    if (this.strandProgram) gl.deleteProgram(this.strandProgram);
    this.soundTexture = null;
    this.colourTexture = null;
    this.cloudTexture = null;
    this.quadBuffer = null;
    this.strandBuffer = null;
    this.strandIndices = null;
    this.program = null;
    this.strandProgram = null;
    super.destroy();
  }
}
