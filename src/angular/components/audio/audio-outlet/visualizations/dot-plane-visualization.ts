/**
 * @fileoverview Dot Plane - a tilted field of dots that the spectrum pushes up.
 *
 * Modelled on the dot plane drawn by Windows Media Player's effects engine:
 * across is pitch, up is loudness, and each row falls back under gravity as it
 * is carried away. Nothing moves the surface, so the dots only glow and fade.
 * The bouncing and the turning colours are ours.
 *
 * @module app/components/audio/audio-outlet/visualizations/dot-plane-visualization
 */

import {FeedbackSpec, feedbackVisualization, parseGeneratorStage, parsePalette, rampPalette} from './feedback-engine';
import {Visualization, VisualizationConfig} from './visualization';

/** Degrees the colours turn each second, which takes them round the wheel in twenty seconds. */
const HUE_TURN: number = 18;

/** The spec the feedback engine runs. */
const DOT_PLANE_SPEC: FeedbackSpec = {
  name: 'Dot Plane',
  category: 'Bars & Waves',
  warp: 'Still',
  warpArgs: [],
  pre: [],
  post: [parseGeneratorStage('DotPlane 40')],
  palette: parsePalette(rampPalette(['02040C', '0B3C8C', '12A5D8', '7CF0C8', 'FFF6B0', 'FFFFFF'])),
  diffuse: 0.25,
  diffuseReach: 1,
  hueTurn: HUE_TURN,
  pulses: false,
  surfaceHeight: 720,
  stepIntervalMs: 1000 / 60,
  decay: 0.55,
  fade: 0.004,
};

/** Dot Plane, built on the feedback engine. */
export const DotPlaneVisualization: new (config: VisualizationConfig) => Visualization =
  feedbackVisualization(DOT_PLANE_SPEC);
