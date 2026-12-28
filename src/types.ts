/**
 * Shared type contract for the whole game. This file is the single source of
 * truth for the interfaces that the gameplay systems, entities, scenes and UI
 * implement and consume. Do NOT put runtime logic here — only types + small
 * const tables (scene keys, event names).
 *
 * Phaser is imported for TYPE usage only.
 */
import type Phaser from 'phaser';

/* ------------------------------------------------------------------ */
/* Scene keys + registry keys + event names                           */
/* ------------------------------------------------------------------ */

export const SCENES = {
  BOOT: 'Boot',
  MENU: 'Menu',
  GAME: 'Game',
  UI: 'UI',
  SHOP: 'Shop',
  GAME_OVER: 'GameOver',
} as const;

/** Events emitted on the GameScene's own EventEmitter (gameScene.events). */
export const EVENTS = {
  /** {current:number, max:number} */
  HP_CHANGED: 'hp-changed',
  /** {xp:number, xpToNext:number, level:number} */
  XP_CHANGED: 'xp-changed',
  /** {level:number, options:UpgradeOption[], rerollsLeft:number} — game -> UI (gameplay is paused) */
  LEVEL_UP: 'level-up',
  /** {option:UpgradeOption} — UI -> game (player picked a card) */
  UPGRADE_CHOSEN: 'upgrade-chosen',
  /** {} — UI -> game (player spent a reroll charge on the level-up screen) */
  REROLL_REQUESTED: 'reroll-requested',
  /** {kills:number} */
  KILLS_CHANGED: 'kills-changed',
  /** {gold:number} */
  GOLD_CHANGED: 'gold-changed',
  /** {score:number} — live run score (emitted on kills + the timer cadence) */
  SCORE_CHANGED: 'score-changed',
  /** {revivesLeft:number} — game -> UI: an auto-revive fired; the GameScene is
   *  paused for the freeze beat and the UIScene resumes it (REVIVE_FREEZE_MS) */
  REVIVED: 'revived',
  /** {} — game -> UI: 8:00 survived; show the victory screen (gameplay is paused) */
  VICTORY_CHOICE: 'victory-choice',
  /** {} — UI -> game: the victory screen was dismissed; finalise the run */
  VICTORY_DECIDED: 'victory-decided',
  /** {} — UI -> game: the player gave up from the pause screen; finalise the run */
  RUN_ABANDONED: 'run-abandoned',
  /** {elapsedMs:number} emitted ~4x/sec */
  TIMER: 'timer',
  /** {owned: OwnedWeaponView[]} */
  WEAPONS_CHANGED: 'weapons-changed',
  /** {owned: OwnedItemView[]} */
  ITEMS_CHANGED: 'items-changed',
  /** {} player took damage (for HUD flash) */
  PLAYER_HIT: 'player-hit',
  /** {paused:boolean} */
  PAUSE_TOGGLED: 'pause-toggled',
  /** {victory:boolean, summary:RunSummary} */
  GAME_OVER: 'game-over',
  /** {id, name, desc, active:boolean, durationMs} — a timed run event started/ended */
  RUN_EVENT: 'run-event',
  /** {active:boolean, angle:number} — direction to the nearest OFF-SCREEN chest */
  CHEST_DIR: 'chest-dir',
} as const;

/** Phaser data-registry / scene-data keys. */
export const REGISTRY = {
  BEST_TIME: 'vs_best_time_ms',
  BEST_SCORE: 'vs_best_score',
  /** stored score-formula version; a bump wipes the now-incomparable best score
   *  exactly once at boot (see BootScene + balance.SCORE.FORMULA_VERSION) */
  SCORE_FORMULA_VER: 'vs_score_formula_ver',
  SELECTED_CHARACTER: 'vs_selected_character',
  MUTED: 'vs_muted',
  /** bus volumes, 0–1 */
  VOLUME_MUSIC: 'vs_volume_music',
  VOLUME_SFX: 'vs_volume_sfx',
  META: 'vs_meta_v1',
  /** original text of a META save that could not be read completely */
  META_DAMAGED: 'vs_meta_damaged',
  CURSE: 'vs_curse',
} as const;

