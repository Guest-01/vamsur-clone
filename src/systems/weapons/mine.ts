import Phaser from 'phaser';
import { TEXTURES } from '../../config/assets';
import { DEPTH, ENTITY_SCALE } from '../../config/balance';
import { Sound } from '../../audio/Sound';
import { CooldownBehavior } from './WeaponBehavior';

/** A planted proximity mine (behavior === 'mine'), waiting for a victim. */
interface MineEntry {
  x: number;
  y: number;
  /** ms until the mine arms; it cannot trigger while > 0 */
  armLeft: number;
  body: Phaser.GameObjects.Image;
  /** additive ember glow, pulsed while armed */
  glow: Phaser.GameObjects.Image;
}

/** A burning ground patch left behind by a mine blast. */
interface BurnPatch {
  x: number;
  y: number;
  /** ms of life remaining */
  left: number;
  /** starting lifetime (drives the end-of-life fade) */
  total: number;
  /** ms until the next damage tick */
  tickLeft: number;
  radius: number;
  /** damage per tick (already includes might) */
  dmg: number;
  sprite: Phaser.GameObjects.Image;
}

/* Behavior tuning that isn't per-level table data. Radii scale by `area`. */
const MINE_ARM_MS = 350;
const MINE_TRIGGER_R = 34;
const MINE_BLAST_R = 80;
/** concurrent mine cap = amount × this (oldest fizzles when exceeded) */
const MINE_LIVE_PER_AMOUNT = 4;
/** forget mines left this far behind (matches the enemy despawn ring) */
const MINE_FORGET_DIST_SQ = 1200 * 1200;
const BURN_TICK_MS = 400;
/** burn patch tick damage as a fraction of the blast damage */
const BURN_DMG_FRAC = 0.2;

/** mine: planted proximity traps that explode and leave burning ground. */
export class MineBehavior extends CooldownBehavior {
  private readonly mines: MineEntry[] = [];
  private readonly patches: BurnPatch[] = [];

  /** Cooldown placement plus the per-frame mine/patch bookkeeping. */
  update(delta: number): void {
    super.update(delta);
    this.updateMines(delta);
    this.updatePatches(delta);
  }

  /** Drop this level's mines in a loose cluster at the player's feet. */
  protected fire(): void {
    const p = this.ctx.player;
    const n = this.count();
    const tint = this.def.projectileTint ?? 0xff7a2a;
    Sound.play('lob');
    for (let k = 0; k < n; k++) {
      const ang = this.ctx.rng.frac() * Math.PI * 2;
      const d = 10 + this.ctx.rng.frac() * 26;
      const x = p.x + Math.cos(ang) * d;
      const y = p.y + Math.sin(ang) * d;
      const body = this.scene.add
        .image(x, y, TEXTURES.MINE)
        .setDepth(DEPTH.PICKUP + 1)
        .setScale(ENTITY_SCALE * 0.9);
      const glow = this.scene.add
        .image(x, y, TEXTURES.PARTICLE)
        .setDepth(DEPTH.PICKUP + 2)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(tint)
        .setScale(0.5)
        .setAlpha(0);
      this.mines.push({ x, y, armLeft: MINE_ARM_MS, body, glow });
    }
    // concurrency cap — the oldest mine fizzles out quietly
    const maxLive = n * MINE_LIVE_PER_AMOUNT;
    while (this.mines.length > maxLive) this.removeMine(0, true);
  }

  private removeMine(index: number, fizzle: boolean): void {
    const m = this.mines[index];
    this.mines.splice(index, 1);
    m.glow.destroy();
    if (fizzle) {
      this.scene.tweens.add({
        targets: m.body,
        alpha: 0,
        scale: 0,
        duration: 200,
        ease: 'Quad.easeIn',
        onComplete: () => m.body.destroy(),
      });
    } else {
      m.body.destroy();
    }
  }

