import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REGISTRY } from '../src/types';
import { SCORE } from '../src/config/balance';
import { encodeSave } from '../src/state/saveCodec';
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
/** Content of a well-formed file, before encoding. */
const valid = { format: 1, scoreFormula: SCORE.FORMULA_VERSION, meta, bestTimeMs: 480000, bestScore: 9001 };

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
    const { parseProgress } = await boot();
    expect(parseProgress(encodeSave(JSON.stringify({ ...valid, scoreFormula: 1 })))).toMatchObject({
      progress: { bestScore: 0, bestTimeMs: 480000 },
    });
  });

  it('exports text that neither shows nor accepts edited values', async () => {
    const { serializeProgress, currentProgress, parseProgress } = await boot(played);
    const file = serializeProgress(currentProgress());
    expect(parseProgress(`${file}\r\n`)).toHaveProperty('progress'); // editors may add a line end
    expect(file).not.toContain('gold');
    const body = file.lastIndexOf('.') + 1;
    expect(atob(file.slice(body))).not.toContain('gold');

    for (let i = 0; i < file.length; i++) {
      const edited = file.slice(0, i) + (file[i] === 'A' ? 'B' : 'A') + file.slice(i + 1);
      // the last base64 digit can hold unused bits; then the content is unchanged
      const read = parseProgress(edited);
      if ('progress' in read) expect(read).toEqual(parseProgress(file));
    }
    expect(parseProgress(file.slice(0, -4))).toHaveProperty('error');
  });

  it('refuses files that are not intact saves with attainable values', async () => {
    const { parseProgress } = await boot(played);
    expect(parseProgress(encodeSave(JSON.stringify(valid)))).toHaveProperty('progress');

    for (const text of ['', '{not json', JSON.stringify(valid), 'VAMSUR1', 'VAMSUR1.x.y.z', 'VAMSUR1.x.한글'])
      expect(parseProgress(text), text).toHaveProperty('error');

    const badMeta = [
      { gold: 'lots' },
      { gold: 1e300 },
      { weapons: [1] },
      { powerups: { vitality: -1 } },
      { powerups: { vitality: 999 } },
      { consumables: { headstart: 50 } },
      { maxCurseCleared: 99 },
    ];
    const bad = [
      { ...valid, format: 2 },
      { ...valid, meta: undefined },
      { ...valid, bestTimeMs: '9' },
      ...badMeta.map((m) => ({ ...valid, meta: { ...meta, ...m } })),
    ];
    for (const file of bad) {
      const text = JSON.stringify(file);
      expect(parseProgress(encodeSave(text)), text).toHaveProperty('error');
    }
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
