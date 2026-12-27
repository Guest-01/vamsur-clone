import Phaser from 'phaser';
import { TEXTURES } from '../../config/assets';
import { COLORS, DEPTH } from '../../config/balance';
import { Sound } from '../../audio/Sound';
import { pickNearestTargets } from './targeting';
import { CooldownBehavior } from './WeaponBehavior';

/** leech: tether reach in px before the area multiplier */
const LEECH_BASE_RANGE = 175;
const LEECH_DEFAULT_FRAC = 0.2;

/** leech: blood tethers that damage and heal the player. */
export class LeechBehavior extends CooldownBehavior {
  /**
   * On each tick, tether up to `amount` nearest enemies within reach, damage
   * them, and restore lifestealFrac of the damage DEALT (crit included) as HP.
   */
  protected fire(): void {
    const p = this.ctx.player;
    const range = LEECH_BASE_RANGE * this.area();
    const rangeSq = range * range;
    const targets = pickNearestTargets(this.ctx, p.x, p.y, this.count());
    const dmg = this.dmg();
    const frac = this.def.lifestealFrac ?? LEECH_DEFAULT_FRAC;
    const tint = this.def.projectileTint ?? COLORS.BLOOD_LIGHT;
    const fxMs = this.life();

    let healed = 0;
    let hitAny = false;
    for (const t of targets) {
      if (!t || !t.active) continue;
      // nearest-picks are unbounded — enforce the tether's actual reach
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      if (dx * dx + dy * dy > rangeSq) continue;
      hitAny = true;
      const crit = this.rollCrit();
      // mirror damageEnemy's rounding so the drain matches the number dealt
      healed += Math.round(dmg * (crit ? this.ctx.stats.critMult : 1)) * frac;
      this.ctx.damageEnemy(t, dmg, { crit, sourceId: this.def.id });
      this.tetherFx(p.x, p.y, t.x, t.y, tint, fxMs);
    }
    if (!hitAny) return;
    Sound.play('drain');
    if (healed >= 1 && p.hp < this.ctx.stats.maxHp) p.heal(healed);
  }

  /** A blood cord snapped between player and victim (reuses the LASH sliver). */
  private tetherFx(x1: number, y1: number, x2: number, y2: number, tint: number, lifeMs: number): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const cord = this.scene.add
      .image(x1, y1, TEXTURES.LASH)
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.FX)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(tint)
      .setRotation(Math.atan2(dy, dx))
      .setScale(dist / 220, 0.55) // LASH texture is 220px long
      .setAlpha(0.9);
    this.scene.tweens.add({
      targets: cord,
      alpha: 0,
      scaleY: 0.15,
      duration: lifeMs,
      ease: 'Quad.easeIn',
      onComplete: () => cord.destroy(),
    });
    // bright pinprick where the chain bites
    const bite = this.scene.add
      .image(x2, y2, TEXTURES.PARTICLE)
      .setDepth(DEPTH.FX)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(tint)
      .setScale(0.5)
      .setAlpha(0.9);
    this.scene.tweens.add({
      targets: bite,
      scale: 1.1,
      alpha: 0,
      duration: lifeMs,
      ease: 'Quad.easeOut',
      onComplete: () => bite.destroy(),
    });
  }
}
