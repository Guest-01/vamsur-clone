import type {
  GameContext,
  IWeaponSystem,
  WeaponId,
  WeaponDef,
  OwnedWeaponView,
  EnemySprite,
} from '../types';
import { EVENTS } from '../types';
import { WEAPONS } from '../content/weapons';
import { Projectile } from '../entities/Projectile';
import { GroupPool } from './GroupPool';
import { createBehavior } from './weapons';
import type { WeaponBehavior, WeaponDeps } from './weapons/WeaponBehavior';

/**
 * Tracks the owned weapons and their levels, drives them each frame, and routes
 * projectile↔enemy overlap to Projectile.hit (pierce-aware, one hit per enemy).
 *
 * How each weapon attacks lives in ./weapons/, one class per behavior kind.
 */
export class WeaponSystem implements IWeaponSystem {
  private readonly ctx: GameContext;
  private readonly deps: WeaponDeps;
  /** ordered map of owned weapons */
  private readonly owned = new Map<WeaponId, WeaponBehavior>();

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    this.deps = {
      ctx,
      projectiles: new GroupPool(ctx.projectiles, () => new Projectile(ctx.scene)),
    };
    ctx.scene.physics.add.overlap(
      ctx.projectiles,
      ctx.enemies,
      this.onProjectileHit,
      undefined,
      this
    );
  }

  /* -------------------------------------------------------------- */
  /* IWeaponSystem queries                                          */
  /* -------------------------------------------------------------- */

  hasWeapon(id: WeaponId): boolean {
    return this.owned.has(id);
  }

  getLevel(id: WeaponId): number {
    return this.owned.get(id)?.level ?? 0;
  }

  ownedCount(): number {
    return this.owned.size;
  }

  getOwned(): Array<{ id: WeaponId; level: number; def: WeaponDef }> {
    return Array.from(this.owned, ([id, w]) => ({ id, level: w.level, def: w.def }));
  }

  /** Emit WEAPONS_CHANGED with the lightweight view list for the HUD. */
  private emitChanged(): void {
    const owned: OwnedWeaponView[] = this.getOwned().map(({ id, level, def }) => ({
      id,
      level,
      maxLevel: def.maxLevel,
      icon: def.icon,
      name: def.name,
    }));
    this.ctx.events.emit(EVENTS.WEAPONS_CHANGED, { owned });
  }

  /* -------------------------------------------------------------- */
  /* Acquire / level / update                                       */
  /* -------------------------------------------------------------- */

  addWeapon(id: WeaponId): boolean {
    if (this.owned.has(id)) return false;
    const weapon = createBehavior(this.deps, WEAPONS[id]);
    this.owned.set(id, weapon);
    weapon.sync();
    this.emitChanged();
    return true;
  }

  levelUpWeapon(id: WeaponId): void {
    const weapon = this.owned.get(id);
    if (!weapon) return;
    if (weapon.level < weapon.def.maxLevel) weapon.level++;
    weapon.sync();
    this.emitChanged();
  }

  /**
   * Orb count and aura/orb size are baked into sprites but derive from
   * stats.amount / stats.area, so every stat recompute has to re-sync them.
   */
  refreshPersistent(): void {
    this.owned.forEach((w) => w.sync());
  }

  update(_time: number, delta: number): void {
    this.owned.forEach((w) => w.update(delta));
  }

  /* -------------------------------------------------------------- */
  /* Overlap callback (projectile ↔ enemy)                          */
  /* -------------------------------------------------------------- */

  private onProjectileHit: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (
    projObj,
    enemyObj
  ) => {
    const proj = projObj as Projectile;
    const enemy = enemyObj as EnemySprite;
    if (!proj.active || !enemy.active) return;
    proj.hit(enemy);
  };
}
