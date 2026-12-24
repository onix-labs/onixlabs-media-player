/**
 * @fileoverview Oil Slick - oil on dark water, welling up wherever the sound is loud.
 *
 * Every part of the spectrum has a place of its own in the oil: the bass in the
 * middle, the treble scattered toward the edges. The places only ever drift a
 * little. The louder a part is, the more oil wells up there, and its colours
 * spread outward as it does.
 *
 * Oil is coloured by its thickness, as a real film is, so the picture is one
 * thickness worked out for each pixel and then turned into colour. Slow currents
 * stir it, which is why nothing in it has a regular shape.
 *
 * The waveform shivers across the surface from the middle. A beat lands like a
 * drop: a swell runs outward, and the currents lurch.
 *
 * Technical details:
 * - One full-screen pass with nothing carried over between frames but the motion
 * - Currents are noise bent by noise; every distance is measured after bending
 * - The slope of the thickness gives the highlights that make it look wet
 *
 * @module app/components/audio/audio-outlet/visualizations/oil-slick-visualization
 */

import {BeatDetector} from './feedback/beat-detector';
import {readBand} from './feedback/read-band';
import {StepClock} from './feedback/step-clock';
import {uncappedBass} from './feedback/uncapped-bass';
import {WebGLVisualization, VisualizationConfig} from './visualization';

/**
 * Formats a number as a GLSL float literal.
 *
 * Template interpolation of a whole number yields "1", not "1.0", and GLSL ES
 * 1.00 has no implicit int-to-float conversion - so an innocuous-looking
 * constant change can turn a working shader into one that fails to compile.
 * Every numeric constant interpolated into shader source below goes through
 * this.
 *
 * @param value - The number to format
 * @returns The value as source text guaranteed to parse as a GLSL float
 */
function glslFloat(value: number): string {
  return Number.isInteger(value) ? `${value}.0` : `${value}`;
}

// ============================================================================
// Oil
// ============================================================================

/** Places where oil wells up, one for each band of the spectrum. */
const POOLS: number = 12;

/** Thickness of a pool at full volume, where one is a full run through the colours. */
const POOL_DEPTH: number = 1.5;

/** Reach of the bass pool and of the highest treble pool, in half heights. */
const BASS_REACH: number = 0.55;
const TREBLE_REACH: number = 0.27;

/** Distance from the middle to the nearest and the furthest pool, in half heights. */
const NEAR_POOL: number = 0.42;
const FAR_POOL: number = 1.05;

/** How much further apart the pools lie sideways, to fill a wide view. */
const POOL_STRETCH: number = 1.45;

/** Radians between one pool and the next, which never lines them up. */
const POOL_ANGLE: number = 2.4;

/** How far a pool drifts from its place, in half heights. */
const POOL_DRIFT: number = 0.07;

/** Speed of a pool's sideways drift against its up and down, so that it never goes round in a circle. */
const DRIFT_SKEW: number = 1.3;

/** Unevenness of the film where nothing wells up. */
const FILM_DEPTH: number = 0.75;

/** How far the currents bend the oil, in half heights. */
const BEND: number = 0.5;

/** Height of the waveform's shiver, in thickness. */
const SHIVER: number = 0.16;

/** Brightness of the film in silence. */
const FILM_FLOOR: number = 0.16;

// ============================================================================
// Motion
// ============================================================================

/** Milliseconds between steps, keeping one speed at any frame rate. */
const STEP_INTERVAL_MS: number = 1000 / 60;

/** Movement of the currents each step at rest. */
const CURRENT_RATE: number = 0.0022;

/** Movement a step that a beat adds, and how much of that is left after each step. */
const LURCH_KICK: number = 0.014;
const LURCH_KEEP: number = 0.93;

/** Share of a pool's level that is left after each step once its sound stops. It rises at once. */
const POOL_KEEP: number = 0.93;

/** Swells followed at once. A fifth beat comes long after the first swell has left the view. */
const SWELLS: number = 4;

/** How far a swell moves each step, and where it waits once gone, in half heights. */
const SWELL_RATE: number = 0.032;
const SWELL_GONE: number = 100;

/** Movement after which the currents start again, which keeps the numbers small. It takes hours to reach. */
const CURRENT_LOOP: number = 4096;

// ============================================================================
// Audio
// ============================================================================

/** Waveform samples shown between the middle and the edge, and the width of the texture that holds them. */
const WAVE_SAMPLES: number = 256;

/** Byte that stands for silence in the waveform. */
const BYTE_REST: number = 128;

/** Samples either side of each one that are averaged into it. */
const WAVE_ROUNDING: number = 4;

/** Bytes per RGBA texel. */
const RGBA_STRIDE: number = 4;

