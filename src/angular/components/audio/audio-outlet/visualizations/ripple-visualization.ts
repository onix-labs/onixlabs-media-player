/**
 * @fileoverview Ripple - a sound wave running down a stack of growing rings.
 *
 * Seen from above, the frame is a tower of rings, each wider than the one it
 * rises from. The waveform circles the fourth ring, and its peaks spill down
 * the rest, fainter and more distorted at each. A heavy beat does what it does
 * to Reactor: the colours jump, the spin reverses, and the frame may flash.
 *
 * The line across the middle is a layer of its own with a gentler movement,
 * since the one that builds the tower breaks the line up.
 *
 * @module app/components/audio/audio-outlet/visualizations/ripple-visualization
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

/**
 * Type id.
 *
 * The one Ripple has always had, so that a saved setting naming it still resolves.
 */
export const RIPPLE_TYPE: string = 'ambience-ripple';

/** Display metadata for the menus and the settings list. */
export const RIPPLE_METADATA: {readonly id: string; readonly name: string; readonly category: string} =
  {id: RIPPLE_TYPE, name: 'Ripple', category: 'Nostalgia'};

/** One-line description for the settings dropdown. */
export const RIPPLE_DESCRIPTION: string = 'The sound wave running down a stack of growing rings, in colours that jump on the beat';

/** Radians the tower turns each step. */
const TOWER_TURN: number = -0.005;

/** Width of the innermost ring, as a fraction of the height. The waveform then rests in ring four. */
const RING_WIDTH: number = 0.054;

/** How much wider the rings get by the corners of the frame. */
const RING_GROWTH: number = 1;

/** Outward push at every rim, as a fraction of the ring's width, which spills peaks into the next ring. */
const SPILL: number = 0.0125;

/** The line's own turn, ring width and softening. */
const LINE_TURN: number = -0.005;
const LINE_RING_WIDTH: number = 0.1;
const LINE_BLUR: number = 0.25;
const LINE_BLUR_REACH: number = 5;

/** Milliseconds between the tower's steps, slow enough to follow each peak down the rings. */
const TOWER_STEP_MS: number = 1000 / 20;

/** Milliseconds between the line's steps, quick enough to keep up with the sound. */
const LINE_STEP_MS: number = 1000 / 30;

/** The horizontal waveform. */
const LINE_LAYER: FeedbackLayer = {
  warp: 'RingSwell',
  warpArgs: [LINE_TURN, LINE_RING_WIDTH],
  pre: [parseGeneratorStage('WaveLine 0.25')],
  post: [],
  diffuse: LINE_BLUR,
  diffuseReach: LINE_BLUR_REACH,
  decay: 0.99,
  fade: 0.002,
  stepIntervalMs: LINE_STEP_MS,
};

/** The spec the feedback engine runs. */
const RIPPLE_SPEC: FeedbackSpec = {
  name: RIPPLE_METADATA.name,
  category: RIPPLE_METADATA.category,
  warp: 'RingStack',
  warpArgs: [TOWER_TURN, RING_WIDTH, RING_GROWTH, SPILL],
  // The glow lights the tower, which shades each ring darker than the one above.
  // The ring repeats twice, turned and not flipped, so that it looks balanced
  // but never mirrored. Its peaks are few and steep-sided, so that it reads
  // as a shape and does not crowd the rings below.
  pre: [parseGeneratorStage('Glow 0.05 0.1 0.35'), parseGeneratorStage('WaveRing 0.14 0.4 0.01 2 2')],
  post: [],
  palette: parsePalette(rampPalette(['010A14', '03304A', '08708A', '2FB9C4', 'A5EFE6', 'FFFFFF'])),
  diffuse: 0.1,
  diffuseReach: 2,
  pulses: false,
  surfaceHeight: 720,
  stepIntervalMs: TOWER_STEP_MS,
  decay: 0.96,
  fade: 0.005,
  overlay: LINE_LAYER,
  reactorBeat: true,
};

/** Ripple, built on the feedback engine. */
export const RippleVisualization: new (config: VisualizationConfig) => Visualization =
  feedbackVisualization(RIPPLE_SPEC);
