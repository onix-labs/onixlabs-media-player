/**
 * @fileoverview Visualization module exports and factory function.
 *
 * This is the main entry point for the visualization system. It exports:
 * - All visualization classes for direct use
 * - The base classes (Visualization, Canvas2DVisualization, WebGLVisualization)
 * - Type definitions (VisualizationType, VisualizationConfig)
 * - Factory function (createVisualization) for type-safe instantiation
 * - VISUALIZATION_TYPES array for cycling through available visualizations
 *
 * Available visualizations:
 * - bars: Classic frequency spectrum bars (green-yellow-red gradient)
 * - waveform: Oscilloscope-style waveform with LCD ghosting effect
 * - tunnel: Hypnotic tunnel/vortex effect
 * - neon: Glowing neon ring visualization
 * - pulsar: Pulsing concentric rings with curved waveforms (nostalgia category)
 * - water: Reactor - concentric tower wrapped in frequency rings (signature category)
 * - spotlight: Spotlight - concentric tower wrapped in counter-spinning rings (signature category)
 * - singularity: Singularity - a split waveform bent like a lens by waves rolling out from the centre (signature category)
 * - hallucia: Hallucia - spectral differential rotation field winding bands into spirals (nostalgia category)
 * - scribble, galaxy, lightning, dot-plane, strawberryaid: figures drawn into the feedback engine (nostalgia category)
 * - ambience-zoom, ambience-stretch, ambience-ripple: Twirl, Warp and Ripple,
 *   the three feedback warps, filed under Nostalgia. Their ids are older than
 *   the category and are kept so saved settings still resolve
 *
 * @module app/components/audio/audio-outlet/visualizations
 */

export {Visualization, Canvas2DVisualization, WebGLVisualization} from './visualization';
export type {VisualizationConfig} from './visualization';
export {AnalyzerVisualization} from './analyzer-visualization';
export {ClassicVisualization} from './classic-visualization';
export {PlasmaVisualization} from './plasma-visualization';
export {NeonVisualization} from './neon-visualization';
export {PulsarVisualization} from './pulsar-visualization';
export {ReactorVisualization} from './reactor-visualization';
export {InfinityVisualization} from './infinity-visualization';
export {OnixVisualization} from './onix-visualization';
export {ModernVisualization} from './modern-visualization';
export {SpotlightVisualization} from './spotlight-visualization';
export {SingularityVisualization} from './singularity-visualization';
export {HalluciaVisualization} from './hallucia-visualization';
export {BlankVisualization} from './blank-visualization';
export {LogoVisualization} from './logo-visualization';
export {AlbumArtVisualization} from './album-art-visualization';
export {HawkingVisualization} from './hawking-visualization';
export {
  AmbienceTwirlVisualization,
  AmbienceWarpVisualization,
} from './ambience-visualization';
export {FeedbackVisualization} from './feedback-engine';
export {ScribbleVisualization} from './scribble-visualization';
export {GalaxyVisualization} from './galaxy-visualization';
export {LightningVisualization} from './lightning-visualization';
export {DotPlaneVisualization} from './dot-plane-visualization';
export {StrawberryaidVisualization} from './strawberryaid-visualization';
export {RippleVisualization, RIPPLE_TYPE, RIPPLE_METADATA} from './ripple-visualization';

import {Visualization, VisualizationConfig} from './visualization';
import {AnalyzerVisualization} from './analyzer-visualization';
import {ClassicVisualization} from './classic-visualization';
import {PlasmaVisualization} from './plasma-visualization';
import {NeonVisualization} from './neon-visualization';
import {PulsarVisualization} from './pulsar-visualization';
import {ReactorVisualization} from './reactor-visualization';
import {InfinityVisualization} from './infinity-visualization';
import {OnixVisualization} from './onix-visualization';
import {ModernVisualization} from './modern-visualization';
import {SpotlightVisualization} from './spotlight-visualization';
import {SingularityVisualization} from './singularity-visualization';
import {HalluciaVisualization} from './hallucia-visualization';
import {BlankVisualization} from './blank-visualization';
import {LogoVisualization} from './logo-visualization';
import {AlbumArtVisualization} from './album-art-visualization';
import {HawkingVisualization} from './hawking-visualization';
import {
  AmbienceTwirlVisualization,
  AmbienceWarpVisualization,
} from './ambience-visualization';
import {ScribbleVisualization} from './scribble-visualization';
import {GalaxyVisualization} from './galaxy-visualization';
import {LightningVisualization} from './lightning-visualization';
import {DotPlaneVisualization} from './dot-plane-visualization';
import {StrawberryaidVisualization} from './strawberryaid-visualization';
import {RippleVisualization, RIPPLE_TYPE, RIPPLE_METADATA} from './ripple-visualization';

/**
 * Map of visualization types to their constructor classes.
 * Used by the factory function to instantiate visualizations.
 */
const VISUALIZATION_CONSTRUCTORS: Record<string, new (config: VisualizationConfig) => Visualization> = {
  [RIPPLE_TYPE]: RippleVisualization,
  bars: AnalyzerVisualization,
  waveform: ClassicVisualization,
  tunnel: PlasmaVisualization,
  neon: NeonVisualization,
  pulsar: PulsarVisualization,
  water: ReactorVisualization,
  infinity: InfinityVisualization,
  onix: OnixVisualization,
  modern: ModernVisualization,
  spotlight: SpotlightVisualization,
  singularity: SingularityVisualization,
  hallucia: HalluciaVisualization,
  scribble: ScribbleVisualization,
  galaxy: GalaxyVisualization,
  lightning: LightningVisualization,
  'dot-plane': DotPlaneVisualization,
  strawberryaid: StrawberryaidVisualization,
  hawking: HawkingVisualization,
  'ambience-zoom': AmbienceTwirlVisualization,
  'ambience-stretch': AmbienceWarpVisualization,
  blank: BlankVisualization,
  logo: LogoVisualization,
  'album-art': AlbumArtVisualization,
};