/* ------------------------------------------------------------------ */
/* Player stats                                                        */
/* ------------------------------------------------------------------ */

/**
 * The complete mutable stat block for the player. Systems READ from a single
 * shared PlayerStats instance (the same object reference lives on
 * `player.stats`, `GameContext.stats`). Upgrades mutate it via
 * `GameContext.recomputeStats()`.
 */
export interface PlayerStats {
  maxHp: number;
  hpRegen: number; // hp per second
  moveSpeed: number; // px / second
  might: number; // outgoing damage multiplier (1 = 100%)
  area: number; // weapon area / size multiplier
  cooldownMult: number; // weapon cooldown multiplier, lower = faster (clamp >= 0.4)
  projectileSpeed: number; // projectile speed multiplier
  amount: number; // bonus projectile / instance count (integer, added)
  magnet: number; // pickup attraction radius in px
  armor: number; // flat damage reduction per hit
  xpGain: number; // experience multiplier
  luck: number; // rarity / drop multiplier
  critChance: number; // 0..1
  critMult: number; // crit damage multiplier
  revives: number; // number of auto-revives remaining
  dodge: number; // 0..1 chance to ignore a hit
  greed: number; // gold gain multiplier
  rerolls: number; // level-up reroll charges granted at the start of each run
}

/* ------------------------------------------------------------------ */
/* Content definitions (data). Implemented in src/content/*.ts         */
/* ------------------------------------------------------------------ */

// Closed unions: the content registries are Record<Id, Def>, so adding an id here
// without its definition (or the reverse) is a compile error.
export type WeaponId =
  | 'whip'
  | 'wand'
  | 'knife'
  | 'axe'
  | 'sanctuary'
  | 'orbit'
  | 'greatsword'
  | 'spear'
  | 'runebolt'
  | 'lightning'
  | 'boomerang'
  | 'mine'
  | 'leech'
  | 'miasma';
export type ItemId =
  | 'hollowHeart'
  | 'spinach'
  | 'boots'
  | 'tome'
  | 'candelabra'
  | 'duplicator'
  | 'attractorb'
  | 'armor'
  | 'clover'
  | 'wings'
  | 'pummarola'
  | 'hawkeye'
  | 'cruelEdge'
  | 'phantomCloak'
  | 'phoenixFeather'
  | 'greedRing'
  | 'crown';
export type CharacterId =
  | 'knight'
  | 'mage'
  | 'rogue'
  | 'cleric'
  | 'warrior';
export type EnemyId =
  | 'bat'
  | 'zombie'
  | 'skeleton'
  | 'spider'
  | 'cultist'
  | 'skull'
  | 'demon'
  | 'mimic'
  | 'reaper'
  | 'wisp'
  | 'wraith'
  | 'brute'
  | 'frostDemon'
  | 'giantSpider'
  | 'revenant'
  | 'boneLord'
  | 'demonKing';

/** How a weapon behaves. systems/weapons/index.ts maps each tag to a class. */
export type WeaponBehaviorKind =
  | 'projectile-nearest' // fires N projectiles at the nearest enemy/enemies
  | 'projectile-facing' // fires N projectiles in the player's facing direction
  | 'orbit' // N objects orbit the player, damaging on contact
  | 'aura' // persistent damaging field around the player
  | 'whip' // short-lived horizontal slash to the facing side
  | 'spin' // periodic 360° cleave hitting everything around the player
  | 'lobbed' // projectile thrown in an arc that falls on enemies
  | 'chain' // strikes random enemies, arcing to nearby ones (lightning)
  | 'boomerang' // projectile that decelerates and homes back, hitting twice
  | 'mine' // proximity traps placed at the player's feet; explode + burn
  | 'leech'; // tethers nearby enemies, damaging them and healing the player

