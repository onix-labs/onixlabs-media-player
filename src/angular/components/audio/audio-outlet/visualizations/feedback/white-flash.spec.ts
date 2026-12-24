import {WhiteFlash} from './white-flash';

/** Milliseconds before a beat has its chance. */
const COOLDOWN: number = 10000;

const QUIET: number = 0.5;
const KICK: number = 1;

describe('WhiteFlash', (): void => {
  let flash: WhiteFlash;

  /** Lets the bass drop, then lands a beat at the given moment. */
  function beatAt(now: number): void {
    for (let step: number = 20; step > 0; step--) flash.hear(QUIET, now - step);
    flash.hear(KICK, now);
  }

  beforeEach((): void => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    flash = new WhiteFlash();
    flash.hear(QUIET, 0);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it('is dark before the first flash', (): void => {
    expect(flash.levelAt(0)).toBe(0);
  });

  it('waits ten seconds before the first beat that can flash', (): void => {
    beatAt(COOLDOWN - 1);

    expect(flash.levelAt(COOLDOWN - 1)).toBe(0);
  });

  it('goes fully white on the beat, not merely once the wait is over', (): void => {
    flash.hear(QUIET, COOLDOWN + 500);
    expect(flash.levelAt(COOLDOWN + 500)).toBe(0);

    beatAt(COOLDOWN + 1000);
    expect(flash.levelAt(COOLDOWN + 1000)).toBe(1);
  });

  it('holds for two seconds, then fades to nothing over three', (): void => {
    beatAt(COOLDOWN);

    expect(flash.levelAt(COOLDOWN + 2000)).toBe(1);
    expect(flash.levelAt(COOLDOWN + 3500)).toBeCloseTo(0.25, 6);
    expect(flash.levelAt(COOLDOWN + 5000)).toBe(0);
  });

  it('flashes again ten seconds later, and no sooner', (): void => {
    beatAt(COOLDOWN);
    beatAt(COOLDOWN + 9000);
    expect(flash.levelAt(COOLDOWN + 9000)).toBe(0);

    beatAt(COOLDOWN * 2);
    expect(flash.levelAt(COOLDOWN * 2)).toBe(1);
  });

  it('lets some beats pass, and waits again after each', (): void => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    beatAt(COOLDOWN);
    expect(flash.levelAt(COOLDOWN)).toBe(0);

    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    beatAt(COOLDOWN + 1000);
    expect(flash.levelAt(COOLDOWN + 1000)).toBe(0);
  });
});