/**
 * Metadata for each visualization type (name and category).
 * Used to display visualization info without creating an instance.
 */
export const VISUALIZATION_METADATA: Record<string, {name: string; category: string}> = {
  [RIPPLE_METADATA.id]: {name: RIPPLE_METADATA.name, category: RIPPLE_METADATA.category},
  bars: {name: 'Analyzer', category: 'Bars & Waves'},
  waveform: {name: 'Classic', category: 'Bars & Waves'},
  tunnel: {name: 'Plasma', category: 'Bars & Waves'},
  neon: {name: 'Neon', category: 'Bars & Waves'},
  pulsar: {name: 'Pulsar', category: 'Nostalgia'},
  water: {name: 'Reactor', category: 'Signature'},
  infinity: {name: 'Infinity', category: 'Bars & Waves'},
  onix: {name: 'Onix', category: 'Bars & Waves'},
  modern: {name: 'Modern', category: 'Bars & Waves'},
  spotlight: {name: 'Spotlight', category: 'Signature'},
  singularity: {name: 'Singularity', category: 'Signature'},
  hallucia: {name: 'Hallucia', category: 'Nostalgia'},
  scribble: {name: 'Scribble', category: 'Nostalgia'},
  galaxy: {name: 'Galaxy', category: 'Nostalgia'},
  lightning: {name: 'Lightning', category: 'Nostalgia'},
  'dot-plane': {name: 'Dot Plane', category: 'Nostalgia'},
  strawberryaid: {name: 'Strawberryaid', category: 'Nostalgia'},
  hawking: {name: 'Hawking', category: 'Bars & Waves'},
  'ambience-zoom': {name: 'Twirl', category: 'Nostalgia'},
  'ambience-stretch': {name: 'Warp', category: 'Nostalgia'},
  blank: {name: 'Blank', category: 'Simple'},
  logo: {name: 'Logo', category: 'Simple'},
  'album-art': {name: 'Album Art', category: 'Simple'},
};

/**
 * Factory function to create a visualization instance.
 *
 * This provides a type-safe way to instantiate visualizations by type
 * string rather than importing specific classes.
 *
 * @param type - The visualization type to create
 * @param config - Configuration with canvas and analyser node
 * @returns A new visualization instance
 * @throws Error if the type is unknown
 *
 * @example
 * const viz = createVisualization('bars', {
 *   canvas: canvasElement,
 *   analyser: audioAnalyserNode
 * });
 * viz.resize(800, 600);
 * viz.draw();
 */
export function createVisualization(type: string, config: VisualizationConfig): Visualization {
  // An own-property check: a plain lookup also finds inherited keys, so
  // 'constructor' would resolve to Object and be instantiated.
  if (!Object.hasOwn(VISUALIZATION_CONSTRUCTORS, type)) {
    throw new Error(`Unknown visualization type: ${type}`);
  }
  const Constructor: new (config: VisualizationConfig) => Visualization = VISUALIZATION_CONSTRUCTORS[type];
  return new Constructor(config);
}

/** The entries filed under Nostalgia, in the order they are listed. */
const NOSTALGIA_TYPES: readonly string[] =
  [
    'ambience-zoom', 'ambience-stretch', RIPPLE_TYPE, 'pulsar', 'hallucia',
    'scribble', 'galaxy', 'lightning', 'dot-plane', 'strawberryaid',
  ];

/**
 * Array of all available visualization types, sorted by category.
 * Used for cycling through visualizations with next/previous.
 *
 * Categories (in order):
 * - Bars & Waves: bars, waveform, modern, tunnel, infinity, neon, hawking, onix
 * - Signature: water (Reactor), spotlight, singularity
 * - Nostalgia: twirl, warp, ripple, pulsar, hallucia, scribble, galaxy, lightning, dot-plane, strawberryaid
 * - Simple: blank, logo, album-art
 */
export const VISUALIZATION_TYPES: string[] = [
  // Bars & Waves
  'bars', 'waveform', 'modern', 'tunnel', 'infinity', 'neon', 'hawking', 'onix',
  // Signature
  'water', 'spotlight', 'singularity',
  // Nostalgia
  ...NOSTALGIA_TYPES,
  // Simple
  'blank', 'logo', 'album-art',
];

/** A single selectable visualization option (type value + display name). */
export interface VisualizationOption {
  /** The visualization type value */
  readonly value: string;
  /** Human-readable display name */
  readonly name: string;
}

/** A group of visualization options sharing a category (e.g. Bars, Waves). */
export interface VisualizationGroup {
  /** The category label */
  readonly category: string;
  /** The options within this category */
  readonly options: readonly VisualizationOption[];
}

/**
 * Visualization options grouped by category, in {@link VISUALIZATION_TYPES}
 * order. Derived from the type list and metadata so new visualizations appear
 * automatically. Used to populate the grouped visualization select dropdown.
 */
export const VISUALIZATION_GROUPS: readonly VisualizationGroup[] = ((): readonly VisualizationGroup[] => {
  const groups: {category: string; options: VisualizationOption[]}[] = [];
  for (const value of VISUALIZATION_TYPES) {
    const metadata: {name: string; category: string} = VISUALIZATION_METADATA[value];
    let group: {category: string; options: VisualizationOption[]} | undefined =
      groups.find((g: {category: string}): boolean => g.category === metadata.category);
    if (!group) {
      group = {category: metadata.category, options: []};
      groups.push(group);
    }
    group.options.push({value, name: metadata.name});
  }
  return groups;
})();