  private updateMines(delta: number): void {
    const mines = this.mines;
    if (mines.length === 0) return;
    const p = this.ctx.player;
    const now = this.scene.time.now;
    const triggerR = MINE_TRIGGER_R * this.area();

    for (let i = mines.length - 1; i >= 0; i--) {
      const m = mines[i];
      // forget mines left far behind while kiting across the arena
      const pdx = m.x - p.x;
      const pdy = m.y - p.y;
      if (pdx * pdx + pdy * pdy > MINE_FORGET_DIST_SQ) {
        this.removeMine(i, false);
        continue;
      }
      if (m.armLeft > 0) {
        m.armLeft -= delta;
        m.glow.setAlpha(0.15); // dim while arming
        continue;
      }
      // armed: ember pulse (phase offset by position so clusters shimmer)
      m.glow.setAlpha(0.35 + Math.sin(now * 0.012 + m.x) * 0.2);
      if (this.ctx.getEnemiesInRadius(m.x, m.y, triggerR).length > 0) {
        mines.splice(i, 1);
        this.explodeMine(m);
      }
    }
  }

  /** Blast every enemy in radius, then leave a burning patch behind. */
  private explodeMine(m: MineEntry): void {
    m.body.destroy();
    m.glow.destroy();
    const area = this.area();
    const blastR = MINE_BLAST_R * area;
    const dmg = this.dmg();
    const knock = this.knock();
    const tint = this.def.projectileTint ?? 0xff7a2a;

    Sound.play('explode');
    // barely-there thump: the ring + flash carry the impact, and blasts fire
    // 1-2x/sec in a horde — anything bigger reads as constant jitter.
    this.ctx.shakeCamera(0.002, 60);

    const enemies = this.ctx.getEnemiesInRadius(m.x, m.y, blastR);
    for (const e of enemies) {
      if (!e.active) continue;
      this.ctx.damageEnemy(e, dmg, { knockback: knock, crit: this.rollCrit(), sourceId: this.def.id });
    }

    // blast fx: expanding shock ring + a hot flash
    const ring = this.scene.add
      .image(m.x, m.y, TEXTURES.RING)
      .setDepth(DEPTH.FX)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(tint)
      .setAlpha(0.8)
      .setScale((blastR / 20) * 0.3);
    this.scene.tweens.add({
      targets: ring,
      scaleX: blastR / 20,
      scaleY: blastR / 20,
      alpha: 0,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });
    const flash = this.scene.add
      .image(m.x, m.y, TEXTURES.PARTICLE)
      .setDepth(DEPTH.FX)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xffd8a0)
      .setScale(1)
      .setAlpha(1);
    this.scene.tweens.add({
      targets: flash,
      scale: blastR / 12,
      alpha: 0,
      duration: 200,
      ease: 'Quad.easeOut',
      onComplete: () => flash.destroy(),
    });

    // the burning ground it leaves behind
    const patchR = blastR * 0.85;
    const life = this.life();
    const sprite = this.scene.add
      .image(m.x, m.y, TEXTURES.AURA)
      .setDepth(DEPTH.FX - 1)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(tint)
      .setAlpha(0.3)
      .setScale(patchR / 80); // AURA texture radius is 80px
    this.patches.push({
      x: m.x,
      y: m.y,
      left: life,
      total: life,
      tickLeft: 0,
      radius: patchR,
      dmg: dmg * BURN_DMG_FRAC,
      sprite,
    });
  }

  private updatePatches(delta: number): void {
    const patches = this.patches;
    if (patches.length === 0) return;
    const now = this.scene.time.now;

    for (let i = patches.length - 1; i >= 0; i--) {
      const patch = patches[i];
      patch.left -= delta;
      if (patch.left <= 0) {
        patch.sprite.destroy();
        patches.splice(i, 1);
        continue;
      }
      // flicker, then fade out over the last third of its life
      const lifeFrac = patch.left / patch.total;
      patch.sprite.setAlpha((0.24 + Math.sin(now * 0.02 + patch.x) * 0.06) * Math.min(1, lifeFrac * 3));

      patch.tickLeft -= delta;
      if (patch.tickLeft > 0) continue;
      patch.tickLeft += BURN_TICK_MS;
      const enemies = this.ctx.getEnemiesInRadius(patch.x, patch.y, patch.radius);
      for (const e of enemies) {
        if (!e.active) continue;
        // burn never crits — it's chip damage, and crit popups would be noise
        this.ctx.damageEnemy(e, patch.dmg, { crit: false, sourceId: this.def.id });
      }
    }
  }
}