/** Numbers handed to the shader for each pool. */
const POOL_STRIDE: number = 4;

/** Vertex shader: a full-screen triangle pair. */
const VERTEX_SHADER: string = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

/** Draws the whole view. */
const FRAGMENT_SHADER: string = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

varying vec2 vUv;

uniform sampler2D uWave;
uniform vec2 uSize;
uniform float uCurrent;
uniform float uAlpha;
/* Place, level and reach of each pool. */
uniform vec4 uPools[${POOLS}];
/* How far out each swell has run. */
uniform vec4 uSwells;

float scatter(vec2 cell) {
  vec3 p = fract(vec3(cell.xyx) * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = p - cell;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(scatter(cell), scatter(cell + vec2(1.0, 0.0)), f.x),
    mix(scatter(cell + vec2(0.0, 1.0)), scatter(cell + vec2(1.0, 1.0)), f.x),
    f.y) - 0.5;
}

/* Three sizes of eddy, each turned against the last so that no grain shows. */
float eddies(vec2 p) {
  mat2 turn = mat2(1.6, 1.2, -1.2, 1.6);
  float sum = noise(p);
  p = turn * p;
  sum += 0.5 * noise(p);
  p = turn * p;
  return sum + 0.25 * noise(p);
}

/* Where the currents have carried the oil that is at a point. */
vec2 carried(vec2 p) {
  vec2 first = vec2(
    eddies(p * 0.9 + vec2(uCurrent, 3.7)),
    eddies(p * 0.9 + vec2(8.3, -uCurrent)));
  vec2 second = vec2(
    eddies(p * 1.3 + first * 2.2 + vec2(1.7, uCurrent * 0.7)),
    eddies(p * 1.3 + first * 2.2 + vec2(-uCurrent * 0.8, 9.2)));
  return p + second * ${glslFloat(BEND)};
}

/* Thickness of the oil, and how much of it the sound has raised. */
vec2 oilAt(vec2 p) {
  vec2 q = carried(p);

  float raised = 0.0;
  for (int i = 0; i < ${POOLS}; i++) {
    vec4 pool = uPools[i];
    vec2 apart = q - pool.xy;
    raised += pool.z * exp(-dot(apart, apart) / (pool.w * pool.w));
  }

  float away = length(q);
  float shiver = (texture2D(uWave, vec2(min(away / 1.6, 1.0), 0.5)).r - 0.50196) * exp(-away * 1.1);
  vec4 offsets = (vec4(away) - uSwells) / 0.16;
  float swell = dot(exp(-offsets * offsets), vec4(1.0)) * exp(-away * 0.7);

  float film = eddies(q * 1.1 + 20.0) * ${glslFloat(FILM_DEPTH)};
  return vec2(film + raised * ${glslFloat(POOL_DEPTH)} + shiver * ${glslFloat(SHIVER * 4)} + swell * 0.3, raised + swell * 0.35);
}

/* The colours a film runs through as it thickens, round and round: violet, rose,
   copper, gold, sea green, deep blue. */
vec3 sheen(float t) {
  t = fract(t) * 6.0;
  vec3 colour = mix(vec3(0.36, 0.10, 0.80), vec3(0.95, 0.16, 0.55), smoothstep(0.0, 1.0, t));
  colour = mix(colour, vec3(1.00, 0.40, 0.20), smoothstep(1.0, 2.0, t));
  colour = mix(colour, vec3(1.00, 0.80, 0.38), smoothstep(2.0, 3.0, t));
  colour = mix(colour, vec3(0.08, 0.78, 0.68), smoothstep(3.0, 4.0, t));
  colour = mix(colour, vec3(0.06, 0.28, 0.85), smoothstep(4.0, 5.0, t));
  return mix(colour, vec3(0.36, 0.10, 0.80), smoothstep(5.0, 6.0, t));
}

