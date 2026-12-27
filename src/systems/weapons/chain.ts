import Phaser from 'phaser';
import type { EnemySprite } from '../../types';
import { TEXTURES } from '../../config/assets';
import { DEPTH } from '../../config/balance';
import { Sound } from '../../audio/Sound';
import { CooldownBehavior } from './WeaponBehavior';

/** chain lightning: initial strike search radius around the player */
const CHAIN_STRIKE_RANGE = 340;
const CHAIN_DEFAULT_RANGE = 150;

/** chain (lightning): random sky strikes that arc to nearby enemies. */
export class ChainBehavior extends CooldownBehavior {
  /**
   * Drops a sky bolt on up to `amount` RANDOM enemies near the player, then
   * arcs from each one to the nearest not-yet-struck enemy within chainRange,
   * up to `pierce` jumps. The whole volley shares one "struck" set so multiple
   * bolts spread across the horde instead of stacking on the same target.
   */
  protected fire(): void {
    const p = this.ctx.player;
    const strikes = this.count();
    const jumps = this.pierceOf();
    const dmg = this.dmg();
    const knock = this.knock();
    const area = this.area();
    const tint = this.def.projectileTint ?? 0xffe45a;
    const chainR = (this.def.chainRange ?? CHAIN_DEFAULT_RANGE) * area;
    const fxMs = this.life();

    const candidates = this.ctx.getEnemiesInRadius(p.x, p.y, CHAIN_STRIKE_RANGE);
    if (candidates.length === 0) return; // dud cast on an empty field

    Sound.play('zap');
    const struck = new Set<EnemySprite>();
    for (let s = 0; s < strikes; s++) {
      // random un-struck strike head; a few random probes, then a linear scan
      let head: EnemySprite | null = null;
      for (let tries = 0; tries < 8 && !head; tries++) {
        const e = candidates[this.ctx.rng.between(0, candidates.length - 1)];
        if (e.active && !struck.has(e)) head = e;
      }
      if (!head) {
        for (const e of candidates) {
          if (e.active && !struck.has(e)) {
            head = e;
            break;
          }
        }
      }
      if (!head) break; // everything in reach is already struck

      // the opening bolt drops out of the sky onto the strike head
      this.lightningFx(head.x, head.y - 240, head.x, head.y, tint, fxMs);
      let cur: EnemySprite = head;
      for (let j = 0; j <= jumps; j++) {
        struck.add(cur);
        this.strikeFlash(cur.x, cur.y, area, tint, fxMs);
        this.ctx.damageEnemy(cur, dmg, { knockback: knock, crit: this.rollCrit(), sourceId: this.def.id });
        if (j === jumps) break;
        const next = this.nearestUnstruck(cur.x, cur.y, chainR, struck);
        if (!next) break;
        this.lightningFx(cur.x, cur.y, next.x, next.y, tint, fxMs);
        cur = next;
      }
    }
  }

  /** Nearest active enemy to (x,y) within maxDist that isn't in `struck`. */
  private nearestUnstruck(
    x: number,
    y: number,
    maxDist: number,
    struck: Set<EnemySprite>
  ): EnemySprite | null {
    const children = this.ctx.enemies.getChildren();
    let best: EnemySprite | null = null;
    let bestD2 = maxDist * maxDist;
    for (let i = 0; i < children.length; i++) {
      const e = children[i] as EnemySprite;
      if (!e.active || struck.has(e)) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = e;
      }
    }
    return best;
  }

  /** A jagged additive lightning bolt between two points, faded then freed. */
  private lightningFx(x1: number, y1: number, x2: number, y2: number, tint: number, lifeMs: number): void {
    const g = this.scene.add.graphics().setDepth(DEPTH.FX).setBlendMode(Phaser.BlendModes.ADD);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const px = -dy / len; // perpendicular unit for the zig-zag jitter
    const py = dx / len;

    const segs = 6;
    const pts: number[] = [x1, y1];
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      // jitter is widest mid-bolt, pinched at both endpoints
      const amp = len * 0.09 * (1 - Math.abs(t - 0.5) * 1.2);
      const off = (this.ctx.rng.frac() * 2 - 1) * amp;
      pts.push(x1 + dx * t + px * off, y1 + dy * t + py * off);
    }
    pts.push(x2, y2);

    const stroke = (width: number, color: number, alpha: number): void => {
      g.lineStyle(width, color, alpha);
      g.beginPath();
      g.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
      g.strokePath();
    };
    stroke(7, tint, 0.35); // outer glow
    stroke(2.5, 0xffffff, 1); // hot core
    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      duration: lifeMs,
      ease: 'Quad.easeIn',
      onComplete: () => g.destroy(),
    });
  }

  /** Small additive impact pop where a bolt lands. */
  private strikeFlash(x: number, y: number, area: number, tint: number, lifeMs: number): void {
    const flash = this.scene.add
      .image(x, y, TEXTURES.PARTICLE)
      .setDepth(DEPTH.FX)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(tint)
      .setScale(0.8 * area)
      .setAlpha(0.9);
    this.scene.tweens.add({
      targets: flash,
      scale: 2.2 * area,
      alpha: 0,
      duration: lifeMs + 60,
      ease: 'Quad.easeOut',
      onComplete: () => flash.destroy(),
    });
  }
}