/** Icon source: a frame index in the tiny-dungeon spritesheet, or a generated texture. */
export interface IconRef {
  /** texture key; use TEXTURES.SPRITES for the dungeon sheet, or a generated key */
  texture: string;
  /** frame index for spritesheets; -1 when the texture is a standalone generated texture */
  frame: number;
}

/** Static weapon definition + per-level stat tables (length === maxLevel). */
export interface WeaponDef {
  id: WeaponId;
  name: string;
  description: string;
  behavior: WeaponBehaviorKind;
  icon: IconRef;
  maxLevel: number;
  /** optional tint applied to this weapon's projectiles / slash / aura / orbs (0xRRGGBB) */
  projectileTint?: number;
  /**
   * Override the projectile sprite for 'projectile-facing' / 'projectile-nearest'
   * weapons (defaults to TEXTURES.KNIFE / TEXTURES.BOLT respectively). Use this
   * when a shared behavior's default sprite doesn't fit the weapon's fiction
   * (e.g. spear vs. knife).
   */
  projectileTexture?: string;
  /**
   * Override the angular fan spread (radians) used by 'projectile-facing'
   * weapons when a volley fires more than one shot. Omit to use the default
   * fan (~0.22 rad). Set to 0 for a tight parallel volley (perpendicular
   * position offset instead of an angle fan) — reads as a focused line
   * thrust rather than a spray.
   */
  volleySpreadRad?: number;
  /**
   * 'aura' only: enemies inside the radius move at this fraction of their
   * normal speed while the tick keeps re-applying it (e.g. miasma's cloud).
   * Omit for no slow (e.g. sanctuary, which repels via knockback instead).
   */
  auraSlowMult?: number;
  /**
   * 'chain' only: max px an arc may jump between enemies (scaled by area).
   * Defaults to 150 (systems/weapons/chain.ts) when omitted.
   */
  chainRange?: number;
  /**
   * 'leech' only: fraction of damage DEALT restored to the player as HP.
   * Defaults to 0.2 (systems/weapons/leech.ts) when omitted.
   */
  lifestealFrac?: number;
  /** rarity weight for showing up in level-up rolls (higher = more common) */
  weight: number;
  /** per-level base damage (before player.might) */
  damage: number[];
  /** per-level cooldown in ms (before player.cooldownMult) */
  cooldownMs: number[];
  /** per-level projectile / instance count (before player.amount) */
  amount: number[];
  /** per-level area / size multiplier (before player.area) */
  area: number[];
  /** per-level projectile speed in px/s (before player.projectileSpeed) */
  speed: number[];
  /** per-level pierce count (how many enemies a projectile passes through) */
  pierce: number[];
  /** per-level lifetime/duration in ms (auras, orbits, whips) */
  durationMs: number[];
  /** per-level knockback impulse in px/s (0 = none) */
  knockback: number[];
  /** short text describing what each level adds (UI), length maxLevel */
  levelText: string[];
}

/** Passive item: mutates PlayerStats. `apply` is called with the owned level. */
export interface ItemDef {
  id: ItemId;
  name: string;
  description: string;
  icon: IconRef;
  maxLevel: number;
  weight: number;
  /** Cumulatively mutate `stats` for the given owned level (1..maxLevel). */
  apply(stats: PlayerStats, level: number): void;
  /** short text describing each level (UI), length maxLevel */
  levelText: string[];
}

/** Permanent meta power-up bought with banked gold (applied to base stats). */
export interface PowerUpDef {
  id: string;
  name: string;
  description: string;
  icon: IconRef;
  maxLevel: number;
  /** cost of the NEXT level = costPerLevel * (currentLevel + 1) */
  costPerLevel: number;
  /** cumulatively apply this power-up's bonus for the owned level to `stats` */
  apply(stats: PlayerStats, level: number): void;
}

