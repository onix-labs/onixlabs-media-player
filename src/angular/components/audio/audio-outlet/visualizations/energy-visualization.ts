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
 * The bolt is a layer of its own. It is stamped, and each stamp stays where it is and
 * wears away beneath those that follow, while the movement carries only the ring.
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
const STEP_MS: number = 1000 / 30;

/** Milliseconds between steps of the bolt, which leaves no trail to hide a jerk in its movement. */
const BOLT_STEP_MS: number = 1000 / 60;

/** The bolt. Nothing is kept from step to step, since it redraws the prints it leaves as they fade. */
const BOLT_LAYER: FeedbackLayer = {
  warp: 'Still',
  warpArgs: [],
  pre: [],
  post: [parseGeneratorStage('Bolt 8 1.193')],
  diffuse: 0,
  diffuseReach: 1,
  decay: 0,
  stepIntervalMs: BOLT_STEP_MS,
};

/** The spec the feedback engine runs. */
const ENERGY_SPEC: FeedbackSpec = {
  name: 'Energy',
  category: 'Nostalgia',
  warp: 'Stretch',
  warpArgs: [TWIST, STRETCH],
  pre: [],
  post: [parseGeneratorStage('PulseRing 0.585')],
  palette: parsePalette(rampPalette(['000000', '2E0D0C', '6E0A14', 'A80C24', 'CC4A5E', 'E59AA6', 'FBE9E6'])),
  diffuse: 0.3,
  diffuseReach: 1,
  hueTurn: HUE_TURN,
  hueHoldSeconds: RED_SECONDS,
  whiteFlash: true,
  pulses: false,
  surfaceHeight: 720,
  stepIntervalMs: STEP_MS,
  decay: 0.965,
  fade: 0.004,
  overlay: BOLT_LAYER,
};

/** Energy, built on the feedback engine. */
export const EnergyVisualization: new (config: VisualizationConfig) => Visualization =
  feedbackVisualization(ENERGY_SPEC);
