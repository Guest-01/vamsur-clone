import Phaser from 'phaser';
import { TEXTURES } from '../../config/assets';
import { COLORS, DEPTH } from '../../config/balance';
import { CooldownBehavior, type WeaponDeps } from './WeaponBehavior';
import type { WeaponDef } from '../../types';

/** aura (sanctuary, miasma): a persistent disc that damages everything inside on a tick. */
export class AuraBehavior extends CooldownBehavior {
  private readonly aura: Phaser.GameObjects.Image;

  constructor(deps: WeaponDeps, def: WeaponDef) {
    super(deps, def);
    const p = this.ctx.player;
    this.aura = this.scene.add
      .image(p.x, p.y, TEXTURES.AURA)
      .setDepth(DEPTH.FX - 1) // under projectiles/poptext, over the player feet
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(def.projectileTint ?? COLORS.GOLD_LIGHT)
      .setAlpha(0.32);
  }

  /** Aura radius in world px for the current level. */
  private radius(): number {
    return 95 * this.area();
  }

  sync(): void {
    // texture native radius is 80px → scale so the visual matches the hit radius
    this.aura.setScale(this.radius() / 80);
  }

  update(delta: number): void {
    const p = this.ctx.player;
    this.aura.setPosition(p.x, p.y);
    // gentle alpha pulse for life
    const t = this.scene.time.now / 1000;
    this.aura.setAlpha(0.26 + Math.sin(t * 2.2) * 0.07);

    super.update(delta);
  }

  /** One damage tick. */
  protected fire(): void {
    const p = this.ctx.player;
    const dmg = this.dmg();
    const knock = this.knock();
    const slowMult = this.def.auraSlowMult;
    for (const e of this.ctx.getEnemiesInRadius(p.x, p.y, this.radius())) {
      if (!e.active) continue;
      this.ctx.damageEnemy(e, dmg, {
        knockback: knock,
        crit: this.rollCrit(),
        sourceId: this.def.id,
      });
      // Re-applied every tick, so standing in the cloud keeps the slow live;
      // the duration outlasts the tick interval so it doesn't flicker between
      // ticks (e.g. miasma — sanctuary has no auraSlowMult and repels instead).
      if (slowMult !== undefined) e.applySlow(slowMult, this.cooldown() + 100);
    }
  }
}
