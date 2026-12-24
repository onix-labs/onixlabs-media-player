import {BassTrigger} from './bass-trigger';

const SILENCE: Uint8Array = new Uint8Array(1024);
const LOUD: Uint8Array = new Uint8Array(1024).fill(255);

/** Milliseconds before a hit is allowed. */
const COOLDOWN: number = 10000;

describe('BassTrigger', (): void => {
  let trigger: BassTrigger;

  beforeEach((): void => {
    trigger = new BassTrigger();
    trigger.update(SILENCE, 0);
  });

  it('holds the first hit back for a full cooldown', (): void => {
    expect(trigger.update(LOUD, COOLDOWN - 1)).toBe(false);
    expect(trigger.update(LOUD, COOLDOWN)).toBe(true);
  });

  it('waits out the cooldown again after a hit', (): void => {
    trigger.update(LOUD, COOLDOWN);

    expect(trigger.update(LOUD, COOLDOWN * 2 - 1)).toBe(false);
    expect(trigger.update(LOUD, COOLDOWN * 2)).toBe(true);
  });

  it('waits for bass once the cooldown is over', (): void => {
    expect(trigger.update(SILENCE, COOLDOWN * 3)).toBe(false);
    expect(trigger.update(LOUD, COOLDOWN * 3 + 1)).toBe(true);
  });

  it('ignores treble', (): void => {
    expect(trigger.update(new Uint8Array(1024).fill(255, 100), COOLDOWN)).toBe(false);
  });

  it('copes with having no bins', (): void => {
    expect(trigger.update(new Uint8Array(0), COOLDOWN)).toBe(false);
  });
});
