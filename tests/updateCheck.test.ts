import { expect, it } from 'vitest';
import { BUILD, BUILD_LABEL } from '../src/config/buildInfo';
import { differentBuild } from '../src/state/UpdateCheck';

const current = { version: '1.0.0', commit: 'aaaaaaa', date: '2026-01-01' };

it('reports a deployed build only when its commit differs', () => {
  expect(differentBuild({ ...current }, current)).toBeNull();
  expect(differentBuild({ ...current, commit: 'bbbbbbb' }, current)?.commit).toBe('bbbbbbb');
});

it('ignores answers that do not identify a build', () => {
  for (const bad of [null, 'x', [], {}, { commit: 3 }, { commit: '' }, { commit: 'unknown' }]) {
    expect(differentBuild(bad, current)).toBeNull();
  }
});

it('labels the running build with its version and commit', () => {
  expect(BUILD_LABEL).toContain(`v${BUILD.version}`);
  expect(BUILD_LABEL).toContain(BUILD.commit);
});
