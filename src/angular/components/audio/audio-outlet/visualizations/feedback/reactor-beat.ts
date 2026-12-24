import {BassTrigger} from './bass-trigger';
import {PaletteCycle} from './palette-cycle';

/** Chance that a hit also flashes, 0 to 1. */
const FLASH_CHANCE: number = 0.5;

/** Seconds a flash takes to fade, matching Reactor at sixty frames a second. */
const FLASH_SECONDS: number = 5 / 3;

const MS_PER_SECOND: number = 1000;

/**
 * What a heavy bass hit does to Reactor, for a feedback preset: the colours
 * jump, the spin turns round, and about half the time the frame flashes white.
 */
export class ReactorBeat {
  private readonly trigger: BassTrigger = new BassTrigger();
  private readonly cycle: PaletteCycle;

  private currentSpin: number = 1;
  private currentFlash: number = 0;
  private lastUpdate: number | null = null;

  public constructor(palette: Uint8Array) {
    this.cycle = new PaletteCycle(palette);
  }

  /** Which way to turn: 1 for the preset's own way, -1 for the other. */
  public get spin(): number {
    return this.currentSpin;
  }

  /** Strength of the white flash, 0 to 1. */
  public get flash(): number {
    return this.currentFlash;
  }

  /**
   * Moves everything on to the given moment.
   *
   * @param bins - Frequency bins for this frame
   * @param now - Current time in milliseconds
   * @returns The palette to show, which the next call overwrites
   */
  public update(bins: Uint8Array, now: number): Uint8Array {
    const seconds: number = (now - (this.lastUpdate ?? now)) / MS_PER_SECOND;
    this.lastUpdate = now;
    this.currentFlash = Math.max(0, this.currentFlash - seconds / FLASH_SECONDS);

    const hit: boolean = this.trigger.update(bins, now);
    if (hit) {
      this.currentSpin = -this.currentSpin;
      if (Math.random() < FLASH_CHANCE) this.currentFlash = 1;
    }
    return this.cycle.update(seconds, hit);
  }
}
