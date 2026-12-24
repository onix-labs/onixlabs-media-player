/**
 * @fileoverview Galaxy - curved arms as long as their bands are loud, spun outward.
 *
 * Modelled on the galaxy figure and the zoom movement in Windows Media Player's
 * effects engine. The movement turns the trail as it carries it off, which winds
 * the light the arms leave behind into a spiral.
 *
 * @module app/components/audio/audio-outlet/visualizations/galaxy-visualization
 */

import {FeedbackSpec, feedbackVisualization, parseGeneratorStage, parsePalette, rampPalette} from './feedback-engine';
import {Visualization, VisualizationConfig} from './visualization';

/** Radians the trail turns each step. */
const TURN: number = 0.012;

/** Rate the trail streams outward, as a fraction of the surface width. */
const OUTWARD_RATE: number = 0.009;

/** The spec the feedback engine runs. */
const GALAXY_SPEC: FeedbackSpec = {
  name: 'Galaxy',
  category: 'Nostalgia',
  warp: 'Zoom',
  warpArgs: [TURN, OUTWARD_RATE],
  pre: [],
  post: [parseGeneratorStage('Galaxy 7')],
  palette: parsePalette(rampPalette(['030310', '1B1464', '5B2BD9', 'D94BD0', 'FFC2A0', 'FFFFFF'])),
  diffuse: 0.3,
  diffuseReach: 1,
  pulses: false,
  surfaceHeight: 720,
  stepIntervalMs: 1000 / 60,
  decay: 0.965,
  fade: 0.004,
};

/** Galaxy, built on the feedback engine. */
export const GalaxyVisualization: new (config: VisualizationConfig) => Visualization =
  feedbackVisualization(GALAXY_SPEC);
