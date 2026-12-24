/**
 * @fileoverview Kaleido - a six-armed figure bent by the spectrum, which every beat reshapes.
 *
 * Modelled on the "JDar" figure and the "twirlocity" movement in Windows Media
 * Player's effects engine. The movement shears neighbouring rings against each
 * other, which combs the trail into curls. The reshaping and the turning colours
 * are ours.
 *
 * @module app/components/audio/audio-outlet/visualizations/kaleido-visualization
 */

import {FeedbackSpec, feedbackVisualization, parseGeneratorStage, parsePalette, rampPalette} from './feedback-engine';
import {Visualization, VisualizationConfig} from './visualization';

/** Waves of shear between the centre and the edge. */
const SHEAR_WAVES: number = 3;

/** Radians a ring is turned each step at the crest of a wave. */
const SHEAR: number = 0.012;

/** Rate the trail streams outward, as a fraction of the surface width. */
const OUTWARD_RATE: number = 0.012;

/** Degrees the colours turn each second, which takes them round the wheel in twenty seconds. */
const HUE_TURN: number = 18;

/** The spec the feedback engine runs. */
const KALEIDO_SPEC: FeedbackSpec = {
  name: 'Kaleido',
  category: 'Nostalgia',
  warp: 'Twirlocity',
  warpArgs: [SHEAR_WAVES, SHEAR, OUTWARD_RATE],
  pre: [],
  post: [parseGeneratorStage('Kaleido 6 12')],
  palette: parsePalette(rampPalette(['03030F', '1B2A8C', '0F8FD0', '3FF0D0', 'D8FFE8', 'FFFFFF'])),
  diffuse: 0.3,
  diffuseReach: 1,
  hueTurn: HUE_TURN,
  pulses: false,
  surfaceHeight: 720,
  stepIntervalMs: 1000 / 60,
  decay: 0.9,
  fade: 0.004,
};

/** Kaleido, built on the feedback engine. */
export const KaleidoVisualization: new (config: VisualizationConfig) => Visualization =
  feedbackVisualization(KALEIDO_SPEC);
