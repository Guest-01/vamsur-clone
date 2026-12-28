/**
 * UpdateCheck — notices that a different build has been deployed.
 *
 * GitHub Pages lets browsers cache the page for 10 minutes, and a tab can stay
 * open much longer, so the running game may be older than the deployed one. The
 * deployed `version.json` (emitted by vite.config.ts) says which build is live.
 */
import { BUILD, type BuildInfo } from '../config/buildInfo';

/** Menu visits closer together than this reuse the last answer. */
const MIN_INTERVAL_MS = 60_000;

let lastCheckAt = Number.NEGATIVE_INFINITY;
let lastResult: BuildInfo | null = null;

/** `remote` when it describes a build other than the running one, else null. */
export function differentBuild(remote: unknown, current: BuildInfo = BUILD): BuildInfo | null {
  if (!remote || typeof remote !== 'object') return null;
  const r = remote as Partial<BuildInfo>;
  if (typeof r.commit !== 'string' || !r.commit || r.commit === 'unknown') return null;
  if (r.commit === current.commit) return null;
  return { version: String(r.version ?? ''), commit: r.commit, date: String(r.date ?? '') };
}

/** Ask the server which build is live. Null when up to date, offline or in dev. */
export async function findNewBuild(): Promise<BuildInfo | null> {
  if (!import.meta.env.PROD) return null; // the dev server has no version.json
  const now = Date.now();
  if (now - lastCheckAt < MIN_INTERVAL_MS) return lastResult;
  lastCheckAt = now;
  try {
    const res = await fetch(`./version.json?t=${now}`, { cache: 'no-store' });
    lastResult = res.ok ? differentBuild(await res.json()) : null;
  } catch {
    lastResult = null; // offline — simply ask again later
  }
  return lastResult;
}
