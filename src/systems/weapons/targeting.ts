import type { EnemySprite, GameContext } from '../../types';

/** scratch buffers for pickNearestTargets — reused across fires so a multi-shot
 *  weapon doesn't allocate + sort the whole enemy list per shot. */
const nearScratch: EnemySprite[] = [];
const nearDistSq: number[] = [];

/**
 * Pick up to `n` nearest distinct enemies in a single pass over the enemy
 * pool (insertion into a tiny sorted top-n buffer; n is the projectile
 * count, so a handful at most — no full sort, no per-fire allocation).
 * The returned array is only valid until the next call.
 */
export function pickNearestTargets(ctx: GameContext, x: number, y: number, n: number): EnemySprite[] {
  if (n <= 1) {
    const nearest = ctx.getNearestEnemy(x, y);
    return nearest ? [nearest] : [];
  }
  const out = nearScratch;
  const d2s = nearDistSq;
  out.length = 0;
  d2s.length = 0;

  const children = ctx.enemies.getChildren();
  for (let i = 0; i < children.length; i++) {
    const e = children[i] as EnemySprite;
    if (!e.active) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const d2 = dx * dx + dy * dy;
    // full and not closer than the current worst → skip (the common case)
    if (out.length === n && d2 >= d2s[n - 1]) continue;
    // insert, shifting worse entries toward the tail
    let j = out.length < n ? out.length : n - 1;
    while (j > 0 && d2s[j - 1] > d2) {
      out[j] = out[j - 1];
      d2s[j] = d2s[j - 1];
      j--;
    }
    out[j] = e;
    d2s[j] = d2;
  }
  return out;
}
