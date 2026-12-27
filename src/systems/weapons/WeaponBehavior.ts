import type { GameContext, WeaponDef } from '../../types';
import type { Projectile } from '../../entities/Projectile';
import type { GroupPool } from '../GroupPool';

/** What every weapon needs from the run; built once by the WeaponSystem. */
export interface WeaponDeps {
  ctx: GameContext;
  projectiles: GroupPool<Projectile>;
}

/**
 * One owned weapon: its level, its private runtime state and how it attacks.
 * Subclasses (one per WeaponBehaviorKind, see ./index.ts) read their numbers
 * through the helpers below, which combine the level table with player stats.
 */
export abstract class WeaponBehavior {
  level = 1;
  protected readonly ctx: GameContext;
  protected readonly scene: Phaser.Scene;
  protected readonly projectiles: GroupPool<Projectile>;

  constructor(
    deps: WeaponDeps,
    readonly def: WeaponDef
  ) {
    this.ctx = deps.ctx;
    this.scene = deps.ctx.scene;
    this.projectiles = deps.projectiles;
  }

  abstract update(delta: number): void;

  /**
   * Match persistent visuals (aura size, orb count) to the current level and
   * stats. Called on acquire, on level-up and after every stat recompute.
   */
  sync(): void {}

  /* --- effective values: level table × player stats --- */

  protected dmg(): number {
    return this.def.damage[this.level - 1] * this.ctx.stats.might;
  }
  protected count(): number {
    return Math.max(1, this.def.amount[this.level - 1] + this.ctx.stats.amount);
  }
  protected speed(): number {
    return this.def.speed[this.level - 1] * this.ctx.stats.projectileSpeed;
  }
  protected area(): number {
    return this.def.area[this.level - 1] * this.ctx.stats.area;
  }
  protected cooldown(): number {
    return this.def.cooldownMs[this.level - 1] * this.ctx.stats.cooldownMult;
  }
  protected life(): number {
    return this.def.durationMs[this.level - 1];
  }
  protected knock(): number {
    return this.def.knockback[this.level - 1];
  }
  protected pierceOf(): number {
    return this.def.pierce[this.level - 1];
  }
  /** Roll a crit for a single hit using the player's crit stats. */
  protected rollCrit(): boolean {
    return this.ctx.rng.frac() < this.ctx.stats.critChance;
  }
}

/** A weapon that does one thing every `cooldown()` ms. */
export abstract class CooldownBehavior extends WeaponBehavior {
  /** ms accumulated toward the next fire */
  private timer = 0;

  protected abstract fire(): void;

  update(delta: number): void {
    const cd = this.cooldown();
    this.timer += delta;
    if (this.timer < cd) return;
    this.timer -= cd;
    this.fire();
  }
}
