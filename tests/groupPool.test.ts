import { expect, it, vi } from 'vitest';
import { GroupPool } from '../src/systems/GroupPool';

/** Mimics Phaser's Group, including add() silently ignoring members past maxSize. */
class FakeGroup {
  readonly children: { active: boolean }[] = [];
  constructor(private readonly maxSize: number) {}
  getFirstDead() {
    return this.children.find((c) => !c.active) ?? null;
  }
  isFull() {
    return this.children.length >= this.maxSize;
  }
  add(child: { active: boolean }) {
    if (!this.isFull()) this.children.push(child);
  }
}

it('grows to maxSize, then returns null without creating an orphan', () => {
  const group = new FakeGroup(2);
  const create = vi.fn(() => ({ active: true }));
  const pool = new GroupPool(group, create);

  expect(pool.acquire()).not.toBeNull();
  expect(pool.acquire()).not.toBeNull();
  expect(pool.acquire()).toBeNull();
  expect(create).toHaveBeenCalledTimes(2);
});

it('reuses an inactive member before growing', () => {
  const group = new FakeGroup(5);
  const create = vi.fn(() => ({ active: true }));
  const pool = new GroupPool(group, create);

  const first = pool.acquire()!;
  first.active = false;
  expect(pool.acquire()).toBe(first);
  expect(create).toHaveBeenCalledTimes(1);
});
