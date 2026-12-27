import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../src/content/characters';
import { ENEMIES, WAVES } from '../src/content/enemies';
import { ITEMS } from '../src/content/items';
import { WEAPONS } from '../src/content/weapons';
import { RUN } from '../src/config/balance';

describe('weapons', () => {
  it.each(Object.entries(WEAPONS))('%s has a full table for every level', (id, def) => {
    expect(def.id).toBe(id);
    const tables = [
      def.damage, def.cooldownMs, def.amount, def.area, def.speed,
      def.pierce, def.durationMs, def.knockback, def.levelText,
    ];
    for (const t of tables) expect(t).toHaveLength(def.maxLevel);
  });
});

describe('items', () => {
  it.each(Object.entries(ITEMS))('%s has text for every level', (id, def) => {
    expect(def.id).toBe(id);
    expect(def.levelText).toHaveLength(def.maxLevel);
  });
});

it('characters start with a real weapon', () => {
  for (const c of CHARACTERS) expect(WEAPONS[c.startingWeaponId], c.id).toBeDefined();
});

describe('waves', () => {
  it('are sorted, start at 0 and fit inside the run', () => {
    const times = WAVES.map((w) => w.timeSec);
    expect(times[0]).toBe(0);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times[times.length - 1] * 1000).toBeLessThan(RUN.SURVIVE_MS);
  });

  it('only reference known enemies, with bosses flagged as boss or elite', () => {
    for (const w of WAVES) {
      for (const id of w.enemies) expect(ENEMIES[id], id).toBeDefined();
      if (w.bossId) expect(ENEMIES[w.bossId].isBoss || ENEMIES[w.bossId].isElite, w.bossId).toBe(true);
    }
  });
});
