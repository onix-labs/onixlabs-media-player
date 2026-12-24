/**
 * @fileoverview Unit tests for the Energy visualization.
 *
 * Energy is a preset for the feedback engine, so these tests cover only what
 * the module adds: its metadata, and that its figure reaches the canvas.
 *
 * @module app/components/audio/audio-outlet/visualizations/energy-visualization.spec
 */

import {FeedbackVisualization} from './feedback-engine';
import {EnergyVisualization} from './energy-visualization';
import {Visualization} from './visualization';
import {CanvasFakes, FakeAnalyser, flat, installCanvasFakes, RecordedGlCall} from './visualization-test-fakes.group1';

/** Vertices in the full-screen quad every other pass draws. */
const QUAD_VERTICES: number = 6;

describe('EnergyVisualization', (): void => {
  let fakes: CanvasFakes;
  let analyser: FakeAnalyser;
  let viz: Visualization;

  beforeEach((): void => {
    fakes = installCanvasFakes();
    analyser = new FakeAnalyser();
    viz = new EnergyVisualization({canvas: document.createElement('canvas'), analyser: analyser.asNode()});
  });

  afterEach((): void => {
    fakes.restore();
  });

  it('is a feedback visualization filed under Nostalgia', (): void => {
    expect(viz).toBeInstanceOf(FeedbackVisualization);
    expect(viz.name).toBe('Energy');
    expect(viz.category).toBe('Nostalgia');
  });

  it('draws its figure while there is sound', (): void => {
    analyser.spectrum = flat(255);
    viz.resize(800, 600);
    viz.draw();

    const counts: unknown[] = fakes.webgl.callsTo('drawArrays').map((call: RecordedGlCall): unknown => call.args[2]);
    expect(counts.some((count: unknown): boolean => Number(count) > QUAD_VERTICES)).toBe(true);
  });
});
