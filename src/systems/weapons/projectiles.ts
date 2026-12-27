import { FRAMES, TEXTURES } from '../../config/assets';
import { ENTITY_SCALE } from '../../config/balance';
import { Sound } from '../../audio/Sound';
import { pickNearestTargets } from './targeting';
import { CooldownBehavior } from './WeaponBehavior';

// One (quiet, rate-limited) sound per volley — never per projectile, or a
// high-amount build turns into machine-gun noise.

/** projectile-facing (knife, spear): a volley toward the facing direction. */
export class FacingBehavior extends CooldownBehavior {
  protected fire(): void {
    Sound.play('shoot');
    const p = this.ctx.player;
    const n = this.count();
    const spd = this.speed();
    const baseAngle = Math.atan2(p.facing.y, p.facing.x);
    // Fan the shots out when firing more than one — unless the weapon opts
    // into a spread of 0 (spear), in which case they stay dead-ahead and
    // instead line up side-by-side (see `perp`/`lineGap` below) so a multi-
    // shot volley reads as one focused thrust rather than a spray.
    const spread = this.def.volleySpreadRad ?? (n > 1 ? 0.22 : 0);
    const start = baseAngle - (spread * (n - 1)) / 2;
    const tightVolley = spread === 0 && n > 1;
    const perpX = -Math.sin(baseAngle);
    const perpY = Math.cos(baseAngle);
    const lineGap = 16;
    const lineStart = -(lineGap * (n - 1)) / 2;

    for (let k = 0; k < n; k++) {
      const ang = tightVolley ? baseAngle : start + spread * k;
      const vx = Math.cos(ang) * spd;
      const vy = Math.sin(ang) * spd;
      const off = tightVolley ? lineStart + lineGap * k : 0;
      this.projectiles.acquire()?.fire(this.ctx, {
        x: p.x + perpX * off,
        y: p.y + perpY * off,
        vx,
        vy,
        textureKey: this.def.projectileTexture ?? TEXTURES.KNIFE,
        damage: this.dmg(),
        pierce: this.pierceOf(),
        life: this.life(),
        knockback: this.knock(),
        scale: ENTITY_SCALE * this.area(),
        angle: ang,
        tint: this.def.projectileTint,
        crit: this.rollCrit(),
        sourceId: this.def.id,
      });
    }
  }
}

/** projectile-nearest (wand, runebolt): bolts aimed at the nearest enemies. */
export class NearestBehavior extends CooldownBehavior {
  protected fire(): void {
    Sound.play('shoot');
    const p = this.ctx.player;
    const n = this.count();
    const spd = this.speed();

    // Aim each bolt at a distinct nearby enemy when possible; fall back to the
    // single nearest (or the facing direction if the arena is empty).
    const targets = pickNearestTargets(this.ctx, p.x, p.y, n);

    for (let k = 0; k < n; k++) {
      const target = targets[k] ?? targets[0];
      let ang: number;
      if (target) {
        ang = Math.atan2(target.y - p.y, target.x - p.x);
      } else {
        // no enemies — spray gently around the facing direction
        const base = Math.atan2(p.facing.y, p.facing.x);
        ang = base + (k - (n - 1) / 2) * 0.3;
      }
      const vx = Math.cos(ang) * spd;
      const vy = Math.sin(ang) * spd;
      this.projectiles.acquire()?.fire(this.ctx, {
        x: p.x,
        y: p.y,
        vx,
        vy,
        textureKey: TEXTURES.BOLT,
        damage: this.dmg(),
        pierce: this.pierceOf(),
        life: this.life(),
        knockback: this.knock(),
        scale: this.area(),
        angle: ang,
        additive: true,
        tint: this.def.projectileTint,
        crit: this.rollCrit(),
        sourceId: this.def.id,
      });
    }
  }
}

/** lobbed (axe): spinning throws that arc up and fall back down. */
export class LobbedBehavior extends CooldownBehavior {
  protected fire(): void {
    Sound.play('lob');
    const p = this.ctx.player;
    const n = this.count();
    const spd = this.speed();
    const life = this.life();
    // Convert flight time into a gravity that brings the arc back to a similar
    // height by the time it expires: peak then fall. Tuned for a satisfying lob.
    const grav = 900;

    for (let k = 0; k < n; k++) {
      // alternate left/right of the facing direction, with a strong upward toss
      const dir = p.facing.x >= 0 ? 1 : -1;
      const side = n > 1 ? (k % 2 === 0 ? 1 : -1) : dir;
      const spreadX = n > 1 ? 0.5 + (k >> 1) * 0.35 : 0.7;
      const vx = side * spd * spreadX;
      const vy = -spd * (0.9 + this.ctx.rng.frac() * 0.25); // strong initial toss up

      this.projectiles.acquire()?.fire(this.ctx, {
        x: p.x,
        y: p.y,
        vx,
        vy,
        textureKey: TEXTURES.SPRITES,
        frame: FRAMES.AXE,
        damage: this.dmg(),
        pierce: this.pierceOf(),
        life,
        knockback: this.knock(),
        scale: ENTITY_SCALE * this.area(),
        spin: side * 14, // fast spin, direction matches throw side
        gravity: grav,
        tint: this.def.projectileTint,
        crit: this.rollCrit(),
        sourceId: this.def.id,
      });
    }
  }
}

/** boomerang: out and back, hitting on both passes. */
export class BoomerangBehavior extends CooldownBehavior {
  protected fire(): void {
    Sound.play('whoosh');
    const p = this.ctx.player;
    const n = this.count();
    const spd = this.speed();
    const base = Math.atan2(p.facing.y, p.facing.x);
    const spread = n > 1 ? 0.3 : 0;
    const start = base - (spread * (n - 1)) / 2;

    for (let k = 0; k < n; k++) {
      const ang = start + spread * k;
      this.projectiles.acquire()?.fire(this.ctx, {
        x: p.x,
        y: p.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        textureKey: TEXTURES.BOOMERANG,
        damage: this.dmg(),
        pierce: this.pierceOf(),
        life: this.life(),
        knockback: this.knock(),
        scale: ENTITY_SCALE * this.area() * 0.75,
        spin: 16,
        tint: this.def.projectileTint,
        crit: this.rollCrit(),
        sourceId: this.def.id,
        // turn-around range ≈ spd/1.8 px; return leg homes on the live player
        returnAccel: spd * 0.9,
      });
    }
  }
}