void main() {
  vec2 p = (vUv - 0.5) * uSize / uSize.y * 2.0;
  vec2 oil = oilAt(p);

  /* The slope of the surface, from two neighbours. */
  float reach = 0.006;
  vec2 slope = vec2(oilAt(p + vec2(reach, 0.0)).x, oilAt(p + vec2(0.0, reach)).x) - oil.x;
  vec3 normal = normalize(vec3(-slope / reach * 0.2, 1.0));

  float level = clamp(oil.y, 0.0, 1.5);

  /* The film tilts toward or away from the eye, which shifts its colour a little. */
  vec3 colour = sheen(oil.x * 0.85 + 0.62 + normal.x * 0.1 - normal.y * 0.07);
  /* Fine bands within each colour, as a film has near its thinnest. */
  colour *= 0.88 + 0.12 * cos(oil.x * 25.0);

  float light = ${glslFloat(FILM_FLOOR)} + level * 0.95;
  float shade = 0.4 + 0.6 * max(dot(normal, normalize(vec3(-0.5, 0.7, 0.7))), 0.0);
  /* Still oil is nearly the colour of the water under it. */
  colour = mix(vec3(0.16, 0.2, 0.62), colour, smoothstep(0.0, 0.45, level) * 0.7 + 0.3);
  colour *= light * shade * 1.45;

  /* A tight gleam and a wide one, which together look wet. */
  float facing = max(dot(normal, normalize(vec3(-0.35, 0.55, 0.9))), 0.0);
  colour += vec3(0.9, 0.95, 1.0) * (pow(facing, 90.0) * 0.55 + pow(facing, 14.0) * 0.1) * (0.12 + level);

  colour = 1.0 - exp(-colour * 1.35);
  gl_FragColor = vec4(min(colour, 1.0), 1.0) * uAlpha;
}
`;

/** The uniforms the shader takes. */
const UNIFORMS: readonly string[] = ['uWave', 'uSize', 'uCurrent', 'uAlpha', 'uPools', 'uSwells'];

/** Oil Slick - oil on dark water, welling up wherever the sound is loud. */
export class OilSlickVisualization extends WebGLVisualization {
  public readonly name: string = 'Oil Slick';
  public readonly category: string = 'Nostalgia';

  /** Time-domain samples, which shiver across the surface. */
  private dataArray: Uint8Array<ArrayBuffer>;

  /** Frequency bins, which raise the pools. */
  private freqArray: Uint8Array<ArrayBuffer>;

  /** The same in decibels, which the beats are heard in. */
  private decibels: Float32Array<ArrayBuffer>;

  /** Loudness of each band now, 0 to 1, bass first. */
  private readonly levels: number[] = new Array<number>(POOLS).fill(0);

  /** Level of each pool, which follows its band up at once and down slowly. */
  private readonly heights: number[] = new Array<number>(POOLS).fill(0);

  /** RGBA staging buffer for the waveform texture. */
  private readonly waveTexels: Uint8Array<ArrayBuffer>;

  /** What the shader is told about each pool. */
  private readonly pools: Float32Array = new Float32Array(POOLS * POOL_STRIDE);

  private program: WebGLProgram | null = null;
  private quadBuffer: WebGLBuffer | null = null;
  private waveTexture: WebGLTexture | null = null;
  private readonly uniforms: Record<string, WebGLUniformLocation | null> = {};

  /** Set once destroy() runs so a trailing frame cannot touch the released context. */
  private destroyed: boolean = false;

  /** Decides how many steps to take each frame. */
  private readonly clock: StepClock = new StepClock(STEP_INTERVAL_MS);

  /** How far the currents have moved, and the speed left over from the last beat. */
  private current: number = 0;
  private lurch: number = 0;

  /** How far out each swell has run, and the one the next beat takes over. */
  private readonly swells: number[] = new Array<number>(SWELLS).fill(SWELL_GONE);
  private nextSwell: number = 0;

  /** Hears the beats. */
  private readonly beat: BeatDetector = new BeatDetector();

  public constructor(config: VisualizationConfig) {
    super(config);
    this.dataArray = new Uint8Array(this.analyser.fftSize) as Uint8Array<ArrayBuffer>;
    this.freqArray = new Uint8Array(this.analyser.frequencyBinCount) as Uint8Array<ArrayBuffer>;
    this.decibels = new Float32Array(this.analyser.frequencyBinCount) as Float32Array<ArrayBuffer>;
    this.waveTexels = new Uint8Array(WAVE_SAMPLES * RGBA_STRIDE) as Uint8Array<ArrayBuffer>;
    this.initGL();
  }

  protected override onFftSizeChanged(): void {
    this.dataArray = new Uint8Array(this.analyser.fftSize) as Uint8Array<ArrayBuffer>;
    this.freqArray = new Uint8Array(this.analyser.frequencyBinCount) as Uint8Array<ArrayBuffer>;
    this.decibels = new Float32Array(this.analyser.frequencyBinCount) as Float32Array<ArrayBuffer>;
  }

  // ==========================================================================
  // GL setup
  // ==========================================================================

  /** Compiles the shader, and creates the quad and the texture that holds the waveform. */
  private initGL(): void {
    const gl: WebGLRenderingContext = this.gl;

    this.program = this.createProgram(VERTEX_SHADER, FRAGMENT_SHADER);
    for (const key of UNIFORMS) this.uniforms[key] = gl.getUniformLocation(this.program, key);

    this.quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    this.waveTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.waveTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D, 0, gl.RGBA, WAVE_SAMPLES, 1, 0,
      gl.RGBA, gl.UNSIGNED_BYTE, this.waveTexels
    );
  }

  /**
   * Compiles and links a shader program.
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

  // ==========================================================================
  // Frame
  // ==========================================================================

  public draw(): void {
    if (this.destroyed) return;
    this.updateFade();
    if (this.width <= 0 || this.height <= 0) return;

    this.analyser.getByteTimeDomainData(this.dataArray);
    this.analyser.getByteFrequencyData(this.freqArray);
    this.analyser.getFloatFrequencyData(this.decibels);
    for (let band: number = 0; band < POOLS; band++) this.levels[band] = readBand(this.freqArray, band, POOLS);

    const due: number = this.clock.due(performance.now());
    for (let step: number = 0; step < due; step++) this.updateMotion();

    this.placePools();
    this.uploadWave();
    this.render();
  }

  /** Moves the currents and the swells on by a step, and lets the pools settle. */
  private updateMotion(): void {
    for (let pool: number = 0; pool < POOLS; pool++) this.heights[pool] *= POOL_KEEP;
    for (let swell: number = 0; swell < SWELLS; swell++) this.swells[swell] = Math.min(SWELL_GONE, this.swells[swell] + SWELL_RATE);

    if (this.beat.hear(uncappedBass(this.decibels))) {
      this.lurch = LURCH_KICK;
      this.swells[this.nextSwell] = 0;
      this.nextSwell = (this.nextSwell + 1) % SWELLS;
    }

    this.current = (this.current + CURRENT_RATE + this.lurch) % CURRENT_LOOP;
    this.lurch *= LURCH_KEEP;
  }

  /** Works out where each pool is and how much oil has welled up in it. */
  private placePools(): void {
    for (let pool: number = 0; pool < POOLS; pool++) {
      this.heights[pool] = Math.max(this.heights[pool], this.levels[pool]);

      const share: number = pool / (POOLS - 1);
      const away: number = pool === 0 ? 0 : NEAR_POOL + (FAR_POOL - NEAR_POOL) * share;
      const angle: number = pool * POOL_ANGLE;
      const at: number = pool * POOL_STRIDE;
      this.pools[at] = Math.cos(angle) * away * POOL_STRETCH + Math.sin(this.current * DRIFT_SKEW + pool * 2) * POOL_DRIFT;
      this.pools[at + 1] = Math.sin(angle) * away * 0.85 + Math.cos(this.current + pool * 3) * POOL_DRIFT;
      // Squared, so that quiet sounds barely stir the oil and loud ones stand out.
      this.pools[at + 2] = this.heights[pool] * this.heights[pool];
      this.pools[at + 3] = BASS_REACH + (TREBLE_REACH - BASS_REACH) * share;
    }
  }

  /** Packs the start of the waveform into red, rounded off. */
  private uploadWave(): void {
    const gl: WebGLRenderingContext = this.gl;
    const last: number = this.dataArray.length - 1;
    for (let i: number = 0; i < WAVE_SAMPLES; i++) {
      let total: number = 0;
      for (let offset: number = -WAVE_ROUNDING; offset <= WAVE_ROUNDING; offset++) {
        total += last < 0 ? BYTE_REST : this.dataArray[Math.min(last, Math.max(0, i + offset))];
      }
      this.waveTexels[i * RGBA_STRIDE] = Math.round(total / (WAVE_ROUNDING * 2 + 1));
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.waveTexture);
    gl.texSubImage2D(
      gl.TEXTURE_2D, 0, 0, 0, WAVE_SAMPLES, 1,
      gl.RGBA, gl.UNSIGNED_BYTE, this.waveTexels
    );
  }

  /** Draws the view, applying the fade. */
  private render(): void {
    const gl: WebGLRenderingContext = this.gl;
    if (!this.program) return;

    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.program);

    const location: number = gl.getAttribLocation(this.program, 'aPosition');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);

    gl.uniform1i(this.uniforms['uWave'], 0);
    gl.uniform2f(this.uniforms['uSize'], this.width, this.height);
    gl.uniform1f(this.uniforms['uCurrent'], this.current);
    gl.uniform1f(this.uniforms['uAlpha'], 1 - this.fadeAlpha);
    gl.uniform4fv(this.uniforms['uPools'], this.pools);
    gl.uniform4f(this.uniforms['uSwells'], this.swells[0], this.swells[1], this.swells[2], this.swells[3]);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  public override destroy(): void {
    this.destroyed = true;
    const gl: WebGLRenderingContext = this.gl;
    if (this.waveTexture) gl.deleteTexture(this.waveTexture);
    if (this.quadBuffer) gl.deleteBuffer(this.quadBuffer);
    if (this.program) gl.deleteProgram(this.program);
    this.waveTexture = null;
    this.quadBuffer = null;
    this.program = null;
    super.destroy();
  }
}
