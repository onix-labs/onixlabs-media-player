/**
 * @fileoverview Strawberryaid - a beating ring and a jagged bolt in a twisting stretch.
 *
 * Modelled on the preset of the same name in the "Battery" collection of
 * Windows Media Player's effects engine: its figures, its movement and its
 * settings. The colours are our own, in the same spirit of leaf, berry and cream.
 *
 * The original also draws a border round the frame before each step, but its
 * movement carries that off the edge before it is shown, so it is left out.
 *
 * @module app/components/audio/audio-outlet/visualizations/strawberryaid-visualization
 */

import {FeedbackSpec, feedbackVisualization, parseGeneratorStage, parsePalette, rampPalette} from './feedback-engine';
import {Visualization, VisualizationConfig} from './visualization';

/** The preset's own twist and stretch for each of its steps. */
const ORIGINAL_TWIST: number = -0.0371;
const ORIGINAL_STRETCH: number = 0.1422;

/** The preset's rates are halved, since this surface steps about twice as often. */
const STEPS_PER_ORIGINAL_STEP: number = 2;

/** Radians the rim turns each step; the middle holds still. */
const TWIST: number = ORIGINAL_TWIST / STEPS_PER_ORIGINAL_STEP;

/** How far the rim is carried outward each step, as a fraction of the height. */
const STRETCH: number = ORIGINAL_STRETCH / STEPS_PER_ORIGINAL_STEP;

/** The spec the feedback engine runs. */
const STRAWBERRYAID_SPEC: FeedbackSpec = {
  name: 'Strawberryaid',
  category: 'Nostalgia',
  warp: 'Stretch',
  warpArgs: [TWIST, STRETCH],
  pre: [],
  post: [parseGeneratorStage('PulseRing 0.585'), parseGeneratorStage('Bolt 8 1.193')],
  palette: parsePalette(rampPalette(['080F09', '2E0D0C', '6E0A14', 'A80C24', 'CC4A5E', 'E59AA6', 'FBE9E6'])),
  diffuse: 0.3,
  diffuseReach: 1,
  pulses: false,
  surfaceHeight: 720,
  stepIntervalMs: 1000 / 60,
  decay: 0.965,
  fade: 0.004,
};

/** Strawberryaid, built on the feedback engine. */
export const StrawberryaidVisualization: new (config: VisualizationConfig) => Visualization =
  feedbackVisualization(STRAWBERRYAID_SPEC);
