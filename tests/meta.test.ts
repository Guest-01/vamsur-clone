import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STATS } from '../src/config/balance';
import { REGISTRY, type ItemId, type WeaponId } from '../src/types';
import { WEAPONS } from '../src/content/weapons';
import { stubStorage } from './helpers';

/** A fresh MetaState singleton reading the given save. */
async function loadMeta(save?: unknown) {
  const raw = typeof save === 'string' ? save : JSON.stringify(save);
  const store = stubStorage(save === undefined ? {} : { [REGISTRY.META]: raw });
  vi.resetModules();
  return { store, ...(await import('../src/state/MetaState')) };
}

beforeEach(() => vi.unstubAllGlobals());

describe('loading a save', () => {
  it('falls back to defaults on corrupt JSON', async () => {
    const { MetaState } = await loadMeta('{not json');
    expect(MetaState.gold).toBe(0);
    expect(MetaState.isWeaponUnlocked('whip')).toBe(true);
    expect(MetaState.isWeaponUnlocked('mine')).toBe(false);
  });

  it('repairs invalid fields, keeps unlocks and prunes retired power-ups', async () => {
    const { MetaState } = await loadMeta({ gold: -5, weapons: ['mine'], powerups: { retired: 3 } });
    expect(MetaState.gold).toBe(0);
    expect(MetaState.isWeaponUnlocked('mine')).toBe(true);
    expect(MetaState.isWeaponUnlocked('whip')).toBe(true);
    expect(MetaState.getPowerupLevel('retired')).toBe(0);
  });
});

it('buying and refunding power-ups returns exactly the gold spent, and persists', async () => {
  const { MetaState, store } = await loadMeta({ gold: 1000 });
  for (let i = 0; i < 3; i++) expect(MetaState.buyPowerup('vitality')).toBe(true);
  expect(MetaState.gold).toBeLessThan(1000);

  const again = await loadMeta(store.get(REGISTRY.META)!);
  expect(again.MetaState.getPowerupLevel('vitality')).toBe(3);
  again.MetaState.refundAllPowerups();
  expect(again.MetaState.gold).toBe(1000);
});

it('refuses purchases it cannot afford', async () => {
  const { MetaState } = await loadMeta({ gold: 1 });
  expect(MetaState.buyPowerup('vitality')).toBe(false);
  expect(MetaState.unlockWeapon('mine')).toBe(false);
  expect(MetaState.gold).toBe(1);
});

it('every weapon is either a starter or purchasable', async () => {
  const { MetaState, WEAPON_UNLOCK_COST } = await loadMeta();
  for (const id of Object.keys(WEAPONS) as WeaponId[]) {
    const cost = WEAPON_UNLOCK_COST[id] ?? 0;
    expect(MetaState.isWeaponUnlocked(id) || cost > 0, id).toBe(true);
  }
});

it('recomputing stats twice does not stack bonuses', async () => {
  await loadMeta({ powerups: { vitality: 2 } });
  const { createBaseStats, recomputeStats } = await import('../src/systems/stats');
  const { CHARACTERS } = await import('../src/content/characters');
  const items = new Map<ItemId, number>([['spinach', 3], ['tome', 3]]);
  const stats = createBaseStats(CHARACTERS[0]);
  recomputeStats(stats, CHARACTERS[0], items);
  const once = { ...stats };
  recomputeStats(stats, CHARACTERS[0], items);
  expect(stats).toEqual(once);
  expect(stats.might).toBeGreaterThan(DEFAULT_STATS.might);
});
