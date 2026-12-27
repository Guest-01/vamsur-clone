import { defineConfig, type Plugin } from 'vite';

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

// Base './' keeps the built bundle portable (works from sub-paths / file://-ish hosting).
// PNG/JSON game assets live in /public/assets and are served from the web root as-is.
export default defineConfig({
  plugins: [woff2Only()],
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
