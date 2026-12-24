/**
 * @fileoverview Energy - a beating ring and a jagged bolt in a twisting stretch.
 *
 * Modelled on the "Strawberryaid" preset in the "Battery" collection of Windows
 * Media Player's effects engine: its figures, its movement and its settings. The
 * turning colours and the flash of white, which fades back to black, are ours.
 *
 * The original also draws a border round the frame before each step, but its
 * movement carries that off the edge before it is shown, so it is left out.
 *
 * The bolt is a layer of its own, stepping less often than the ring. It turns the
 * same way as the stretch and faster, and leaves the same trail as the ring does.
 *
 * @module app/components/audio/audio-outlet/visualizations/energy-visualization
 */

import {
  FeedbackLayer,
  FeedbackSpec,
  feedbackVisualization,
  parseGeneratorStage,
  parsePalette,
  rampPalette,
} from './feedback-engine';
import {Visualization, VisualizationConfig} from './visualization';

/** The preset's own twist and stretch for each of its steps. */
const ORIGINAL_TWIST: number = -0.0371;
const ORIGINAL_STRETCH: number = 0.1422;

/** The preset's rates are halved, which keeps the movement gentle. */
const STEPS_PER_ORIGINAL_STEP: number = 2;

/** Radians the rim turns each step; the middle holds still. */
const TWIST: number = ORIGINAL_TWIST / STEPS_PER_ORIGINAL_STEP;

/** How far the rim is carried outward each step, as a fraction of the height. */
const STRETCH: number = ORIGINAL_STRETCH / STEPS_PER_ORIGINAL_STEP;

/** Degrees the colours turn each second, which takes them round the wheel in twenty seconds. */
const HUE_TURN: number = 18;

/** Seconds of sound before the colours turn, so that it is seen in red first. */
const RED_SECONDS: number = 5;

/** Milliseconds between steps of the ring. */
const STEP_MS: number = 1000 / 40;

/** Milliseconds between steps of the bolt. Its easing in BoltGenerator goes by the step, so a quicker pace also makes it livelier. */
const BOLT_STEP_MS: number = 1000 / 30;

/** How many times faster than the stretch behind it the bolt turns, so that it pulls ahead. */
const BOLT_LEAD: number = 4;

/** Radians the bolt's pace would turn the rim each of its steps. */
const BOLT_RIM_TURN: number = -TWIST * BOLT_LEAD * BOLT_STEP_MS / STEP_MS;

/** How the ring's trail softens and fades each of its steps. */
const TRAIL_BLUR: number = 0.3;
const TRAIL_BLUR_REACH: number = 1;
const TRAIL_DECAY: number = 0.965;
const TRAIL_FADE: number = 0.004;

/** Steps the ring takes for each of the bolt's. */
const RING_STEPS_PER_BOLT_STEP: number = BOLT_STEP_MS / STEP_MS;

/** The bolt. Its trail is the ring's, moved and faded further each step to make up for taking fewer. */
const BOLT_LAYER: FeedbackLayer = {
  warp: 'Stretch',
  warpArgs: [TWIST * RING_STEPS_PER_BOLT_STEP, STRETCH * RING_STEPS_PER_BOLT_STEP],
  pre: [],
  post: [parseGeneratorStage(`Bolt 8 1 ${BOLT_RIM_TURN}`)],
  diffuse: TRAIL_BLUR,
  diffuseReach: TRAIL_BLUR_REACH,
  decay: Math.pow(TRAIL_DECAY, RING_STEPS_PER_BOLT_STEP),
  fade: TRAIL_FADE * RING_STEPS_PER_BOLT_STEP,
  stepIntervalMs: BOLT_STEP_MS,
};

/** The spec the feedback engine runs. */
const ENERGY_SPEC: FeedbackSpec = {
  name: 'Energy',
  category: 'Nostalgia',
  warp: 'Stretch',
  warpArgs: [TWIST, STRETCH],
  pre: [],
  post: [parseGeneratorStage('PulseRing 0.075')],
  palette: parsePalette(rampPalette(['000000', '2E0D0C', '6E0A14', 'A80C24', 'CC4A5E', 'E59AA6', 'FBE9E6'])),
  diffuse: TRAIL_BLUR,
  diffuseReach: TRAIL_BLUR_REACH,
  hueTurn: HUE_TURN,
  hueHoldSeconds: RED_SECONDS,
  whiteFlash: true,
  pulses: false,
  surfaceHeight: 720,
  stepIntervalMs: STEP_MS,
  decay: TRAIL_DECAY,
  fade: TRAIL_FADE,
  overlay: BOLT_LAYER,
};

/** Energy, built on the feedback engine. */
export const EnergyVisualization: new (config: VisualizationConfig) => Visualization =
  feedbackVisualization(ENERGY_SPEC);
