import {ReactorBeat} from './reactor-beat';

const RED: Uint8Array = Uint8Array.of(255, 0, 0);
const LOUD: Uint8Array = new Uint8Array(1024).fill(255);

/** Milliseconds before a hit is allowed. */
const COOLDOWN: number = 10000;

describe('ReactorBeat', (): void => {
  let beat: ReactorBeat;

  beforeEach((): void => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    beat = new ReactorBeat(RED);
    beat.update(LOUD, 0);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it('leaves everything alone before the first hit', (): void => {
    expect(beat.spin).toBe(1);
    expect(beat.flash).toBe(0);
  });

  it('turns the spin round on every hit', (): void => {
    beat.update(LOUD, COOLDOWN);
    expect(beat.spin).toBe(-1);

    beat.update(LOUD, COOLDOWN * 2);
    expect(beat.spin).toBe(1);
  });

  it('jumps the colours on a hit', (): void => {
    beat.update(LOUD, COOLDOWN);

    // By now the red has faded and the hue is well into the greens.
    const [red, green]: Uint8Array = beat.update(LOUD, COOLDOWN + 4000);
    expect(red).toBe(0);
    expect(green).toBe(255);
  });

  it('flashes, then fades within two seconds', (): void => {
    beat.update(LOUD, COOLDOWN);
    expect(beat.flash).toBe(1);

    beat.update(LOUD, COOLDOWN + 1000);
    expect(beat.flash).toBeCloseTo(0.4, 6);

    beat.update(LOUD, COOLDOWN + 2000);
    expect(beat.flash).toBe(0);
  });

  it('does not flash on every hit', (): void => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);

    beat.update(LOUD, COOLDOWN);

    expect(beat.spin).toBe(-1);
    expect(beat.flash).toBe(0);
  });
});