/**
 * One-shot shop consumable: bought with banked gold, held (max 1) until the
 * next run starts, then consumed. Its effect is hard-wired by id in GameScene
 * (no stat hook — consumables do run-setup things stats can't express).
 */
export interface ConsumableDef {
  id: string;
  name: string;
  description: string;
  icon: IconRef;
  cost: number;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  description: string;
  /** frame index in the dungeon spritesheet */
  frame: number;
  startingWeaponId: WeaponId;
  /** overrides merged over DEFAULT_STATS */
  statOverrides: Partial<PlayerStats>;
  /** one-line passive flavour shown on the select screen */
  blurb: string;
}

export type EnemyBehaviorKind = 'chase' | 'wander-chase';

export interface EnemyDef {
  id: EnemyId;
  name: string;
  frame: number;
  /** optional tint applied over the sprite (0xRRGGBB) */
  tint?: number;
  baseHp: number;
  contactDamage: number;
  moveSpeed: number; // px/s
  /** xp value of the gem dropped on death */
  xp: number;
  /** run-score points awarded for the kill (see balance.SCORE) */
  score: number;
  /** chance 0..1 to also drop a coin */
  goldChance: number;
  /** display scale multiplier applied on top of the global sprite scale */
  scale: number;
  behavior: EnemyBehaviorKind;
  /** 0..1, fraction of knockback ignored */
  knockbackResist: number;
  isBoss?: boolean;
  isElite?: boolean;
  /** randomly promoted wave spawn (see EnemySpawner.championDef) — gets a
   *  small HP bar like elites but none of the elite chest/potion drops */
  isChampion?: boolean;
}

/* ------------------------------------------------------------------ */
/* Spawner wave schedule                                               */
/* ------------------------------------------------------------------ */

export interface WaveEntry {
  /** elapsed time in seconds at which this wave becomes active */
  timeSec: number;
  /** enemy ids eligible to spawn during this wave */
  enemies: EnemyId[];
  /** target number of concurrently alive enemies */
  cap: number;
  /** seconds between spawn bursts */
  spawnIntervalSec: number;
  /** enemies per burst */
  burst: number;
  /** optional one-shot boss/elite spawn id when this wave starts */
  bossId?: EnemyId;
}

/* ------------------------------------------------------------------ */
/* Run state + summary                                                 */
/* ------------------------------------------------------------------ */

export type PickupType = 'xp' | 'health' | 'gold' | 'magnet' | 'chest';

export interface RunState {
  characterId: CharacterId;
  elapsedMs: number;
  level: number;
  xp: number; // xp accumulated toward the next level
  xpToNext: number;
  kills: number;
  gold: number;
  /** accumulated per-enemy kill score (one term of the run score) */
  killScore: number;
  /** the 8:00 mark was survived — the run is won and ends here
   *  (see GameScene.onVictoryReached) */
  victoryAchieved: boolean;
  /** auto-revives consumed this run. `stats.revives` is rebuilt from the
   *  definitions on every recompute, so spent charges must be re-subtracted
   *  or level-ups would silently refund them (infinite revives). */
  revivesUsed: number;
  /** owned passive items -> level */
  ownedItems: Map<ItemId, number>;
  /** level-up reroll charges remaining this run (seeded from stats.rerolls) */
  rerollsLeft: number;
  /** curse contract level chosen for this run (0 = none; see curseMults) */
  curse: number;
  /** timed-run-event multipliers/bonuses (managed by systems/RunEvents) */
  eventGoldMult: number;
  eventXpMult: number;
  /** spawn-interval divisor while a surge event is active (1 = normal) */
  eventSpawnRate: number;
  /** flat bonus to the wave's concurrent-enemy cap while surging */
  eventCapBonus: number;
  /** cumulative damage dealt per weapon id (for the end-of-run stats) */
  damageByWeapon: Map<WeaponId, number>;
  gameOver: boolean;
  victory: boolean;
}

