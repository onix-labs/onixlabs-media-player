import {StepClock} from './step-clock';

describe('StepClock', (): void => {
  it('steps every third frame without an interval', (): void => {
    const clock: StepClock = new StepClock();

    expect([1, 2, 3, 4, 5, 6].map((now: number): number => clock.due(now))).toEqual([0, 0, 1, 0, 0, 1]);
  });

  it('steps at once, then once per interval', (): void => {
    const clock: StepClock = new StepClock(50);

    expect([0, 20, 50, 70, 100].map((now: number): number => clock.due(now))).toEqual([1, 0, 1, 0, 1]);
  });

  it('catches up on a slow frame', (): void => {
    const clock: StepClock = new StepClock(50);
    clock.due(0);

    expect(clock.due(150)).toBe(3);
  });

  it('drops the backlog after a long stall', (): void => {
    const clock: StepClock = new StepClock(50);
    clock.due(0);

    expect(clock.due(60000)).toBe(4);
    expect(clock.due(60050)).toBe(1);
  });
});
