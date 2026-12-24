/**
 * @fileoverview Lightning - jagged arms bent by the spectrum over a rippling trail.
 *
 * Modelled on the "JDar" figure and the "twirlocity" movement in Windows Media
 * Player's effects engine. The movement shears neighbouring rings against each
 * other, which combs the trail into curls.
 *
 * @module app/components/audio/audio-outlet/visualizations/lightning-visualization
 */

import {FeedbackSpec, feedbackVisualization, parseGeneratorStage, parsePalette, rampPalette} from './feedback-engine';
import {Visualization, VisualizationConfig} from './visualization';

/** Waves of shear between the centre and the edge. */
const SHEAR_WAVES: number = 3;

/** Radians a ring is turned each step at the crest of a wave. */
const SHEAR: number = 0.012;

/** Rate the trail streams outward, as a fraction of the surface width. */
const OUTWARD_RATE: number = 0.012;

/** The spec the feedback engine runs. */
const LIGHTNING_SPEC: FeedbackSpec = {
  name: 'Lightning',
  category: 'Nostalgia',
  warp: 'Twirlocity',
  warpArgs: [SHEAR_WAVES, SHEAR, OUTWARD_RATE],
  pre: [],
  post: [parseGeneratorStage('Lightning 6 12')],
  palette: parsePalette(rampPalette(['01060A', '06405A', '0FA3B1', '6CF5E0', 'E8FFF8', 'FFFFFF'])),
  diffuse: 0.3,
  diffuseReach: 1,
  pulses: false,
  surfaceHeight: 720,
  stepIntervalMs: 1000 / 60,
  decay: 0.9,
  fade: 0.004,
};

/** Lightning, built on the feedback engine. */
export const LightningVisualization: new (config: VisualizationConfig) => Visualization =
  feedbackVisualization(LIGHTNING_SPEC);