export interface RunSummary {
  characterId: CharacterId;
  timeMs: number;
  level: number;
  kills: number;
  gold: number;
  victory: boolean;
  /** the player gave up from the pause screen (counts as a defeat) */
  abandoned: boolean;
  /** curse contract level this run was played at (0 = none) */
  curse: number;
  /** final run score (already curse-multiplied; see balance.SCORE) */
  score: number;
  scoreBreakdown: ScoreBreakdown;
  weapons: OwnedWeaponView[];
  items: OwnedItemView[];
  /** per-weapon total damage, sorted descending (end-of-run chart) */
  weaponDamage: WeaponDamageView[];
}

/** The pre-multiplier terms of the final score (results-screen detail line). */
export interface ScoreBreakdown {
  timePts: number;
  killPts: number;
  levelPts: number;
  victoryPts: number;
  curseMult: number;
}

export interface WeaponDamageView {
  id: WeaponId;
  name: string;
  icon: IconRef;
  total: number;
}

export interface OwnedWeaponView {
  id: WeaponId;
  level: number;
  maxLevel: number;
  icon: IconRef;
  name: string;
}

export interface OwnedItemView {
  id: ItemId;
  level: number;
  maxLevel: number;
  icon: IconRef;
  name: string;
}

/* ------------------------------------------------------------------ */
/* Level-up choices                                                    */
/* ------------------------------------------------------------------ */

export type UpgradeKind =
  | 'new-weapon'
  | 'level-weapon'
  | 'new-item'
  | 'level-item'
  | 'heal'
  | 'gold';

export interface UpgradeOption {
  id: WeaponId | ItemId | 'heal' | 'gold';
  kind: UpgradeKind;
  name: string;
  description: string;
  icon: IconRef;
  /** resulting level for weapon/item, or the amount for heal/gold */
  level: number;
  maxLevel: number;
  isWeapon: boolean;
  /** border colour by rarity tier (0xRRGGBB) */
  rarityColor: number;
  /** "Lv 2" style tag, or "NEW" */
  tag: string;
}

/* ------------------------------------------------------------------ */
/* Entity structural types (avoid importing concrete classes here)     */
/* ------------------------------------------------------------------ */

/** Extra members the Player class adds on top of an Arcade Sprite. */
export interface PlayerLike {
  stats: PlayerStats;
  /** unit-ish vector of the last meaningful movement (defaults to {1,0}) */
  facing: Phaser.Math.Vector2;
  hp: number;
  isAlive: boolean;
  takeDamage(amount: number): void;
  heal(amount: number): void;
}
export type PlayerSprite = Phaser.Physics.Arcade.Sprite & PlayerLike;

/** Extra members the Enemy class adds on top of an Arcade Sprite. */
export interface EnemyLike {
  def: EnemyDef;
  hp: number;
  maxHp: number;
  /**
   * Increments every time this pooled instance is (re)spawned. Systems that
   * key per-enemy state on the sprite reference (e.g. orbit re-hit cooldowns)
   * must compare this to detect the instance being recycled as a new enemy.
   */
  spawnGen: number;
  /** apply damage; `from` is the hit source position for knockback direction */
  takeDamage(amount: number, from?: { x: number; y: number }, knockback?: number): void;
  /** apply a temporary move-speed multiplier (e.g. miasma's slowing cloud) */
  applySlow(mult: number, durationMs: number): void;
}
export type EnemySprite = Phaser.Physics.Arcade.Sprite & EnemyLike;

/** Extra members the Pickup class adds. */
export interface PickupLike {
  pickupType: PickupType;
  value: number;
}
export type PickupSprite = Phaser.Physics.Arcade.Sprite & PickupLike;

/* ------------------------------------------------------------------ */
/* System interfaces                                                   */
/* ------------------------------------------------------------------ */

