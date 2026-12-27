import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RUN } from '../src/config/balance';
import { ITEMS } from '../src/content/items';
import type { UpgradeSystem as UpgradeSystemType } from '../src/systems/UpgradeSystem';
import type { ItemId, WeaponId } from '../src/types';
import { fakeContext, stubStorage } from './helpers';

let UpgradeSystem: typeof UpgradeSystemType;

beforeEach(async () => {
  stubStorage();
  vi.resetModules(); // fresh MetaState singleton
  ({ UpgradeSystem } = await import('../src/systems/UpgradeSystem'));
});

const STARTERS: WeaponId[] = ['whip', 'wand', 'knife', 'axe', 'sanctuary', 'orbit'];
const itemIds = Object.keys(ITEMS) as ItemId[];

describe('rollOptions', () => {
  it('offers distinct picks and never a locked weapon', () => {
    for (let seed = 0; seed < 200; seed++) {
      const { ctx, owned } = fakeContext(seed);
      owned.set('whip', 1);
      const options = new UpgradeSystem(ctx).rollOptions(3);
      expect(new Set(options.map((o) => o.id)).size).toBe(3);
      for (const o of options) if (o.isWeapon) expect(STARTERS).toContain(o.id);
    }
  });

  it('stops offering new weapons and items once the slots are full', () => {
    const { ctx, owned, run } = fakeContext();
    STARTERS.slice(0, RUN.MAX_WEAPONS).forEach((id) => owned.set(id, 1));
    itemIds.slice(0, RUN.MAX_ITEMS).forEach((id) => run.ownedItems.set(id, 1));
    const kinds = new Set(new UpgradeSystem(ctx).rollOptions(99).map((o) => o.kind));
    expect(kinds).not.toContain('new-weapon');
    expect(kinds).not.toContain('new-item');
    expect(kinds).toContain('level-weapon');
    expect(kinds).toContain('level-item');
  });

  it('falls back to heal and gold when everything is maxed', () => {
    const { ctx, owned, run } = fakeContext();
    STARTERS.forEach((id) => owned.set(id, 8));
    itemIds.slice(0, RUN.MAX_ITEMS).forEach((id) => run.ownedItems.set(id, ITEMS[id].maxLevel));
    const kinds = new UpgradeSystem(ctx).rollOptions(3).map((o) => o.kind);
    expect(kinds).toEqual(['heal', 'gold', 'heal']);
  });
});

it('raising max hp grants the new headroom as healing', () => {
  const { ctx, stats, player, mocks } = fakeContext();
  mocks.recomputeStats.mockImplementation(() => void (stats.maxHp += 20));
  new UpgradeSystem(ctx).apply({ kind: 'new-item', id: 'hollowHeart' } as never);
  expect(player.hp).toBe(70);
});
