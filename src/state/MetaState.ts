/**
 * MetaState — cross-run persistent progression (a "meta layer").
 *
 * Holds the banked gold, purchased power-up levels, and unlocked characters /
 * weapons, persisted to localStorage. This is infrastructure (like the registry
 * / localStorage), not an in-run gameplay module, so scenes may import it
 * directly. It is a process-wide singleton (`MetaState`).
 */
import type { CharacterId, PlayerStats, WeaponId } from '../types';
import { REGISTRY } from '../types';
import { POWERUPS, CONSUMABLES } from '../content/powerups';

export interface MetaSave {
  gold: number;
  powerups: Record<string, number>; // powerup id -> owned level
  consumables: Record<string, number>; // consumable id -> held count (0 or 1)
  characters: string[]; // unlocked character ids
  weapons: string[]; // unlocked weapon ids
  /** highest curse level beaten; -1 = base game not yet cleared */
  maxCurseCleared: number;
}

/** Unlocked from the start (the original game); the rest is shop-unlockable. */
const DEFAULT_CHARS: CharacterId[] = ['knight', 'mage', 'rogue'];
const DEFAULT_WEAPONS: WeaponId[] = ['whip', 'wand', 'knife', 'axe', 'sanctuary', 'orbit'];

/**
 * One-time gold cost to unlock the expansion characters / weapons. Nudged up
 * ~30% (chars 350→450, weapons across four tiers) so the content chase lasts a
 * few runs instead of being cleared in the first ~2: at the previous prices the
 * whole locked roster (2,500g) fell to ~1.5 runs of income, so new weapons
 * stopped gating almost immediately.
 */
export const CHAR_UNLOCK_COST: Partial<Record<CharacterId, number>> = {
  cleric: 450,
  warrior: 450,
};
export const WEAPON_UNLOCK_COST: Partial<Record<WeaponId, number>> = {
  greatsword: 200,
  spear: 200,
  runebolt: 260,
  miasma: 260,
  lightning: 330,
  boomerang: 330,
  mine: 400,
  leech: 400,
};

function defaults(): MetaSave {
  return {
    gold: 0,
    powerups: {},
    consumables: {},
    characters: [...DEFAULT_CHARS],
    weapons: [...DEFAULT_WEAPONS],
    maxCurseCleared: -1,
  };
}

/** Keep the entries of a `{id: count}` record that are whole numbers ≥ 0. */
function countsIn(v: unknown): { value: Record<string, number>; ok: boolean } {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { value: {}, ok: false };
  const all = Object.entries(v);
  const good = all.filter(([, n]) => Number.isInteger(n) && n >= 0);
  return { value: Object.fromEntries(good), ok: good.length === all.length };
}

/** Keep the strings of an id list. */
function idsIn(v: unknown): { value: string[]; ok: boolean } {
  if (!Array.isArray(v)) return { value: [], ok: false };
  const good = v.filter((id): id is string => typeof id === 'string');
  return { value: good, ok: good.length === v.length };
}

/**
 * Turn parsed JSON into a usable save. Fields that are absent (an older save)
 * take their default; fields that are present but invalid do too, and are
 * reported as `damaged` because progress was lost.
 */
export function readMetaSave(parsed: unknown): { save: MetaSave; damaged: boolean } {
  const save = defaults();
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { save, damaged: true };
  const p = parsed as Partial<Record<keyof MetaSave, unknown>>;
  let damaged = false;

  if (p.gold !== undefined) {
    if (typeof p.gold === 'number' && Number.isFinite(p.gold) && p.gold >= 0) save.gold = p.gold;
    else damaged = true;
  }
  if (p.maxCurseCleared !== undefined) {
    if (typeof p.maxCurseCleared === 'number' && p.maxCurseCleared >= -1)
      save.maxCurseCleared = Math.floor(p.maxCurseCleared);
    else damaged = true;
  }
  for (const key of ['powerups', 'consumables'] as const) {
    if (p[key] === undefined) continue;
    const { value, ok } = countsIn(p[key]);
    save[key] = value;
    if (!ok) damaged = true;
  }
  for (const key of ['characters', 'weapons'] as const) {
    if (p[key] === undefined) continue;
    const { value, ok } = idsIn(p[key]);
    // Defaults are always unlocked, even if an older save lacked them.
    save[key] = [...new Set([...value, ...save[key]])];
    if (!ok) damaged = true;
  }

  // Prune power-up ids that no longer exist (the shop list was curated down);
  // stale levels would otherwise linger in the save forever.
  for (const id of Object.keys(save.powerups)) {
    if (!POWERUPS[id]) delete save.powerups[id];
  }
  return { save, damaged };
}

