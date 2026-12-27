import { describe, expect, it } from 'vitest';
import type { EnemySprite } from '../src/types';
import { SpatialGrid } from '../src/systems/SpatialGrid';
import { seededRng } from './helpers';

const enemy = (x: number, y: number, active = true) => ({ x, y, active }) as EnemySprite;

describe('SpatialGrid', () => {
  // Coordinates straddle 0 so negative cells are covered.
  const rng = seededRng(7);
  const enemies = Array.from({ length: 400 }, () =>
    enemy(rng.between(-900, 900), rng.between(-900, 900), rng.frac() > 0.1)
  );
  const grid = new SpatialGrid();
  grid.rebuild(enemies);
  const dist = (e: EnemySprite, x: number, y: number) => Math.hypot(e.x - x, e.y - y);

  it('queryRadius matches a brute-force scan', () => {
    for (let i = 0; i < 100; i++) {
      const [x, y, r] = [rng.between(-1000, 1000), rng.between(-1000, 1000), rng.between(5, 400)];
      const want = enemies.filter((e) => e.active && dist(e, x, y) <= r);
      expect(new Set(grid.queryRadius(x, y, r, []))).toEqual(new Set(want));
    }
  });

  it('nearest matches a brute-force scan', () => {
    for (let i = 0; i < 100; i++) {
      const [x, y] = [rng.between(-1500, 1500), rng.between(-1500, 1500)];
      const best = Math.min(...enemies.filter((e) => e.active).map((e) => dist(e, x, y)));
      expect(dist(grid.nearest(x, y)!, x, y)).toBeCloseTo(best);
    }
  });

  it('respects maxDist and skips enemies that died after the rebuild', () => {
    const g = new SpatialGrid();
    const near = enemy(10, 0);
    const far = enemy(300, 0);
    g.rebuild([near, far]);
    near.active = false;
    expect(g.nearest(0, 0)).toBe(far);
    expect(g.nearest(0, 0, 200)).toBeNull();
  });

  it('forgets the previous frame on rebuild', () => {
    const g = new SpatialGrid();
    g.rebuild([enemy(0, 0)]);
    g.rebuild([]);
    expect(g.nearest(0, 0)).toBeNull();
  });
});
