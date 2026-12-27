import Phaser from 'phaser';
import { TEXTURES } from '../../config/assets';
import { COLORS, DEPTH } from '../../config/balance';
import { Sound } from '../../audio/Sound';
import { CooldownBehavior } from './WeaponBehavior';

/** whip: an instant horizontal lash to the facing side (both sides at amount 2+). */
export class WhipBehavior extends CooldownBehavior {
  protected fire(): void {
    Sound.play('whoosh');
    const p = this.ctx.player;
    const n = this.count();
    const area = this.area();
    const dir = p.facing.x >= 0 ? 1 : -1;

    // Always slash the facing side; if amount >= 2 also the opposite side.
    this.slashSide(dir, area);
    if (n >= 2) this.slashSide(-dir, area);
  }

  /**
   * Flash a transient horizontal whip crack on one side and immediately damage
   * every enemy in a LONG, FLAT forward box once. The thin cord snaps straight
   * out along the facing side and flashes away — an INSTANT lash, no arc —
   * punctuated by a small tip crack. `dir` is +1 (right) or -1 (left); a signed
   * scaleX mirrors it to the left, keeping the cord's base on the player.
   */
  private slashSide(dir: number, area: number): void {
    const p = this.ctx.player;
    // Hit box geometry (all scale with area). reach is the base forward unit;
    // the box is a long, flat swath: `frontLen` deep out front, `backLen`
    // behind (point-blank forgiveness), and `halfH` tall on each side. Longer
    // and flatter than a slash so it reads as a lash (cf. the LASH texture).
    const reach = 85 * area;
    const frontLen = reach * 1.7;
    const backLen = reach * 0.15;
    const halfH = reach * 0.4;

    // ---- Visual: an INSTANT horizontal whip crack — no arc. The thin cord snaps
    // straight out along the facing side and flashes away. Origin (0, 0.5) pins
    // the cord's base (handle end) to the player; a signed scaleX (= dir) mirrors
    // it left without moving the base (the sign is fixed, so the snap-out tween
    // never crosses zero). Bone-white so it reads as a bright lash, not a flame.
    const lenScale = frontLen / 220; // LASH texture is 220px long
    const thick = 0.7 + area * 0.35; // thin cord, a touch thicker at high area
    const tint = this.def.projectileTint ?? COLORS.BONE;
    const dur = Math.max(110, this.life());

    const cord = this.scene.add
      .image(p.x, p.y, TEXTURES.LASH)
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.FX)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(tint)
      .setScale(dir * lenScale * 0.7, thick)
      .setAlpha(1);
    // Snap straight out to full length (fast), then hold bright and fade.
    this.scene.tweens.add({
      targets: cord,
      scaleX: dir * lenScale,
      duration: dur * 0.35,
      ease: 'Quad.easeOut',
    });
    this.scene.tweens.add({
      targets: cord,
      alpha: 0,
      delay: dur * 0.3,
      duration: dur * 0.7,
      ease: 'Quad.easeIn',
      onComplete: () => cord.destroy(),
    });

    // Tip crack flash: a small bright pop at the far end of the lash.
    const flash = this.scene.add
      .image(p.x + dir * frontLen * 0.92, p.y, TEXTURES.PARTICLE)
      .setDepth(DEPTH.FX)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(tint)
      .setScale(0.25 * area)
      .setAlpha(0);
    this.scene.tweens.add({
      targets: flash,
      alpha: { from: 0.9, to: 0 },
      scale: 1.3 * area,
      delay: dur * 0.15,
      duration: dur * 0.55,
      ease: 'Quad.easeOut',
      onComplete: () => flash.destroy(),
    });

    // Damage: broad-phase a bounding circle over the box, then reject anything
    // outside it. Knockback is away from the player (damageEnemy's default
    // origin), independent of the box shape.
    const boxCx = p.x + (dir * (frontLen - backLen)) / 2;
    const boxHalfW = (frontLen + backLen) / 2;
    const queryR = Math.hypot(boxHalfW, halfH);
    const enemies = this.ctx.getEnemiesInRadius(boxCx, p.y, queryR);
    const dmg = this.dmg();
    const knock = this.knock();
    for (const e of enemies) {
      if (!e.active) continue;
      const forward = (e.x - p.x) * dir; // signed distance along the lash
      if (forward < -backLen || forward > frontLen) continue;
      if (Math.abs(e.y - p.y) > halfH) continue;
      this.ctx.damageEnemy(e, dmg, { knockback: knock, crit: this.rollCrit(), sourceId: this.def.id });
    }
  }
}

/** spin (greatsword): a periodic 360° cleave around the player. */
export class SpinBehavior extends CooldownBehavior {
  /**
   * A burst radial cleave: damages every enemy within `reach` of the player at
   * once (great when surrounded), with a whirling crescent + expanding shock
   * ring. Distinct from the directional whip and from the sustained aura.
   * For 'spin' weapons, `area` is the cleave RADIUS multiplier.
   */
  protected fire(): void {
    Sound.play('spin');
    const p = this.ctx.player;
    const reach = 95 * this.area();
    const dmg = this.dmg();
    const knock = this.knock();
    const tint = this.def.projectileTint ?? COLORS.BONE;

    const enemies = this.ctx.getEnemiesInRadius(p.x, p.y, reach);
    for (const e of enemies) {
      if (!e.active) continue;
      this.ctx.damageEnemy(e, dmg, { knockback: knock, crit: this.rollCrit(), sourceId: this.def.id });
    }

    // Whirling blades: 3 crescents held out at orbit radius and spun together
    // as one group, so they sweep AROUND the player like a cyclone — a single
    // crescent spinning in place (the old version) just twirls on its own
    // axis and reads as a boomerang, not a circular slash.
    const bladeCount = 3;
    const orbitR = reach * 0.5;
    const bladeScale = (reach / 42) * 0.85;
    const cyclone = this.scene.add.container(p.x, p.y).setDepth(DEPTH.FX).setAlpha(0.95);
    for (let i = 0; i < bladeCount; i++) {
      const a = (Math.PI * 2 * i) / bladeCount;
      const blade = this.scene.add
        .image(Math.cos(a) * orbitR, Math.sin(a) * orbitR, TEXTURES.SLASH)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(tint)
        .setScale(bladeScale)
        .setRotation(a + Math.PI / 2); // tangential facing, like a sweeping sickle
      cyclone.add(blade);
    }
    this.scene.tweens.add({
      targets: cyclone,
      rotation: Math.PI * 2,
      scaleX: 1.2,
      scaleY: 1.2,
      alpha: 0,
      duration: 280,
      ease: 'Quad.easeOut',
      onComplete: () => cyclone.destroy(),
    });

    // expanding shock ring marking the cleave footprint
    const ring = this.scene.add
      .image(p.x, p.y, TEXTURES.RING)
      .setDepth(DEPTH.FX)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(tint)
      .setAlpha(0.55)
      .setScale((reach / 20) * 0.4);
    this.scene.tweens.add({
      targets: ring,
      scaleX: reach / 20,
      scaleY: reach / 20,
      alpha: 0,
      duration: 260,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });
  }
}
