import type { WeaponBehaviorKind, WeaponDef } from '../../types';
import type { WeaponBehavior, WeaponDeps } from './WeaponBehavior';
import { AuraBehavior } from './aura';
import { ChainBehavior } from './chain';
import { LeechBehavior } from './leech';
import { SpinBehavior, WhipBehavior } from './melee';
import { MineBehavior } from './mine';
import { OrbitBehavior } from './orbit';
import { BoomerangBehavior, FacingBehavior, LobbedBehavior, NearestBehavior } from './projectiles';

/** WeaponDef.behavior → implementation. A new behavior kind must be added here to compile. */
const BEHAVIORS: Record<
  WeaponBehaviorKind,
  new (deps: WeaponDeps, def: WeaponDef) => WeaponBehavior
> = {
  'projectile-facing': FacingBehavior,
  'projectile-nearest': NearestBehavior,
  lobbed: LobbedBehavior,
  boomerang: BoomerangBehavior,
  whip: WhipBehavior,
  spin: SpinBehavior,
  chain: ChainBehavior,
  leech: LeechBehavior,
  mine: MineBehavior,
  aura: AuraBehavior,
  orbit: OrbitBehavior,
};

export function createBehavior(deps: WeaponDeps, def: WeaponDef): WeaponBehavior {
  return new BEHAVIORS[def.behavior](deps, def);
}
