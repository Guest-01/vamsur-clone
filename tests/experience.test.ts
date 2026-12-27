import { expect, it } from 'vitest';
import { xpForLevel } from '../src/config/balance';
import { ExperienceSystem } from '../src/systems/ExperienceSystem';
import { fakeContext } from './helpers';

it('one big gem queues one level-up per threshold and keeps the remainder', () => {
  const { ctx, run, mocks } = fakeContext();
  const xp = new ExperienceSystem(ctx);
  xp.addXp(xpForLevel(1) + xpForLevel(2) + 3);
  expect(run.level).toBe(3);
  expect(run.xp).toBe(3);
  expect(run.xpToNext).toBe(xpForLevel(3));
  expect(mocks.queueLevelUp).toHaveBeenCalledTimes(2);
});

it('applies the xp stat, the event and the curse multipliers together', () => {
  const { ctx, run, stats } = fakeContext();
  const xp = new ExperienceSystem(ctx);
  stats.xpGain = 1.2;
  run.eventXpMult = 1.5;
  run.curse = 1; // ×1.07
  xp.addXp(2);
  expect(run.xp).toBeCloseTo(2 * 1.2 * 1.5 * 1.07);
});
