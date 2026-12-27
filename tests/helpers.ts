import { vi } from 'vitest';
import type { GameContext, RunState, WeaponId } from '../src/types';
import { DEFAULT_STATS } from '../src/config/balance';
import { WEAPONS } from '../src/content/weapons';

/** Small deterministic PRNG (mulberry32) with the two RandomDataGenerator methods we use. */
export function seededRng(seed: number) {
  let a = seed >>> 0;
  const frac = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { frac, between: (lo: number, hi: number) => lo + Math.floor(frac() * (hi - lo + 1)) };
}

/** Replace window.localStorage; returns the backing map. */
export function stubStorage(initial: Record<string, string> = {}): Map<string, string> {
  const store = new Map(Object.entries(initial));
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  });
  return store;
}

/** The slice of GameContext the progression systems touch, with a fake weapon system. */
export function fakeContext(seed = 1) {
  const owned = new Map<WeaponId, number>();
  const stats = { ...DEFAULT_STATS };
  const run = {
    level: 1,
    xp: 0,
    xpToNext: 0,
    curse: 0,
    eventXpMult: 1,
    ownedItems: new Map(),
  } as unknown as RunState;
  const player = { hp: 50, heal: vi.fn() };
  const ctx = {
    stats,
    run,
    player,
    rng: seededRng(seed),
    events: { emit: vi.fn() },
    queueLevelUp: vi.fn(),
    addGold: vi.fn(),
    recomputeStats: vi.fn(),
    weaponSystem: {
      hasWeapon: (id: WeaponId) => owned.has(id),
      ownedCount: () => owned.size,
      getOwned: () => [...owned].map(([id, level]) => ({ id, level, def: WEAPONS[id] })),
      addWeapon: (id: WeaponId) => void owned.set(id, 1),
      levelUpWeapon: (id: WeaponId) => void owned.set(id, (owned.get(id) ?? 0) + 1),
    },
  };
  return { ctx: ctx as unknown as GameContext, owned, stats, run, player, mocks: ctx };
}

