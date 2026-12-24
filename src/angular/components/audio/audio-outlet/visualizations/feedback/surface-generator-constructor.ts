import type {SurfaceGenerator} from './surface-generator';

/** Builds a generator from the parameters its stage was given. */
export type SurfaceGeneratorConstructor = new (args: readonly number[]) => SurfaceGenerator;
