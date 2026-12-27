import Phaser from 'phaser';
import type { EnemySprite } from '../../types';
import { TEXTURES } from '../../config/assets';
import { DEPTH, ENTITY_SCALE } from '../../config/balance';
import { WeaponBehavior } from './WeaponBehavior';

/**
 * One re-hit cooldown entry. Enemies are pooled, so the sprite reference alone
 * can't identify "the same enemy" — a dead instance may be recycled as a
 * brand-new enemy within the same frame (weapon update runs before the
 * spawner). `gen` snapshots enemy.spawnGen at hit time; a mismatch means the
 * instance was recycled and the cooldown no longer applies.
 */
interface RehitEntry {
  /** ms remaining until this enemy can be hit by this weapon again */
  left: number;
  /** enemy.spawnGen captured when the cooldown was set */
  gen: number;
}

/** orbit (spirit orbs): orbs circling the player that damage on contact. */
export class OrbitBehavior extends WeaponBehavior {
  private readonly orbs: Phaser.GameObjects.Image[] = [];
  /** current orbit phase angle (radians), advanced each frame */
  private phase = 0;
  /** orbs touch continuously, so each enemy waits cooldown() between hits */
  private readonly rehit = new Map<EnemySprite, RehitEntry>();

  /** (Re)build the orb sprites to match the current count and size. */
  sync(): void {
    const want = this.count();
    while (this.orbs.length < want) {
      const orb = this.scene.add.image(this.ctx.player.x, this.ctx.player.y, TEXTURES.ORB);
      orb.setDepth(DEPTH.PROJECTILE);
      orb.setBlendMode(Phaser.BlendModes.ADD);
      if (this.def.projectileTint !== undefined) orb.setTint(this.def.projectileTint);
      this.orbs.push(orb);
    }
    while (this.orbs.length > want) this.orbs.pop()?.destroy();

    // size scales with area
    const scale = ENTITY_SCALE * 0.9 * this.area();
    for (const orb of this.orbs) orb.setScale(scale);
  }

  update(delta: number): void {
    const p = this.ctx.player;

    // advance the orbit phase (speed is deg/s in the data; projectileSpeed
    // deliberately doesn't apply)
    const angularSpeed = (this.def.speed[this.level - 1] * Math.PI) / 180; // rad/s
    this.phase += angularSpeed * (delta / 1000);
    if (this.phase > Math.PI * 2) this.phase -= Math.PI * 2;

    this.decayRehit(delta);

    const n = this.orbs.length;
    const radius = 64 * this.area();
    const hitR = 20 * this.area(); // per-orb contact radius
    const dmg = this.dmg();
    const knock = this.knock();
    const rehitMs = this.cooldown();

    for (let k = 0; k < n; k++) {
      const ang = this.phase + (Math.PI * 2 * k) / n;
      const ox = p.x + Math.cos(ang) * radius;
      const oy = p.y + Math.sin(ang) * radius;
      this.orbs[k].setPosition(ox, oy).setRotation(ang);

      // contact damage with a per-enemy re-hit cooldown
      for (const e of this.ctx.getEnemiesInRadius(ox, oy, hitR)) {
        if (!e.active) continue;
        const entry = this.rehit.get(e);
        if (entry && entry.gen === e.spawnGen) continue; // still cooling down
        this.ctx.damageEnemy(e, dmg, {
          knockback: knock,
          crit: this.rollCrit(),
          sourceId: this.def.id,
        });
        this.rehit.set(e, { left: rehitMs, gen: e.spawnGen });
      }
    }
  }

  private decayRehit(delta: number): void {
    this.rehit.forEach((entry, enemy) => {
      entry.left -= delta;
      // Drop expired entries, dead enemies, and entries whose pooled instance
      // has been recycled as a different enemy (spawnGen mismatch) — otherwise
      // the newcomer would inherit the previous occupant's cooldown.
      if (entry.left <= 0 || !enemy.active || enemy.spawnGen !== entry.gen) {
        this.rehit.delete(enemy);
      }
    });
  }
}
