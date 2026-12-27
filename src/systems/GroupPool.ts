/** The parts of Phaser's Arcade group the pool relies on. */
interface PoolGroup {
  getFirstDead(createIfNull: boolean): unknown;
  isFull(): boolean;
  add(child: unknown, addToScene?: boolean): unknown;
}

/**
 * GroupPool — recycles entities through a plain Arcade group (no `classType`).
 * Entities return themselves by going inactive; acquire() hands them out again.
 */
export class GroupPool<T> {
  constructor(
    private readonly group: PoolGroup,
    private readonly create: () => T
  ) {}

  /**
   * An inactive member, or a new one while the group is under its `maxSize`.
   *
   * Null once the group is full, and callers must handle that. Creating one
   * anyway would leak: Group.add() silently ignores members past maxSize, so
   * the extra instance would live in the scene without ever being recycled.
   */
  acquire(): T | null {
    const dead = this.group.getFirstDead(false) as T | null;
    if (dead) return dead;
    if (this.group.isFull()) return null;
    const fresh = this.create();
    this.group.add(fresh, true);
    return fresh;
  }
}
