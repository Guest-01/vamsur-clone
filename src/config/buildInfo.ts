/** Which source a build came from (filled in by vite.config.ts at build time). */
export interface BuildInfo {
  /** package.json version */
  version: string;
  /** short commit hash; `-dirty` suffix = built with uncommitted changes */
  commit: string;
  /** commit date, YYYY-MM-DD */
  date: string;
}

declare const __BUILD_INFO__: BuildInfo;

export const BUILD: BuildInfo = __BUILD_INFO__;

/** One-line label for the menu / pause screen, e.g. "v0.1.0 · f24469e · 2026-12-28". */
export const BUILD_LABEL = [`v${BUILD.version}`, BUILD.commit, BUILD.date].filter(Boolean).join(' · ');