export interface IWeaponSystem {
  /** add a brand new weapon at level 1; returns false if already owned. */
  addWeapon(id: WeaponId): boolean;
  levelUpWeapon(id: WeaponId): void;
  /** re-sync persistent visuals (orb count, aura size) after stats change */
  refreshPersistent(): void;
  hasWeapon(id: WeaponId): boolean;
  getLevel(id: WeaponId): number; // 0 if not owned
  ownedCount(): number;
  getOwned(): Array<{ id: WeaponId; level: number; def: WeaponDef }>;
  update(time: number, delta: number): void;
}

export interface IExperienceSystem {
  /** add raw xp (xpGain multiplier applied internally); may queue level-ups. */
  addXp(amount: number): void;
  xpForLevel(level: number): number;
}

export interface IUpgradeSystem {
  /** roll up to `count` distinct upgrade options for the level-up screen. */
  rollOptions(count: number): UpgradeOption[];
  /** apply a chosen option (adds/levels weapon or item, heals, etc.). */
  apply(option: UpgradeOption): void;
  /** snapshot of owned passive items for the HUD tray / run summary. */
  getItemViews(): OwnedItemView[];
}

export interface IEnemySpawner {
  update(time: number, delta: number): void;
}

/* ------------------------------------------------------------------ */
/* GameContext — the integration glue passed into every system/entity  */
/* ------------------------------------------------------------------ */

/**
 * Built by the GameScene and handed to every system & entity so they never
 * import each other directly. Holds shared object references, query helpers
 * and mutation actions.
 */
export interface GameContext {
  scene: Phaser.Scene; // the GameScene
  player: PlayerSprite;
  enemies: Phaser.Physics.Arcade.Group;
  projectiles: Phaser.Physics.Arcade.Group;
  pickups: Phaser.Physics.Arcade.Group;
  /** live, shared with player.stats; mutated by recomputeStats() */
  stats: PlayerStats;
  run: RunState;
  /** the GameScene's own event emitter (also used for UI <-> game comms) */
  events: Phaser.Events.EventEmitter;
  rng: Phaser.Math.RandomDataGenerator;

  // --- systems (assigned by GameScene right after construction) ---
  weaponSystem: IWeaponSystem;
  experienceSystem: IExperienceSystem;
  upgradeSystem: IUpgradeSystem;

  // --- queries ---
  getNearestEnemy(x: number, y: number, maxDist?: number): EnemySprite | null;
  getEnemiesInRadius(x: number, y: number, radius: number): EnemySprite[];

  // --- actions ---
  damageEnemy(
    enemy: EnemySprite,
    amount: number,
    opts?: { knockback?: number; crit?: boolean; sourceId?: WeaponId }
  ): void;
  spawnXpGem(x: number, y: number, value: number): void;
  spawnPickup(x: number, y: number, type: PickupType, value?: number): void;
  addXp(amount: number): void;
  addGold(amount: number): void;
  /** count a kill; `def` carries the per-enemy score value */
  addKill(def: EnemyDef): void;
  /** recompute player stats from character base + owned items */
  recomputeStats(): void;
  /** called once per level gained; GameScene queues + shows the choice UI */
  queueLevelUp(): void;
  shakeCamera(intensity?: number, durationMs?: number): void;
  /** spawn floating combat text (damage numbers, etc.) */
  popText(x: number, y: number, text: string, color?: number): void;

  // --- pooled one-shot FX (shared persistent emitters owned by GameScene) ---
  /** small spark burst at a hit point */
  hitSparkAt(x: number, y: number): void;
  /** dust/blood poof where a regular enemy died (bosses add their own beat) */
  deathPoofAt(x: number, y: number): void;
  /** single idle twinkle on a gem (no-op off screen) */
  sparkleAt(x: number, y: number): void;
  /** tinted collect pop where a pickup was grabbed */
  collectBurstAt(x: number, y: number, tint: number, quantity?: number): void;
}
