/**
 * @fileoverview Scribble - one looping line whose loops are thrown out by the music.
 *
 * Modelled on the "jiggy scribble" figure and the "thingus" movement in Windows
 * Media Player's effects engine. The movement parts the surface about a ring,
 * so the trail outside it streams away while the trail inside falls to the middle.
 *
 * @module app/components/audio/audio-outlet/visualizations/scribble-visualization
 */

import {FeedbackSpec, feedbackVisualization, parseGeneratorStage, parsePalette, rampPalette} from './feedback-engine';
import {Visualization, VisualizationConfig} from './visualization';

/** Radians the two sides of the ring turn against each other each step. */
const PARTING_TURN: number = 0.03;

/** Rate the trail leaves the ring, as a fraction of the surface width. */
const PARTING_RATE: number = 0.02;

/** The spec the feedback engine runs. */
const SCRIBBLE_SPEC: FeedbackSpec = {
  name: 'Scribble',
  category: 'Nostalgia',
  warp: 'Thingus',
  warpArgs: [PARTING_TURN, PARTING_RATE],
  pre: [],
  post: [parseGeneratorStage('Scribble 20')],
  palette: parsePalette(rampPalette(['0A0212', '4A0E6E', 'C2185B', 'FF7A3D', 'FFE08A', 'FFFFFF'])),
  diffuse: 0.3,
  diffuseReach: 1,
  pulses: false,
  surfaceHeight: 720,
  stepIntervalMs: 1000 / 60,
  decay: 0.972,
  fade: 0.004,
};

/** Scribble, built on the feedback engine. */
export const ScribbleVisualization: new (config: VisualizationConfig) => Visualization =
  feedbackVisualization(SCRIBBLE_SPEC);
