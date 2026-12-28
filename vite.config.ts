/// <reference types="node" />
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import type { BuildInfo } from './src/config/buildInfo';

/** Output of a git command, or '' outside a git checkout. */
function git(...args: string[]): string {
  try {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

/**
 * Identify the build by its commit: the commit hash needs no manual bumping, so
 * it always tells which source a deployment came from. `-dirty` marks a build
 * that includes uncommitted changes. Like `git describe --dirty`, it ignores
 * untracked files: one that matters is imported by a tracked file that changed.
 */
function readBuildInfo(): BuildInfo {
  const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
    version: string;
  };
  const commit = git('rev-parse', '--short=7', 'HEAD') || 'unknown';
  const dirty = git('status', '--porcelain', '--untracked-files=no') ? '-dirty' : '';
  return { version: pkg.version, commit: commit + dirty, date: git('log', '-1', '--format=%cs') };
}

/** Publish the same info next to the game, so a deployment can be checked by URL. */
function versionJson(info: BuildInfo): Plugin {
  return {
    name: 'version-json',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify(info, null, 2) + '\n',
      });
    },
  };
}

/**
 * @fontsource css lists a .woff fallback next to every .woff2. Every browser
 * that can run the game supports woff2, so drop the fallbacks: they would only
 * double the size of the deployed fonts.
 */
function woff2Only(): Plugin {
  return {
    name: 'woff2-only',
    enforce: 'pre',
    transform(code, id) {
      if (!/@fontsource\/.*\.css/.test(id)) return;
      return code.replace(/,\s*url\([^)]*\.woff\)\s*format\((['"])woff\1\)/g, '');
    },
  };
}

const buildInfo = readBuildInfo();

// Base './' keeps the built bundle portable (works from sub-paths / file://-ish hosting).
// PNG/JSON game assets live in /public/assets and are served from the web root as-is.
export default defineConfig({
  plugins: [woff2Only(), versionJson(buildInfo)],
  define: { __BUILD_INFO__: JSON.stringify(buildInfo) },
  base: './',
  server: {
    // localhost-only (no LAN exposure → only the `Local` URL is printed)
    // and do NOT auto-open a browser. Both are Vite defaults; set explicitly
    // here for clarity.
    host: false,
    open: false,
    port: 5173,
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
    target: 'es2021',
  },
});
