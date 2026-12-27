import { describe, expect, it } from 'vitest';
import {
  championChance,
  curseMults,
  damageScale,
  hpScale,
  MAX_CURSE,
  RUN,
  SPAWN,
  speedScale,
  xpForLevel,
} from '../src/config/balance';

describe('xpForLevel', () => {
  it('never gets cheaper as the level rises', () => {
    for (let lv = 1; lv < 100; lv++) {
      expect(xpForLevel(lv + 1), `level ${lv + 1}`).toBeGreaterThan(xpForLevel(lv));
    }
  });
});

describe('difficulty curves', () => {
  it.each([
    ['hp', hpScale],
    ['damage', damageScale],
    ['speed', speedScale],
  ])('%s starts at 1 and only climbs', (_name, scale) => {
    expect(scale(0)).toBe(1);
    for (let ms = 0; ms < RUN.SURVIVE_MS; ms += 30_000) {
      expect(scale(ms + 30_000)).toBeGreaterThan(scale(ms));
    }
  });

  it('gates champions behind 3:00, or 1:30 when cursed', () => {
    expect(championChance(179_000)).toBe(0);
    expect(championChance(180_000)).toBeGreaterThan(0);
    expect(championChance(89_000, 1)).toBe(0);
    expect(championChance(90_000, 1)).toBeGreaterThan(0);
  });
});

describe('curseMults', () => {
  it('changes nothing at curse 0', () => {
    expect(new Set(Object.values(curseMults(0)))).toEqual(new Set([1]));
  });

  it('raises every multiplier with each level', () => {
    for (let c = 0; c < MAX_CURSE; c++) {
      const lo = curseMults(c);
      const hi = curseMults(c + 1);
      for (const k of Object.keys(lo) as (keyof typeof lo)[]) expect(hi[k]).toBeGreaterThan(lo[k]);
    }
  });
});

it('the enemy pool covers the concurrent cap plus uncapped spawns', () => {
  const PARADE = 24; // RunEvents.spawnParade ignores the cap
  const BOSSES = 4; // one-shot wave bosses ignore it too
  expect(SPAWN.MAX_CONCURRENT + PARADE + BOSSES).toBeLessThanOrEqual(SPAWN.POOL_SIZE);
});