class Meta {
  private data: MetaSave = defaults();
  private loaded = false;
  private damagedOnLoad = false;

  /** Lazy-load from localStorage (safe to call repeatedly). */
  load(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = window.localStorage.getItem(REGISTRY.META);
      if (raw === null) return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        /* corrupt JSON — read as damaged below */
      }
      const { save, damaged } = readMetaSave(parsed);
      this.data = save;
      if (damaged) {
        this.damagedOnLoad = true;
        // The next save() overwrites the original, so keep a copy to recover from.
        window.localStorage.setItem(REGISTRY.META_DAMAGED, raw);
      }
    } catch {
      /* unavailable storage — keep what we have */
    }
  }

  /** Returns whether the save reached the storage. */
  private save(): boolean {
    try {
      window.localStorage.setItem(REGISTRY.META, JSON.stringify(this.data));
      return true;
    } catch {
      return false; // unavailable storage
    }
  }

  /* ------------------------- backup / transfer --------------------- */

  /** Whether the stored save was unreadable (fully or partly) this session. */
  get wasDamaged(): boolean {
    this.load();
    return this.damagedOnLoad;
  }

  /** The original text of the last damaged save, or null. */
  damagedOriginal(): string | null {
    try {
      return window.localStorage.getItem(REGISTRY.META_DAMAGED);
    } catch {
      return null;
    }
  }

  /** A copy of the current progress. */
  snapshot(): MetaSave {
    this.load();
    return structuredClone(this.data);
  }

  /** Replace all progress. Returns false (and changes nothing) if it can't be stored. */
  replace(save: MetaSave): boolean {
    this.load();
    const previous = this.data;
    this.data = structuredClone(save);
    if (this.save()) return true;
    this.data = previous;
    return false;
  }

  /* ----------------------------- gold ----------------------------- */

  get gold(): number {
    this.load();
    return this.data.gold;
  }

  /** Bank gold earned during a run. */
  addGold(n: number): void {
    this.load();
    this.data.gold = Math.max(0, this.data.gold + Math.round(n));
    this.save();
  }

  /** Spend `n` gold if affordable; returns whether the purchase happened. */
  spend(n: number): boolean {
    this.load();
    if (n < 0 || this.data.gold < n) return false;
    this.data.gold -= n;
    this.save();
    return true;
  }

  /* --------------------------- power-ups -------------------------- */

  getPowerupLevel(id: string): number {
    this.load();
    return this.data.powerups[id] ?? 0;
  }

  /** Cost of the next level, or null if maxed / unknown. */
  powerupCost(id: string): number | null {
    const def = POWERUPS[id];
    if (!def) return null;
    const lvl = this.getPowerupLevel(id);
    if (lvl >= def.maxLevel) return null;
    return def.costPerLevel * (lvl + 1);
  }

  buyPowerup(id: string): boolean {
    const cost = this.powerupCost(id);
    if (cost === null) return false;
    if (!this.spend(cost)) return false;
    this.data.powerups[id] = this.getPowerupLevel(id) + 1;
    this.save();
    return true;
  }

  /** Gold returned by refunding the TOP owned level (full price), or null. */
  powerupRefund(id: string): number | null {
    const def = POWERUPS[id];
    if (!def) return null;
    const lvl = this.getPowerupLevel(id);
    if (lvl <= 0) return null;
    return def.costPerLevel * lvl; // what that level cost when bought
  }

  /** Refund one level of a power-up at full price. */
  refundPowerup(id: string): boolean {
    const refund = this.powerupRefund(id);
    if (refund === null) return false;
    this.data.powerups[id] = this.getPowerupLevel(id) - 1;
    this.data.gold += refund;
    this.save();
    return true;
  }

  /**
   * Refund EVERY owned power-up level at full price (sum of what each level
   * cost: costPerLevel × (1+2+…+level)). Returns the gold paid back.
   */
  refundAllPowerups(): number {
    this.load();
    let total = 0;
    for (const id of Object.keys(this.data.powerups)) {
      const def = POWERUPS[id];
      const lvl = this.data.powerups[id];
      if (!def || lvl <= 0) continue;
      total += (def.costPerLevel * lvl * (lvl + 1)) / 2;
      this.data.powerups[id] = 0;
    }
    if (total > 0) {
      this.data.gold += total;
      this.save();
    }
    return total;
  }

  /** Apply every owned power-up to a (base) stat block. */
  applyPowerups(stats: PlayerStats): void {
    this.load();
    for (const id of Object.keys(this.data.powerups)) {
      const def = POWERUPS[id];
      const lvl = this.data.powerups[id];
      if (def && lvl > 0) def.apply(stats, lvl);
    }
  }

  /* --------------------------- hard mode -------------------------- */

  /** Highest curse level beaten (-1 = base game not yet cleared). */
  get maxCurseCleared(): number {
    this.load();
    return this.data.maxCurseCleared;
  }

  /** Record a victory at the given curse level (raises the unlock ceiling). */
  recordVictory(curse: number): void {
    this.load();
    if (curse > this.data.maxCurseCleared) {
      this.data.maxCurseCleared = curse;
      this.save();
    }
  }

  /* -------------------------- consumables ------------------------- */

  /** Whether a one-shot consumable is currently held (waiting for a run). */
  hasConsumable(id: string): boolean {
    this.load();
    return (this.data.consumables[id] ?? 0) > 0;
  }

  /** Buy a consumable. Only one of each can be held at a time. */
  buyConsumable(id: string): boolean {
    const def = CONSUMABLES[id];
    if (!def || this.hasConsumable(id)) return false;
    if (!this.spend(def.cost)) return false;
    this.data.consumables[id] = 1;
    this.save();
    return true;
  }

  /** Consume a held consumable (called at run start). Returns whether held. */
  consumeConsumable(id: string): boolean {
    if (!this.hasConsumable(id)) return false;
    this.data.consumables[id] = 0;
    this.save();
    return true;
  }

  /* ---------------------------- unlocks --------------------------- */

  isCharacterUnlocked(id: CharacterId): boolean {
    this.load();
    return this.data.characters.includes(id);
  }
  characterUnlockCost(id: CharacterId): number | null {
    if (this.isCharacterUnlocked(id)) return null;
    return CHAR_UNLOCK_COST[id] ?? null;
  }
  unlockCharacter(id: CharacterId): boolean {
    const cost = this.characterUnlockCost(id);
    if (cost === null) return false;
    if (!this.spend(cost)) return false;
    this.data.characters.push(id);
    this.save();
    return true;
  }

  isWeaponUnlocked(id: WeaponId): boolean {
    this.load();
    return this.data.weapons.includes(id);
  }
  weaponUnlockCost(id: WeaponId): number | null {
    if (this.isWeaponUnlocked(id)) return null;
    return WEAPON_UNLOCK_COST[id] ?? null;
  }
  unlockWeapon(id: WeaponId): boolean {
    const cost = this.weaponUnlockCost(id);
    if (cost === null) return false;
    if (!this.spend(cost)) return false;
    this.data.weapons.push(id);
    this.save();
    return true;
  }

  /** Wipe all meta progress (used by a shop "reset" button if present). */
  reset(): void {
    this.data = defaults();
    this.loaded = true;
    this.save();
  }
}

export const MetaState = new Meta();
