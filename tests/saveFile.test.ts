import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REGISTRY } from '../src/types';
import { stubStorage } from './helpers';

/** Fresh modules reading the given storage. */
async function boot(storage: Record<string, string> = {}) {
  const store = stubStorage(storage);
  vi.resetModules();
  const { MetaState } = await import('../src/state/MetaState');
  return { store, MetaState, ...(await import('../src/state/SaveFile')) };
}

const meta = {
  gold: 321,
  powerups: { vitality: 2 },
  consumables: { headstart: 1 },
  characters: ['cleric'],
  weapons: ['mine'],
  maxCurseCleared: 3,
};
const played = {
  [REGISTRY.META]: JSON.stringify(meta),
  [REGISTRY.BEST_TIME]: '480000',
  [REGISTRY.BEST_SCORE]: '9001',
};

beforeEach(() => vi.unstubAllGlobals());

describe('moving progress between browsers', () => {
  it('restores everything that was exported', async () => {
    const from = await boot(played);
    const original = from.currentProgress();
    const file = from.serializeProgress(original);

    const to = await boot();
    const read = to.parseProgress(file);
    if ('error' in read) throw new Error(read.error);
    expect(to.applyProgress(read.progress)).toBe(true);

    // as seen after a page reload
    const again = await boot(Object.fromEntries(to.store));
    expect(again.currentProgress()).toEqual(original);
    expect(again.MetaState.gold).toBe(321);
    expect(again.MetaState.isWeaponUnlocked('mine')).toBe(true);
    expect(again.MetaState.maxCurseCleared).toBe(3);
  });

  it('clears records the imported progress does not have', async () => {
    const fresh = await boot();
    const empty = fresh.currentProgress();
    const to = await boot(played);
    to.applyProgress(empty);
    expect(to.store.has(REGISTRY.BEST_TIME)).toBe(false);
    expect(to.currentProgress()).toEqual(empty);
  });

  it('drops a best score made under another score formula', async () => {
    const { serializeProgress, currentProgress, parseProgress } = await boot(played);
    const file = JSON.parse(serializeProgress(currentProgress()));
    const read = parseProgress(JSON.stringify({ ...file, scoreFormula: 1 }));
    expect(read).toMatchObject({ progress: { bestScore: 0, bestTimeMs: 480000 } });
  });

  it('refuses files it cannot import completely', async () => {
    const { serializeProgress, currentProgress, parseProgress } = await boot(played);
    const file = JSON.parse(serializeProgress(currentProgress()));
    const bad = [
      '{not json',
      'null',
      '[]',
      '{}',
      JSON.stringify(meta),
      JSON.stringify({ ...file, format: 2 }),
      JSON.stringify({ ...file, meta: undefined }),
      JSON.stringify({ ...file, meta: { ...meta, gold: 'lots' } }),
      JSON.stringify({ ...file, meta: { ...meta, weapons: [1] } }),
      JSON.stringify({ ...file, meta: { ...meta, powerups: { vitality: -1 } } }),
      JSON.stringify({ ...file, bestTimeMs: '9' }),
    ];
    for (const text of bad) expect(parseProgress(text), text).toHaveProperty('error');
  });

  it('keeps the current progress when the storage refuses the import', async () => {
    const { MetaState, applyProgress, currentProgress } = await boot(played);
    const next = currentProgress();
    next.meta.gold = 5;
    window.localStorage.setItem = () => {
      throw new Error('quota');
    };
    expect(applyProgress(next)).toBe(false);
    expect(MetaState.gold).toBe(321);
  });
});

describe('damaged saves', () => {
  it.each(['{"gold": 12', JSON.stringify({ ...meta, gold: null })])(
    'keeps the original of %s after the next save overwrites it',
    async (raw) => {
      const { MetaState } = await boot({ [REGISTRY.META]: raw });
      expect(MetaState.wasDamaged).toBe(true);
      MetaState.addGold(1);
      expect(MetaState.damagedOriginal()).toBe(raw);
    }
  );

  it('does not report healthy, old or missing saves', async () => {
    const healthy: Record<string, string>[] = [{}, played, { [REGISTRY.META]: '{"gold":5}' }];
    for (const storage of healthy) {
      const { MetaState } = await boot(storage);
      expect(MetaState.wasDamaged).toBe(false);
      expect(MetaState.damagedOriginal()).toBeNull();
    }
  });

  it('still reads the intact fields', async () => {
    const { MetaState } = await boot({ [REGISTRY.META]: JSON.stringify({ ...meta, gold: null }) });
    expect(MetaState.getPowerupLevel('vitality')).toBe(2);
    expect(MetaState.isCharacterUnlocked('cleric')).toBe(true);
  });
});
